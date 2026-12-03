; ==============================================================================
; F1 2026 Grand Prix - Configuration & Zero Page definitions
; ==============================================================================

ENGINE_USE_SPRITE_MUX = 1
ENGINE_USE_TILEMAP    = 1
ENGINE_USE_COLLISION  = 1
ENGINE_USE_MUSIC      = 1
ENGINE_USE_RASTER_LANES = 1

; Zero Page game variables ($20 - $7F)
F1_STATE       = $20
F1_LAP         = $21
F1_POSITION    = $22
F1_SPEED       = $23
F1_BOOST       = $24
F1_CIRCUIT     = $25
F1_LAPS_MAX    = $26
F1_TEAM        = $27
F1_DRIVER      = $28
F1_LIGHTS      = $29
F1_TIMER       = $2A
F1_PLAYER_X    = $2B
F1_PLAYER_Y    = $2C
F1_CURVE       = $2D
F1_FRAME       = $2E
F1_DT          = $2F

; State Constants
F1_STATE_TITLE    = 0
F1_STATE_MENU     = 1
F1_STATE_RACE     = 2
F1_STATE_GAMEOVER = 3

