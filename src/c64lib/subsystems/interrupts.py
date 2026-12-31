"""Gestione Raster Interrupt hardware e profilazione visiva sul bordo VIC-II."""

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
