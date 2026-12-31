# Guida 09 — Studio IDE, Asset PNG, Archivio Progetto & Gestione GitHub

Questa guida spiega come usare tutte le funzioni integrate di **C64GameEngine Studio** (Fasi A–E) e come organizzare in modo pulito i tuoi repository su **GitHub**.

---

## 1. Compilazione Ibrida nell'IDE Python (`Auto / Server / Pyodide`)

Nell'IDE Python hai tre modalità selezionabili dalla barra in alto:

| Modalità | Come funziona | Quando usarla |
| :--- | :--- | :--- |
| **Auto (Ibrido)** *(Consigliata)* | Usa `/api/compile` (Python nativo su server locale) se attivo; se offline (es. GitHub Pages), passa automaticamente a **Pyodide WASM**. | Sempre |
| **Server** | Usa esclusivamente Python 3 locale / Docker via `server.ts`. | Sviluppo locale ad alta velocità |
| **Pyodide Browser** | Carica Python 3.12 WebAssembly + i 29 file `src/c64lib/**/*.py` direttamente nel Web Worker del browser. | Ambienti statici senza backend |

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

## 4. Gestione del repository GitHub (`alby69/C64GameEngine`)

Con il merge tra `c64lib` e `C64GameEngine` tutto vive oggi in **un unico monorepo** (`https://github.com/alby69/C64GameEngine`) che contiene la libreria Python `src/c64lib/`, l'engine ACME (`engine/`, `games/`), i test, Docker e C64GameEngine Studio.

### Regole importanti sui file tracciati (`.gitignore`)

- `.gitignore` (e `.dockerignore`) ignorano solo i **binari compilati** (`dist/`, `build/`, `*.prg`, `*.d64`, `*.crt`) e le dipendenze/cache (`node_modules/`, `.venv/`, `__pycache__/`).
- I sorgenti Assembly **`*.asm`** in `engine/` e `games/` **non vanno mai messi in `.gitignore`**, altrimenti `engine/engine.asm`, `engine/irq.asm` e i giochi sparirebbero alla sincronizzazione.

### Come mantenere sincronizzato `alby69/C64GameEngine`

1. **Un solo repository attivo su GitHub**: mantieni `alby69/C64GameEngine` come repository principale unico (archivia o rimuovi eventuali vecchi repo duplicati `c64lib` dopo aver verificato che `main` su `C64GameEngine` sia aggiornato).
2. **Aggiornare `alby69/C64GameEngine` tramite Git (consigliato quando il repo esiste già)**:
   Scarica lo ZIP dalla barra superiore dell'app (**ZIP GitHub**) o da AI Studio e aggiorna il clone locale del repository esistente:

```bash
git clone https://github.com/alby69/C64GameEngine.git
cd C64GameEngine
# Copia o estrai i file aggiornati dello ZIP dentro questa cartella, poi:
git status
git add .
git commit -m "chore: aggiorna C64GameEngine + Studio unificato"
git push origin main
```

3. **Se invece crei un repository nuovo**: usa il pannello GitHub di AI Studio o inizializza localmente con `git init -b main` e `git remote add origin https://github.com/alby69/C64GameEngine.git`.

> **Nota di sicurezza:** verifica sempre con `git status` prima del push che non ci siano file `.env` con segreti locali (`.gitignore` li esclude automaticamente lasciando solo `.env.example`).
