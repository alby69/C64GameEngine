# API Reference — C64 Game Engine

L'engine è una libreria in Assembly 6502 per il Commodore 64.
Ogni modulo espone solo routine di basso livello: **il motore non sa nulla del gioco**.

```asm
; Includere la libreria (una sola volta, all'inizio del file principale)
!src "engine.asm"
```

> **Nota ACME**: ogni file può essere incluso **una sola volta** e i *label locali*
> (`.nome`) devono essere univoci in tutto il programma.

---

## c64hw.inc — Costanti hardware

Nessuna routine: solo indirizzi di registri, indici di memoria e colori.

| Simbolo | Valore | Descrizione |
|---|---|---|
| `VIC_SPR0_X` … `VIC_SPR7_Y` | `$D000`–`$D00F` | Coordinate degli 8 sprite |
| `VIC_SPR_X_MSB` | `$D010` | 9° bit delle coordinate X |
| `VIC_RASTER` | `$D012` | Linea di raster corrente |
| `VIC_SPR_ENA` | `$D015` | Abilitazione degli sprite |
| `VIC_SPR_COLL_S` / `_B` | `$D01E` / `$D01F` | Collisioni hardware |
| `VIC_BORDER_COL`, `VIC_BG_COL0..3` | `$D020`–`$D024` | Colori bordo e sfondo |
| `VIC_SPR0_COL` … `VIC_SPR7_COL` | `$D027`–`$D02E` | Colori individuali degli sprite |
| `SID_V1_*` … `SID_V3_*` | `$D400`–`$D414` | Registri delle 3 voci del SID |
| `SID_VOL_CTRL` | `$D418` | Volume master |
| `SID_WAVE_TRI/SAW/PULSE/NOISE/GATE` | `$10/$20/$40/$80/$01` | Forme d'onda |
| `CIA1_PORT_A` / `CIA1_PORT_B` | `$DC00` / `$DC01` | Porte della CIA 1 |
| `JOY_UP/DOWN/LEFT/RIGHT/FIRE` | `$01/$02/$04/$08/$10` | Maschere joystick (logica invertita) |
| `SCREEN_RAM` / `COLOR_RAM` | `$0400` / `$D800` | RAM schermo e colori |
| `SPRITE_PTR_BASE` | `$07F8` | Puntatori ai dati degli sprite |
| `COLOR_BLACK` … `COLOR_LIGHTGREY` | `0`–`15` | I 16 colori del C64 |

---

## vic_driver.asm — Video

| Routine | Input | Output / Effetto |
|---|---|---|
| `vic_init` | — | Configura VIC-II, disabilita interrupt, spegne sprite, pulisce lo schermo |
| `vic_set_border` | A = colore | Imposta il colore del bordo |
| `vic_set_bg` | A = colore | Imposta il colore dello sfondo |
| `vic_clear_screen` | — | Riempie Screen RAM di spazi e Color RAM di bianco |
| `vic_wait_raster` | — | Attende la linea raster configurata (sincronizzazione) |
| `vic_set_raster_line` | A = linea (0-255) | Cambia la linea di sincronizzazione |
| `vic_get_raster` | — | A = linea di raster corrente |
| `vic_enable_raster_irq` | A = linea (0-255) | Abilita interrupt raster del VIC-II (bit 0 di `$D01A`) |
| `vic_set_next_raster` | A = linea (0-255) | Imposta la prossima linea di raster da servire |
| `vic_ack_raster_irq` | — | Conferma l'interrupt raster leggendo/scrivendo `$D019` |
| `vic_set_scroll_x` | A = fine scroll (0-7) | Scroll orizzontale hardware su `$D016` bit 0-2 (aggiorna `VIC_SCROLL_X`) |
| `vic_set_scroll_y` | A = fine scroll (0-7) | Scroll verticale hardware su `$D011` bit 0-2 (aggiorna `VIC_SCROLL_Y`) |
| `vic_set_scroll_borders` | A = flag (0=40x25, !=0=38x24) | Maschera colonne/righe laterali per scroll pulito |
| `vic_set_charset_3000` | — | Sposta i puntatori caratteri VIC-II a `$3000` (`$D018 = $1C`) |
| `vic_set_bg_multicolor` | A = BG1, X = BG2, Y = 0/1 | Attiva modalita caratteri multicolore (`$D016` bit 4) e colori `$D022`/`$D023` |
| `vic_set_cols_38` | A = 1 (38 col) / 0 (40 col) | Maschera colonne laterali su `$D016` preservando scroll e multicolore |
| `vic_set_char_bitmap` | A = char ID, `ZP_SRC` = 8B bitmap | Copia 8 byte UDG nel charset puntato da `RASTER_CHAR_BASE_HI` (`$3000`) |

```asm
    jsr vic_init
    lda #COLOR_BLACK
    jsr vic_set_bg
    ; ... logica di gioco ...
    jsr vic_wait_raster      ; una volta per frame
```

---

## sid_driver.asm — Audio

Le tre voci del SID sono trattate come risorse indipendenti.
La frequenza si imposta in 16 bit (`X` = byte basso, `Y` = byte alto).

| Routine | Input | Output / Effetto |
|---|---|---|
| `sid_init` | — | Azzera il chip, volume massimo, timer puliti |
| `sid_mute` | — | Spegne subito tutte le voci |
| `sid_set_volume` | A = 0-15 | Volume master |
| `sid_set_wave` | A = voce, X = maschera `SID_WAVE_*` | Forma d'onda della voce |
| `sid_set_adsr` | A = voce, X = AD, Y = SR | Inviluppo della voce |
| `sid_play_note` | A = voce, X = freq lo, Y = freq hi | Suona la nota con wave/ADSR impostati |
| `sid_stop_voice` | A = voce | Spegne una sola voce |
| `sid_play_sfx` | A = `SID_SFX_*` | Effetto predefinito (`LASER`, `EXPLOSION`, `UFO`, `BLIP`, `THRUST`, `HYPERSPACE`, `BEAT_LO`, `BEAT_HI`) |
| `sid_tick` | — | Da chiamare una volta per frame: gestisce sweep e durata degli effetti |

```asm
    lda #$01                ; voce 1
    ldx #SID_WAVE_SAW
    jsr sid_set_wave
    lda #$01
    ldx #$06                ; AD
    ldy #$02                ; SR
    jsr sid_set_adsr
    lda #$01                ; voce 1
    ldx $70                 ; frequenza bassa
    ldy $04                 ; frequenza alta
    jsr sid_play_note
```

---

## sprite_mgr.asm — Sprite

| Routine | Input | Output / Effetto |
|---|---|---|
| `sprite_init` | — | Modalità hires 24x21, tutti gli sprite liberi e nascosti |
| `sprite_alloc` | — | A = slot libero (0-7) oppure `$FF` se sono pieni |
| `sprite_free` | A = slot | Libera lo slot |
| `sprite_move` | A = slot, X = x, Y = y | Posiziona lo sprite |
| `sprite_set_msb` | A = slot, X = 0/1 | 9° bit della X (per X > 255) |
| `sprite_get_x` | A = slot | X = coordinata X memorizzata |
| `sprite_enable` / `sprite_disable` | A = slot | Mostra / nasconde lo sprite |
| `sprite_set_color` | A = slot, X = colore | Colore dello sprite |
| `sprite_set_frame` | A = slot, X = blocco | Immagine: blocco = indirizzo dati / 64 |
| `sprite_set_mcolor` | A = slot, X = 0/1 | Attiva o disattiva la modalita multicolor (`$D01C`) per lo slot |
| `sprite_set_mcol_palette` | A = BG1 (`$D025`), X = BG2 (`$D026`) | Imposta i due colori multicolore condivisi degli sprite |
| `sprite_hide_all` | — | Nasconde tutti gli sprite |

```asm
    jsr sprite_alloc         ; A = slot
    sta my_slot
    lda my_slot
    ldx #SI_BLOCK_PLAYER    ; blocco grafico
    jsr sprite_set_frame
    lda my_slot
    ldx #COLOR_LIGHTGREEN
    jsr sprite_set_color
    lda my_slot
    ldx #160                ; X
    ldy #228                ; Y
    jsr sprite_move
    lda my_slot
    jsr sprite_enable
```

---

## sprite_mux.asm — Sprite Multiplexer (24 Sprite Virtuali)

Modulo opzionale abilitato definendo `ENGINE_USE_SPRITE_MUX = 1` prima di `!src "engine.asm"`.
Usa i 4 KB liberi `$C000-$C10D` per ordinare fino a 24 sprite virtuali per coordinata Y e riassegnare gli 8 slot hardware del VIC-II via interrupt raster.

| Routine | Input | Output / Effetto |
|---|---|---|
| `mux_init` | — | Azzera i buffer `$C000`, aggancia `mux_irq_handler` su `$0314/$0315` e attiva IRQ raster |
| `mux_begin_frame` | — | Azzera la coda virtuale del frame (`MUX_VCOUNT = 0`) |
| `mux_add_sprite` | `A` = blk, `Y` = col, `ZP_TMP_X/HI`, `ZP_TMP_Y` | Accoda uno sprite virtuale (fino a `MUX_MAX = 24`) |
| `mux_publish` | — | Ordina gli sprite per Y e pubblica atomicamente all'IRQ (`MUX_LOCK`/`MUX_PH`) |
| `mux_irq_handler` | (IRQ) | Incrementa `MUX_FRM`, carica i primi 8 sprite e schedula i split successivi |

---

## raster_lanes.asm — Scrolling Fine Multi-Banda (Opzionale)

Modulo opzionale abilitato definendo `ENGINE_USE_RASTER_LANES = 1` prima di `!src "engine.asm"`.
Usa `$C110-$C13F` e `$0365-$0369` per variare `$D016` fino a 16 bande raster indipendenti (es. corsie stile Frogger).

| Routine | Input | Output / Effetto |
|---|---|---|
| `raster_lanes_setup` | A = bande (1-16), X = base `$D016`, `ZP_SRC` = linee, `ZP_DST` = mappa | Configura linee di split raster e mappatura logica delle corsie (`$FF` = fissa) |
| `raster_lanes_init` | — | Azzera gli offset fine, aggancia `raster_lanes_irq` su `$0314/$0315` e avvia banda 0 |
| `raster_lanes_set_scroll` | A = corsia (0-15), X = scroll (0-7) | Aggiorna in RAM lo scroll fine della corsia senza toccare l'IRQ |
| `raster_lanes_reset_scroll` | — | Riporta a 0 lo scroll fine di tutte le 16 corsie |
| `raster_lanes_wait_frame` | — | Attende l'incremento di `RASTER_FRM` allo split 0 |

---

## tilemap.asm — Mappe & Schermate (Opzionale)

Abilitato definendo `ENGINE_USE_TILEMAP = 1` prima di `!src "engine.asm"`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `tilemap_draw_screen` | `ZP_SRC` = chars, `ZP_DST` = colors | Copia 1000 byte in Screen RAM (`$0400`) e Color RAM (`$D800`) |
| `tilemap_unpack_rle` | `ZP_SRC` = stream, `ZP_DST` = out | Decomprime flusso RLE (`$FE count val`, terminato da `$FF`) |
| `tilemap_set_lookup` | `ZP_SRC` = lookup char, `ZP_DST` = col | Imposta le tabelle tile usate da `tilemap_render_grid` |
| `tilemap_render_grid` | `ZP_PTR` = indici, A = W, X = H | Disegna una griglia A×X di tile ID in `$0400`/`$D800` |
| `tilemap_fill_row` | A = riga (0-24), X = char, Y = col | Riempie una riga di 40 colonne in Screen RAM e Color RAM |
| `tilemap_copy_row` | A = riga (0-24), `ZP_SRC` = buf | Copia 40 byte da `(ZP_SRC)` alla riga indicata in Screen RAM |
| `tilemap_plot` | A = char, X = col, Y = riga, `ZP_ARG` = col | Scrive una singola cella `(X, Y)` in Screen RAM e Color RAM |

---

## collision.asm — Hitbox & Registri VIC-II (Opzionale)

Abilitato definendo `ENGINE_USE_COLLISION = 1` prima di `!src "engine.asm"`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `coll_poll_hw` | — | Legge e mette in cache `$D01E`/`$D01F` in `COLL_SPR_CACHE`/`COLL_BG_CACHE` |
| `coll_sprite_hit` | A = slot (0-7) | A != 0 se lo sprite indicato risulta in collisione nell'ultimo poll |
| `coll_bg_hit` | A = slot (0-7) | A != 0 se lo sprite ha toccato sfondo caratteri nell'ultimo poll |
| `coll_check_aabb` | `ZP_TMP_X/Y`, `ZP_ARG/ARG2`, `ZP_TMP/TMP2` | A = 1 se la distanza `|dx| <= w` e `|dy| <= h` |
| `coll_check_toroidal` | `ZP_TMP_X/Y`, `ZP_ARG/ARG2`, `ZP_TMP/TMP2` | A = 1 con distanza minima su schermo toroidale 8-bit |

---

## music_player.asm — Sequenziatore 50 Hz (Opzionale)

Abilitato definendo `ENGINE_USE_MUSIC = 1` prima di `!src "engine.asm"`. Usa la Voce 2 (`$D40E`) lasciando le Voci 0 e 1 disponibili per `sid_play_sfx`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `mus_init` | — | Azzera i puntatori e ferma la Voce 2 |
| `mus_start` | A = hi, X = lo, Y = velocita, `ZP_TMP` = wave | Avvia una sequenza di terzine `(freq_lo, freq_hi, dur)` terminata da `$FF` |
| `mus_stop` | — | Ferma il sequenziatore e spegne la Voce 2 |
| `mus_tick` | — | Avanza timer e suona le note (chiamare una volta per frame) |

---

## tile_collision_ext.asm — Collisioni Mappa Attributi (Opzionale)

Abilitato definendo `ENGINE_USE_TILE_COLLISION_EXT = 1` prima di `!src "engine.asm"`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `tcoll_set_map` | `ZP_SRC` = ptr mappa 40x25 (1000B) | Registra la mappa attributi secondaria (`$00`=vuoto, `$01`=solido, `$02`=scala, `$03`=scala rotta) |
| `tcoll_get_tile_rc` | X = col (0-39), Y = riga (0-24) | `A` = attributo della cella (preserva `ZP_TMP_X/HI/Y`) |
| `check_tile_below` | `ZP_TMP_X/HI`, `ZP_TMP_Y` | `A` = attributo, `X/Y` = col/riga, `C = 1` se `TCOLL_SOLID` |
| `check_tile_ladder` | `ZP_TMP_X/HI`, `ZP_TMP_Y` | `A` = 1 scala, 2 scala rotta, 0 altro; `ZP_RESULT_LO/HI` = X centro |
| `check_aabb_pool` | `ZP_TMP_X/HI/Y`, `ZP_ARG`=halfW, `ZP_ARG2`=halfH | `A` = indice slot pool in collisione o `$FF` |

---

## object_pool.asm — Pool Entita Dinamiche (Opzionale)

Abilitato definendo `ENGINE_USE_OBJECT_POOL = 1` prima di `!src "engine.asm"`. Gestisce fino a 16 entita in `$C140-$C1DF`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `pool_init` | A = capacita (1-16) | Azzera i 16 slot SoA e resetta la callback |
| `pool_spawn` | A = blk, Y = col, `ZP_TMP_X/HI/Y`, `ZP_ARG`=tipo, `ZP_ARG2`=vx | `A/X` = slot allocato o `$FF` |
| `pool_despawn` | X = slot (0-15) | Disattiva lo slot |
| `pool_set_updater` | A = `<cb`, X = `>cb` | Imposta la routine di update (chiamata con `X = slot`) |
| `pool_update_all` | — | Invoca la callback per ogni slot attivo |
| `pool_draw_all` | — | Accoda tutti gli slot attivi a `mux_add_sprite` |

---

## platformer_physics.asm — Fisica Piattaforme & Pendenze (Opzionale)

Abilitato definendo `ENGINE_USE_PLATFORMER_PHYSICS = 1` prima di `!src "engine.asm"`. Richiede `ENGINE_USE_TILE_COLLISION_EXT = 1` e `ENGINE_USE_OBJECT_POOL = 1`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `pphys_init` | — | Imposta gravita=1, max_fall=4, ladder_prob=`$40`, probe_dx=12 |
| `pphys_apply_gravity` | A = VY con segno | A = nuovo VY clampato a `PPHYS_MAX_FALL` |
| `pphys_step_pool_entity` | X = slot pool | Applica VX 9-bit, segue gradini di travi (1-2 px) e gravita |
| `pphys_try_ladder_down` | X = slot pool | A = 1 se inizia discesa su scala normale (`math_rand < PPHYS_LADDER_PROB`) |

---

## platformer_player.asm — FSM Giocatore Platformer (Opzionale)

Abilitato definendo `ENGINE_USE_PLATFORMER_PLAYER = 1` prima di `!src "engine.asm"`.

| Routine | Input | Output / Effetto |
|---|---|---|
| `pply_init` | `ZP_TMP_X/HI/Y`, A = base blk, X = col, Y = slot/`$FF` | Inizializza stato IDLE, velocita e parametri salto |
| `pply_update` | — | Legge `input.asm`, aggiorna `IDLE`/`WALK`/`CLIMB`/`JUMP` e scale |
| `pply_draw` | — | Seleziona il frame animato (+0..+7) e disegna via `sprite_mux` o `sprite_mgr` |

---

## input.asm — Joystick e tastiera

| Routine | Input | Output |
|---|---|---|
| `input_init` | — | Configura la CIA 1 in ingresso |
| `input_read_joy` | A = porta (0 = porta 1, 1 = porta 2) | A = stato grezzo, salvato in `INPUT_JOY` |
| `input_read_joy_any` | — | Combina porte 1 e 2 (`CIA1_PORT_A & CIA1_PORT_B`) in `INPUT_JOY` |
| `input_read_kbd` | — | A = codice PETSCII del tasto premuto; aggiorna anche `KBD_MATRIX` (8 byte) |
| `input_is_pressed` | A = maschera | A = maschera dei tasti **premuti** (0 = nessuno) |
| `input_key_pressed` | A = codice tasto | A = 1 se quel tasto è premuto |
| `input_key_matrix` | A = riga (0-7), X = maschera colonna | A != 0 se quel tasto è premuto (supporto multi-tasto simultaneo) |
| `input_debounce` | A = maschera, X = ritardo | A = 1 solo al **nuovo** evento (edge detection) |

> I pin del joystick sono attivi a massa: nel valore grezzo il bit di un tasto
> premuto è **0**. `input_is_pressed` gestisce l'inversione: restituisce 1 per i
> tasti effettivamente premuti.

```asm
    lda #$01
    jsr input_read_joy
    lda #JOY_LEFT
    jsr input_is_pressed
    beq .not_left
```

---

## text.asm — Testo PETSCII

| Routine | Input | Output |
|---|---|---|
| `text_init` | — | Cursore a (0,0), colore bianco |
| `text_gotoxy` | A = riga (0-24), X = colonna (0-39) | Sposta il cursore |
| `text_print` | A = ptr alto, X = ptr basso | Stampa una stringa (terminata da 0) |
| `text_print_at` | A = ptr alto, X = ptr basso | Stampa a `ZP_ROW`/`ZP_COL` |
| `text_putc` | A = codice schermo | Scrive un carattere e avanza |
| `text_print_bcd` | A = byte basso, X = byte alto | Stampa 4 cifre BCD |
| `text_print_bcd6` | A = hi, X = mid, Y = lo | Stampa 6 cifre BCD (`000000`-`999999`) |
| `text_print_dec` | A = 0-255 | Stampa 3 cifre decimali |
| `text_print_digit` | A = 0-15 | Stampa una cifra |
| `text_clear_area` | A = riga, X = colonna, Y = lunghezza | Cancella Y caratteri |
| `text_set_color` | A = colore | Colore dei caratteri successivi |

Le stringhe sono scritte in **minuscolo** con `!scr`: ACME le converte nei
codici schermo (`$01`-`$1A`), che sullo schermo appaiono maiuscole.

```asm
si_str_title:
    !scr "commodore 64 space invaders", 0

    lda #5                  ; riga
    ldx #0                  ; colonna
    jsr text_gotoxy
    lda #>si_str_title
    ldx #<si_str_title
    jsr text_print
```

---

## math.asm — Utility

| Routine | Input | Output |
|---|---|---|
| `math_mul8` | A = multiplicando, X = moltiplicatore | `MATH_RESULT` (16 bit) |
| `math_div8` | A = dividendo, X = divisore | A = quoziente, resto in `MATH_REM_L` |
| `math_rand` | — | A = byte pseudo-casuale (xorshift a 8 bit) |
| `math_abs` | A = valore | A = valore assoluto |
| `math_abs16` | `MATH_RESULT` (16 bit signed) | Converte `MATH_RESULT` nel valore assoluto |
| `math_clamp` | A = valore, X = min, Y = max | A = valore limitato |
| `math_dir32_x` / `_y` | A = angolo (0-31) | A = componente con segno scala 12 (`math_tbl_dx32`/`dy32`) |

---

## Regole d'uso dell'engine

1. **Il motore non conosce il gioco**: nessun riferimento a punteggi, sprite,
   suoni o regole specifiche.
2. **Zero page dell'engine**: `$02`-`$1F`. **Zero page del gioco**: `$20`-`$7F`.
3. **Variabili assolute dell'engine**: `$0300`-`$03A7`.
4. Un gioco include `engine.asm` **una sola volta**.
5. Ogni routine dell'engine fa **una sola cosa** (KISS) e non chiama il gioco.
