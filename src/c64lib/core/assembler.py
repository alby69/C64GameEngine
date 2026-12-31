"""Stub BASIC di avvio e assemblatore 2-pass MOS 6502 (151 opcode ufficiali)."""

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
