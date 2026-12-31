# Guida 09 — Studio IDE, Asset PNG, Archivio Progetto & Gestione GitHub

Questa guida spiega come usare tutte le funzioni integrate di **C64GameEngine Studio** (Fasi A–E) e come organizzare in modo pulito i tuoi repository su **GitHub**.

---

## 1. Compilazione Ibrida nell'IDE Python (`Auto / Server / Pyodide`)

Nell'IDE Python hai tre modalità selezionabili dalla barra in alto:

| Modalità | Come funziona | Quando usarla |
| :--- | :--- | :--- |
| **Auto (Ibrido)** *(Consigliata)* | Usa `/api/compile` (Python nativo su server locale) se attivo; se offline (es. GitHub Pages), passa automaticamente a **Pyodide WASM**. | Sempre |
| **Server** | Usa esclusivamente Python 3 locale / Docker via `server.ts`. | Sviluppo locale ad alta velocità |
| **Pyodide Browser** | Carica Python 3.12 WebAssembly + i 29 moduli di `c64lib` direttamente nel Web Worker del browser. | Ambienti statici senza backend |

Dopo ogni compilazione riuscita puoi:
- ispezionare il sorgente Assembly generato, il dump esadecimale del `.prg` (`$0801` con verifica `SYS 2061`/`SYS 2064`) e scaricare tutti gli artefatti (`.prg`, `.asm`, `.crt`, `.d64`);
- cliccare **Esegui nel Monitor 6502** per testare subito il gioco sull'emulatore 6502 + VIC-II reale.

---

## 2. Monitor 6502, SID Studio e Visual Blocks

- **Monitor 6502 (`C64MonitorView`)**: esegue su CPU MOS 6502 reale sia i `.prg` compilati in Python sia tutti gli **8 giochi nativi ACME** in `games/` (`asteroids`, `caverne`, `donkey-kong`, `f1`, `frog`, `hello`, `pipe-mania`, `space-invaders`), con Step, Break, Disassembler, Screen RAM live e controllo Joystick/Tastiera.
- **SID Studio (`SidStudioView`)**: tracker polifonico a 3 voci reale su WebAudio con inviluppi ADSR a 4 bit, 8 preset SFX hardware ed export verso `SIDChiptuneTracker` (Python) e `music_player.asm` (ACME).
- **Visual Blocks (`BlocklyView`)**: composizione visuale a blocchi con anteprima doppia Python `c64lib` e ACME `engine.asm` e test immediato nel Monitor.

---

## 3. Importazione PNG in SpritePad & CharPad + Archivio `.c64studio.json`

- **Importa PNG in SpritePad**: carica qualsiasi file `.png` / `.webp` / `.gif`; `pngToC64.ts` lo ricampiona in pixel art nitido a `24×21` (Hi-Res) o `12×21` (Multicolor), mappa i colori sulla palette VIC-II Pepto e genera i 64 byte pronti per `SpriteAssetImporter`.
- **Importa PNG in CharPad**: carica uno spritesheet o tileset; viene suddiviso automaticamente in blocchi `8×8` fino a 16 glifi e aggiornato istantaneamente anche in **Screen & Map**.
- **Archivio Progetto (`.c64studio.json`) vs ZIP GitHub**:
  - **Salva `.c64studio.json`** (in *Panoramica*): esporta un singolo file leggero con tutti i tuoi sprite, charset, mappa 40×25, file custom ed appunti, re-importabile in qualsiasi momento con **Importa Progetto**.
  - **Esporta ZIP GitHub**: scarica l'intero repository pronto per il commit su GitHub.

---

## 4. Quale repository GitHub tenere e quale archiviare/eliminare

Con il merge tra `c64lib` e `C64GameEngine` hai oggi **un unico monorepo completo** che contiene sia la libreria Python `c64lib` sia l'engine ACME (`engine/`, `games/`) e lo Studio Web.

### Raccomandazione pratica

1. **Tieni `alby69/C64GameEngine` come repository principale unico**
   - È già il tuo repository storico di riferimento per l'engine e i giochi (`https://github.com/alby69/C64GameEngine`).
   - All'interno di `C64GameEngine` trovi già tutto: `src/c64lib/`, `engine/`, `games/`, `tests/`, `docs/`, `Dockerfile` e `.github/workflows/ci.yml`.
   - Mantieni un solo flusso CI (`python-and-e2e`, `studio-web-and-parity`, `docker`) e un solo eventuale GitHub Pages.

2. **Cosa fare dell'altro repository (es. `alby69/c64lib` separato, se presente)**
   - **Scelta consigliata — Archivia (Read-Only):** su GitHub vai su **Settings → General → Danger Zone → Archive this repository**, dopo aver aggiunto in cima al suo README un link verso `https://github.com/alby69/C64GameEngine`. Così non perdi lo storico dei commit né rompi eventuali link esterni.
   - **Alternativa — Elimina:** se il secondo repo era solo una bozza sperimentale o un clone temporaneo senza utenti/fork, una volta verificato che il codice qui è già stato pushato su `C64GameEngine`, puoi eliminarlo da **Settings → General → Danger Zone → Delete this repository**.

### Come sincronizzare questo progetto su `alby69/C64GameEngine`

Puoi usare direttamente il pulsante **GitHub** in chat di Google AI Studio (oppure **Esporta ZIP GitHub** dalla barra superiore dell'app e poi i comandi qui sotto):

```bash
# Se parti dallo ZIP scaricato dall'app:
unzip c64lib-github-repo.zip
cd c64lib
git init -b main
git add .
git commit -m "feat: C64GameEngine + c64lib Studio unificato (Fasi A-E)"
git remote add origin https://github.com/alby69/C64GameEngine.git
git push -u origin main
```

> **Nota di sicurezza:** verifica con `git status` prima del push che non ci siano file `.env` con segreti locali (`.gitignore` li esclude già automaticamente, lasciando solo `.env.example`).
