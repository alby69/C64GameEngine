# Appendice A — Riferimento rapido API (`C64GameEngine` / `c64lib`)

Tieni questa scheda aperta mentre programmi per ritrovare subito i nomi delle classi Python, dei moduli Assembly ACME e dei moduli di Studio.

## Layer 0 — `c64lib.core`

| Classe / Enum | Ruolo |
| :--- | :--- |
| `Byte(value)` | Intero 8-bit immutabile (`0–255`) con `bit_set`, `bit_clear`, `bit_toggle`, `to_hex` |
| `Word(value)` | Intero 16-bit Little-Endian (`0–65535`) con `lsb`, `msb`, `to_bytes_le` |
| `AddressingMode` | Enum delle 12 modalità di indirizzamento MOS 6502 |
| `Instruction` | Singola istruzione assembly formattabile con `to_asm()` |
| `CPU6502` | Factory statica per le istruzioni (`LDA`, `STA`, `JSR`, `RTS`, `emit(...)`, ecc.) |
| `Label`, `DataBytes`, `CodeBlock`, `ProgramBuilder` | Costruzione AST, tabelle dati byte e subroutine |
| `Condition`, `BranchHelper`, `IfBlock` | Controllo di flusso strutturato con `with` e trampoline `JMP` automatici |
| `BasicStub` | Genera load address `$0801` + stub di avvio `10 SYS 2061` (12 byte esatti) |
| `parse_basic_sys_entry(prg)` | Rileva dinamicamente l'entry point da qualsiasi PRG (`SYS 2061` → `$080D`, `SYS 2064` → `$0810`, raw) |
| `Simple6502Assembler` | Assemblatore 2-pass con **151 opcode legali** e supporto `DataBytes` |
| `AssemblyAutoFormatter` | Formattazione colonne del sorgente assembly |
| `AssemblyLinterOptimizer` | Linter peephole a 5 regole (`redundant_loads`, `store_to_load`, `redundant_flags`, `noop_math`, `unreachable_code`) |
| `CPU6502CycleProfiler` | Stima cicli per modalità di indirizzamento (`MODE_CYCLES_MAP`) e % budget PAL 50Hz |
| `Mini6502Emulator` | Emulatore MOS 6502 in Python puro per smoke/E2E test reali sui file `.prg` |

## Layer 1 — `c64lib.hardware`

- `MemoryMap`: costanti Zero Page (`$009B–$00A4`, `$00F3–$00FE`), Screen RAM (`$0400`/`$2000`), Color RAM e `FREE_RAM_START ($C000)`.
- `ZeroPageAllocator`: allocatore statico Zero Page (`$00A5–$00F2`) con deduplicazione per nome.
- `SystemVectors`, `Kernal`: vettori IRQ `$0314/$0315`, `$EA31`, `CHROUT`, `GETIN`.
- `VIC2`, `SID`, `CIA1`, `CIA2`: mappatura tipizzata dei registri I/O.
- `JoystickPort2`: lettura attiva bassa su `$DC00` integrabile con `IfBlock`.

## Layer 2 — `c64lib.subsystems`

- `DoubleBufferManager`, `SmoothFineScrollingManager`, `ColorRAMAnimationManager`
- `Waveform`, `SIDMaster`, `SIDVoice`, `SFXEnvelopeEngine`, `MIDINoteTable`, `MIDIFileConverter`, `SIDChiptuneTracker`
- `RasterInterruptManager`, `RasterCycleProfiler` (`emit_profile_start`, `emit_profile_end`)

## Layer 3 — `c64lib.storage`

- `RLERunLengthEncoder`, `RLEDecompressor6502`
- `TileType`, `TiledMapConverter`, `TiledLargeMapChunker`, `MultiLevelMapStreamer`
- `FastloaderManager`, `D64DiskImageExporter` (directory concatenata + `read_directory()`), `HighScoreSaveManager`
- `C64_PALETTE`, `rgb_to_c64_color`, `SpriteAssetImporter`, `CharsetAssetImporter`, `TilemapLevelImporter`
- `ModularAssemblerEngine` + 7 adapter: `InternalAssemblerAdapter`, `ACMEAssemblerAdapter`, `KickAssemblerAdapter`, `TMPAssemblerAdapter`, `CA65AssemblerAdapter`, `CRTCartridgeExporter`, `D64AssemblerAdapter`

## Layer 4 — `c64lib.engine`

- `GameStateManager`, `BoundedScoreManager`, `LivesManager`
- `Sprite`, `SpriteDataImporter`, `VirtualSprite`, `SpriteMultiplexerManager` (sort 5 tabelle + MSB `$D010`)
- `TileCollisionDetector`, `SpriteToTileCollisionMatrix` (collisione 2D `row * 40 + col` via `LDA ($A1),Y`)
- `AIState`, `EnemyAIManager` (distanza Manhattan 2D), `BulletPoolManager` (`check_bullet_enemy_collisions`), `ItemType`, `ItemPickupEngine` (`HEALTH` + vite)
- `HighScoreTable` (render ScreenCode/BCD su 5 righe), `HighScoreNameEntryScreen` (`UP/DOWN/LEFT/RIGHT/FIRE`), `C64Game`
- `GameAPI`: API unificata Python sopra `Mini6502Emulator` (`from_bytes`, `run`, `peek`, `poke`, `sprite_pos`, `screen_char`) allineata all'emulatore TypeScript di Studio.

## Engine Assembly ACME (`engine/`) & Giochi (`games/`)

- **21 moduli ACME definiti in `engine/modules.tsv`** (25 file totali in `engine/` inclusi `engine.asm`, `engine_deps.inc`, `c64hw.inc`, `modules.tsv`):
  - **CORE sempre inclusi**: `boot.asm` (`engine_start`), `vic_driver.asm` (`vic_init`, `vic_set_colors`), `sid_driver.asm` (`sid_init`, `sid_play_sfx`), `sprite_mgr.asm` (`sprite_move`, `sprite_set_frame`, `sprite_set_color`, `sprite_enable` e alias `spr_*`), `input.asm` (`input_poll`, `input_read_joy`, `INPUT_JOY`), `text.asm` (`text_print`, `text_print_bcd`), `math.asm` (`math_mul8`, `math_rand`), `macros.inc` (`+set_ptr`, `+frame_loop`, `+set_raster_hook`).
  - **Moduli opt-in (`ENGINE_USE_*`)**: `irq.asm` (`irq_init`, `irq_register`, `irq_handler` su `$036E–$0371`), `sprite_mux.asm`, `tilemap.asm`, `collision.asm`, `music_player.asm` (`mus_init`, `mus_start`, `mus_tick`), `raster_lanes.asm`, `tile_collision_ext.asm`, `object_pool.asm`, `platformer_physics.asm`, `platformer_player.asm`, `engine_api.inc`, `c64assert.inc`, `grid_utils.asm`.
- **8 giochi completi (`games/`)**: `asteroids`, `caverne`, `donkey-kong`, `f1`, `frog`, `hello`, `pipe-mania`, `space-invaders`.

## Moduli Web Studio (`src/lib/`, `src/data/`)

- `toolRegistry.ts`: registro estendibile dei **13 strumenti** della UI Studio (`registerStudioTool()`).
- `hybridPythonRunner.ts` + `c64libPyBundle.ts` + `public/pyodide-worker.mjs`: orchestrazione Python `auto` / `server` / `pyodide` (29 file `src/c64lib/**/*.py`).
- `acmeAssembler.ts` + `acmeErrorTranslator.ts` + `c64Emulator.ts`: assemblaggio ACME ed emulazione CPU 6502 + VIC-II in browser (`parseBasicSysEntry`).
- `sidAudio.ts` + `blocklyCatalog.ts`: sintetizzatore WebAudio SID a 3 voci / 8 preset SFX e catalogo Visual Blocks (export Python + ACME).
- `pngToC64.ts` (`rgbaToSpriteAsset`, `rgbaToCharGlyphs`) & `projectArchive.ts` (`.c64studio.json`).
