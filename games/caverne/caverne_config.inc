; ==============================================================================
; CAVERNE PERDUTE - Configuration & Constants (caverne_config.inc)
; ==============================================================================

CAVERNE_STATE_TITLE    = 0
CAVERNE_STATE_PLAY     = 1
CAVERNE_STATE_GAMEOVER = 2
CAVERNE_STATE_WIN      = 3

CAVERNE_LEVEL_GROTTA   = 0
CAVERNE_LEVEL_GHIACCIO = 1
CAVERNE_LEVEL_LAVA     = 2

; Zero Page variables ($20 - $7F)
CAVERNE_STATE     = $20
CAVERNE_LEVEL     = $21
CAVERNE_HP        = $22
CAVERNE_KEYS      = $23
CAVERNE_IDOLS     = $24
CAVERNE_TOTAL_ID  = $25
CAVERNE_PLAYER_X  = $26
CAVERNE_PLAYER_Y  = $28
CAVERNE_DIR       = $2A
CAVERNE_STEP      = $2B
CAVERNE_INVINC    = $2C
CAVERNE_FRAME     = $2D
