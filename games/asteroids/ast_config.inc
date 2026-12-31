; =============================================================================
; ASTEROIDI (C64 GAME ENGINE) - ast_config.inc
; =============================================================================
; Costanti specifiche del gioco, variabili in Zero Page ($20 - $7F) e tabelle
; entita' nella RAM libera $C200 - $C2FF.
; Regola dell'engine: nessun registro hardware ($D000-$DC0F) va scritto qui.
; =============================================================================

; Abilita il multiplexer raster da 24 sprite virtuali nell'engine
ENGINE_USE_SPRITE_MUX = 1

; -----------------------------------------------------------------------------
; Stati della macchina a stati finiti
; -----------------------------------------------------------------------------
AST_STATE_TITLE    = 0
AST_STATE_PLAYING  = 1
AST_STATE_GAMEOVER = 2

; -----------------------------------------------------------------------------
; Costanti del mondo di gioco (coordinate in 1/64 di pixel)
; 320x200 pixel -> $5000 x $3200 in virgola fissa 10.6
; -----------------------------------------------------------------------------
AST_WX             = 320
AST_WY             = 200
AST_WXH            = 160
AST_WYH            = 100
AST_PWX_LO         = $00
AST_PWX_HI         = $50      ; $5000 = 20480
AST_PWY_LO         = $00
AST_PWY_HI         = $32      ; $3200 = 12800
AST_CENTER_X_LO    = $00
AST_CENTER_X_HI    = $28      ; $2800 = 10240 (160 px)
AST_CENTER_Y_LO    = $00
AST_CENTER_Y_HI    = $19      ; $1900 = 6400  (100 px)

AST_NAST           = 12       ; Massimo asteroidi simultanei
AST_MAXLARGE       = 6        ; Asteroidi grandi massimi ad inizio ondata
AST_NBP            = 4        ; Spari del giocatore
AST_NBT            = 6        ; Spari totali (4 giocatore + 2 UFO)
AST_NEXPL          = 4        ; Esplosioni simultanee

AST_RSHIP          = 7
AST_RUFO           = 11
AST_SHOTLIFE       = 48
AST_ROTSPD         = 2
AST_EXLEN          = 16
AST_MAXV           = 150
AST_LIVES_START    = 3

; -----------------------------------------------------------------------------
; Blocchi grafici sprite (ast_sprites.asm caricato a $2000 -> blocco $80+)
; -----------------------------------------------------------------------------
AST_BLOCK_SHIP_BASE = $80     ; $80 - $9F: 32 rotazioni della nave
AST_BLOCK_AST_BASE  = $A0     ; $A0-$A1 grande, $A2-$A3 medio, $A4-$A5 piccolo
AST_BLOCK_UFO       = $A6     ; Disco volante
AST_BLOCK_SHOT      = $A7     ; Proiettile
AST_BLOCK_EXPL_BASE = $A8     ; $A8 - $AB: 4 fotogrammi esplosione

; -----------------------------------------------------------------------------
; Colori logici (costanti dell'engine)
; -----------------------------------------------------------------------------
AST_COL_BG         = COLOR_BLACK
AST_COL_SHIP       = COLOR_WHITE
AST_COL_THRUST     = COLOR_YELLOW
AST_COL_AST_LARGE  = COLOR_LIGHTGREY
AST_COL_AST_SMALL  = COLOR_YELLOW
AST_COL_UFO        = COLOR_GREEN
AST_COL_SHOT_P     = COLOR_YELLOW
AST_COL_SHOT_U     = COLOR_LIGHTRED
AST_COL_EXPL       = COLOR_ORANGE

; -----------------------------------------------------------------------------
; ZERO PAGE DEL GIOCO ($20 - $7F riservata ai giochi)
; -----------------------------------------------------------------------------
AST_STATE          = $20
AST_FRAME          = $21
AST_LAST_FRM       = $22
AST_DTF            = $23
AST_LIVES          = $24
AST_WAVE           = $25
AST_HUD_DIRTY      = $26

AST_SCORE_0        = $27      ; BCD decine/unita'
AST_SCORE_1        = $28      ; BCD migliaia/centinaia
AST_SCORE_2        = $29      ; BCD decine di migliaia
AST_HI_0           = $2A
AST_HI_1           = $2B
AST_HI_2           = $2C
AST_NEXT_LIFE_2    = $2D      ; Prossima soglia vita extra (in decine di migliaia BCD)

AST_SX_LO          = $2E
AST_SX_HI          = $2F
AST_SY_LO          = $30
AST_SY_HI          = $31
AST_SVX_LO         = $32
AST_SVX_HI         = $33
AST_SVY_LO         = $34
AST_SVY_HI         = $35
AST_SA             = $36
AST_SHIP_ON        = $37
AST_INV            = $38
AST_DEAD_T         = $39
AST_ROT_T          = $3A
AST_FIRE_OLD       = $3B
AST_HYP_OLD        = $3C
AST_THRUSTING      = $3D
AST_INP            = $3E      ; Bitmask input: 0=L 1=R 2=Thrust 3=Fire 4=Hyper

AST_UX_LO          = $3F
AST_UX_HI          = $40
AST_UY_LO          = $41
AST_UY_HI          = $42
AST_UVX_LO         = $43
AST_UVX_HI         = $44
AST_UON            = $45
AST_UT_LO          = $46
AST_UT_HI          = $47
AST_UFIRE          = $48
AST_BEAT_T         = $49
AST_BEAT_N         = $4A
AST_CLEAR_T        = $4B
AST_OVER_T         = $4C
AST_MSG_T          = $4D
AST_MSG_K          = $4E

; Temporanei e registri di lavoro del gioco
AST_I              = $50
AST_J              = $51
AST_K              = $52
AST_IDX            = $53
AST_W0_LO          = $54
AST_W0_HI          = $55
AST_W1_LO          = $56
AST_W1_HI          = $57
AST_W2_LO          = $58
AST_W2_HI          = $59
AST_W3_LO          = $5A
AST_W3_HI          = $5B
AST_RADIUS         = $5C
AST_HIT            = $5D
AST_COUNT_TMP      = $5E
AST_SIZE_TMP       = $5F
AST_BEST_A         = $60

; -----------------------------------------------------------------------------
; ARRAY ENTITA' IN RAM ESTESA ($C200 - $C2C5)
; -----------------------------------------------------------------------------
AST_AX_LO          = $C200    ; 12 byte
AST_AX_HI          = $C20C    ; 12 byte
AST_AY_LO          = $C218    ; 12 byte
AST_AY_HI          = $C224    ; 12 byte
AST_AVX_LO         = $C230    ; 12 byte
AST_AVX_HI         = $C23C    ; 12 byte
AST_AVY_LO         = $C248    ; 12 byte
AST_AVY_HI         = $C254    ; 12 byte
AST_AS             = $C260    ; 12 byte (0=libero, 1=piccolo, 2=medio, 3=grande)
AST_AK             = $C26C    ; 12 byte (variante forma)

AST_BX_LO          = $C278    ; 6 byte
AST_BX_HI          = $C27E    ; 6 byte
AST_BY_LO          = $C284    ; 6 byte
AST_BY_HI          = $C28A    ; 6 byte
AST_BVX_LO         = $C290    ; 6 byte
AST_BVX_HI         = $C296    ; 6 byte
AST_BVY_LO         = $C29C    ; 6 byte
AST_BVY_HI         = $C2A2    ; 6 byte
AST_BL             = $C2A8    ; 6 byte (durata residua in frame)

AST_EXX_LO         = $C2AE    ; 4 byte
AST_EXX_HI         = $C2B2    ; 4 byte
AST_EXY_LO         = $C2B6    ; 4 byte
AST_EXY_HI         = $C2BA    ; 4 byte
AST_EXT            = $C2BE    ; 4 byte
AST_EXS            = $C2C2    ; 4 byte
