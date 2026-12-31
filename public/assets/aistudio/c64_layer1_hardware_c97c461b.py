import os
import struct
from enum import Enum, auto, IntEnum
from typing import List, Union, Optional, Dict, Tuple

from c64_layer0_core import Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock, ProgramBuilder, Condition, BranchHelper, IfBlock, BasicStub

class MemoryMap:
    D6510 = Word(0x0000)
    R6510 = Word(0x0001)
    USER_ZP_F8 = Word(0x00F8)  # SFX Step Index
    USER_ZP_F9 = Word(0x00F9)  # SFX Active Flag
    USER_ZP_FA = Word(0x00FA)  # Step melodia SID
    USER_ZP_FB = Word(0x00FB)  # Punteggio
    USER_ZP_FC = Word(0x00FC)  # Vite
    USER_ZP_FD = Word(0x00FD)  # Frame tick
    USER_ZP_FE = Word(0x00FE)  # Game State (0=Title, 1=Playing, 2=GameOver)
    FREE_RAM_START = Word(0xC000)


class SystemVectors:
    IRQ_VECTOR_LO = Word(0x0314)
    IRQ_VECTOR_HI = Word(0x0315)
    DEFAULT_KERNAL_IRQ = Word(0xEA31)


class VIC2:
    BASE = Word(0xD000)
    SP0X = Word(0xD000)
    SP0Y = Word(0xD001)
    SP1X = Word(0xD002)
    SP1Y = Word(0xD003)
    MSB_X = Word(0xD010)
    CR1 = Word(0xD011)
    CR2 = Word(0xD016)
    RASTER = Word(0xD012)
    SPENA = Word(0xD015)
    BORDERCOLOR = Word(0xD020)
    BGCOLOR0 = Word(0xD021)
    IRFLAGS = Word(0xD019)
    IRMASK = Word(0xD01A)
    SPSPLCL = Word(0xD01E)
    SP0COL = Word(0xD027)
    SP1COL = Word(0xD028)


class SID:
    BASE = Word(0xD400)
    V1_FREQ_LO = Word(0xD400)
    V1_FREQ_HI = Word(0xD401)
    V1_PW_LO   = Word(0xD402)
    V1_PW_HI   = Word(0xD403)
    V1_CR      = Word(0xD404)
    V1_AD      = Word(0xD405)
    V1_SR      = Word(0xD406)

    V2_FREQ_LO = Word(0xD407)
    V2_FREQ_HI = Word(0xD408)
    V2_PW_LO   = Word(0xD409)
    V2_PW_HI   = Word(0xD40A)
    V2_CR      = Word(0xD40B)
    V2_AD      = Word(0xD40C)
    V2_SR      = Word(0xD40D)

    V3_FREQ_LO = Word(0xD40E)
    V3_FREQ_HI = Word(0xD40F)
    V3_PW_LO   = Word(0xD410)
    V3_PW_HI   = Word(0xD411)
    V3_CR      = Word(0xD412)
    V3_AD      = Word(0xD413)
    V3_SR      = Word(0xD414)

    SIGVOL     = Word(0xD418)


class CIA1:
    BASE = Word(0xDC00)
    PRA  = Word(0xDC00)
    PRB  = Word(0xDC01)


class Kernal:
    CHROUT = Word(0xFFD2)
    GETIN  = Word(0xFFE4)


# ==============================================================================
# LAYER 2: INTERMEDIATE REPRESENTATION (IR) & CONTROL FLOW
# ==============================================================================


class JoystickPort2:
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def read_port(self):
        self.builder.emit(CPU6502.LDA(CIA1.PRA, AddressingMode.ABSOLUTE))

    def is_pressed_up(self) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", 0x01, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_pressed_down(self) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", 0x02, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_pressed_left(self) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", 0x04, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_pressed_right(self) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", 0x08, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_fire_pressed(self) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", 0x10, AddressingMode.IMMEDIATE))
        return Condition.EQUAL



class CIA2:
    BASE = Word(0xDD00)
    PRA  = Word(0xDD00)
    PRB  = Word(0xDD01)
