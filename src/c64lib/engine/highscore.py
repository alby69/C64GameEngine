"""Classifica Top 5 High Score (ScreenCode + BCD) e inserimento iniziali A-Z via Joystick Port 2."""

from typing import Any, Optional

from ..core.cpu6502 import CPU6502
from ..core.ir import IfBlock, ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.input import JoystickPort2
from .state import GameStateManager


class HighScoreTable:
    HIGHSCORE_RAM_BASE = 0xC400
    ENTRY_STRIDE = 8
    MAX_ENTRIES = 5

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def _emit_store_char(self, addr: int, color: int) -> None:
        self.builder.emit(CPU6502.STA(Word(0x0400 + addr), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(color))
        self.builder.emit(CPU6502.STA(Word(0xD800 + addr), AddressingMode.ABSOLUTE))

    def render_table(self, screen_offset: int = 40 * 16 + 8, color: int = 3) -> None:
        self.builder.add_comment("--- Render High Score Table (ScreenCode + BCD 6 cifre) ---")
        for row in range(self.MAX_ENTRIES):
            src_base = self.HIGHSCORE_RAM_BASE + row * self.ENTRY_STRIDE
            dst_base = screen_offset + row * 40

            # 3 iniziali ASCII -> ScreenCode (A-Z: $41-$5A -> $01-$1A)
            for col in range(3):
                lbl_keep = self.builder.generate_label(f"lbl_hs_chr_{row}_{col}")
                self.builder.emit(CPU6502.LDA(Word(src_base + col), AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("CMP", 0x41, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("BCC", lbl_keep.name, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("CMP", 0x5B, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("BCS", lbl_keep.name, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.SEC())
                self.builder.emit(CPU6502.SBC(0x40, AddressingMode.IMMEDIATE))
                self.builder.add_label(lbl_keep)
                self._emit_store_char(dst_base + col, color)

            # Spazio separatore
            self.builder.emit(CPU6502.LDA(0x20))
            self._emit_store_char(dst_base + 3, color)

            # 3 byte BCD -> 6 cifre decimali ($30-$39)
            for b_idx in range(3):
                score_addr = Word(src_base + 3 + b_idx)
                col_base = dst_base + 4 + b_idx * 2
                # Nibble alto
                self.builder.emit(CPU6502.LDA(score_addr, AddressingMode.ABSOLUTE))
                for _ in range(4):
                    self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
                self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
                self._emit_store_char(col_base, color)
                # Nibble basso
                self.builder.emit(CPU6502.LDA(score_addr, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
                self._emit_store_char(col_base + 1, color)


class HighScoreNameEntryScreen:
    ENTRY_RAM_ADDR = 0xC440

    def __init__(
        self, builder: ProgramBuilder, joy2: JoystickPort2, active_slot_zp: int = 0xF3
    ) -> None:
        self.builder = builder
        self.joy2 = joy2
        self.active_slot_zp = Word(active_slot_zp)

    def init_entry_screen(self, screen_ram: int = 0x0400) -> None:
        self.builder.add_comment("--- Inizializzazione Schermata High Score Name Entry ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x01))
        for offset in range(3):
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR + offset), AddressingMode.ABSOLUTE))

    def update_entry_controls(
        self, state_mgr: GameStateManager, save_mgr: Optional[Any] = None
    ) -> None:
        self.builder.add_comment("--- Controlli Joystick Name Entry (LEFT/RIGHT Slot 0..2, UP/DOWN A-Z, FIRE) ---")

        # Selezione slot attivo 0..2
        with IfBlock(self.builder, self.joy2.is_pressed_left()):
            self.builder.emit(CPU6502.LDA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.emit("CMP", 0x00, AddressingMode.IMMEDIATE))
            skip_left = self.builder.generate_label("lbl_skip_slot_left")
            self.builder.emit(CPU6502.emit("BEQ", skip_left.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("DEC", self.active_slot_zp.value, AddressingMode.ZERO_PAGE))
            self.builder.add_label(skip_left)

        with IfBlock(self.builder, self.joy2.is_pressed_right()):
            self.builder.emit(CPU6502.LDA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
            skip_right = self.builder.generate_label("lbl_skip_slot_right")
            self.builder.emit(CPU6502.emit("BCS", skip_right.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("INC", self.active_slot_zp.value, AddressingMode.ZERO_PAGE))
            self.builder.add_label(skip_right)

        self.builder.emit(CPU6502.LDX(self.active_slot_zp, AddressingMode.ZERO_PAGE))

        with IfBlock(self.builder, self.joy2.is_pressed_up()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 27, AddressingMode.IMMEDIATE))
            skip_up = self.builder.generate_label("lbl_skip_wrap_up")
            self.builder.emit(CPU6502.emit("BCC", skip_up.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(0x01))
            self.builder.add_label(skip_up)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_pressed_down()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 0, AddressingMode.IMMEDIATE))
            skip_dn = self.builder.generate_label("lbl_skip_wrap_dn")
            self.builder.emit(CPU6502.emit("BNE", skip_dn.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(26))
            self.builder.add_label(skip_dn)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_fire_pressed()):
            self.builder.add_comment("--- Confirmation & Floppy Save Trigger ---")
            if save_mgr:
                save_mgr.save_high_scores("HIGHSCORE.DAT")
            state_mgr.set_state(GameStateManager.STATE_TITLE)
