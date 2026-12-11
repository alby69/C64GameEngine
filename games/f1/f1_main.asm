; ==============================================================================
; F1 2026 GRAND PRIX (C64 GAME ENGINE) - f1_main.asm
; ==============================================================================
; Gioco di Formula 1 in prospettiva per Commodore 64 costruito sopra C64GameEngine.
; ==============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp f1_entry

* = $0813
!src "f1_config.inc"
!src "engine.asm"

!src "f1_sprites.asm"
!src "f1_tables.asm"
!src "f1_screens.asm"
!src "f1_hud.asm"

* = $2400
; -----------------------------------------------------------------------------
; f1_entry - Inizializzazione e avvio loop principale
; -----------------------------------------------------------------------------
f1_entry:
    sei
    cld
    jsr f1_init
    cli

f1_main_loop:
    jsr vic_wait_raster
    jsr input_read_kbd
    jsr input_read_joy_any
    jsr f1_update
    jsr sid_tick
    jmp f1_main_loop

; -----------------------------------------------------------------------------
; f1_init - Inizializzazione video, sprite e caricamento dati
; -----------------------------------------------------------------------------
f1_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init

    lda #COLOR_BLACK
    jsr vic_set_border
    lda #COLOR_BLUE
    jsr vic_set_bg

    ; Copia i dati sprite F1 a $2000 (blocco $80)
    lda #<f1_sprites_data
    sta ZP_SRC
    lda #>f1_sprites_data
    sta ZP_SRC + 1
    lda #<$2000
    sta ZP_DST
    lda #>$2000
    sta ZP_DST + 1
    ldx #5
.load_spr_loop:
    ldy #0
.load_spr_byte:
    lda (ZP_SRC),y
    sta (ZP_DST),y
    iny
    cpy #64
    bne .load_spr_byte
    lda ZP_SRC
    clc
    adc #64
    sta ZP_SRC
    bcc .skip_src_hi
    inc ZP_SRC + 1
.skip_src_hi:
    lda ZP_DST
    clc
    adc #64
    sta ZP_DST
    bcc .skip_dst_hi
    inc ZP_DST + 1
.skip_dst_hi:
    dex
    bne .load_spr_loop

    lda #0
    sta F1_CIRCUIT
    lda #0
    sta F1_TEAM

    jsr vic_detect_tv_system
    jsr f1_enter_title
    rts

; -----------------------------------------------------------------------------
; f1_enter_title - Mostra schermata titolo
; -----------------------------------------------------------------------------
f1_enter_title:
    lda #F1_STATE_TITLE
    sta F1_STATE
    jsr vic_clear_screen
    lda #COLOR_YELLOW
    jsr text_set_color

    lda #2
    ldx #2
    jsr text_gotoxy
    lda #>f1_title_screen
    ldx #<f1_title_screen
    jsr text_print

    lda #0
    jsr sprite_disable
    rts

; -----------------------------------------------------------------------------
; f1_enter_menu - Mostra menu interattivo selezione circuito e scuderia
; -----------------------------------------------------------------------------
f1_enter_menu:
    lda #F1_STATE_MENU
    sta F1_STATE
    lda #3
    sta F1_TIMER
    jsr vic_clear_screen
    lda #COLOR_LIGHTGREEN
    jsr text_set_color

    lda #1
    ldx #2
    jsr text_gotoxy
    lda #>f1_menu_screen
    ldx #<f1_menu_screen
    jsr text_print

    jsr f1_update_menu_display
    rts

; -----------------------------------------------------------------------------
; f1_update_menu_display - Aggiorna i testi a schermo con circuito e team correnti
; -----------------------------------------------------------------------------
f1_update_menu_display:
    ; Stampa nome circuito corrente alla riga 11, col 20
    lda #11
    ldx #20
    jsr text_gotoxy
    lda F1_CIRCUIT
    ldx #33
    jsr math_mul8              ; offset = circuit * 33
    lda MATH_RESULT
    clc
    adc #<f1_circuit_names
    sta ZP_SRC
    lda MATH_RESULT+1
    adc #>f1_circuit_names
    sta ZP_SRC+1
    lda ZP_SRC+1
    ldx ZP_SRC
    jsr text_print

    ; Stampa numero team alla riga 13, col 20
    lda #13
    ldx #20
    jsr text_gotoxy
    lda F1_TEAM
    clc
    adc #1
    jsr text_print_dec
    rts

; -----------------------------------------------------------------------------
; f1_enter_race - Inizia la gara sul circuito selezionato
; -----------------------------------------------------------------------------
f1_enter_race:
    lda #F1_STATE_RACE
    sta F1_STATE
    jsr vic_clear_screen

    lda #COLOR_BLACK
    jsr vic_set_border
    lda #COLOR_LIGHTBLUE
    jsr vic_set_bg

    ; Disegna cielo (righe 2-5)
    ldx #32
    ldy #COLOR_LIGHTBLUE
    lda #2
    jsr tilemap_fill_row
    ldx #32
    ldy #COLOR_LIGHTBLUE
    lda #3
    jsr tilemap_fill_row

    ; Disegna erba / pista (righe 6-22)
    ldx #160
    ldy #COLOR_GREEN
    lda #6
    jsr tilemap_fill_row
    ldx #160
    ldy #COLOR_GREEN
    lda #7
    jsr tilemap_fill_row
    ldx #160
    ldy #COLOR_GREEN
    lda #8
    jsr tilemap_fill_row

    lda #1
    sta F1_LAP
    lda #22
    sta F1_POSITION
    lda #0
    sta F1_SPEED
    lda #99
    sta F1_BOOST
    lda #160
    sta F1_PLAYER_X
    lda #200
    sta F1_PLAYER_Y

    jsr f1_draw_hud

    ; Alloca e posiziona sprite vettura giocatore
    jsr sprite_alloc
    lda #$00                ; Slot 0
    ldx #$80                ; Blocco $2000
    jsr sprite_set_frame
    lda #$00
    jsr F1_get_team_color
    jsr sprite_set_color
    lda #$00
    ldx F1_PLAYER_X
    ldy F1_PLAYER_Y
    jsr sprite_move
    lda #$00
    jsr sprite_enable
    rts

F1_get_team_color:
    ldx F1_TEAM
    lda f1_team_colors,x
    tax
    rts

; -----------------------------------------------------------------------------
; f1_enter_gameover - Schermata fine gara
; -----------------------------------------------------------------------------
f1_enter_gameover:
    lda #F1_STATE_GAMEOVER
    sta F1_STATE
    jsr vic_clear_screen
    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #2
    ldx #2
    jsr text_gotoxy
    lda #>f1_gameover_screen
    ldx #<f1_gameover_screen
    jsr text_print
    lda #0
    jsr sprite_disable
    rts

; -----------------------------------------------------------------------------
; f1_update - Dispatch macchina a stati finiti
; -----------------------------------------------------------------------------
f1_update:
    inc F1_FRAME
    lda F1_STATE
    cmp #F1_STATE_TITLE
    beq .fu_title
    cmp #F1_STATE_MENU
    beq .fu_menu
    cmp #F1_STATE_RACE
    beq .fu_race
    jmp f1_update_gameover

.fu_title:
    jmp f1_update_title
.fu_menu:
    jmp f1_update_menu
.fu_race:
    jmp f1_update_race

; -----------------------------------------------------------------------------
; f1_update_title - Attesa FIRE o SPAZIO per andare al menu
; -----------------------------------------------------------------------------
f1_update_title:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .fut_start
    lda #$20
    jsr input_key_pressed
    bne .fut_start
    rts
.fut_start:
    jsr f1_enter_menu
    rts

; -----------------------------------------------------------------------------
; f1_update_menu - Selezione circuito (Up/Down) e team (Left/Right)
; -----------------------------------------------------------------------------
f1_update_menu:
    lda F1_TIMER
    beq .fum_chk_dirs
    dec F1_TIMER
.fum_chk_dirs:
    lda #JOY_UP
    jsr input_is_pressed
    bne .fum_circuit_dec
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .fum_circuit_inc

    lda #JOY_LEFT
    jsr input_is_pressed
    bne .fum_team_dec
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .fum_team_inc

    lda F1_TIMER
    bne .fum_wait_fire
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .fum_start_race
    lda #$20
    jsr input_key_pressed
    bne .fum_start_race
.fum_wait_fire:
    rts

.fum_circuit_inc:
    lda F1_CIRCUIT
    ldx #1
    ldy #23
    jsr math_select_step
    sta F1_CIRCUIT
    jsr f1_update_menu_display
    jsr f1_debounce_delay
    rts

.fum_circuit_dec:
    lda F1_CIRCUIT
    ldx #$FF
    ldy #23
    jsr math_select_step
    sta F1_CIRCUIT
    jsr f1_update_menu_display
    jsr f1_debounce_delay
    rts

.fum_team_inc:
    lda F1_TEAM
    ldx #1
    ldy #10
    jsr math_select_step
    sta F1_TEAM
    jsr f1_update_menu_display
    jsr f1_debounce_delay
    rts

.fum_team_dec:
    lda F1_TEAM
    ldx #$FF
    ldy #10
    jsr math_select_step
    sta F1_TEAM
    jsr f1_update_menu_display
    jsr f1_debounce_delay
    rts

.fum_start_race:
    jsr f1_enter_race
    rts

f1_debounce_delay:
    ldx #15
.fdb_l1:
    ldy #255
.fdb_l2:
    dey
    bne .fdb_l2
    dex
    bne .fdb_l1
    rts

; -----------------------------------------------------------------------------
; f1_update_race - Logica di guida, sterzo, acceleratore e boost
; -----------------------------------------------------------------------------
f1_update_race:
    lda F1_BOOST
    beq .f1_nobst
    dec F1_BOOST
.f1_nobst:

    ; Sterzo (Joystick o A/D)
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .f1_steer_left
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .f1_steer_right

    lda #2                      ; A key
    ldx #$01
    jsr input_key_matrix
    bne .f1_steer_left
    lda #2                      ; D key
    ldx #$04
    jsr input_key_matrix
    bne .f1_steer_right
    jmp .f1_input_throttle

.f1_steer_left:
    lda F1_PLAYER_X
    sec
    sbc #2
    cmp #48
    bcc .f1_input_throttle
    sta F1_PLAYER_X
    jmp .f1_input_throttle

.f1_steer_right:
    lda F1_PLAYER_X
    clc
    adc #2
    cmp #220
    bcs .f1_input_throttle
    sta F1_PLAYER_X

.f1_input_throttle:
    ; Acceleratore / Freno (Joystick o W/S)
    lda #JOY_UP
    jsr input_is_pressed
    bne .f1_accel
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .f1_brake
    lda #1                      ; W key
    ldx #$02
    jsr input_key_matrix
    bne .f1_accel
    lda #2                      ; S key
    ldx #$02
    jsr input_key_matrix
    bne .f1_brake
    jmp .f1_boost_chk

.f1_accel:
    lda F1_SPEED
    cmp #200
    bcs .f1_boost_chk
    clc
    adc #2
    sta F1_SPEED
    jmp .f1_boost_chk

.f1_brake:
    lda F1_SPEED
    sec
    sbc #3
    bcs .f1_spd_ok
    lda #0
.f1_spd_ok:
    sta F1_SPEED

.f1_boost_chk:
    lda #$20                    ; SPAZIO (Boost)
    jsr input_key_pressed
    beq .f1_pos_update
    lda #50
    sta F1_BOOST
    lda F1_SPEED
    clc
    adc #10
    cmp #250
    bcc .f1_bs_ok
    lda #250
.f1_bs_ok:
    sta F1_SPEED

.f1_pos_update:
    lda #0
    ldx F1_PLAYER_X
    ldy F1_PLAYER_Y
    jsr sprite_move

    lda #0
    ldx #0
    jsr sprite_set_msb

    jsr f1_draw_hud
    rts

; -----------------------------------------------------------------------------
; f1_update_gameover - Ritorno al titolo su FIRE
; -----------------------------------------------------------------------------
f1_update_gameover:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .fug_to_title
    lda #$20
    jsr input_key_pressed
    bne .fug_to_title
    rts
.fug_to_title:
    jsr f1_enter_title
    rts
