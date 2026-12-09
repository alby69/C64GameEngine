; =============================================================================
; C64 GAME ENGINE - object_pool.asm
; =============================================================================
; Gestore generico di pool oggetti dinamici (fino a POOL_MAX = 16 entita')
; indipendente dal gioco (barili, proiettili, fiamme, nemici platformer, ecc.).
; Integrato automaticamente con sprite_mux.asm se ENGINE_USE_SPRITE_MUX = 1.
;
; Si abilita definendo ENGINE_USE_OBJECT_POOL = 1 prima di !src "engine.asm".
; Usa gli array SoA in $C140-$C1DF e le variabili $0384-$0387 (c64hw.inc).
;
; API:
;   pool_init         A = capacita' desiderata (1..16) -> azzera tutti gli slot
;   pool_spawn        ZP_TMP_X/HI, ZP_TMP_Y, ZP_ARG=tipo(!=0), ZP_ARG2=vx,
;                     A = blocco sprite, Y = colore -> X/A = slot o $FF
;   pool_despawn      X = indice slot (0..15) -> libera lo slot
;   pool_set_updater  A = <callback, X = >callback (chiamato con X = slot)
;   pool_update_all   esegue callback su ogni slot attivo
;   pool_draw_all     accoda gli slot attivi a sprite_mux (mux_add_sprite)
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; pool_init - A = capacita' massima (1..16)
; -----------------------------------------------------------------------------
pool_init:
    cmp #$01
    bcs .opool_cap_min_ok
    lda #$01
.opool_cap_min_ok:
    cmp #POOL_MAX + 1
    bcc .opool_cap_ok
    lda #POOL_MAX
.opool_cap_ok:
    sta POOL_COUNT

    ldx #POOL_MAX - 1
    lda #$00
.opool_clr_loop:
    sta POOL_ACTIVE,x
    sta POOL_X_LO,x
    sta POOL_X_HI,x
    sta POOL_Y,x
    sta POOL_VX,x
    sta POOL_VY,x
    sta POOL_STATE,x
    sta POOL_TIMER,x
    sta POOL_SPR,x
    sta POOL_COL,x
    dex
    bpl .opool_clr_loop

    sta POOL_ACTIVE_N
    sta POOL_CB_LO
    sta POOL_CB_HI
    rts

; -----------------------------------------------------------------------------
; pool_spawn
; Input:  A = blocco sprite ($80+), Y = colore (0-15)
;         ZP_TMP_X / ZP_TMP_HI = coordinata X, ZP_TMP_Y = coordinata Y
;         ZP_ARG = tipo entita' (deve essere != 0), ZP_ARG2 = VX iniziale
; Output: A = slot allocato (0..15) oppure $FF se pool pieno; X = slot
; -----------------------------------------------------------------------------
pool_spawn:
    sta ZP_TMP
    sty ZP_TMP2
    ldx #$00
.opool_find_slot:
    cpx POOL_COUNT
    bcs .opool_full
    lda POOL_ACTIVE,x
    beq .opool_alloc_here
    inx
    jmp .opool_find_slot

.opool_alloc_here:
    lda ZP_ARG
    bne .opool_type_ok
    lda #$01
.opool_type_ok:
    sta POOL_ACTIVE,x
    lda ZP_TMP_X
    sta POOL_X_LO,x
    lda ZP_TMP_HI
    sta POOL_X_HI,x
    lda ZP_TMP_Y
    sta POOL_Y,x
    lda ZP_ARG2
    sta POOL_VX,x
    lda #$00
    sta POOL_VY,x
    sta POOL_STATE,x
    sta POOL_TIMER,x
    lda ZP_TMP
    sta POOL_SPR,x
    lda ZP_TMP2
    sta POOL_COL,x
    inc POOL_ACTIVE_N
    txa
    rts

.opool_full:
    lda #$FF
    rts

; -----------------------------------------------------------------------------
; pool_despawn - X = slot da liberare (0..15)
; -----------------------------------------------------------------------------
pool_despawn:
    cpx #POOL_MAX
    bcs .opool_despawn_done
    lda POOL_ACTIVE,x
    beq .opool_despawn_done
    lda #$00
    sta POOL_ACTIVE,x
    lda POOL_ACTIVE_N
    beq .opool_despawn_done
    dec POOL_ACTIVE_N
.opool_despawn_done:
    rts

; -----------------------------------------------------------------------------
; pool_set_updater - A = <callback, X = >callback
; La callback verra' chiamata con X = indice slot (0..15).
; -----------------------------------------------------------------------------
pool_set_updater:
    sta POOL_CB_LO
    stx POOL_CB_HI
    rts

.opool_invoke_cb:
    jmp (POOL_CB_LO)

; -----------------------------------------------------------------------------
; pool_update_all - Chiama la callback registrata per ogni slot attivo
; -----------------------------------------------------------------------------
pool_update_all:
    lda POOL_CB_LO
    ora POOL_CB_HI
    beq .opool_upd_done

    ldx #$00
.opool_upd_loop:
    cpx POOL_COUNT
    bcs .opool_upd_done
    lda POOL_ACTIVE,x
    beq .opool_upd_next
    txa
    pha
    jsr .opool_invoke_cb
    pla
    tax
.opool_upd_next:
    inx
    jmp .opool_upd_loop
.opool_upd_done:
    rts

; -----------------------------------------------------------------------------
; pool_draw_all - Invia tutti gli oggetti attivi a sprite_mux.asm
; -----------------------------------------------------------------------------
pool_draw_all:
!ifdef ENGINE_USE_SPRITE_MUX {
    ldx #$00
.opool_draw_loop:
    cpx POOL_COUNT
    bcs .opool_draw_done
    lda POOL_ACTIVE,x
    beq .opool_draw_next

    lda POOL_X_LO,x
    sta ZP_TMP_X
    lda POOL_X_HI,x
    sta ZP_TMP_HI
    lda POOL_Y,x
    sta ZP_TMP_Y
    ldy POOL_COL,x
    txa
    pha
    lda POOL_SPR,x
    jsr mux_add_sprite
    pla
    tax

.opool_draw_next:
    inx
    jmp .opool_draw_loop
.opool_draw_done:
}
    rts
