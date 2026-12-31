# Asteroidi (`games/asteroids/`)

Gioco arcade completo ispirato ad **Asteroids**, riscritto secondo lo standard di **C64GameEngine** sfruttando il nuovo **Raster Sprite Multiplexer** e le estensioni dell'engine.

## Caratteristiche

- **24 sprite virtuali simultanei** su 8 slot VIC-II tramite `engine/sprite_mux.asm` (`ENGINE_USE_SPRITE_MUX = 1`)
- **44 sprite 24×21 hires** in `ast_sprites.asm` (32 rotazioni della nave, asteroidi in 3 taglie e 2 varianti, UFO, colpo, 4 fotogrammi di esplosione)
- **Fisica 10.6 in virgola fissa** con vettori unitari `math_dir32_x` / `math_dir32_y` e attrito dolce
- **Input multi-tasto simultaneo** via `input_key_matrix` + joystick in porta 1 o 2
- **Audio SID a 3 voci**: laser, propulsione motore, iperspazio, sirena UFO, esplosione e battito cardiaco accelerato

## Comandi

| Tasto / Joystick | Azione |
|---|---|
| `O` / `P` (oppure `A` / `D` / Joystick Sinistra-Destra) | Ruota la nave (32 angoli) |
| `Q` (oppure `W` / Joystick Su) | Propulsione motore |
| `Spazio` (oppure Joystick Fuoco) | Spara / Inizia partita |
| `H` (oppure Joystick Giù) | Salto iperspaziale (rischio 1/8) |

## Compilazione

```bash
make game GAME=asteroids
acme -f cbm -o games/asteroids/asteroids.prg -I engine -I games/asteroids games/asteroids/ast_main.asm
```
