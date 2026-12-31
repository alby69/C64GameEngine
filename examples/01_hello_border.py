"""Esempio Layer 0-1: cambio colore bordo/sfondo e compilazione PRG."""

from c64lib import CPU6502, ProgramBuilder, Simple6502Assembler, VIC2
from c64lib.core.types import AddressingMode


def build() -> None:
    builder = ProgramBuilder(start_address=0x0801)
    builder.emit(CPU6502.SEI())
    builder.emit(CPU6502.LDA(0x00))
    builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
    builder.emit(CPU6502.LDA(0x06))
    builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))
    loop = builder.generate_label("halt")
    builder.add_label(loop)
    builder.emit(CPU6502.JMP(loop.name))

    asm_path, prg_path = Simple6502Assembler(builder).compile_to_prg("dist/hello.prg")
    print(f"Generati: {asm_path} e {prg_path}")


if __name__ == "__main__":
    build()
