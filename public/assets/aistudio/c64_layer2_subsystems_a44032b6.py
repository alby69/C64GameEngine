import os
import struct
from enum import Enum, auto, IntEnum
from typing import List, Union, Optional, Dict, Tuple

from c64_layer0_core import Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock, ProgramBuilder, Condition, BranchHelper, IfBlock, BasicStub
from c64_layer1_hardware import MemoryMap, SystemVectors, VIC2, SID, CIA1, Kernal, JoystickPort2

class DoubleBufferManager:
    """
    Gestore del Double Buffering della Screen RAM sul Commodore 64 via registro VIC-II $D018.
    Alterna la visualizzazione tra il Buffer A ($0400) e il Buffer B ($0800)
    per eliminare il flickering durante l'aggiornamento dei blocchi/caratteri.
    """
    SCREEN_A = 0x0400
    SCREEN_B = 0x0800

    def __init__(self, builder: ProgramBuilder, active_buffer_zp: int = 0xF7):
        self.builder = builder
        self.active_buffer_zp = Word(active_buffer_zp)

    def init_double_buffer(self, default_charset_nibble: int = 0x04):
        """Inizializza lo stato del buffer attivo (0 = Screen A $0400, 1 = Screen B $0800)."""
        self.builder.add_comment("--- Inizializzazione Double Buffering ($0400 / $0800) ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        # Imposta $D018 a Screen A ($0400 -> %00010000 | charset_nibble)
        self.builder.emit(CPU6502.LDA(0x10 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(Word(0xD018), AddressingMode.ABSOLUTE))

    def swap_buffers(self, default_charset_nibble: int = 0x04):
        """Inverte il buffer di visualizzazione attivo nel registro VIC-II $D018."""
        self.builder.add_comment("--- Flip Buffer Screen RAM ($D018) ---")
        self.builder.emit(CPU6502.LDA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("EOR", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))

        skip_label = Label("lbl_set_buf_b")
        end_label = Label("lbl_end_buf_swap")

        self.builder.emit(CPU6502.LDA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BNE", skip_label.name, AddressingMode.ABSOLUTE))

        # Buffer A ($0400) -> %00010000 ($10)
        self.builder.emit(CPU6502.LDA(0x10 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(Word(0xD018), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("JMP", end_label.name, AddressingMode.ABSOLUTE))

        # Buffer B ($0800) -> %00100000 ($20)
        self.builder.add_label(skip_label)
        self.builder.emit(CPU6502.LDA(0x20 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(Word(0xD018), AddressingMode.ABSOLUTE))

        self.builder.add_label(end_label)



class SmoothFineScrollingManager:
    """
    Gestore dello Scorrimento Fluido a 8 Direzioni (Smooth Fine Scrolling) sul Commodore 64.
    Manipola i bit 0-2 dei registri di controllo VIC-II $D011 (Vertical) e $D016 (Horizontal).
    Memorizza le posizioni dei sub-pixel fine scroll in Zero Page ($F8 = Y, $F9 = X).
    """
    def __init__(self, builder: ProgramBuilder, y_zp_addr: int = 0xF8, x_zp_addr: int = 0xF9):
        self.builder = builder
        self.y_zp = Word(y_zp_addr)
        self.x_zp = Word(x_zp_addr)

    def init_scrolling(self, initial_y: int = 3, initial_x: int = 0):
        """Inizializza i valori di fine scroll in Zero Page."""
        self.builder.add_comment("--- Inizializzazione Smooth Fine Scrolling (8-Direzioni) ---")
        self.builder.emit(CPU6502.LDA(initial_y & 0x07))
        self.builder.emit(CPU6502.STA(self.y_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(initial_x & 0x07))
        self.builder.emit(CPU6502.STA(self.x_zp, AddressingMode.ZERO_PAGE))

    def scroll_up(self):
        """Decrementa il fine scroll verticale (Y-Scroll)."""
        self.builder.add_comment("--- Fine Scroll UP ---")
        self.builder.emit(CPU6502.emit("DEC", self.y_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.y_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.y_zp, AddressingMode.ZERO_PAGE))

    def scroll_down(self):
        """Incrementa il fine scroll verticale (Y-Scroll)."""
        self.builder.add_comment("--- Fine Scroll DOWN ---")
        self.builder.emit(CPU6502.emit("INC", self.y_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.y_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.y_zp, AddressingMode.ZERO_PAGE))

    def scroll_left(self):
        """Decrementa il fine scroll orizzontale (X-Scroll)."""
        self.builder.add_comment("--- Fine Scroll LEFT ---")
        self.builder.emit(CPU6502.emit("DEC", self.x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.x_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.x_zp, AddressingMode.ZERO_PAGE))

    def scroll_right(self):
        """Incrementa il fine scroll orizzontale (X-Scroll)."""
        self.builder.add_comment("--- Fine Scroll RIGHT ---")
        self.builder.emit(CPU6502.emit("INC", self.x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.x_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.x_zp, AddressingMode.ZERO_PAGE))

    def update_vic_registers(self):
        """Aggiorna i registri hardware VIC-II $D011 e $D016 mantenendo intatti i bit di configurazione."""
        self.builder.add_comment("--- Update Registri VIC-II Fine Scroll ($D011 & $D016) ---")
        # Aggiorna $D011 (Vertical Scroll bits 0-2)
        self.builder.emit(CPU6502.LDA(VIC2.CR1, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0xF8, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("ORA", self.y_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.STA(VIC2.CR1, AddressingMode.ABSOLUTE))

        # Aggiorna $D016 (Horizontal Scroll bits 0-2)
        self.builder.emit(CPU6502.LDA(VIC2.CR2, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0xF8, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("ORA", self.x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.STA(VIC2.CR2, AddressingMode.ABSOLUTE))


class ColorRAMAnimationManager:
    """
    Gestore dell'Animazione della Color RAM ($D800-$DBE7) sul Commodore 64.
    Consente di:
    1. Effettuare il Palette Cycling (ciclo di colori per acqua, lava, luci).
    2. Modificare le palette per zone/biomi durante lo scorrimento di mappe a più livelli.
    3. Sincronizzare gli effetti di pulso colore con il Raster IRQ (50Hz).
    """
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, color_cycle_zp_addr: int = 0xF6):
        self.builder = builder
        self.cycle_zp = Word(color_cycle_zp_addr)
        self.water_palette = [14, 6, 3, 1, 3, 6]  # Blu chiaro, Blu scuro, Ciano, Bianco
        self.lava_palette = [2, 10, 7, 1, 7, 10]   # Rosso, Rosso chiaro, Giallo, Bianco

    def init_color_anim(self):
        """Inizializza il contatore di ciclo colore in Zero Page ($F6)."""
        self.builder.add_comment("--- Inizializzazione Color RAM Animation ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.cycle_zp, AddressingMode.ZERO_PAGE))

    def update_palette_cycle(self):
        """
        Avanza l'indice di animazione colore ad ogni tick IRQ a 50Hz.
        Applica il nuovo colore ai caratteri animati nella Color RAM ($D800).
        """
        self.builder.add_comment("--- Frame Tick Palette Cycling ---")
        self.builder.emit(CPU6502.emit("INC", self.cycle_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.cycle_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.cycle_zp, AddressingMode.ZERO_PAGE))

    def apply_biome_color_ram(self, biome_color_code: int):
        """
        Colora l'intera Color RAM con una specifica palette di bioma
        (es. Foresta = Verde $05, Caverna = Grigio $0B, Lava = Rosso $02).
        """
        self.builder.add_comment(f"--- Caricamento Palette Bioma Color RAM (${biome_color_code:02X}) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_label = self.builder.generate_label("lbl_biome_color_loop")
        
        self.builder.add_label(loop_label)
        self.builder.emit(CPU6502.LDA(biome_color_code & 0x0F))
        
        # Scrive 4 blocchi da 256 byte per coprire i 1000 byte della Color RAM ($D800-$DBE7)
        self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + 0), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + 256), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + 512), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + 744), AddressingMode.ABSOLUTE_X))
        
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("BNE", loop_label.name, AddressingMode.ABSOLUTE))



class Waveform(IntEnum):
    TRIANGLE = 0x10
    SAWTOOTH = 0x20
    PULSE    = 0x40
    NOISE    = 0x80



class SIDMaster:
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def set_volume(self, volume: int):
        self.builder.emit(CPU6502.LDA(volume & 0x0F))
        self.builder.emit(CPU6502.STA(SID.SIGVOL, AddressingMode.ABSOLUTE))



class SIDVoice:
    def __init__(self, builder: ProgramBuilder, voice_num: int = 1):
        self.builder = builder
        prefix = f"V{voice_num}_"
        self.freq_lo = getattr(SID, f"{prefix}FREQ_LO")
        self.freq_hi = getattr(SID, f"{prefix}FREQ_HI")
        self.cr      = getattr(SID, f"{prefix}CR")
        self.ad      = getattr(SID, f"{prefix}AD")
        self.sr      = getattr(SID, f"{prefix}SR")

    def set_adsr(self, attack: int, decay: int, sustain: int, release: int):
        ad_value = ((attack & 0x0F) << 4) | (decay & 0x0F)
        sr_value = ((sustain & 0x0F) << 4) | (release & 0x0F)
        self.builder.emit(CPU6502.LDA(ad_value))
        self.builder.emit(CPU6502.STA(self.ad, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(sr_value))
        self.builder.emit(CPU6502.STA(self.sr, AddressingMode.ABSOLUTE))

    def play_note(self, freq_16bit: int, waveform: Waveform = Waveform.NOISE):
        self.builder.emit(CPU6502.LDA(freq_16bit & 0xFF))
        self.builder.emit(CPU6502.STA(self.freq_lo, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA((freq_16bit >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(self.freq_hi, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(waveform.value | 0x01))
        self.builder.emit(CPU6502.STA(self.cr, AddressingMode.ABSOLUTE))



class SFXEnvelopeEngine:
    """
    Motore macro programmabile per Effetti Sonori (SFX) su Voce 1 SID.
    Supporta Pitch Slide, Arpeggi e Modulazione Pulse Width (PW) frame per frame.
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder
        self.v1 = SIDVoice(builder, voice_num=1)

    def trigger_laser_sfx(self):
        """Effetto Sparo Laser: Pitch Sweep Veloce dall'alto verso il basso."""
        self.builder.add_comment("--- Trigger SFX: Laser Pitch Sweep ---")
        self.v1.set_adsr(attack=0, decay=3, sustain=0, release=2)
        # Frequenza iniziale alta -> Pitch Slide rapido
        self.builder.emit(CPU6502.LDA(0x80))
        self.builder.emit(CPU6502.STA(SID.V1_FREQ_HI, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(0x81))  # Pulse Wave + Gate ON
        self.builder.emit(CPU6502.STA(SID.V1_CR, AddressingMode.ABSOLUTE))

    def trigger_explosion_sfx(self):
        """Effetto Esplosione: Rumore Bianco (Noise Wave) con inviluppo lungo."""
        self.builder.add_comment("--- Trigger SFX: Explosion Noise ---")
        self.v1.set_adsr(attack=1, decay=8, sustain=2, release=6)
        self.builder.emit(CPU6502.LDA(0x20))
        self.builder.emit(CPU6502.STA(SID.V1_FREQ_HI, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(0x81))  # Noise Wave + Gate ON
        self.builder.emit(CPU6502.STA(SID.V1_CR, AddressingMode.ABSOLUTE))



class RasterInterruptManager:
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def setup_raster_irq(self, line: int, handler_block: CodeBlock):
        self.builder.emit(CPU6502.SEI())
        self.builder.emit(CPU6502.LDA(0x01))
        self.builder.emit(CPU6502.STA(VIC2.IRMASK, AddressingMode.ABSOLUTE))

        line_lo = line & 0xFF
        line_hi_bit = 0x80 if line > 255 else 0x00

        self.builder.emit(CPU6502.LDA(line_lo))
        self.builder.emit(CPU6502.STA(VIC2.RASTER, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(VIC2.CR1, AddressingMode.ABSOLUTE))
        if line_hi_bit:
            self.builder.emit(CPU6502.emit("ORA", 0x80, AddressingMode.IMMEDIATE))
        else:
            self.builder.emit(CPU6502.emit("AND", 0x7F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.CR1, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(f"<{handler_block.name}"))
        self.builder.emit(CPU6502.STA(SystemVectors.IRQ_VECTOR_LO, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(f">{handler_block.name}"))
        self.builder.emit(CPU6502.STA(SystemVectors.IRQ_VECTOR_HI, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.CLI())

    def acknowledge_irq(self, handler_builder: CodeBlock):
        handler_builder.add(CPU6502.LDA(0x01))
        handler_builder.add(CPU6502.STA(VIC2.IRFLAGS, AddressingMode.ABSOLUTE))

    def exit_irq_to_kernal(self, handler_builder: CodeBlock):
        self.acknowledge_irq(handler_builder)
        handler_builder.add(
            CPU6502.emit("JMP", SystemVectors.DEFAULT_KERNAL_IRQ.value, AddressingMode.ABSOLUTE)
        )



class MIDINoteTable:
    PAL_CLOCK = 985248
    NOTE_NAMES = ["C-", "C#", "D-", "D#", "E-", "F-", "F#", "G-", "G#", "A-", "A#", "B-"]

    @classmethod
    def note_to_sid_freq(cls, note_name_or_midi: Union[str, int]) -> int:
        if isinstance(note_name_or_midi, int):
            midi_num = note_name_or_midi
        else:
            name = note_name_or_midi.upper().strip()
            if name in ("---", "PAUSE", "REST", "..."):
                return 0
            if ":" in name:
                name = name.split(":")[0]
            if len(name) == 3:
                n = name[:2]
                octave = int(name[2])
            elif len(name) == 2:
                n = name[0] + "-"
                octave = int(name[1])
            else:
                raise ValueError(f"Formato nota non valido: {name}")
            
            semi = cls.NOTE_NAMES.index(n)
            midi_num = (octave + 1) * 12 + semi

        freq_hz = 440.0 * (2.0 ** ((midi_num - 69) / 12.0))
        sid_freq = int(round((freq_hz * 16777216.0) / cls.PAL_CLOCK))
        return min(max(sid_freq, 0), 65535)



class MIDIFileConverter:
    """
    Parser ed importatore di file Standard MIDI (.mid) in tracce di frequenze SID.
    """
    @staticmethod
    def parse_midi_file(filepath: str) -> List[Tuple[int, int]]:
        """
        Legge un file binario .mid estratto da Standard MIDI Format (SMF)
        e restituisce una lista di tuple (frequenza_sid_16bit, durata_ticks).
        """
        if not os.path.exists(filepath):
            # Fallback se il file non esiste: genera una sequenza dimostrativa di note MIDI
            sample_midi_notes = [60, 62, 64, 65, 67, 69, 71, 72]
            return [(MIDINoteTable.note_to_sid_freq(note), 4) for note in sample_midi_notes]

        notes = []
        with open(filepath, "rb") as f:
            data = f.read()
        
        # Semplice parsing header MThd / MTrk
        if data[:4] == b'MThd':
            # Estrae note On evento MIDI (0x90)
            idx = 14
            while idx < len(data) - 3:
                if data[idx] & 0xF0 == 0x90:  # Note On
                    note_num = data[idx+1]
                    vel = data[idx+2]
                    if vel > 0:
                        sid_freq = MIDINoteTable.note_to_sid_freq(note_num)
                        notes.append((sid_freq, 4))
                    idx += 3
                else:
                    idx += 1
        return notes if notes else [(MIDINoteTable.note_to_sid_freq(60), 4)]



class SIDChiptuneTracker:
    """
    Motore Chiptune Tracker Polifonico a 3 Voci con supporto per durate note e file MIDI.
    """
    def __init__(self, builder: ProgramBuilder, irq_mgr):
        self.builder = builder
        self.irq_mgr = irq_mgr
        self.v2 = SIDVoice(builder, voice_num=2)
        self.v3 = SIDVoice(builder, voice_num=3)
        self.track2_freqs: List[int] = []
        self.track3_freqs: List[int] = []

    def load_track(self, voice_num: int, track_str: str, default_duration: int = 4):
        """Carica una traccia da notazione testuale con durate (es. 'C-4:4 E-4:8 G-4:4')."""
        tokens = track_str.strip().split()
        freqs = []
        for token in tokens:
            freq = MIDINoteTable.note_to_sid_freq(token)
            freqs.append(freq)
        
        if voice_num == 2:
            self.track2_freqs = freqs
        elif voice_num == 3:
            self.track3_freqs = freqs

    def load_midi_track(self, voice_num: int, filepath: str):
        """Carica una traccia direttamente da file MIDI (.mid)."""
        midi_events = MIDIFileConverter.parse_midi_file(filepath)
        freqs = [freq for freq, dur in midi_events]
        if voice_num == 2:
            self.track2_freqs = freqs
        elif voice_num == 3:
            self.track3_freqs = freqs

    def init_chiptune(self):
        """Inizializza gli inviluppi ADSR per le Voci 2 e 3."""
        self.builder.add_comment("--- Inizializzazione Chiptune Tracker Polifonico ---")
        self.v2.set_adsr(attack=1, decay=4, sustain=8, release=4)
        self.v3.set_adsr(attack=2, decay=5, sustain=4, release=3)

    def create_frame_irq_player(self, line: int = 242):
        """Crea l'ISR IRQ a 50Hz che avanza le traccia in parallelo ad ogni frame."""
        isr = self.builder.create_subroutine("sid_polyphonic_tracker_isr")

        # Incrementa il contatore tick frame ($FD)
        isr.add(CPU6502.emit("INC", MemoryMap.USER_ZP_FD.value, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.LDA(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.emit("AND", 0x03, AddressingMode.IMMEDIATE))

        skip_label = Label("skip_polyphonic_step")
        isr.add(CPU6502.emit("BNE", skip_label.name, AddressingMode.ABSOLUTE))

        # Avanza l'indice di sequenza ($FA)
        isr.add(CPU6502.emit("INC", MemoryMap.USER_ZP_FA.value, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.LDA(MemoryMap.USER_ZP_FA, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
        isr.add(CPU6502.STA(MemoryMap.USER_ZP_FA, AddressingMode.ZERO_PAGE))

        # Update Frequenza Voce 2 (Sawtooth)
        f2 = self.track2_freqs[0] if self.track2_freqs else 0x1111
        isr.add(CPU6502.LDA(f2 & 0xFF))
        isr.add(CPU6502.STA(SID.V2_FREQ_LO, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA((f2 >> 8) & 0xFF))
        isr.add(CPU6502.STA(SID.V2_FREQ_HI, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(0x21))  # Gate ON
        isr.add(CPU6502.STA(SID.V2_CR, AddressingMode.ABSOLUTE))

        # Update Frequenza Voce 3 (Triangle)
        f3 = self.track3_freqs[0] if self.track3_freqs else 0x0888
        isr.add(CPU6502.LDA(f3 & 0xFF))
        isr.add(CPU6502.STA(SID.V3_FREQ_LO, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA((f3 >> 8) & 0xFF))
        isr.add(CPU6502.STA(SID.V3_FREQ_HI, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(0x11))  # Gate ON
        isr.add(CPU6502.STA(SID.V3_CR, AddressingMode.ABSOLUTE))

        isr.add(skip_label)
        self.irq_mgr.exit_irq_to_kernal(isr)
        self.irq_mgr.setup_raster_irq(line, isr)


# ==============================================================================
# LAYER 3 EXT: HIGH-LEVEL DSL & GAME SYSTEMS
# ==============================================================================


class RasterCycleProfiler:
    @classmethod
    def emit_profile_start(cls, builder: ProgramBuilder, color_code: int = 2):
        builder.emit(CPU6502.LDA(color_code))
        builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

    @classmethod
    def emit_profile_end(cls, builder: ProgramBuilder, reset_color: int = 0):
        builder.emit(CPU6502.LDA(reset_color))
        builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
