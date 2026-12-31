# Lezione 5 — Costruire il gioco completo: Star Runner 64 (Layer 4)

**Obiettivo:** unire **tutto** ciò che hai imparato nelle Lezioni 0–4 per creare un piccolo gioco arcade completo chiamato **Star Runner 64**, con schermata titolo, musica SID, giocatore, 24 nemici via Sprite Multiplexer, proiettili, collisioni 2D, oggetti cura, punteggio BCD, schermata Game Over e inserimento del nome in classifica con il joystick!

## 1. La ricetta di un gioco arcade con `C64Game`

Ogni gioco basato su `c64lib.engine` segue sempre lo stesso schema pulito:

1. **Setup hardware**: colori, audio SID, fastloader, musica nel Raster IRQ.
2. **Inizializzazione oggetti**: stati di gioco, vite, punteggio, sprite giocatore, multiplexer nemici, pool proiettili e pickup.
3. **Loop principale (`with game.main_loop():`)**: gestito come una macchina a stati:
   - `STATE_TITLE (0)`: mostra il titolo e aspetta **Fire**.
   - `STATE_PLAYING (1)`: aggiorna IA nemici, proiettili, collisioni proiettile-nemico, collisioni tile 2D e pickup.
   - `STATE_GAMEOVER (2)`: mostra la classifica e aspetta **Fire** per passare al Name Entry.
   - `STATE_NAME_ENTRY (3)`: il giocatore sceglie 3 lettere (`A–Z`) con **Su/Giù/Sinistra/Destra** e conferma con **Fire**.
4. **Esportazione multi-target**: genera `.prg`, `.crt`, `.d64` e sorgenti assembly.

## 2. Come funzionano i blocchi principali di `c64lib.engine`

- **`SpriteMultiplexerManager(builder, max_sprites=24)`**: il VIC-II può mostrare solo 8 sprite alla volta sulla stessa riga. Il multiplexer ordina **5 tabelle sincronizzate** (Y, X, MSB X in `$C1A0`, pointer, colore) e ri-assegna i registri hardware (compreso `$D010` per X > 255) durante lo split Raster IRQ!
- **`EnemyAIManager`**: calcola la distanza Manhattan 2D (`|dx| + |dy|`) tra ogni nemico e il giocatore per passare da `PATROL` a `CHASE`.
- **`BulletPoolManager`**: gestisce 16 proiettili in `$C200–$C23F`. `check_bullet_enemy_collisions()` controlla ogni proiettile contro i nemici: quando colpisce, disattiva entrambi, somma **+0x25** al punteggio BCD e attiva l'esplosione SID.
- **`TileCollisionDetector` e `SpriteToTileCollisionMatrix`**: calcolano l'indirizzo esatto `screen_base + row * 40 + col` in 16 bit su `$A1/$A2` e leggono la vera cella 2D con `LDA ($A1),Y`.
- **`ItemPickupEngine`**: controlla i collezionabili in `$C300–$C33F`; i pickup `ItemType.HEALTH` ripristinano una vita (fino a un massimo di 4) e ridisegnano il cuore sullo schermo, gli altri assegnano punti bonus BCD.
- **`HighScoreTable` e `HighScoreNameEntryScreen`**: mostrano i 5 record su 5 righe separate convertendo lettere in ScreenCode e cifre BCD in testo leggibile (`ORA #$30`).

## 3. Codice completo di Star Runner 64

Salva questo script come `star_runner.py` ed eseguilo con `python star_runner.py`: genera subito **`dist/star_runner.prg`**, **`dist/star_runner.crt`** e **`dist/star_runner.d64`**!

```python
from c64lib import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    CPU6502CycleProfiler,
    ColorRAMAnimationManager,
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
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SmoothFineScrollingManager,
    Sprite,
    SpriteDataImporter,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TileCollisionDetector,
    TilemapLevelImporter,
    VIC2,
)

# 1. Crea il gioco e imposta i colori iniziali
game = C64Game("StarRunner64")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

# 2. Configura video, audio, IRQ musicale e fastloader
db = DoubleBufferManager(game.builder)
db.init_double_buffer()
scroll = SmoothFineScrollingManager(game.builder)
scroll.init_scrolling()
biomes = ColorRAMAnimationManager(game.builder)
biomes.init_color_anim()

sid = SIDMaster(game.builder)
sid.set_volume(15)
sfx = SFXEnvelopeEngine(game.builder)

irq_mgr = RasterInterruptManager(game.builder)
tracker = SIDChiptuneTracker(game.builder, irq_mgr)
tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")
tracker.load_track(3, "C-2:8 G-2:8")
tracker.init_chiptune()
tracker.create_frame_irq_player(line=242)

fastloader = FastloaderManager(game.builder)
fastloader.install_fastloader()
level_imp = TilemapLevelImporter(game.builder, fastloader)
level_imp.emit_level_load_routine("LEVEL1.RLE")

# 3. Stati di gioco, HUD, High Score, sprite giocatore e nemici
state = GameStateManager(game.builder)
state.set_state(GameStateManager.STATE_TITLE)
state.draw_text("STAR RUNNER 64", screen_offset=40 * 8 + 13, color=1)
state.draw_text("PRESS FIRE", screen_offset=40 * 12 + 15, color=7)

score_mgr = BoundedScoreManager(game.builder)
score_mgr.init_score()
lives_mgr = LivesManager(game.builder)
lives_mgr.init_lives(3)

joy2 = JoystickPort2(game.builder)
hs_save = HighScoreSaveManager(game.builder, fastloader)
hs_save.load_high_scores("HIGHSCORE.DAT")
hs_table = HighScoreTable(game.builder)
name_entry = HighScoreNameEntryScreen(game.builder, joy2)

player = Sprite(game.builder, 0)
player.enable()
player.set_position(160, 180)
player.set_color(1)
SpriteDataImporter.set_sprite_pointer(game.builder, 0, 13)

mplex = SpriteMultiplexerManager(game.builder, max_sprites=24)
mplex.init_multiplexer()
ai = EnemyAIManager(game.builder, mplex)
bullets = BulletPoolManager(game.builder)
bullets.init_bullet_pool()
items = ItemPickupEngine(game.builder)
tile_det = TileCollisionDetector(game.builder)
matrix = SpriteToTileCollisionMatrix(game.builder, mplex)

# 4. Loop principale a stati
with game.main_loop():
    RasterCycleProfiler.emit_profile_start(game.builder, color_code=2)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_TITLE)):
        with IfBlock(game.builder, joy2.is_fire_pressed()):
            sfx.trigger_laser_sfx()
            state.set_state(GameStateManager.STATE_PLAYING)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_PLAYING)):
        scroll.scroll_left()
        scroll.update_vic_registers()
        mplex.emit_sort_routine()
        ai.emit_ai_update_routine(VIC2.SP0X, VIC2.SP0Y)
        bullets.update_bullets()
        bullets.check_bullet_enemy_collisions(mplex, score_mgr, sfx)
        items.check_player_item_pickups(VIC2.SP0X, VIC2.SP0Y, score_mgr, lives_mgr)
        for lbl in tile_det.check_player_tile_collision(VIC2.SP0X, VIC2.SP0Y):
            game.builder.add_label(lbl)
        matrix.emit_matrix_collision_check()

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_GAMEOVER)):
        hs_table.render_table()
        with IfBlock(game.builder, joy2.is_fire_pressed()):
            name_entry.init_entry_screen()
            state.set_state(GameStateManager.STATE_NAME_ENTRY)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_NAME_ENTRY)):
        name_entry.update_entry_controls(state)

    RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

# 5. Stima budget CPU PAL ed esportazione multi-target
profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

assembler = ModularAssemblerEngine(game.builder)
assembler.export_all(
    base_name="star_runner",
    prg_filename="star_runner.prg",
    output_dir="dist",
)
print("Gioco esportato in dist/star_runner.{prg,crt,d64}")
```

## 4. Idee per personalizzare subito il tuo gioco

Una volta avviato su VICE (`x64sc -autostart dist/star_runner.prg`), prova queste modifiche incrementali:
- Cambia la melodia del tracker usando altre note (`A-4:4`, `F-4:4`, `REST:4`).
- Importa la tua navicella disegnata in JSON o PNG con `SpriteAssetImporter` e sostituisci lo sprite pointer 13.
- Riduci `max_sprites` da 24 a 12 per osservare come scende il numero di cicli nel report PAL.
- Usa `ZeroPageAllocator` per aggiungere un contatore personalizzato di bonus o livello.

## Complimenti!

Hai completato l'intero percorso da zero fino a un vero eseguibile Commodore 64 multipiattaforma. Puoi testare subito `star_runner.py` nell'**IDE Python → Esegui nel Monitor 6502**, ispezionarlo da Python con `GameAPI` (`tests/test_game_api_and_engine.py`) o esplorare gli **8 giochi ACME** già inclusi in `games/`. Per continuare consulta:
- [Appendice A — Riferimento rapido API](06-api-reference.md)
- [Appendice B — Test, emulatore e coverage](07-build-ci-e-coverage.md)
- [Appendice C — Workflow con Docker](08-docker-workflow.md)
- [Appendice D — Studio IDE, PNG & Gestione GitHub](09-studio-ide-e-github.md)
