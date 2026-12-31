"""Gestione sprite hardware VIC-II e multiplexer raster IRQ per 24+ sprite virtuali."""

from typing import List

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.chips import VIC2
from ..hardware.memory import MemoryMap


class Sprite:
    def __init__(self, builder: ProgramBuilder, index: int) -> None:
        if not (0 <= index <= 7):
            raise ValueError(f"Indice sprite hardware non valido (0-7): {index}")
        self.builder = builder
        self.index = index
        self.mask = 1 << index
        self.x_reg = getattr(VIC2, f"SP{index}X")
        self.y_reg = getattr(VIC2, f"SP{index}Y")
        self.color_reg = getattr(VIC2, f"SP{index}COL")

    def enable(self) -> None:
        self.builder.emit(CPU6502.LDA(VIC2.SPENA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("ORA", self.mask, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))

    def set_position(self, x: int, y: int) -> None:
        self.builder.emit(CPU6502.LDA(y & 0xFF))
        self.builder.emit(CPU6502.STA(self.y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(x & 0xFF))
        self.builder.emit(CPU6502.STA(self.x_reg, AddressingMode.ABSOLUTE))

        msb_bit = 1 << self.index
        self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
        if x > 255:
            self.builder.emit(CPU6502.emit("ORA", msb_bit, AddressingMode.IMMEDIATE))
        else:
            self.builder.emit(CPU6502.emit("AND", (~msb_bit) & 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.MSB_X, AddressingMode.ABSOLUTE))

    def set_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(self.color_reg, AddressingMode.ABSOLUTE))


class SpriteDataImporter:
    SPRITE_POINTERS_BASE = Word(0x0400 + 0x03F8)

    @classmethod
    def set_sprite_pointer(cls, builder: ProgramBuilder, sprite_index: int, block_index: int) -> None:
        pointer_addr = Word(cls.SPRITE_POINTERS_BASE.value + sprite_index)
        builder.emit(CPU6502.LDA(block_index & 0xFF))
        builder.emit(CPU6502.STA(pointer_addr, AddressingMode.ABSOLUTE))


class VirtualSprite:
    def __init__(
        self, sprite_id: int, x: int = 160, y: int = 100, pointer: int = 13, color: int = 1
    ) -> None:
        self.sprite_id = sprite_id
        self.x = x
        self.y = y
        self.pointer = pointer
        self.color = color


class SpriteMultiplexerManager:
    VIRTUAL_SPRITE_TABLE_Y = 0xC100
    VIRTUAL_SPRITE_TABLE_X = 0xC120
    VIRTUAL_SPRITE_TABLE_PTR = 0xC140
    VIRTUAL_SPRITE_TABLE_COL = 0xC160
    VIRTUAL_SPRITE_TABLE_MSB = 0xC1A0

    def __init__(self, builder: ProgramBuilder, max_sprites: int = 24) -> None:
        self.builder = builder
        self.max_sprites = max_sprites
        self.virtual_sprites: List[VirtualSprite] = [
            VirtualSprite(
                i,
                x=40 + (i % 8) * 35,
                y=40 + (i // 8) * 45,
                pointer=13 + (i % 3),
                color=1 + (i % 7),
            )
            for i in range(max_sprites)
        ]

    def init_multiplexer(self) -> None:
        self.builder.add_comment(f"--- Inizializzazione Sprite Multiplexer ({self.max_sprites} Virtual Sprites + MSB) ---")
        for i, vs in enumerate(self.virtual_sprites):
            self.builder.emit(CPU6502.LDA(vs.y & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_Y + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.x & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_X + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(0x01 if vs.x > 255 else 0x00))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_MSB + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.pointer & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.color & 0x0F))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_COL + i), AddressingMode.ABSOLUTE))

    def _emit_swap_table(self, table_base: int) -> None:
        self.builder.emit(CPU6502.LDA(Word(table_base), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_SWAP, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(Word(table_base + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(table_base), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(MemoryMap.USER_ZP_TMP_SWAP, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.STA(Word(table_base + 1), AddressingMode.ABSOLUTE_X))

    def emit_sort_routine(self) -> None:
        self.builder.add_comment("--- Routine 6502 Sprite Y-Sorting (Y, X, MSB, PTR, COL) ---")
        lbl_sort = self.builder.generate_label("lbl_mplex_sort_loop")
        lbl_skip = self.builder.generate_label("lbl_mplex_no_swap")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(lbl_sort)
        self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", Word(self.VIRTUAL_SPRITE_TABLE_Y + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BCC", lbl_skip.name, AddressingMode.ABSOLUTE))

        for table in (
            self.VIRTUAL_SPRITE_TABLE_Y,
            self.VIRTUAL_SPRITE_TABLE_X,
            self.VIRTUAL_SPRITE_TABLE_MSB,
            self.VIRTUAL_SPRITE_TABLE_PTR,
            self.VIRTUAL_SPRITE_TABLE_COL,
        ):
            self._emit_swap_table(table)

        self.builder.add_label(lbl_skip)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_sprites - 1, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_sort.name, AddressingMode.ABSOLUTE))

    def emit_raster_split_irq(self, irq_line: int = 120) -> None:
        self.builder.add_comment(f"--- Raster IRQ Multiplexer Split at Line {irq_line} (+$D010 MSB) ---")
        self.builder.emit(CPU6502.LDA(0xFF))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))
        for hw_idx in range(8):
            v_idx = 8 + hw_idx
            mask = 1 << hw_idx
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0Y.value + hw_idx * 2), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_X + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0X.value + hw_idx * 2), AddressingMode.ABSOLUTE))

            lbl_clr = self.builder.generate_label(f"lbl_mplex_msb_clr_{hw_idx}")
            lbl_done = self.builder.generate_label(f"lbl_mplex_msb_ok_{hw_idx}")
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_MSB + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("BEQ", lbl_clr.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("ORA", mask, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.JMP(lbl_done.name))
            self.builder.add_label(lbl_clr)
            self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("AND", (~mask) & 0xFF, AddressingMode.IMMEDIATE))
            self.builder.add_label(lbl_done)
            self.builder.emit(CPU6502.STA(VIC2.MSB_X, AddressingMode.ABSOLUTE))

            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(0x07F8 + hw_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_COL + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0COL.value + hw_idx), AddressingMode.ABSOLUTE))
