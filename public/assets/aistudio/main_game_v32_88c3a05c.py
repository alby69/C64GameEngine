import os
import sys

from c64_layer0_core import (
    Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock, ProgramBuilder, Condition, IfBlock, Simple6502Assembler, BasicStub, AssemblyAutoFormatter, AssemblyLinterOptimizer, CPU6502CycleProfiler
)
from c64_layer1_hardware import (
    MemoryMap, SystemVectors, VIC2, SID, CIA1, CIA2, Kernal, JoystickPort2
)
from c64_layer2_subsystems import (
    DoubleBufferManager, SmoothFineScrollingManager, ColorRAMAnimationManager, SIDMaster, SFXEnvelopeEngine, RasterInterruptManager, MIDINoteTable, MIDIFileConverter, SIDChiptuneTracker, RasterCycleProfiler
)
from c64_layer3_storage import (
    FastloaderManager, D64DiskImageExporter, RLERunLengthEncoder, RLEDecompressor6502, TiledMapConverter, TiledLargeMapChunker, MultiLevelMapStreamer, ModularAssemblerEngine, CRTCartridgeExporter, TileType, HighScoreSaveManager
)
from c64_layer4_engine import (
    GameStateManager, BoundedScoreManager, LivesManager, Sprite, SpriteDataImporter, TileCollisionDetector, VirtualSprite, SpriteMultiplexerManager, AIState, EnemyAIManager, BulletPoolManager, SpriteToTileCollisionMatrix, ItemType, ItemPickupEngine, HighScoreTable, HighScoreNameEntryScreen, C64Game
)

def build_v32_modular_demo():
    print("🚀 Inizializzazione Build Modulare c64lib v32 (High-Score Name Entry Screen & Floppy Save)...")
    game = C64Game("HighScoreNameEntryDemo")
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 0

    # 1. State Manager & Interface
    state_mgr = GameStateManager(game.builder, state_zp_addr=0xFE)
    state_mgr.set_state(GameStateManager.STATE_TITLE)
    state_mgr.draw_text("PRESS FIRE TO START", screen_offset=40 * 10 + 10, color=7)
    state_mgr.draw_text("TOP 5 HIGH SCORES", screen_offset=40 * 14 + 11, color=3)

    # 2. Score, Lives & High Score Engine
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

    # 3. Audio & SFX Macro Engine
    sid = SIDMaster(game.builder)
    sid.set_volume(15)
    sfx_engine = SFXEnvelopeEngine(game.builder)

    # 4. Raster IRQ & Polifonia MIDI
    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)

    track2_score = "C-4:4 E-4:4 G-4:4 C-5:8 B-4:4 G-4:4 E-4:8 C-4:4 D-4:4 F-4:4 A-4:8"
    track3_score = "C-2:8 G-2:8 C-2:8 G-2:8 D-2:8 A-2:8 D-2:8 A-2:8"
    tracker.load_track(voice_num=2, track_str=track2_score, default_duration=4)
    tracker.load_track(voice_num=3, track_str=track3_score, default_duration=8)

    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    # 5. Tilemap & Subsystems
    tilemap_loader = TilemapLevelImporter(game.builder, fastloader) if 'TilemapLevelImporter' in globals() else None
    if tilemap_loader:
        tilemap_loader.load_tilemap_level("LEVEL1.MAP", screen_ram=0x0400)

    double_buffer = DoubleBufferManager(game.builder, active_buffer_zp=0xF7)
    double_buffer.init_double_buffer(default_charset_nibble=0x04)

    scroller = SmoothFineScrollingManager(game.builder, y_zp_addr=0xF8, x_zp_addr=0xF9)
    color_anim = ColorRAMAnimationManager(game.builder, color_cycle_zp_addr=0xF6)
    color_anim.init_color_anim()

    # 6. Sprite Multiplexer & Enemy AI
    multiplexer = SpriteMultiplexerManager(game.builder, max_sprites=24)
    multiplexer.emit_sort_routine()

    enemy_ai = EnemyAIManager(game.builder, multiplexer, chase_threshold=40)
    bullet_pool = BulletPoolManager(game.builder, max_bullets=16)
    bullet_pool.init_bullet_pool()

    matrix_col = SpriteToTileCollisionMatrix(game.builder, multiplexer)
    item_engine = ItemPickupEngine(game.builder, max_items=16)
    item_engine.init_item_pool()

    # 7. Setup Sprite Giocatore
    SpriteDataImporter.set_sprite_pointer(game.builder, sprite_index=0, block_index=13)
    player = Sprite(game.builder, index=0)
    player.enable()
    player.set_color(1)
    player.set_position(x=160, y=100)

    # 8. Main Game Loop
    STATE_NAME_ENTRY = 3

    with game.main_loop():
        # Profilatore Visivo Raster (Verde = Frame Start)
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

            # Collisione Sprite -> Transizione a NAME ENTRY
            game.builder.emit(CPU6502.LDA(VIC2.SPSPLCL, AddressingMode.ABSOLUTE))
            game.builder.emit(CPU6502.emit("AND", 0x01, AddressingMode.IMMEDIATE))
            with IfBlock(game.builder, Condition.NOT_EQUAL):
                game.border_color = 2
                sfx_engine.trigger_explosion_sfx()
                player.set_position(x=100, y=100)

                with IfBlock(game.builder, lives_mgr.decrement_lives(screen_offset=0)):
                    state_mgr.draw_text("NEW HIGH SCORE! ENTER NAME", screen_offset=40 * 12 + 6, color=7)
                    state_mgr.set_state(STATE_NAME_ENTRY)

        with IfBlock(game.builder, state_mgr.check_state(STATE_NAME_ENTRY)):
            name_entry.update_entry_controls(state_mgr, save_mgr)

        # Ripristino Profilatore Visivo Raster (Nero = Frame End)
        RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

    # --- PROFILAZIONE STATICA CICLI 6502 CPU ---
    program_profile = CPU6502CycleProfiler.profile_program(game.builder)
    print(CPU6502CycleProfiler.format_profile_report(program_profile))

    # --- COMPILAZIONE & ESPORTAZIONE MODULARE v32 ---
    assembler = Simple6502Assembler(game.builder)
    asm_file, prg_file = assembler.compile_to_prg("/workspace/scratch/game-v32.prg")

    modular_engine = ModularAssemblerEngine(game.builder)
    exported_files = modular_engine.export_all(base_name="game-v32", prg_filename="game-v32.prg")

    crt_exporter = CRTCartridgeExporter(game.builder)
    crt_bin = crt_exporter.export_crt_binary("/workspace/scratch/game-v32.crt")

    chunker = TiledLargeMapChunker(chunk_width=32, chunk_height=32)
    sample_json = chunker.generate_sample_128x128_json()
    chunk_files, index_bytes = chunker.chunk_large_tiled_json(sample_json)

    rle_chunk_files = {}
    total_raw, total_rle = 0, 0
    for fname, raw_data in chunk_files.items():
        compressed = RLERunLengthEncoder.compress(raw_data)
        rle_chunk_files[fname.replace(".BIN", ".RLE")] = compressed
        total_raw += len(raw_data)
        total_rle += len(compressed)

    highscore_bin = HighScoreSaveManager.generate_default_highscore_file()

    d64_files = {
        "README.SEQ": b"HIGH SCORE NAME ENTRY DEMO v32",
        "HIGHSCORE.DAT": highscore_bin,
        "INDEX.DAT": index_bytes
    }
    d64_files.update(rle_chunk_files)

    d64_exporter = D64DiskImageExporter(game.builder)
    d64_file = d64_exporter.export_d64_image(
        "/workspace/scratch/game-v32.d64",
        disk_name="NAME ENTRY D64",
        disk_id="32",
        prg_entry_name="GAME",
        config_files=d64_files
    )

    print(f"✨ Compilazione & Esportazione Modulare v32 completata con successo:")
    print(f"   - Internal Assembler (PRG): {prg_file}")
    print(f"   - Cartuccia CRT Binaria: {crt_bin}")
    print(f"   - Immagine Disco D64 Floppy: {d64_file}")
    print(f"   - Name Entry Screen Status: Active (Interactive Joystick A-Z Entry)")
    print(f"   - Floppy Save Status: Active (HIGHSCORE.DAT saved to .d64)")

if __name__ == "__main__":
    build_v32_modular_demo()
