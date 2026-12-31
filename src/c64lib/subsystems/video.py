"""Sottosistemi grafici avanzati per VIC-II: double buffer, fine scroll e palette cycling."""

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
        self.builder.add_comment(f"--- Palette Bioma Color RAM (${biome_color_code:02X}) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_label = self.builder.generate_label("lbl_biome_color_loop")
        self.builder.add_label(loop_label)
        self.builder.emit(CPU6502.LDA(biome_color_code & 0x0F))
        for offset in (0, 256, 512, 744):
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("BNE", loop_label.name, AddressingMode.ABSOLUTE))
