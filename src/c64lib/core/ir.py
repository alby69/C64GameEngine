"""Rappresentazione intermedia (IR) e controllo di flusso strutturato."""

from enum import Enum, auto
from typing import List, Union

from .cpu6502 import CPU6502, Instruction
from .types import AddressingMode


class Label:
    def __init__(self, name: str) -> None:
        self.name = name

    def to_asm(self) -> str:
        return f"{self.name}:"

    def __repr__(self) -> str:
        return f"Label({self.name})"


class DataBytes:
    """Tabella dati grezzi (.byte) emessa nell'area dati del binario e nell'assembly."""

    def __init__(self, values: List[int]) -> None:
        self.data = bytes(v & 0xFF for v in values)

    def to_asm(self, directive: str = ".byte") -> str:
        formatted = ", ".join(f"${b:02X}" for b in self.data)
        return f"    {directive} {formatted}"

    def __repr__(self) -> str:
        return f"DataBytes({len(self.data)} bytes)"


BlockElement = Union[Instruction, Label, DataBytes, str]


class CodeBlock:
    def __init__(self, name: str = "block") -> None:
        self.name = name
        self.elements: List[BlockElement] = []

    def add(self, element: BlockElement) -> BlockElement:
        self.elements.append(element)
        return element

    def add_comment(self, text: str) -> None:
        self.elements.append(f"    ; {text}")

    def to_asm(self) -> str:
        lines: List[str] = []
        for elem in self.elements:
            if isinstance(elem, (Instruction, Label, DataBytes)):
                lines.append(elem.to_asm())
            else:
                lines.append(elem)
        return "\n".join(lines)


class ProgramBuilder:
    """Costruttore principale dell'AST di programma per Commodore 64."""

    def __init__(self, start_address: int = 0x0801) -> None:
        self.start_address = start_address
        self.main_block = CodeBlock("main")
        self.subroutines: List[CodeBlock] = []
        self.data_blocks: List[CodeBlock] = []
        self._current_block = self.main_block
        self._label_counter = 0

    def generate_label(self, prefix: str = "lbl") -> Label:
        self._label_counter += 1
        return Label(f"{prefix}_{self._label_counter:03d}")

    def emit(self, instruction: Instruction) -> None:
        self._current_block.add(instruction)

    def add_label(self, label: Label) -> None:
        self._current_block.add(label)

    def add_comment(self, text: str) -> None:
        self._current_block.add_comment(text)

    def create_subroutine(self, name: str) -> CodeBlock:
        sub_block = CodeBlock(f"sub_{name}")
        sub_block.add(Label(name))
        self.subroutines.append(sub_block)
        return sub_block

    def create_data_block(self, name: str, values: List[int]) -> CodeBlock:
        data_block = CodeBlock(f"data_{name}")
        data_block.add(Label(name))
        data_block.add(DataBytes(values))
        self.data_blocks.append(data_block)
        return data_block

    def to_asm(self) -> str:
        output = [
            f"; --- Program Start at ${self.start_address:04X} ---",
            self.main_block.to_asm(),
        ]
        if self.subroutines:
            output.append("\n; --- Subroutines ---")
            for sub in self.subroutines:
                output.append(sub.to_asm())
                output.append("    RTS\n")
        if self.data_blocks:
            output.append("\n; --- Data Tables ---")
            for db in self.data_blocks:
                output.append(db.to_asm())
        return "\n".join(output)


class Condition(Enum):
    EQUAL = auto()
    NOT_EQUAL = auto()
    CARRY_SET = auto()
    CARRY_CLEAR = auto()


class BranchHelper:
    DIRECT_BRANCHES = {
        Condition.EQUAL: "BEQ",
        Condition.NOT_EQUAL: "BNE",
        Condition.CARRY_SET: "BCS",
        Condition.CARRY_CLEAR: "BCC",
    }

    @classmethod
    def emit_skip_if_false(
        cls, builder: ProgramBuilder, condition: Condition, target_label: Label
    ) -> None:
        # Trampolino sicuro MOS 6502: evita overflow ±127 byte sui blocchi IfBlock estesi
        exec_label = builder.generate_label("br_ok")
        branch_op = cls.DIRECT_BRANCHES[condition]
        builder.emit(CPU6502.emit(branch_op, exec_label.name, AddressingMode.ABSOLUTE))
        builder.emit(CPU6502.JMP(target_label.name))
        builder.add_label(exec_label)


class IfBlock:
    """Context manager Python per generare blocchi condizionali 6502 strutturati."""

    def __init__(self, builder: ProgramBuilder, condition: Condition) -> None:
        self.builder = builder
        self.condition = condition
        self.else_label = builder.generate_label("else")
        self.end_label = builder.generate_label("endif")
        self.has_else = False

    def __enter__(self) -> "IfBlock":
        BranchHelper.emit_skip_if_false(self.builder, self.condition, self.else_label)
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.builder.add_label(self.end_label if self.has_else else self.else_label)

    def Else(self) -> None:
        self.has_else = True
        self.builder.emit(CPU6502.JMP(self.end_label.name))
        self.builder.add_label(self.else_label)
