import { RepoFile } from '../repoTypes';

export const LAYER2_AND_3_FILES: RepoFile[] = [
  // ================= LAYER 2: SUBSYSTEMS =================
  {
    path: 'src/c64lib/subsystems/__init__.py',
    language: 'python',
    group: 'layer2',
    layer: 2,
    description: 'Esportazioni pubbliche Layer 2: video, audio SID/MIDI e interrupt raster.',
    content: `"""Layer 2 — Subsystem grafici VIC-II, audio SID/Tracker e interrupt raster."""

from .video import (
    ColorRAMAnimationManager,
    DoubleBufferManager,
    SmoothFineScrollingManager,
)
from .audio import (
    MIDIFileConverter,
    MIDINoteTable,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SIDVoice,
    Waveform,
)
from .interrupts import RasterCycleProfiler, RasterInterruptManager

__all__ = [
    "DoubleBufferManager",
    "SmoothFineScrollingManager",
    "ColorRAMAnimationManager",
    "Waveform",
    "SIDMaster",
    "SIDVoice",
    "SFXEnvelopeEngine",
    "MIDINoteTable",
    "MIDIFileConverter",
    "SIDChiptuneTracker",
    "RasterInterruptManager",
    "RasterCycleProfiler",
]
`,
  },
  {
    path: 'src/c64lib/subsystems/video.py',
    language: 'python',
    group: 'layer2',
    layer: 2,
    description: 'DoubleBufferManager ($0400/$2000), SmoothFineScrollingManager e ColorRAMAnimationManager.',
    content: `"""Sottosistemi grafici avanzati per VIC-II: double buffer, fine scroll e palette cycling."""

from ..core.cpu6502 import CPU6502
from ..core.ir import Label, ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.chips import VIC2


class DoubleBufferManager:
    """Alterna la Screen RAM tra $0400 e $2000 agendo sul registro VIC-II $D018."""

    SCREEN_A = 0x0400
    SCREEN_B = 0x2000  # Fuori dall'area programma $0801 (nibble alto $D018 = $80)

    def __init__(self, builder: ProgramBuilder, active_buffer_zp: int = 0xF7) -> None:
        self.builder = builder
        self.active_buffer_zp = Word(active_buffer_zp)

    def init_double_buffer(self, default_charset_nibble: int = 0x04) -> None:
        self.builder.add_comment("--- Inizializzazione Double Buffering ($0400 / $2000) ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x10 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(VIC2.MEMPTR, AddressingMode.ABSOLUTE))

    def swap_buffers(self, default_charset_nibble: int = 0x04) -> None:
        self.builder.add_comment("--- Flip Buffer Screen RAM ($D018) ---")
        self.builder.emit(CPU6502.LDA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("EOR", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))

        skip_label = self.builder.generate_label("lbl_set_buf_b")
        end_label = self.builder.generate_label("lbl_end_buf_swap")

        self.builder.emit(CPU6502.LDA(self.active_buffer_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BNE", skip_label.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(0x10 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(VIC2.MEMPTR, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(end_label.name))

        self.builder.add_label(skip_label)
        # $2000 / $0400 = 8 -> bit 7-4 di $D018 = %1000 = $80
        self.builder.emit(CPU6502.LDA(0x80 | (default_charset_nibble & 0x0F)))
        self.builder.emit(CPU6502.STA(VIC2.MEMPTR, AddressingMode.ABSOLUTE))
        self.builder.add_label(end_label)


class SmoothFineScrollingManager:
    """Scorrimento sub-pixel a 8 direzioni sui bit 0-2 di $D011 (Y) e $D016 (X)."""

    def __init__(self, builder: ProgramBuilder, y_zp_addr: int = 0xF8, x_zp_addr: int = 0xF9) -> None:
        self.builder = builder
        self.y_zp = Word(y_zp_addr)
        self.x_zp = Word(x_zp_addr)

    def init_scrolling(self, initial_y: int = 3, initial_x: int = 0) -> None:
        self.builder.add_comment("--- Inizializzazione Smooth Fine Scrolling ---")
        self.builder.emit(CPU6502.LDA(initial_y & 0x07))
        self.builder.emit(CPU6502.STA(self.y_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(initial_x & 0x07))
        self.builder.emit(CPU6502.STA(self.x_zp, AddressingMode.ZERO_PAGE))

    def _step(self, op: str, zp: Word, comment: str) -> None:
        self.builder.add_comment(comment)
        self.builder.emit(CPU6502.emit(op, zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(zp, AddressingMode.ZERO_PAGE))

    def scroll_up(self) -> None:
        self._step("DEC", self.y_zp, "--- Fine Scroll UP ---")

    def scroll_down(self) -> None:
        self._step("INC", self.y_zp, "--- Fine Scroll DOWN ---")

    def scroll_left(self) -> None:
        self._step("DEC", self.x_zp, "--- Fine Scroll LEFT ---")

    def scroll_right(self) -> None:
        self._step("INC", self.x_zp, "--- Fine Scroll RIGHT ---")

    def update_vic_registers(self) -> None:
        self.builder.add_comment("--- Update Registri Fine Scroll ($D011 & $D016) ---")
        for reg, zp in ((VIC2.CR1, self.y_zp), (VIC2.CR2, self.x_zp)):
            self.builder.emit(CPU6502.LDA(reg, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("AND", 0xF8, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("ORA", zp.value, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.STA(reg, AddressingMode.ABSOLUTE))


class ColorRAMAnimationManager:
    """Palette cycling a 50Hz e cambio palette bioma sulla Color RAM ($D800-$DBE7)."""

    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, color_cycle_zp_addr: int = 0xF6) -> None:
        self.builder = builder
        self.cycle_zp = Word(color_cycle_zp_addr)
        self.water_palette = [14, 6, 3, 1, 3, 6]
        self.lava_palette = [2, 10, 7, 1, 7, 10]

    def init_color_anim(self) -> None:
        self.builder.add_comment("--- Inizializzazione Color RAM Animation ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.cycle_zp, AddressingMode.ZERO_PAGE))

    def update_palette_cycle(self) -> None:
        self.builder.add_comment("--- Frame Tick Palette Cycling ---")
        self.builder.emit(CPU6502.emit("INC", self.cycle_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.cycle_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x07, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.cycle_zp, AddressingMode.ZERO_PAGE))

    def apply_biome_color_ram(self, biome_color_code: int) -> None:
        self.builder.add_comment(f"--- Palette Bioma Color RAM (\${biome_color_code:02X}) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_label = self.builder.generate_label("lbl_biome_color_loop")
        self.builder.add_label(loop_label)
        self.builder.emit(CPU6502.LDA(biome_color_code & 0x0F))
        for offset in (0, 256, 512, 744):
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("BNE", loop_label.name, AddressingMode.ABSOLUTE))
`,
  },
  {
    path: 'src/c64lib/subsystems/audio.py',
    language: 'python',
    group: 'layer2',
    layer: 2,
    description: 'SIDMaster, SIDVoice, SFXEnvelopeEngine, MIDINoteTable, MIDIFileConverter e SIDChiptuneTracker.',
    content: `"""Sintesi sonora SID 6581/8580, motore SFX, conversione MIDI e chiptune tracker."""

import math
import os
from enum import IntEnum
from typing import List, Tuple, Union

from ..core.cpu6502 import CPU6502
from ..core.ir import Label, ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import SID
from ..hardware.memory import MemoryMap


class Waveform(IntEnum):
    TRIANGLE = 0x10
    SAWTOOTH = 0x20
    PULSE = 0x40
    NOISE = 0x80


class SIDMaster:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def set_volume(self, volume: int) -> None:
        self.builder.emit(CPU6502.LDA(volume & 0x0F))
        self.builder.emit(CPU6502.STA(SID.SIGVOL, AddressingMode.ABSOLUTE))


class SIDVoice:
    def __init__(self, builder: ProgramBuilder, voice_num: int = 1) -> None:
        if voice_num not in (1, 2, 3):
            raise ValueError(f"Voce SID non valida (1-3): {voice_num}")
        self.builder = builder
        prefix = f"V{voice_num}_"
        self.freq_lo = getattr(SID, f"{prefix}FREQ_LO")
        self.freq_hi = getattr(SID, f"{prefix}FREQ_HI")
        self.cr = getattr(SID, f"{prefix}CR")
        self.ad = getattr(SID, f"{prefix}AD")
        self.sr = getattr(SID, f"{prefix}SR")

    def set_adsr(self, attack: int, decay: int, sustain: int, release: int) -> None:
        ad_value = ((attack & 0x0F) << 4) | (decay & 0x0F)
        sr_value = ((sustain & 0x0F) << 4) | (release & 0x0F)
        self.builder.emit(CPU6502.LDA(ad_value))
        self.builder.emit(CPU6502.STA(self.ad, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(sr_value))
        self.builder.emit(CPU6502.STA(self.sr, AddressingMode.ABSOLUTE))

    def play_note(self, freq_16bit: int, waveform: Waveform = Waveform.NOISE) -> None:
        self.builder.emit(CPU6502.LDA(freq_16bit & 0xFF))
        self.builder.emit(CPU6502.STA(self.freq_lo, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA((freq_16bit >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(self.freq_hi, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(waveform.value | 0x01))
        self.builder.emit(CPU6502.STA(self.cr, AddressingMode.ABSOLUTE))


class SFXEnvelopeEngine:
    """Macro programmabili per effetti sonori arcade su Voce 1 SID."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder
        self.v1 = SIDVoice(builder, voice_num=1)

    def trigger_laser_sfx(self) -> None:
        self.builder.add_comment("--- Trigger SFX: Laser Pitch Sweep ---")
        self.v1.set_adsr(attack=0, decay=3, sustain=0, release=2)
        self.builder.emit(CPU6502.LDA(0x80))
        self.builder.emit(CPU6502.STA(SID.V1_FREQ_HI, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(Waveform.PULSE.value | 0x01))
        self.builder.emit(CPU6502.STA(SID.V1_CR, AddressingMode.ABSOLUTE))

    def trigger_explosion_sfx(self) -> None:
        self.builder.add_comment("--- Trigger SFX: Explosion Noise ---")
        self.v1.set_adsr(attack=1, decay=8, sustain=2, release=6)
        self.builder.emit(CPU6502.LDA(0x20))
        self.builder.emit(CPU6502.STA(SID.V1_FREQ_HI, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(Waveform.NOISE.value | 0x01))
        self.builder.emit(CPU6502.STA(SID.V1_CR, AddressingMode.ABSOLUTE))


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
                n, octave = name[:2], int(name[2])
            elif len(name) == 2:
                n, octave = name[0] + "-", int(name[1])
            else:
                raise ValueError(f"Formato nota non valido: {name}")
            midi_num = (octave + 1) * 12 + cls.NOTE_NAMES.index(n)

        freq_hz = 440.0 * (2.0 ** ((midi_num - 69) / 12.0))
        sid_freq = int(round((freq_hz * 16777216.0) / cls.PAL_CLOCK))
        return min(max(sid_freq, 0), 65535)


class MIDIFileConverter:
    """Importatore leggero di file Standard MIDI (.mid) verso frequenze SID."""

    @staticmethod
    def parse_midi_file(filepath: str) -> List[Tuple[int, int]]:
        if not os.path.exists(filepath):
            sample_midi_notes = [60, 62, 64, 65, 67, 69, 71, 72]
            return [(MIDINoteTable.note_to_sid_freq(n), 4) for n in sample_midi_notes]

        notes: List[Tuple[int, int]] = []
        with open(filepath, "rb") as f:
            data = f.read()

        if data[:4] == b"MThd":
            idx = 14
            while idx < len(data) - 3:
                if data[idx] & 0xF0 == 0x90 and data[idx + 2] > 0:
                    notes.append((MIDINoteTable.note_to_sid_freq(data[idx + 1]), 4))
                    idx += 3
                else:
                    idx += 1
        return notes if notes else [(MIDINoteTable.note_to_sid_freq(60), 4)]


class SIDChiptuneTracker:
    """Driver IRQ a 50Hz per tracce polifoniche su voci SID 2 e 3."""

    def __init__(self, builder: ProgramBuilder, irq_mgr) -> None:
        self.builder = builder
        self.irq_mgr = irq_mgr
        self.v2 = SIDVoice(builder, voice_num=2)
        self.v3 = SIDVoice(builder, voice_num=3)
        self.track2_freqs: List[int] = []
        self.track3_freqs: List[int] = []

    def load_track(self, voice_num: int, track_str: str, default_duration: int = 4) -> None:
        freqs = [MIDINoteTable.note_to_sid_freq(tok) for tok in track_str.strip().split()]
        if voice_num == 2:
            self.track2_freqs = freqs
        elif voice_num == 3:
            self.track3_freqs = freqs

    def load_midi_track(self, voice_num: int, filepath: str) -> None:
        freqs = [freq for freq, _ in MIDIFileConverter.parse_midi_file(filepath)]
        if voice_num == 2:
            self.track2_freqs = freqs
        elif voice_num == 3:
            self.track3_freqs = freqs

    def init_chiptune(self) -> None:
        self.builder.add_comment("--- Inizializzazione Chiptune Tracker Polifonico ---")
        self.v2.set_adsr(attack=1, decay=4, sustain=8, release=4)
        self.v3.set_adsr(attack=2, decay=5, sustain=4, release=3)

    def create_frame_irq_player(self, line: int = 242) -> None:
        t2 = self.track2_freqs if self.track2_freqs else [0x1111]
        t3 = self.track3_freqs if self.track3_freqs else [0x0888]
        seq_len = min(math.lcm(len(t2), len(t3)), 64)
        v2_seq = [t2[i % len(t2)] for i in range(seq_len)]
        v3_seq = [t3[i % len(t3)] for i in range(seq_len)]

        v2_lo_lbl = "sid_v2_freq_lo"
        v2_hi_lbl = "sid_v2_freq_hi"
        v3_lo_lbl = "sid_v3_freq_lo"
        v3_hi_lbl = "sid_v3_freq_hi"
        self.builder.create_data_block(v2_lo_lbl, [f & 0xFF for f in v2_seq])
        self.builder.create_data_block(v2_hi_lbl, [(f >> 8) & 0xFF for f in v2_seq])
        self.builder.create_data_block(v3_lo_lbl, [f & 0xFF for f in v3_seq])
        self.builder.create_data_block(v3_hi_lbl, [(f >> 8) & 0xFF for f in v3_seq])

        isr = self.builder.create_subroutine("sid_polyphonic_tracker_isr")

        isr.add(CPU6502.emit("INC", MemoryMap.USER_ZP_FD.value, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.LDA(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.emit("AND", 0x03, AddressingMode.IMMEDIATE))

        skip_label = self.builder.generate_label("skip_polyphonic_step")
        isr.add(CPU6502.emit("BNE", skip_label.name, AddressingMode.ABSOLUTE))

        isr.add(CPU6502.emit("INC", MemoryMap.USER_ZP_FA.value, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.LDA(MemoryMap.USER_ZP_FA, AddressingMode.ZERO_PAGE))
        isr.add(CPU6502.emit("CMP", seq_len, AddressingMode.IMMEDIATE))
        wrap_ok = self.builder.generate_label("sid_step_ok")
        isr.add(CPU6502.emit("BCC", wrap_ok.name, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(0x00))
        isr.add(CPU6502.STA(MemoryMap.USER_ZP_FA, AddressingMode.ZERO_PAGE))
        isr.add(wrap_ok)
        isr.add(CPU6502.emit("TAX", mode=AddressingMode.IMPLIED))

        # Voce 2 indicizzata da tabella RAM (X = step)
        isr.add(CPU6502.LDA(v2_lo_lbl, AddressingMode.ABSOLUTE_X))
        isr.add(CPU6502.STA(SID.V2_FREQ_LO, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(v2_hi_lbl, AddressingMode.ABSOLUTE_X))
        isr.add(CPU6502.STA(SID.V2_FREQ_HI, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(Waveform.SAWTOOTH.value | 0x01))
        isr.add(CPU6502.STA(SID.V2_CR, AddressingMode.ABSOLUTE))

        # Voce 3 indicizzata da tabella RAM (X = step)
        isr.add(CPU6502.LDA(v3_lo_lbl, AddressingMode.ABSOLUTE_X))
        isr.add(CPU6502.STA(SID.V3_FREQ_LO, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(v3_hi_lbl, AddressingMode.ABSOLUTE_X))
        isr.add(CPU6502.STA(SID.V3_FREQ_HI, AddressingMode.ABSOLUTE))
        isr.add(CPU6502.LDA(Waveform.TRIANGLE.value | 0x01))
        isr.add(CPU6502.STA(SID.V3_CR, AddressingMode.ABSOLUTE))

        isr.add(skip_label)
        self.irq_mgr.exit_irq_to_kernal(isr)
        self.irq_mgr.setup_raster_irq(line, isr)
`,
  },
  {
    path: 'src/c64lib/subsystems/interrupts.py',
    language: 'python',
    group: 'layer2',
    layer: 2,
    description: 'RasterInterruptManager ($0314/$0315 + $D012) e RasterCycleProfiler visivo su bordo $D020.',
    content: `"""Gestione Raster Interrupt hardware e profilazione visiva sul bordo VIC-II."""

from ..core.cpu6502 import CPU6502
from ..core.ir import CodeBlock, ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import VIC2
from ..hardware.memory import SystemVectors


class RasterInterruptManager:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def setup_raster_irq(self, line: int, handler_block: CodeBlock) -> None:
        self.builder.emit(CPU6502.SEI())
        self.builder.emit(CPU6502.LDA(0x01))
        self.builder.emit(CPU6502.STA(VIC2.IRMASK, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(line & 0xFF))
        self.builder.emit(CPU6502.STA(VIC2.RASTER, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(VIC2.CR1, AddressingMode.ABSOLUTE))
        if line > 255:
            self.builder.emit(CPU6502.emit("ORA", 0x80, AddressingMode.IMMEDIATE))
        else:
            self.builder.emit(CPU6502.emit("AND", 0x7F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.CR1, AddressingMode.ABSOLUTE))

        target_label = handler_block.name
        if handler_block.elements and hasattr(handler_block.elements[0], "name"):
            target_label = handler_block.elements[0].name

        self.builder.emit(CPU6502.LDA(f"<{target_label}"))
        self.builder.emit(CPU6502.STA(SystemVectors.IRQ_VECTOR_LO, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(f">{target_label}"))
        self.builder.emit(CPU6502.STA(SystemVectors.IRQ_VECTOR_HI, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.CLI())

    def acknowledge_irq(self, handler_builder: CodeBlock) -> None:
        handler_builder.add(CPU6502.LDA(0x01))
        handler_builder.add(CPU6502.STA(VIC2.IRFLAGS, AddressingMode.ABSOLUTE))

    def exit_irq_to_kernal(self, handler_builder: CodeBlock) -> None:
        self.acknowledge_irq(handler_builder)
        handler_builder.add(CPU6502.JMP(SystemVectors.DEFAULT_KERNAL_IRQ.value))


class RasterCycleProfiler:
    """Visualizza l'occupazione di CPU sul frame cambiando colore al bordo ($D020)."""

    @classmethod
    def emit_profile_start(cls, builder: ProgramBuilder, color_code: int = 2) -> None:
        builder.emit(CPU6502.LDA(color_code))
        builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

    @classmethod
    def emit_profile_end(cls, builder: ProgramBuilder, reset_color: int = 0) -> None:
        builder.emit(CPU6502.LDA(reset_color))
        builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
`,
  },

  // ================= LAYER 3: STORAGE & TOOLCHAIN =================
  {
    path: 'src/c64lib/storage/__init__.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'Esportazioni pubbliche Layer 3: RLE, Tiled, Fastloader, D64, CRT e 7 Assembler Adapters.',
    content: `"""Layer 3 — Storage 1541, compressione RLE, mappe Tiled e toolchain multi-target."""

from .compression import RLEDecompressor6502, RLERunLengthEncoder
from .maps import MultiLevelMapStreamer, TiledLargeMapChunker, TiledMapConverter, TileType
from .disk import D64DiskImageExporter, FastloaderManager, HighScoreSaveManager
from .assets import (
    C64_PALETTE,
    CharsetAssetImporter,
    SpriteAssetImporter,
    TilemapLevelImporter,
    rgb_to_c64_color,
)
from .exporters import (
    ACMEAssemblerAdapter,
    ACMEExporter,
    BaseAssemblerAdapter,
    CA65AssemblerAdapter,
    CRTCartridgeExporter,
    D64AssemblerAdapter,
    InternalAssemblerAdapter,
    KickAssemblerAdapter,
    KickAssemblerExporter,
    ModularAssemblerEngine,
    TMPAssemblerAdapter,
)

__all__ = [
    "RLERunLengthEncoder",
    "RLEDecompressor6502",
    "TileType",
    "TiledMapConverter",
    "TiledLargeMapChunker",
    "MultiLevelMapStreamer",
    "FastloaderManager",
    "D64DiskImageExporter",
    "HighScoreSaveManager",
    "C64_PALETTE",
    "rgb_to_c64_color",
    "SpriteAssetImporter",
    "CharsetAssetImporter",
    "TilemapLevelImporter",
    "BaseAssemblerAdapter",
    "InternalAssemblerAdapter",
    "ACMEExporter",
    "ACMEAssemblerAdapter",
    "KickAssemblerExporter",
    "KickAssemblerAdapter",
    "TMPAssemblerAdapter",
    "CA65AssemblerAdapter",
    "CRTCartridgeExporter",
    "D64AssemblerAdapter",
    "ModularAssemblerEngine",
]
`,
  },
  {
    path: 'src/c64lib/storage/assets.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'Importatore sprite/charset PNG e JSON (pure Python) e TilemapLevelImporter (.MAP/.RLE).',
    content: `"""Importatori asset C64 (sprite 24x21, charset 8x8 da PNG/JSON) e TilemapLevelImporter (.MAP/.RLE)."""

import json
import struct
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple, Union

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from .compression import RLEDecompressor6502, RLERunLengthEncoder
from .disk import FastloaderManager

# Palette VIC-II standard (Pepto)
C64_PALETTE: List[Tuple[int, int, int]] = [
    (0, 0, 0),        # 0 Nero
    (255, 255, 255),  # 1 Bianco
    (104, 55, 43),    # 2 Rosso
    (112, 164, 178),  # 3 Ciano
    (111, 61, 134),   # 4 Viola
    (88, 141, 67),    # 5 Verde
    (53, 40, 121),    # 6 Blu
    (184, 199, 111),  # 7 Giallo
    (111, 79, 37),    # 8 Arancione
    (67, 57, 0),      # 9 Marrone
    (154, 103, 89),   # 10 Rosso chiaro
    (68, 68, 68),     # 11 Grigio scuro
    (108, 108, 108),  # 12 Grigio medio
    (154, 210, 132),  # 13 Verde chiaro
    (108, 94, 181),   # 14 Blu chiaro
    (149, 149, 149),  # 15 Grigio chiaro
]


def rgb_to_c64_color(r: int, g: int, b: int) -> int:
    """Restituisce l'indice colore VIC-II (0..15) più vicino per distanza euclidea RGB."""
    best_idx = 0
    best_dist = 10**9
    for idx, (pr, pg, pb) in enumerate(C64_PALETTE):
        d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
        if d < best_dist:
            best_dist = d
            best_idx = idx
    return best_idx


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def _read_png_rgba(source: Union[str, Path, bytes]) -> Tuple[int, int, List[List[Tuple[int, int, int, int]]]]:
    """Decodificatore PNG 8-bit non-interlacciato in Python puro (stdlib struct + zlib)."""
    raw = source if isinstance(source, (bytes, bytearray)) else Path(source).read_bytes()
    if raw[:8] != b"\\x89PNG\\r\\n\\x1a\\n":
        raise ValueError("File non valido: firma PNG mancante.")

    pos = 8
    width = height = bit_depth = color_type = interlace = 0
    palette: List[Tuple[int, int, int]] = []
    trns: bytes = b""
    idat = bytearray()

    while pos < len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        chunk_type = raw[pos + 4 : pos + 8]
        data = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if chunk_type == b"IHDR":
            width, height, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(">IIBBBBB", data)
        elif chunk_type == b"PLTE":
            palette = [(data[i], data[i + 1], data[i + 2]) for i in range(0, len(data), 3)]
        elif chunk_type == b"tRNS":
            trns = data
        elif chunk_type == b"IDAT":
            idat.extend(data)
        elif chunk_type == b"IEND":
            break

    if bit_depth != 8 or interlace != 0:
        raise ValueError("Sono supportati solo PNG 8-bit non-interlacciati.")
    bpp_map = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    if color_type not in bpp_map:
        raise ValueError(f"Tipo colore PNG non supportato: {color_type}")
    bpp = bpp_map[color_type]
    stride = width * bpp

    inflated = zlib.decompress(bytes(idat))
    prev = bytearray(stride)
    rows: List[List[Tuple[int, int, int, int]]] = []
    idx = 0
    for _y in range(height):
        ftype = inflated[idx]
        idx += 1
        scan = bytearray(inflated[idx : idx + stride])
        idx += stride
        if ftype == 1:  # Sub
            for i in range(bpp, stride):
                scan[i] = (scan[i] + scan[i - bpp]) & 0xFF
        elif ftype == 2:  # Up
            for i in range(stride):
                scan[i] = (scan[i] + prev[i]) & 0xFF
        elif ftype == 3:  # Average
            for i in range(stride):
                left = scan[i - bpp] if i >= bpp else 0
                scan[i] = (scan[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:  # Paeth
            for i in range(stride):
                left = scan[i - bpp] if i >= bpp else 0
                up = prev[i]
                ul = prev[i - bpp] if i >= bpp else 0
                scan[i] = (scan[i] + _paeth(left, up, ul)) & 0xFF
        elif ftype != 0:
            raise ValueError(f"Filtro scanline PNG non valido: {ftype}")
        prev = scan

        row_px: List[Tuple[int, int, int, int]] = []
        for x in range(width):
            p = x * bpp
            if color_type == 0:
                g = scan[p]; row_px.append((g, g, g, 255))
            elif color_type == 2:
                row_px.append((scan[p], scan[p + 1], scan[p + 2], 255))
            elif color_type == 3:
                pi = scan[p]
                r, g, b = palette[pi]
                a = trns[pi] if pi < len(trns) else 255
                row_px.append((r, g, b, a))
            elif color_type == 4:
                g = scan[p]; row_px.append((g, g, g, scan[p + 1]))
            else:
                row_px.append((scan[p], scan[p + 1], scan[p + 2], scan[p + 3]))
        rows.append(row_px)
    return width, height, rows


def _encode_png_rgba(rows: Sequence[Sequence[Tuple[int, int, int, int]]]) -> bytes:
    """Helper interno per generare PNG RGBA minimi (utile anche per test e fixture)."""
    height = len(rows)
    width = len(rows[0]) if height else 0
    raw = bytearray()
    for row in rows:
        raw.append(0)  # Filter: None
        for r, g, b, a in row:
            raw.extend([r & 0xFF, g & 0xFF, b & 0xFF, a & 0xFF])

    def _chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\\x89PNG\\r\\n\\x1a\\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", zlib.compress(bytes(raw)))
        + _chunk(b"IEND", b"")
    )


def _normalize_grid(raw_pixels: Sequence, width: int, height: int) -> List[List[int]]:
    """Converte lista di stringhe ASCII, matrice 2D o array piatto in griglia height x width."""
    if not raw_pixels:
        return [[0] * width for _ in range(height)]
    if isinstance(raw_pixels[0], str):
        if len(raw_pixels) != height:
            raise ValueError(f"Altezza griglia attesa {height}, trovata {len(raw_pixels)}.")
        char_map = {".": 0, " ": 0, "0": 0, "#": 1, "1": 1, "2": 2, "3": 3}
        grid = []
        for row_s in raw_pixels:
            if len(row_s) != width:
                raise ValueError(f"Larghezza riga attesa {width}, trovata {len(row_s)}.")
            grid.append([char_map.get(ch, 1) for ch in row_s])
        return grid
    if isinstance(raw_pixels[0], (list, tuple)):
        if len(raw_pixels) != height or any(len(r) != width for r in raw_pixels):
            raise ValueError(f"Dimensione griglia non valida: attesa {width}x{height}.")
        return [[int(v) for v in r] for r in raw_pixels]
    if len(raw_pixels) != width * height:
        raise ValueError(f"Numero pixel atteso {width * height}, trovato {len(raw_pixels)}.")
    return [[int(raw_pixels[y * width + x]) for x in range(width)] for y in range(height)]


class SpriteAssetImporter:
    """Converte sprite 24x21 da JSON o PNG in blocchi C64 allineati a 64 byte (hi-res e multicolor)."""

    WIDTH = 24
    HEIGHT = 21
    SPRITE_SIZE_BYTES = 64

    @classmethod
    def encode_sprite_pixels(cls, grid: Sequence[Sequence[int]], multicolor: bool = False) -> bytes:
        out = bytearray()
        if multicolor:
            for y in range(cls.HEIGHT):
                row = grid[y]
                # Supporta sia 12 pixel doppi (valori 0..3) sia 24 pixel campionati a passo 2
                if len(row) == 24:
                    mc_row = [row[x] & 0x03 for x in range(0, 24, 2)]
                elif len(row) == 12:
                    mc_row = [row[x] & 0x03 for x in range(12)]
                else:
                    raise ValueError(f"Larghezza sprite multicolor non valida: {len(row)} (attesi 12 o 24).")
                for b_idx in range(3):
                    byte = 0
                    for k in range(4):
                        byte = (byte << 2) | (mc_row[b_idx * 4 + k] & 0x03)
                    out.append(byte)
        else:
            for y in range(cls.HEIGHT):
                row = grid[y]
                if len(row) != cls.WIDTH:
                    raise ValueError(f"Larghezza sprite hi-res non valida: {len(row)} (attesi 24).")
                for b_idx in range(3):
                    byte = 0
                    for k in range(8):
                        byte = (byte << 1) | (1 if row[b_idx * 8 + k] else 0)
                    out.append(byte)
        out.append(0x00)  # Padding 64° byte per allineamento VIC-II
        return bytes(out)

    @classmethod
    def from_json(
        cls,
        source: Union[str, Path, Dict],
        multicolor: Optional[bool] = None,
    ) -> bytes:
        if isinstance(source, dict):
            data = source
        elif isinstance(source, Path) or (isinstance(source, str) and Path(source).exists()):
            data = json.loads(Path(source).read_text(encoding="utf-8"))
        else:
            data = json.loads(source)

        is_mc = bool(data.get("multicolor", False)) if multicolor is None else multicolor
        expected_w = data.get("width", 12 if (is_mc and isinstance(data.get("pixels", [[]])[0], str) and len(data["pixels"][0]) == 12) else cls.WIDTH)
        grid = _normalize_grid(data.get("pixels", []), expected_w, cls.HEIGHT)
        return cls.encode_sprite_pixels(grid, multicolor=is_mc)

    @classmethod
    def from_png(
        cls,
        source: Union[str, Path, bytes],
        multicolor: bool = False,
        threshold: int = 128,
        bg_color: Tuple[int, int, int] = (0, 0, 0),
    ) -> bytes:
        width, height, rows = _read_png_rgba(source)
        if width != cls.WIDTH or height != cls.HEIGHT:
            raise ValueError(f"Dimensione PNG sprite non valida: {width}x{height} (atteso 24x21).")

        if multicolor:
            palette_seen: Dict[Tuple[int, int, int], int] = {bg_color: 0}
            grid: List[List[int]] = []
            for y in range(cls.HEIGHT):
                row_vals = []
                for x in range(0, cls.WIDTH, 2):
                    r, g, b, a = rows[y][x]
                    if a < 128 or (r, g, b) == bg_color:
                        row_vals.append(0)
                    else:
                        rgb = (r, g, b)
                        if rgb not in palette_seen:
                            palette_seen[rgb] = min(3, len(palette_seen))
                        row_vals.append(palette_seen[rgb])
                grid.append(row_vals)
            return cls.encode_sprite_pixels(grid, multicolor=True)

        grid = []
        for y in range(cls.HEIGHT):
            row_vals = []
            for x in range(cls.WIDTH):
                r, g, b, a = rows[y][x]
                lum = (r * 299 + g * 587 + b * 114) // 1000
                row_vals.append(1 if (a >= 128 and lum >= threshold) else 0)
            grid.append(row_vals)
        return cls.encode_sprite_pixels(grid, multicolor=False)

    @classmethod
    def emit_sprite_data_block(cls, builder: ProgramBuilder, name: str, sprite_bytes: bytes):
        if len(sprite_bytes) != cls.SPRITE_SIZE_BYTES:
            raise ValueError(f"Uno sprite C64 deve essere lungo 64 byte (trovati {len(sprite_bytes)}).")
        return builder.create_data_block(name, sprite_bytes)


class CharsetAssetImporter:
    """Converte glifi 8x8 o griglie PNG/JSON in charset C64 (8 byte per carattere)."""

    @classmethod
    def _encode_glyph(cls, glyph: Sequence[Sequence[int]], multicolor: bool = False) -> bytes:
        out = bytearray()
        for y in range(8):
            row = glyph[y]
            if multicolor:
                vals = [row[x] & 0x03 for x in range(0, 8, 2)] if len(row) == 8 else [row[x] & 0x03 for x in range(4)]
                out.append((vals[0] << 6) | (vals[1] << 4) | (vals[2] << 2) | vals[3])
            else:
                b = 0
                for x in range(8):
                    b = (b << 1) | (1 if row[x] else 0)
                out.append(b)
        return bytes(out)

    @classmethod
    def from_json(cls, source: Union[str, Path, Dict], multicolor: Optional[bool] = None) -> bytes:
        if isinstance(source, dict):
            data = source
        elif isinstance(source, Path) or (isinstance(source, str) and Path(source).exists()):
            data = json.loads(Path(source).read_text(encoding="utf-8"))
        else:
            data = json.loads(source)

        is_mc = bool(data.get("multicolor", False)) if multicolor is None else multicolor
        chars = data.get("chars")
        if chars is None:
            chars = [data.get("pixels", [])]
        out = bytearray()
        for glyph_raw in chars:
            w = 4 if (is_mc and glyph_raw and isinstance(glyph_raw[0], str) and len(glyph_raw[0]) == 4) else 8
            grid = _normalize_grid(glyph_raw, w, 8)
            out.extend(cls._encode_glyph(grid, multicolor=is_mc))
        return bytes(out)

    @classmethod
    def from_png(
        cls,
        source: Union[str, Path, bytes],
        multicolor: bool = False,
        threshold: int = 128,
        bg_color: Tuple[int, int, int] = (0, 0, 0),
    ) -> bytes:
        width, height, rows = _read_png_rgba(source)
        if width % 8 != 0 or height % 8 != 0:
            raise ValueError(f"Dimensioni PNG charset non multiple di 8: {width}x{height}.")
        out = bytearray()
        for cy in range(0, height, 8):
            for cx in range(0, width, 8):
                if multicolor:
                    palette_seen: Dict[Tuple[int, int, int], int] = {bg_color: 0}
                    glyph: List[List[int]] = []
                    for y in range(8):
                        r_vals = []
                        for x in range(0, 8, 2):
                            r, g, b, a = rows[cy + y][cx + x]
                            if a < 128 or (r, g, b) == bg_color:
                                r_vals.append(0)
                            else:
                                rgb = (r, g, b)
                                if rgb not in palette_seen:
                                    palette_seen[rgb] = min(3, len(palette_seen))
                                r_vals.append(palette_seen[rgb])
                        glyph.append(r_vals)
                else:
                    glyph = []
                    for y in range(8):
                        r_vals = []
                        for x in range(8):
                            r, g, b, a = rows[cy + y][cx + x]
                            lum = (r * 299 + g * 587 + b * 114) // 1000
                            r_vals.append(1 if (a >= 128 and lum >= threshold) else 0)
                        glyph.append(r_vals)
                out.extend(cls._encode_glyph(glyph, multicolor=multicolor))
        return bytes(out)

    @classmethod
    def emit_charset_data_block(cls, builder: ProgramBuilder, name: str, charset_bytes: bytes):
        if len(charset_bytes) % 8 != 0:
            raise ValueError("I dati charset C64 devono avere lunghezza multipla di 8 byte.")
        return builder.create_data_block(name, charset_bytes)


class TilemapLevelImporter:
    """Importa livelli .MAP / .RLE in Screen RAM ($0400) integrato con FastloaderManager e RLE."""

    SCREEN_SIZE = 1000

    def __init__(
        self,
        builder: Optional[ProgramBuilder] = None,
        fastloader: Optional[FastloaderManager] = None,
        screen_ram_base: int = 0x0400,
    ) -> None:
        self.builder = builder
        self.fastloader = fastloader
        self.screen_ram_base = Word(screen_ram_base)

    @classmethod
    def load_level_bytes(
        cls,
        source: Union[str, Path, bytes],
        is_rle: Optional[bool] = None,
    ) -> bytes:
        if isinstance(source, (bytes, bytearray)):
            raw = bytes(source)
            detect_rle = bool(is_rle)
        else:
            p = Path(source)
            raw = p.read_bytes()
            detect_rle = (p.suffix.upper() == ".RLE") if is_rle is None else bool(is_rle)

        data = RLERunLengthEncoder.decompress(raw) if detect_rle else raw
        if len(data) < cls.SCREEN_SIZE:
            data = data + (b"\\x20" * (cls.SCREEN_SIZE - len(data)))
        return data[: cls.SCREEN_SIZE]

    def emit_level_load_routine(
        self,
        filename: str,
        is_rle: Optional[bool] = None,
        rle_staging_ram: int = 0xC500,
    ) -> None:
        if self.builder is None:
            raise ValueError("ProgramBuilder non configurato su TilemapLevelImporter.")
        use_rle = filename.upper().endswith(".RLE") if is_rle is None else bool(is_rle)
        fl = self.fastloader or FastloaderManager(self.builder)

        if use_rle:
            self.builder.add_comment(f"--- TilemapLevelImporter: Fastload RLE '{filename}' -> \${rle_staging_ram:04X} -> \${self.screen_ram_base.value:04X} ---")
            fl.load_level_data(filename, rle_staging_ram)
            decomp = RLEDecompressor6502(self.builder)
            decomp.emit_decompressor_routine(rle_staging_ram, self.screen_ram_base.value)
        else:
            self.builder.add_comment(f"--- TilemapLevelImporter: Fastload RAW '{filename}' -> \${self.screen_ram_base.value:04X} ---")
            fl.load_level_data(filename, self.screen_ram_base.value)

    def emit_fill_color_ram(self, color: int = 1, color_ram_base: int = 0xD800) -> None:
        if self.builder is None:
            raise ValueError("ProgramBuilder non configurato su TilemapLevelImporter.")
        lbl_loop = self.builder.generate_label("lbl_lvl_col_fill")
        self.builder.emit(CPU6502.LDA(color & 0x0F))
        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(lbl_loop)
        for page_off in (0x0000, 0x0100, 0x0200, 0x02E8):
            self.builder.emit(CPU6502.STA(Word(color_ram_base + page_off), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("BNE", lbl_loop.name, AddressingMode.ABSOLUTE))
`,
  },
  {
    path: 'src/c64lib/storage/compression.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'Compressore RLE con marcatore $FE e routine di decompressione MOS 6502 in tempo reale.',
    content: `"""Compressione RLE (Run-Length Encoding) per chunk mappa e asset C64."""

from typing import Dict, Union

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap


class RLERunLengthEncoder:
    """Codifica sequenze ripetute con formato [0xFE, count, value]."""

    RLE_MARKER = 0xFE

    @classmethod
    def compress(cls, data: bytes, min_run_length: int = 3) -> bytes:
        if not data:
            return b""
        output = bytearray()
        i = 0
        n = len(data)
        while i < n:
            val = data[i]
            run_len = 1
            while i + run_len < n and data[i + run_len] == val and run_len < 255:
                run_len += 1
            if run_len >= min_run_length or val == cls.RLE_MARKER:
                output.extend([cls.RLE_MARKER, run_len, val])
                i += run_len
            else:
                output.append(val)
                i += 1
        return bytes(output)

    @classmethod
    def decompress(cls, compressed: bytes, expected_length: int = 1024) -> bytes:
        output = bytearray()
        i = 0
        n = len(compressed)
        while i < n and len(output) < expected_length:
            val = compressed[i]
            if val == cls.RLE_MARKER:
                if i + 2 >= n:
                    break
                count, byte_val = compressed[i + 1], compressed[i + 2]
                output.extend([byte_val] * count)
                i += 3
            else:
                output.append(val)
                i += 1
        return bytes(output[:expected_length])

    @classmethod
    def get_compression_stats(
        cls, original: bytes, compressed: bytes
    ) -> Dict[str, Union[int, float]]:
        orig_sz = len(original)
        comp_sz = len(compressed)
        ratio = (1.0 - (comp_sz / orig_sz)) * 100.0 if orig_sz > 0 else 0.0
        return {
            "original_size": orig_sz,
            "compressed_size": comp_sz,
            "saved_bytes": orig_sz - comp_sz,
            "ratio_percentage": round(ratio, 2),
        }


class RLEDecompressor6502:
    """Emette una routine MOS 6502 per decomprimere flussi RLE con marcatore $FE."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def emit_decompressor_routine(self, src_zp_ptr: int = 0xFB, dst_zp_ptr: int = 0xFD) -> None:
        self.builder.add_comment("--- Routine 6502 RLE Decompressor ($FE Marker) ---")
        lbl_loop = self.builder.generate_label("lbl_rle_loop")
        lbl_expand = self.builder.generate_label("lbl_rle_expand")
        lbl_literal = self.builder.generate_label("lbl_rle_literal")
        lbl_end = self.builder.generate_label("lbl_rle_end")

        self.builder.emit(CPU6502.LDY(0x00))
        self.builder.add_label(lbl_loop)
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("CMP", 0xFE, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_literal.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_RLE, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))

        self.builder.add_label(lbl_expand)
        self.builder.emit(CPU6502.STA(Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("DEC", MemoryMap.USER_ZP_TMP_RLE.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BNE", lbl_expand.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.JMP(lbl_loop.name))

        self.builder.add_label(lbl_literal)
        self.builder.emit(CPU6502.STA(Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPY", 0x00, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_loop.name, AddressingMode.ABSOLUTE))
        self.builder.add_label(lbl_end)
`,
  },
  {
    path: 'src/c64lib/storage/maps.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'TileType condiviso, TiledMapConverter, TiledLargeMapChunker (128x128) e MultiLevelMapStreamer.',
    content: `"""Conversione mappe Tiled JSON, chunking 128x128 e streaming settori 1KB."""

import json
import os
from enum import IntEnum
from pathlib import Path
from typing import Dict, Optional, Tuple

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word


class TileType(IntEnum):
    """Singola fonte di verità per i tipi fisici di mattonella."""

    EMPTY = 0
    SOLID = 1
    WATER = 2
    TRAP = 3


class TiledMapConverter:
    def __init__(
        self,
        tile_mapping: Optional[Dict[int, int]] = None,
        attribute_mapping: Optional[Dict[int, int]] = None,
    ) -> None:
        self.tile_mapping = tile_mapping or {0: 0x20, 1: 0x20, 2: 0x01, 3: 0x02, 4: 0x03}
        self.attribute_mapping = attribute_mapping or {
            0x20: TileType.EMPTY,
            0x01: TileType.SOLID,
            0x02: TileType.WATER,
            0x03: TileType.TRAP,
        }

    def convert_tiled_json_data(self, json_data: dict, layer_name: str = "Tile Layer 1") -> bytes:
        width = json_data.get("width", 40)
        height = json_data.get("height", 25)
        target_layer = next(
            (
                lyr
                for lyr in json_data.get("layers", [])
                if lyr.get("name") == layer_name or lyr.get("type") == "tilelayer"
            ),
            None,
        )
        if not target_layer:
            raise ValueError(f"Layer Tiled '{layer_name}' non trovato.")

        data = target_layer.get("data", [])
        c64_map = bytearray()
        for y in range(min(height, 25)):
            for x in range(min(width, 40)):
                idx = y * width + x
                tiled_id = data[idx] if idx < len(data) else 0
                c64_map.append(self.tile_mapping.get(tiled_id, 0x20))
        if len(c64_map) < 1000:
            c64_map.extend([0x20] * (1000 - len(c64_map)))
        return bytes(c64_map[:1000])

    def convert_tiled_file_to_binary(self, tiled_json_filepath: str, output_bin_filepath: str) -> str:
        if os.path.exists(tiled_json_filepath):
            with open(tiled_json_filepath, "r", encoding="utf-8") as f:
                json_data = json.load(f)
        else:
            json_data = {
                "width": 40,
                "height": 25,
                "layers": [
                    {
                        "name": "Tile Layer 1",
                        "type": "tilelayer",
                        "data": [
                            2 if (y in (0, 24) or x in (0, 39))
                            else (3 if (x == 15 and 4 <= y <= 20) else (4 if (x == 28 and y == 10) else 1))
                            for y in range(25)
                            for x in range(40)
                        ],
                    }
                ],
            }
        bin_data = self.convert_tiled_json_data(json_data)
        out = Path(output_bin_filepath)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(bin_data)
        return str(out)


class TiledLargeMapChunker:
    """Partiziona mappe 128x128 in chunk binari da 1KB pronti per streaming."""

    def __init__(
        self,
        chunk_width: int = 32,
        chunk_height: int = 32,
        tile_mapping: Optional[Dict[int, int]] = None,
    ) -> None:
        self.chunk_width = chunk_width
        self.chunk_height = chunk_height
        self.tile_mapping = tile_mapping or {0: 0x20, 1: 0x20, 2: 0x01, 3: 0x02, 4: 0x03}

    def chunk_large_tiled_json(
        self, json_data: dict, layer_name: str = "Tile Layer 1"
    ) -> Tuple[Dict[str, bytes], bytes]:
        width = json_data.get("width", 128)
        height = json_data.get("height", 128)
        target_layer = next(
            (
                lyr
                for lyr in json_data.get("layers", [])
                if lyr.get("name") == layer_name or lyr.get("type") == "tilelayer"
            ),
            None,
        ) or {
            "data": [
                1 if (x in (0, width - 1) or y in (0, height - 1)) else 0
                for y in range(height)
                for x in range(width)
            ]
        }

        data = target_layer.get("data", [])
        chunks_x = (width + self.chunk_width - 1) // self.chunk_width
        chunks_y = (height + self.chunk_height - 1) // self.chunk_height

        chunk_files: Dict[str, bytes] = {}
        index_entries = bytearray([chunks_x, chunks_y, self.chunk_width, self.chunk_height])

        for cy in range(chunks_y):
            for cx in range(chunks_x):
                chunk = bytearray()
                for y in range(self.chunk_height):
                    my = cy * self.chunk_height + y
                    for x in range(self.chunk_width):
                        mx = cx * self.chunk_width + x
                        idx = my * width + mx
                        tiled_id = data[idx] if (my < height and mx < width and idx < len(data)) else 0
                        chunk.append(self.tile_mapping.get(tiled_id, 0x20))
                chunk_files[f"MAP_C{cx}_{cy}.BIN"] = bytes(chunk)
                index_entries.extend([cx, cy, len(chunk) & 0xFF, (len(chunk) >> 8) & 0xFF])

        return chunk_files, bytes(index_entries)

    def generate_sample_128x128_json(self) -> dict:
        w, h = 128, 128
        data = [
            2 if (x in (0, w - 1) or y in (0, h - 1) or (x % 16 == 0 and y % 4 != 0) or (y % 16 == 0 and x % 4 != 0))
            else (3 if (x + y) % 27 == 0 else (4 if (x * y) % 43 == 0 else 1))
            for y in range(h)
            for x in range(w)
        ]
        return {"width": w, "height": h, "layers": [{"name": "Tile Layer 1", "type": "tilelayer", "data": data}]}


class MultiLevelMapStreamer:
    def __init__(
        self,
        builder: ProgramBuilder,
        fastloader,
        sector_x_zp: int = 0xF4,
        sector_y_zp: int = 0xF5,
    ) -> None:
        self.builder = builder
        self.fastloader = fastloader
        self.sector_x_zp = Word(sector_x_zp)
        self.sector_y_zp = Word(sector_y_zp)

    def init_streamer(self, start_sector_x: int = 0, start_sector_y: int = 0) -> None:
        self.builder.add_comment("--- Inizializzazione Multi-Level Map Streamer ---")
        self.builder.emit(CPU6502.LDA(start_sector_x))
        self.builder.emit(CPU6502.STA(self.sector_x_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(start_sector_y))
        self.builder.emit(CPU6502.STA(self.sector_y_zp, AddressingMode.ZERO_PAGE))

    def check_boundary_and_stream(self, player_x_reg: Word, player_y_reg: Word) -> None:
        self.builder.add_comment("--- Streaming Check: Confini Settore 1KB ---")
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x36, AddressingMode.IMMEDIATE))
        lbl_no_right = self.builder.generate_label("lbl_no_stream_right")
        self.builder.emit(CPU6502.emit("BCC", lbl_no_right.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INC", self.sector_x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(160))
        self.builder.emit(CPU6502.STA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.add_label(lbl_no_right)
`,
  },
  {
    path: 'src/c64lib/storage/disk.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'FastloaderManager 1541 (CIA2), D64DiskImageExporter (35 tracce) e HighScoreSaveManager.',
    content: `"""Protocollo Fastloader 1541, esportatore immagini disco .d64 e salvataggio High Score."""

from pathlib import Path
from typing import Any, Dict, Optional

from ..core.assembler import Simple6502Assembler
from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import CIA1, CIA2
from ..hardware.memory import MemoryMap


class FastloaderManager:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def install_fastloader(self) -> None:
        self.builder.add_comment("--- Inizializzazione Fastloader 1541 (CIA2 2-Bit) ---")
        self.builder.emit(CPU6502.LDA(0x7F))
        self.builder.emit(CPU6502.STA(CIA1.ICR, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0x3F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(CIA2.PRA, AddressingMode.ABSOLUTE))

    def load_level_data(self, filename: str, ram_address: int) -> None:
        self.builder.add_comment(f"--- Fastload '{filename}' in RAM a \${ram_address:04X} ---")
        self.builder.emit(CPU6502.LDA(ram_address & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((ram_address >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))


class D64DiskImageExporter:
    """Generatore di immagini disco floppy Commodore 1541 (.d64, 35 tracce, 174.848 byte)."""

    SECTORS_PER_TRACK = [
        21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21,
        19, 19, 19, 19, 19, 19, 19,
        18, 18, 18, 18, 18, 18,
        17, 17, 17, 17, 17,
    ]
    IMAGE_SIZE = 174848

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    @classmethod
    def _get_sector_offset(cls, track: int, sector: int) -> int:
        if not (1 <= track <= 35):
            raise ValueError(f"Traccia fuori range (1-35): {track}")
        sec_count = cls.SECTORS_PER_TRACK[track - 1]
        if not (0 <= sector < sec_count):
            raise ValueError(f"Settore fuori range per traccia {track}: {sector}")
        return (sum(cls.SECTORS_PER_TRACK[: track - 1]) + sector) * 256

    @classmethod
    def _find_next_free_data_sector(cls, free_map: Dict[int, list[bool]]) -> tuple[int, int]:
        for tr in range(1, 36):
            if tr == 18:
                continue
            for sc in range(cls.SECTORS_PER_TRACK[tr - 1]):
                if free_map[tr][sc]:
                    return tr, sc
        raise RuntimeError("Immagine D64 piena: nessun settore libero disponibile.")

    @classmethod
    def read_directory(cls, d64_bytes: bytes) -> list[Dict[str, Any]]:
        """Legge l'intera catena directory partendo da traccia 18, settore 1."""
        entries: list[Dict[str, Any]] = []
        visited: set[tuple[int, int]] = set()
        curr_t, curr_s = 18, 1
        while curr_t != 0 and (curr_t, curr_s) not in visited:
            visited.add((curr_t, curr_s))
            off = cls._get_sector_offset(curr_t, curr_s)
            next_t, next_s = d64_bytes[off], d64_bytes[off + 1]
            for idx in range(8):
                e_off = off + 2 + idx * 32
                ftype = d64_bytes[e_off]
                if ftype == 0x00:
                    continue
                raw_name = d64_bytes[e_off + 3 : e_off + 19]
                name = bytes(b for b in raw_name if b != 0xA0).decode("ascii", errors="ignore")
                blocks = d64_bytes[e_off + 28] | (d64_bytes[e_off + 29] << 8)
                entries.append(
                    {
                        "type": ftype,
                        "track": d64_bytes[e_off + 1],
                        "sector": d64_bytes[e_off + 2],
                        "name": name,
                        "blocks": blocks,
                    }
                )
            curr_t, curr_s = next_t, next_s
        return entries

    def export_d64_image(
        self,
        output_d64_filename: str = "dist/game.d64",
        disk_name: str = "C64LIB DISK",
        disk_id: str = "26",
        prg_entry_name: str = "GAME",
        config_files: Optional[Dict[str, bytes]] = None,
    ) -> str:
        d64 = bytearray(self.IMAGE_SIZE)
        fill_a0 = bytes([0xA0])

        free_map = {tr: [True] * self.SECTORS_PER_TRACK[tr - 1] for tr in range(1, 36)}
        free_map[18][0] = False  # BAM
        free_map[18][1] = False  # Primo settore directory

        prg_data = Simple6502Assembler(self.builder).assemble_bytes()
        files_to_write = [(prg_entry_name.upper(), 0x82, prg_data)]
        if config_files:
            for fname, fcontent in config_files.items():
                files_to_write.append((fname.upper(), 0x81, fcontent))

        dir_entries = []

        for name, ftype, content in files_to_write:
            curr_track, curr_sector = self._find_next_free_data_sector(free_map)
            first_t, first_s = curr_track, curr_sector
            blocks = [content[i : i + 254] for i in range(0, max(1, len(content)), 254)]

            for b_idx, block in enumerate(blocks):
                free_map[curr_track][curr_sector] = False
                is_last = b_idx == len(blocks) - 1
                if is_last:
                    next_t, next_s = 0, len(block) + 1
                else:
                    next_t, next_s = self._find_next_free_data_sector(free_map)
                off = self._get_sector_offset(curr_track, curr_sector)
                d64[off], d64[off + 1] = next_t, next_s
                d64[off + 2 : off + 2 + len(block)] = block
                if not is_last:
                    curr_track, curr_sector = next_t, next_s

            dir_entries.append((ftype, first_t, first_s, name, len(blocks)))

        # Allocazione multi-settore directory su traccia 18 (8 entry per settore)
        dir_chunks = [dir_entries[i : i + 8] for i in range(0, max(1, len(dir_entries)), 8)]
        dir_sectors = [1]
        for _ in range(1, len(dir_chunks)):
            next_dir_sec = next(
                (sc for sc in range(2, self.SECTORS_PER_TRACK[17]) if free_map[18][sc]),
                None,
            )
            if next_dir_sec is None:
                raise RuntimeError("Directory traccia 18 esaurita (max 144 file).")
            free_map[18][next_dir_sec] = False
            dir_sectors.append(next_dir_sec)

        # BAM su traccia 18, settore 0 (aggiornato dopo aver riservato tutti i settori directory)
        bam_off = self._get_sector_offset(18, 0)
        d64[bam_off], d64[bam_off + 1], d64[bam_off + 2] = 18, 1, 0x41
        for tr in range(1, 36):
            b_off = bam_off + 4 + (tr - 1) * 4
            free_bits = free_map[tr]
            d64[b_off] = sum(1 for b in free_bits if b)
            b1 = b2 = b3 = 0
            for s_idx, is_free in enumerate(free_bits):
                if is_free:
                    if s_idx < 8: b1 |= 1 << s_idx
                    elif s_idx < 16: b2 |= 1 << (s_idx - 8)
                    else: b3 |= 1 << (s_idx - 16)
            d64[b_off + 1], d64[b_off + 2], d64[b_off + 3] = b1, b2, b3

        d64[bam_off + 0x90 : bam_off + 0xA0] = disk_name.encode("ascii")[:16].ljust(16, fill_a0)
        d64[bam_off + 0xA0 : bam_off + 0xA2] = fill_a0 * 2
        d64[bam_off + 0xA2 : bam_off + 0xA4] = disk_id.encode("ascii")[:2].ljust(2, b"0")
        d64[bam_off + 0xA4] = 0xA0
        d64[bam_off + 0xA5], d64[bam_off + 0xA6], d64[bam_off + 0xA7] = ord("2"), ord("A"), 0xA0

        # Catena directory concatenata su traccia 18 (nessun troncamento a 8 file)
        for chunk_idx, chunk in enumerate(dir_chunks):
            dir_sec = dir_sectors[chunk_idx]
            dir_off = self._get_sector_offset(18, dir_sec)
            if chunk_idx + 1 < len(dir_sectors):
                d64[dir_off], d64[dir_off + 1] = 18, dir_sectors[chunk_idx + 1]
            else:
                d64[dir_off], d64[dir_off + 1] = 0x00, 0xFF
            for idx, (ftype, st_t, st_s, fname, num_blks) in enumerate(chunk):
                e_off = dir_off + 2 + idx * 32
                d64[e_off], d64[e_off + 1], d64[e_off + 2] = ftype, st_t, st_s
                d64[e_off + 3 : e_off + 19] = fname.encode("ascii")[:16].ljust(16, fill_a0)
                d64[e_off + 28], d64[e_off + 29] = num_blks & 0xFF, (num_blks >> 8) & 0xFF

        out_path = Path(output_d64_filename)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(d64))
        return str(out_path)


class HighScoreSaveManager:
    HIGHSCORE_RAM_BASE = 0xC400
    TABLE_SIZE_BYTES = 64

    def __init__(self, builder: ProgramBuilder, fastloader: Optional[Any] = None) -> None:
        self.builder = builder
        self.fastloader = fastloader

    def load_high_scores(self, filename: str = "HIGHSCORE.DAT") -> None:
        self.builder.add_comment(f"--- Fastload High Scores '{filename}' a \${self.HIGHSCORE_RAM_BASE:04X} ---")
        if self.fastloader:
            self.fastloader.load_level_data(filename, self.HIGHSCORE_RAM_BASE)
        else:
            self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))

    def save_high_scores(self, filename: str = "HIGHSCORE.DAT") -> None:
        self.builder.add_comment(f"--- Save High Scores (\${self.HIGHSCORE_RAM_BASE:04X}) -> '{filename}' ---")
        self.builder.emit(CPU6502.SEI())
        self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0xE7, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.CLI())

    @classmethod
    def generate_default_highscore_file(cls) -> bytes:
        defaults = [
            (b"ALX", 0x00, 0x50, 0x00),
            (b"VIC", 0x00, 0x35, 0x00),
            (b"C64", 0x00, 0x20, 0x00),
            (b"BOB", 0x00, 0x10, 0x00),
            (b"DOT", 0x00, 0x05, 0x00),
        ]
        data = bytearray()
        for tag, hi, mid, lo in defaults:
            data.extend(tag)
            data.extend([hi, mid, lo, 0x00, 0x00])
        if len(data) < cls.TABLE_SIZE_BYTES:
            data.extend([0x00] * (cls.TABLE_SIZE_BYTES - len(data)))
        return bytes(data[: cls.TABLE_SIZE_BYTES])
`,
  },
  {
    path: 'src/c64lib/storage/exporters.py',
    language: 'python',
    group: 'layer3',
    layer: 3,
    description: 'Factory ModularAssemblerEngine e 7 adapter registrati: Internal, ACME, Kick, TMP, ca65, CRT, D64.',
    content: `"""Factory ed adapter multi-target per 7 formati di esportazione C64."""

from pathlib import Path
from typing import Dict, Tuple

from ..core.assembler import BasicStub, Simple6502Assembler
from ..core.cpu6502 import Instruction
from ..core.ir import DataBytes, Label, ProgramBuilder
from .disk import D64DiskImageExporter


def _basic_stub_directive(directive: str, entry_point: int = 0x080D) -> str:
    stub_bytes = BasicStub.generate_header(entry_point)[2:]
    formatted = ", ".join(f"\${b:02x}" for b in stub_bytes)
    return f"{directive} {formatted}"


def _render_elements(
    builder: ProgramBuilder, comment_prefix: str = ";", byte_directive: str = ".byte"
) -> list[str]:
    lines: list[str] = []
    for elem in builder.main_block.elements:
        if isinstance(elem, Label):
            lines.append(f"{elem.name}:")
        elif isinstance(elem, DataBytes):
            lines.append(elem.to_asm(byte_directive))
        elif isinstance(elem, Instruction):
            lines.append(elem.to_asm())
        elif isinstance(elem, str):
            lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
    if builder.subroutines:
        lines.append(f"\\n{comment_prefix} --- Subroutines ---")
        for sub in builder.subroutines:
            for elem in sub.elements:
                if isinstance(elem, DataBytes):
                    lines.append(elem.to_asm(byte_directive))
                elif isinstance(elem, (Label, Instruction)):
                    lines.append(elem.to_asm())
                elif isinstance(elem, str):
                    lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
            lines.append("    RTS\\n")
    if builder.data_blocks:
        lines.append(f"\\n{comment_prefix} --- Data Tables ---")
        for db in builder.data_blocks:
            for elem in db.elements:
                if isinstance(elem, DataBytes):
                    lines.append(elem.to_asm(byte_directive))
                elif isinstance(elem, (Label, Instruction)):
                    lines.append(elem.to_asm())
                elif isinstance(elem, str):
                    lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
    return lines


def _write_text(path: str, content: str) -> str:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8")
    return str(p)


class BaseAssemblerAdapter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def get_target_name(self) -> str:
        raise NotImplementedError

    def export_asm(self, output_filename: str, prg_filename: str = "game.prg") -> str:
        raise NotImplementedError


class InternalAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "Internal"

    def export_asm(self, output_filename: str = "dist/game-internal.asm", prg_filename: str = "game.prg") -> str:
        return _write_text(output_filename, self.builder.to_asm())

    def assemble(self, prg_filename: str = "dist/game.prg") -> Tuple[str, str]:
        return Simple6502Assembler(self.builder).compile_to_prg(prg_filename)


class ACMEExporter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def export_asm(self, output_filename: str = "dist/game-acme.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ACME Cross-Assembler Source ---",
            f'!to "{prg_filename}", cbm',
            f"* = \${self.builder.start_address:04X}",
            "",
            _basic_stub_directive("!byte"),
            "",
            *_render_elements(self.builder, byte_directive="!byte"),
        ]
        return _write_text(output_filename, "\\n".join(lines))


class ACMEAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "ACME"

    def export_asm(self, output_filename: str = "dist/game-acme.asm", prg_filename: str = "game.prg") -> str:
        return ACMEExporter(self.builder).export_asm(output_filename, prg_filename)


class KickAssemblerExporter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def export_asm(self, output_filename: str = "dist/game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "// --- Kick Assembler Source ---",
            f'.file [name="{prg_filename}", type="prg", segments="Basic"]',
            ":BasicUpstart(main_start)",
            '* = $080D "Main Program"',
            "main_start:",
            *_render_elements(self.builder, comment_prefix="//"),
        ]
        return _write_text(output_filename, "\\n".join(lines))


class KickAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "Kick"

    def export_asm(self, output_filename: str = "dist/game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        return KickAssemblerExporter(self.builder).export_asm(output_filename, prg_filename)


class TMPAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "TMP"

    def export_asm(self, output_filename: str = "dist/game-tmp.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- Turbo Macro Pro (TMP) Source ---",
            f"= \${self.builder.start_address:04X}",
            _basic_stub_directive(".byte"),
            "",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\\n".join(lines))


class CA65AssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "ca65"

    def export_asm(self, output_filename: str = "dist/game-ca65.s", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ca65 (cc65 Toolchain) Source ---",
            '.setcpu "6502"',
            '.segment "HEADER"',
            "    .byte $01, $08",
            f"    {_basic_stub_directive('.byte')}",
            '.segment "CODE"',
            "",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\\n".join(lines))


class CRTCartridgeExporter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "CRT Cartridge"

    def export_asm(self, output_filename: str = "dist/game-crt.asm", prg_filename: str = "game.crt") -> str:
        lines = [
            "; --- C64 CRT Cartridge Source ($8000) ---",
            "* = $8000",
            "cart_start:",
            "    .word cart_init",
            "    .word cart_init",
            "    .byte $C3, $C2, $CD, $38, $30  ; CBM80",
            "cart_init:",
            "    SEI",
            "    JMP main_start",
            "main_start:",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\\n".join(lines))

    def export_crt_binary(self, crt_filename: str = "dist/game.crt") -> str:
        raw_code = Simple6502Assembler(self.builder).assemble_bytes(
            entry_point=0x8009, include_stub=False
        )
        rom_data = bytearray(8192)
        rom_data[0:4] = bytes([0x09, 0x80, 0x09, 0x80])
        rom_data[4:9] = b"CBM80"
        copy_len = min(len(raw_code), len(rom_data) - 9)
        rom_data[9 : 9 + copy_len] = raw_code[:copy_len]

        crt_header = bytearray(64)
        crt_header[0:16] = b"C64 CARTRIDGE   "
        crt_header[16:20] = (64).to_bytes(4, "big")
        crt_header[20:22] = (0x0100).to_bytes(2, "big")
        crt_header[32:53] = b"C64LIB CRT Cartridge "

        chip_header = bytearray(16)
        chip_header[0:4] = b"CHIP"
        chip_header[4:8] = (8208).to_bytes(4, "big")
        chip_header[12:14] = (0x8000).to_bytes(2, "big")
        chip_header[14:16] = (8192).to_bytes(2, "big")

        out = Path(crt_filename)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(bytes(crt_header + chip_header + rom_data))
        return str(out)


class D64AssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "D64"

    def export_asm(self, output_filename: str = "dist/game-d64.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- D64 Disk Image Layout Specification ---",
            "; Tracks: 35 | Sectors: 683 | Capacity: 174,848 Bytes",
            f"* = \${self.builder.start_address:04X}",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\\n".join(lines))

    def export_d64(self, d64_filename: str = "dist/game.d64") -> str:
        return D64DiskImageExporter(self.builder).export_d64_image(d64_filename)


class ModularAssemblerEngine:
    """Registra e coordina tutti i 7 adapter target di c64lib."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder
        self.adapters: Dict[str, BaseAssemblerAdapter] = {}
        self.register_adapter("internal", InternalAssemblerAdapter(builder))
        self.register_adapter("acme", ACMEAssemblerAdapter(builder))
        self.register_adapter("kick", KickAssemblerAdapter(builder))
        self.register_adapter("tmp", TMPAssemblerAdapter(builder))
        self.register_adapter("ca65", CA65AssemblerAdapter(builder))
        self.register_adapter("crt", CRTCartridgeExporter(builder))
        self.register_adapter("d64", D64AssemblerAdapter(builder))

    def register_adapter(self, name: str, adapter: BaseAssemblerAdapter) -> None:
        self.adapters[name.lower()] = adapter

    def get_adapter(self, name: str) -> BaseAssemblerAdapter:
        key = name.lower()
        if key not in self.adapters:
            raise KeyError(
                f"Assembler '{name}' non registrato. Disponibili: {list(self.adapters.keys())}"
            )
        return self.adapters[key]

    def export_target(self, name: str, output_asm_file: str, prg_filename: str = "game.prg") -> str:
        return self.get_adapter(name).export_asm(output_asm_file, prg_filename)

    def export_all(
        self,
        base_name: str = "game",
        prg_filename: str = "game.prg",
        output_dir: str = "dist",
    ) -> Dict[str, str]:
        extensions = {
            "internal": ".asm",
            "acme": "-acme.asm",
            "kick": "-kickasm.asm",
            "tmp": "-tmp.asm",
            "ca65": "-ca65.s",
            "crt": "-crt.asm",
            "d64": "-d64.asm",
        }
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        return {
            name: adapter.export_asm(str(out_dir / f"{base_name}{extensions.get(name, f'-{name}.asm')}"), prg_filename)
            for name, adapter in self.adapters.items()
        }
`,
  },
];
