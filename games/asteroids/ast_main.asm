; =============================================================================
; ASTEROIDI (C64 GAME ENGINE) - ast_main.asm
; =============================================================================
; Punto di ingresso e ciclo principale del gioco Asteroidi.
;
; Sfrutta il multiplexer raster dell'engine (ENGINE_USE_SPRITE_MUX = 1) per
; disegnare fino a 24 sprite virtuali simultanei (nave ruotabile su 32 angoli,
; 12 asteroidi di 3 taglie, disco volante, 6 spari e 4 esplosioni).
;
; COMPILAZIONE (dalla radice del progetto)
;   make game GAME=asteroids
;   acme -f cbm -o games/asteroids/asteroids.prg -I engine -I games/asteroids games/asteroids/ast_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ast_entry

* = $0813
; Costanti del gioco e attivazione del multiplexer prima di includere l'engine
!src "ast_config.inc"

; Libreria riutilizzabile dell'engine (inclusa una sola volta)
!src "engine.asm"

; Dati grafici dei 44 sprite 24x21 ($2000 - $2AFF)
!src "ast_sprites.asm"

* = $3000
; -----------------------------------------------------------------------------
; ast_entry - Inizializzazione hardware tramite API engine e loop principale
; -----------------------------------------------------------------------------
ast_entry:
    sei
    cld
    jsr ast_init
    cli

ast_main_loop:
    jsr ast_wait_frame
    jsr ast_update
    jsr sid_tick
    jmp ast_main_loop

; -----------------------------------------------------------------------------
; ast_wait_frame - Sincronizza il loop con il contatore frame dell'IRQ mux
; -----------------------------------------------------------------------------
ast_wait_frame:
.ast_wf_spin:
    lda MUX_FRM
    cmp AST_LAST_FRM
    beq .ast_wf_spin
    sec
    sbc AST_LAST_FRM
    cmp #$04
    bcc .ast_wf_dt_ok
    lda #$03
.ast_wf_dt_ok:
    sta AST_DTF
    lda MUX_FRM
    sta AST_LAST_FRM
    rts

; -----------------------------------------------------------------------------
; ast_init
; -----------------------------------------------------------------------------
ast_init:
    jsr sid_init
    jsr vic_init
    jsr input_init
    jsr text_init
    jsr mux_init

    lda #AST_COL_BG
    jsr vic_set_border
    jsr vic_set_bg

    lda #$00
    sta AST_HI_0
    sta AST_HI_1
    sta AST_HI_2
    sta AST_LAST_FRM

    lda #AST_STATE_TITLE
    sta AST_STATE
    jsr ast_hud_show_title
    rts

; -----------------------------------------------------------------------------
; ast_new_game
; -----------------------------------------------------------------------------
ast_new_game:
    lda #$00
    sta AST_SCORE_0
    sta AST_SCORE_1
    sta AST_SCORE_2
    sta AST_UON
    sta AST_DEAD_T
    sta AST_CLEAR_T
    sta AST_OVER_T
    sta AST_MSG_T
    sta AST_BEAT_N
    sta AST_THRUSTING
    lda #$01
    sta AST_NEXT_LIFE_2
    sta AST_WAVE
    sta AST_HUD_DIRTY
    lda #30
    sta AST_BEAT_T
    lda #AST_LIVES_START
    sta AST_LIVES

    ldx #$00
    lda #$00
.ast_ng_clr_b:
    sta AST_BL,x
    inx
    cpx #AST_NBT
    bcc .ast_ng_clr_b

    ldx #$00
.ast_ng_clr_e:
    sta AST_EXT,x
    inx
    cpx #AST_NEXPL
    bcc .ast_ng_clr_e

    jsr vic_clear_screen
    jsr ast_hud_draw
    jsr ast_new_wave
    jsr ast_new_ship
    rts

; -----------------------------------------------------------------------------
; ast_update - Macchina a stati finiti
; -----------------------------------------------------------------------------
ast_update:
    inc AST_FRAME
    jsr ast_read_input

    lda AST_STATE
    cmp #AST_STATE_TITLE
    beq .ast_upd_title
    cmp #AST_STATE_PLAYING
    beq .ast_upd_play
    jmp .ast_upd_over

.ast_upd_title:
    lda AST_INP
    and #$08
    beq .ast_upd_title_rel
    lda AST_FIRE_OLD
    bne .ast_upd_done
    lda #$01
    sta AST_FIRE_OLD
    jsr ast_new_game
    lda #AST_STATE_PLAYING
    sta AST_STATE
    rts
.ast_upd_title_rel:
    lda #$00
    sta AST_FIRE_OLD
.ast_upd_done:
    rts

.ast_upd_play:
    jsr ast_player_update
    jsr ast_world_update
    jsr ast_draw_all

    lda AST_OVER_T
    beq .ast_upd_done
    inc AST_OVER_T
    lda AST_OVER_T
    cmp #160
    bcc .ast_upd_done
    lda #AST_STATE_TITLE
    sta AST_STATE
    jsr ast_hud_show_title
    rts

.ast_upd_over:
    lda #AST_STATE_TITLE
    sta AST_STATE
    jsr ast_hud_show_title
    rts

; =============================================================================
; MODULI SPECIFICI DEL GIOCO
; =============================================================================
!src "ast_hud.asm"
!src "ast_player.asm"
!src "ast_world.asm"
