# F1 2026 (`C64 Game Engine`)

Gioco di Formula 1 in prospettiva per Commodore 64 con tutti i 24 circuiti, 11 scuderie e 22 piloti della stagione 2026, costruito sopra `C64GameEngine` rispettando i principi **KISS / Unix / DRY**.

## Moduli dell'Engine Riutilizzati & Nuove Estensioni
- **`vic_driver.asm`**: `vic_init`, `vic_wait_raster`, `vic_detect_tv_system` / `vic_get_tv_fps` (adattamento automatico PAL 50 Hz / NTSC 60 Hz).
- **`tilemap.asm`**: `tilemap_draw_screen` (titolo), `tilemap_fill_rows` (cielo/canvas), `tilemap_copy_color_row` (striscia stradale + colline), `tilemap_fill_color_slice` (semaforo), `tilemap_plot` (barra Boost).
- **`sprite_mgr.asm`**: 5 taglie vetture multicolore `$80..$84` con `sprite_set_expand` (`$D017/$D01D` 2x) e `sprite_set_mcol_palette`.
- **`math.asm`**: `math_mul8_signed` per il calcolo prospettico compatto senza tabelle LCT da 7,6 KB.
- **`sid_driver.asm`**: motore continuo su Voce 0, beep menu/semaforo su Voce 1 con `sid_set_pulse`, cordoli/fuori pista/contatti su Voce 2.
- **`input.asm` / `text.asm`**: joystick + tastiera `W/A/S/D` + `Spazio` (Boost/Sorpasso) e stampa telemetria decimale (`text_print_dec2`).

## Compilazione e Test
```bash
make game GAME=f1
make test GAME=f1
```
