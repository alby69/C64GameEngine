# Mappa della memoria — C64 Game Engine

```
$0000 - $00FF   Pagina Zero
                 $02-$1F   riservata all'ENGINE (temporanei e puntatori)
                 $20-$7F   riservata ai GIOCHI (variabili di gioco)
                 $80-$FF   libera

$0400 - $07E7   Screen RAM (40x25 caratteri, 1000 byte)
$07F8 - $07FF   Puntatori ai dati degli 8 sprite hardware

$0801 - $080C   Stub BASIC "10 SYS 2064"
$0810 - $0812   Trampolino JMP verso il gioco
$0813 - $17FF   Codice dell'ENGINE (la libreria, linkata per prima)
$1800 - $1FFF   Codice del GIOCO (giochi standard es. Space Invaders)

$2000 - $2AFF   Dati grafici degli sprite (blocchi da 64 byte, da $2000)
$3000 - $345F   Charset UDG personalizzato ($D018=$1C, es. Frog/Donkey Kong tile 0-127)
$3000 - $9FFF   Codice/dati estesi del GIOCO (Asteroidi a $3000, Frog/Donkey Kong a $3800)

$C000 - $C10D   Buffer Sprite Multiplexer (24 sprite virtuali, se abilitato)
$C110 - $C13F   Tabelle split e scroll di raster_lanes.asm (16 bande)
$C140 - $C1DF   Buffer SoA di object_pool.asm (16 entita dinamiche, se abilitato)
$C200 - $C828   Buffer entita' e anelli corsie estesi (Asteroidi / Frog / F1)

$0300 - $0304   TEXT_CURSOR, TEXT_CPTR, TEXT_COLOR
$0305 - $0305   SPR_ALLOC        (bitmap delle allocazioni sprite)
$0306 - $0315   SPR_XTABLE, SPR_MSB (oppure IRQ_VEC_LO/HI $0314-$0315 con mux/lanes)
$0316 - $031D   SPR_FRAME        (blocchi grafici per slot)
$031E - $0322   INPUT_JOY, INPUT_PREV, INPUT_KEY, INPUT_KBDROW, SID_STATE
$0323 - $032A   MATH_RESULT, MATH_RAND
$0326 - $0334   SID_WAVE, SID_AD, SID_SR, SID_FREQ_LO, SID_FREQ_HI
$0335 - $033B   SID_TIMER, SID_KIND, MATH_*, VIC_LINE, INPUT_JOY1
$033C - $0353   KBD_COUNT, KBD_ROW, KBD_MATRIX (scansione multi-tasto)
$0354 - $0364   COLL_*_CACHE, VIC_SCROLL_*, MUS_*, TILE_* (collision, scroll, music, tilemap)
$0365 - $0369   RASTER_SPLITS_N, RASTER_SPLIT_IDX, RASTER_FRM, RASTER_BASE_CTRL2, RASTER_CHAR_BASE_HI
$036A - $0381   PAL/NTSC ($036A-$036B) e sequenziatore mus3 ($036C-$0381)
$0382 - $03A7   TCOLL_MAP ($0382), POOL_* ($0384), PPHYS_* ($0388), PPLY_* ($0390-$03A7)
$03A8 - $03AB   IRQ_CURRENT_LO/HI, IRQ_ACTIVE, IRQ_NEXT_LINE (arbitro IRQ raster)

$D000 - $D02E   Registri VIC-II
$D400 - $D41C   Registri SID
$D800 - $DBE7   Color RAM
$DC00 - $DC0F   CIA 1 (joystick e matrice tastiera)
```

## Perché questa divisione

| Regola | Motivo |
|---|---|
| L'engine usa **solo** `$02-$1F` e `$0300-$03AB` | Un gioco può usare `$20-$7F` senza conflitti, e due giochi non si pestano i piedi |
| Il gioco **non** scrive mai nei registri hardware | L'unico modo per parlare con l'hardware è l'API dell'engine: il gioco resta portabile |
| I dati sprite stanno in `$2000` | Indirizzo standard del VIC-II: il blocco 0 = `$2000/64` = `$80` |
| Il codice sta sotto `$2000` | Così i dati grafici non vengono sovrascritti dal codice |

## Mappa dei registri usati dall'engine

| Indirizzo | Registro | Uso |
|---|---|---|
| `$D000`-`$D02E` | VIC-II | sprite, raster, colori |
| `$D400`-`$D41C` | SID | le 3 voci, volume, inviluppi |
| `$DC00` | CIA 1 porta A | joystick porta 2 + righe della tastiera |
| `$DC01` | CIA 1 porta B | colonne della tastiera + joystick porta 1 |
| `$DC0E` | CIA 1 CRA | direzione della porta A (input/output) |
| `$DC0F` | CIA 1 CRB | direzione della porta B |

## Uso della zero page dell'engine

| Indirizzo | Simbolo | Ruolo |
|---|---|---|
| `$02`-`$05` | `ZP_TMP`, `ZP_TMP2`, `ZP_TMP3`, `ZP_TMP4` | Temporanei generici |
| `$06` | `ZP_MASK` | Maschera di bit corrente |
| `$07` | `ZP_COUNT` | Contatore |
| `$08` | `ZP_DELAY` | Timer del debounce |
| `$09`-`$0A` | `ZP_TMP_X`, `ZP_TMP_Y` | Temporanei |
| `$0B`-`$0C` | `ZP_TMP_LO`, `ZP_TMP_HI` | Temporanei 8/16 bit |
| `$0D`-`$0E` | `ZP_OFFSET`, `ZP_OFFSET_HI` | Offset a 16 bit |
| `$0F`-`$10` | `ZP_PTR` | Puntatore indiretto 16 bit |
| `$11`-`$12` | `ZP_PTR2` | Puntatore 2 16 bit (sorgente/argomento) |
| `$13`-`$14` | `ZP_PTR3` | Puntatore 3 16 bit (destinazione) |
| `$15`-`$19` | `ZP_KEY`, `ZP_MUL`, `ZP_MUL2`, `ZP_ROW`, `ZP_COL` | Utilità |
| `$1A`-`$1F` | `ZP_RESULT_LO/HI`, `ZP_RAND`, `ZP_ADSR`, `ZP_ARG`, `ZP_ARG2` | Utilità |

## Uso della zero page del gioco (Space Invaders)

| Indirizzo | Simbolo | Ruolo |
|---|---|---|
| `$20`-`$21` | `SI_STATE`, `SI_FRAME` | Stato della macchina a stati, contatore frame |
| `$22`-`$24` | `SI_PLAYER_X`, `SI_LIVES`, `SI_COOLDOWN` | Giocatore |
| `$25`-`$27` | `SI_BULLET_ON`, `SI_BULLET_X/Y` | Proiettile |
| `$28`-`$2A` | `SI_BOMB_ON`, `SI_BOMB_X/Y` | Bomba aliena |
| `$2B`-`$32` | `SI_SWARM_*`, `SI_ALIVE`, `SI_ANIM`, `SI_MARCH_NOTE` | Sciame |
| `$33`-`$36` | `SI_SCORE_LO/HI`, `SI_HI_LO/HI` | Punteggio BCD e record |
| `$37`-`$3C` | `SI_SLOT_PLAYER/BULLET/BOMB/SWARM1..3` | Slot sprite allocati |
| `$3D`-`$3F` | `SI_DIR`, `SI_TMP_X`, `SI_TMP_Y` | Temporanei del gioco |
