"""Rilevamento collisioni 2D su mattonelle Screen RAM ($0400) via row * 40 + col."""

from typing import Tuple

from ..core.cpu6502 import CPU6502
from ..core.ir import Label, ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap
from .sprites import SpriteMultiplexerManager


def _emit_screen_ptr_calc(
    builder: ProgramBuilder, col_zp: Word, row_zp: Word, screen_base: Word
) -> None:
    """Calcola screen_base + row * 40 + col (via (row * 5) * 8) e legge la tile in A."""
    ptr_lo = MemoryMap.USER_ZP_TMP_COL_LO
    ptr_hi = MemoryMap.USER_ZP_TMP_COL_HI

    # Clamp row <= 24: row * 5 <= 120 (sta in 8 bit), poi shift << 3 in 16 bit -> row * 40
    builder.emit(CPU6502.LDA(row_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    builder.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.ADC(row_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(0x00))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    for _ in range(3):
        builder.emit(CPU6502.emit("ASL", ptr_lo.value, AddressingMode.ZERO_PAGE))
        builder.emit(CPU6502.emit("ROL", ptr_hi.value, AddressingMode.ZERO_PAGE))

    # Somma colonna
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.LDA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(col_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(ptr_hi, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(0x00, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    # Somma base Screen RAM (16-bit)
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.LDA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(screen_base.lsb.value, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(ptr_hi, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(screen_base.msb.value, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    # Lettura indiretta della cella (row, col)
    builder.emit(CPU6502.LDY(0x00))
    builder.emit(CPU6502.LDA(ptr_lo.value, AddressingMode.INDIRECT_Y))


class TileCollisionDetector:
    def __init__(self, builder: ProgramBuilder, screen_ram_base: int = 0x0400) -> None:
        self.builder = builder
        self.screen_base = Word(screen_ram_base)

    def check_player_tile_collision(
        self, player_x_reg: Word, player_y_reg: Word
    ) -> Tuple[Label, Label, Label]:
        self.builder.add_comment("--- Tile-based 2D Collision Detection (row * 40 + col) ---")
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_X, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDA(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(50, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_Y, AddressingMode.ZERO_PAGE))

        _emit_screen_ptr_calc(
            self.builder,
            MemoryMap.USER_ZP_TMP_COL_X,
            MemoryMap.USER_ZP_TMP_COL_Y,
            self.screen_base,
        )

        lbl_solid = self.builder.generate_label("lbl_tile_solid")
        lbl_water = self.builder.generate_label("lbl_tile_water")
        lbl_trap = self.builder.generate_label("lbl_tile_trap")

        for val, lbl in ((0x01, lbl_solid), (0x02, lbl_water), (0x03, lbl_trap)):
            self.builder.emit(CPU6502.emit("CMP", val, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BEQ", lbl.name, AddressingMode.ABSOLUTE))

        return lbl_solid, lbl_water, lbl_trap


class SpriteToTileCollisionMatrix:
    def __init__(
        self,
        builder: ProgramBuilder,
        multiplexer: SpriteMultiplexerManager,
        screen_ram_base: int = 0x0400,
    ) -> None:
        self.builder = builder
        self.multiplexer = multiplexer
        self.screen_base = Word(screen_ram_base)

    def emit_matrix_collision_check(self) -> None:
        self.builder.add_comment("--- Sprite-to-Tile 2D Collision Matrix (24 Enemies vs row*40+col) ---")
        loop_lbl = self.builder.generate_label("lbl_mplex_tile_col_loop")
        end_lbl = self.builder.generate_label("lbl_mplex_tile_col_end")
        solid_lbl = self.builder.generate_label("lbl_mplex_tile_solid")
        cont_lbl = self.builder.generate_label("lbl_mplex_tile_cont")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)

        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_X, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(50, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_Y, AddressingMode.ZERO_PAGE))

        _emit_screen_ptr_calc(
            self.builder,
            MemoryMap.USER_ZP_TMP_COL_X,
            MemoryMap.USER_ZP_TMP_COL_Y,
            self.screen_base,
        )

        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", solid_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(end_lbl.name))

        self.builder.add_label(solid_lbl)
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(end_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", cont_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_lbl.name))
        self.builder.add_label(cont_lbl)
