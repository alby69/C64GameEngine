; =============================================================================
; ASTEROIDI (C64 GAME ENGINE) - ast_player.asm
; =============================================================================
; Input multi-tasto + joystick, rotazione a 32 angoli, propulsione a 16 bit
; con attrito, iperspazio e spari del giocatore.
; =============================================================================

; -----------------------------------------------------------------------------
; ast_read_input - Combina joystick (porta 1/2) e matrice tastiera
; Risultato in AST_INP e A:
;   bit 0 ($01) = ruota a sinistra (O / A / JOY_LEFT)
;   bit 1 ($02) = ruota a destra   (P / D / JOY_RIGHT)
;   bit 2 ($04) = propulsione      (Q / W / JOY_UP)
;   bit 3 ($08) = sparo            (SPAZIO / JOY_FIRE)
;   bit 4 ($10) = iperspazio       (H / JOY_DOWN)
; -----------------------------------------------------------------------------
ast_read_input:
    jsr input_read_joy_any
    jsr input_read_kbd

    lda #$00
    sta AST_INP

    ; Sinistra: JOY_LEFT oppure O oppure A
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .ast_in_left
    lda #4                  ; O nella matrice C64 reale (riga 4, col $40)
    ldx #$40
    jsr input_key_matrix
    bne .ast_in_left
    lda #2                  ; A (riga 2, col $01)
    ldx #$01
    jsr input_key_matrix
    beq .ast_in_chk_r
.ast_in_left:
    lda AST_INP
    ora #$01
    sta AST_INP

.ast_in_chk_r:
    ; Destra: JOY_RIGHT oppure P oppure D
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .ast_in_right
    lda #5                  ; P nella matrice C64 reale (riga 5, col $02)
    ldx #$02
    jsr input_key_matrix
    bne .ast_in_right
    lda #2                  ; D (riga 2, col $04)
    ldx #$04
    jsr input_key_matrix
    beq .ast_in_chk_up
.ast_in_right:
    lda AST_INP
    ora #$02
    sta AST_INP

.ast_in_chk_up:
    ; Motore: JOY_UP oppure Q oppure W
    lda #JOY_UP
    jsr input_is_pressed
    bne .ast_in_thrust
    lda #1                  ; Q (riga 1, col $01 nella tabella engine)
    ldx #$01
    jsr input_key_matrix
    bne .ast_in_thrust
    lda #7                  ; Q (riga 7, col $40 hardware C64)
    ldx #$40
    jsr input_key_matrix
    bne .ast_in_thrust
    lda #1                  ; W (riga 1, col $02)
    ldx #$02
    jsr input_key_matrix
    beq .ast_in_chk_fire
.ast_in_thrust:
    lda AST_INP
    ora #$04
    sta AST_INP
    lda #$01
    sta AST_THRUSTING
    jmp .ast_in_fire_test

.ast_in_chk_fire:
    lda #$00
    sta AST_THRUSTING

.ast_in_fire_test:
    ; Sparo: JOY_FIRE oppure SPAZIO
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .ast_in_fire
    lda #4                  ; SPAZIO (riga 4, col $04 nella tabella engine)
    ldx #$04
    jsr input_key_matrix
    bne .ast_in_fire
    lda #7                  ; SPAZIO (riga 7, col $10 hardware C64)
    ldx #$10
    jsr input_key_matrix
    beq .ast_in_chk_hyp
.ast_in_fire:
    lda AST_INP
    ora #$08
    sta AST_INP

.ast_in_chk_hyp:
    ; Iperspazio: JOY_DOWN oppure H
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .ast_in_hyp
    lda #2                  ; H (riga 2, col $20)
    ldx #$20
    jsr input_key_matrix
    bne .ast_in_hyp
    lda #3                  ; H hardware C64 (riga 3, col $20)
    ldx #$20
    jsr input_key_matrix
    beq .ast_in_done
.ast_in_hyp:
    lda AST_INP
    ora #$10
    sta AST_INP

.ast_in_done:
    lda AST_INP
    rts

; -----------------------------------------------------------------------------
; ast_new_ship - Posiziona la nave al centro con invulnerabilita' iniziale
; -----------------------------------------------------------------------------
ast_new_ship:
    lda #AST_CENTER_X_LO
    sta AST_SX_LO
    lda #AST_CENTER_X_HI
    sta AST_SX_HI
    lda #AST_CENTER_Y_LO
    sta AST_SY_LO
    lda #AST_CENTER_Y_HI
    sta AST_SY_HI

    lda #$00
    sta AST_SVX_LO
    sta AST_SVX_HI
    sta AST_SVY_LO
    sta AST_SVY_HI
    sta AST_SA

    lda #$01
    sta AST_SHIP_ON
    lda #90
    sta AST_INV
    rts

; -----------------------------------------------------------------------------
; ast_kill_ship - Distrugge la nave e scala una vita
; -----------------------------------------------------------------------------
ast_kill_ship:
    lda #$00
    sta AST_SHIP_ON

    lda AST_SX_LO
    sta AST_W0_LO
    lda AST_SX_HI
    sta AST_W0_HI
    lda AST_SY_LO
    sta AST_W1_LO
    lda AST_SY_HI
    sta AST_W1_HI
    lda #$03
    jsr ast_start_expl

    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx

    lda #110
    sta AST_DEAD_T

    lda AST_LIVES
    beq .ast_kill_hud
    dec AST_LIVES
.ast_kill_hud:
    lda #$01
    sta AST_HUD_DIRTY
    rts

; -----------------------------------------------------------------------------
; ast_fire_shot - Cerca uno slot libero (0..AST_NBP-1) e lancia il colpo
; -----------------------------------------------------------------------------
ast_fire_shot:
    ldx #$00
.ast_fire_scan:
    lda AST_BL,x
    beq .ast_fire_spawn
    inx
    cpx #AST_NBP
    bcc .ast_fire_scan
    rts

.ast_fire_spawn:
    stx AST_IDX

    ; BX = SX + dx*32 (offset muso nave)
    lda AST_SA
    jsr math_dir32_x
    jsr ast_mul_dir_16        ; risultato in AST_W0_LO/HI (dir * 16)
    clc
    lda AST_SX_LO
    adc AST_W0_LO
    sta AST_W2_LO
    lda AST_SX_HI
    adc AST_W0_HI
    sta AST_W2_HI
    jsr ast_wrap_x_w2
    ldx AST_IDX
    lda AST_W2_LO
    sta AST_BX_LO,x
    lda AST_W2_HI
    sta AST_BX_HI,x

    ; BY = SY + dy*16
    lda AST_SA
    jsr math_dir32_y
    jsr ast_mul_dir_16
    clc
    lda AST_SY_LO
    adc AST_W0_LO
    sta AST_W2_LO
    lda AST_SY_HI
    adc AST_W0_HI
    sta AST_W2_HI
    jsr ast_wrap_y_w2
    ldx AST_IDX
    lda AST_W2_LO
    sta AST_BY_LO,x
    lda AST_W2_HI
    sta AST_BY_HI,x

    ; BVX = dir_x * 16, BVY = dir_y * 16
    lda AST_SA
    jsr math_dir32_x
    jsr ast_mul_dir_16
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_BVX_LO,x
    lda AST_W0_HI
    sta AST_BVX_HI,x

    lda AST_SA
    jsr math_dir32_y
    jsr ast_mul_dir_16
    ldx AST_IDX
    lda AST_W0_LO
    sta AST_BVY_LO,x
    lda AST_W0_HI
    sta AST_BVY_HI,x

    lda #AST_SHOTLIFE
    sta AST_BL,x

    lda #SID_SFX_LASER
    jsr sid_play_sfx
    rts

; -----------------------------------------------------------------------------
; ast_player_update - Rotazione, spinta, attrito, iperspazio e sparo
; -----------------------------------------------------------------------------
ast_player_update:
    lda AST_SHIP_ON
    bne .ast_pl_alive
    jmp .ast_pl_respawn

.ast_pl_alive:
    ; Rotazione con cadenza AST_ROTSPD
    lda AST_INP
    and #$03
    beq .ast_pl_no_rot

    clc
    lda AST_ROT_T
    adc AST_DTF
    sta AST_ROT_T
    cmp #AST_ROTSPD
    bcc .ast_pl_thrust

    lda #$00
    sta AST_ROT_T
    lda AST_INP
    and #$01
    beq .ast_pl_rot_r
    lda AST_SA
    clc
    adc #31
    and #$1F
    sta AST_SA
.ast_pl_rot_r:
    lda AST_INP
    and #$02
    beq .ast_pl_thrust
    lda AST_SA
    clc
    adc #1
    and #$1F
    sta AST_SA
    jmp .ast_pl_thrust

.ast_pl_no_rot:
    lda #AST_ROTSPD
    sta AST_ROT_T

.ast_pl_thrust:
    lda AST_INP
    and #$04
    beq .ast_pl_damp

    ; Aggiunge vettore direzione esteso con segno a SVX/SVY
    lda AST_SA
    jsr math_dir32_x
    jsr ast_sext_a_w0
    clc
    lda AST_SVX_LO
    adc AST_W0_LO
    sta AST_SVX_LO
    lda AST_SVX_HI
    adc AST_W0_HI
    sta AST_SVX_HI
    jsr ast_clamp_svx

    lda AST_SA
    jsr math_dir32_y
    jsr ast_sext_a_w0
    clc
    lda AST_SVY_LO
    adc AST_W0_LO
    sta AST_SVY_LO
    lda AST_SVY_HI
    adc AST_W0_HI
    sta AST_SVY_HI
    jsr ast_clamp_svy

    lda AST_FRAME
    and #$07
    bne .ast_pl_damp
    lda #SID_SFX_THRUST
    jsr sid_play_sfx

.ast_pl_damp:
    ; Attrito dolce ogni 4 frame
    lda AST_FRAME
    and #$03
    bne .ast_pl_move
    lda AST_SVX_LO
    sta AST_W0_LO
    lda AST_SVX_HI
    sta AST_W0_HI
    jsr ast_damp_w0
    lda AST_W0_LO
    sta AST_SVX_LO
    lda AST_W0_HI
    sta AST_SVX_HI

    lda AST_SVY_LO
    sta AST_W0_LO
    lda AST_SVY_HI
    sta AST_W0_HI
    jsr ast_damp_w0
    lda AST_W0_LO
    sta AST_SVY_LO
    lda AST_W0_HI
    sta AST_SVY_HI

.ast_pl_move:
    clc
    lda AST_SX_LO
    adc AST_SVX_LO
    sta AST_W2_LO
    lda AST_SX_HI
    adc AST_SVX_HI
    sta AST_W2_HI
    jsr ast_wrap_x_w2
    lda AST_W2_LO
    sta AST_SX_LO
    lda AST_W2_HI
    sta AST_SX_HI

    clc
    lda AST_SY_LO
    adc AST_SVY_LO
    sta AST_W2_LO
    lda AST_SY_HI
    adc AST_SVY_HI
    sta AST_W2_HI
    jsr ast_wrap_y_w2
    lda AST_W2_LO
    sta AST_SY_LO
    lda AST_W2_HI
    sta AST_SY_HI

    ; Sparo (fronte di salita)
    lda AST_INP
    and #$08
    beq .ast_pl_fire_rel
    lda AST_FIRE_OLD
    bne .ast_pl_hyper
    jsr ast_fire_shot
    lda #$01
    sta AST_FIRE_OLD
    jmp .ast_pl_hyper
.ast_pl_fire_rel:
    lda #$00
    sta AST_FIRE_OLD

.ast_pl_hyper:
    lda AST_INP
    and #$10
    beq .ast_pl_hyp_rel
    lda AST_HYP_OLD
    bne .ast_pl_inv
    lda #$01
    sta AST_HYP_OLD
    jsr ast_hyperspace
    jmp .ast_pl_inv
.ast_pl_hyp_rel:
    lda #$00
    sta AST_HYP_OLD

.ast_pl_inv:
    lda AST_INV
    beq .ast_pl_done
    dec AST_INV
.ast_pl_done:
    rts

.ast_pl_respawn:
    lda #$01
    sta AST_FIRE_OLD
    lda AST_DEAD_T
    beq .ast_pl_chk_lives
    dec AST_DEAD_T
    rts

.ast_pl_chk_lives:
    lda AST_LIVES
    beq .ast_pl_gameover
    jsr ast_center_safe
    beq .ast_pl_done
    jsr ast_new_ship
    rts

.ast_pl_gameover:
    lda AST_OVER_T
    bne .ast_pl_done
    lda #$01
    sta AST_OVER_T
    sta AST_MSG_T
    lda #$02
    sta AST_MSG_K
    lda #160
    sta AST_MSG_T
    rts

; -----------------------------------------------------------------------------
; ast_hyperspace - Teletrasporto casuale (rischio 1/8 di guasto)
; -----------------------------------------------------------------------------
ast_hyperspace:
    jsr math_rand
    and #$3F                  ; 0..63 -> * 256 ($0000..$3F00 < $5000)
    clc
    adc #$08
    sta AST_SX_HI
    lda #$00
    sta AST_SX_LO

    jsr math_rand
    and #$1F                  ; 0..31 -> $04..$23 * 256
    clc
    adc #$04
    sta AST_SY_HI
    lda #$00
    sta AST_SY_LO

    lda #$00
    sta AST_SVX_LO
    sta AST_SVX_HI
    sta AST_SVY_LO
    sta AST_SVY_HI

    lda #SID_SFX_HYPERSPACE
    jsr sid_play_sfx

    jsr math_rand
    and #$07
    bne .ast_hyp_ok
    jsr ast_kill_ship
.ast_hyp_ok:
    rts
