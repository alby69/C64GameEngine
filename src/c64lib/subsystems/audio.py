"""Sintesi sonora SID 6581/8580, motore SFX, conversione MIDI e chiptune tracker."""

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
