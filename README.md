# C64GameEngine (`c64lib` + Studio IDE)

Piattaforma unificata per progettare, compilare e debuggare giochi **Commodore 64 (MOS 6502)** in **Python** e **Assembly ACME 6502**, con un ambiente web completo (**C64GameEngine Studio**) funzionante sia con backend locale sia 100% offline nel browser tramite **Pyodide WebAssembly**.

Il progetto nasce dal merge tra la libreria modulare **c64lib** (5 layer Python + pipeline PNG/RLE/D64/CRT) e l'ecosistema nativo **alby69/C64GameEngine** (21 moduli Assembly ACME, 8 giochi giocabili completi, assembler browser byte-per-byte, emulatore 6502 + VIC-II reale, SID Studio e Visual Blocks).

## Caratteristiche principali

- **Libreria Python a 5 Layer (`src/c64lib/`)**:
  - **Layer 0 (`c64lib.core`)**: `Byte`/`Word`, 12 `AddressingMode`, **151 opcode legali MOS 6502**, AST (`IfBlock`), peephole linter, cycle profiler PAL, `Mini6502Emulator` e `parse_basic_sys_entry()`.
  - **Layer 1 (`c64lib.hardware`)**: `MemoryMap`, `ZeroPageAllocator`, `SystemVectors`, `VIC2`, `SID`, `CIA1`, `CIA2`, `Kernal`, `JoystickPort2`.
  - **Layer 2 (`c64lib.subsystems`)**: `DoubleBufferManager`, `SmoothFineScrollingManager`, `ColorRAMAnimationManager`, `SIDChiptuneTracker`, `SFXEnvelopeEngine`, `RasterInterruptManager`.
  - **Layer 3 (`c64lib.storage`)**: Fastloader 1541, immagini disco `.d64` (directory multi-settore), cartucce `.crt`, compressione RLE `$FE`, `SpriteAssetImporter`/`CharsetAssetImporter` (PNG/JSON), `TilemapLevelImporter` e **7 assembler adapter** (`ACME`, `KickAssembler`, `TMP`, `CA65`, `CRT`, `D64`, `Internal`).
  - **Layer 4 (`c64lib.engine`)**: `C64Game`, `GameAPI` unificata, Sprite Multiplexer (24 nemici + MSB `$D010`), IA Manhattan 2D, collisioni tile 2D, bullet/item pool, High Score BCD e Name Entry.
- **Engine Nativo ACME 6502 (`engine/` + `games/`)**:
  - **21 moduli Assembly modulari** (`engine/modules.tsv`, 25 file totali con gli header `.inc`: `boot.asm`, `irq.asm`, `vic_driver.asm`, `sid_driver.asm`, `music_player.asm`, `sprite_mgr.asm`, `sprite_mux.asm`, `input.asm`, `collision.asm`, `tilemap.asm`, `raster_lanes.asm`, `object_pool.asm`, `platformer_physics.asm`, `platformer_player.asm`, ecc.).
  - **8 giochi completi giocabili** in `games/`: `asteroids`, `caverne`, `donkey-kong`, `f1`, `frog`, `hello`, `pipe-mania`, `space-invaders`.
- **C64GameEngine Studio (13 strumenti Web IDE & Asset Studio)**:
  - **IDE Python ibrido**: compilazione **Auto / Server / Pyodide WASM** offline → Assembly → `.prg`, `.crt`, `.d64`.
  - **Monitor 6502 VIC-II reale**: CPU 6502 completa (supporto `SYS 2061` e `SYS 2064`), registri live, Disassembler, Canvas PAL 360×240 e tastiera/joystick.
  - **SID Studio**: Tracker chiptune a 3 voci reale (WebAudio + inviluppi ADSR + 8 preset SFX) con export verso Python `SIDChiptuneTracker` e ACME `music_player.asm`.
  - **Visual Blocks**: composizione visuale a blocchi tipizzati con generazione doppia Python `c64lib` e ACME `engine.asm`.
  - **SpritePad, CharPad & Screen/Map**: editor pixel 24×21 / 12×21 e 8×8 con **Importazione PNG** browser-side (`pngToC64.ts`), griglia 40×25 RLE `$FE`, Tiled JSON e archivio progetto portabile **`.c64studio.json`**.
  - **Strumenti integrati**: *Builder PRG rapido*, *Mappa memoria*, *Repository Explorer*, *Docs & Tutorial* e *Note Notebook*.

## Struttura del repository

```text
C64GameEngine/
├── README.md
├── ROADMAP.md
├── Dockerfile                     # Multi-stage: dev, toolchain (acme/cc65), web (Nginx + Pyodide)
├── docker-compose.yml             # build, test, lint, shell, web e vice/noVNC
├── Makefile                       # make build, test, lint, shell, web, clean
├── pyproject.toml                 # Package Python c64lib
├── package.json                   # Studio web React/Vite + test TypeScript
├── server.ts                      # Backend Express opzionale (/api/compile, /api/health)
├── public/pyodide-worker.mjs      # Web Worker Pyodide WASM per esecuzione browser offline
├── .github/workflows/ci.yml       # CI unificata: Python/ruff + TS/ACME parity + Docker
├── src/
│   ├── c64lib/                    # 29 file pure-Python (Layer 0–4 + __init__)
│   └── ...                        # Frontend Studio React/TypeScript
├── engine/                        # 21 moduli ACME in modules.tsv (25 file tra .asm/.inc/.tsv)
├── games/                         # 8 giochi C64 completi (.asm, .inc, project.json)
├── tools/                         # Script di generazione dipendenze e reference ACME
├── examples/                      # Script Python incrementali del corso
├── scripts/build.py               # Pipeline multi-target CLI
├── docs/                          # Tutorial didattico, ADR e guida GitHub
└── tests/                         # 32 test Python (incluso E2E/GameAPI) + 16 test TS/parità
```

## Quickstart rapido

### 1. Sviluppo Web + Backend Python locale

```bash
npm install
pip install -e ".[dev]"

# Avvia Studio Web (http://localhost:3000) con compilazione Server + fallback Pyodide
npm run dev
```

### 2. Test Suite Unificata (Python + TypeScript + Parità ACME)

```bash
# 32 test Python + coverage + E2E Mini6502Emulator + GameAPI
pytest -v --cov=c64lib --cov-report=term-missing

# 16 test TypeScript (8 giochi ACME, parità Python<->TS, SID, Blockly, Pyodide Worker, PNG, Archivio)
npm run test:ts

# Verifica rapida sola parità ACME <-> runtime TypeScript
npm run verify:acme-parity

# Typecheck + build produzione statica (pronta per GitHub Pages / Nginx)
npm run lint && npm run build
```

### 3. Docker (zero installazioni locali)

```bash
docker compose run --rm build                  # Genera PRG, CRT e D64 in ./dist
docker compose run --rm test                   # Suite pytest con coverage
docker compose --profile web up --build web    # Studio su http://localhost:8080
```

## Documentazione e Gestione GitHub

- Indice del corso passo-passo: [`docs/index.md`](docs/index.md)
- Guida Studio IDE, `.c64studio.json` e **gestione repository GitHub**: [`docs/09-studio-ide-e-github.md`](docs/09-studio-ide-e-github.md)
- Decisione architetturale del merge: [`docs/adr/0001-hybrid-execution-and-merge.md`](docs/adr/0001-hybrid-execution-and-merge.md)
- Roadmap di sviluppo: [`ROADMAP.md`](ROADMAP.md)

## Licenza

Distribuito con licenza **MIT** (vedi [`LICENSE`](LICENSE)).
