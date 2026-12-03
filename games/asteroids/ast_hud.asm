; =============================================================================
; ASTEROIDI (C64 GAME ENGINE) - ast_hud.asm
; =============================================================================
; Schermata del titolo, HUD superiore (punteggio BCD a 5 cifre, record, vite),
; banner di ondata e messaggio di fine partita. Usa esclusivamente text.asm.
; =============================================================================

; -----------------------------------------------------------------------------
; ast_hud_show_title - Disegna la schermata iniziale di Asteroidi
; -----------------------------------------------------------------------------
ast_hud_show_title:
    jsr mux_begin_frame
    jsr mux_publish
    jsr vic_clear_screen

    lda #COLOR_WHITE
    jsr text_set_color
    lda #4
    ldx #15
    jsr text_gotoxy
    lda #>ast_str_title
    ldx #<ast_str_title
    jsr text_print

    lda #COLOR_LIGHTGREY
    jsr text_set_color
    lda #8
    ldx #6
    jsr text_gotoxy
    lda #>ast_str_ctrl1
    ldx #<ast_str_ctrl1
    jsr text_print

    lda #10
    ldx #6
    jsr text_gotoxy
    lda #>ast_str_ctrl2
    ldx #<ast_str_ctrl2
    jsr text_print

    lda #12
    ldx #9
    jsr text_gotoxy
    lda #>ast_str_ctrl3
    ldx #<ast_str_ctrl3
    jsr text_print

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #16
    ldx #5
    jsr text_gotoxy
    lda #>ast_str_points
    ldx #<ast_str_points
    jsr text_print

    lda #COLOR_WHITE
    jsr text_set_color
    lda #21
    ldx #8
    jsr text_gotoxy
    lda #>ast_str_press
    ldx #<ast_str_press
    jsr text_print

    ; Mostra il record se > 0
    lda AST_HI_0
    ora AST_HI_1
    ora AST_HI_2
    beq .ast_title_no_hi
    lda #COLOR_CYAN
    jsr text_set_color
    lda #23
    ldx #13
    jsr text_gotoxy
    lda #>ast_str_rec
    ldx #<ast_str_rec
    jsr text_print
    lda AST_HI_2
    jsr text_print_digit
    lda AST_HI_0
    ldx AST_HI_1
    jsr text_print_bcd
.ast_title_no_hi:
    rts

; -----------------------------------------------------------------------------
; ast_hud_draw - Aggiorna la barra HUD sulla riga 0
; -----------------------------------------------------------------------------
ast_hud_draw:
    lda #0
    ldx #0
    ldy #40
    jsr text_clear_area

    lda #COLOR_WHITE
    jsr text_set_color
    lda #0
    ldx #1
    jsr text_gotoxy
    lda #>ast_str_punti
    ldx #<ast_str_punti
    jsr text_print
    lda AST_SCORE_2
    jsr text_print_digit
    lda AST_SCORE_0
    ldx AST_SCORE_1
    jsr text_print_bcd

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #0
    ldx #15
    jsr text_gotoxy
    lda #>ast_str_rec
    ldx #<ast_str_rec
    jsr text_print
    lda AST_HI_2
    jsr text_print_digit
    lda AST_HI_0
    ldx AST_HI_1
    jsr text_print_bcd

    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #0
    ldx #30
    jsr text_gotoxy
    lda #>ast_str_navi
    ldx #<ast_str_navi
    jsr text_print
    lda AST_LIVES
    jsr text_print_digit

    lda #$00
    sta AST_HUD_DIRTY
    rts

; -----------------------------------------------------------------------------
; ast_hud_add_score - Aggiunge punteggio BCD: A = byte basso, X = byte alto
; Aggiorna record e assegna una vita extra ogni 10.000 punti.
; -----------------------------------------------------------------------------
ast_hud_add_score:
    stx AST_W0_LO
    sed
    clc
    adc AST_SCORE_0
    sta AST_SCORE_0
    lda AST_SCORE_1
    adc AST_W0_LO
    sta AST_SCORE_1
    lda AST_SCORE_2
    adc #$00
    sta AST_SCORE_2
    cld

    ; Controllo record (confronto dal byte piu' significativo)
    lda AST_SCORE_2
    cmp AST_HI_2
    bcc .ast_sc_chk_life
    bne .ast_sc_new_hi
    lda AST_SCORE_1
    cmp AST_HI_1
    bcc .ast_sc_chk_life
    bne .ast_sc_new_hi
    lda AST_SCORE_0
    cmp AST_HI_0
    bcc .ast_sc_chk_life
    beq .ast_sc_chk_life

.ast_sc_new_hi:
    lda AST_SCORE_0
    sta AST_HI_0
    lda AST_SCORE_1
    sta AST_HI_1
    lda AST_SCORE_2
    sta AST_HI_2

.ast_sc_chk_life:
    lda AST_SCORE_2
    cmp AST_NEXT_LIFE_2
    bcc .ast_sc_dirty
    sed
    clc
    lda AST_NEXT_LIFE_2
    adc #$01
    sta AST_NEXT_LIFE_2
    cld
    lda AST_LIVES
    cmp #9
    bcs .ast_sc_life_sfx
    inc AST_LIVES
.ast_sc_life_sfx:
    lda #SID_SFX_BLIP
    jsr sid_play_sfx

.ast_sc_dirty:
    lda #$01
    sta AST_HUD_DIRTY
    rts

; -----------------------------------------------------------------------------
; ast_hud_tick_msg - Disegna o cancella il banner di ondata / fine partita
; -----------------------------------------------------------------------------
ast_hud_tick_msg:
    lda AST_MSG_T
    beq .ast_msg_done

    lda AST_MSG_K
    cmp #$01
    bne .ast_msg_over

    lda #COLOR_CYAN
    jsr text_set_color
    lda #12
    ldx #15
    jsr text_gotoxy
    lda #>ast_str_ondata
    ldx #<ast_str_ondata
    jsr text_print
    lda AST_WAVE
    jsr text_print_dec
    jmp .ast_msg_dec

.ast_msg_over:
    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #12
    ldx #14
    jsr text_gotoxy
    lda #>ast_str_over
    ldx #<ast_str_over
    jsr text_print

.ast_msg_dec:
    dec AST_MSG_T
    bne .ast_msg_done
    lda #12
    ldx #13
    ldy #16
    jsr text_clear_area
.ast_msg_done:
    rts

; -----------------------------------------------------------------------------
; Stringhe in minuscolo (!scr -> codici schermo maiuscoli C64)
; -----------------------------------------------------------------------------
ast_str_title:
    !scr "asteroidi", 0
ast_str_ctrl1:
    !scr "o / p  ruota     q  motore", 0
ast_str_ctrl2:
    !scr "spazio spara   h iperspazio", 0
ast_str_ctrl3:
    !scr "o joystick in porta 2", 0
ast_str_points:
    !scr "asteroidi 20/50/100  ufo 200", 0
ast_str_press:
    !scr "premi fuoco per giocare", 0
ast_str_punti:
    !scr "punti ", 0
ast_str_rec:
    !scr "rec ", 0
ast_str_navi:
    !scr "navi ", 0
ast_str_ondata:
    !scr "ondata ", 0
ast_str_over:
    !scr "fine partita", 0
