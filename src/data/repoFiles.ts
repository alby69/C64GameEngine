import { LAYER0_AND_1_FILES } from './layers/layer0_1';
import { LAYER2_AND_3_FILES } from './layers/layer2_3';
import { LAYER4_AND_EXAMPLES_FILES } from './layers/layer4_tests';
import { DOCS_FILES } from './docsFiles';
import { RepoFile } from './repoTypes';

export type { RepoFile, RepoFileGroup, LayerMeta } from './repoTypes';
export { ARCHITECTURE_LAYERS } from './repoTypes';

export const INITIAL_NOTEBOOK_URL =
  'https://notebook.google.com/notebook/541eceba-3fc1-476f-94a4-e82067f845a1?authuser=1';

const ROOT_FILES: RepoFile[] = [
  {
    path: 'README.md',
    language: 'markdown',
    group: 'root',
    description: 'README principale del repository unificato C64GameEngine + c64lib Studio.',
    content: `# C64GameEngine (\`c64lib\` + Studio IDE)

Piattaforma unificata per progettare, compilare e debuggare giochi **Commodore 64 (MOS 6502)** in **Python** e **Assembly ACME 6502**, con un ambiente web completo (**C64GameEngine Studio**) funzionante sia con backend locale sia 100% offline nel browser tramite **Pyodide WebAssembly**.

Il progetto nasce dal merge tra la libreria modulare **c64lib** (5 layer Python + pipeline PNG/RLE/D64/CRT) e l'ecosistema nativo **alby69/C64GameEngine** (21 moduli Assembly ACME, 8 giochi giocabili completi, assembler browser byte-per-byte, emulatore 6502 + VIC-II reale, SID Studio e Visual Blocks).

## Caratteristiche principali

- **Libreria Python a 5 Layer (\`src/c64lib/\`)**:
  - **Layer 0 (\`c64lib.core\`)**: \`Byte\`/\`Word\`, 12 \`AddressingMode\`, **151 opcode legali MOS 6502**, AST (\`IfBlock\`), peephole linter, cycle profiler PAL, \`Mini6502Emulator\` e \`parse_basic_sys_entry()\`.
  - **Layer 1 (\`c64lib.hardware\`)**: \`MemoryMap\`, \`ZeroPageAllocator\`, \`SystemVectors\`, \`VIC2\`, \`SID\`, \`CIA1\`, \`CIA2\`, \`Kernal\`, \`JoystickPort2\`.
  - **Layer 2 (\`c64lib.subsystems\`)**: \`DoubleBufferManager\`, \`SmoothFineScrollingManager\`, \`ColorRAMAnimationManager\`, \`SIDChiptuneTracker\`, \`SFXEnvelopeEngine\`, \`RasterInterruptManager\`.
  - **Layer 3 (\`c64lib.storage\`)**: Fastloader 1541, immagini disco \`.d64\`, cartucce \`.crt\`, compressione RLE \`$FE\`, \`SpriteAssetImporter\`/\`CharsetAssetImporter\`, \`TilemapLevelImporter\` e **7 assembler adapter**.
  - **Layer 4 (\`c64lib.engine\`)**: \`C64Game\`, \`GameAPI\` unificata, Sprite Multiplexer (24 nemici + MSB \`$D010\`), IA Manhattan 2D, collisioni tile 2D, bullet/item pool, High Score BCD e Name Entry.
- **Engine Nativo ACME 6502 (\`engine/\` + \`games/\`)**:
  - **21 moduli Assembly modulari** (\`engine/modules.tsv\`, 25 file totali con gli header \`.inc\`: \`boot.asm\`, \`irq.asm\`, \`vic_driver.asm\`, \`sid_driver.asm\`, \`music_player.asm\`, \`sprite_mgr.asm\`, \`sprite_mux.asm\`, \`input.asm\`, \`collision.asm\`, \`tilemap.asm\`, ecc.).
  - **8 giochi completi giocabili** (\`asteroids\`, \`caverne\`, \`donkey-kong\`, \`f1\`, \`frog\`, \`hello\`, \`pipe-mania\`, \`space-invaders\`).
- **C64GameEngine Studio (13 strumenti Web IDE & Asset Studio)**:
  - **IDE Python ibrido**: compilazione **Auto / Server / Pyodide WASM** offline → Assembly → \`.prg\`, \`.crt\`, \`.d64\`.
  - **Monitor 6502 VIC-II reale**, **SID Studio** (3 voci WebAudio + ADSR), **Visual Blocks**, **SpritePad/CharPad** con import PNG, **Screen & Map** e archivio **\`.c64studio.json\`**.

## Quickstart rapido

\`\`\`bash
npm install && pip install -e ".[dev]"
npm run dev                  # Studio Web su http://localhost:3000
pytest -v                    # 32 test Python + coverage + E2E + GameAPI
npm run test:ts              # 16 test TypeScript (ACME, Python<->TS, SID, Blockly, Pyodide, PNG, Archivio)
npm run verify:acme-parity   # Solo test parità ACME <-> TypeScript
npm run lint && npm run build
\`\`\`

## Documentazione e Gestione GitHub

- Indice tutorial: [docs/index.md](docs/index.md)
- Guida Studio IDE, \`.c64studio.json\` e gestione repository GitHub: [docs/09-studio-ide-e-github.md](docs/09-studio-ide-e-github.md)
- Piano di evoluzione: [ROADMAP.md](ROADMAP.md)

## Licenza

Distribuito con licenza **MIT** (vedi \`LICENSE\`).
`,
  },
  {
    path: 'ROADMAP.md',
    language: 'markdown',
    group: 'root',
    description: 'Roadmap incrementale del monorepo C64GameEngine (c64lib + Studio IDE): stato attuale e prossimi traguardi.',
    content: `# Roadmap C64GameEngine (\`c64lib\` + Studio IDE)

Piano incrementale di sviluppo del monorepo **C64GameEngine**: dalla libreria modulare Python a 5 layer (**c64lib**, pubblicabile su PyPI) fino all'unificazione completa con l'engine ACME 6502 (\`engine/\`), gli 8 giochi giocabili (\`games/\`) e **C64GameEngine Studio**.

## v0.2.0 — Riorganizzazione modulare (Completato)

- [x] Suddivisione dei 5 file monolitici in package dedicati: \`core/\`, \`hardware/\`, \`subsystems/\`, \`storage/\`, \`engine/\`.
- [x] Re-export unificato in \`src/c64lib/__init__.py\` per mantenere import ergonomici.
- [x] Rimozione dei percorsi hardcoded \`/workspace/scratch/\` a favore di \`output_dir="dist"\` configurabile.
- [x] Eliminazione della duplicazione di \`TileType\` (ora unica fonte di verità in \`c64lib.storage.maps\`).
- [x] Registrazione completa di tutti i **7 adapter** in \`ModularAssemblerEngine\` (aggiunto \`d64\` mancante).
- [x] Correzione in \`Simple6502Assembler\`: calcolo esatto della dimensione istruzione per \`ZERO_PAGE_X\`, \`ZERO_PAGE_Y\`, \`INDIRECT_X\`, \`INDIRECT_Y\` e codifica relativa per **tutti gli 8 branch** (\`BCC\`, \`BCS\`, \`BEQ\`, \`BMI\`, \`BNE\`, \`BPL\`, \`BVC\`, \`BVS\`).
- [x] Risoluzione dell'import \`VIC2\`/\`CIA2\` mancante nei moduli interni e rimozione del riferimento inattivo \`TilemapLevelImporter\` in \`04_full_game_v32.py\`.
- [x] Aggiornamento di \`scripts/build.py\` verso \`examples/04_full_game_v32.py\`.
- [x] Struttura completa di documentazione in \`docs/\` (corso passo-passo, API reference, ADR e guide operative) e suite \`tests/\` suddivisa per layer.

## v0.2.1 — Hardware Correctness & VICE Boot (Completato)

- [x] **Fix \`BasicStub\` (12 byte esatti)**: rimosso lo spazio superfluo prima di \`2061\` così \`$0801 + 12 = $080D (2061)\` e aggiunta verifica di coerenza in \`BasicStub.generate_header()\`. Stub derivato dinamicamente anche in \`ACMEExporter\`, \`TMPAssemblerAdapter\` e \`CA65AssemblerAdapter\`.
- [x] **Zero Page senza collisioni + \`ZeroPageAllocator\`**: introdotti indirizzi scratch dedicati (\`$009B–$009F\`, \`$00A3–$00A4\`) per \`SpriteMultiplexerManager\`, \`EnemyAIManager\`, \`TileCollisionDetector\`, \`SpriteToTileCollisionMatrix\`, \`RLEDecompressor6502\`, \`FastloaderManager\` e \`HighScoreSaveManager\`, eliminando ogni sovrapposizione con \`USER_ZP_F8..FD\`. Aggiunto \`ZeroPageAllocator\` per allocazioni statiche sicure.
- [x] **Rilocazione \`DoubleBufferManager.SCREEN_B\`**: spostato da \`$0800\` (in conflitto col programma \`$0801\`) a \`$2000\` con nibble \`$D018\` aggiornato a \`$80\`.
- [x] **Rilocazione \`CRTCartridgeExporter\`**: compilazione binaria ora eseguita con \`entry_point=0x8009, include_stub=False\` affinché \`JMP\`/\`JSR\` e puntatori IRQ puntino realmente alla ROM cartuccia \`$8009–$9FFF\`.
- [x] **Directory \`.d64\` multi-settore concatenata**: rimosso il troncamento \`dir_entries[:8]\`, aggiunta allocazione di settori concatenati su traccia 18 (fino a 144 file) con aggiornamento BAM coerente, avanzamento cross-traccia dei settori dati e helper \`read_directory()\`.
- [x] **Test di integrità binaria**: aggiunte verifiche su lunghezza stub \`SYS 2061\`, univocità degli indirizzi \`USER_ZP_*\`, \`ZeroPageAllocator\`, \`$D018 = $84\`, rilocazione \`JMP\` nel \`.crt\` e lettura di **20 file** dalla directory \`.d64\`.

## v0.2.2 — Containerizzazione Docker & Toolchain Riproducibile (Completato)

- [x] **\`Dockerfile\` multi-stage sicuro (non-root)**: stage \`python-base\`, \`dev\` (\`python:3.12-slim\` + \`pytest\`, \`pytest-cov\`, \`ruff\`), \`toolchain\` (con cross-assembler \`acme\` e \`cc65\`) e \`web\` (\`node:22-alpine\` → \`nginxinc/nginx-unprivileged:1.27-alpine\` su porta \`8080\`).
- [x] **\`docker-compose.yml\` completo**: servizi dedicati per \`build\`, \`test\`, \`lint\`, \`shell\` (profilo \`tools\`) e \`web\` (profilo \`web\`) con bind mount su \`./src\`, \`./tests\`, \`./examples\`, \`./scripts\` e output binari persistenti in \`./dist\`.
- [x] **\`.dockerignore\` e \`Makefile\`**: esclusione sicura di segreti \`.env*\`, cache e artefatti locali; scorciatoie \`make build\`, \`make test\`, \`make lint\`, \`make shell\`, \`make web\` e \`make clean\`.
- [x] **CI GitHub Actions con validazione Docker**: aggiunto job \`docker\` che verifica \`docker compose config\` e la build del target \`dev\`.
- [x] **Documentazione operativa**: nuova guida [docs/08-docker-workflow.md](docs/08-docker-workflow.md) e aggiornamento di \`README.md\`, \`docs/index.md\` e \`docs/07-build-ci-e-coverage.md\`.

## v0.3.0 — Qualità del compilatore, Gameplay e Tracker reale (Completato)

- [x] **Tabella sequenze SID in RAM**: aggiornato \`SIDChiptuneTracker.create_frame_irq_player\` affinché scorra effettivamente tutte le note di \`track2_freqs\`/\`track3_freqs\` tramite blocchi \`DataBytes\` indicizzati da \`USER_ZP_FA\` (lunghezza \`min(lcm(len(t2), len(t3)), 64)\`).
- [x] **Sprite Multiplexer completo**: ordinamento sincronizzato su tutte e 5 le tabelle (Y, X, MSB, pointer, colore) e gestione del bit MSB \`$D010\` (\`VIRTUAL_SPRITE_TABLE_MSB = $C1A0\`) per coordinate X > 255.
- [x] **Collisione tile 2D completa**: calcolo esatto 16-bit \`screen_base + row * 40 + col\` via \`USER_ZP_TMP_COL_LO/HI\` (\`$A1/$A2\`) e lettura indiretta \`LDA ($A1),Y\` in \`TileCollisionDetector\` e \`SpriteToTileCollisionMatrix\`.
- [x] **IA nemici e pickup completi**: distanza Manhattan 2D su X e Y in \`EnemyAIManager\`, ripristino vite (max 4) per \`ItemType.HEALTH\` in \`ItemPickupEngine\` e formattazione ScreenCode/BCD su 5 righe separate in \`HighScoreTable.render_table()\`.
- [x] **Linter peephole completo**: implementate tutte e 5 le regole in \`AssemblyLinterOptimizer\` (\`redundant_loads\`, \`store_to_load\`, \`redundant_flags\`, \`noop_math\`, \`unreachable_code\`) con report dettagliato.
- [x] **Gestione collisione proiettile-nemico**: aggiunto \`BulletPoolManager.check_bullet_enemy_collisions()\` collegato a \`SpriteMultiplexerManager\`, punteggio BCD (+0x25) ed esplosione SFX.
- [x] **Gestione input LEFT/RIGHT in Name Entry**: completato lo spostamento tra i 3 slot carattere (\`$C440–$C442\`) con verifica dei limiti \`0..2\`.
- [x] **Accuratezza cicli CPU 6502**: tabella \`MODE_CYCLES_MAP\` per modalità di indirizzamento in \`CPU6502CycleProfiler\` (es. \`LDA #imm\` = 2 cicli vs \`LDA abs\` = 4 cicli).

## v0.4.0 — Asset Pipeline e Test E2E (Completato)

- [x] **Importatore sprite e charset**: nuovo modulo \`c64lib.storage.assets\` con \`SpriteAssetImporter\` e \`CharsetAssetImporter\` (decoder PNG 8-bit puro Python + JSON, hi-res e multicolor, output 64 byte per sprite e 8 byte per glifo, più \`C64_PALETTE\` e \`rgb_to_c64_color\`).
- [x] **Riferimento \`TilemapLevelImporter\`**: caricamento livelli \`.MAP\`/\`.RLE\` in Screen RAM collegato a \`FastloaderManager\` e \`RLEDecompressor6502\`, con helper \`emit_fill_color_ram()\`.
- [x] **Innalzamento code coverage**: test suite ampliata su tutti e 5 i layer fino a superare la soglia **80%** su ogni singolo layer (misurabile via \`pytest --cov=c64lib\`).
- [x] **Test di integrazione E2E e profilo Docker VICE**: aggiunto \`Mini6502Emulator\` in \`c64lib.core.emulator\` + \`tests/test_e2e_6502.py\` (esegue realmente i \`.prg\` compilati), job CI \`e2e\` e profilo Docker opzionale \`vice\` con noVNC (ROM fornite dall'utente in \`./roms\`).

## v0.5.0 — c64lib Studio IDE: Python → Assembly → PRG (Completato)

- [x] **Backend compilatore isolato (\`server.ts\`)**: endpoint Express \`GET /api/health\` e \`POST /api/compile\` che esegue script Python in directory temporanea isolata (nessuna shell, timeout 8s, ambiente minimo e raccolta sicura di \`.asm\`, \`.s\`, \`.prg\`, \`.crt\`, \`.d64\`).
- [x] **Editor codice stile VS Code**: pannello esplorazione file (\`examples/\`, \`src/c64lib/\`, nuovi script), import \`.py\` da disco, template pronti, numeri riga sincronizzati, indentazione Tab e scorciatoia \`Ctrl+Invio\` / \`F5\`.
- [x] **Ispettore output multi-vista**: schede **Assembly** (selettore multi-target), **PRG Hex** (dump da \`$0801\` con verifica stub \`SYS 2061\`), **Artefatti** scaricabili e **Console** con \`stdout\`/\`stderr\` e report cicli PAL.

## v0.6.0 — Asset Studio Modulare: SpritePad, CharPad & Screen/Map (Completato)

- [x] **SpritePad evoluto**: supporto **Hi-Res 24×21** e **Multicolor 12×21**, banco multi-sprite (aggiungi/elimina/seleziona), specchiamento H/V, traslazione ciclica e export Python/JSON coerente con \`SpriteAssetImporter\`.
- [x] **CharPad condiviso**: editor 8×8 con banco da 16 glifi, invert/flip/clear, export \`CharsetAssetImporter\` (\`Python\`, \`JSON\`, \`.byte\`) e sincronizzazione immediata con l'editor di schermate.
- [x] **Screen & Map Editor 40×25**: griglia C64 collegata ai caratteri di CharPad e ai 16 colori VIC-II, strumenti disegno/gomma/cornice/preset Arena & Caverna, compressione live **RLE \`$FE\`**, export **Tiled JSON** e codice \`TilemapLevelImporter\`.

## v0.7.0 — Shell Coerente CBM Prg Studio & Registro Tool Estendibile (Completato)

- [x] **Registro plugin modulare (\`toolRegistry.ts\`)**: navigazione raggruppata in *Sviluppo*, *Asset Studio* e *Strumenti & Docs* con API \`registerStudioTool()\` pronta per futuri tool.
- [x] **Integrazione bidirezionale**: ogni tool grafico invia il codice Python generato direttamente nell'**IDE Python** per la compilazione in un clic, con salvataggio persistente in \`localStorage\` e nel repository esportabile.
- [x] **Panoramica aggiornata**: metriche storiche \`v0.4.0\` (\`28/28\` test, **89.2%** coverage), poi estese a \`32\` test Python + \`16\` test TypeScript con le Fasi A–E.

## v0.8.0 — SID Studio, Monitor 6502 & Project Bundle (Completato)

- [x] **SID Studio / Tracker visuale**: editor pattern per le 3 voci MOS 6581/8580 con inviluppo ADSR e export diretto verso \`SIDChiptuneTracker\` e \`music_player.asm\`.
- [x] **Debugger 6502 nel browser**: esecuzione passo-passo dei \`.prg\` compilati (registri A/X/Y/SP/PC, Disassembler, Screen RAM live e canvas framebuffer VIC-II PAL).
- [x] **Palette & Project Bundle**: esportazione/importazione di interi progetti C64 Studio (script + sprite + charset + mappe + note) come archivio \`.c64studio.json\` oltre allo ZIP GitHub.

## Merge C64GameEngine — Unificazione ibrida stato dell'arte (Stato attuale)

Piano deciso dopo il confronto con \`alby69/C64GameEngine\` (dettagli in [\`docs/adr/0001-hybrid-execution-and-merge.md\`](docs/adr/0001-hybrid-execution-and-merge.md)):

- [x] **Fase A — Fondamenta & Engine (Completato)**: importati i **21 moduli** Assembly 6502 in \`engine/\` (25 file totali con header \`.inc\`, \`modules.tsv\`, \`engine_deps.inc\` e implementazione reale di \`engine/irq.asm\` su \`$036E–$0371\`), gli **8 giochi completi** in \`games/\`, gli script DRY in \`tools/\`, \`parse_basic_sys_entry()\` (supporto dinamico \`SYS 2061\` / \`SYS 2064\`) e \`GameAPI\` unificata sopra \`Mini6502Emulator\` con test in \`tests/test_game_api_and_engine.py\`.
- [x] **Fase B — Runtime Browser Reale (Completato)**: integrati \`acmeAssembler.ts\`, \`acmeErrorTranslator.ts\`, \`c64Emulator.ts\` (\`parseBasicSysEntry\` compatibile con \`SYS 2061\` e \`SYS 2064\`) e \`C64MonitorView.tsx\` al 100% su CPU 6502 reale (zero \`sim*.ts\`), collegato all'IDE Python (*Esegui nel Monitor 6502*) e agli 8 giochi in \`games/\`, con test di parità ACME ↔ TS e Python ↔ TS.
- [x] **Fase C — SID Studio & Blockly (Completato)**: integrati \`sidAudio.ts\`, \`SidStudioView.tsx\` (tracker chiptune a 3 voci con WebAudio real-time, inviluppi ADSR, 8 preset SFX ed export Python \`SIDChiptuneTracker\` / ACME \`music_player.asm\`) e \`BlocklyView.tsx\` (\`blocklyCatalog.ts\`, blocchi tipizzati con doppia compilazione Python \`c64lib\` e ACME \`engine.asm\`) registrati in \`toolRegistry.ts\`.
- [x] **Fase D — Esecuzione Ibrida Pyodide + Native (Completato)**: aggiunto \`public/pyodide-worker.mjs\`, bundle dinamico \`c64libPyBundle.ts\` (29 file \`src/c64lib/**/*.py\`) e orchestratore \`hybridPythonRunner.ts\` con selettore \`Auto\` / \`Server\` / \`Pyodide\` in \`IdeView.tsx\` per compilazione offline lato browser (GitHub Pages / Docker Nginx statico) mantenendo \`server.ts\` nativo come modalità rapida opzionale.
- [x] **Fase E — Project Archive, PNG Browser & CI Unificata (Completato)**: integrati \`projectArchive.ts\` (salvataggio/importazione \`.c64studio.json\`), \`pngToC64.ts\` (importazione PNG diretta in SpritePad e CharPad con quantizzazione palette VIC-II Pepto), \`test:ts\` e \`verify:acme-parity\` in \`package.json\`, e pipeline CI unica in \`.github/workflows/ci.yml\` (\`pytest\` + \`ruff\` + \`npm run test:ts\` + build Vite + Docker).

## v1.0.0 — Rilascio pubblico

- [ ] Pubblicazione pacchetto Python su PyPI (\`pip install c64lib\`).
- [ ] Documentazione HTML statica generata da \`docs/\` tramite MkDocs Material su GitHub Pages (affiancata a C64GameEngine Studio statico con Pyodide).
- [ ] Porting in Python \`c64lib\` (in \`examples/\`) di 2 mini-giochi arcade completi (shoot'em up + platformer a scorrimento) da affiancare agli 8 giochi nativi ACME già giocabili in \`games/\`.
`,
  },
  {
    path: 'pyproject.toml',
    language: 'toml',
    group: 'root',
    description: 'Configurazione package Python PEP 621 con pytest, coverage e ruff.',
    content: `[build-system]
requires = ["setuptools>=68.0", "wheel"]
build-backend = "setuptools.build_meta"

[project]
name = "c64lib"
version = "0.4.0"
description = "Libreria Python modulare a 5 layer per giochi Commodore 64 su processore MOS 6502"
readme = "README.md"
requires-python = ">=3.10"
license = { text = "MIT" }
authors = [{ name = "c64lib Contributors" }]
keywords = ["commodore-64", "c64", "6502", "retro-gamedev", "assembler", "vic2", "sid", "d64"]
classifiers = [
  "Development Status :: 3 - Alpha",
  "Intended Audience :: Developers",
  "License :: OSI Approved :: MIT License",
  "Programming Language :: Python :: 3",
  "Topic :: Games/Entertainment",
  "Topic :: Software Development :: Assemblers",
]

[project.optional-dependencies]
dev = ["pytest>=8.0", "pytest-cov>=5.0", "ruff>=0.4"]

[tool.setuptools.packages.find]
where = ["src"]

[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = "-ra"

[tool.ruff]
line-length = 100
target-version = "py310"
`,
  },
  {
    path: '.gitignore',
    language: 'text',
    group: 'root',
    description: 'Esclusioni Git standard per Python, build locali e binari C64 generati.',
    content: `__pycache__/
*.py[cod]
*.egg-info/
.venv/
dist/
build/
*.prg
*.d64
*.crt
.coverage
htmlcov/
.pytest_cache/
.ruff_cache/
.DS_Store
`,
  },
  {
    path: 'LICENSE',
    language: 'text',
    group: 'root',
    description: 'Licenza MIT per la pubblicazione open source su GitHub.',
    content: `MIT License

Copyright (c) 2026 c64lib Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
`,
  },
  {
    path: 'Dockerfile',
    language: 'text',
    group: 'root',
    description: 'Dockerfile multi-stage (non-root): dev, toolchain (acme/cc65) e workbench web Nginx.',
    content: `# syntax=docker/dockerfile:1

# --- Base Python 3.12 leggera ---
FROM python:3.12-slim AS python-base

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1 \\
    PIP_NO_CACHE_DIR=1

RUN groupadd --gid 1000 c64 \\
    && useradd --uid 1000 --gid 1000 --create-home --shell /bin/bash c64

WORKDIR /app

# --- Stage dev: libreria c64lib + pytest/coverage/ruff ---
FROM python-base AS dev

COPY --chown=c64:c64 pyproject.toml README.md ./
COPY --chown=c64:c64 src ./src
COPY --chown=c64:c64 engine ./engine
COPY --chown=c64:c64 games ./games
COPY --chown=c64:c64 examples ./examples
COPY --chown=c64:c64 scripts ./scripts
COPY --chown=c64:c64 tests ./tests

RUN pip install --no-cache-dir -e ".[dev]" \\
    && mkdir -p /app/dist \\
    && chown c64:c64 /app/dist

USER c64
CMD ["python", "scripts/build.py"]

# --- Stage toolchain: aggiunge cross-assembler C64 (ACME e cc65/ca65) ---
FROM dev AS toolchain

USER root
RUN apt-get update \\
    && apt-get install -y --no-install-recommends \\
        acme \\
        cc65 \\
    && rm -rf /var/lib/apt/lists/*

USER c64
CMD ["python", "scripts/build.py"]

# --- Stage web-builder: compila la workbench React + Vite ---
FROM node:22-alpine AS web-builder

WORKDIR /web
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json metadata.json ./
COPY public ./public
COPY engine ./engine
COPY games ./games
COPY src ./src
RUN npm run build

# --- Stage web: serve la workbench statica come utente non-root ---
FROM nginxinc/nginx-unprivileged:1.27-alpine AS web

COPY --from=web-builder /web/dist /usr/share/nginx/html
EXPOSE 8080

# --- Stage vice (opzionale): VICE + noVNC per test interattivi (montare ROM proprie in /roms) ---
FROM toolchain AS vice

USER root
RUN apt-get update \\
    && apt-get install -y --no-install-recommends \\
        vice \\
        xvfb \\
        x11vnc \\
        novnc \\
        websockify \\
    && rm -rf /var/lib/apt/lists/* \\
    && mkdir -p /roms /dist \\
    && chown c64:c64 /roms /dist

USER c64
EXPOSE 6080
CMD ["/bin/bash", "-c", "Xvfb :1 -screen 0 800x600x24 & DISPLAY=:1 x11vnc -display :1 -nopw -forever -shared -bg && websockify --web=/usr/share/novnc 6080 localhost:5900 & DISPLAY=:1 exec x64sc -kernal /roms/kernal -basic /roms/basic -chargen /roms/chargen -autostart /dist/game-v32.prg"]
`,
  },
  {
    path: 'docker-compose.yml',
    language: 'yaml',
    group: 'root',
    description: 'Orchestrazione Docker Compose per build, test, lint, shell toolchain e workbench web.',
    content: `services:
  build:
    build:
      context: .
      target: toolchain
    image: c64lib-toolchain:local
    working_dir: /app
    volumes:
      - ./src:/app/src:ro
      - ./examples:/app/examples:ro
      - ./scripts:/app/scripts:ro
      - ./dist:/app/dist
    command: ["python", "scripts/build.py"]

  test:
    build:
      context: .
      target: dev
    image: c64lib-dev:local
    working_dir: /app
    volumes:
      - ./src:/app/src:ro
      - ./engine:/app/engine:ro
      - ./games:/app/games:ro
      - ./tests:/app/tests:ro
      - ./examples:/app/examples:ro
    command: ["pytest", "-v", "--cov=c64lib", "--cov-report=term-missing"]

  lint:
    build:
      context: .
      target: dev
    image: c64lib-dev:local
    working_dir: /app
    volumes:
      - ./src:/app/src:ro
      - ./tests:/app/tests:ro
      - ./examples:/app/examples:ro
      - ./scripts:/app/scripts:ro
    command: ["ruff", "check", "src", "tests", "examples", "scripts"]

  shell:
    profiles: ["tools"]
    build:
      context: .
      target: toolchain
    image: c64lib-toolchain:local
    working_dir: /app
    stdin_open: true
    tty: true
    volumes:
      - ./src:/app/src
      - ./engine:/app/engine
      - ./games:/app/games
      - ./examples:/app/examples
      - ./scripts:/app/scripts
      - ./tests:/app/tests
      - ./docs:/app/docs
      - ./dist:/app/dist
    command: ["/bin/bash"]

  web:
    profiles: ["web"]
    build:
      context: .
      target: web
    image: c64lib-web:local
    ports:
      - "8080:8080"
    restart: unless-stopped

  vice:
    profiles: ["vice"]
    build:
      context: .
      target: vice
    image: c64lib-vice:local
    ports:
      - "6080:6080"
    volumes:
      - ./roms:/roms:ro
      - ./dist:/dist:ro
`,
  },
  {
    path: '.dockerignore',
    language: 'text',
    group: 'root',
    description: 'Esclusioni build context Docker per segreti, cache Python/Node e binari locali.',
    content: `.git/
.github/
.aistudio/
node_modules/
dist/
build/
coverage/
.venv/
__pycache__/
*.py[cod]
*.egg-info/
.coverage
htmlcov/
.pytest_cache/
.ruff_cache/
.env*
!.env.example
*.prg
*.d64
*.crt
public/assets/aistudio/
.DS_Store
*.log
`,
  },
  {
    path: 'Makefile',
    language: 'text',
    group: 'root',
    description: 'Scorciatoie make per eseguire build, test, lint, shell e web tramite Docker Compose.',
    content: `.PHONY: build test e2e lint shell web web-down vice clean docker-build

docker-build:
\tdocker compose build build test

build:
\tdocker compose run --rm build

test:
\tdocker compose run --rm test

e2e:
\tdocker compose run --rm test pytest -v tests/test_e2e_6502.py

lint:
\tdocker compose run --rm lint

shell:
\tdocker compose --profile tools run --rm shell

web:
\tdocker compose --profile web up --build web

web-down:
\tdocker compose --profile web down

vice:
\tdocker compose --profile vice up --build vice

clean:
\trm -rf dist/*.prg dist/*.crt dist/*.d64 dist/*.asm dist/*.s
`,
  },
  {
    path: '.github/workflows/ci.yml',
    language: 'yaml',
    group: 'github',
    description: 'Workflow GitHub Actions unificato: Python/ruff, Node/TS parity (ACME/SID/Pyodide/PNG), Vite e Docker.',
    content: `name: CI Unificata C64GameEngine

on:
  push:
    branches: [main]
  pull_request:

jobs:
  python-and-e2e:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python-version: ["3.10", "3.11", "3.12"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: \${{ matrix.python-version }}
      - name: Installa dipendenze Python
        run: pip install -e ".[dev]"
      - name: Controllo stile Ruff
        run: ruff check src tests examples scripts
      - name: Suite pytest + coverage + E2E 6502 + GameAPI Engine
        run: pytest -v --cov=c64lib --cov-report=term-missing

  studio-web-and-parity:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Installa c64lib Python per test parita
        run: pip install -e "."
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
      - name: Installa dipendenze Node
        run: npm ci
      - name: Typecheck TypeScript
        run: npm run lint
      - name: Test Runtime, Parita ACME/SID/Blockly, Ibrido Pyodide e Fase E
        run: npm run test:ts
      - name: Build produzione Studio Vite
        run: npm run build

  docker:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Valida docker-compose.yml
        run: docker compose config --quiet
      - name: Build immagine dev Python
        run: docker build --target dev -t c64gameengine-dev:ci .
      - name: Esegui pytest nel container
        run: docker run --rm c64gameengine-dev:ci pytest -v
      - name: Build immagine statica web Nginx
        run: docker build --target web -t c64gameengine-web:ci .
`,
  },
  {
    path: 'scripts/build.py',
    language: 'python',
    group: 'scripts',
    description: 'Pipeline CLI multi-target (refactored da build.py) con rilevamento ACME, Kick e VICE.',
    content: `#!/usr/bin/env python3
"""Pipeline automatizzata di build multi-target per c64lib."""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def run_build(launch_vice: bool = False) -> None:
    print("==================================================")
    print("c64lib Multi-Target Automated Build Pipeline")
    print("==================================================")

    demo_script = ROOT / "examples" / "04_full_game_v32.py"
    if not demo_script.exists():
        print(f"Errore: script non trovato: {demo_script}")
        sys.exit(1)

    res = subprocess.run([sys.executable, str(demo_script)], cwd=str(ROOT))
    if res.returncode != 0:
        sys.exit(res.returncode)

    acme_asm = DIST / "game-v32-acme.asm"
    if shutil.which("acme") and acme_asm.exists():
        print("Cross-compilazione ACME...")
        subprocess.run(["acme", "-f", "cbm", "-o", str(DIST / "game-v32-acme.prg"), str(acme_asm)])

    kick_asm = DIST / "game-v32-kickasm.asm"
    kick_jar = ROOT / "KickAss.jar"
    if kick_jar.exists() and kick_asm.exists():
        print("Cross-compilazione Kick Assembler...")
        subprocess.run(["java", "-jar", str(kick_jar), str(kick_asm)])

    if launch_vice:
        prg_path = DIST / "game-v32.prg"
        if shutil.which("x64sc") and prg_path.exists():
            print("Avvio emulatore VICE (x64sc)...")
            subprocess.Popen(["x64sc", "-autostart", str(prg_path)])
        else:
            print("Avviso: x64sc non trovato nel PATH oppure PRG assente.")

    print("Build terminata con successo.")


if __name__ == "__main__":
    run_build(launch_vice="--run" in sys.argv or "-r" in sys.argv)
`,
  },
];

export const DEFAULT_REPO_FILES: RepoFile[] = [
  ...ROOT_FILES,
  ...DOCS_FILES,
  ...LAYER0_AND_1_FILES,
  ...LAYER2_AND_3_FILES,
  ...LAYER4_AND_EXAMPLES_FILES,
];
