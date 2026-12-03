; =============================================================================
; FROG (C64 GAME ENGINE) - frog_config.inc
; =============================================================================
; Costanti, stati, variabili Zero Page ($20-$7F) e buffer RAM ($C200-$C828).
; Regola dell'engine: nessuna lettura o scrittura diretta di $D000-$DC0F.
; =============================================================================

; Abilita i moduli opzionali dell'engine riutilizzati dal gioco
ENGINE_USE_TILEMAP      = 1
ENGINE_USE_RASTER_LANES = 1

; -----------------------------------------------------------------------------
; Stati della macchina a stati finiti
; -----------------------------------------------------------------------------
FROG_STATE_TITLE    = 0
FROG_STATE_PLAYING  = 1
FROG_STATE_DYING    = 2
FROG_STATE_GAMEOVER = 3

; -----------------------------------------------------------------------------
; Codici schermo caratteri ridefiniti ($3000: 0-63 ROM ASCII, 64-127 UDG)
; -----------------------------------------------------------------------------
FROG_C_SPACE   = 32
FROG_C_WATER   = 64
FROG_C_LOGL    = 65
FROG_C_LOGR    = 67
FROG_C_TURT    = 68
FROG_C_TURTR   = 69
FROG_C_TURT_BL = 100
FROG_C_TURT_BR = 101
FROG_C_GRASS_T = 79
FROG_C_GRASS_B = 111
FROG_C_HEDGE_T = 80
FROG_C_HEDGE_B = 112
FROG_C_BAY_TL  = 81
FROG_C_BAY_TR  = 82
FROG_C_BAY_BL  = 113
FROG_C_BAY_BR  = 114
FROG_C_LIFE    = 88
FROG_C_BAR     = 89

; Blocchi grafici sprite ($2000 -> blocco $80..$8B, 12 fotogrammi)
FROG_BLOCK_BASE = $80
FROG_LIVES_START = 3

; Colori logici (costanti engine)
FROG_MCOL_GRASS = COLOR_GREEN + 8       ; Bit 3 = 1 -> cella multicolore

; -----------------------------------------------------------------------------
; ZERO PAGE DEL GIOCO ($20 - $7F riservata ai giochi)
; -----------------------------------------------------------------------------
FROG_STATE      = $20
FROG_FRAME      = $21
FROG_LAST_FRM   = $22
FROG_FX_LO      = $23
FROG_FX_HI      = $24
FROG_FU         = $25
FROG_FACE       = $26
FROG_BEST       = $27
FROG_HOPT       = $28
FROG_HC         = $29
FROG_HVX        = $2A
FROG_HVY        = $2B
FROG_HSX        = $2C
FROG_HSY        = $2D
FROG_CURF       = $2E
FROG_DEAD       = $2F
FROG_HOME       = $30
FROG_HB         = $31
FROG_LIVES      = $32
FROG_LEVEL      = $33
FROG_BAYS       = $34
FROG_BARN       = $35
FROG_TCNT       = $36
FROG_DV_LO      = $37
FROG_DV_HI      = $38
FROG_SUNK       = $39
FROG_CURG       = $3A
FROG_PAUSED     = $3B
FROG_PKEY       = $3C
FROG_MSGT       = $3D

; Punteggio 6 cifre in formato BCD (000000 - 999999)
FROG_SCORE_0    = $3E       ; decine/unita'
FROG_SCORE_1    = $3F       ; migliaia/centinaia
FROG_SCORE_2    = $40       ; centinaia/decine di migliaia
FROG_HI_0       = $41
FROG_HI_1       = $42
FROG_HI_2       = $43
FROG_NEXT_B_1   = $44       ; prossima soglia vita extra (migliaia/centinaia BCD)
FROG_NEXT_B_2   = $45

; Stato schermata titolo, morte, game over e input edge-trigger
FROG_TITLE_T    = $46
FROG_TITLE_X_LO = $47
FROG_TITLE_X_HI = $48
FROG_TITLE_F    = $49
FROG_DIE_T      = $4A
FROG_DIE_K      = $4B
FROG_DIE_F      = $4C
FROG_OVER_T     = $4D
FROG_WAIT_FIRE  = $4E
FROG_NEW_REC    = $4F

; Temporanei e puntatori di lavoro del gioco
FROG_LANE       = $50
FROG_TMP0       = $51
FROG_TMP1       = $52
FROG_TMP2       = $53
FROG_TMP3       = $54
FROG_P0_LO      = $56
FROG_P0_HI      = $57
FROG_P1_LO      = $58
FROG_P1_HI      = $59
FROG_SUNK_TMP   = $5A
FROG_G_TMP      = $5B
FROG_CARRY      = $5C
FROG_MOVED      = $5D
FROG_K          = $5E
FROG_SFX_T      = $5F

; -----------------------------------------------------------------------------
; BUFFER DI GIOCO IN RAM ESTESA ($C200 - $C828, dopo raster_lanes $C110-$C13F)
; -----------------------------------------------------------------------------
FROG_RT         = $C200     ; Anello superiore corsie: 9 x 80 = 720 byte ($C200-$C4CF)
FROG_RB         = $C500     ; Anello inferiore corsie: 9 x 80 = 720 byte ($C500-$C7CF)
FROG_XS         = $C800     ; Scroll fine di ogni corsia (9 byte)
FROG_OFF        = $C809     ; Offset di finestra nell'anello 0-39 (9 byte)
FROG_ACC        = $C812     ; Accumulatore sub-pixel (9 byte)
FROG_SPD        = $C81B     ; Velocita' corrente (9 byte)
FROG_BAY        = $C824     ; Tane occupate 0/1 (5 byte)
