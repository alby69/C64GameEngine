# Appendice B — Test, emulatore, CI e coverage

Una volta scritto il gioco, vuoi essere sicuro che compili davvero e che ogni modifica futura non rompa il codice già pronto. Questa appendice ti mostra come usare gli strumenti automatici di `c64lib`.

## 1. Compilare la demo di riferimento con un comando

```bash
# Genera dist/game-v32.{prg,crt,d64} e i sorgenti per tutti i 7 adapter
python scripts/build.py

# Avvia subito su VICE (se x64sc è installato nel PATH)
python scripts/build.py --run
```

`scripts/build.py` rileva automaticamente **ACME** (`acme`), **Kick Assembler** (`KickAss.jar`) e **VICE** (`x64sc`) se presenti.

## 2. Eseguire i test Python (32) e TypeScript / Parità (16)

La suite di test verifica tutti e 5 i layer Python, i **21 moduli ACME** di `engine/`, gli **8 giochi completi** in `games/` **e** la parità byte-per-byte tra Python, ACME e runtime TypeScript nel browser:

```bash
# 32 test Python su 7 file (layer 0–4, E2E 6502 e GameAPI su engine ACME)
pytest -v
pytest --cov=c64lib --cov-report=term-missing

# 16 test TypeScript su 4 file in tests/ts/ (8 giochi ACME, parità Python<->TS, SID, Blockly, Pyodide, PNG, Archivio)
npm run test:ts

# Verifica rapida sola parità ACME <-> runtime TypeScript
npm run verify:acme-parity

# Verifica statica TypeScript e build produzione Vite
npm run lint && npm run build
```

Per rigenerare `engine/engine_deps.inc` (e i reference automatici in `docs/`) dopo una modifica a `engine/modules.tsv` o agli header `@name` in `engine/*.asm`:

```bash
./tools/gen_deps.sh
./tools/gen_docs.sh
```

## 3. Confronto coverage: dalla baseline v10 allo stato attuale

| Layer | Baseline iniziale | Stato attuale (`C64GameEngine`) |
| :--- | :--- | :--- |
| **Root (`__init__.py`)** | — | **100.0%** |
| **Layer 0 (`core`)** | 61.12% | **87.0%+** |
| **Layer 1 (`hardware`)** | 93.88% | **99.3%** |
| **Layer 2 (`subsystems`)** | 22.15% | **93.6%** |
| **Layer 3 (`storage`)** | 15.43% | **83.2%** |
| **Layer 4 (`engine`)** | 27.74% | **94.5%** |
| **Totale** | **34.68%** | **89.2%+** (32 test Python + 16 test TS) |

## 4. Automazione su GitHub Actions (`.github/workflows/ci.yml`)

Ad ogni `push` su `main` o `pull_request`, la CI unificata esegue automaticamente 3 job:
- **`python-and-e2e`**: `ruff` + 32 test `pytest` + coverage + `Mini6502Emulator` + `GameAPI` su Python 3.10, 3.11 e 3.12.
- **`studio-web-and-parity`**: `tsc --noEmit`, tutti i 16 test di `npm run test:ts` (parità ACME ↔ TS ↔ Python, SID Studio, Visual Blocks, Pyodide Worker, PNG & Archivio) e `npm run build`.
- **`docker`**: validazione di `docker-compose.yml`, build/test dell'immagine `dev` e build dell'immagine statica `web` Nginx.

Se preferisci far girare tutto dentro Docker invece che sul tuo ambiente locale, prosegui con l'[Appendice C](08-docker-workflow.md).
