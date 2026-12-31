# Appendice C — Lavorare senza installare nulla con Docker

Se non vuoi installare Python, `pytest`, `ruff`, `acme`, `cc65` o Node.js direttamente sul tuo computer, **Docker** ti offre un ambiente identico e pronto all'uso con un solo comando.

## 1. Quali ambienti contiene il `Dockerfile`

Tutti i container girano con utente **non-root** (`c64`, UID/GID `1000`, oppure `nginxinc/nginx-unprivileged` su porta `8080`):

| Stage | Cosa include | A cosa ti serve |
| :--- | :--- | :--- |
| `python-base` | `python:3.12-slim` e utente `c64` | Base leggera condivisa |
| `dev` | `c64lib` editabile, `engine/`, `games/`, `tests/` + `pytest`, `pytest-cov`, `ruff` | Eseguire tutti i 32 test (incluso `GameAPI`) e controlli stile |
| `toolchain` | Tutto `dev` + cross-assembler **`acme`** e **`cc65`** | Compilare anche verso assembler esterni |
| `web-builder` → `web` | App React + Vite (con `engine/`, `games/` e `public/pyodide-worker.mjs`) servita via Nginx sulla porta `8080` | Avviare C64GameEngine Studio offline nel browser |
| `vice` *(opzionale)* | VICE (`x64sc`) + `xvfb` + **noVNC** sulla porta `6080` | Provare i giochi nel browser con le tue ROM |

## 2. I comandi quotidiani

```bash
# 1. Compila la demo completa (PRG, CRT, D64 e sorgenti ASM in ./dist)
docker compose run --rm build

# 2. Esegui tutti i 32 test Python con coverage
docker compose run --rm test

# 3. Solo i test E2E su Mini6502Emulator e GameAPI
docker compose run --rm test pytest -v tests/test_e2e_6502.py tests/test_game_api_and_engine.py

# 4. Controlla la qualità del codice Python con ruff
docker compose run --rm lint

# 5. Apri un terminale interattivo con python, acme e ca65
docker compose --profile tools run --rm shell

# 6. Avvia la workbench web su http://localhost:8080
docker compose --profile web up --build web
```

Con GNU `make` hai anche gli alias brevi: `make build`, `make test`, `make e2e`, `make lint`, `make shell`, `make web`, `make vice` e `make clean`.

## 3. Eseguire un singolo capitolo o esempio del corso

Dopo aver salvato uno script del tutorial (ad esempio `star_runner.py`), puoi eseguirlo dentro il container:

```bash
docker compose run --rm build python examples/01_hello_border.py
docker compose run --rm build python examples/02_raster_audio.py
docker compose run --rm build python examples/03_rle_d64_export.py
docker compose run --rm build python examples/04_full_game_v32.py
```

I sorgenti sono montati in sola lettura (`:ro`), mentre la cartella `./dist` è montata in scrittura: troverai subito i tuoi file `.prg`, `.crt` e `.d64` sul computer host.

## 4. Provare i file su VICE (in locale o via browser con noVNC)

Le ROM originali del Commodore 64 non sono distribuite in Debian `main`. Hai due opzioni:

```bash
# Opzione A: VICE installato sul tuo computer
x64sc -autostart dist/game-v32.prg
x64sc -cartcrt dist/game-v32.crt
x64sc -autostart dist/game-v32.d64

# Opzione B: Docker + noVNC (copia prima le tue ROM in ./roms: kernal, basic, chargen)
docker compose --profile vice up --build vice
# Poi apri http://localhost:6080/vnc.html
```

## 5. Nota sui permessi Linux e sulla sicurezza

- Su Linux il container usa UID/GID `1000`. Se il tuo utente ha un UID diverso, crea prima `mkdir -p dist` oppure aggiungi `--user "$(id -u):$(id -g)"` al comando `docker compose run`.
- Il file `.dockerignore` esclude automaticamente `.env*` (eccetto `.env.example`), `node_modules/`, `.venv/`, cache e binari generati localmente.

> **Ritorna all'indice:** [Corso c64lib — Da zero al tuo primo gioco C64](index.md).
