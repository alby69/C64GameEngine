; =============================================================================
; ASTEROIDI (C64 GAME ENGINE) - ast_world.asm
; =============================================================================
; Gestione di asteroidi, disco volante con mira, collisioni con wrap-around,
; esplosioni, battito sonoro dinamico e pubblicazione degli sprite virtuali
; sul multiplexer dell'engine (sprite_mux.asm).
; =============================================================================

ast_rad_table:
    !byte 0, 5, 8, 12         ; Raggio collisione per taglia 0..3

; =============================================================================
; HELPER ARITMETICA 16-BIT CON SEGNO E WRAP SCHERMO
; =============================================================================

; Estende A con segno dentro AST_W0_LO/HI
ast_sext_a_w0:
    sta AST_W0_LO
    bpl .ast_sext_pos
    lda #$FF
    sta AST_W0_HI
    rts
.ast_sext_pos:
    lda #$00
    sta AST_W0_HI
    rts

; AST_W0 = A (signed) * 16
ast_mul_dir_16:
    jsr ast_sext_a_w0
    asl AST_W0_LO
    rol AST_W0_HI
    asl AST_W0_LO
    rol AST_W0_HI
    asl AST_W0_LO
    rol AST_W0_HI
    asl AST_W0_LO
    rol AST_W0_HI
    rts

; Limita AST_SVX tra -AST_MAXV e +AST_MAXV
ast_clamp_svx:
    lda AST_SVX_HI
    bmi .ast_csvx_neg
    bne .ast_csvx_max
    lda AST_SVX_LO
    cmp #AST_MAXV
    bcc .ast_csvx_ok
.ast_csvx_max:
    lda #AST_MAXV
    sta AST_SVX_LO
    lda #$00
    sta AST_SVX_HI
.ast_csvx_ok:
    rts
.ast_csvx_neg:
    cmp #$FF
    bne .ast_csvx_min
    lda AST_SVX_LO
    cmp #(256 - AST_MAXV)
    bcs .ast_csvx_ok
.ast_csvx_min:
    lda #(256 - AST_MAXV)
    sta AST_SVX_LO
    lda #$FF
    sta AST_SVX_HI
    rts

ast_clamp_svy:
    lda AST_SVY_HI
    bmi .ast_csvy_neg
    bne .ast_csvy_max
    lda AST_SVY_LO
    cmp #AST_MAXV
    bcc .ast_csvy_ok
.ast_csvy_max:
    lda #AST_MAXV
    sta AST_SVY_LO
    lda #$00
    sta AST_SVY_HI
.ast_csvy_ok:
    rts
.ast_csvy_neg:
    cmp #$FF
    bne .ast_csvy_min
    lda AST_SVY_LO
    cmp #(256 - AST_MAXV)
    bcs .ast_csvy_ok
.ast_csvy_min:
    lda #(256 - AST_MAXV)
    sta AST_SVY_LO
    lda #$FF
    sta AST_SVY_HI
    rts

; Attrito dolce su AST_W0 (sottrae 1/16 o almeno 1 verso lo zero)
ast_damp_w0:
    lda AST_W0_LO
    ora AST_W0_HI
    beq .ast_damp_done
    lda AST_W0_HI
    bmi .ast_damp_neg
    sec
    lda AST_W0_LO
    sbc #$02
    sta AST_W0_LO
    lda AST_W0_HI
    sbc #$00
    sta AST_W0_HI
    bpl .ast_damp_done
    lda #$00
    sta AST_W0_LO
    sta AST_W0_HI
    rts
.ast_damp_neg:
    clc
    lda AST_W0_LO
    adc #$02
    sta AST_W0_LO
    lda AST_W0_HI
    adc #$00
    sta AST_W0_HI
    bmi .ast_damp_done
    lda #$00
    sta AST_W0_LO
    sta AST_W0_HI
.ast_damp_done:
    rts

; Wrap AST_W2 nell'intervallo [0 .. $5000)
ast_wrap_x_w2:
    lda AST_W2_HI
    bmi .ast_wx_add
    cmp #AST_PWX_HI
    bcc .ast_wx_done
    sec
    lda AST_W2_HI
    sbc #AST_PWX_HI
    sta AST_W2_HI
    rts
.ast_wx_add:
    clc
    lda AST_W2_HI
    adc #AST_PWX_HI
    sta AST_W2_HI
.ast_wx_done:
    rts

; Wrap AST_W2 nell'intervallo [0 .. $3200)
ast_wrap_y_w2:
    lda AST_W2_HI
    bmi .ast_wy_add
    cmp #AST_PWY_HI
    bcc .ast_wy_done
    sec
    lda AST_W2_HI
    sbc #AST_PWY_HI
    sta AST_W2_HI
    rts
.ast_wy_add:
    clc
    lda AST_W2_HI
    adc #AST_PWY_HI
    sta AST_W2_HI
.ast_wy_done:
    rts

; =============================================================================
; ASTEROIDI, ESPLOSIONI, ONDATE
; =============================================================================

ast_free_slot:
    ldx #$00
.ast_fs_loop:
    lda AST_AS,x
    beq .ast_fs_found
    inx
    cpx #AST_NAST
    bcc .ast_fs_loop
    lda #$FF
    rts
.ast_fs_found:
    txa
    rts

ast_count_active:
    lda #$00
    sta AST_COUNT_TMP
    ldx #$00
.ast_ca_loop:
    lda AST_AS,x
    beq .ast_ca_next
    inc AST_COUNT_TMP
.ast_ca_next:
    inx
    cpx #AST_NAST
    bcc .ast_ca_loop
    lda AST_COUNT_TMP
    rts

ast_start_expl:
    sta AST_SIZE_TMP
    ldx #$00
.ast_ex_loop:
    lda AST_EXT,x
    beq .ast_ex_set
    inx
    cpx #AST_NEXPL
    bcc .ast_ex_loop
    rts
.ast_ex_set:
    lda AST_W0_LO
    sta AST_EXX_LO,x
    lda AST_W0_HI
    sta AST_EXX_HI,x
    lda AST_W1_LO
    sta AST_EXY_LO,x
    lda AST_W1_HI
    sta AST_EXY_HI,x
    lda #$01
    sta AST_EXT,x
    lda AST_SIZE_TMP
    sta AST_EXS,x
    rts

ast_set_speed:
    stx AST_IDX
    sta AST_SIZE_TMP          ; bonus velocita'

    jsr math_rand
    and #$0F
    clc
    adc #$07
    adc AST_SIZE_TMP
    sta AST_W0_LO
    lda #$00
    sta AST_W0_HI
    jsr math_rand
    and #$01
    beq .ast_sp_vx_ok
    sec
    lda #$00
    sbc AST_W0_LO
    sta AST_W0_LO
    lda #$FF
    sta AST_W0_HI
.ast_sp_vx_ok:
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_AVX_LO,x
    lda AST_W0_HI
    sta AST_AVX_HI,x

    jsr math_rand
    and #$0F
    clc
    adc #$06
    adc AST_SIZE_TMP
    sta AST_W0_LO
    lda #$00
    sta AST_W0_HI
    jsr math_rand
    and #$01
    beq .ast_sp_vy_ok
    sec
    lda #$00
    sbc AST_W0_LO
    sta AST_W0_LO
    lda #$FF
    sta AST_W0_HI
.ast_sp_vy_ok:
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_AVY_LO,x
    lda AST_W0_HI
    sta AST_AVY_HI,x
    rts

ast_spawn_large:
    jsr ast_free_slot
    cmp #$FF
    bne .ast_sl_ok
    rts
.ast_sl_ok:
    sta AST_I
    jsr math_rand
    and #$01
    beq .ast_sl_top

    ; Bordo sinistro, Y casuale
    ldx AST_I
    lda #$00
    sta AST_AX_LO,x
    sta AST_AX_HI,x
    jsr math_rand
    and #$1F
    clc
    adc #$04
    ldx AST_I
    sta AST_AY_HI,x
    lda #$00
    sta AST_AY_LO,x
    jmp .ast_sl_fin

.ast_sl_top:
    ; Bordo superiore, X casuale
    ldx AST_I
    lda #$00
    sta AST_AY_LO,x
    sta AST_AY_HI,x
    jsr math_rand
    and #$3F
    clc
    adc #$04
    ldx AST_I
    sta AST_AX_HI,x
    lda #$00
    sta AST_AX_LO,x

.ast_sl_fin:
    ldx AST_I
    lda #$03
    sta AST_AS,x
    jsr math_rand
    and #$01
    ldx AST_I
    sta AST_AK,x
    lda #$00
    jsr ast_set_speed
    rts

ast_new_wave:
    ldx #$00
    lda #$00
.ast_nw_clr:
    sta AST_AS,x
    inx
    cpx #AST_NAST
    bcc .ast_nw_clr

    lda AST_WAVE
    clc
    adc #$03
    cmp #AST_MAXLARGE + 1
    bcc .ast_nw_cnt_ok
    lda #AST_MAXLARGE
.ast_nw_cnt_ok:
    sta AST_K
.ast_nw_spawn:
    lda AST_K
    beq .ast_nw_ufo
    jsr ast_spawn_large
    dec AST_K
    jmp .ast_nw_spawn

.ast_nw_ufo:
    lda #$00
    sta AST_UON
    sta AST_BEAT_T
    jsr math_rand
    and #$7F
    clc
    adc #$F4
    sta AST_UT_LO
    lda #$01
    sta AST_UT_HI

    lda #70
    sta AST_MSG_T
    lda #$01
    sta AST_MSG_K
    rts

; =============================================================================
; DISTANZA E COLLISIONI (confronta (AST_W0, AST_W1) con (AST_W2, AST_W3), AST_RADIUS)
; Ritorna A = 1 se entro il raggio, A = 0 altrimenti.
; =============================================================================
ast_check_near:
    ; dx in pixel = |W0 - W2| >> 6 (usiamo i byte alti * 4 come distanza rapida in unita' da 4 px, oppure / 64 esatto)
    sec
    lda AST_W0_LO
    sbc AST_W2_LO
    sta MATH_RESULT
    lda AST_W0_HI
    sbc AST_W2_HI
    sta MATH_RESULT+1
    jsr math_abs16
    ; >> 6: sposta verso sinistra di 2 su 24 bit oppure asl*2 sul byte alto -> valore in pixel in A!
    lda MATH_RESULT
    asl
    rol MATH_RESULT+1
    asl
    rol MATH_RESULT+1
    lda MATH_RESULT+1
    cmp AST_RADIUS
    bcc .ast_near_y
    lda #$00
    rts

.ast_near_y:
    sec
    lda AST_W1_LO
    sbc AST_W3_LO
    sta MATH_RESULT
    lda AST_W1_HI
    sbc AST_W3_HI
    sta MATH_RESULT+1
    jsr math_abs16
    lda MATH_RESULT
    asl
    rol MATH_RESULT+1
    asl
    rol MATH_RESULT+1
    lda MATH_RESULT+1
    cmp AST_RADIUS
    bcc .ast_near_yes
    lda #$00
    rts

.ast_near_yes:
    lda #$01
    rts

ast_center_safe:
    ldx #$00
.ast_cs_loop:
    lda AST_AS,x
    beq .ast_cs_next
    stx AST_IDX
    lda AST_AX_LO,x
    sta AST_W0_LO
    lda AST_AX_HI,x
    sta AST_W0_HI
    lda AST_AY_LO,x
    sta AST_W1_LO
    lda AST_AY_HI,x
    sta AST_W1_HI
    lda #AST_CENTER_X_LO
    sta AST_W2_LO
    lda #AST_CENTER_X_HI
    sta AST_W2_HI
    lda #AST_CENTER_Y_LO
    sta AST_W3_LO
    lda #AST_CENTER_Y_HI
    sta AST_W3_HI
    lda #40
    sta AST_RADIUS
    jsr ast_check_near
    beq .ast_cs_next_idx
    lda #$00
    rts
.ast_cs_next_idx:
    ldx AST_IDX
.ast_cs_next:
    inx
    cpx #AST_NAST
    bcc .ast_cs_loop
    lda #$01
    rts

; Colpisce asteroide I (indice in X): assegna punti, esplosione e divide se > 1
ast_hit_asteroid:
    stx AST_I
    lda AST_AX_LO,x
    sta AST_W0_LO
    lda AST_AX_HI,x
    sta AST_W0_HI
    lda AST_AY_LO,x
    sta AST_W1_LO
    lda AST_AY_HI,x
    sta AST_W1_HI
    lda AST_AS,x
    sta AST_SIZE_TMP
    jsr ast_start_expl

    lda AST_SIZE_TMP
    cmp #$03
    beq .ast_hit_pts_20
    cmp #$02
    beq .ast_hit_pts_50

    ; Piccolo -> 100 punti BCD ($00 basso, $01 alto)
    lda #$00
    ldx #$01
    jsr ast_hud_add_score
    jmp .ast_hit_sfx

.ast_hit_pts_20:
    lda #$20
    ldx #$00
    jsr ast_hud_add_score
    jmp .ast_hit_sfx

.ast_hit_pts_50:
    lda #$50
    ldx #$00
    jsr ast_hud_add_score

.ast_hit_sfx:
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx

    lda AST_SIZE_TMP
    cmp #$02
    bcc .ast_hit_clear

    sec
    sbc #$01
    sta AST_K                 ; nuova taglia (2 o 1)
    ldx AST_I
    sta AST_AS,x
    jsr math_rand
    and #$01
    ldx AST_I
    sta AST_AK,x
    lda #10
    jsr ast_set_speed

    ; Secondo frammento
    jsr ast_free_slot
    cmp #$FF
    beq .ast_hit_done
    tax
    lda AST_K
    sta AST_AS,x
    lda AST_W0_LO
    sta AST_AX_LO,x
    lda AST_W0_HI
    sta AST_AX_HI,x
    lda AST_W1_LO
    sta AST_AY_LO,x
    lda AST_W1_HI
    sta AST_AY_HI,x
    jsr math_rand
    and #$01
    sta AST_AK,x
    lda #12
    jsr ast_set_speed
    rts

.ast_hit_clear:
    ldx AST_I
    lda #$00
    sta AST_AS,x
.ast_hit_done:
    rts

; =============================================================================
; AGGIORNAMENTO MONDO DI GIOCO (asteroidi, proiettili, UFO, esplosioni, battito)
; =============================================================================
ast_world_update:
    ; --- 1. Muovi asteroidi ---
    ldx #$00
.ast_mv_ast:
    lda AST_AS,x
    beq .ast_mv_ast_next
    stx AST_I

    clc
    lda AST_AX_LO,x
    adc AST_AVX_LO,x
    sta AST_W2_LO
    lda AST_AX_HI,x
    adc AST_AVX_HI,x
    sta AST_W2_HI
    jsr ast_wrap_x_w2
    ldx AST_I
    lda AST_W2_LO
    sta AST_AX_LO,x
    lda AST_W2_HI
    sta AST_AX_HI,x

    clc
    lda AST_AY_LO,x
    adc AST_AVY_LO,x
    sta AST_W2_LO
    lda AST_AY_HI,x
    adc AST_AVY_HI,x
    sta AST_W2_HI
    jsr ast_wrap_y_w2
    ldx AST_I
    lda AST_W2_LO
    sta AST_AY_LO,x
    lda AST_W2_HI
    sta AST_AY_HI,x
.ast_mv_ast_next:
    inx
    cpx #AST_NAST
    bcc .ast_mv_ast

    ; --- 2. Proiettili + collisioni ---
    ldx #$00
.ast_mv_bul:
    lda AST_BL,x
    bne .ast_bul_active
    jmp .ast_bul_next
.ast_bul_active:
    stx AST_J
    clc
    lda AST_BX_LO,x
    adc AST_BVX_LO,x
    sta AST_W2_LO
    lda AST_BX_HI,x
    adc AST_BVX_HI,x
    sta AST_W2_HI
    jsr ast_wrap_x_w2
    ldx AST_J
    lda AST_W2_LO
    sta AST_BX_LO,x
    lda AST_W2_HI
    sta AST_BX_HI,x

    clc
    lda AST_BY_LO,x
    adc AST_BVY_LO,x
    sta AST_W2_LO
    lda AST_BY_HI,x
    adc AST_BVY_HI,x
    sta AST_W2_HI
    jsr ast_wrap_y_w2
    ldx AST_J
    lda AST_W2_LO
    sta AST_BY_LO,x
    lda AST_W2_HI
    sta AST_BY_HI,x

    dec AST_BL,x

    cpx #AST_NBP
    bcc .ast_bul_player
    jmp .ast_bul_ufo

.ast_bul_player:
    ; Proiettile giocatore contro asteroidi
    ldy #$00
.ast_bul_hit_ast:
    lda AST_AS,y
    beq .ast_bul_ast_next
    sty AST_I
    ldx AST_J
    lda AST_BX_LO,x
    sta AST_W0_LO
    lda AST_BX_HI,x
    sta AST_W0_HI
    lda AST_BY_LO,x
    sta AST_W1_LO
    lda AST_BY_HI,x
    sta AST_W1_HI

    lda AST_AX_LO,y
    sta AST_W2_LO
    lda AST_AX_HI,y
    sta AST_W2_HI
    lda AST_AY_LO,y
    sta AST_W3_LO
    lda AST_AY_HI,y
    sta AST_W3_HI

    lda AST_AS,y
    tax
    lda ast_rad_table,x
    sta AST_RADIUS
    jsr ast_check_near
    bne .ast_bul_hit_ok
    ldy AST_I
.ast_bul_ast_next:
    iny
    cpy #AST_NAST
    bcc .ast_bul_hit_ast

    ; Proiettile giocatore contro UFO
    lda AST_UON
    bne .ast_bul_chk_ufo
    jmp .ast_bul_next_j
.ast_bul_chk_ufo:
    ldx AST_J
    lda AST_BX_LO,x
    sta AST_W0_LO
    lda AST_BX_HI,x
    sta AST_W0_HI
    lda AST_BY_LO,x
    sta AST_W1_LO
    lda AST_BY_HI,x
    sta AST_W1_HI
    lda AST_UX_LO
    sta AST_W2_LO
    lda AST_UX_HI
    sta AST_W2_HI
    lda AST_UY_LO
    sta AST_W3_LO
    lda AST_UY_HI
    sta AST_W3_HI
    lda #AST_RUFO
    sta AST_RADIUS
    jsr ast_check_near
    bne .ast_bul_kill_ufo
    jmp .ast_bul_next_j
.ast_bul_kill_ufo:

    ldx AST_J
    lda #$00
    sta AST_BL,x
    sta AST_UON
    lda AST_UX_LO
    sta AST_W0_LO
    lda AST_UX_HI
    sta AST_W0_HI
    lda AST_UY_LO
    sta AST_W1_LO
    lda AST_UY_HI
    sta AST_W1_HI
    lda #$03
    jsr ast_start_expl
    lda #$00
    ldx #$02                  ; 200 punti BCD
    jsr ast_hud_add_score
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    jmp .ast_bul_next_j

.ast_bul_hit_ok:
    ldx AST_J
    lda #$00
    sta AST_BL,x
    ldx AST_I
    jsr ast_hit_asteroid
    jmp .ast_bul_next_j

.ast_bul_ufo:
    ; Proiettile UFO contro nave
    lda AST_SHIP_ON
    beq .ast_bul_next_j
    lda AST_INV
    bne .ast_bul_next_j
    ldx AST_J
    lda AST_BX_LO,x
    sta AST_W0_LO
    lda AST_BX_HI,x
    sta AST_W0_HI
    lda AST_BY_LO,x
    sta AST_W1_LO
    lda AST_BY_HI,x
    sta AST_W1_HI
    lda AST_SX_LO
    sta AST_W2_LO
    lda AST_SX_HI
    sta AST_W2_HI
    lda AST_SY_LO
    sta AST_W3_LO
    lda AST_SY_HI
    sta AST_W3_HI
    lda #AST_RSHIP + 2
    sta AST_RADIUS
    jsr ast_check_near
    beq .ast_bul_next_j
    ldx AST_J
    lda #$00
    sta AST_BL,x
    jsr ast_kill_ship

.ast_bul_next_j:
    ldx AST_J
.ast_bul_next:
    inx
    cpx #AST_NBT
    bcs .ast_ship_coll
    jmp .ast_mv_bul

    ; --- 3. Nave contro asteroidi e UFO ---
.ast_ship_coll:
    lda AST_SHIP_ON
    bne .ast_sc_chk_inv
    jmp .ast_ufo_step
.ast_sc_chk_inv:
    lda AST_INV
    beq .ast_sc_start
    jmp .ast_ufo_step
.ast_sc_start:

    ldx #$00
.ast_sc_loop:
    lda AST_AS,x
    beq .ast_sc_next
    stx AST_I
    lda AST_SX_LO
    sta AST_W0_LO
    lda AST_SX_HI
    sta AST_W0_HI
    lda AST_SY_LO
    sta AST_W1_LO
    lda AST_SY_HI
    sta AST_W1_HI
    lda AST_AX_LO,x
    sta AST_W2_LO
    lda AST_AX_HI,x
    sta AST_W2_HI
    lda AST_AY_LO,x
    sta AST_W3_LO
    lda AST_AY_HI,x
    sta AST_W3_HI
    lda AST_AS,x
    tay
    lda ast_rad_table,y
    clc
    adc #AST_RSHIP
    sta AST_RADIUS
    jsr ast_check_near
    beq .ast_sc_next_i
    ldx AST_I
    jsr ast_hit_asteroid
    jsr ast_kill_ship
    jmp .ast_ufo_step
.ast_sc_next_i:
    ldx AST_I
.ast_sc_next:
    inx
    cpx #AST_NAST
    bcc .ast_sc_loop

    lda AST_UON
    beq .ast_ufo_step
    lda AST_SX_LO
    sta AST_W0_LO
    lda AST_SX_HI
    sta AST_W0_HI
    lda AST_SY_LO
    sta AST_W1_LO
    lda AST_SY_HI
    sta AST_W1_HI
    lda AST_UX_LO
    sta AST_W2_LO
    lda AST_UX_HI
    sta AST_W2_HI
    lda AST_UY_LO
    sta AST_W3_LO
    lda AST_UY_HI
    sta AST_W3_HI
    lda #AST_RUFO + AST_RSHIP
    sta AST_RADIUS
    jsr ast_check_near
    beq .ast_ufo_step
    lda #$00
    sta AST_UON
    jsr ast_kill_ship

    ; --- 4. Disco volante (UFO) ---
.ast_ufo_step:
    lda AST_UON
    beq .ast_ufo_wait

    clc
    lda AST_UX_LO
    adc AST_UVX_LO
    sta AST_UX_LO
    lda AST_UX_HI
    adc AST_UVX_HI
    sta AST_UX_HI
    bmi .ast_ufo_off
    cmp #AST_PWX_HI
    bcc .ast_ufo_alive
.ast_ufo_off:
    lda #$00
    sta AST_UON
    lda #$F4
    sta AST_UT_LO
    lda #$01
    sta AST_UT_HI
    jmp .ast_expl_step

.ast_ufo_alive:
    lda AST_FRAME
    and #$0F
    bne .ast_ufo_fire_chk
    jsr math_rand
    and #$01
    beq .ast_ufo_dy_up
    clc
    lda AST_UY_HI
    adc #$01
    jmp .ast_ufo_dy_wrap
.ast_ufo_dy_up:
    sec
    lda AST_UY_HI
    sbc #$01
.ast_ufo_dy_wrap:
    sta AST_W2_HI
    lda AST_UY_LO
    sta AST_W2_LO
    jsr ast_wrap_y_w2
    lda AST_W2_LO
    sta AST_UY_LO
    lda AST_W2_HI
    sta AST_UY_HI

.ast_ufo_fire_chk:
    inc AST_UFIRE
    lda AST_UFIRE
    cmp #70
    bcc .ast_ufo_siren
    lda #$00
    sta AST_UFIRE
    lda AST_SHIP_ON
    beq .ast_ufo_siren
    jsr ast_ufo_fire

.ast_ufo_siren:
    lda AST_FRAME
    and #$0F
    bne .ast_expl_step
    lda #SID_SFX_UFO
    jsr sid_play_sfx
    jmp .ast_expl_step

.ast_ufo_wait:
    lda AST_SHIP_ON
    beq .ast_expl_step
    lda AST_UT_LO
    bne .ast_ufo_dec
    lda AST_UT_HI
    beq .ast_ufo_spawn
    dec AST_UT_HI
.ast_ufo_dec:
    dec AST_UT_LO
    jmp .ast_expl_step

.ast_ufo_spawn:
    jsr ast_count_active
    beq .ast_expl_step
    lda #$01
    sta AST_UON
    lda #$00
    sta AST_UFIRE
    jsr math_rand
    and #$1F
    clc
    adc #$04
    sta AST_UY_HI
    lda #$00
    sta AST_UY_LO

    jsr math_rand
    and #$01
    beq .ast_ufo_left
    lda #$FF
    sta AST_UX_LO
    lda #AST_PWX_HI - 1
    sta AST_UX_HI
    lda #(256 - 28)
    sta AST_UVX_LO
    lda #$FF
    sta AST_UVX_HI
    jmp .ast_expl_step
.ast_ufo_left:
    lda #$00
    sta AST_UX_LO
    sta AST_UX_HI
    lda #28
    sta AST_UVX_LO
    lda #$00
    sta AST_UVX_HI

    ; --- 5. Esplosioni ---
.ast_expl_step:
    ldx #$00
.ast_ex_upd:
    lda AST_EXT,x
    beq .ast_ex_next
    inc AST_EXT,x
    lda AST_EXT,x
    cmp #AST_EXLEN + 1
    bcc .ast_ex_next
    lda #$00
    sta AST_EXT,x
.ast_ex_next:
    inx
    cpx #AST_NEXPL
    bcc .ast_ex_upd

    ; --- 6. Battito di sottofondo e fine ondata ---
    jsr ast_count_active
    bne .ast_beat_step
    lda AST_UON
    bne .ast_beat_step
    inc AST_CLEAR_T
    lda AST_CLEAR_T
    cmp #90
    bcc .ast_world_done
    lda #$00
    sta AST_CLEAR_T
    lda AST_WAVE
    cmp #20
    bcs .ast_wave_keep
    inc AST_WAVE
.ast_wave_keep:
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
    jsr ast_new_wave
    ldx #$00
    lda #$00
.ast_clr_buls:
    sta AST_BL,x
    inx
    cpx #AST_NBT
    bcc .ast_clr_buls
    rts

.ast_beat_step:
    lda #$00
    sta AST_CLEAR_T
    lda AST_SHIP_ON
    beq .ast_world_done
    lda AST_BEAT_T
    beq .ast_beat_play
    dec AST_BEAT_T
    rts
.ast_beat_play:
    lda AST_BEAT_N
    and #$01
    beq .ast_beat_lo
    lda #SID_SFX_BEAT_HI
    jmp .ast_beat_go
.ast_beat_lo:
    lda #SID_SFX_BEAT_LO
.ast_beat_go:
    jsr sid_play_sfx
    inc AST_BEAT_N
    jsr ast_count_active
    asl
    sta AST_W0_LO
    lda #55
    sec
    sbc AST_W0_LO
    cmp #14
    bcs .ast_beat_store
    lda #14
.ast_beat_store:
    sta AST_BEAT_T
.ast_world_done:
    rts

; Spara dall'UFO in direzione approssimata della nave
ast_ufo_fire:
    ldx #AST_NBP
.ast_uf_scan:
    lda AST_BL,x
    beq .ast_uf_go
    inx
    cpx #AST_NBT
    bcc .ast_uf_scan
    rts
.ast_uf_go:
    stx AST_IDX
    ; Sceglie quadrante verso SX/SY + leggero rumore casuale
    lda AST_SX_HI
    cmp AST_UX_HI
    bcs .ast_uf_right
    ; Nave a sinistra (angoli 16..31)
    lda AST_SY_HI
    cmp AST_UY_HI
    bcs .ast_uf_dl
    lda #28
    jmp .ast_uf_jitter
.ast_uf_dl:
    lda #20
    jmp .ast_uf_jitter
.ast_uf_right:
    lda AST_SY_HI
    cmp AST_UY_HI
    bcs .ast_uf_dr
    lda #4
    jmp .ast_uf_jitter
.ast_uf_dr:
    lda #12
.ast_uf_jitter:
    sta AST_BEST_A
    jsr math_rand
    and #$07
    clc
    adc AST_BEST_A
    sec
    sbc #$03
    and #$1F
    sta AST_BEST_A

    ldx AST_IDX
    lda AST_UX_LO
    sta AST_BX_LO,x
    lda AST_UX_HI
    sta AST_BX_HI,x
    lda AST_UY_LO
    sta AST_BY_LO,x
    lda AST_UY_HI
    sta AST_BY_HI,x

    lda AST_BEST_A
    jsr math_dir32_x
    jsr ast_sext_a_w0
    ; x 4
    asl AST_W0_LO
    rol AST_W0_HI
    asl AST_W0_LO
    rol AST_W0_HI
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_BVX_LO,x
    lda AST_W0_HI
    sta AST_BVX_HI,x

    lda AST_BEST_A
    jsr math_dir32_y
    jsr ast_sext_a_w0
    asl AST_W0_LO
    rol AST_W0_HI
    asl AST_W0_LO
    rol AST_W0_HI
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_BVY_LO,x
    lda AST_W0_HI
    sta AST_BVY_HI,x

    lda #AST_SHOTLIFE
    sta AST_BL,x
    rts

; =============================================================================
; CONVERSIONE 10.6 -> COORDINATE VIC-II + DISEGNO VIA SPRITE MULTIPLEXER
; =============================================================================

; Converte W0 (X) -> ZP_TMP_X / ZP_TMP_HI e W1 (Y) -> ZP_TMP_Y
ast_coord_to_mux:
    ; X >> 6 = (W0_HI << 2) | (W0_LO >> 6)
    lda AST_W0_LO
    sta AST_W2_LO
    lda AST_W0_HI
    sta AST_W2_HI
    lda AST_W2_LO
    asl
    rol AST_W2_HI
    asl
    rol AST_W2_HI
    lda AST_W2_HI
    sta AST_W3_LO
    lda AST_W0_HI
    lsr
    lsr
    lsr
    lsr
    lsr
    lsr
    sta AST_W3_HI
    clc
    lda AST_W3_LO
    adc #12
    sta ZP_TMP_X
    lda AST_W3_HI
    adc #$00
    sta ZP_TMP_HI

    ; Y >> 6 + 40
    lda AST_W1_LO
    sta AST_W2_LO
    lda AST_W1_HI
    sta AST_W2_HI
    lda AST_W2_LO
    asl
    rol AST_W2_HI
    asl
    rol AST_W2_HI
    lda AST_W2_HI
    clc
    adc #40
    sta ZP_TMP_Y
    rts

ast_draw_all:
    jsr mux_begin_frame

    ; 1. Asteroidi
    ldx #$00
.ast_dr_ast:
    lda AST_AS,x
    beq .ast_dr_ast_next
    stx AST_I
    lda AST_AX_LO,x
    sta AST_W0_LO
    lda AST_AX_HI,x
    sta AST_W0_HI
    lda AST_AY_LO,x
    sta AST_W1_LO
    lda AST_AY_HI,x
    sta AST_W1_HI
    jsr ast_coord_to_mux

    ldx AST_I
    ldy #AST_COL_AST_LARGE
    lda AST_AS,x
    cmp #$01
    bne .ast_dr_ast_blk
    ldy #AST_COL_AST_SMALL
.ast_dr_ast_blk:
    lda #3
    sec
    sbc AST_AS,x
    asl
    clc
    adc AST_AK,x
    clc
    adc #AST_BLOCK_AST_BASE
    jsr mux_add_sprite
    ldx AST_I
.ast_dr_ast_next:
    inx
    cpx #AST_NAST
    bcc .ast_dr_ast

    ; 2. Nave giocatore (lampeggio durante invulnerabilita')
    lda AST_SHIP_ON
    beq .ast_dr_ufo
    lda AST_INV
    beq .ast_dr_ship_vis
    lda AST_FRAME
    and #$04
    beq .ast_dr_ufo
.ast_dr_ship_vis:
    lda AST_SX_LO
    sta AST_W0_LO
    lda AST_SX_HI
    sta AST_W0_HI
    lda AST_SY_LO
    sta AST_W1_LO
    lda AST_SY_HI
    sta AST_W1_HI
    jsr ast_coord_to_mux
    ldy #AST_COL_SHIP
    lda AST_THRUSTING
    beq .ast_dr_ship_go
    ldy #AST_COL_THRUST
.ast_dr_ship_go:
    lda #AST_BLOCK_SHIP_BASE
    clc
    adc AST_SA
    jsr mux_add_sprite

    ; 3. UFO
.ast_dr_ufo:
    lda AST_UON
    beq .ast_dr_shots
    lda AST_UX_LO
    sta AST_W0_LO
    lda AST_UX_HI
    sta AST_W0_HI
    lda AST_UY_LO
    sta AST_W1_LO
    lda AST_UY_HI
    sta AST_W1_HI
    jsr ast_coord_to_mux
    ldy #AST_COL_UFO
    lda #AST_BLOCK_UFO
    jsr mux_add_sprite

    ; 4. Proiettili
.ast_dr_shots:
    ldx #$00
.ast_dr_shot_loop:
    lda AST_BL,x
    beq .ast_dr_shot_next
    stx AST_I
    lda AST_BX_LO,x
    sta AST_W0_LO
    lda AST_BX_HI,x
    sta AST_W0_HI
    lda AST_BY_LO,x
    sta AST_W1_LO
    lda AST_BY_HI,x
    sta AST_W1_HI
    jsr ast_coord_to_mux
    ldx AST_I
    ldy #AST_COL_SHOT_P
    cpx #AST_NBP
    bcc .ast_dr_shot_go
    ldy #AST_COL_SHOT_U
.ast_dr_shot_go:
    lda #AST_BLOCK_SHOT
    jsr mux_add_sprite
    ldx AST_I
.ast_dr_shot_next:
    inx
    cpx #AST_NBT
    bcc .ast_dr_shot_loop

    ; 5. Esplosioni
    ldx #$00
.ast_dr_ex_loop:
    lda AST_EXT,x
    beq .ast_dr_ex_next
    stx AST_I
    lda AST_EXX_LO,x
    sta AST_W0_LO
    lda AST_EXX_HI,x
    sta AST_W0_HI
    lda AST_EXY_LO,x
    sta AST_W1_LO
    lda AST_EXY_HI,x
    sta AST_W1_HI
    jsr ast_coord_to_mux
    ldx AST_I
    lda AST_EXT,x
    sec
    sbc #$01
    lsr
    lsr
    and #$03
    clc
    adc #AST_BLOCK_EXPL_BASE
    ldy #AST_COL_EXPL
    jsr mux_add_sprite
    ldx AST_I
.ast_dr_ex_next:
    inx
    cpx #AST_NEXPL
    bcc .ast_dr_ex_loop

    jsr mux_publish
    lda AST_HUD_DIRTY
    beq .ast_dr_msgs
    jsr ast_hud_draw
.ast_dr_msgs:
    jsr ast_hud_tick_msg
    rts
