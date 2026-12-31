# Lezione 0 — Capire il Commodore 64 e i 5 layer

Prima di scrivere la prima riga di codice, dedichiamo 5 minuti a capire *che macchina* stiamo programmando. Il bello del Commodore 64 è che è piccolo e trasparente: non c'è nessun sistema operativo pesante tra il tuo codice e lo schermo.

## 1. Gli ingredienti del Commodore 64

Immagina il C64 come un piccolo teatro con quattro protagonisti che parlano attraverso una lavagna comune chiamata **memoria RAM** (64 KB, cioè indirizzi da `$0000` a `$FFFF`):

- **CPU MOS 6502 / 6510**: è il cervello. Esegue circa un milione di semplici operazioni al secondo (es. "copia questo numero", "somma 1", "salta se uguale a zero").
- **VIC-II (`$D000–$D02E`)**: è il pittore dello schermo. Legge i caratteri, i colori e gli **8 sprite hardware** 50 volte al secondo (standard PAL europeo).
- **SID (`$D400–$D418`)**: è il sintetizzatore musicale. Offre 3 voci indipendenti con onde quadre, triangolari, dente di sega, rumore e inviluppi ADSR.
- **CIA1 (`$DC00`) e CIA2 (`$DD00`)**: sono gli addetti alle comunicazioni esterne (joystick, tastiera, timer, banco video e lettore floppy 1541).

Ogni volta che scrivi un numero in un indirizzo come `$D020`, non stai salvando una variabile qualsiasi: stai **dando un ordine diretto al chip video** ("cambia subito il colore del bordo").

## 2. Come è divisa la memoria che useremo

Quando lanci un gioco con `RUN` su Commodore 64, succede una piccola magia:

1. Il file `.prg` viene caricato in RAM partendo da **`$0801`**.
2. I primi **12 byte** contengono un minuscolo programma BASIC (`10 SYS 2061` nei binari generati da `c64lib`; i giochi ACME in `games/` usano spesso `* = $0801` / `!basic` con `SYS 2064`).
3. Il BASIC salta automaticamente a **`$080D`** (`2061`, oppure `$0810` / `2064` nei giochi ACME) e cede il controllo al tuo codice macchina 6502! `parse_basic_sys_entry()` rileva entrambi automaticamente.

| Zona di memoria | Indirizzi | A cosa serve |
| :--- | :--- | :--- |
| **Zero Page** | `$0000–$00FF` | I 256 byte "super veloci" della CPU (ideali per variabili e puntatori) |
| **Stack** | `$0100–$01FF` | Area usata da `JSR`/`RTS` e `PHA`/`PLA` |
| **Screen RAM (Buffer A)** | `$0400–$07E7` | I 40×25 = **1.000 caratteri** visibili sullo schermo |
| **Puntatori Sprite** | `$07F8–$07FF` | Indicano dove si trova in memoria la forma dei tuoi 8 sprite |
| **Programma utente** | `$0801–$9FFF` | Lo stub BASIC `10 SYS 2061` seguito dal tuo gioco |
| **Screen RAM (Buffer B)** | `$2000–$23E7` | Secondo schermo nascosto usato dal Double Buffer |
| **RAM libera alta** | `$C000–$CFFF` | Tabelle sprite, nemici, proiettili, pickup, classifiche |
| **I/O Hardware** | `$D000–$DFFF` | Registri VIC-II, SID, **Color RAM (`$D800–$DBE7`)**, CIA1, CIA2 |

> **Perché la numerazione esadecimale (`$`)?** Sul 6502 si usa la base 16 perché 1 byte va sempre da `$00` (0) a `$FF` (255), e 2 byte (una Word) descrivono perfettamente ogni indirizzo da `$0000` a `$FFFF` (65.535).

## 3. Perché `c64lib` ha 5 layer incrementali

Scrivere un gioco intero spostando singoli byte è faticoso. `c64lib` risolve il problema impilando **5 livelli di astrazione**: ogni livello poggia **solo** su quello sotto.

```text
Layer 4: engine      -> gioco completo, stati, 24 nemici, proiettili, High Score
Layer 3: storage     -> asset PNG/JSON, RLE, mappe Tiled, floppy .d64, cartucce .crt
Layer 2: subsystems  -> double buffer, scrolling fluido, SID tracker, raster IRQ
Layer 1: hardware    -> nomi leggibili per VIC-II, SID, CIA1/2, Joystick, Zero Page
Layer 0: core        -> Byte/Word, istruzioni 6502, IfBlock, assembler, emulatore
```

Puoi usare solo ciò che ti serve:
- Se vuoi imparare come funziona il processore, parti dal **Layer 0**.
- Se vuoi creare subito un gioco in Python, puoi usare il **Layer 4** sapendo però esattamente cosa genera sotto il cofano.
- Se invece vuoi studiare o estendere codice **Assembly ACME nativo**, il repository include anche **`engine/`** (21 moduli condivisi definiti in `engine/modules.tsv`) e **8 giochi completi** in `games/`.

## 4. Mappa della Zero Page e della RAM alta di `c64lib`

Per evitare che due componenti sovrascrivano lo stesso indirizzo per sbaglio, `c64lib` assegna indirizzi fissi e documentati:

| Indirizzo | Costante | Ruolo |
| :--- | :--- | :--- |
| `$009B` | `USER_ZP_TMP_SWAP` | Variabile temporanea swap in `SpriteMultiplexerManager` |
| `$009C` | `USER_ZP_TMP_AI` | Distanza temporanea `|dx|` in `EnemyAIManager` |
| `$009D` | `USER_ZP_TMP_COL_X` | Colonna tile temporanea (collisioni 2D) |
| `$009E` | `USER_ZP_TMP_COL_Y` | Riga tile temporanea (collisioni 2D) |
| `$009F` | `USER_ZP_TMP_RLE` | Contatore ripetizioni in `RLEDecompressor6502` |
| `$00A1` | `USER_ZP_TMP_COL_LO` | Puntatore Screen RAM (byte basso) per `row * 40 + col` |
| `$00A2` | `USER_ZP_TMP_COL_HI` | Puntatore Screen RAM (byte alto) per `row * 40 + col` |
| `$00A3–$00A4` | `USER_ZP_DISK_LO/HI` | Puntatore RAM disco (`FastloaderManager` / `HighScoreSaveManager`) |
| `$00A5–$00F2` | *(libero)* | Riservato a **`ZeroPageAllocator`** per le tue variabili |
| `$00F3` | `USER_ZP_F3` | Slot attivo (0–2) in `HighScoreNameEntryScreen` |
| `$00F4–$00F5` | `USER_ZP_F4/F5` | Settore X/Y corrente in `MultiLevelMapStreamer` |
| `$00F6` | `USER_ZP_F6` | Indice ciclo colori in `ColorRAMAnimationManager` |
| `$00F7` | `USER_ZP_F7` | Buffer video attivo (`0=$0400`, `1=$2000`) |
| `$00F8–$00F9` | `USER_ZP_F8/F9` | Fine Scroll Y e X (0–7 pixel) |
| `$00FA` | `USER_ZP_FA` | Passo corrente melodia SID (Raster IRQ) |
| `$00FB` | `USER_ZP_FB` | Punteggio in formato BCD |
| `$00FC` | `USER_ZP_FC` | Vite residue |
| `$00FD` | `USER_ZP_FD` | Contatore frame tick dell'IRQ SID |
| `$00FE` | `USER_ZP_FE` | Stato di gioco (`0=TITLE`, `1=PLAYING`, `2=GAMEOVER`, `3=NAME_ENTRY`) |

Le tabelle dell'engine nella RAM alta occupano:
- `$C100–$C1BF`: **Sprite Multiplexer** (Y, X, pointer, colore, MSB X per 24 sprite) e stati IA (`$C180–$C19F`).
- `$C200–$C23F`: **Bullet Pool** (16 proiettili).
- `$C300–$C33F`: **Item Pickup Pool** (16 collezionabili).
- `$C400–$C43F`: **High Score Table** (64 byte persistenti in `HIGHSCORE.DAT`).
- `$C440–$C442`: buffer delle 3 iniziali inserite con il joystick.

## Punto di controllo

Adesso hai la mappa mentale completa della macchina. Nella prossima lezione scriverai il tuo **primo programma 6502 vero**, lo compilerai in `.prg` e lo vedrai girare nell'emulatore integrato!

-> Prosegui con la [Lezione 1 — Pensare in 6502](01-layer0-core-6502.md).
