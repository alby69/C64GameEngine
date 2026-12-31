# ADR 0001 — Architettura unificata C64GameEngine ed esecuzione ibrida

- **Stato:** Completato (Fasi A–E implementate)
- **Data:** 2026-12-31

## Contesto

Il merge unisce due progetti complementari:
- **c64lib**: package Python modulare a 5 layer (151 opcode 6502, `IfBlock`, linter peephole, cycle profiler PAL, 7 export adapter, importer PNG/JSON/RLE, test suite 89.2% coverage, Docker multi-stage) e workbench Studio web (IDE, SpritePad, CharPad, Screen & Map).
- **alby69/C64GameEngine**: **21 moduli Assembly 6502** nativi (`engine/modules.tsv`, 25 file totali), 8 giochi completi giocabili (`games/`), assembler TS con parità byte-per-byte ACME, emulatore TS completo, SID Studio, Blockly e Pyodide Web Worker.

## Decisioni

1. **Nome del progetto unificato:** `C64GameEngine` (mantenendo il namespace Python `c64lib` per piena compatibilità con sorgenti, test ed esempi esistenti).
2. **Unico compilatore Python → 6502:** `src/c64lib/` è l'unica fonte di verità Python; il prototipo `c64/compiler.py` di origine non viene importato.
3. **Esecuzione ibrida (stato dell'arte):**
   - **Browser statico / GitHub Pages (Fase D):** `public/pyodide-worker.mjs` + `c64libPyBundle.ts` (29 file `src/c64lib/**/*.py`) + `hybridPythonRunner.ts` per eseguire `c64lib` lato client senza backend obbligatorio.
   - **Locale / Docker:** backend opzionale `server.ts` con Python 3 nativo e cross-assembler `acme`/`cc65` per compilazioni istantanee e build CI.
4. **Convenzione BASIC stub e entry point:** lo stub generato da `c64lib` resta il formato compatto esatto da 12 byte (`SYS 2061` → `$080D`). L'emulatore e `GameAPI` usano `parse_basic_sys_entry()` per rilevare dinamicamente sia `SYS 2061` (`$080D`) sia `SYS 2064` (`$0810`) usati dai giochi ACME.
5. **Modulo IRQ completo:** `engine/irq.asm` (originariamente vuoto) è implementato in ACME 6502 con 4 byte RAM riservati (`$036E–$0371`) in `engine/c64hw.inc`, coerente con `engine/modules.tsv`.
6. **Asset PNG browser & archivi portabili (Fase E):** `pngToC64.ts` quantizza immagini PNG lato browser sulla palette VIC-II Pepto per SpritePad e CharPad; `projectArchive.ts` salva e ripristina l'intero stato Studio in `.c64studio.json`.
7. **Integrità sorgenti `.asm` in Git/Docker:** `.gitignore` e `.dockerignore` escludono solo i binari compilati (`dist/`, `*.prg`, `*.d64`, `*.crt`), mai `*.asm`, per preservare `engine/*.asm` e `games/*/*.asm`.

## Conseguenze

- Un solo monorepo (`alby69/C64GameEngine`) copre sia lo sviluppo ad alto livello in Python sia giochi nativi in Assembly 6502.
- Tutti i 32 test Python (`GameAPI` su `Mini6502Emulator` + layer `c64lib`) e i 16 test TypeScript (`acmeAssembler`, `c64Emulator`, `sidAudio`, `blocklyCatalog`, `hybridPythonRunner`, `pngToC64`, `projectArchive`) verificano continuamente la parità dell'intero stack in CI.
