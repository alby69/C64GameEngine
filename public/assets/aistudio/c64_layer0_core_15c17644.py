import os
import struct
from enum import Enum, auto, IntEnum
from typing import List, Union, Optional, Dict, Tuple, Any


class Byte:
    """Rappresenta un valore a 8 bit (0-255 / $00-$FF)."""
    def __init__(self, value: int):
        if not (0 <= value <= 255):
            raise ValueError(f"Valore fuori dal range Byte (0-255): {value}")
        self.value = value

    def bit_set(self, bit_index: int) -> "Byte":
        return Byte(self.value | (1 << bit_index))

    def bit_clear(self, bit_index: int) -> "Byte":
        return Byte(self.value & ~(1 << bit_index))

    def bit_toggle(self, bit_index: int) -> "Byte":
        return Byte(self.value ^ (1 << bit_index))

    def to_hex(self) -> str:
        return f"${self.value:02X}"

    def __repr__(self):
        return f"Byte({self.to_hex()})"



class Word:
    """Rappresenta un indirizzo a 16 bit (0-65535 / $0000-$FFFF) in Little-Endian."""
    def __init__(self, value: int):
        if not (0 <= value <= 65535):
            raise ValueError(f"Valore fuori dal range Word (0-65535): {value}")
        self.value = value

    @property
    def lsb(self) -> Byte:
        return Byte(self.value & 0xFF)

    @property
    def msb(self) -> Byte:
        return Byte((self.value >> 8) & 0xFF)

    def to_hex(self) -> str:
        return f"${self.value:04X}"

    def __repr__(self):
        return f"Word({self.to_hex()})"



class AddressingMode(Enum):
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



class Instruction:
    """Rappresenta una singola istruzione Assembly 6502."""
    def __init__(self, mnemonic: str, operand: Optional[Union[Byte, Word, int, str]] = None, mode: AddressingMode = AddressingMode.IMPLIED):
        self.mnemonic = mnemonic.upper()
        self.operand = operand
        self.mode = mode

    def to_asm(self) -> str:
        if self.operand is None or self.mode == AddressingMode.IMPLIED:
            return f"    {self.mnemonic}"

        if isinstance(self.operand, (Byte, Word)):
            val = self.operand.to_hex()
        elif isinstance(self.operand, int):
            val = f"${self.operand:02X}" if self.operand <= 0xFF and self.mode not in (AddressingMode.ABSOLUTE, AddressingMode.ABSOLUTE_X, AddressingMode.ABSOLUTE_Y) else f"${self.operand:04X}"
        else:
            val = str(self.operand)

        formatters = {
            AddressingMode.ACCUMULATOR: f"    {self.mnemonic} A",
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

    def __repr__(self):
        return self.to_asm()



class CPU6502:
    """Emettitore di istruzioni assembly per il processore 6502."""
    @staticmethod
    def emit(mnemonic: str, operand=None, mode=AddressingMode.IMPLIED) -> Instruction:
        return Instruction(mnemonic, operand, mode)

    @classmethod
    def LDA(cls, operand, mode=AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDA", operand, mode)

    @classmethod
    def STA(cls, operand, mode=AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STA", operand, mode)

    @classmethod
    def LDX(cls, operand, mode=AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDX", operand, mode)

    @classmethod
    def STX(cls, operand, mode=AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STX", operand, mode)

    @classmethod
    def LDY(cls, operand, mode=AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDY", operand, mode)

    @classmethod
    def STY(cls, operand, mode=AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STY", operand, mode)

    @classmethod
    def JSR(cls, target) -> Instruction:
        return cls.emit("JSR", target, AddressingMode.ABSOLUTE)

    @classmethod
    def RTS(cls) -> Instruction:
        return cls.emit("RTS", mode=AddressingMode.IMPLIED)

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
    def ADC(cls, operand, mode=AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("ADC", operand, mode)

    @classmethod
    def SBC(cls, operand, mode=AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("SBC", operand, mode)


# ============================================================================= Calabria Hardware
# LAYER 1: MAPPATURA HARDWARE COMMODORE 64 & KERNAL JUMP TABLE
# ==============================================================================


class Label:
    def __init__(self, name: str):
        self.name = name

    def to_asm(self) -> str:
        return f"{self.name}:"

    def __repr__(self):
        return f"Label({self.name})"



class CodeBlock:
    def __init__(self, name: str = "block"):
        self.name = name
        self.elements: List[Union[Instruction, Label, str]] = []

    def add(self, element: Union[Instruction, Label, str]):
        self.elements.append(element)
        return element

    def add_comment(self, text: str):
        self.elements.append(f"    ; {text}")

    def to_asm(self) -> str:
        lines = []
        for elem in self.elements:
            if isinstance(elem, (Instruction, Label)):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)
        return "\n".join(lines)



class ProgramBuilder:
    def __init__(self, start_address: int = 0x0801):
        self.start_address = start_address
        self.main_block = CodeBlock("main")
        self.subroutines: List[CodeBlock] = []
        self._current_block = self.main_block
        self._label_counter = 0

    def generate_label(self, prefix: str = "lbl") -> Label:
        self._label_counter += 1
        return Label(f"{prefix}_{self._label_counter:03d}")

    def emit(self, instruction: Instruction):
        self._current_block.add(instruction)

    def add_label(self, label: Label):
        self._current_block.add(label)

    def add_comment(self, text: str):
        self._current_block.add_comment(text)

    def create_subroutine(self, name: str) -> CodeBlock:
        sub_block = CodeBlock(f"sub_{name}")
        sub_block.add(Label(name))
        self.subroutines.append(sub_block)
        return sub_block

    def to_asm(self) -> str:
        output = [f"; --- Program Start at ${self.start_address:04X} ---", self.main_block.to_asm()]
        if self.subroutines:
            output.append("\n; --- Subroutines ---")
            for sub in self.subroutines:
                output.append(sub.to_asm())
                output.append("    RTS\n")
        return "\n".join(output)



class Condition(Enum):
    EQUAL = auto()
    NOT_EQUAL = auto()
    CARRY_SET = auto()
    CARRY_CLEAR = auto()



class BranchHelper:
    INVERTED_BRANCHES = {
        Condition.EQUAL: "BNE",
        Condition.NOT_EQUAL: "BEQ",
        Condition.CARRY_SET: "BCC",
        Condition.CARRY_CLEAR: "BCS",
    }

    @classmethod
    def emit_skip_if_false(cls, builder: ProgramBuilder, condition: Condition, target_label: Label):
        branch_op = cls.INVERTED_BRANCHES[condition]
        builder.emit(CPU6502.emit(branch_op, target_label.name, AddressingMode.ABSOLUTE))



class IfBlock:
    def __init__(self, builder: ProgramBuilder, condition: Condition):
        self.builder = builder
        self.condition = condition
        self.else_label = builder.generate_label("else")
        self.end_label = builder.generate_label("endif")
        self.has_else = False

    def __enter__(self):
        BranchHelper.emit_skip_if_false(self.builder, self.condition, self.else_label)
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if not self.has_else:
            self.builder.add_label(self.else_label)
        else:
            self.builder.add_label(self.end_label)

    def Else(self):
        self.has_else = True
        self.builder.emit(CPU6502.emit("JMP", self.end_label.name, AddressingMode.ABSOLUTE))
        self.builder.add_label(self.else_label)


# ==============================================================================
# LAYER 3: MIDI FILE CONVERTER & SFX PROGRAMMABLE ENVELOPE ENGINE
# ==============================================================================


class BasicStub:
    @staticmethod
    def generate_header(entry_point: int = 2061) -> bytes:
        load_address = bytes([0x01, 0x08])
        sys_target_str = f" {entry_point}".encode('ascii')
        next_line_addr = 0x0801 + 2 + 2 + 1 + len(sys_target_str) + 1

        stub = bytearray()
        stub.append(next_line_addr & 0xFF)
        stub.append((next_line_addr >> 8) & 0xFF)
        stub.append(0x0A)
        stub.append(0x00)
        stub.append(0x9E)
        stub.extend(sys_target_str)
        stub.append(0x00)
        stub.extend([0x00, 0x00])

        return load_address + bytes(stub)



class Simple6502Assembler:
    OPCODE_MAP: Dict[Tuple[str, AddressingMode], int] = {
        # ADC
        ("ADC", AddressingMode.IMMEDIATE): 0x69,
        ("ADC", AddressingMode.ZERO_PAGE): 0x65,
        ("ADC", AddressingMode.ZERO_PAGE_X): 0x75,
        ("ADC", AddressingMode.ABSOLUTE): 0x6D,
        ("ADC", AddressingMode.ABSOLUTE_X): 0x7D,
        ("ADC", AddressingMode.ABSOLUTE_Y): 0x79,
        ("ADC", AddressingMode.INDIRECT_X): 0x61,
        ("ADC", AddressingMode.INDIRECT_Y): 0x71,
        # AND
        ("AND", AddressingMode.IMMEDIATE): 0x29,
        ("AND", AddressingMode.ZERO_PAGE): 0x25,
        ("AND", AddressingMode.ZERO_PAGE_X): 0x35,
        ("AND", AddressingMode.ABSOLUTE): 0x2D,
        ("AND", AddressingMode.ABSOLUTE_X): 0x3D,
        ("AND", AddressingMode.ABSOLUTE_Y): 0x39,
        ("AND", AddressingMode.INDIRECT_X): 0x21,
        ("AND", AddressingMode.INDIRECT_Y): 0x31,
        # ASL
        ("ASL", AddressingMode.ACCUMULATOR): 0x0A,
        ("ASL", AddressingMode.ZERO_PAGE): 0x06,
        ("ASL", AddressingMode.ZERO_PAGE_X): 0x16,
        ("ASL", AddressingMode.ABSOLUTE): 0x0E,
        ("ASL", AddressingMode.ABSOLUTE_X): 0x1E,
        # Branches
        ("BCC", AddressingMode.ABSOLUTE): 0x90,
        ("BCS", AddressingMode.ABSOLUTE): 0xB0,
        ("BEQ", AddressingMode.ABSOLUTE): 0xF0,
        ("BIT", AddressingMode.ZERO_PAGE): 0x24,
        ("BIT", AddressingMode.ABSOLUTE): 0x2C,
        ("BMI", AddressingMode.ABSOLUTE): 0x30,
        ("BNE", AddressingMode.ABSOLUTE): 0xD0,
        ("BPL", AddressingMode.ABSOLUTE): 0x10,
        ("BRK", AddressingMode.IMPLIED): 0x00,
        ("BVC", AddressingMode.ABSOLUTE): 0x50,
        ("BVS", AddressingMode.ABSOLUTE): 0x70,
        # Flags
        ("CLC", AddressingMode.IMPLIED): 0x18,
        ("CLD", AddressingMode.IMPLIED): 0xD8,
        ("CLI", AddressingMode.IMPLIED): 0x58,
        ("CLV", AddressingMode.IMPLIED): 0xB8,
        ("SEC", AddressingMode.IMPLIED): 0x38,
        ("SED", AddressingMode.IMPLIED): 0xF8,
        ("SEI", AddressingMode.IMPLIED): 0x78,
        # CMP, CPX, CPY
        ("CMP", AddressingMode.IMMEDIATE): 0xC9,
        ("CMP", AddressingMode.ZERO_PAGE): 0xC5,
        ("CMP", AddressingMode.ZERO_PAGE_X): 0xD5,
        ("CMP", AddressingMode.ABSOLUTE): 0xCD,
        ("CMP", AddressingMode.ABSOLUTE_X): 0xDD,
        ("CMP", AddressingMode.ABSOLUTE_Y): 0xD9,
        ("CMP", AddressingMode.INDIRECT_X): 0xC1,
        ("CMP", AddressingMode.INDIRECT_Y): 0xD1,
        ("CPX", AddressingMode.IMMEDIATE): 0xE0,
        ("CPX", AddressingMode.ZERO_PAGE): 0xE4,
        ("CPX", AddressingMode.ABSOLUTE): 0xEC,
        ("CPY", AddressingMode.IMMEDIATE): 0xC0,
        ("CPY", AddressingMode.ZERO_PAGE): 0xC4,
        ("CPY", AddressingMode.ABSOLUTE): 0xCC,
        # DEC, DEX, DEY
        ("DEC", AddressingMode.ZERO_PAGE): 0xC6,
        ("DEC", AddressingMode.ZERO_PAGE_X): 0xD6,
        ("DEC", AddressingMode.ABSOLUTE): 0xCE,
        ("DEC", AddressingMode.ABSOLUTE_X): 0xDE,
        ("DEX", AddressingMode.IMPLIED): 0xCA,
        ("DEY", AddressingMode.IMPLIED): 0x88,
        # EOR
        ("EOR", AddressingMode.IMMEDIATE): 0x49,
        ("EOR", AddressingMode.ZERO_PAGE): 0x45,
        ("EOR", AddressingMode.ZERO_PAGE_X): 0x55,
        ("EOR", AddressingMode.ABSOLUTE): 0x4D,
        ("EOR", AddressingMode.ABSOLUTE_X): 0x5D,
        ("EOR", AddressingMode.ABSOLUTE_Y): 0x59,
        ("EOR", AddressingMode.INDIRECT_X): 0x41,
        ("EOR", AddressingMode.INDIRECT_Y): 0x51,
        # INC, INX, INY
        ("INC", AddressingMode.ZERO_PAGE): 0xE6,
        ("INC", AddressingMode.ZERO_PAGE_X): 0xF6,
        ("INC", AddressingMode.ABSOLUTE): 0xEE,
        ("INC", AddressingMode.ABSOLUTE_X): 0xFE,
        ("INX", AddressingMode.IMPLIED): 0xE8,
        ("INY", AddressingMode.IMPLIED): 0xC8,
        # JMP, JSR
        ("JMP", AddressingMode.ABSOLUTE): 0x4C,
        ("JMP", AddressingMode.INDIRECT): 0x6C,
        ("JSR", AddressingMode.ABSOLUTE): 0x20,
        # LDA
        ("LDA", AddressingMode.IMMEDIATE): 0xA9,
        ("LDA", AddressingMode.ZERO_PAGE): 0xA5,
        ("LDA", AddressingMode.ZERO_PAGE_X): 0xB5,
        ("LDA", AddressingMode.ABSOLUTE): 0xAD,
        ("LDA", AddressingMode.ABSOLUTE_X): 0xBD,
        ("LDA", AddressingMode.ABSOLUTE_Y): 0xB9,
        ("LDA", AddressingMode.INDIRECT_X): 0xA1,
        ("LDA", AddressingMode.INDIRECT_Y): 0xB1,
        # LDX
        ("LDX", AddressingMode.IMMEDIATE): 0xA2,
        ("LDX", AddressingMode.ZERO_PAGE): 0xA6,
        ("LDX", AddressingMode.ZERO_PAGE_Y): 0xB6,
        ("LDX", AddressingMode.ABSOLUTE): 0xAE,
        ("LDX", AddressingMode.ABSOLUTE_Y): 0xBE,
        # LDY
        ("LDY", AddressingMode.IMMEDIATE): 0xA0,
        ("LDY", AddressingMode.ZERO_PAGE): 0xA4,
        ("LDY", AddressingMode.ZERO_PAGE_X): 0xB4,
        ("LDY", AddressingMode.ABSOLUTE): 0xAC,
        ("LDY", AddressingMode.ABSOLUTE_X): 0xBC,
        # LSR
        ("LSR", AddressingMode.ACCUMULATOR): 0x4A,
        ("LSR", AddressingMode.ZERO_PAGE): 0x46,
        ("LSR", AddressingMode.ZERO_PAGE_X): 0x56,
        ("LSR", AddressingMode.ABSOLUTE): 0x4E,
        ("LSR", AddressingMode.ABSOLUTE_X): 0x5E,
        # NOP
        ("NOP", AddressingMode.IMPLIED): 0xEA,
        # ORA
        ("ORA", AddressingMode.IMMEDIATE): 0x09,
        ("ORA", AddressingMode.ZERO_PAGE): 0x05,
        ("ORA", AddressingMode.ZERO_PAGE_X): 0x15,
        ("ORA", AddressingMode.ABSOLUTE): 0x0D,
        ("ORA", AddressingMode.ABSOLUTE_X): 0x1D,
        ("ORA", AddressingMode.ABSOLUTE_Y): 0x19,
        ("ORA", AddressingMode.INDIRECT_X): 0x01,
        ("ORA", AddressingMode.INDIRECT_Y): 0x11,
        # Stack & Transfers
        ("PHA", AddressingMode.IMPLIED): 0x48,
        ("PHP", AddressingMode.IMPLIED): 0x08,
        ("PLA", AddressingMode.IMPLIED): 0x68,
        ("PLP", AddressingMode.IMPLIED): 0x28,
        ("TAX", AddressingMode.IMPLIED): 0xAA,
        ("TAY", AddressingMode.IMPLIED): 0xA8,
        ("TSX", AddressingMode.IMPLIED): 0xBA,
        ("TXA", AddressingMode.IMPLIED): 0x8A,
        ("TXS", AddressingMode.IMPLIED): 0x9A,
        ("TYA", AddressingMode.IMPLIED): 0x98,
        # ROL, ROR
        ("ROL", AddressingMode.ACCUMULATOR): 0x2A,
        ("ROL", AddressingMode.ZERO_PAGE): 0x26,
        ("ROL", AddressingMode.ZERO_PAGE_X): 0x36,
        ("ROL", AddressingMode.ABSOLUTE): 0x2E,
        ("ROL", AddressingMode.ABSOLUTE_X): 0x3E,
        ("ROR", AddressingMode.ACCUMULATOR): 0x6A,
        ("ROR", AddressingMode.ZERO_PAGE): 0x66,
        ("ROR", AddressingMode.ZERO_PAGE_X): 0x76,
        ("ROR", AddressingMode.ABSOLUTE): 0x6E,
        ("ROR", AddressingMode.ABSOLUTE_X): 0x7E,
        # Return
        ("RTI", AddressingMode.IMPLIED): 0x40,
        ("RTS", AddressingMode.IMPLIED): 0x60,
        # SBC
        ("SBC", AddressingMode.IMMEDIATE): 0xE9,
        ("SBC", AddressingMode.ZERO_PAGE): 0xE5,
        ("SBC", AddressingMode.ZERO_PAGE_X): 0xF5,
        ("SBC", AddressingMode.ABSOLUTE): 0xED,
        ("SBC", AddressingMode.ABSOLUTE_X): 0xFD,
        ("SBC", AddressingMode.ABSOLUTE_Y): 0xF9,
        ("SBC", AddressingMode.INDIRECT_X): 0xE1,
        ("SBC", AddressingMode.INDIRECT_Y): 0xF1,
        # STA
        ("STA", AddressingMode.ZERO_PAGE): 0x85,
        ("STA", AddressingMode.ZERO_PAGE_X): 0x95,
        ("STA", AddressingMode.ABSOLUTE): 0x8D,
        ("STA", AddressingMode.ABSOLUTE_X): 0x9D,
        ("STA", AddressingMode.ABSOLUTE_Y): 0x99,
        ("STA", AddressingMode.INDIRECT_X): 0x81,
        ("STA", AddressingMode.INDIRECT_Y): 0x91,
        # STX, STY
        ("STX", AddressingMode.ZERO_PAGE): 0x86,
        ("STX", AddressingMode.ZERO_PAGE_Y): 0x96,
        ("STX", AddressingMode.ABSOLUTE): 0x8E,
        ("STY", AddressingMode.ZERO_PAGE): 0x84,
        ("STY", AddressingMode.ZERO_PAGE_X): 0x94,
        ("STY", AddressingMode.ABSOLUTE): 0x8C,
    }

    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def _get_instruction_size(self, inst: Instruction) -> int:
        if inst.mode in (AddressingMode.IMPLIED, AddressingMode.ACCUMULATOR): return 1
        elif inst.mode in (AddressingMode.IMMEDIATE, AddressingMode.ZERO_PAGE): return 2
        elif inst.mode in (AddressingMode.ABSOLUTE, AddressingMode.ABSOLUTE_X, AddressingMode.ABSOLUTE_Y, AddressingMode.INDIRECT): return 3
        return 1

    def compile_to_prg(self, output_filename: str = "game-v10.prg") -> Tuple[str, str]:
        asm_code = self.builder.to_asm()
        asm_filename = output_filename.replace(".prg", ".asm")
        with open(asm_filename, "w") as f:
            f.write(asm_code)

        stub_bytes = BasicStub.generate_header(entry_point=2061)
        binary_data = bytearray(stub_bytes)
        current_address = 2061
        label_addresses: Dict[str, int] = {}

        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                label_addresses[elem.name] = current_address
            elif isinstance(elem, Instruction):
                current_address += self._get_instruction_size(elem)

        inst_address = 2061
        for elem in self.builder.main_block.elements:
            if isinstance(elem, Instruction):
                op_key = (elem.mnemonic, elem.mode)
                if op_key not in self.OPCODE_MAP:
                    raise ValueError(f"Opcode non supportato nell'assemblatore: {op_key}")

                opcode_byte = self.OPCODE_MAP[op_key]
                binary_data.append(opcode_byte)
                inst_size = self._get_instruction_size(elem)
                next_inst_addr = inst_address + inst_size

                if elem.operand is not None:
                    if isinstance(elem.operand, str) and elem.operand in label_addresses:
                        target_addr = label_addresses[elem.operand]
                        if elem.mnemonic in ("BNE", "BEQ"):
                            offset = (target_addr - next_inst_addr) & 0xFF
                            binary_data.append(offset)
                        else:
                            binary_data.append(target_addr & 0xFF)
                            binary_data.append((target_addr >> 8) & 0xFF)
                    elif isinstance(elem.operand, Word):
                        binary_data.append(elem.operand.value & 0xFF)
                        binary_data.append((elem.operand.value >> 8) & 0xFF)
                    elif isinstance(elem.operand, Byte):
                        binary_data.append(elem.operand.value)
                    elif isinstance(elem.operand, int):
                        if elem.mode in (AddressingMode.IMMEDIATE, AddressingMode.ZERO_PAGE):
                            binary_data.append(elem.operand & 0xFF)
                        elif elem.mode in (AddressingMode.ABSOLUTE, AddressingMode.ABSOLUTE_X, AddressingMode.ABSOLUTE_Y):
                            binary_data.append(elem.operand & 0xFF)
                            binary_data.append((elem.operand >> 8) & 0xFF)

                inst_address = next_inst_addr

        with open(output_filename, "wb") as f:
            f.write(binary_data)

        return asm_filename, output_filename


# ==============================================================================
# MAIN PROGRAM (GIOCO COMPLETO CON PARSER MIDI & SFX PROGRAMMABILI)
# ==============================================================================




class ACMEExporter:
    """
    Esporta il sorgente Assembly generato dall'IR nel formato dell'assemblatore ACME.
    Sintassi ACME: !to "filename.prg", cbm | * = $0801 | !byte, !word
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def export_asm(self, output_filename: str = "game-acme.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ACME Cross-Assembler Source Code ---",
            f'!to "{prg_filename}", cbm',
            f"* = ${self.builder.start_address:04X}\n",
            "; Stub BASIC '10 SYS 2061' per ACME",
            "!byte $0b, $08, $0a, $00, $9e, $20, $32, $30, $36, $31, $00, $00, $00\n",
            "; --- Codice Principale 6502 ---"
        ]
        
        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)
                
        if self.builder.subroutines:
            lines.append("\n; --- Subroutines ---")
            for sub in self.builder.subroutines:
                lines.append(sub.to_asm())
                lines.append("    rts\n")

        content = "\n".join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename



class KickAssemblerExporter:
    """
    Esporta il sorgente Assembly generato nel formato dell'assemblatore Kick Assembler.
    Sintassi Kick Assembler: :BasicUpstart(main_start) | * = $080d | .byte, .word
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def export_asm(self, output_filename: str = "game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "// --- Kick Assembler Source Code ---",
            f'.file [name="{prg_filename}", type="prg", segments="Basic"]',
            ":BasicUpstart(main_start)\n",
            "* = $080D \"Main Program\"",
            "main_start:"
        ]
        
        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem.replace(";", "//"))
                
        if self.builder.subroutines:
            lines.append("\n// --- Subroutines ---")
            for sub in self.builder.subroutines:
                lines.append(sub.to_asm())
                lines.append("    rts\n")

        content = "\n".join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename




# ==============================================================================
# LAYER 5: MODULAR ASSEMBLER ENGINE & ADAPTERS (Internal, ACME, Kick, TMP)
# ==============================================================================


class AssemblyAutoFormatter:
    @classmethod
    def format_line(cls, line: str) -> str:
        sline = line.strip()
        if not sline or sline.startswith(";"):
            return line
        if ":" in sline and not sline.startswith("!") and not sline.startswith("."):
            parts = sline.split(":", 1)
            lbl = parts[0].strip() + ":"
            rest = parts[1].strip()
            if not rest:
                return f"{lbl:<12}"
            return f"{lbl:<12} {rest}"
        return f"            {sline}"

    @classmethod
    def format_source(cls, asm_text: str) -> str:
        lines = asm_text.splitlines()
        formatted = [cls.format_line(l) for l in lines]
        sep = chr(10)
        return sep.join(formatted)


class AssemblyLinterOptimizer:
    @classmethod
    def analyze_and_optimize(cls, asm_lines: List[str], optimize: bool = True) -> Tuple[List[str], Dict[str, Any]]:
        warnings = []
        stats = {"redundant_loads": 0, "store_to_load": 0, "redundant_flags": 0, "noop_math": 0, "unreachable_code": 0, "total_eliminated": 0}
        out_lines = []
        i = 0
        n = len(asm_lines)
        while i < n:
            line = asm_lines[i]
            sline = line.strip()
            if optimize and sline.startswith("LDA ") and i + 1 < n and asm_lines[i+1].strip().startswith("LDA "):
                stats["redundant_loads"] += 1
                stats["total_eliminated"] += 1
                warnings.append(f"Redundant load LDA at line {i+1}")
                i += 1
                continue
            out_lines.append(line)
            i += 1
        stats["warnings"] = warnings
        return out_lines, stats

    @classmethod
    def format_lint_report(cls, stats: Dict[str, Any]) -> str:
        return "--- Report Linter ---"




class CPU6502CycleProfiler:
    CYCLES_MAP = {
        "LDA": 2, "STA": 4, "LDX": 2, "STX": 4, "LDY": 2, "STY": 4,
        "INC": 5, "DEC": 5, "ADC": 2, "SBC": 2, "CLC": 2, "SEC": 2,
        "SEI": 2, "CLI": 2, "JSR": 6, "RTS": 6, "JMP": 3, "BEQ": 3,
        "BNE": 3, "BCC": 3, "BCS": 3, "CMP": 2, "AND": 2, "ORA": 2
    }

    @classmethod
    def profile_block(cls, block: CodeBlock) -> Dict[str, Any]:
        cycles = 0
        count = 0
        for elem in block.elements:
            if isinstance(elem, Instruction):
                count += 1
                cycles += cls.CYCLES_MAP.get(elem.mnemonic, 2)
        us = cycles / 0.985248
        lines = cycles / 63.0
        pct = (cycles / 19656.0) * 100.0
        return {
            "block_name": block.name,
            "instruction_count": count,
            "total_cycles": cycles,
            "execution_time_us": round(us, 2),
            "raster_lines": round(lines, 2),
            "frame_percent": round(pct, 2)
        }

    @classmethod
    def profile_program(cls, builder: ProgramBuilder) -> Dict[str, Any]:
        main_p = cls.profile_block(builder.main_block)
        sub_ps = [cls.profile_block(sb) for sb in builder.subroutines]
        tot_cycles = main_p["total_cycles"] + sum(sp["total_cycles"] for sp in sub_ps)
        tot_inst = main_p["instruction_count"] + sum(sp["instruction_count"] for sp in sub_ps)
        tot_us = tot_cycles / 0.985248
        tot_lines = tot_cycles / 63.0
        tot_pct = (tot_cycles / 19656.0) * 100.0
        return {
            "total_instructions": tot_inst,
            "total_cycles": tot_cycles,
            "total_time_us": round(tot_us, 2),
            "total_time_ms": round(tot_us / 1000.0, 4),
            "total_raster_lines": round(tot_lines, 2),
            "total_frame_percent": round(tot_pct, 2),
            "main_profile": main_p,
            "subroutine_profiles": sub_ps
        }

    @classmethod
    def format_profile_report(cls, program_profile: Dict[str, Any]) -> str:
        lines = [
            "=== ⏱️ COMMODORE 64 6502 CPU CYCLE PROFILER REPORT ===",
            f"  - Total Program Instructions: {program_profile['total_instructions']}",
            f"  - Total Execution Cycles:     {program_profile['total_cycles']} cycles",
            f"  - Total Time (PAL 0.985 MHz): {program_profile['total_time_us']} µs ({program_profile['total_time_ms']} ms)",
            f"  - PAL Raster Lines Consumed:  {program_profile['total_raster_lines']} / 312 lines",
            f"  - 50Hz Frame Budget Usage:   {program_profile['total_frame_percent']}% of 19,656 cycles",
            "-------------------------------------------------------",
            "Breakdown per Block:",
            f"  [Main Loop]: {program_profile['main_profile']['total_cycles']} cycles | {program_profile['main_profile']['raster_lines']} lines | {program_profile['main_profile']['frame_percent']}% frame"
        ]
        for sub in program_profile["subroutine_profiles"]:
            lines.append(f"  [Subroutine {sub['block_name']}]: {sub['total_cycles']} cycles | {sub['raster_lines']} lines | {sub['frame_percent']}% frame")
        lines.append("=======================================================")
        return chr(10).join(lines)
