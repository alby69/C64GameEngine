; =============================================================================
; C64 GAME ENGINE - collision.asm
; =============================================================================
; Routine generiche di rilevamento collisioni:
;   - Lettura sicura e caching dei registri VIC-II $D01E / $D01F
;   - Test AABB rettangolare a 8 bit
;   - Test di prossimita' con wrap-around toroidale (ideale per Asteroidi/arenas)
;
; Si abilita definendo ENGINE_USE_COLLISION = 1 prima di !src "engine.asm".
;
; API:
;   coll_poll_hw         legge e salva $D01E/$D01F in COLL_SPR_CACHE / COLL_BG_CACHE
;   coll_sprite_hit      A = slot (0-7) -> A = 1 se sprite ha toccato un altro sprite
;   coll_bg_hit          A = slot (0-7) -> A = 1 se sprite ha toccato lo sfondo
;   coll_check_aabb      (ZP_TMP_X, ZP_TMP_Y) vs (ZP_ARG, ZP_ARG2), A=halfW, X=halfH -> A=1/0
;   coll_check_toroidal  (ZP_TMP_X, ZP_TMP_Y) vs (ZP_ARG, ZP_ARG2), A=raggio -> A=1/0
; =============================================================================

!src "c64hw.inc"

coll_bit_mask:
    !byte $01, $02, $04, $08, $10, $20, $40, $80

; -----------------------------------------------------------------------------
; coll_poll_hw
; Poiche' il VIC-II azzera $D01E e $D01F alla prima lettura, questa routine
; li campiona una volta per frame nelle variabili cache dell'engine.
; -----------------------------------------------------------------------------
coll_poll_hw:
    lda VIC_SPR_COLL_S
    sta COLL_SPR_CACHE
    lda VIC_SPR_COLL_B
    sta COLL_BG_CACHE
    rts

; -----------------------------------------------------------------------------
; coll_sprite_hit - A = slot (0-7) -> A = 1 se bit attivo in COLL_SPR_CACHE
; -----------------------------------------------------------------------------
coll_sprite_hit:
    cmp #$08
    bcs .coll_hw_miss
    tay
    lda COLL_SPR_CACHE
    and coll_bit_mask,y
    beq .coll_hw_miss
    lda #$01
    rts
.coll_hw_miss:
    lda #$00
    rts

; -----------------------------------------------------------------------------
; coll_bg_hit - A = slot (0-7) -> A = 1 se bit attivo in COLL_BG_CACHE
; -----------------------------------------------------------------------------
coll_bg_hit:
    cmp #$08
    bcs .coll_bg_miss
    tay
    lda COLL_BG_CACHE
    and coll_bit_mask,y
    beq .coll_bg_miss
    lda #$01
    rts
.coll_bg_miss:
    lda #$00
    rts

; -----------------------------------------------------------------------------
; coll_check_aabb
; Verifica sovrapposizione rettangolare tra entita' A (ZP_TMP_X, ZP_TMP_Y) e
; entita' B (ZP_ARG, ZP_ARG2).
; Input:
;   A = semi-larghezza soglia (halfW)
;   X = semi-altezza soglia (halfH)
; Output:
;   A = 1 se collisione, 0 altrimenti
; -----------------------------------------------------------------------------
coll_check_aabb:
    sta ZP_TMP              ; halfW
    stx ZP_TMP2             ; halfH

    ; |X1 - X2| < halfW
    lda ZP_TMP_X
    sec
    sbc ZP_ARG
    bcs .coll_dx_pos
    eor #$FF
    adc #$01
.coll_dx_pos:
    cmp ZP_TMP
    bcs .coll_aabb_no

    ; |Y1 - Y2| < halfH
    lda ZP_TMP_Y
    sec
    sbc ZP_ARG2
    bcs .coll_dy_pos
    eor #$FF
    adc #$01
.coll_dy_pos:
    cmp ZP_TMP2
    bcs .coll_aabb_no

    lda #$01
    rts
.coll_aabb_no:
    lda #$00
    rts

; -----------------------------------------------------------------------------
; coll_check_toroidal
; Distanza Manhattan / box con wrap-around a 256 byte su X e Y.
; Input:
;   A = raggio (half size <= 127)
; Output:
;   A = 1 se |dx|_wrap < raggio e |dy|_wrap < raggio
; -----------------------------------------------------------------------------
coll_check_toroidal:
    sta ZP_TMP              ; raggio
    lda ZP_TMP_X
    sec
    sbc ZP_ARG
    bpl .coll_tor_dx_ok
    eor #$FF
    clc
    adc #$01
.coll_tor_dx_ok:
    cmp ZP_TMP
    bcs .coll_tor_no

    lda ZP_TMP_Y
    sec
    sbc ZP_ARG2
    bpl .coll_tor_dy_ok
    eor #$FF
    clc
    adc #$01
.coll_tor_dy_ok:
    cmp ZP_TMP
    bcs .coll_tor_no

    lda #$01
    rts
.coll_tor_no:
    lda #$00
    rts
