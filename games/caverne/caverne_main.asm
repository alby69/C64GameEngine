; ==============================================================================
; CAVERNE PERDUTE - Main Game Loop (caverne_main.asm)
; ==============================================================================
* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp caverne_entry

* = $0813
!src "caverne_config.inc"
!src "engine.asm"
!src "caverne_sprites.asm"
!src "caverne_tables.asm"
!src "caverne_screens.asm"

caverne_entry:
    sei
    cld
    jsr caverne_init
    cli

caverne_loop:
    jsr vic_wait_raster
    jsr input_read_kbd
    jsr input_read_joy_any
    jsr caverne_update
    jsr sid_tick
    jmp caverne_loop

caverne_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init

    lda #COLOR_BLACK
    jsr vic_set_border
    lda #COLOR_BLACK
    jsr vic_set_bg

    lda #CAVERNE_STATE_TITLE
    sta CAVERNE_STATE
    lda #0
    sta CAVERNE_LEVEL
    sta CAVERNE_HP
    sta CAVERNE_KEYS
    sta CAVERNE_IDOLS
    rts

caverne_update:
    inc CAVERNE_FRAME
    lda CAVERNE_STATE
    cmp #CAVERNE_STATE_TITLE
    beq .up_title
    cmp #CAVERNE_STATE_PLAY
    beq .up_play
    cmp #CAVERNE_STATE_GAMEOVER
    beq .up_gameover
    rts

.up_title:
    lda #12
    ldx #10
    jsr text_gotoxy
    lda #>caverne_title_msg
    ldx #<caverne_title_msg
    jsr text_print

    lda #15
    ldx #8
    jsr text_gotoxy
    lda #>caverne_hint_msg
    ldx #<caverne_hint_msg
    jsr text_print

    lda #JOY_FIRE
    jsr input_is_pressed
    bne .start_play
    lda #$20
    jsr input_key_pressed
    bne .start_play
    rts

.start_play:
    lda #CAVERNE_STATE_PLAY
    sta CAVERNE_STATE
    jsr vic_clear_screen
    lda #5
    sta CAVERNE_HP
    lda #0
    sta CAVERNE_KEYS
    sta CAVERNE_IDOLS
    rts

.up_play:
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .mov_l
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .mov_r
    lda #JOY_UP
    jsr input_is_pressed
    bne .mov_u
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .mov_d
    rts

.mov_l:
    lda CAVERNE_PLAYER_X
    sec
    sbc #2
    sta CAVERNE_PLAYER_X
    rts
.mov_r:
    lda CAVERNE_PLAYER_X
    clc
    adc #2
    sta CAVERNE_PLAYER_X
    rts
.mov_u:
    lda CAVERNE_PLAYER_Y
    sec
    sbc #2
    sta CAVERNE_PLAYER_Y
    rts
.mov_d:
    lda CAVERNE_PLAYER_Y
    clc
    adc #2
    sta CAVERNE_PLAYER_Y
    rts

.up_gameover:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .go_title
    rts
.go_title:
    lda #CAVERNE_STATE_TITLE
    sta CAVERNE_STATE
    jsr vic_clear_screen
    rts
