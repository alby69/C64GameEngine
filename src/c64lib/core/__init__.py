"""Layer 0 — Core MOS 6502, IR, Assembler 2-pass e Tooling statico."""

from .types import AddressingMode, Byte, Word
from .cpu6502 import CPU6502, Instruction
from .ir import BranchHelper, CodeBlock, Condition, DataBytes, IfBlock, Label, ProgramBuilder
from .assembler import BasicStub, Simple6502Assembler
from .tooling import (
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    CPU6502CycleProfiler,
)
from .emulator import GameAPI, Mini6502Emulator, parse_basic_sys_entry

__all__ = [
    "Byte",
    "Word",
    "AddressingMode",
    "Instruction",
    "CPU6502",
    "Label",
    "DataBytes",
    "CodeBlock",
    "ProgramBuilder",
    "Condition",
    "BranchHelper",
    "IfBlock",
    "BasicStub",
    "Simple6502Assembler",
    "AssemblyAutoFormatter",
    "AssemblyLinterOptimizer",
    "CPU6502CycleProfiler",
    "Mini6502Emulator",
    "GameAPI",
    "parse_basic_sys_entry",
]
