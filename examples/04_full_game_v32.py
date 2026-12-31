"""Demo completa c64lib v32 su tutti i 5 layer architetturali."""

from pathlib import Path

from c64lib import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    CPU6502,
    CPU6502CycleProfiler,
    CRTCartridgeExporter,
    D64DiskImageExporter,
    DoubleBufferManager,
    EnemyAIManager,
    FastloaderManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreSaveManager,
    HighScoreTable,
    IfBlock,
    ItemPickupEngine,
    JoystickPort2,
    LivesManager,
    ModularAssemblerEngine,
    RLERunLengthEncoder,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    Simple6502Assembler,
    SmoothFineScrollingManager,
    Sprite,
    SpriteDataImporter,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TiledLargeMapChunker,
    ColorRAMAnimationManager,
    VIC2,
)
from c64lib.core.types import AddressingMode
from c64lib.core.ir import Condition


def build_v32_modular_demo(output_dir: str = "dist") -> None:
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    game = C64Game("HighScoreNameEntryDemo")
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 0

    state_mgr = GameStateManager(game.builder, state_zp_addr=0xFE)
    state_mgr.set_state(GameStateManager.STATE_TITLE)
    state_mgr.draw_text("PRESS FIRE TO START", screen_offset=40 * 10 + 10, color=7)
    state_mgr.draw_text("TOP 5 HIGH SCORES", screen_offset=40 * 14 + 11, color=3)

    score_mgr = BoundedScoreManager(game.builder, score_zp_addr=0xFB)
    lives_mgr = LivesManager(game.builder, lives_zp_addr=0xFC)

    fastloader = FastloaderManager(game.builder)
    save_mgr = HighScoreSaveManager(game.builder, fastloader)
    save_mgr.load_high_scores("HIGHSCORE.DAT")

    highscore_table = HighScoreTable(game.builder)
    highscore_table.render_table(screen_offset=40 * 16 + 8, color=3)

    joy2 = JoystickPort2(game.builder)
    name_entry = HighScoreNameEntryScreen(game.builder, joy2, active_slot_zp=0xF3)
    name_entry.init_entry_screen(screen_ram=0x0400)

    sid = SIDMaster(game.builder)
    sid.set_volume(15)
    sfx_engine = SFXEnvelopeEngine(game.builder)

    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8 B-4:4 G-4:4 E-4:8")
    tracker.load_track(3, "C-2:8 G-2:8 C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    double_buffer = DoubleBufferManager(game.builder, active_buffer_zp=0xF7)
    double_buffer.init_double_buffer(default_charset_nibble=0x04)
    scroller = SmoothFineScrollingManager(game.builder, y_zp_addr=0xF8, x_zp_addr=0xF9)
    color_anim = ColorRAMAnimationManager(game.builder, color_cycle_zp_addr=0xF6)
    color_anim.init_color_anim()

    multiplexer = SpriteMultiplexerManager(game.builder, max_sprites=24)
    multiplexer.emit_sort_routine()
    enemy_ai = EnemyAIManager(game.builder, multiplexer, chase_threshold=40)
    bullet_pool = BulletPoolManager(game.builder, max_bullets=16)
    bullet_pool.init_bullet_pool()
    matrix_col = SpriteToTileCollisionMatrix(game.builder, multiplexer)
    item_engine = ItemPickupEngine(game.builder, max_items=16)
    item_engine.init_item_pool()

    SpriteDataImporter.set_sprite_pointer(game.builder, sprite_index=0, block_index=13)
    player = Sprite(game.builder, index=0)
    player.enable()
    player.set_color(1)
    player.set_position(x=160, y=100)

    with game.main_loop():
        RasterCycleProfiler.emit_profile_start(game.builder, color_code=5)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_TITLE)):
            with IfBlock(game.builder, joy2.is_fire_pressed()):
                state_mgr.draw_text("                   ", screen_offset=40 * 10 + 10, color=0)
                score_mgr.init_score(screen_offset=34, color=1)
                lives_mgr.init_lives(initial_lives=3, screen_offset=0, color=7)
                player.set_position(x=160, y=100)
                state_mgr.set_state(GameStateManager.STATE_PLAYING)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_PLAYING)):
            color_anim.update_palette_cycle()
            bullet_pool.update_bullets()
            bullet_pool.check_bullet_enemy_collisions(multiplexer, score_mgr, sfx_engine)
            enemy_ai.emit_ai_update_routine(player.x_reg, player.y_reg)
            matrix_col.emit_matrix_collision_check()
            item_engine.check_player_item_pickups(player.x_reg, player.y_reg, score_mgr, lives_mgr)

            with IfBlock(game.builder, joy2.is_pressed_up()):
                scroller.scroll_up()
            with IfBlock(game.builder, joy2.is_pressed_down()):
                scroller.scroll_down()
            with IfBlock(game.builder, joy2.is_pressed_left()):
                game.builder.emit(CPU6502.emit("DEC", player.x_reg, AddressingMode.ABSOLUTE))
                scroller.scroll_left()
            with IfBlock(game.builder, joy2.is_pressed_right()):
                game.builder.emit(CPU6502.emit("INC", player.x_reg, AddressingMode.ABSOLUTE))
                scroller.scroll_right()
            scroller.update_vic_registers()

            with IfBlock(game.builder, joy2.is_fire_pressed()):
                sfx_engine.trigger_laser_sfx()
                score_mgr.add_score_bcd(bcd_value=0x10, screen_offset=34)
                bullet_pool.spawn_bullet(player.x_reg, player.y_reg, is_enemy=False)

            game.builder.emit(CPU6502.LDA(VIC2.SPSPLCL, AddressingMode.ABSOLUTE))
            game.builder.emit(CPU6502.emit("AND", 0x01, AddressingMode.IMMEDIATE))
            with IfBlock(game.builder, Condition.NOT_EQUAL):
                game.border_color = 2
                sfx_engine.trigger_explosion_sfx()
                player.set_position(x=100, y=100)
                with IfBlock(game.builder, lives_mgr.decrement_lives(screen_offset=0)):
                    state_mgr.draw_text("NEW HIGH SCORE! ENTER NAME", screen_offset=40 * 12 + 6, color=7)
                    state_mgr.set_state(GameStateManager.STATE_NAME_ENTRY)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_NAME_ENTRY)):
            name_entry.update_entry_controls(state_mgr, save_mgr)

        RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

    profile = CPU6502CycleProfiler.profile_program(game.builder)
    print(CPU6502CycleProfiler.format_profile_report(program_profile=profile))

    _, prg_file = Simple6502Assembler(game.builder).compile_to_prg(out / "game-v32.prg")
    ModularAssemblerEngine(game.builder).export_all(base_name="game-v32", prg_filename="game-v32.prg", output_dir=str(out))
    crt_file = CRTCartridgeExporter(game.builder).export_crt_binary(str(out / "game-v32.crt"))

    chunker = TiledLargeMapChunker(32, 32)
    chunks, index_bytes = chunker.chunk_large_tiled_json(chunker.generate_sample_128x128_json())
    d64_files = {
        "README.SEQ": b"HIGH SCORE NAME ENTRY DEMO V32",
        "HIGHSCORE.DAT": HighScoreSaveManager.generate_default_highscore_file(),
        "INDEX.DAT": index_bytes,
    }
    for fname, raw in chunks.items():
        d64_files[fname.replace(".BIN", ".RLE")] = RLERunLengthEncoder.compress(raw)

    d64_file = D64DiskImageExporter(game.builder).export_d64_image(
        str(out / "game-v32.d64"),
        disk_name="NAME ENTRY D64",
        disk_id="32",
        config_files=d64_files,
    )
    print(f"Build completata: {prg_file}, {crt_file}, {d64_file}")


if __name__ == "__main__":
    build_v32_modular_demo()
