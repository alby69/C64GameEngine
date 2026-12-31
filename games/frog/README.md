# Frog (C64 Game Engine)

Gioco arcade stile *Frogger* per Commodore 64 costruito interamente sopra la libreria riutilizzabile `engine/`.

## Architettura e moduli riutilizzati

- `engine/raster_lanes.asm`: sequenziatore IRQ a 11 bande per scorrimento fine `$D016` indipendente su ognuna delle 9 corsie (5 fiume + 4 strada), mantenendo fermi HUD, sponde e tane grazie al mascheramento a 38 colonne (`vic_set_cols_38`).
- `engine/vic_driver.asm`: attivazione charset custom UDG a `$3000` (`vic_set_charset_3000`), modalita' multicolore testo (`vic_set_bg_multicolor`) e aggiornamento dinamico dei tile tartarughe (`vic_set_char_bitmap`).
- `engine/tilemap.asm`: rendering schermata titolo `TITOLO` 40x25 (`tilemap_draw_screen`), copie di righe dagli anelli corsia (`tilemap_copy_row`), riempimento sponde (`tilemap_fill_row`) e barra timer (`tilemap_plot`).
- `engine/sprite_mgr.asm`: gestione hardware dello sprite 0 con 12 fotogrammi 24x21 (`$2000`, blocchi `$80-$8B`).
- `engine/text.asm` & `engine/sid_driver.asm` & `engine/input.asm`: punteggio/hi-score BCD a 6 cifre (`text_print_bcd6`), effetti sonori SID e controllo con joystick porte 1/2 o `W A S D` + `P` pausa + `Spazio` avvio.

## Struttura file

- `frog_config.inc` – costanti, Zero Page `$20-$5F` e buffer RAM `$C200-$C828`
- `frog_sprites.asm` – 12 sprite rana (`$2000`)
- `frog_charset.asm` – font testuale `0-63` + 64 tessere UDG multicolore `64-127` (`$3000`) + animazione tartarughe
- `frog_screens.asm` – schermata `TITOLO` (40x25) e mappa delle 9 corsie (40x9)
- `frog_hud.asm` – HUD, barra timer, sponde/tane, punteggio BCD e Game Over
- `frog_main.asm` – entry point `$0801/$0810` e macchina a stati finiti
