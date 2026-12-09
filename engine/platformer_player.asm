; =============================================================================
; C64 GAME ENGINE - platformer_player.asm
; =============================================================================
; Macchina a stati generica del giocatore per giochi platformer con scale,
; salti parabolici, pendenze a gradini (stepped tiles) e allineamento automatico
; alle scale.
;
; Si abilita definendo ENGINE_USE_PLATFORMER_PLAYER = 1 prima di !src "engine.asm".
; Richiede: ENGINE_USE_TILE_COLLISION_EXT = 1 (e sprite_mux o sprite_mgr).
;
; Stati (PPLY_STATE):
;   PPLY_STATE_IDLE  = 0
;   PPLY_STATE_WALK  = 1
;   PPLY_STATE_CLIMB = 2
;   PPLY_STATE_JUMP  = 3
;
; API:
;   pply_init    ZP_TMP_X/HI, ZP_TMP_Y = spawn, A = base blk, X = col, Y = hw slot ($FF=mux)
;   pply_update  legge input.asm, aggiorna stato/fisica/animazione giocatore
;   pply_draw    disegna giocatore via sprite_mux o sprite_mgr
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; pply_init
; Input: ZP_TMP_X/HI, ZP_TMP_Y = posizione iniziale
;        A = blocco grafico base ($80+), X = colore (0-15), Y = slot ($FF=mux)
; -----------------------------------------------------------------------------
pply_init:
    sta PPLY_BASE_BLK
    stx PPLY_COLOR
    sty PPLY_SPR_SLOT

    lda ZP_TMP_X
    sta PPLY_X_LO
    lda ZP_TMP_HI
    sta PPLY_X_HI
    lda ZP_TMP_Y
    sta PPLY_Y

    lda #PPLY_STATE_IDLE
    sta PPLY_STATE
    lda #$00
    sta PPLY_VY
    sta PPLY_FACING
    sta PPLY_ANIM_TMR
    sta PPLY_ANIM_FRM
    sta PPLY_GRAV_CNT
    sta PPLY_MOVE_FLAGS
    lda #$01
    sta PPLY_ON_GROUND
    sta PPLY_WALK_SPD
    sta PPLY_CLIMB_SPD
    lda #$FC                    ; -4 px/frame impulso salto
    sta PPLY_JUMP_VEL
    lda #$03                    ; gravita' ogni 3 frame (arco fluido)
    sta PPLY_GRAV_DIV
    lda #12
    sta PPLY_PROBE_W

    ; Limiti orizzontali standard schermo C64 (24..316)
    lda #28
    sta PPLY_MIN_X_LO
    lda #$00
    sta PPLY_MIN_X_HI
    lda #<312
    sta PPLY_MAX_X_LO
    lda #>312
    sta PPLY_MAX_X_HI
    rts

; -----------------------------------------------------------------------------
; .pply_probe_feet (interno) - Imposta sonda al centro piedi (X + PROBE_W, Y + A)
; -----------------------------------------------------------------------------
.pply_probe_feet:
    sta ZP_TMP4
    lda PPLY_X_LO
    clc
    adc PPLY_PROBE_W
    sta ZP_TMP_X
    lda PPLY_X_HI
    adc #$00
    sta ZP_TMP_HI
    lda PPLY_Y
    clc
    adc ZP_TMP4
    sta ZP_TMP_Y
    rts

; -----------------------------------------------------------------------------
; .pply_move_horiz (interno) - Legge LEFT/RIGHT (joy + WASD) e muove con clamp
; -----------------------------------------------------------------------------
.pply_move_horiz:
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .pply_go_left
    lda #$41                    ; 'A'
    jsr input_key_pressed
    bne .pply_go_left

    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .pply_go_right
    lda #$44                    ; 'D'
    jsr input_key_pressed
    bne .pply_go_right

    lda #$00                    ; nessun movimento
    rts

.pply_go_left:
    lda #$01
    sta PPLY_FACING
    lda PPLY_X_LO
    sec
    sbc PPLY_WALK_SPD
    sta PPLY_X_LO
    lda PPLY_X_HI
    sbc #$00
    sta PPLY_X_HI

    ; Clamp minimo 16-bit
    lda PPLY_X_HI
    cmp PPLY_MIN_X_HI
    bcc .pply_clamp_min
    bne .pply_moved_yes
    lda PPLY_X_LO
    cmp PPLY_MIN_X_LO
    bcs .pply_moved_yes
.pply_clamp_min:
    lda PPLY_MIN_X_LO
    sta PPLY_X_LO
    lda PPLY_MIN_X_HI
    sta PPLY_X_HI
    jmp .pply_moved_yes

.pply_go_right:
    lda #$00
    sta PPLY_FACING
    lda PPLY_X_LO
    clc
    adc PPLY_WALK_SPD
    sta PPLY_X_LO
    lda PPLY_X_HI
    adc #$00
    sta PPLY_X_HI

    ; Clamp massimo 16-bit
    lda PPLY_X_HI
    cmp PPLY_MAX_X_HI
    bcc .pply_moved_yes
    bne .pply_clamp_max
    lda PPLY_X_LO
    cmp PPLY_MAX_X_LO
    bcc .pply_moved_yes
    beq .pply_moved_yes
.pply_clamp_max:
    lda PPLY_MAX_X_LO
    sta PPLY_X_LO
    lda PPLY_MAX_X_HI
    sta PPLY_X_HI

.pply_moved_yes:
    lda #$01
    rts

; -----------------------------------------------------------------------------
; .pply_check_up / .pply_check_down / .pply_check_jump (helper input)
; -----------------------------------------------------------------------------
.pply_check_up:
    lda #JOY_UP
    jsr input_is_pressed
    bne .pply_in_yes
    lda #$57                    ; 'W'
    jsr input_key_pressed
    bne .pply_in_yes
    lda #$00
    rts

.pply_check_down:
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .pply_in_yes
    lda #$53                    ; 'S'
    jsr input_key_pressed
    bne .pply_in_yes
    lda #$00
    rts

.pply_check_jump:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .pply_in_yes
    lda #$20                    ; SPACE
    jsr input_key_pressed
    bne .pply_in_yes
    lda #$00
    rts

.pply_in_yes:
    lda #$01
    rts

; -----------------------------------------------------------------------------
; .pply_snap_ladder_x (interno) - Allinea X giocatore al centro ZP_RESULT_LO/HI
; -----------------------------------------------------------------------------
.pply_snap_ladder_x:
    lda ZP_RESULT_LO
    sec
    sbc PPLY_PROBE_W
    sta PPLY_X_LO
    lda ZP_RESULT_HI
    sbc #$00
    sta PPLY_X_HI
    rts

; -----------------------------------------------------------------------------
; pply_update - Aggiorna la macchina a stati finiti del giocatore
; -----------------------------------------------------------------------------
pply_update:
    lda PPLY_MOVE_FLAGS
    and #$01
    beq .pply_dispatch
    rts

.pply_dispatch:
    lda PPLY_STATE
    cmp #PPLY_STATE_JUMP
    bne .pply_chk_climb
    jmp .pply_do_jump
.pply_chk_climb:
    cmp #PPLY_STATE_CLIMB
    bne .pply_do_ground
    jmp .pply_do_climb

; --- STATI A TERRA: IDLE / WALK ---
.pply_do_ground:
    ; 1. Salto?
    jsr .pply_check_jump
    beq .pply_chk_up_lad
    lda PPLY_JUMP_VEL
    sta PPLY_VY
    lda #$00
    sta PPLY_ON_GROUND
    sta PPLY_GRAV_CNT
    lda #PPLY_STATE_JUMP
    sta PPLY_STATE
    rts

.pply_chk_up_lad:
    ; 2. Salita scala? (sonda al corpo Y+14)
    jsr .pply_check_up
    beq .pply_chk_dn_lad
    lda #14
    jsr .pply_probe_feet
    jsr check_tile_ladder
    cmp #$01                    ; solo scala normale ($02)
    bne .pply_chk_dn_lad
    jsr .pply_snap_ladder_x
    lda #PPLY_STATE_CLIMB
    sta PPLY_STATE
    lda #$00
    sta PPLY_ON_GROUND
    rts

.pply_chk_dn_lad:
    ; 3. Discesa scala? (sonda sotto i piedi Y+24)
    jsr .pply_check_down
    beq .pply_ground_walk
    lda #24
    jsr .pply_probe_feet
    jsr check_tile_ladder
    cmp #$01
    bne .pply_ground_walk
    jsr .pply_snap_ladder_x
    lda PPLY_Y
    clc
    adc #$04
    sta PPLY_Y
    lda #PPLY_STATE_CLIMB
    sta PPLY_STATE
    lda #$00
    sta PPLY_ON_GROUND
    rts

.pply_ground_walk:
    jsr .pply_move_horiz
    beq .pply_is_idle
    lda #PPLY_STATE_WALK
    sta PPLY_STATE
    inc PPLY_ANIM_TMR
    lda PPLY_ANIM_TMR
    cmp #$06
    bcc .pply_ground_floor
    lda #$00
    sta PPLY_ANIM_TMR
    lda PPLY_ANIM_FRM
    eor #$01
    sta PPLY_ANIM_FRM
    jmp .pply_ground_floor

.pply_is_idle:
    lda #PPLY_STATE_IDLE
    sta PPLY_STATE
    lda #$00
    sta PPLY_ANIM_FRM

.pply_ground_floor:
    ; Verifica appoggio su trave o cima scala (TCOLL_SOLID oppure TCOLL_LADDER)
    lda #21
    jsr .pply_probe_feet
    jsr check_tile_below
    bcs .pply_stay_ground
    cmp #TCOLL_LADDER
    beq .pply_stay_ground

    ; Controlla se la trave sale di 1 px (percorsi inclinati in salita)
    lda #20
    jsr .pply_probe_feet
    jsr check_tile_below
    bcc .pply_chk_step_dn
    dec PPLY_Y
    lda #$01
    sta PPLY_ON_GROUND
    rts

.pply_chk_step_dn:
    ; Controlla se la trave scende di 1 o 2 px
    lda #23
    jsr .pply_probe_feet
    jsr check_tile_below
    bcc .pply_start_fall
    inc PPLY_Y
    lda #$01
    sta PPLY_ON_GROUND
    rts

.pply_stay_ground:
    tya
    asl
    asl
    asl
    clc
    adc #29
    sta PPLY_Y
    lda #$01
    sta PPLY_ON_GROUND
    rts

.pply_start_fall:
    lda #$00
    sta PPLY_VY
    sta PPLY_ON_GROUND
    sta PPLY_GRAV_CNT
    lda #PPLY_STATE_JUMP
    sta PPLY_STATE
    rts

; --- STATO CLIMB (SCALA) ---
.pply_do_climb:
    jsr .pply_check_up
    beq .pply_climb_dn
    lda PPLY_Y
    sec
    sbc PPLY_CLIMB_SPD
    sta PPLY_Y
    inc PPLY_ANIM_TMR
    lda PPLY_ANIM_TMR
    and #$04
    lsr
    lsr
    sta PPLY_ANIM_FRM

    ; Uscita cima scala: se sopra i piedi non c'e' piu' scala ma ai piedi si'/solido
    lda #17
    jsr .pply_probe_feet
    jsr check_tile_ladder
    cmp #$01
    beq .pply_climb_done
    lda #21
    jsr .pply_probe_feet
    jsr check_tile_below
    bcs .pply_climb_snap_top
    cmp #TCOLL_LADDER
    bne .pply_climb_done
.pply_climb_snap_top:
    tya
    asl
    asl
    asl
    clc
    adc #29
    sta PPLY_Y
    lda #PPLY_STATE_IDLE
    sta PPLY_STATE
    lda #$01
    sta PPLY_ON_GROUND
.pply_climb_done:
    rts

.pply_climb_dn:
    jsr .pply_check_down
    beq .pply_climb_side
    lda PPLY_Y
    clc
    adc PPLY_CLIMB_SPD
    sta PPLY_Y
    inc PPLY_ANIM_TMR
    lda PPLY_ANIM_TMR
    and #$04
    lsr
    lsr
    sta PPLY_ANIM_FRM

    ; Arrivato al piano inferiore solido?
    lda #21
    jsr .pply_probe_feet
    jsr check_tile_below
    bcc .pply_climb_done
    tya
    asl
    asl
    asl
    clc
    adc #29
    sta PPLY_Y
    lda #PPLY_STATE_IDLE
    sta PPLY_STATE
    lda #$01
    sta PPLY_ON_GROUND
    rts

.pply_climb_side:
    ; Se i piedi poggiano su una piattaforma o cima scala, consenti di staccarsi lateralmente
    lda #21
    jsr .pply_probe_feet
    jsr check_tile_below
    bcs .pply_climb_can_side
    cmp #TCOLL_LADDER
    bne .pply_climb_done
.pply_climb_can_side:
    jsr .pply_move_horiz
    beq .pply_climb_done
    lda #PPLY_STATE_WALK
    sta PPLY_STATE
    lda #$01
    sta PPLY_ON_GROUND
    rts

; --- STATO JUMP (SALTO / CADUTA PARABOLICA) ---
.pply_do_jump:
    jsr .pply_move_horiz

    ; Applica VY alla Y del giocatore
    lda PPLY_Y
    clc
    adc PPLY_VY
    cmp #50
    bcs .pply_jmp_y_ok
    lda #50
.pply_jmp_y_ok:
    sta PPLY_Y

    ; Gravita' temporizzata con PPLY_GRAV_DIV
    inc PPLY_GRAV_CNT
    lda PPLY_GRAV_CNT
    cmp PPLY_GRAV_DIV
    bcc .pply_jmp_land_chk
    lda #$00
    sta PPLY_GRAV_CNT
    lda PPLY_VY
    clc
    adc #$01
    bmi .pply_jmp_vy_set
    cmp #$04
    bcc .pply_jmp_vy_set
    lda #$04
.pply_jmp_vy_set:
    sta PPLY_VY

.pply_jmp_land_chk:
    ; Controlla atterraggio solo in fase di discesa (VY >= 0)
    lda PPLY_VY
    bmi .pply_jmp_done
    lda #21
    jsr .pply_probe_feet
    jsr check_tile_below
    bcs .pply_jmp_land
    cmp #TCOLL_LADDER
    bne .pply_jmp_done
.pply_jmp_land:

    ; Snappa sul bordo superiore della trave
    tya
    asl
    asl
    asl
    clc
    adc #29
    sta PPLY_Y
    lda #$00
    sta PPLY_VY
    lda #$01
    sta PPLY_ON_GROUND
    lda #PPLY_STATE_IDLE
    sta PPLY_STATE
.pply_jmp_done:
    rts

; -----------------------------------------------------------------------------
; pply_draw - Disegna il giocatore usando sprite_mux (se attivo) o sprite_mgr
; Offset blocchi rispetto a PPLY_BASE_BLK:
;   +0/+1 = Camminata Destra, +2/+3 = Camminata Sinistra,
;   +4    = Salto Destra,     +5    = Salto Sinistra,
;   +6/+7 = Arrampicata scala
; -----------------------------------------------------------------------------
pply_draw:
    lda PPLY_BASE_BLK
    clc
    adc PPLY_ANIM_FRM
    ldx PPLY_STATE
    cpx #PPLY_STATE_CLIMB
    bne .pply_chk_jmp_blk
    lda PPLY_BASE_BLK
    clc
    adc #$06
    adc PPLY_ANIM_FRM
    jmp .pply_emit_spr
.pply_chk_jmp_blk:
    cpx #PPLY_STATE_JUMP
    bne .pply_chk_dir_blk
    lda PPLY_BASE_BLK
    clc
    adc #$04
    clc
    adc PPLY_FACING
    jmp .pply_emit_spr
.pply_chk_dir_blk:
    ldx PPLY_FACING
    beq .pply_emit_spr
    clc
    adc #$02                    ; blocchi rivolti a sinistra
.pply_emit_spr:
    sta ZP_TMP

    lda PPLY_SPR_SLOT
    cmp #$FF
    bne .pply_draw_hw

!ifdef ENGINE_USE_SPRITE_MUX {
    lda PPLY_X_LO
    sta ZP_TMP_X
    lda PPLY_X_HI
    sta ZP_TMP_HI
    lda PPLY_Y
    sta ZP_TMP_Y
    lda ZP_TMP
    ldy PPLY_COLOR
    jsr mux_add_sprite
}
    rts

.pply_draw_hw:
    lda PPLY_SPR_SLOT
    ldx ZP_TMP
    jsr sprite_set_frame
    lda PPLY_SPR_SLOT
    ldx PPLY_COLOR
    jsr sprite_set_color
    lda PPLY_SPR_SLOT
    ldx PPLY_X_LO
    ldy PPLY_Y
    jsr sprite_move
    lda PPLY_SPR_SLOT
    ldx PPLY_X_HI
    jsr sprite_set_msb
    lda PPLY_SPR_SLOT
    jsr sprite_enable
    rts
