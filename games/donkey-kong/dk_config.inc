; =============================================================================
; DONKEY KONG (25m) - dk_config.inc
; =============================================================================
; Configurazione del gioco, attivazione moduli dell'engine e variabili
; in Zero Page ($20-$4F). Nessun accesso diretto ai registri hardware.
; =============================================================================

; Moduli opzionali dell'engine richiesti dal gioco
ENGINE_USE_SPRITE_MUX        = 1
ENGINE_USE_TILEMAP           = 1
ENGINE_USE_COLLISION         = 1
ENGINE_USE_TILE_COLLISION_EXT = 1
ENGINE_USE_OBJECT_POOL       = 1
ENGINE_USE_PLATFORMER_PHYSICS = 1
ENGINE_USE_PLATFORMER_PLAYER = 1

; Stati del gioco
DK_STATE_TITLE   = 0
DK_STATE_PLAYING = 1
DK_STATE_CLEAR   = 2
DK_STATE_DYING   = 3
DK_STATE_OVER    = 4

; Tipi di entita' nell'object pool (POOL_ACTIVE)
DK_ENT_NONE      = 0
DK_ENT_BARREL    = 1
DK_ENT_FIREBALL  = 2

; Blocchi sprite a $2000 (blocco = indirizzo / 64)
DK_BLK_JM_WR0    = $80      ; Jumpman cammina destra 0
DK_BLK_JM_WR1    = $81      ; Jumpman cammina destra 1
DK_BLK_JM_WL0    = $82      ; Jumpman cammina sinistra 0
DK_BLK_JM_WL1    = $83      ; Jumpman cammina sinistra 1
DK_BLK_JM_JR     = $84      ; Jumpman salto destra
DK_BLK_JM_JL     = $85      ; Jumpman salto sinistra
DK_BLK_JM_CL0    = $86      ; Jumpman scala 0
DK_BLK_JM_CL1    = $87      ; Jumpman scala 1
DK_BLK_JM_HAM    = $88      ; Martello attivo
DK_BLK_BARREL0   = $89      ; Barile rotola 0
DK_BLK_BARREL1   = $8A      ; Barile rotola 1
DK_BLK_BARREL_DN = $8B      ; Barile scende scala
DK_BLK_DK_TL     = $8C      ; Donkey Kong Top-Left
DK_BLK_DK_TR     = $8D      ; Donkey Kong Top-Right
DK_BLK_DK_BL     = $8E      ; Donkey Kong Bottom-Left
DK_BLK_DK_BR     = $8F      ; Donkey Kong Bottom-Right
DK_BLK_DK_THRL   = $90      ; Donkey Kong lancia (braccio sx alzato)
DK_BLK_DK_THRR   = $91      ; Donkey Kong lancia (braccio dx esteso)
DK_BLK_PAULINE   = $92      ; Pauline
DK_BLK_FIRE0     = $93      ; Fiamma 0
DK_BLK_FIRE1     = $94      ; Fiamma 1
DK_BLK_HAMMER    = $95      ; Martello raccoglibile

; Posizioni fisse Stage 1 (25m) in pixel VIC-II
DK_SPAWN_X       = 72       ; col 6 (6*8 + 24)
DK_SPAWN_Y       = 205      ; row 22 (22*8 + 29)
DK_BOSS_X        = 52
DK_BOSS_Y        = 64
DK_BARREL_X      = 96
DK_BARREL_Y      = 85
DK_PAULINE_X     = 164
DK_PAULINE_Y     = 61
DK_OIL_X         = 40
DK_OIL_Y         = 197
DK_HAM1_X        = 80
DK_HAM1_Y        = 114
DK_HAM2_X        = 292
DK_HAM2_Y        = 146

; Zero Page del gioco ($20 - $4F)
DK_STATE         = $20
DK_FRAME         = $21
DK_LIVES         = $22
DK_LEVEL         = $23
DK_TIMER         = $24
DK_SCORE_0       = $25      ; BCD alto (centinaia di migliaia)
DK_SCORE_1       = $26      ; BCD medio
DK_SCORE_2       = $27      ; BCD basso
DK_HI_0          = $28
DK_HI_1          = $29
DK_HI_2          = $2A
DK_BONUS_HI      = $2B      ; Bonus BCD alto (es. $50 -> 5000)
DK_BONUS_LO      = $2C
DK_BONUS_TMR     = $2D
DK_DK_ANIM       = $2E      ; 0 = idle, >0 = timer lancio
DK_DK_TMR        = $2F      ; timer prossimo barile
DK_BARREL_CD     = $30      ; intervallo base tra barili
DK_HAMMER_ON     = $31      ; 1 se Jumpman impugna il martello
DK_HAMMER_TMR    = $32      ; frame rimanenti martello
DK_HAM1_AVAIL    = $33      ; 1 se martello 1 presente
DK_HAM2_AVAIL    = $34      ; 1 se martello 2 presente
DK_WAIT_FIRE     = $35
DK_DYING_TMR     = $36
DK_CLEAR_TMR     = $37
DK_JUMP_SCORED   = $38      ; 1 se gia' assegnati +100 durante questo salto
DK_FIRE_SPAWNED  = $39      ; numero fiamme attive generate dal bidone
DK_TMP           = $3A
DK_TMP2          = $3B
DK_PREV_STATE    = $3C
