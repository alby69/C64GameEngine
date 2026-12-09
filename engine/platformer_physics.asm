; =============================================================================
; C64 GAME ENGINE - platformer_physics.asm
; =============================================================================
; Modulo generico per fisica di oggetti/nemici in giochi platformer:
;   - Gravita' verticale configurabile con velocita' terminale
;   - Movimento orizzontale su travi inclinate a "gradini" (stepped tiles 1-2 px)
;   - Decisione probabilistica di discesa scale tramite math_rand
;
; Si abilita definendo ENGINE_USE_PLATFORMER_PHYSICS = 1 prima di !src "engine.asm".
; Richiede: ENGINE_USE_TILE_COLLISION_EXT = 1 e ENGINE_USE_OBJECT_POOL = 1.
;
; API:
;   pphys_init             imposta parametri di default (grav=1, max=4, prob=$40)
;   pphys_apply_gravity    A = VY attuale -> A = nuovo VY con gravita' e clamp
;   pphys_step_pool_entity X = slot pool -> applica VX, slope step, gravita'
;   pphys_try_ladder_down  X = slot pool -> A = 1 se inizia discesa su scala
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; pphys_init - Configura costanti di default della fisica platformer
; -----------------------------------------------------------------------------
pphys_init:
    lda #$01
    sta PPHYS_GRAVITY
    lda #$04
    sta PPHYS_MAX_FALL
    lda #$40                    ; ~25% probabilita' discesa scala
    sta PPHYS_LADDER_PROB
    lda #12                     ; centro orizzontale sprite 24px
    sta PPHYS_PROBE_DX
    rts

; -----------------------------------------------------------------------------
; pphys_apply_gravity - A = VY con segno -> A = nuovo VY clampato a PPHYS_MAX_FALL
; -----------------------------------------------------------------------------
pphys_apply_gravity:
    clc
    adc PPHYS_GRAVITY
    bmi .pphys_grav_done        ; ancora in salita (negativo)
    cmp PPHYS_MAX_FALL
    bcc .pphys_grav_done
    lda PPHYS_MAX_FALL
.pphys_grav_done:
    rts

; -----------------------------------------------------------------------------
; .pphys_set_probe (interno) - Imposta sonda piedi per slot X in ZP_TMP_X/HI/Y
; A = offset Y aggiuntivo rispetto a POOL_Y,x (es. 21 o 22)
; -----------------------------------------------------------------------------
.pphys_set_probe:
    sta ZP_TMP3
    lda POOL_X_LO,x
    clc
    adc PPHYS_PROBE_DX
    sta ZP_TMP_X
    lda POOL_X_HI,x
    adc #$00
    sta ZP_TMP_HI
    lda POOL_Y,x
    clc
    adc ZP_TMP3
    sta ZP_TMP_Y
    rts

; -----------------------------------------------------------------------------
; pphys_step_pool_entity - X = slot pool (0..15)
; Gestisce avanzamento X (16 bit), aggancio travi inclinate (1-2 px drop),
; gravita' e atterraggio su celle TCOLL_SOLID ($01).
; -----------------------------------------------------------------------------
pphys_step_pool_entity:
    ; 1. Applica VX con segno su X a 9 bit
    lda POOL_VX,x
    beq .pphys_vert_check
    bmi .pphys_vx_neg

    clc
    lda POOL_X_LO,x
    adc POOL_VX,x
    sta POOL_X_LO,x
    bcc .pphys_vert_check
    inc POOL_X_HI,x
    jmp .pphys_vert_check

.pphys_vx_neg:
    clc
    lda POOL_X_LO,x
    adc POOL_VX,x
    sta POOL_X_LO,x
    bcs .pphys_vert_check
    lda POOL_X_HI,x
    beq .pphys_vert_check
    dec POOL_X_HI,x

.pphys_vert_check:
    ; 2. Verifica appoggio attuale (solido o cima scala se non in discesa)
    lda #21
    jsr .pphys_set_probe
    jsr check_tile_below
    bcs .pphys_on_floor
    cmp #TCOLL_LADDER
    bne .pphys_chk_drop1
    lda POOL_STATE,x
    beq .pphys_on_floor

.pphys_chk_drop1:
    ; Prova 1 px sotto (stepped slope -1px)
    lda #22
    jsr .pphys_set_probe
    jsr check_tile_below
    bcc .pphys_chk_drop2
    inc POOL_Y,x
    lda #$00
    sta POOL_VY,x
    rts

.pphys_chk_drop2:
    ; Prova 2 px sotto (stepped slope -2px)
    lda #23
    jsr .pphys_set_probe
    jsr check_tile_below
    bcc .pphys_free_fall
    lda POOL_Y,x
    clc
    adc #$02
    sta POOL_Y,x
    lda #$00
    sta POOL_VY,x
    rts

.pphys_on_floor:
    ; Se leggermente affondato nel tile, allinea al bordo superiore tile
    ; top_y = Y_row * 8 + 50 - 21 = Y_row * 8 + 29
    tya
    asl
    asl
    asl
    clc
    adc #29
    cmp POOL_Y,x
    bcs .pphys_floor_vy0
    sta POOL_Y,x
.pphys_floor_vy0:
    lda #$00
    sta POOL_VY,x
    rts

.pphys_free_fall:
    lda POOL_VY,x
    jsr pphys_apply_gravity
    sta POOL_VY,x
    clc
    adc POOL_Y,x
    sta POOL_Y,x

    ; Verifica atterraggio dopo spostamento verticale
    lda #21
    jsr .pphys_set_probe
    jsr check_tile_below
    bcc .pphys_fall_done
    tya
    asl
    asl
    asl
    clc
    adc #29
    sta POOL_Y,x
    lda #$00
    sta POOL_VY,x
.pphys_fall_done:
    rts

; -----------------------------------------------------------------------------
; pphys_try_ladder_down - X = slot pool
; Controlla se sotto l'entita' c'e' una scala normale (TCOLL_LADDER = $02).
; Se si' e math_rand < PPHYS_LADDER_PROB, centra X sulla scala e restituisce A=1.
; -----------------------------------------------------------------------------
pphys_try_ladder_down:
    lda #23
    jsr .pphys_set_probe
    jsr check_tile_ladder
    cmp #$01                    ; solo scala normale (non rotta)
    bne .pphys_lad_no

    ; Controlla allineamento orizzontale vicino al centro scala (|dx| <= 2)
    lda ZP_RESULT_LO
    sec
    sbc ZP_TMP_X
    bcs .pphys_lad_dx_ok
    eor #$FF
    adc #$01
.pphys_lad_dx_ok:
    cmp #$03
    bcs .pphys_lad_no

    txa
    pha
    jsr math_rand
    sta ZP_TMP
    pla
    tax
    lda ZP_TMP
    cmp PPHYS_LADDER_PROB
    bcs .pphys_lad_no

    ; Centra X dell'entita' sulla scala (ZP_RESULT - PPHYS_PROBE_DX)
    lda ZP_RESULT_LO
    sec
    sbc PPHYS_PROBE_DX
    sta POOL_X_LO,x
    lda ZP_RESULT_HI
    sbc #$00
    sta POOL_X_HI,x
    lda #$01
    rts

.pphys_lad_no:
    lda #$00
    rts
