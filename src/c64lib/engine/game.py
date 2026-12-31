"""Classe principale ad alto livello C64Game."""

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import VIC2


class C64Game:
    def __init__(self, name: str = "C64Game", start_address: int = 0x0801) -> None:
        self.name = name
        self.builder = ProgramBuilder(start_address=start_address)

    def disable_interrupts(self) -> None:
        self.builder.emit(CPU6502.SEI())

    def enable_interrupts(self) -> None:
        self.builder.emit(CPU6502.CLI())

    @property
    def border_color(self):
        return None

    @border_color.setter
    def border_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

    @property
    def background_color(self):
        return None

    @background_color.setter
    def background_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))

    def main_loop(self):
        game_inst = self

        class _MainLoopContext:
            def __init__(self) -> None:
                self.loop_label = game_inst.builder.generate_label("game_loop")

            def __enter__(self):
                game_inst.builder.add_label(self.loop_label)
                return self

            def __exit__(self, exc_type, exc_val, exc_tb) -> None:
                game_inst.builder.emit(CPU6502.JMP(self.loop_label.name))

        return _MainLoopContext()
