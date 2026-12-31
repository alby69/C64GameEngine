import pytest

from c64lib.core import (
    AddressingMode,
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    BasicStub,
    Byte,
    CPU6502,
    CPU6502CycleProfiler,
    ProgramBuilder,
    Simple6502Assembler,
    Word,
)


def test_byte_operations_and_bounds():
    b = Byte(0x00).bit_set(0).bit_set(3)
    assert b.value == 0x09
    assert b.bit_clear(0).value == 0x08
    assert b.bit_toggle(3).value == 0x01
    assert b.bit_clear(0).bit_toggle(3).value == 0x00
    assert b.to_hex() == "$09"
    with pytest.raises(ValueError):
        Byte(256)


def test_word_little_endian():
    w = Word(0xD020)
    assert w.lsb.value == 0x20
    assert w.msb.value == 0xD0
    assert w.to_bytes_le() == b"\x20\xd0"


def test_opcode_table_has_151_legal_opcodes():
    assert len(Simple6502Assembler.OPCODE_MAP) == 151


def test_basic_stub_header():
    stub = BasicStub.generate_header(2061)
    assert stub[:2] == b"\x01\x08"
    assert len(stub) == 14
    assert 0x0801 + (len(stub) - 2) == 2061
    assert 0x9E in stub
    assert b"2061" in stub
    assert bytes([0x9E, 0x20]) not in stub
    with pytest.raises(ValueError):
        BasicStub.generate_header(2062)


def test_branch_and_indirect_y_encoding():
    builder = ProgramBuilder()
    lbl = builder.generate_label("loop")
    builder.add_label(lbl)
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.INDIRECT_Y))
    builder.emit(CPU6502.emit("BPL", lbl.name, AddressingMode.ABSOLUTE))
    raw = Simple6502Assembler(builder).assemble_bytes(include_stub=False)
    assert raw == bytes([0xB1, 0xFB, 0x10, 0xFC])


def test_linter_and_formatter_and_profiler():
    lines = [
        "    LDA #$01",
        "    LDA #$02",
        "    STA $D020",
        "    LDA $D020",
        "    CLC",
        "    CLC",
        "    ADC #$00",
        "    AND #$FF",
        "    RTS",
        "    LDA #$09",
        "next_lbl:",
        "    LDA #$05",
    ]
    opt, stats = AssemblyLinterOptimizer.analyze_and_optimize(lines)
    assert stats["redundant_loads"] == 1
    assert stats["store_to_load"] == 1
    assert stats["redundant_flags"] == 1
    assert stats["noop_math"] == 2
    assert stats["unreachable_code"] == 1
    assert stats["total_eliminated"] == 6
    assert any("next_lbl:" in ln for ln in opt)

    formatted = AssemblyAutoFormatter.format_source("main:\n    LDA #$00")
    assert formatted.startswith("main:")

    builder = ProgramBuilder()
    builder.emit(CPU6502.LDA(0x00))                                   # imm = 2
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.ZERO_PAGE))   # zp = 3
    builder.emit(CPU6502.LDA(Word(0xD020), AddressingMode.ABSOLUTE))  # abs = 4
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.INDIRECT_Y))  # ind,Y = 5
    builder.emit(CPU6502.STA(Word(0xD020), AddressingMode.ABSOLUTE))  # abs = 4
    builder.emit(CPU6502.emit("INC", Word(0xF8), AddressingMode.ZERO_PAGE))   # zp = 5
    builder.emit(CPU6502.emit("INC", Word(0xD000), AddressingMode.ABSOLUTE))  # abs = 6
    profile = CPU6502CycleProfiler.profile_program(builder)
    assert profile["total_cycles"] == 2 + 3 + 4 + 5 + 4 + 5 + 6


def test_data_bytes_assembly_and_labels():
    builder = ProgramBuilder()
    builder.create_data_block("notes", [0x10, 0x20, 0x30])
    builder.emit(CPU6502.LDX(0x00))
    builder.emit(CPU6502.LDA("notes", AddressingMode.ABSOLUTE_X))
    raw = Simple6502Assembler(builder).assemble_bytes(include_stub=False)
    assert raw.endswith(bytes([0x10, 0x20, 0x30]))
    assert ".byte $10, $20, $30" in builder.to_asm()
