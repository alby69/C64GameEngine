# Corso C64GameEngine & `c64lib` — Da zero al tuo primo gioco Commodore 64

Benvenuto! Questa documentazione è scritta come un **percorso didattico passo passo**: non serve sapere già programmare in assembly 6502 né conoscere a memoria i registri del Commodore 64. Ogni capitolo introduce **un concetto alla volta**, spiega *perché* serve, mostra un esempio funzionante e ti prepara al passo successivo.

Alla fine della **Lezione 5** avrai costruito, compilato e testato un piccolo gioco arcade completo chiamato **Star Runner 64**, esportabile su emulatore VICE, floppy `.d64` e cartuccia ROM `.crt`, e saprai usare anche gli **8 giochi nativi ACME** e gli strumenti visivi di **C64GameEngine Studio**.

## Che cosa ti serve per iniziare

- **Opzione più veloce (zero installazioni)**: apri **C64GameEngine Studio** nel browser (`npm run dev` o build statica con **Pyodide WebAssembly**), compila gli script Python in `.prg` e provali subito nel **Monitor 6502 + VIC-II** reale o con gli **8 giochi nativi** in `games/`.
- **In locale con Python 3.10 o superiore**: tutta la libreria `c64lib` è scritta in Python puro, senza dipendenze esterne obbligatorie.
- *(Opzionale)* **Docker**, se preferisci compilare e testare (`acme`, `cc65`, `pytest`, Studio statico Nginx e VICE/noVNC) senza installare nulla ([Appendice C](08-docker-workflow.md)).
- *(Opzionale)* L'emulatore **VICE (`x64sc`)** per provare i file `.prg`, `.crt` e `.d64` fuori dal browser — oltre a `Mini6502Emulator` già integrato in Python.

Per installare il progetto in modalità sviluppo dal repository locale:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

## Mappa del percorso

| Lezione | Cosa costruirai / imparerai | Livello |
| :--- | :--- | :--- |
| [Lezione 0 — Capire il C64 e i 5 layer](00-architettura-5-layer.md) | Come funziona un C64 (RAM, CPU, VIC-II, SID, joystick), stub `SYS` e mappa della memoria | Basi |
| [Lezione 1 — Pensare in 6502](01-layer0-core-6502.md) | Byte, Word, istruzioni, `IfBlock`, dati, linter, cicli PAL, compilazione `.prg` e test E2E | Layer 0 |
| [Lezione 2 — Colori e joystick](02-layer1-hardware-driver.md) | Scrivere nello schermo, allocare la Zero Page senza collisioni e leggere il joystick | Layer 1 |
| [Lezione 3 — Grafica fluida, musica ed effetti](03-layer2-subsystems-video-audio.md) | Double buffer, scorrimento morbido, Color RAM, SFX, tracker SID multi-nota e Raster IRQ | Layer 2 |
| [Lezione 4 — Asset, livelli, floppy e cartucce](04-layer3-storage-toolchain.md) | Importare PNG/JSON, comprimere con RLE, caricare mappe `.MAP`/`.RLE`, creare `.d64` e `.crt` | Layer 3 |
| [Lezione 5 — Il gioco completo: Star Runner 64](05-layer4-gameplay-engine.md) | Stati di gioco, 24 nemici col Multiplexer, proiettili, collisioni 2D, cure, High Score | Layer 4 |

## Appendici pratiche

| Appendice | Quando consultarla |
| :--- | :--- |
| [Appendice A — Riferimento rapido API](06-api-reference.md) | Classi Python `c64lib`, `GameAPI`, 21 moduli ACME `engine/` e moduli Web Studio |
| [Appendice B — Test, emulatore, CI e coverage](07-build-ci-e-coverage.md) | Suite unificata da 32 test Python + 16 test TypeScript/parità e CI |
| [Appendice C — Workflow con Docker](08-docker-workflow.md) | Container per `acme`, `cc65`, `pytest`, Studio statico e VICE/noVNC |
| [Appendice D — Studio IDE, PNG & Gestione GitHub](09-studio-ide-e-github.md) | Guida a IDE ibrido (Pyodide/Server), Monitor 6502, SID, Blocks, PNG e GitHub |
| [ADR 0001 — Merge C64GameEngine](adr/0001-hybrid-execution-and-merge.md) | Decisioni architetturali sull'unificazione tra `c64lib` e `C64GameEngine` |

> **Consiglio per studiare bene:** esegui gli esempi uno dopo l'altro nell'**IDE Python** (in locale o offline via Pyodide WASM) e prova i file `.prg` generati cliccando **Esegui nel Monitor 6502**.
