# Roadmap C64GameEngine (`c64lib` + Studio IDE)

Piano incrementale di sviluppo del monorepo **C64GameEngine**: dalla libreria modulare Python a 5 layer (**c64lib**, pubblicabile su PyPI) fino all'unificazione completa con l'engine ACME 6502 (`engine/`), gli 8 giochi giocabili (`games/`) e **C64GameEngine Studio**.

## v0.2.0 — Riorganizzazione modulare (Completato)

- [x] Suddivisione dei 5 file monolitici in package dedicati: `core/`, `hardware/`, `subsystems/`, `storage/`, `engine/`.
- [x] Re-export unificato in `src/c64lib/__init__.py` per mantenere import ergonomici.
- [x] Rimozione dei percorsi hardcoded `/workspace/scratch/` a favore di `output_dir="dist"` configurabile.
- [x] Eliminazione della duplicazione di `TileType` (ora unica fonte di verità in `c64lib.storage.maps`).
- [x] Registrazione completa di tutti i **7 adapter** in `ModularAssemblerEngine` (aggiunto `d64` mancante).
- [x] Correzione in `Simple6502Assembler`: calcolo esatto della dimensione istruzione per `ZERO_PAGE_X`, `ZERO_PAGE_Y`, `INDIRECT_X`, `INDIRECT_Y` e codifica relativa per **tutti gli 8 branch** (`BCC`, `BCS`, `BEQ`, `BMI`, `BNE`, `BPL`, `BVC`, `BVS`).
- [x] Risoluzione dell'import `VIC2`/`CIA2` mancante nei moduli interni e rimozione del riferimento inattivo `TilemapLevelImporter` in `04_full_game_v32.py`.
- [x] Aggiornamento di `scripts/build.py` verso `examples/04_full_game_v32.py`.
- [x] Struttura completa di documentazione in `docs/` (corso passo-passo, API reference, ADR e guide operative) e suite `tests/` suddivisa per layer.

## v0.2.1 — Hardware Correctness & VICE Boot (Completato)

- [x] **Fix `BasicStub` (12 byte esatti)**: rimosso lo spazio superfluo prima di `2061` così `$0801 + 12 = $080D (2061)` e aggiunta verifica di coerenza in `BasicStub.generate_header()`. Stub derivato dinamicamente anche in `ACMEExporter`, `TMPAssemblerAdapter` e `CA65AssemblerAdapter`.
- [x] **Zero Page senza collisioni + `ZeroPageAllocator`**: introdotti indirizzi scratch dedicati (`$009B–$009F`, `$00A3–$00A4`) per `SpriteMultiplexerManager`, `EnemyAIManager`, `TileCollisionDetector`, `SpriteToTileCollisionMatrix`, `RLEDecompressor6502`, `FastloaderManager` e `HighScoreSaveManager`, eliminando ogni sovrapposizione con `USER_ZP_F8..FD`. Aggiunto `ZeroPageAllocator` per allocazioni statiche sicure.
- [x] **Rilocazione `DoubleBufferManager.SCREEN_B`**: spostato da `$0800` (in conflitto col programma `$0801`) a `$2000` con nibble `$D018` aggiornato a `$80`.
- [x] **Rilocazione `CRTCartridgeExporter`**: compilazione binaria ora eseguita con `entry_point=0x8009, include_stub=False` affinché `JMP`/`JSR` e puntatori IRQ puntino realmente alla ROM cartuccia `$8009–$9FFF`.
- [x] **Directory `.d64` multi-settore concatenata**: rimosso il troncamento `dir_entries[:8]`, aggiunta allocazione di settori concatenati su traccia 18 (fino a 144 file) con aggiornamento BAM coerente, avanzamento cross-traccia dei settori dati e helper `read_directory()`.
- [x] **Test di integrità binaria**: aggiunte verifiche su lunghezza stub `SYS 2061`, univocità degli indirizzi `USER_ZP_*`, `ZeroPageAllocator`, `$D018 = $84`, rilocazione `JMP` nel `.crt` e lettura di **20 file** dalla directory `.d64`.

## v0.2.2 — Containerizzazione Docker & Toolchain Riproducibile (Completato)

- [x] **`Dockerfile` multi-stage sicuro (non-root)**: stage `python-base`, `dev` (`python:3.12-slim` + `pytest`, `pytest-cov`, `ruff`), `toolchain` (con cross-assembler `acme` e `cc65`) e `web` (`node:22-alpine` → `nginxinc/nginx-unprivileged:1.27-alpine` su porta `8080`).
- [x] **`docker-compose.yml` completo**: servizi dedicati per `build`, `test`, `lint`, `shell` (profilo `tools`) e `web` (profilo `web`) con bind mount su `./src`, `./tests`, `./examples`, `./scripts` e output binari persistenti in `./dist`.
- [x] **`.dockerignore` e `Makefile`**: esclusione sicura di segreti `.env*`, cache e artefatti locali; scorciatoie `make build`, `make test`, `make lint`, `make shell`, `make web` e `make clean`.
- [x] **CI GitHub Actions con validazione Docker**: aggiunto job `docker` che verifica `docker compose config` e la build del target `dev`.
- [x] **Documentazione operativa**: nuova guida [docs/08-docker-workflow.md](docs/08-docker-workflow.md) e aggiornamento di `README.md`, `docs/index.md` e `docs/07-build-ci-e-coverage.md`.

## v0.3.0 — Qualità del compilatore, Gameplay e Tracker reale (Completato)

- [x] **Tabella sequenze SID in RAM**: aggiornato `SIDChiptuneTracker.create_frame_irq_player` affinché scorra effettivamente tutte le note di `track2_freqs`/`track3_freqs` tramite blocchi `DataBytes` indicizzati da `USER_ZP_FA` (lunghezza `min(lcm(len(t2), len(t3)), 64)`).
- [x] **Sprite Multiplexer completo**: ordinamento sincronizzato su tutte e 5 le tabelle (Y, X, MSB, pointer, colore) e gestione del bit MSB `$D010` (`VIRTUAL_SPRITE_TABLE_MSB = $C1A0`) per coordinate X > 255.
- [x] **Collisione tile 2D completa**: calcolo esatto 16-bit `screen_base + row * 40 + col` via `USER_ZP_TMP_COL_LO/HI` (`$A1/$A2`) e lettura indiretta `LDA ($A1),Y` in `TileCollisionDetector` e `SpriteToTileCollisionMatrix`.
- [x] **IA nemici e pickup completi**: distanza Manhattan 2D su X e Y in `EnemyAIManager`, ripristino vite (max 4) per `ItemType.HEALTH` in `ItemPickupEngine` e formattazione ScreenCode/BCD su 5 righe separate in `HighScoreTable.render_table()`.
- [x] **Linter peephole completo**: implementate tutte e 5 le regole in `AssemblyLinterOptimizer` (`redundant_loads`, `store_to_load`, `redundant_flags`, `noop_math`, `unreachable_code`) con report dettagliato.
- [x] **Gestione collisione proiettile-nemico**: aggiunto `BulletPoolManager.check_bullet_enemy_collisions()` collegato a `SpriteMultiplexerManager`, punteggio BCD (+0x25) ed esplosione SFX.
- [x] **Gestione input LEFT/RIGHT in Name Entry**: completato lo spostamento tra i 3 slot carattere (`$C440–$C442`) con verifica dei limiti `0..2`.
- [x] **Accuratezza cicli CPU 6502**: tabella `MODE_CYCLES_MAP` per modalità di indirizzamento in `CPU6502CycleProfiler` (es. `LDA #imm` = 2 cicli vs `LDA abs` = 4 cicli).

## v0.4.0 — Asset Pipeline e Test E2E (Completato)

- [x] **Importatore sprite e charset**: nuovo modulo `c64lib.storage.assets` con `SpriteAssetImporter` e `CharsetAssetImporter` (decoder PNG 8-bit puro Python + JSON, hi-res e multicolor, output 64 byte per sprite e 8 byte per glifo, più `C64_PALETTE` e `rgb_to_c64_color`).
- [x] **Riferimento `TilemapLevelImporter`**: caricamento livelli `.MAP`/`.RLE` in Screen RAM collegato a `FastloaderManager` e `RLEDecompressor6502`, con helper `emit_fill_color_ram()`.
- [x] **Innalzamento code coverage**: test suite ampliata su tutti e 5 i layer fino a superare la soglia **80%** su ogni singolo layer (misurabile via `pytest --cov=c64lib`).
- [x] **Test di integrazione E2E e profilo Docker VICE**: aggiunto `Mini6502Emulator` in `c64lib.core.emulator` + `tests/test_e2e_6502.py` (esegue realmente i `.prg` compilati), job CI `e2e` e profilo Docker opzionale `vice` con noVNC (ROM fornite dall'utente in `./roms`).

## v0.5.0 — c64lib Studio IDE: Python → Assembly → PRG (Completato)

- [x] **Backend compilatore isolato (`server.ts`)**: endpoint Express `GET /api/health` e `POST /api/compile` che esegue script Python in directory temporanea isolata (nessuna shell, timeout 8s, ambiente minimo e raccolta sicura di `.asm`, `.s`, `.prg`, `.crt`, `.d64`).
- [x] **Editor codice stile VS Code**: pannello esplorazione file (`examples/`, `src/c64lib/`, nuovi script), import `.py` da disco, template pronti, numeri riga sincronizzati, indentazione Tab e scorciatoia `Ctrl+Invio` / `F5`.
- [x] **Ispettore output multi-vista**: schede **Assembly** (selettore multi-target), **PRG Hex** (dump da `$0801` con verifica stub `SYS 2061`), **Artefatti** scaricabili e **Console** con `stdout`/`stderr` e report cicli PAL.

## v0.6.0 — Asset Studio Modulare: SpritePad, CharPad & Screen/Map (Completato)

- [x] **SpritePad evoluto**: supporto **Hi-Res 24×21** e **Multicolor 12×21**, banco multi-sprite (aggiungi/elimina/seleziona), specchiamento H/V, traslazione ciclica e export Python/JSON coerente con `SpriteAssetImporter`.
- [x] **CharPad condiviso**: editor 8×8 con banco da 16 glifi, invert/flip/clear, export `CharsetAssetImporter` (`Python`, `JSON`, `.byte`) e sincronizzazione immediata con l'editor di schermate.
- [x] **Screen & Map Editor 40×25**: griglia C64 collegata ai caratteri di CharPad e ai 16 colori VIC-II, strumenti disegno/gomma/cornice/preset Arena & Caverna, compressione live **RLE `$FE`**, export **Tiled JSON** e codice `TilemapLevelImporter`.

## v0.7.0 — Shell Coerente CBM Prg Studio & Registro Tool Estendibile (Completato)

- [x] **Registro plugin modulare (`toolRegistry.ts`)**: navigazione raggruppata in *Sviluppo*, *Asset Studio* e *Strumenti & Docs* con API `registerStudioTool()` pronta per futuri tool.
- [x] **Integrazione bidirezionale**: ogni tool grafico invia il codice Python generato direttamente nell'**IDE Python** per la compilazione in un clic, con salvataggio persistente in `localStorage` e nel repository esportabile.
- [x] **Panoramica aggiornata**: metriche storiche `v0.4.0` (`28/28` test, **89.2%** coverage), poi estese a `32` test Python + `16` test TypeScript con le Fasi A–E.

## v0.8.0 — SID Studio, Monitor 6502 & Project Bundle (Completato)

- [x] **SID Studio / Tracker visuale**: editor pattern per le 3 voci MOS 6581/8580 con inviluppo ADSR e export diretto verso `SIDChiptuneTracker` e `music_player.asm`.
- [x] **Debugger 6502 nel browser**: esecuzione passo-passo dei `.prg` compilati (registri A/X/Y/SP/PC, Disassembler, Screen RAM live e canvas framebuffer VIC-II PAL).
- [x] **Palette & Project Bundle**: esportazione/importazione di interi progetti C64 Studio (script + sprite + charset + mappe + note) come archivio `.c64studio.json` oltre allo ZIP GitHub.

## Merge C64GameEngine — Unificazione ibrida stato dell'arte (Stato attuale)

Piano deciso dopo il confronto con `alby69/C64GameEngine` (dettagli in [`docs/adr/0001-hybrid-execution-and-merge.md`](docs/adr/0001-hybrid-execution-and-merge.md)):

- [x] **Fase A — Fondamenta & Engine (Completato)**: importati i **21 moduli** Assembly 6502 in `engine/` (25 file totali con header `.inc`, `modules.tsv`, `engine_deps.inc` e implementazione reale di `engine/irq.asm` su `$036E–$0371`), gli **8 giochi completi** in `games/`, gli script DRY in `tools/`, `parse_basic_sys_entry()` (supporto dinamico `SYS 2061` / `SYS 2064`) e `GameAPI` unificata sopra `Mini6502Emulator` con test in `tests/test_game_api_and_engine.py`.
- [x] **Fase B — Runtime Browser Reale (Completato)**: integrati `acmeAssembler.ts`, `acmeErrorTranslator.ts`, `c64Emulator.ts` (`parseBasicSysEntry` compatibile con `SYS 2061` e `SYS 2064`) e `C64MonitorView.tsx` al 100% su CPU 6502 reale (zero `sim*.ts`), collegato all'IDE Python (*Esegui nel Monitor 6502*) e agli 8 giochi in `games/`, con test di parità ACME ↔ TS e Python ↔ TS.
- [x] **Fase C — SID Studio & Blockly (Completato)**: integrati `sidAudio.ts`, `SidStudioView.tsx` (tracker chiptune a 3 voci con WebAudio real-time, inviluppi ADSR, 8 preset SFX ed export Python `SIDChiptuneTracker` / ACME `music_player.asm`) e `BlocklyView.tsx` (`blocklyCatalog.ts`, blocchi tipizzati con doppia compilazione Python `c64lib` e ACME `engine.asm`) registrati in `toolRegistry.ts`.
- [x] **Fase D — Esecuzione Ibrida Pyodide + Native (Completato)**: aggiunto `public/pyodide-worker.mjs`, bundle dinamico `c64libPyBundle.ts` (29 file `src/c64lib/**/*.py`) e orchestratore `hybridPythonRunner.ts` con selettore `Auto` / `Server` / `Pyodide` in `IdeView.tsx` per compilazione offline lato browser (GitHub Pages / Docker Nginx statico) mantenendo `server.ts` nativo come modalità rapida opzionale.
- [x] **Fase E — Project Archive, PNG Browser & CI Unificata (Completato)**: integrati `projectArchive.ts` (salvataggio/importazione `.c64studio.json`), `pngToC64.ts` (importazione PNG diretta in SpritePad e CharPad con quantizzazione palette VIC-II Pepto), `test:ts` e `verify:acme-parity` in `package.json`, e pipeline CI unica in `.github/workflows/ci.yml` (`pytest` + `ruff` + `npm run test:ts` + build Vite + Docker).

## v1.0.0 — Rilascio pubblico

- [ ] Pubblicazione pacchetto Python su PyPI (`pip install c64lib`).
- [ ] Documentazione HTML statica generata da `docs/` tramite MkDocs Material su GitHub Pages (affiancata a C64GameEngine Studio statico con Pyodide).
- [ ] Porting in Python `c64lib` (in `examples/`) di 2 mini-giochi arcade completi (shoot'em up + platformer a scorrimento) da affiancare agli 8 giochi nativi ACME già giocabili in `games/`.
