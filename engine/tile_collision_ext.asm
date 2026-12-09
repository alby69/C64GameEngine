; =============================================================================
; C64 GAME ENGINE - tile_collision_ext.asm
; =============================================================================
; Modulo generico per collisione su mappa attributi secondaria 40x25 (1000 byte)
; separata dai caratteri grafici in Screen RAM ($0400).
;
; Si abilita definendo ENGINE_USE_TILE_COLLISION_EXT = 1 prima di !src "engine.asm".
;
; Valori mappa attributi:
;   TCOLL_EMPTY      = $00  Vuoto / attraversabile
;   TCOLL_SOLID      = $01  Piattaforma o trave solida
;   TCOLL_LADDER     = $02  Scala normale attraversabile
;   TCOLL_LADDER_BRK = $03  Scala rotta / non attraversabile dal giocatore
;
; API:
;   tcoll_set_map      (ZP_SRC) = puntatore alla mappa attributi 40x25 (1000B)
;   tcoll_get_tile_rc  X = colonna (0-39), Y = riga (0-24) -> A = attributo
;   check_tile_below   ZP_TMP_X/HI, ZP_TMP_Y = punto sonda -> A = attributo,
;                      X = col, Y = riga, C=1 se TCOLL_SOLID
;   check_tile_ladder  ZP_TMP_X/HI, ZP_TMP_Y = punto sonda -> A = 1 scala ($02),
;                      2 scala rotta ($03), 0 altrimenti; ZP_RESULT_LO/HI = X centro
;   check_aabb_pool    ZP_TMP_X/HI, ZP_TMP_Y = centro entita', ZP_ARG = halfW,
;                      ZP_ARG2 = halfH -> A = slot pool in collisione o $FF
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; tcoll_set_map - Memorizza in TCOLL_MAP_LO/HI il puntatore a (ZP_SRC)
; -----------------------------------------------------------------------------
tcoll_set_map:
    lda ZP_SRC
    sta TCOLL_MAP_LO
    lda ZP_SRC + 1
    sta TCOLL_MAP_HI
    rts

; -----------------------------------------------------------------------------
; tcoll_get_tile_rc - X = colonna (0-39), Y = riga (0-24) -> A = attributo
; Preserva ZP_TMP_X, ZP_TMP_HI, ZP_TMP_Y.
; -----------------------------------------------------------------------------
tcoll_get_tile_rc:
    cpx #40
    bcc .tce_rc_col_ok
    ldx #39
.tce_rc_col_ok:
    cpy #25
    bcc .tce_rc_row_ok
    ldy #24
.tce_rc_row_ok:
    stx ZP_COL
    tya
    sta ZP_ROW
    asl                         ; riga * 2
    asl                         ; riga * 4
    clc
    adc ZP_ROW                  ; riga * 5
    sta ZP_OFFSET
    lda #$00
    sta ZP_OFFSET_HI
    asl ZP_OFFSET
    rol ZP_OFFSET_HI            ; riga * 10
    asl ZP_OFFSET
    rol ZP_OFFSET_HI            ; riga * 20
    asl ZP_OFFSET
    rol ZP_OFFSET_HI            ; riga * 40

    clc
    lda ZP_OFFSET
    adc ZP_COL
    sta ZP_OFFSET
    bcc .tce_rc_no_carry
    inc ZP_OFFSET_HI
.tce_rc_no_carry:
    clc
    lda ZP_OFFSET
    adc TCOLL_MAP_LO
    sta ZP_PTR
    lda ZP_OFFSET_HI
    adc TCOLL_MAP_HI
    sta ZP_PTR + 1
    ldy #$00
    lda (ZP_PTR),y
    ldx ZP_COL
    ldy ZP_ROW
    rts

; -----------------------------------------------------------------------------
; .tce_coord_to_rc (interno) - Converte (ZP_TMP_X/HI, ZP_TMP_Y) -> X=col, Y=row
; Preserva ZP_TMP_X, ZP_TMP_HI, ZP_TMP_Y.
; -----------------------------------------------------------------------------
.tce_coord_to_rc:
    ; col = clamp(0, 39, (X16 - 24) / 8)
    lda ZP_TMP_X
    sec
    sbc #24
    sta ZP_TMP_LO
    lda ZP_TMP_HI
    sbc #$00
    bpl .tce_x_nonneg
    lda #$00
    sta ZP_TMP_LO
    lda #$00
.tce_x_nonneg:
    sta ZP_TMP2
    lsr ZP_TMP2
    ror ZP_TMP_LO
    lsr ZP_TMP2
    ror ZP_TMP_LO
    lsr ZP_TMP2
    ror ZP_TMP_LO
    lda ZP_TMP_LO
    cmp #40
    bcc .tce_col_clamped
    lda #39
.tce_col_clamped:
    tax

    ; row = clamp(0, 24, (Y - 50) / 8)
    lda ZP_TMP_Y
    sec
    sbc #50
    bcs .tce_y_nonneg
    lda #$00
.tce_y_nonneg:
    lsr
    lsr
    lsr
    cmp #25
    bcc .tce_row_clamped
    lda #24
.tce_row_clamped:
    tay
    rts

; -----------------------------------------------------------------------------
; check_tile_below
; Input:  ZP_TMP_X / ZP_TMP_HI = X sonda (pixel VIC-II), ZP_TMP_Y = Y sonda
; Output: A = tipo attributo ($00-$03), X = col, Y = riga, C = 1 se TCOLL_SOLID
; -----------------------------------------------------------------------------
check_tile_below:
    jsr .tce_coord_to_rc
    jsr tcoll_get_tile_rc
    cmp #TCOLL_SOLID
    beq .tce_is_solid
    clc
    rts
.tce_is_solid:
    sec
    rts

; -----------------------------------------------------------------------------
; check_tile_ladder
; Input:  ZP_TMP_X / ZP_TMP_HI = X sonda, ZP_TMP_Y = Y sonda
; Output: A = 1 se TCOLL_LADDER ($02), 2 se TCOLL_LADDER_BRK ($03), 0 altrimenti
;         ZP_RESULT_LO / ZP_RESULT_HI = coordinata X centrale della tile (px)
; -----------------------------------------------------------------------------
check_tile_ladder:
    jsr .tce_coord_to_rc
    jsr tcoll_get_tile_rc
    sta ZP_TMP

    ; Calcola X centro della cella X (col * 8 + 28) in ZP_RESULT_LO/HI
    txa
    sta ZP_RESULT_LO
    lda #$00
    sta ZP_RESULT_HI
    asl ZP_RESULT_LO
    rol ZP_RESULT_HI
    asl ZP_RESULT_LO
    rol ZP_RESULT_HI
    asl ZP_RESULT_LO
    rol ZP_RESULT_HI
    clc
    lda ZP_RESULT_LO
    adc #28
    sta ZP_RESULT_LO
    bcc .tce_lad_x_ok
    inc ZP_RESULT_HI
.tce_lad_x_ok:
    lda ZP_TMP
    cmp #TCOLL_LADDER
    beq .tce_lad_norm
    cmp #TCOLL_LADDER_BRK
    beq .tce_lad_brk
    lda #$00
    rts
.tce_lad_norm:
    lda #$01
    rts
.tce_lad_brk:
    lda #$02
    rts

; -----------------------------------------------------------------------------
; check_aabb_pool
; Verifica collisione AABB tra entita' a (ZP_TMP_X/HI, ZP_TMP_Y) e gli
; oggetti attivi in object_pool.asm (con offset centro +12, +10 per sprite).
; Input:  ZP_TMP_X/HI, ZP_TMP_Y = centro entita' di test
;         ZP_ARG = soglia halfW, ZP_ARG2 = soglia halfH
; Output: A = indice slot pool in collisione (0..15) oppure $FF
; -----------------------------------------------------------------------------
check_aabb_pool:
    ldx #$00
.tce_aabb_loop:
    cpx POOL_COUNT
    bcs .tce_aabb_none
    lda POOL_ACTIVE,x
    beq .tce_aabb_next

    ; |Y_ent - (POOL_Y + 10)| < halfH
    lda POOL_Y,x
    clc
    adc #10
    sec
    sbc ZP_TMP_Y
    bcs .tce_dy_abs_ok
    eor #$FF
    adc #$01
.tce_dy_abs_ok:
    cmp ZP_ARG2
    bcs .tce_aabb_next

    ; |X16_ent - (POOL_X16 + 12)| < halfW
    lda POOL_X_LO,x
    clc
    adc #12
    sta ZP_TMP_LO
    lda POOL_X_HI,x
    adc #$00
    sta ZP_TMP2

    sec
    lda ZP_TMP_LO
    sbc ZP_TMP_X
    sta ZP_TMP3
    lda ZP_TMP2
    sbc ZP_TMP_HI
    sta ZP_TMP4
    bpl .tce_dx_pos
    ; Negazione 16-bit se negativo
    lda #$00
    sec
    sbc ZP_TMP3
    sta ZP_TMP3
    lda #$00
    sbc ZP_TMP4
.tce_dx_pos:
    bne .tce_aabb_next          ; distanza >= 256 px -> nessun impatto
    lda ZP_TMP3
    cmp ZP_ARG
    bcs .tce_aabb_next

    txa
    rts
.tce_aabb_next:
    inx
    jmp .tce_aabb_loop
.tce_aabb_none:
    lda #$FF
    rts
