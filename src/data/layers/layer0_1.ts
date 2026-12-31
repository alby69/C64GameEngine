import { RepoFile } from '../repoTypes';

export const LAYER0_AND_1_FILES: RepoFile[] = [
  // ================= LAYER 0: CORE =================
  {
    path: 'src/c64lib/core/__init__.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'Esportazioni pubbliche Layer 0: tipi binari, CPU 6502, IR, assembler e tooling.',
    content: `"""Layer 0 — Core MOS 6502, IR, Assembler 2-pass e Tooling statico."""

from .types import AddressingMode, Byte, Word
from .cpu6502 import CPU6502, Instruction
from .ir import BranchHelper, CodeBlock, Condition, DataBytes, IfBlock, Label, ProgramBuilder
from .assembler import BasicStub, Simple6502Assembler
from .tooling import (
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    CPU6502CycleProfiler,
)
from .emulator import Mini6502Emulator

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
]
`,
  },
  {
    path: 'src/c64lib/core/types.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'Primitive binarie Byte (8-bit), Word (16-bit Little-Endian) e 12 AddressingMode.',
    content: `"""Tipi di dato primitivi a 8/16 bit e modalità di indirizzamento MOS 6502."""

from enum import Enum, auto


class Byte:
    """Rappresenta un valore a 8 bit (0-255 / $00-$FF)."""

    def __init__(self, value: int) -> None:
        if not (0 <= value <= 255):
            raise ValueError(f"Valore fuori dal range Byte (0-255): {value}")
        self.value = value

    def bit_set(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value | (1 << bit_index))

    def bit_clear(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value & ~(1 << bit_index))

    def bit_toggle(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value ^ (1 << bit_index))

    def to_hex(self) -> str:
        return f"\${self.value:02X}"

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Byte) and self.value == other.value

    def __repr__(self) -> str:
        return f"Byte({self.to_hex()})"


class Word:
    """Rappresenta un indirizzo o valore a 16 bit ($0000-$FFFF) in Little-Endian."""

    def __init__(self, value: int) -> None:
        if not (0 <= value <= 65535):
            raise ValueError(f"Valore fuori dal range Word (0-65535): {value}")
        self.value = value

    @property
    def lsb(self) -> Byte:
        return Byte(self.value & 0xFF)

    @property
    def msb(self) -> Byte:
        return Byte((self.value >> 8) & 0xFF)

    def to_bytes_le(self) -> bytes:
        return bytes([self.lsb.value, self.msb.value])

    def to_hex(self) -> str:
        return f"\${self.value:04X}"

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Word) and self.value == other.value

    def __repr__(self) -> str:
        return f"Word({self.to_hex()})"


class AddressingMode(Enum):
    """Le 12 modalità di indirizzamento ufficiali del processore MOS 6502."""

    IMPLIED = auto()
    ACCUMULATOR = auto()
    IMMEDIATE = auto()
    ZERO_PAGE = auto()
    ZERO_PAGE_X = auto()
    ZERO_PAGE_Y = auto()
    ABSOLUTE = auto()
    ABSOLUTE_X = auto()
    ABSOLUTE_Y = auto()
    INDIRECT = auto()
    INDIRECT_X = auto()
    INDIRECT_Y = auto()
`,
  },
  {
    path: 'src/c64lib/core/cpu6502.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'Rappresentazione Instruction e factory statica CPU6502 per la generazione assembly.',
    content: `"""Astrazione Instruction e factory CPU6502 per MOS 6502."""

from typing import Optional, Union

from .types import AddressingMode, Byte, Word

Operand = Union[Byte, Word, int, str]


class Instruction:
    """Rappresenta una singola istruzione Assembly 6502."""

    def __init__(
        self,
        mnemonic: str,
        operand: Optional[Operand] = None,
        mode: AddressingMode = AddressingMode.IMPLIED,
    ) -> None:
        self.mnemonic = mnemonic.upper()
        self.operand = operand
        self.mode = mode

    def to_asm(self) -> str:
        if self.mode == AddressingMode.ACCUMULATOR:
            return f"    {self.mnemonic} A"
        if self.operand is None or self.mode == AddressingMode.IMPLIED:
            return f"    {self.mnemonic}"

        if isinstance(self.operand, (Byte, Word)):
            val = self.operand.to_hex()
        elif isinstance(self.operand, int):
            is_abs = self.mode in (
                AddressingMode.ABSOLUTE,
                AddressingMode.ABSOLUTE_X,
                AddressingMode.ABSOLUTE_Y,
                AddressingMode.INDIRECT,
            )
            val = f"\${self.operand:04X}" if (self.operand > 0xFF or is_abs) else f"\${self.operand:02X}"
        else:
            val = str(self.operand)

        formatters = {
            AddressingMode.IMMEDIATE: f"    {self.mnemonic} #{val}",
            AddressingMode.ZERO_PAGE: f"    {self.mnemonic} {val}",
            AddressingMode.ABSOLUTE: f"    {self.mnemonic} {val}",
            AddressingMode.ZERO_PAGE_X: f"    {self.mnemonic} {val},X",
            AddressingMode.ABSOLUTE_X: f"    {self.mnemonic} {val},X",
            AddressingMode.ZERO_PAGE_Y: f"    {self.mnemonic} {val},Y",
            AddressingMode.ABSOLUTE_Y: f"    {self.mnemonic} {val},Y",
            AddressingMode.INDIRECT: f"    {self.mnemonic} ({val})",
            AddressingMode.INDIRECT_X: f"    {self.mnemonic} ({val},X)",
            AddressingMode.INDIRECT_Y: f"    {self.mnemonic} ({val}),Y",
        }
        return formatters.get(self.mode, f"    {self.mnemonic} {val}")

    def __repr__(self) -> str:
        return self.to_asm()


class CPU6502:
    """Factory statica per l'emissione pulita di istruzioni MOS 6502."""

    @staticmethod
    def emit(
        mnemonic: str,
        operand: Optional[Operand] = None,
        mode: AddressingMode = AddressingMode.IMPLIED,
    ) -> Instruction:
        return Instruction(mnemonic, operand, mode)

    @classmethod
    def LDA(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDA", operand, mode)

    @classmethod
    def STA(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STA", operand, mode)

    @classmethod
    def LDX(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDX", operand, mode)

    @classmethod
    def STX(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STX", operand, mode)

    @classmethod
    def LDY(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDY", operand, mode)

    @classmethod
    def STY(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STY", operand, mode)

    @classmethod
    def JSR(cls, target: Operand) -> Instruction:
        return cls.emit("JSR", target, AddressingMode.ABSOLUTE)

    @classmethod
    def JMP(cls, target: Operand) -> Instruction:
        return cls.emit("JMP", target, AddressingMode.ABSOLUTE)

    @classmethod
    def RTS(cls) -> Instruction:
        return cls.emit("RTS", mode=AddressingMode.IMPLIED)

    @classmethod
    def RTI(cls) -> Instruction:
        return cls.emit("RTI", mode=AddressingMode.IMPLIED)

    @classmethod
    def SEI(cls) -> Instruction:
        return cls.emit("SEI", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLI(cls) -> Instruction:
        return cls.emit("CLI", mode=AddressingMode.IMPLIED)

    @classmethod
    def SED(cls) -> Instruction:
        return cls.emit("SED", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLD(cls) -> Instruction:
        return cls.emit("CLD", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLC(cls) -> Instruction:
        return cls.emit("CLC", mode=AddressingMode.IMPLIED)

    @classmethod
    def SEC(cls) -> Instruction:
        return cls.emit("SEC", mode=AddressingMode.IMPLIED)

    @classmethod
    def ADC(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("ADC", operand, mode)

    @classmethod
    def SBC(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("SBC", operand, mode)
`,
  },
  {
    path: 'src/c64lib/core/ir.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'AST intermedio: Label, CodeBlock, ProgramBuilder e costrutti IfBlock strutturati.',
    content: `"""Rappresentazione intermedia (IR) e controllo di flusso strutturato."""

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
        formatted = ", ".join(f"\${b:02X}" for b in self.data)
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
        return "\\n".join(lines)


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
            f"; --- Program Start at \${self.start_address:04X} ---",
            self.main_block.to_asm(),
        ]
        if self.subroutines:
            output.append("\\n; --- Subroutines ---")
            for sub in self.subroutines:
                output.append(sub.to_asm())
                output.append("    RTS\\n")
        if self.data_blocks:
            output.append("\\n; --- Data Tables ---")
            for db in self.data_blocks:
                output.append(db.to_asm())
        return "\\n".join(output)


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
`,
  },
  {
    path: 'src/c64lib/core/assembler.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'BasicStub (10 SYS 2061) e Simple6502Assembler con tutti i 151 opcode legali MOS 6502.',
    content: `"""Stub BASIC di avvio e assemblatore 2-pass MOS 6502 (151 opcode ufficiali)."""

from pathlib import Path
from typing import Dict, Tuple, Union

from .cpu6502 import Instruction
from .ir import DataBytes, Label, ProgramBuilder
from .types import AddressingMode, Byte, Word

BRANCH_MNEMONICS = {"BCC", "BCS", "BEQ", "BMI", "BNE", "BPL", "BVC", "BVS"}


class BasicStub:
    @staticmethod
    def generate_header(entry_point: int = 2061) -> bytes:
        """Genera load address $0801 + riga '10 SYS<entry_point>' (12 byte -> avvio $080D)."""
        load_address = bytes([0x01, 0x08])
        sys_target = str(entry_point).encode("ascii")
        next_line_addr = 0x0801 + 2 + 2 + 1 + len(sys_target) + 1

        stub = bytearray([
            next_line_addr & 0xFF,
            (next_line_addr >> 8) & 0xFF,
            0x0A,
            0x00,
            0x9E,  # Token BASIC: SYS
        ])
        stub.extend(sys_target)
        stub.extend([0x00, 0x00, 0x00])
        if entry_point != 0x0801 + len(stub):
            raise ValueError(
                f"Disallineamento stub BASIC: entry_point={entry_point} ma il codice inizia a {0x0801 + len(stub)}"
            )
        return load_address + bytes(stub)


class Simple6502Assembler:
    """Assemblatore interno 2-pass con tabella completa di 151 opcode MOS 6502."""

    OPCODE_MAP: Dict[Tuple[str, AddressingMode], int] = {
        # ADC
        ("ADC", AddressingMode.IMMEDIATE): 0x69, ("ADC", AddressingMode.ZERO_PAGE): 0x65,
        ("ADC", AddressingMode.ZERO_PAGE_X): 0x75, ("ADC", AddressingMode.ABSOLUTE): 0x6D,
        ("ADC", AddressingMode.ABSOLUTE_X): 0x7D, ("ADC", AddressingMode.ABSOLUTE_Y): 0x79,
        ("ADC", AddressingMode.INDIRECT_X): 0x61, ("ADC", AddressingMode.INDIRECT_Y): 0x71,
        # AND
        ("AND", AddressingMode.IMMEDIATE): 0x29, ("AND", AddressingMode.ZERO_PAGE): 0x25,
        ("AND", AddressingMode.ZERO_PAGE_X): 0x35, ("AND", AddressingMode.ABSOLUTE): 0x2D,
        ("AND", AddressingMode.ABSOLUTE_X): 0x3D, ("AND", AddressingMode.ABSOLUTE_Y): 0x39,
        ("AND", AddressingMode.INDIRECT_X): 0x21, ("AND", AddressingMode.INDIRECT_Y): 0x31,
        # ASL
        ("ASL", AddressingMode.ACCUMULATOR): 0x0A, ("ASL", AddressingMode.ZERO_PAGE): 0x06,
        ("ASL", AddressingMode.ZERO_PAGE_X): 0x16, ("ASL", AddressingMode.ABSOLUTE): 0x0E,
        ("ASL", AddressingMode.ABSOLUTE_X): 0x1E,
        # Branches & BIT & BRK
        ("BCC", AddressingMode.ABSOLUTE): 0x90, ("BCS", AddressingMode.ABSOLUTE): 0xB0,
        ("BEQ", AddressingMode.ABSOLUTE): 0xF0, ("BIT", AddressingMode.ZERO_PAGE): 0x24,
        ("BIT", AddressingMode.ABSOLUTE): 0x2C, ("BMI", AddressingMode.ABSOLUTE): 0x30,
        ("BNE", AddressingMode.ABSOLUTE): 0xD0, ("BPL", AddressingMode.ABSOLUTE): 0x10,
        ("BRK", AddressingMode.IMPLIED): 0x00, ("BVC", AddressingMode.ABSOLUTE): 0x50,
        ("BVS", AddressingMode.ABSOLUTE): 0x70,
        # Flags
        ("CLC", AddressingMode.IMPLIED): 0x18, ("CLD", AddressingMode.IMPLIED): 0xD8,
        ("CLI", AddressingMode.IMPLIED): 0x58, ("CLV", AddressingMode.IMPLIED): 0xB8,
        ("SEC", AddressingMode.IMPLIED): 0x38, ("SED", AddressingMode.IMPLIED): 0xF8,
        ("SEI", AddressingMode.IMPLIED): 0x78,
        # CMP / CPX / CPY
        ("CMP", AddressingMode.IMMEDIATE): 0xC9, ("CMP", AddressingMode.ZERO_PAGE): 0xC5,
        ("CMP", AddressingMode.ZERO_PAGE_X): 0xD5, ("CMP", AddressingMode.ABSOLUTE): 0xCD,
        ("CMP", AddressingMode.ABSOLUTE_X): 0xDD, ("CMP", AddressingMode.ABSOLUTE_Y): 0xD9,
        ("CMP", AddressingMode.INDIRECT_X): 0xC1, ("CMP", AddressingMode.INDIRECT_Y): 0xD1,
        ("CPX", AddressingMode.IMMEDIATE): 0xE0, ("CPX", AddressingMode.ZERO_PAGE): 0xE4,
        ("CPX", AddressingMode.ABSOLUTE): 0xEC, ("CPY", AddressingMode.IMMEDIATE): 0xC0,
        ("CPY", AddressingMode.ZERO_PAGE): 0xC4, ("CPY", AddressingMode.ABSOLUTE): 0xCC,
        # DEC / DEX / DEY
        ("DEC", AddressingMode.ZERO_PAGE): 0xC6, ("DEC", AddressingMode.ZERO_PAGE_X): 0xD6,
        ("DEC", AddressingMode.ABSOLUTE): 0xCE, ("DEC", AddressingMode.ABSOLUTE_X): 0xDE,
        ("DEX", AddressingMode.IMPLIED): 0xCA, ("DEY", AddressingMode.IMPLIED): 0x88,
        # EOR
        ("EOR", AddressingMode.IMMEDIATE): 0x49, ("EOR", AddressingMode.ZERO_PAGE): 0x45,
        ("EOR", AddressingMode.ZERO_PAGE_X): 0x55, ("EOR", AddressingMode.ABSOLUTE): 0x4D,
        ("EOR", AddressingMode.ABSOLUTE_X): 0x5D, ("EOR", AddressingMode.ABSOLUTE_Y): 0x59,
        ("EOR", AddressingMode.INDIRECT_X): 0x41, ("EOR", AddressingMode.INDIRECT_Y): 0x51,
        # INC / INX / INY
        ("INC", AddressingMode.ZERO_PAGE): 0xE6, ("INC", AddressingMode.ZERO_PAGE_X): 0xF6,
        ("INC", AddressingMode.ABSOLUTE): 0xEE, ("INC", AddressingMode.ABSOLUTE_X): 0xFE,
        ("INX", AddressingMode.IMPLIED): 0xE8, ("INY", AddressingMode.IMPLIED): 0xC8,
        # JMP / JSR
        ("JMP", AddressingMode.ABSOLUTE): 0x4C, ("JMP", AddressingMode.INDIRECT): 0x6C,
        ("JSR", AddressingMode.ABSOLUTE): 0x20,
        # LDA / LDX / LDY
        ("LDA", AddressingMode.IMMEDIATE): 0xA9, ("LDA", AddressingMode.ZERO_PAGE): 0xA5,
        ("LDA", AddressingMode.ZERO_PAGE_X): 0xB5, ("LDA", AddressingMode.ABSOLUTE): 0xAD,
        ("LDA", AddressingMode.ABSOLUTE_X): 0xBD, ("LDA", AddressingMode.ABSOLUTE_Y): 0xB9,
        ("LDA", AddressingMode.INDIRECT_X): 0xA1, ("LDA", AddressingMode.INDIRECT_Y): 0xB1,
        ("LDX", AddressingMode.IMMEDIATE): 0xA2, ("LDX", AddressingMode.ZERO_PAGE): 0xA6,
        ("LDX", AddressingMode.ZERO_PAGE_Y): 0xB6, ("LDX", AddressingMode.ABSOLUTE): 0xAE,
        ("LDX", AddressingMode.ABSOLUTE_Y): 0xBE,
        ("LDY", AddressingMode.IMMEDIATE): 0xA0, ("LDY", AddressingMode.ZERO_PAGE): 0xA4,
        ("LDY", AddressingMode.ZERO_PAGE_X): 0xB4, ("LDY", AddressingMode.ABSOLUTE): 0xAC,
        ("LDY", AddressingMode.ABSOLUTE_X): 0xBC,
        # LSR / NOP
        ("LSR", AddressingMode.ACCUMULATOR): 0x4A, ("LSR", AddressingMode.ZERO_PAGE): 0x46,
        ("LSR", AddressingMode.ZERO_PAGE_X): 0x56, ("LSR", AddressingMode.ABSOLUTE): 0x4E,
        ("LSR", AddressingMode.ABSOLUTE_X): 0x5E, ("NOP", AddressingMode.IMPLIED): 0xEA,
        # ORA
        ("ORA", AddressingMode.IMMEDIATE): 0x09, ("ORA", AddressingMode.ZERO_PAGE): 0x05,
        ("ORA", AddressingMode.ZERO_PAGE_X): 0x15, ("ORA", AddressingMode.ABSOLUTE): 0x0D,
        ("ORA", AddressingMode.ABSOLUTE_X): 0x1D, ("ORA", AddressingMode.ABSOLUTE_Y): 0x19,
        ("ORA", AddressingMode.INDIRECT_X): 0x01, ("ORA", AddressingMode.INDIRECT_Y): 0x11,
        # Stack & Transfers
        ("PHA", AddressingMode.IMPLIED): 0x48, ("PHP", AddressingMode.IMPLIED): 0x08,
        ("PLA", AddressingMode.IMPLIED): 0x68, ("PLP", AddressingMode.IMPLIED): 0x28,
        ("TAX", AddressingMode.IMPLIED): 0xAA, ("TAY", AddressingMode.IMPLIED): 0xA8,
        ("TSX", AddressingMode.IMPLIED): 0xBA, ("TXA", AddressingMode.IMPLIED): 0x8A,
        ("TXS", AddressingMode.IMPLIED): 0x9A, ("TYA", AddressingMode.IMPLIED): 0x98,
        # ROL / ROR
        ("ROL", AddressingMode.ACCUMULATOR): 0x2A, ("ROL", AddressingMode.ZERO_PAGE): 0x26,
        ("ROL", AddressingMode.ZERO_PAGE_X): 0x36, ("ROL", AddressingMode.ABSOLUTE): 0x2E,
        ("ROL", AddressingMode.ABSOLUTE_X): 0x3E,
        ("ROR", AddressingMode.ACCUMULATOR): 0x6A, ("ROR", AddressingMode.ZERO_PAGE): 0x66,
        ("ROR", AddressingMode.ZERO_PAGE_X): 0x76, ("ROR", AddressingMode.ABSOLUTE): 0x6E,
        ("ROR", AddressingMode.ABSOLUTE_X): 0x7E,
        # Return
        ("RTI", AddressingMode.IMPLIED): 0x40, ("RTS", AddressingMode.IMPLIED): 0x60,
        # SBC
        ("SBC", AddressingMode.IMMEDIATE): 0xE9, ("SBC", AddressingMode.ZERO_PAGE): 0xE5,
        ("SBC", AddressingMode.ZERO_PAGE_X): 0xF5, ("SBC", AddressingMode.ABSOLUTE): 0xED,
        ("SBC", AddressingMode.ABSOLUTE_X): 0xFD, ("SBC", AddressingMode.ABSOLUTE_Y): 0xF9,
        ("SBC", AddressingMode.INDIRECT_X): 0xE1, ("SBC", AddressingMode.INDIRECT_Y): 0xF1,
        # STA / STX / STY
        ("STA", AddressingMode.ZERO_PAGE): 0x85, ("STA", AddressingMode.ZERO_PAGE_X): 0x95,
        ("STA", AddressingMode.ABSOLUTE): 0x8D, ("STA", AddressingMode.ABSOLUTE_X): 0x9D,
        ("STA", AddressingMode.ABSOLUTE_Y): 0x99, ("STA", AddressingMode.INDIRECT_X): 0x81,
        ("STA", AddressingMode.INDIRECT_Y): 0x91,
        ("STX", AddressingMode.ZERO_PAGE): 0x86, ("STX", AddressingMode.ZERO_PAGE_Y): 0x96,
        ("STX", AddressingMode.ABSOLUTE): 0x8E,
        ("STY", AddressingMode.ZERO_PAGE): 0x84, ("STY", AddressingMode.ZERO_PAGE_X): 0x94,
        ("STY", AddressingMode.ABSOLUTE): 0x8C,
    }

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def _get_instruction_size(self, inst: Instruction) -> int:
        if inst.mnemonic in BRANCH_MNEMONICS:
            return 2
        if inst.mode in (AddressingMode.IMPLIED, AddressingMode.ACCUMULATOR):
            return 1
        if inst.mode in (
            AddressingMode.IMMEDIATE,
            AddressingMode.ZERO_PAGE,
            AddressingMode.ZERO_PAGE_X,
            AddressingMode.ZERO_PAGE_Y,
            AddressingMode.INDIRECT_X,
            AddressingMode.INDIRECT_Y,
        ):
            return 2
        return 3

    def _all_elements(self):
        yield from self.builder.main_block.elements
        for sub in self.builder.subroutines:
            yield from sub.elements
            yield Instruction("RTS", mode=AddressingMode.IMPLIED)
        for db in self.builder.data_blocks:
            yield from db.elements

    def assemble_bytes(self, entry_point: int = 2061, include_stub: bool = True) -> bytes:
        stub = BasicStub.generate_header(entry_point=entry_point) if include_stub else b""
        binary = bytearray(stub)
        elements = list(self._all_elements())

        # Pass 1: risoluzione indirizzi etichette e tabelle dati
        cursor = entry_point
        labels: Dict[str, int] = {}
        for elem in elements:
            if isinstance(elem, Label):
                labels[elem.name] = cursor
            elif isinstance(elem, DataBytes):
                cursor += len(elem.data)
            elif isinstance(elem, Instruction):
                cursor += self._get_instruction_size(elem)

        # Pass 2: codifica opcode, operandi e byte dati
        cursor = entry_point
        for elem in elements:
            if isinstance(elem, DataBytes):
                binary.extend(elem.data)
                cursor += len(elem.data)
                continue
            if not isinstance(elem, Instruction):
                continue
            op_key = (elem.mnemonic, elem.mode)
            if op_key not in self.OPCODE_MAP:
                raise ValueError(f"Opcode non supportato: {op_key}")

            binary.append(self.OPCODE_MAP[op_key])
            size = self._get_instruction_size(elem)
            next_addr = cursor + size

            if size > 1 and elem.operand is not None:
                if isinstance(elem.operand, str):
                    target_expr = elem.operand
                    if target_expr.startswith("<") and target_expr[1:] in labels:
                        binary.append(labels[target_expr[1:]] & 0xFF)
                    elif target_expr.startswith(">") and target_expr[1:] in labels:
                        binary.append((labels[target_expr[1:]] >> 8) & 0xFF)
                    elif target_expr in labels:
                        target_addr = labels[target_expr]
                        if elem.mnemonic in BRANCH_MNEMONICS:
                            rel = target_addr - next_addr
                            if not (-128 <= rel <= 127):
                                raise ValueError(
                                    f"Branch {elem.mnemonic} verso '{target_expr}' fuori portata ({rel})"
                                )
                            binary.append(rel & 0xFF)
                        else:
                            binary.extend([target_addr & 0xFF, (target_addr >> 8) & 0xFF])
                    else:
                        raise KeyError(f"Etichetta non definita: {target_expr}")
                elif isinstance(elem.operand, Word):
                    if size == 2:
                        binary.append(elem.operand.value & 0xFF)
                    else:
                        binary.extend([elem.operand.value & 0xFF, (elem.operand.value >> 8) & 0xFF])
                elif isinstance(elem.operand, Byte):
                    binary.append(elem.operand.value)
                elif isinstance(elem.operand, int):
                    if size == 2:
                        binary.append(elem.operand & 0xFF)
                    else:
                        binary.extend([elem.operand & 0xFF, (elem.operand >> 8) & 0xFF])

            cursor = next_addr

        return bytes(binary)

    def compile_to_prg(self, output_filename: Union[str, Path] = "dist/game.prg") -> Tuple[str, str]:
        prg_path = Path(output_filename)
        prg_path.parent.mkdir(parents=True, exist_ok=True)
        asm_path = prg_path.with_suffix(".asm")

        asm_path.write_text(self.builder.to_asm(), encoding="utf-8")
        prg_path.write_bytes(self.assemble_bytes())
        return str(asm_path), str(prg_path)
`,
  },
  {
    path: 'src/c64lib/core/tooling.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'AssemblyAutoFormatter, AssemblyLinterOptimizer (peephole) e CPU6502CycleProfiler PAL.',
    content: `"""Tooling statico interno: auto-formatter, linter peephole e profiler cicli 6502."""

from typing import Any, Dict, List, Tuple

from .cpu6502 import Instruction
from .ir import CodeBlock, ProgramBuilder
from .types import AddressingMode


class AssemblyAutoFormatter:
    """Allinea etichette a colonna 0, istruzioni a colonna 12 e commenti in modo uniforme."""

    @classmethod
    def format_line(cls, line: str) -> str:
        sline = line.strip()
        if not sline or sline.startswith(";") or sline.startswith("//"):
            return line
        if ":" in sline and not sline.startswith("!") and not sline.startswith("."):
            lbl, rest = sline.split(":", 1)
            lbl = lbl.strip() + ":"
            rest = rest.strip()
            return f"{lbl:<12}" if not rest else f"{lbl:<12} {rest}"
        return f"            {sline}"

    @classmethod
    def format_source(cls, asm_text: str) -> str:
        return "\\n".join(cls.format_line(line) for line in asm_text.splitlines())


class AssemblyLinterOptimizer:
    """Analizzatore statico ed ottimizzatore peephole completo (5 regole) per MOS 6502."""

    FLAG_OPS = {"CLC", "SEC", "CLD", "SED", "CLI", "SEI"}
    NOOP_PATTERNS = {
        ("ADC", "#$00"),
        ("SBC", "#$00"),
        ("ORA", "#$00"),
        ("EOR", "#$00"),
        ("AND", "#$FF"),
    }
    TERMINATORS = {"JMP", "RTS", "RTI"}

    @staticmethod
    def _split_inst(sline: str) -> Tuple[str, str]:
        parts = sline.split(";", 1)[0].strip().split(None, 1)
        if not parts:
            return "", ""
        op = parts[0].upper()
        arg = parts[1].strip().upper() if len(parts) > 1 else ""
        return op, arg

    @staticmethod
    def _is_label(sline: str) -> bool:
        return (
            ":" in sline
            and not sline.startswith(";")
            and not sline.startswith("//")
            and not sline.startswith(".")
            and not sline.startswith("!")
        )

    @classmethod
    def analyze_and_optimize(
        cls, asm_lines: List[str], optimize: bool = True
    ) -> Tuple[List[str], Dict[str, Any]]:
        warnings: List[str] = []
        stats: Dict[str, Any] = {
            "redundant_loads": 0,
            "store_to_load": 0,
            "redundant_flags": 0,
            "noop_math": 0,
            "unreachable_code": 0,
            "total_eliminated": 0,
            "warnings": warnings,
        }
        out_lines: List[str] = []
        i = 0
        n = len(asm_lines)
        unreachable = False

        while i < n:
            line = asm_lines[i]
            sline = line.strip()

            if not sline or sline.startswith(";") or sline.startswith("//"):
                out_lines.append(line)
                i += 1
                continue

            if cls._is_label(sline):
                unreachable = False
                out_lines.append(line)
                i += 1
                continue

            if sline.startswith(".") or sline.startswith("!"):
                unreachable = False
                out_lines.append(line)
                i += 1
                continue

            op, arg = cls._split_inst(sline)

            # 1) Codice irraggiungibile dopo JMP / RTS / RTI fino alla prossima etichetta
            if unreachable:
                stats["unreachable_code"] += 1
                warnings.append(f"Codice irraggiungibile alla riga {i + 1}: {sline}")
                if optimize:
                    stats["total_eliminated"] += 1
                    i += 1
                    continue

            # 2) Operazioni no-op aritmetiche/logiche (ADC #$00, AND #$FF, ecc.)
            if (op, arg) in cls.NOOP_PATTERNS:
                stats["noop_math"] += 1
                warnings.append(f"Istruzione no-op alla riga {i + 1}: {sline}")
                if optimize:
                    stats["total_eliminated"] += 1
                    i += 1
                    continue

            # 3) Caricamento LDA ridondante (due LDA consecutivi)
            if op == "LDA" and i + 1 < n:
                next_op, _ = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == "LDA":
                    stats["redundant_loads"] += 1
                    warnings.append(f"Caricamento LDA ridondante alla riga {i + 1}")
                    if optimize:
                        stats["total_eliminated"] += 1
                        i += 1
                        continue

            # 4) Store-to-load ridondante (STA addr subito seguito da LDA addr)
            if op == "STA" and i + 1 < n:
                next_op, next_arg = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == "LDA" and next_arg == arg and arg:
                    stats["store_to_load"] += 1
                    warnings.append(f"Store-to-load ridondante alla riga {i + 2}: LDA {arg}")
                    if optimize:
                        out_lines.append(line)
                        stats["total_eliminated"] += 1
                        i += 2
                        continue

            # 5) Flag ridondanti consecutivi (CLC/CLC, SEC/SEC, SEI/SEI, ecc.)
            if op in cls.FLAG_OPS and i + 1 < n:
                next_op, _ = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == op:
                    stats["redundant_flags"] += 1
                    warnings.append(f"Flag ridondante alla riga {i + 2}: {op}")
                    if optimize:
                        out_lines.append(line)
                        stats["total_eliminated"] += 1
                        i += 2
                        continue

            out_lines.append(line)
            if op in cls.TERMINATORS:
                unreachable = True
            i += 1

        return out_lines, stats

    @classmethod
    def format_lint_report(cls, stats: Dict[str, Any]) -> str:
        return (
            f"--- Report Linter c64lib ---\\n"
            f"  Istruzioni eliminate: {stats.get('total_eliminated', 0)}\\n"
            f"  LDA ridondanti:       {stats.get('redundant_loads', 0)}\\n"
            f"  Store-to-load:        {stats.get('store_to_load', 0)}\\n"
            f"  Flag ridondanti:      {stats.get('redundant_flags', 0)}\\n"
            f"  No-op matematici:     {stats.get('noop_math', 0)}\\n"
            f"  Codice irraggiung.:   {stats.get('unreachable_code', 0)}\\n"
            f"  Avvisi totali:        {len(stats.get('warnings', []))}"
        )


_ALU_MODE_CYCLES: Dict[AddressingMode, int] = {
    AddressingMode.IMMEDIATE: 2,
    AddressingMode.ZERO_PAGE: 3,
    AddressingMode.ZERO_PAGE_X: 4,
    AddressingMode.ABSOLUTE: 4,
    AddressingMode.ABSOLUTE_X: 4,
    AddressingMode.ABSOLUTE_Y: 4,
    AddressingMode.INDIRECT_X: 6,
    AddressingMode.INDIRECT_Y: 5,
}


class CPU6502CycleProfiler:
    """Stima cicli CPU accurati per modalità di indirizzamento PAL (0.985248 MHz)."""

    CYCLES_MAP = {
        "LDA": 2, "STA": 4, "LDX": 2, "STX": 4, "LDY": 2, "STY": 4,
        "INC": 5, "DEC": 5, "ADC": 2, "SBC": 2, "CLC": 2, "SEC": 2,
        "CLD": 2, "SED": 2, "SEI": 2, "CLI": 2, "JSR": 6, "RTS": 6,
        "RTI": 6, "JMP": 3, "BEQ": 3, "BNE": 3, "BCC": 3, "BCS": 3,
        "BMI": 3, "BPL": 3, "BVC": 3, "BVS": 3, "CMP": 2, "CPX": 2,
        "CPY": 2, "AND": 2, "ORA": 2, "EOR": 2, "LSR": 2, "ASL": 2,
        "ROL": 2, "ROR": 2, "INX": 2, "INY": 2, "DEX": 2, "DEY": 2,
        "TAX": 2, "TAY": 2, "TXA": 2, "TYA": 2, "PHA": 3, "PLA": 4,
    }

    MODE_CYCLES_MAP: Dict[Tuple[str, AddressingMode], int] = {
        **{(op, m): c for op in ("LDA", "ADC", "SBC", "AND", "ORA", "EOR", "CMP") for m, c in _ALU_MODE_CYCLES.items()},
        ("LDX", AddressingMode.IMMEDIATE): 2, ("LDX", AddressingMode.ZERO_PAGE): 3,
        ("LDX", AddressingMode.ZERO_PAGE_Y): 4, ("LDX", AddressingMode.ABSOLUTE): 4,
        ("LDX", AddressingMode.ABSOLUTE_Y): 4,
        ("LDY", AddressingMode.IMMEDIATE): 2, ("LDY", AddressingMode.ZERO_PAGE): 3,
        ("LDY", AddressingMode.ZERO_PAGE_X): 4, ("LDY", AddressingMode.ABSOLUTE): 4,
        ("LDY", AddressingMode.ABSOLUTE_X): 4,
        ("CPX", AddressingMode.IMMEDIATE): 2, ("CPX", AddressingMode.ZERO_PAGE): 3, ("CPX", AddressingMode.ABSOLUTE): 4,
        ("CPY", AddressingMode.IMMEDIATE): 2, ("CPY", AddressingMode.ZERO_PAGE): 3, ("CPY", AddressingMode.ABSOLUTE): 4,
        # Stores
        ("STA", AddressingMode.ZERO_PAGE): 3, ("STA", AddressingMode.ZERO_PAGE_X): 4,
        ("STA", AddressingMode.ABSOLUTE): 4, ("STA", AddressingMode.ABSOLUTE_X): 5,
        ("STA", AddressingMode.ABSOLUTE_Y): 5, ("STA", AddressingMode.INDIRECT_X): 6,
        ("STA", AddressingMode.INDIRECT_Y): 6,
        ("STX", AddressingMode.ZERO_PAGE): 3, ("STX", AddressingMode.ZERO_PAGE_Y): 4, ("STX", AddressingMode.ABSOLUTE): 4,
        ("STY", AddressingMode.ZERO_PAGE): 3, ("STY", AddressingMode.ZERO_PAGE_X): 4, ("STY", AddressingMode.ABSOLUTE): 4,
        # Read-Modify-Write
        **{
            (op, m): c
            for op in ("INC", "DEC")
            for m, c in (
                (AddressingMode.ZERO_PAGE, 5),
                (AddressingMode.ZERO_PAGE_X, 6),
                (AddressingMode.ABSOLUTE, 6),
                (AddressingMode.ABSOLUTE_X, 7),
            )
        },
        **{
            (op, m): c
            for op in ("ASL", "LSR", "ROL", "ROR")
            for m, c in (
                (AddressingMode.ACCUMULATOR, 2),
                (AddressingMode.ZERO_PAGE, 5),
                (AddressingMode.ZERO_PAGE_X, 6),
                (AddressingMode.ABSOLUTE, 6),
                (AddressingMode.ABSOLUTE_X, 7),
            )
        },
        # Jumps / Calls
        ("JMP", AddressingMode.ABSOLUTE): 3,
        ("JMP", AddressingMode.INDIRECT): 5,
        ("JSR", AddressingMode.ABSOLUTE): 6,
        ("RTS", AddressingMode.IMPLIED): 6,
        ("RTI", AddressingMode.IMPLIED): 6,
    }

    @classmethod
    def get_instruction_cycles(cls, inst: Instruction) -> int:
        key = (inst.mnemonic, inst.mode)
        if key in cls.MODE_CYCLES_MAP:
            return cls.MODE_CYCLES_MAP[key]
        return cls.CYCLES_MAP.get(inst.mnemonic, 2)

    @classmethod
    def profile_block(cls, block: CodeBlock) -> Dict[str, Any]:
        cycles = 0
        count = 0
        for elem in block.elements:
            if isinstance(elem, Instruction):
                count += 1
                cycles += cls.get_instruction_cycles(elem)
        us = cycles / 0.985248
        lines = cycles / 63.0
        pct = (cycles / 19656.0) * 100.0
        return {
            "block_name": block.name,
            "instruction_count": count,
            "total_cycles": cycles,
            "execution_time_us": round(us, 2),
            "raster_lines": round(lines, 2),
            "frame_percent": round(pct, 2),
        }

    @classmethod
    def profile_program(cls, builder: ProgramBuilder) -> Dict[str, Any]:
        main_p = cls.profile_block(builder.main_block)
        sub_ps = [cls.profile_block(sb) for sb in builder.subroutines]
        tot_cycles = main_p["total_cycles"] + sum(sp["total_cycles"] for sp in sub_ps)
        tot_inst = main_p["instruction_count"] + sum(sp["instruction_count"] for sp in sub_ps)
        tot_us = tot_cycles / 0.985248
        return {
            "total_instructions": tot_inst,
            "total_cycles": tot_cycles,
            "total_time_us": round(tot_us, 2),
            "total_time_ms": round(tot_us / 1000.0, 4),
            "total_raster_lines": round(tot_cycles / 63.0, 2),
            "total_frame_percent": round((tot_cycles / 19656.0) * 100.0, 2),
            "main_profile": main_p,
            "subroutine_profiles": sub_ps,
        }

    @classmethod
    def format_profile_report(cls, program_profile: Dict[str, Any]) -> str:
        lines = [
            "=== COMMODORE 64 6502 CPU CYCLE PROFILER REPORT ===",
            f"  Istruzioni totali:       {program_profile['total_instructions']}",
            f"  Cicli stimati:           {program_profile['total_cycles']} cicli",
            f"  Tempo PAL (0.985 MHz):   {program_profile['total_time_us']} us ({program_profile['total_time_ms']} ms)",
            f"  Linee raster consumate:  {program_profile['total_raster_lines']} / 312",
            f"  Budget frame 50Hz:       {program_profile['total_frame_percent']}% di 19,656 cicli",
            "---------------------------------------------------",
            f"  [Main] {program_profile['main_profile']['total_cycles']} cicli | {program_profile['main_profile']['frame_percent']}% frame",
        ]
        for sub in program_profile["subroutine_profiles"]:
            lines.append(
                f"  [Sub {sub['block_name']}] {sub['total_cycles']} cicli | {sub['frame_percent']}% frame"
            )
        lines.append("===================================================")
        return "\\n".join(lines)
`,
  },
  {
    path: 'src/c64lib/core/emulator.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'Emulatore MOS 6502 minimale in Python puro per test E2E dei file .prg compilati.',
    content: `"""Emulatore MOS 6502 minimale in Python puro per smoke/E2E test sui file .prg compilati."""

import re
from typing import Dict, Optional

FLAG_C = 0x01
FLAG_Z = 0x02
FLAG_I = 0x04
FLAG_D = 0x08
FLAG_B = 0x10
FLAG_U = 0x20
FLAG_V = 0x40
FLAG_N = 0x80


class Mini6502Emulator:
    """Esegue realmente byte machine-code MOS 6502 (RAM 64KB, stack, flag, branch, JSR/RTS)."""

    def __init__(self) -> None:
        self.ram = bytearray(65536)
        self.a = 0
        self.x = 0
        self.y = 0
        self.sp = 0xFD
        self.pc = 0x080D
        self.p = FLAG_U
        self.cycles = 0
        self.instructions_executed = 0
        self.halted = False
        self.halt_reason = ""

    def reset(self) -> None:
        self.ram[:] = b"\\x00" * 65536
        self.a = 0
        self.x = 0
        self.y = 0
        self.sp = 0xFD
        self.pc = 0x080D
        self.p = FLAG_U
        self.cycles = 0
        self.instructions_executed = 0
        self.halted = False
        self.halt_reason = ""

    def load_prg(self, prg_bytes: bytes, entry_pc: Optional[int] = None) -> int:
        """Carica un file .prg (2 byte load address LE + payload) e rileva automaticamente SYS <addr>."""
        if len(prg_bytes) < 2:
            raise ValueError("File PRG troppo corto (manca indirizzo di caricamento).")
        load_addr = prg_bytes[0] | (prg_bytes[1] << 8)
        payload = prg_bytes[2:]
        end_addr = load_addr + len(payload)
        if end_addr > 65536:
            raise ValueError(f"Payload PRG supera 64KB: \${end_addr:04X}")
        self.ram[load_addr:end_addr] = payload

        if entry_pc is not None:
            self.pc = entry_pc & 0xFFFF
        elif load_addr == 0x0801 and len(payload) >= 12 and payload[4] == 0x9E:
            # Token BASIC SYS ($9E) seguito da cifre ASCII prima del terminatore 0x00
            raw_digits = payload[5:12].split(b"\\x00", 1)[0].decode("ascii", errors="ignore").strip()
            m = re.match(r"(\\d+)", raw_digits)
            self.pc = int(m.group(1)) if m else 0x080D
        else:
            self.pc = load_addr
        self.halted = False
        self.halt_reason = ""
        return self.pc

    def _get_flag(self, mask: int) -> int:
        return 1 if (self.p & mask) else 0

    def _set_flag(self, mask: int, cond: bool) -> None:
        if cond:
            self.p |= mask
        else:
            self.p &= (~mask) & 0xFF

    def _update_zn(self, val: int) -> int:
        val &= 0xFF
        self._set_flag(FLAG_Z, val == 0)
        self._set_flag(FLAG_N, bool(val & 0x80))
        return val

    def _push(self, val: int) -> None:
        self.ram[0x0100 + self.sp] = val & 0xFF
        self.sp = (self.sp - 1) & 0xFF

    def _pull(self) -> int:
        self.sp = (self.sp + 1) & 0xFF
        return self.ram[0x0100 + self.sp]

    def _fetch8(self) -> int:
        val = self.ram[self.pc]
        self.pc = (self.pc + 1) & 0xFFFF
        return val

    def _fetch16(self) -> int:
        lo = self._fetch8()
        hi = self._fetch8()
        return lo | (hi << 8)

    def _read16(self, addr: int) -> int:
        return self.ram[addr & 0xFFFF] | (self.ram[(addr + 1) & 0xFFFF] << 8)

    def _addr_zp(self) -> int:
        return self._fetch8()

    def _addr_zpx(self) -> int:
        return (self._fetch8() + self.x) & 0xFF

    def _addr_zpy(self) -> int:
        return (self._fetch8() + self.y) & 0xFF

    def _addr_abs(self) -> int:
        return self._fetch16()

    def _addr_absx(self) -> int:
        return (self._fetch16() + self.x) & 0xFFFF

    def _addr_absy(self) -> int:
        return (self._fetch16() + self.y) & 0xFFFF

    def _addr_indx(self) -> int:
        zp = (self._fetch8() + self.x) & 0xFF
        return self.ram[zp] | (self.ram[(zp + 1) & 0xFF] << 8)

    def _addr_indy(self) -> int:
        zp = self._fetch8()
        base = self.ram[zp] | (self.ram[(zp + 1) & 0xFF] << 8)
        return (base + self.y) & 0xFFFF

    def _adc(self, val: int) -> None:
        c = self._get_flag(FLAG_C)
        res = self.a + val + c
        self._set_flag(FLAG_V, bool(~(self.a ^ val) & (self.a ^ res) & 0x80))
        if self._get_flag(FLAG_D):
            lo = (self.a & 0x0F) + (val & 0x0F) + c
            hi = (self.a >> 4) + (val >> 4)
            if lo > 9:
                lo -= 10
                hi += 1
            self._set_flag(FLAG_C, hi > 9)
            if hi > 9:
                hi -= 10
            self.a = self._update_zn(((hi & 0x0F) << 4) | (lo & 0x0F))
        else:
            self._set_flag(FLAG_C, res > 0xFF)
            self.a = self._update_zn(res)

    def _sbc(self, val: int) -> None:
        c = self._get_flag(FLAG_C)
        borrow = 1 - c
        if self._get_flag(FLAG_D):
            lo = (self.a & 0x0F) - (val & 0x0F) - borrow
            hi = (self.a >> 4) - (val >> 4)
            if lo < 0:
                lo += 10
                hi -= 1
            self._set_flag(FLAG_C, hi >= 0)
            if hi < 0:
                hi += 10
            res_bin = self.a - val - borrow
            self._set_flag(FLAG_V, bool((self.a ^ val) & (self.a ^ res_bin) & 0x80))
            self.a = self._update_zn(((hi & 0x0F) << 4) | (lo & 0x0F))
        else:
            res = self.a - val - borrow
            self._set_flag(FLAG_C, res >= 0)
            self._set_flag(FLAG_V, bool((self.a ^ val) & (self.a ^ res) & 0x80))
            self.a = self._update_zn(res)

    def _cmp(self, reg: int, val: int) -> None:
        self._set_flag(FLAG_C, reg >= val)
        self._update_zn((reg - val) & 0xFF)

    def _branch(self, cond: bool) -> None:
        off = self._fetch8()
        if off & 0x80:
            off -= 256
        if cond:
            self.pc = (self.pc + off) & 0xFFFF
            self.cycles += 1

    def _asl_val(self, val: int) -> int:
        self._set_flag(FLAG_C, bool(val & 0x80))
        return self._update_zn((val << 1) & 0xFF)

    def _lsr_val(self, val: int) -> int:
        self._set_flag(FLAG_C, bool(val & 0x01))
        return self._update_zn(val >> 1)

    def _rol_val(self, val: int) -> int:
        c = self._get_flag(FLAG_C)
        self._set_flag(FLAG_C, bool(val & 0x80))
        return self._update_zn(((val << 1) | c) & 0xFF)

    def _ror_val(self, val: int) -> int:
        c = self._get_flag(FLAG_C) << 7
        self._set_flag(FLAG_C, bool(val & 0x01))
        return self._update_zn((val >> 1) | c)

    def step(self, stop_on_loop: bool = True) -> bool:
        """Esegue una singola istruzione 6502. Restituisce False se arrestato."""
        if self.halted:
            return False
        pc_before = self.pc
        op = self._fetch8()
        self.cycles += 2

        # Stop / Implied / Flags
        if op == 0x00:  # BRK
            self.halted = True
            self.halt_reason = "BRK"
            return False
        elif op == 0xEA:  # NOP
            pass
        elif op == 0x18: self._set_flag(FLAG_C, False)
        elif op == 0x38: self._set_flag(FLAG_C, True)
        elif op == 0x58: self._set_flag(FLAG_I, False)
        elif op == 0x78: self._set_flag(FLAG_I, True)
        elif op == 0xB8: self._set_flag(FLAG_V, False)
        elif op == 0xD8: self._set_flag(FLAG_D, False)
        elif op == 0xF8: self._set_flag(FLAG_D, True)
        # Transfers
        elif op == 0xAA: self.x = self._update_zn(self.a)
        elif op == 0xA8: self.y = self._update_zn(self.a)
        elif op == 0x8A: self.a = self._update_zn(self.x)
        elif op == 0x98: self.a = self._update_zn(self.y)
        elif op == 0xBA: self.x = self._update_zn(self.sp)
        elif op == 0x9A: self.sp = self.x
        # Stack
        elif op == 0x48: self._push(self.a)
        elif op == 0x68: self.a = self._update_zn(self._pull())
        elif op == 0x08: self._push(self.p | FLAG_B | FLAG_U)
        elif op == 0x28: self.p = (self._pull() & (~FLAG_B)) | FLAG_U
        # Inc/Dec registers
        elif op == 0xE8: self.x = self._update_zn(self.x + 1)
        elif op == 0xC8: self.y = self._update_zn(self.y + 1)
        elif op == 0xCA: self.x = self._update_zn(self.x - 1)
        elif op == 0x88: self.y = self._update_zn(self.y - 1)
        # Jumps / Subroutines
        elif op == 0x4C:  # JMP abs
            target = self._fetch16()
            if stop_on_loop and target == pc_before:
                self.pc = target
                self.halted = True
                self.halt_reason = "SELF_LOOP"
                return False
            self.pc = target
        elif op == 0x6C:  # JMP (ind)
            ptr = self._fetch16()
            lo = self.ram[ptr]
            hi = self.ram[(ptr & 0xFF00) | ((ptr + 1) & 0xFF)]
            self.pc = lo | (hi << 8)
        elif op == 0x20:  # JSR abs
            target = self._fetch16()
            ret = (self.pc - 1) & 0xFFFF
            self._push((ret >> 8) & 0xFF)
            self._push(ret & 0xFF)
            self.pc = target
            self.cycles += 4
        elif op == 0x60:  # RTS
            lo = self._pull()
            hi = self._pull()
            self.pc = ((lo | (hi << 8)) + 1) & 0xFFFF
            self.cycles += 4
        elif op == 0x40:  # RTI
            self.p = (self._pull() & (~FLAG_B)) | FLAG_U
            lo = self._pull()
            hi = self._pull()
            self.pc = lo | (hi << 8)
            self.cycles += 4
        # Branches
        elif op == 0x90: self._branch(not self._get_flag(FLAG_C))
        elif op == 0xB0: self._branch(bool(self._get_flag(FLAG_C)))
        elif op == 0xF0: self._branch(bool(self._get_flag(FLAG_Z)))
        elif op == 0xD0: self._branch(not self._get_flag(FLAG_Z))
        elif op == 0x30: self._branch(bool(self._get_flag(FLAG_N)))
        elif op == 0x10: self._branch(not self._get_flag(FLAG_N))
        elif op == 0x50: self._branch(not self._get_flag(FLAG_V))
        elif op == 0x70: self._branch(bool(self._get_flag(FLAG_V)))
        # Loads
        elif op == 0xA9: self.a = self._update_zn(self._fetch8())
        elif op == 0xA5: self.a = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB5: self.a = self._update_zn(self.ram[self._addr_zpx()])
        elif op == 0xAD: self.a = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBD: self.a = self._update_zn(self.ram[self._addr_absx()])
        elif op == 0xB9: self.a = self._update_zn(self.ram[self._addr_absy()])
        elif op == 0xA1: self.a = self._update_zn(self.ram[self._addr_indx()])
        elif op == 0xB1: self.a = self._update_zn(self.ram[self._addr_indy()])
        elif op == 0xA2: self.x = self._update_zn(self._fetch8())
        elif op == 0xA6: self.x = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB6: self.x = self._update_zn(self.ram[self._addr_zpy()])
        elif op == 0xAE: self.x = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBE: self.x = self._update_zn(self.ram[self._addr_absy()])
        elif op == 0xA0: self.y = self._update_zn(self._fetch8())
        elif op == 0xA4: self.y = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB4: self.y = self._update_zn(self.ram[self._addr_zpx()])
        elif op == 0xAC: self.y = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBC: self.y = self._update_zn(self.ram[self._addr_absx()])
        # Stores
        elif op == 0x85: self.ram[self._addr_zp()] = self.a
        elif op == 0x95: self.ram[self._addr_zpx()] = self.a
        elif op == 0x8D: self.ram[self._addr_abs()] = self.a
        elif op == 0x9D: self.ram[self._addr_absx()] = self.a
        elif op == 0x99: self.ram[self._addr_absy()] = self.a
        elif op == 0x81: self.ram[self._addr_indx()] = self.a
        elif op == 0x91: self.ram[self._addr_indy()] = self.a
        elif op == 0x86: self.ram[self._addr_zp()] = self.x
        elif op == 0x96: self.ram[self._addr_zpy()] = self.x
        elif op == 0x8E: self.ram[self._addr_abs()] = self.x
        elif op == 0x84: self.ram[self._addr_zp()] = self.y
        elif op == 0x94: self.ram[self._addr_zpx()] = self.y
        elif op == 0x8C: self.ram[self._addr_abs()] = self.y
        # ALU: ORA, AND, EOR, ADC, SBC
        elif op == 0x09: self.a = self._update_zn(self.a | self._fetch8())
        elif op == 0x05: self.a = self._update_zn(self.a | self.ram[self._addr_zp()])
        elif op == 0x15: self.a = self._update_zn(self.a | self.ram[self._addr_zpx()])
        elif op == 0x0D: self.a = self._update_zn(self.a | self.ram[self._addr_abs()])
        elif op == 0x1D: self.a = self._update_zn(self.a | self.ram[self._addr_absx()])
        elif op == 0x19: self.a = self._update_zn(self.a | self.ram[self._addr_absy()])
        elif op == 0x29: self.a = self._update_zn(self.a & self._fetch8())
        elif op == 0x25: self.a = self._update_zn(self.a & self.ram[self._addr_zp()])
        elif op == 0x35: self.a = self._update_zn(self.a & self.ram[self._addr_zpx()])
        elif op == 0x2D: self.a = self._update_zn(self.a & self.ram[self._addr_abs()])
        elif op == 0x3D: self.a = self._update_zn(self.a & self.ram[self._addr_absx()])
        elif op == 0x39: self.a = self._update_zn(self.a & self.ram[self._addr_absy()])
        elif op == 0x49: self.a = self._update_zn(self.a ^ self._fetch8())
        elif op == 0x45: self.a = self._update_zn(self.a ^ self.ram[self._addr_zp()])
        elif op == 0x4D: self.a = self._update_zn(self.a ^ self.ram[self._addr_abs()])
        elif op == 0x69: self._adc(self._fetch8())
        elif op == 0x65: self._adc(self.ram[self._addr_zp()])
        elif op == 0x75: self._adc(self.ram[self._addr_zpx()])
        elif op == 0x6D: self._adc(self.ram[self._addr_abs()])
        elif op == 0x7D: self._adc(self.ram[self._addr_absx()])
        elif op == 0x79: self._adc(self.ram[self._addr_absy()])
        elif op == 0xE9: self._sbc(self._fetch8())
        elif op == 0xE5: self._sbc(self.ram[self._addr_zp()])
        elif op == 0xF5: self._sbc(self.ram[self._addr_zpx()])
        elif op == 0xED: self._sbc(self.ram[self._addr_abs()])
        elif op == 0xFD: self._sbc(self.ram[self._addr_absx()])
        elif op == 0xF9: self._sbc(self.ram[self._addr_absy()])
        # Compare & BIT
        elif op == 0xC9: self._cmp(self.a, self._fetch8())
        elif op == 0xC5: self._cmp(self.a, self.ram[self._addr_zp()])
        elif op == 0xCD: self._cmp(self.a, self.ram[self._addr_abs()])
        elif op == 0xDD: self._cmp(self.a, self.ram[self._addr_absx()])
        elif op == 0xD9: self._cmp(self.a, self.ram[self._addr_absy()])
        elif op == 0xE0: self._cmp(self.x, self._fetch8())
        elif op == 0xE4: self._cmp(self.x, self.ram[self._addr_zp()])
        elif op == 0xEC: self._cmp(self.x, self.ram[self._addr_abs()])
        elif op == 0xC0: self._cmp(self.y, self._fetch8())
        elif op == 0xC4: self._cmp(self.y, self.ram[self._addr_zp()])
        elif op == 0xCC: self._cmp(self.y, self.ram[self._addr_abs()])
        elif op == 0x24:
            v = self.ram[self._addr_zp()]
            self._set_flag(FLAG_Z, (self.a & v) == 0)
            self._set_flag(FLAG_N, bool(v & 0x80))
            self._set_flag(FLAG_V, bool(v & 0x40))
        elif op == 0x2C:
            v = self.ram[self._addr_abs()]
            self._set_flag(FLAG_Z, (self.a & v) == 0)
            self._set_flag(FLAG_N, bool(v & 0x80))
            self._set_flag(FLAG_V, bool(v & 0x40))
        # Shifts / Rotates
        elif op == 0x0A: self.a = self._asl_val(self.a)
        elif op == 0x06:
            addr = self._addr_zp(); self.ram[addr] = self._asl_val(self.ram[addr])
        elif op == 0x0E:
            addr = self._addr_abs(); self.ram[addr] = self._asl_val(self.ram[addr])
        elif op == 0x4A: self.a = self._lsr_val(self.a)
        elif op == 0x46:
            addr = self._addr_zp(); self.ram[addr] = self._lsr_val(self.ram[addr])
        elif op == 0x4E:
            addr = self._addr_abs(); self.ram[addr] = self._lsr_val(self.ram[addr])
        elif op == 0x2A: self.a = self._rol_val(self.a)
        elif op == 0x26:
            addr = self._addr_zp(); self.ram[addr] = self._rol_val(self.ram[addr])
        elif op == 0x2E:
            addr = self._addr_abs(); self.ram[addr] = self._rol_val(self.ram[addr])
        elif op == 0x6A: self.a = self._ror_val(self.a)
        elif op == 0x66:
            addr = self._addr_zp(); self.ram[addr] = self._ror_val(self.ram[addr])
        elif op == 0x6E:
            addr = self._addr_abs(); self.ram[addr] = self._ror_val(self.ram[addr])
        # INC / DEC memory
        elif op == 0xE6:
            addr = self._addr_zp(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xF6:
            addr = self._addr_zpx(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xEE:
            addr = self._addr_abs(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xFE:
            addr = self._addr_absx(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xC6:
            addr = self._addr_zp(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xD6:
            addr = self._addr_zpx(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xCE:
            addr = self._addr_abs(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xDE:
            addr = self._addr_absx(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        else:
            raise NotImplementedError(f"Opcode non supportato da Mini6502Emulator: \${op:02X} a PC=\${pc_before:04X}")

        self.instructions_executed += 1
        return True

    def run(self, max_instructions: int = 5000, stop_on_loop: bool = True) -> int:
        """Esegue fino a BRK, loop infinito JMP * o limite istruzioni."""
        count = 0
        while count < max_instructions and not self.halted:
            if not self.step(stop_on_loop=stop_on_loop):
                break
            count += 1
        if not self.halted and count >= max_instructions:
            self.halt_reason = "MAX_INSTRUCTIONS"
        return count

    def get_vic_state(self) -> Dict[str, int]:
        return {
            "border": self.ram[0xD020],
            "background": self.ram[0xD021],
            "d011": self.ram[0xD011],
            "d012": self.ram[0xD012],
            "d016": self.ram[0xD016],
            "d018": self.ram[0xD018],
            "spena": self.ram[0xD015],
        }

    def read_screen_text(self, row: int = 0, cols: int = 40, base: int = 0x0400) -> str:
        """Decodifica ScreenCode C64 in testo ASCII leggibile."""
        start = base + row * 40
        out = []
        for b in self.ram[start : start + cols]:
            if 1 <= b <= 26:
                out.append(chr(b + 64))
            elif 32 <= b <= 63:
                out.append(chr(b))
            else:
                out.append(" ")
        return "".join(out)
`,
  },

  // ================= LAYER 1: HARDWARE =================
  {
    path: 'src/c64lib/hardware/__init__.py',
    language: 'python',
    group: 'layer1',
    layer: 1,
    description: 'Esportazioni pubbliche Layer 1: MemoryMap, ZeroPageAllocator, VIC2, SID, CIA1/2, Kernal e Joystick.',
    content: `"""Layer 1 — Mappatura hardware Commodore 64 e driver I/O di basso livello."""

from .memory import Kernal, MemoryMap, SystemVectors, ZeroPageAllocator
from .chips import CIA1, CIA2, SID, VIC2
from .input import JoystickPort2

__all__ = [
    "MemoryMap",
    "ZeroPageAllocator",
    "SystemVectors",
    "Kernal",
    "VIC2",
    "SID",
    "CIA1",
    "CIA2",
    "JoystickPort2",
]
`,
  },
  {
    path: 'src/c64lib/hardware/memory.py',
    language: 'python',
    group: 'layer1',
    layer: 1,
    description: 'Mappa Zero Page senza sovrapposizioni, ZeroPageAllocator, RAM libera ($C000) e Kernal.',
    content: `"""Costanti della mappa memoria Commodore 64, allocatore Zero Page e routine Kernal."""

from typing import Dict

from ..core.types import Word


class ZeroPageAllocator:
    """Allocatore statico che impedisce collisioni tra indirizzi Zero Page dei moduli."""

    def __init__(self, start: int = 0x00A5, end: int = 0x00F2) -> None:
        self._cursor = start
        self._end = end
        self._allocations: Dict[str, Word] = {}

    def alloc(self, name: str) -> Word:
        if name in self._allocations:
            return self._allocations[name]
        if self._cursor > self._end:
            raise MemoryError(f"Zero Page esaurita durante allocazione di '{name}'")
        addr = Word(self._cursor)
        self._allocations[name] = addr
        self._cursor += 1
        return addr

    def snapshot(self) -> Dict[str, Word]:
        return dict(self._allocations)


class MemoryMap:
    D6510 = Word(0x0000)
    R6510 = Word(0x0001)

    # Scratch temporanei dedicati (nessuna sovrapposizione con stato di gioco o IRQ)
    USER_ZP_TMP_SWAP = Word(0x009B)   # Temp swap Y in SpriteMultiplexerManager
    USER_ZP_TMP_AI = Word(0x009C)     # Temp |dx| in EnemyAIManager
    USER_ZP_TMP_COL_X = Word(0x009D)  # Colonna tile temporanea (collisioni)
    USER_ZP_TMP_COL_Y = Word(0x009E)  # Riga tile temporanea (collisioni)
    USER_ZP_TMP_RLE = Word(0x009F)    # Contatore repeat in RLEDecompressor6502
    USER_ZP_TMP_COL_LO = Word(0x00A1) # Puntatore Screen RAM LSB (collisioni 2D)
    USER_ZP_TMP_COL_HI = Word(0x00A2) # Puntatore Screen RAM MSB (collisioni 2D)
    USER_ZP_DISK_LO = Word(0x00A3)    # Puntatore disco LSB (Fastloader / Save)
    USER_ZP_DISK_HI = Word(0x00A4)    # Puntatore disco MSB (Fastloader / Save)

    # Zero Page persistente per i sottosistemi di gioco (tutti indirizzi distinti)
    USER_ZP_F3 = Word(0x00F3)  # Slot attivo Name Entry
    USER_ZP_F4 = Word(0x00F4)  # Settore X Map Streamer
    USER_ZP_F5 = Word(0x00F5)  # Settore Y Map Streamer
    USER_ZP_F6 = Word(0x00F6)  # Ciclo animazione Color RAM
    USER_ZP_F7 = Word(0x00F7)  # Buffer video attivo (Double Buffer)
    USER_ZP_F8 = Word(0x00F8)  # Fine Scroll Y
    USER_ZP_F9 = Word(0x00F9)  # Fine Scroll X
    USER_ZP_FA = Word(0x00FA)  # Step melodia SID (IRQ)
    USER_ZP_FB = Word(0x00FB)  # Punteggio BCD
    USER_ZP_FC = Word(0x00FC)  # Vite residue
    USER_ZP_FD = Word(0x00FD)  # Frame tick contatore IRQ SID
    USER_ZP_FE = Word(0x00FE)  # Game State (0=Title, 1=Playing, 2=GameOver, 3=NameEntry)

    SCREEN_RAM_A = Word(0x0400)
    SCREEN_RAM_B = Word(0x2000)  # Fuori dall'area programma $0801
    COLOR_RAM = Word(0xD800)
    FREE_RAM_START = Word(0xC000)


class SystemVectors:
    IRQ_VECTOR_LO = Word(0x0314)
    IRQ_VECTOR_HI = Word(0x0315)
    DEFAULT_KERNAL_IRQ = Word(0xEA31)


class Kernal:
    CHROUT = Word(0xFFD2)
    GETIN = Word(0xFFE4)
`,
  },
  {
    path: 'src/c64lib/hardware/chips.py',
    language: 'python',
    group: 'layer1',
    layer: 1,
    description: 'Registri hardware completi di VIC-II ($D000), SID ($D400), CIA1 ($DC00) e CIA2 ($DD00).',
    content: `"""Mappatura registri dei chip dedicati MOS 6569 (VIC-II), 6581/8580 (SID) e 6526 (CIA1/CIA2)."""

from ..core.types import Word


class VIC2:
    BASE = Word(0xD000)
    SP0X = Word(0xD000)
    SP0Y = Word(0xD001)
    SP1X = Word(0xD002)
    SP1Y = Word(0xD003)
    SP2X = Word(0xD004)
    SP2Y = Word(0xD005)
    SP3X = Word(0xD006)
    SP3Y = Word(0xD007)
    SP4X = Word(0xD008)
    SP4Y = Word(0xD009)
    SP5X = Word(0xD00A)
    SP5Y = Word(0xD00B)
    SP6X = Word(0xD00C)
    SP6Y = Word(0xD00D)
    SP7X = Word(0xD00E)
    SP7Y = Word(0xD00F)

    MSB_X = Word(0xD010)
    CR1 = Word(0xD011)
    RASTER = Word(0xD012)
    SPENA = Word(0xD015)
    CR2 = Word(0xD016)
    MEMPTR = Word(0xD018)
    IRFLAGS = Word(0xD019)
    IRMASK = Word(0xD01A)
    SPSPLCL = Word(0xD01E)
    BORDERCOLOR = Word(0xD020)
    BGCOLOR0 = Word(0xD021)

    SP0COL = Word(0xD027)
    SP1COL = Word(0xD028)
    SP2COL = Word(0xD029)
    SP3COL = Word(0xD02A)
    SP4COL = Word(0xD02B)
    SP5COL = Word(0xD02C)
    SP6COL = Word(0xD02D)
    SP7COL = Word(0xD02E)


class SID:
    BASE = Word(0xD400)
    V1_FREQ_LO = Word(0xD400)
    V1_FREQ_HI = Word(0xD401)
    V1_PW_LO = Word(0xD402)
    V1_PW_HI = Word(0xD403)
    V1_CR = Word(0xD404)
    V1_AD = Word(0xD405)
    V1_SR = Word(0xD406)

    V2_FREQ_LO = Word(0xD407)
    V2_FREQ_HI = Word(0xD408)
    V2_PW_LO = Word(0xD409)
    V2_PW_HI = Word(0xD40A)
    V2_CR = Word(0xD40B)
    V2_AD = Word(0xD40C)
    V2_SR = Word(0xD40D)

    V3_FREQ_LO = Word(0xD40E)
    V3_FREQ_HI = Word(0xD40F)
    V3_PW_LO = Word(0xD410)
    V3_PW_HI = Word(0xD411)
    V3_CR = Word(0xD412)
    V3_AD = Word(0xD413)
    V3_SR = Word(0xD414)

    SIGVOL = Word(0xD418)


class CIA1:
    BASE = Word(0xDC00)
    PRA = Word(0xDC00)  # Joystick Port 2 / colonne tastiera
    PRB = Word(0xDC01)  # Joystick Port 1 / righe tastiera
    ICR = Word(0xDC0D)


class CIA2:
    BASE = Word(0xDD00)
    PRA = Word(0xDD00)  # Bank VIC-II / bus seriale IEC 1541
    PRB = Word(0xDD01)
    ICR = Word(0xDD0D)
`,
  },
  {
    path: 'src/c64lib/hardware/input.py',
    language: 'python',
    group: 'layer1',
    layer: 1,
    description: 'Driver JoystickPort2 attivo basso su CIA1 PRA ($DC00) con ritorno Condition IR.',
    content: `"""Driver per la lettura del Joystick su Porta 2 via CIA1 ($DC00)."""

from ..core.cpu6502 import CPU6502
from ..core.ir import Condition, ProgramBuilder
from ..core.types import AddressingMode
from .chips import CIA1


class JoystickPort2:
    """Legge le direzioni (SU/GIU/SX/DX) e il pulsante Fire (attivo basso)."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def read_port(self) -> None:
        self.builder.emit(CPU6502.LDA(CIA1.PRA, AddressingMode.ABSOLUTE))

    def _test_mask(self, mask: int) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", mask, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_pressed_up(self) -> Condition:
        return self._test_mask(0x01)

    def is_pressed_down(self) -> Condition:
        return self._test_mask(0x02)

    def is_pressed_left(self) -> Condition:
        return self._test_mask(0x04)

    def is_pressed_right(self) -> Condition:
        return self._test_mask(0x08)

    def is_fire_pressed(self) -> Condition:
        return self._test_mask(0x10)
`,
  },
];
