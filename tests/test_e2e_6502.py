from c64lib.core import AddressingMode, CPU6502, Condition, IfBlock, Mini6502Emulator, ProgramBuilder, Simple6502Assembler
from c64lib.engine import BoundedScoreManager, C64Game, GameStateManager, Sprite
from c64lib.hardware import VIC2


def test_e2e_hello_border_and_background_prg():
    game = C64Game("E2EHello")
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 6
    with game.main_loop():
        pass

    prg = Simple6502Assembler(game.builder).assemble_bytes()
    emu = Mini6502Emulator()
    entry_pc = emu.load_prg(prg)
    assert entry_pc == 2061

    emu.run(max_instructions=200)
    assert emu.halted and emu.halt_reason == "SELF_LOOP"
    vic = emu.get_vic_state()
    assert vic["border"] == 0
    assert vic["background"] == 6


def test_e2e_screen_text_score_bcd_and_sprite_msb():
    game = C64Game("E2EGameplay")
    state = GameStateManager(game.builder)
    state.set_state(GameStateManager.STATE_PLAYING)
    state.draw_text("HELLO C64", screen_offset=0, color=1)

    score = BoundedScoreManager(game.builder)
    score.init_score()
    score.add_score_bcd(0x25)
    score.add_score_bcd(0x18)  # BCD: 25 + 18 = 43 (0x43)

    sp = Sprite(game.builder, 0)
    sp.enable()
    sp.set_position(300, 120)  # X > 255 -> X=44, MSB bit0=1
    sp.set_color(7)
    game.builder.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(game.builder).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=500)

    assert emu.halt_reason == "BRK"
    assert emu.read_screen_text(row=0, cols=9) == "HELLO C64"
    assert emu.ram[0x00FE] == GameStateManager.STATE_PLAYING
    assert emu.ram[0x00FB] == 0x43
    assert emu.ram[VIC2.SP0X.value] == 300 & 0xFF
    assert emu.ram[VIC2.SP0Y.value] == 120
    assert emu.ram[VIC2.MSB_X.value] & 0x01 == 1
    assert emu.ram[VIC2.SPENA.value] & 0x01 == 1


def test_e2e_if_block_and_subroutine_jsr_rts():
    b = ProgramBuilder()
    sub = b.create_subroutine("add_ten")
    sub.add(CPU6502.CLC())
    sub.add(CPU6502.ADC(10, AddressingMode.IMMEDIATE))

    b.emit(CPU6502.LDA(5))
    b.emit(CPU6502.JSR(sub.elements[0].name))
    b.emit(CPU6502.emit("CMP", 15, AddressingMode.IMMEDIATE))
    with IfBlock(b, Condition.EQUAL) as br:
        b.emit(CPU6502.LDA(0xAA))
        br.Else()
        b.emit(CPU6502.LDA(0x55))
    b.emit(CPU6502.STA(0x00C0, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(b).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=200)
    assert emu.ram[0x00C0] == 0xAA
    assert emu.instructions_executed > 5


def test_e2e_emulator_alu_shifts_and_stack():
    b = ProgramBuilder()
    b.emit(CPU6502.LDA(0x12))
    b.emit(CPU6502.emit("PHA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.LDX(0x03))
    b.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("TXA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ROL", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ROR", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ORA", 0x08, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("EOR", 0x04, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.STA(0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("INC", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("DEC", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("BIT", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("PLA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.SEC())
    b.emit(CPU6502.SBC(0x02, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.STA(0x00C2, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.LDY(0x05))
    b.emit(CPU6502.emit("DEY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("DEX", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CPX", 0x03, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("CPY", 0x05, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("STY", 0x00C3, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("STX", 0x00C4, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("TAY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("TYA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("PHP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("PLP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("NOP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CLD", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CLI", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(b).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=200)
    assert emu.ram[0x00C1] == 0x08  # ((4 << 1) >> 1 = 4) | 8 = 12 & 15 = 12 ^ 4 = 8
    assert emu.ram[0x00C2] == 0x10
    assert emu.ram[0x00C3] == 0x05
    assert emu.ram[0x00C4] == 0x03
    emu.reset()
    assert emu.instructions_executed == 0
