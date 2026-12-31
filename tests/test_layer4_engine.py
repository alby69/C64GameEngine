from c64lib.core import Simple6502Assembler
from c64lib.engine import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    EnemyAIManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreTable,
    ItemPickupEngine,
    LivesManager,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TileCollisionDetector,
)
from c64lib.hardware import JoystickPort2, VIC2
from c64lib.subsystems import SFXEnvelopeEngine


def test_name_entry_initialization_and_controls():
    game = C64Game("TestNameEntry")
    joy2 = JoystickPort2(game.builder)
    state_mgr = GameStateManager(game.builder)
    entry = HighScoreNameEntryScreen(game.builder, joy2)
    entry.init_entry_screen()
    entry.update_entry_controls(state_mgr)
    asm = game.builder.to_asm()
    assert "STA $C440" in asm
    assert "CMP #$1B" in asm
    assert "DEC $F3" in asm
    assert "INC $F3" in asm


def test_multiplexer_ai_bullet_collision_and_pickups():
    game = C64Game("TestEngine")
    score_mgr = BoundedScoreManager(game.builder)
    lives_mgr = LivesManager(game.builder)
    sfx = SFXEnvelopeEngine(game.builder)
    mplex = SpriteMultiplexerManager(game.builder, max_sprites=24)
    mplex.init_multiplexer()
    mplex.emit_sort_routine()
    mplex.emit_raster_split_irq()
    ai = EnemyAIManager(game.builder, mplex)
    ai.emit_ai_update_routine(VIC2.SP0X, VIC2.SP0Y)
    pool = BulletPoolManager(game.builder)
    pool.init_bullet_pool()
    pool.update_bullets()
    pool.check_bullet_enemy_collisions(mplex, score_mgr, sfx)
    tile_det = TileCollisionDetector(game.builder)
    for lbl in tile_det.check_player_tile_collision(VIC2.SP0X, VIC2.SP0Y):
        game.builder.add_label(lbl)
    matrix = SpriteToTileCollisionMatrix(game.builder, mplex)
    matrix.emit_matrix_collision_check()
    items = ItemPickupEngine(game.builder)
    items.check_player_item_pickups(VIC2.SP0X, VIC2.SP0Y, score_mgr, lives_mgr)
    hs = HighScoreTable(game.builder)
    hs.render_table()

    asm = game.builder.to_asm()
    assert "lbl_mplex_sort_loop" in asm
    assert "$C1A0" in asm
    assert "$D010" in asm
    assert "lbl_ai_loop" in asm
    assert "lbl_neg_y" in asm
    assert "lbl_bcol_hit" in asm
    assert "LDA ($A1),Y" in asm
    assert "lbl_item_health" in asm
    assert "INC $FC" in asm
    assert "ORA #$30" in asm
    # Verifica compilabilità 6502 completa (nessun branch fuori portata)
    assert len(Simple6502Assembler(game.builder).assemble_bytes()) > 100


def test_state_score_lives_and_hardware_sprite():
    from c64lib.engine import Sprite, SpriteDataImporter

    game = C64Game("TestState")
    game.disable_interrupts()
    state = GameStateManager(game.builder)
    state.set_state(GameStateManager.STATE_TITLE)
    state.draw_text("READY", screen_offset=0, color=1)
    score = BoundedScoreManager(game.builder)
    score.init_score()
    score.add_score_bcd(0x10)
    lives = LivesManager(game.builder)
    lives.init_lives(3)
    lives.decrement_lives()
    sp = Sprite(game.builder, 0)
    sp.enable()
    sp.set_position(300, 120)
    sp.set_color(3)
    SpriteDataImporter.set_sprite_pointer(game.builder, 0, 13)
    asm = game.builder.to_asm()
    assert "$D015" in asm
    assert "$D010" in asm
    assert "$07F8" in asm
