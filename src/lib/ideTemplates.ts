export interface IdeTemplate {
  id: string;
  label: string;
  filename: string;
  description: string;
  code: string;
}

export const IDE_TEMPLATES: IdeTemplate[] = [
  {
    id: 'hello-border',
    label: 'Hello Border (Layer 0–1)',
    filename: 'hello_border.py',
    description: 'Programma minimo con colori bordo/sfondo e output ASM + PRG.',
    code: `"""Hello Border — primo programma c64lib (Layer 0–1)."""

from c64lib import CPU6502, CPU6502CycleProfiler, ProgramBuilder, Simple6502Assembler, VIC2
from c64lib.core.types import AddressingMode

builder = ProgramBuilder(start_address=0x0801)
builder.emit(CPU6502.SEI())
builder.emit(CPU6502.LDA(0x00))
builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
builder.emit(CPU6502.LDA(0x06))
builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))

loop = builder.generate_label("main_loop")
builder.add_label(loop)
builder.emit(CPU6502.JMP(loop.name))

profile = CPU6502CycleProfiler.profile_program(builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

asm_path, prg_path = Simple6502Assembler(builder).compile_to_prg("dist/hello_border.prg")
print(f"Compilato: {asm_path} -> {prg_path}")
`,
  },
  {
    id: 'sprite-joy',
    label: 'Sprite + Joystick (Layer 1–4)',
    filename: 'sprite_joystick.py',
    description: 'Muove lo sprite 0 con il joystick porta 2 e controlla il pulsante Fire.',
    code: `"""Sprite + Joystick Porta 2 con c64lib."""

from c64lib import (
    C64Game,
    CPU6502,
    CPU6502CycleProfiler,
    IfBlock,
    JoystickPort2,
    SFXEnvelopeEngine,
    Simple6502Assembler,
    Sprite,
    SpriteDataImporter,
)
from c64lib.core.types import AddressingMode

game = C64Game("SpriteJoystickDemo")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

joy = JoystickPort2(game.builder)
sfx = SFXEnvelopeEngine(game.builder)

SpriteDataImporter.set_sprite_pointer(game.builder, sprite_index=0, block_index=13)
player = Sprite(game.builder, index=0)
player.enable()
player.set_color(7)  # Giallo
player.set_position(x=160, y=120)

with game.main_loop():
    with IfBlock(game.builder, joy.is_pressed_left()):
        game.builder.emit(CPU6502.emit("DEC", player.x_reg, AddressingMode.ABSOLUTE))
    with IfBlock(game.builder, joy.is_pressed_right()):
        game.builder.emit(CPU6502.emit("INC", player.x_reg, AddressingMode.ABSOLUTE))
    with IfBlock(game.builder, joy.is_pressed_up()):
        game.builder.emit(CPU6502.emit("DEC", player.y_reg, AddressingMode.ABSOLUTE))
    with IfBlock(game.builder, joy.is_pressed_down()):
        game.builder.emit(CPU6502.emit("INC", player.y_reg, AddressingMode.ABSOLUTE))
    with IfBlock(game.builder, joy.is_fire_pressed()):
        sfx.trigger_laser_sfx()
        game.border_color = 2

profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

Simple6502Assembler(game.builder).compile_to_prg("dist/sprite_joystick.prg")
print("PRG pronto: dist/sprite_joystick.prg")
`,
  },
  {
    id: 'sid-raster',
    label: 'SID Chiptune + Raster IRQ',
    filename: 'raster_sid.py',
    description: 'Avvia un tracker musicale a 2 tracce sotto interrupt raster PAL.',
    code: `"""SID Chiptune + Raster IRQ (Layer 2)."""

from c64lib import (
    C64Game,
    CPU6502CycleProfiler,
    ModularAssemblerEngine,
    RasterCycleProfiler,
    RasterInterruptManager,
    SIDChiptuneTracker,
    SIDMaster,
    Simple6502Assembler,
)

game = C64Game("RasterSIDDemo")
game.disable_interrupts()
game.border_color = 0
game.background_color = 0

sid = SIDMaster(game.builder)
sid.set_volume(15)

irq_mgr = RasterInterruptManager(game.builder)
tracker = SIDChiptuneTracker(game.builder, irq_mgr)
tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")
tracker.load_track(3, "C-2:8 G-2:8")
tracker.init_chiptune()
tracker.create_frame_irq_player(line=242)

with game.main_loop():
    RasterCycleProfiler.emit_profile_start(game.builder, color_code=3)
    RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

Simple6502Assembler(game.builder).compile_to_prg("dist/raster_sid.prg")
ModularAssemblerEngine(game.builder).export_all(
    base_name="raster_sid",
    prg_filename="raster_sid.prg",
    output_dir="dist",
)
print("Esportati PRG e sorgenti ASM multi-target in dist/")
`,
  },
  {
    id: 'multi-export',
    label: 'Build Multi-Target (PRG/CRT/D64)',
    filename: 'multi_export.py',
    description: 'Genera PRG, cartuccia CRT, disco D64 e sorgenti ACME/Kick/ca65.',
    code: `"""Pipeline multi-target: PRG, CRT, D64 e cross-assembler."""

from c64lib import (
    C64Game,
    CRTCartridgeExporter,
    D64DiskImageExporter,
    GameStateManager,
    ModularAssemblerEngine,
    Simple6502Assembler,
)

game = C64Game("MultiTargetDemo")
game.disable_interrupts()
game.border_color = 14
game.background_color = 6

state = GameStateManager(game.builder, state_zp_addr=0xFE)
state.set_state(GameStateManager.STATE_TITLE)
state.draw_text("C64LIB STUDIO IDE", screen_offset=40 * 11 + 11, color=1)
state.draw_text("PRG + CRT + D64 READY", screen_offset=40 * 13 + 9, color=7)

with game.main_loop():
    pass

Simple6502Assembler(game.builder).compile_to_prg("dist/multi_demo.prg")
ModularAssemblerEngine(game.builder).export_all(
    base_name="multi_demo",
    prg_filename="multi_demo.prg",
    output_dir="dist",
)
CRTCartridgeExporter(game.builder).export_crt_binary("dist/multi_demo.crt")
D64DiskImageExporter(game.builder).export_d64_image(
    "dist/multi_demo.d64",
    disk_name="C64LIB IDE DEMO",
    disk_id="64",
    config_files={"INFO.SEQ": b"GENERATO DA C64LIB STUDIO IDE"},
)
print("Build completa: PRG, CRT, D64 e sorgenti ACME/Kick/TMP/ca65.")
`,
  },
];
