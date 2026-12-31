"""Gestione stati di gioco, punteggio BCD e vite residue."""

from ..core.cpu6502 import CPU6502
from ..core.ir import Condition, ProgramBuilder
from ..core.types import AddressingMode, Word


class GameStateManager:
    STATE_TITLE = 0
    STATE_PLAYING = 1
    STATE_GAMEOVER = 2
    STATE_NAME_ENTRY = 3

    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, state_zp_addr: int = 0xFE) -> None:
        self.builder = builder
        self.state_addr = Word(state_zp_addr)

    def set_state(self, state_val: int) -> None:
        self.builder.emit(CPU6502.LDA(state_val))
        self.builder.emit(CPU6502.STA(self.state_addr, AddressingMode.ZERO_PAGE))

    def check_state(self, expected_state: int) -> Condition:
        self.builder.emit(CPU6502.LDA(self.state_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", expected_state, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def draw_text(self, text: str, screen_offset: int, color: int = 1) -> None:
        for i, char in enumerate(text.upper()):
            ascii_val = ord(char)
            if 65 <= ascii_val <= 90:
                code = ascii_val - 64
            elif 48 <= ascii_val <= 57 or ascii_val in (32, 45):
                code = ascii_val
            else:
                code = 32
            self.builder.emit(CPU6502.LDA(code))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))


class BoundedScoreManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, score_zp_addr: int = 0xFB) -> None:
        self.builder = builder
        self.score_addr = Word(score_zp_addr)

    def init_score(self, screen_offset: int = 34, color: int = 1) -> None:
        self.builder.add_comment("--- Inizializzazione Punteggio BCD ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))
        for i in range(6):
            self.builder.emit(CPU6502.LDA(0x30))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))

    def add_score_bcd(self, bcd_value: int, screen_offset: int = 34) -> None:
        self.builder.add_comment(f"--- Aggiunta Punteggio BCD: +{bcd_value:02X} ---")
        self.builder.emit(CPU6502.SED())
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.ADC(bcd_value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.CLD())
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + 5), AddressingMode.ABSOLUTE))


class LivesManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, lives_zp_addr: int = 0xFC) -> None:
        self.builder = builder
        self.lives_addr = Word(lives_zp_addr)

    def init_lives(self, initial_lives: int = 3, screen_offset: int = 0, color: int = 7) -> None:
        self.builder.add_comment(f"--- Inizializzazione Vite ({initial_lives}) ---")
        self.builder.emit(CPU6502.LDA(initial_lives))
        self.builder.emit(CPU6502.STA(self.lives_addr, AddressingMode.ZERO_PAGE))
        for i in range(initial_lives):
            self.builder.emit(CPU6502.LDA(0x53))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))

    def decrement_lives(self, screen_offset: int = 0) -> Condition:
        self.builder.add_comment("--- Decremento Vita su Impatto ---")
        self.builder.emit(CPU6502.emit("DEC", self.lives_addr.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDX(self.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x20))
        self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(self.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", 0x00, AddressingMode.IMMEDIATE))
        return Condition.EQUAL
