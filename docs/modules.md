# Catalogo Moduli Engine

> Documento auto-generato da `tools/gen_deps.sh` a partire da `engine/modules.tsv`.

| Modulo | Flag opt-in | Dipendenze | ZP (B) | RAM (B) | Descrizione |
|---|---|---|---:|---:|---|
| `vic_driver` | *(sempre incluso)* | — | 6 | 10 | Driver video VIC-II: init, colori, schermo, raster sync, scroll e charset UDG |
| `sid_driver` | *(sempre incluso)* | — | 4 | 20 | Driver audio SID 3 voci: onde, inviluppi ADSR, note, SFX predefiniti e sweep |
| `sprite_mgr` | *(sempre incluso)* | — | 5 | 25 | Gestore 8 sprite hardware ($D000-$D02E) con allocazione e frame/colore |
| `input` | *(sempre incluso)* | — | 6 | 29 | Driver input CIA 1: joystick porte 1/2, edge debounce e matrice tastiera |
| `text` | *(sempre incluso)* | — | 6 | 5 | Rendering testo Screen/Color RAM, cursori, numeri BCD 4/6 cifre e decimali |
| `math` | *(sempre incluso)* | — | 4 | 5 | Aritmetica 8/16 bit (mul8, div8, abs, clamp), RNG xorshift e vettori 32 angoli |
| `macros` | *(sempre incluso)* | — | 0 | 0 | Macro ACME condivise (set_ptr, frame_loop, set_raster_hook) |
| `irq` | `ENGINE_USE_IRQ` | — | 0 | 4 | Arbitro IRQ raster unificato ($0314/$0315) con registrazione callback |
| `sprite_mux` | `ENGINE_USE_SPRITE_MUX` | — | 5 | 270 | Multiplexer raster VIC-II fino a 24 sprite virtuali ($C000-$C10D) |
| `tilemap` | `ENGINE_USE_TILEMAP` | — | 4 | 6 | Schermate 40x25, decompressione RLE, lookup tile e rendering griglia |
| `collision` | `ENGINE_USE_COLLISION` | — | 4 | 2 | Collisioni AABB, toroidali e latch hardware $D01E/$D01F |
| `music_player` | `ENGINE_USE_MUSIC` | — | 3 | 7 | Sequenziatore musicale 50 Hz su Voce 2 SID compatibile con SID Studio |
| `raster_lanes` | `ENGINE_USE_RASTER_LANES` | — | 2 | 53 | Scorrimento fine orizzontale ($D016) indipendente fino a 16 corsie raster |
| `tile_collision_ext` | `ENGINE_USE_TILE_COLLISION_EXT` | `ENGINE_USE_TILEMAP` | 4 | 2 | Collisioni su mappa attributi 40x25 (solido/scale) e AABB su object pool |
| `object_pool` | `ENGINE_USE_OBJECT_POOL` | `ENGINE_USE_SPRITE_MUX` | 4 | 164 | Pool dinamico fino a 16 entita' SoA integrato con sprite_mux |
| `platformer_physics` | `ENGINE_USE_PLATFORMER_PHYSICS` | `ENGINE_USE_TILE_COLLISION_EXT,ENGINE_USE_OBJECT_POOL` | 2 | 4 | Fisica platformer: gravita', pendenze stepped e discesa probabilistica scale |
| `platformer_player` | `ENGINE_USE_PLATFORMER_PLAYER` | `ENGINE_USE_TILE_COLLISION_EXT` | 2 | 24 | Macchina a stati finiti del giocatore platformer (IDLE/WALK/CLIMB/JUMP) |
| `engine_api` | `ENGINE_USE_API_TABLE` | — | 0 | 51 | Jump table relocabile e costanti ABI (ENGINE_API_VER) |
| `c64assert` | `ENGINE_USE_ASSERT` | — | 0 | 0 | Macro di asserzione runtime e debug_panic controllati da DEBUG_MODE |
