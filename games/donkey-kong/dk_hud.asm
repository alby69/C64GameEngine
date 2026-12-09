; =============================================================================
; DONKEY KONG (25m) - dk_hud.asm
; =============================================================================
; Rendering HUD (1UP, HIGH SCORE, BONUS, VITE, LIVELLO) e messaggi.
; Usa esclusivamente text.asm e tilemap.asm.
; =============================================================================

dk_str_1up:
    !scr "1up", 0
dk_str_hiscore:
    !scr "high score", 0
dk_str_bonus:
    !scr "bonus", 0
dk_str_level_lbl:
    !scr "l=", 0
dk_str_help:
    !scr "help!", 0
dk_str_clear:
    !scr "stage clear! +bonus", 0
dk_str_gameover:
    !scr "game over", 0
dk_str_press:
    !scr "press fire or space", 0

; -----------------------------------------------------------------------------
; dk_hud_draw - Aggiorna HUD nella riga superiore (righe 0-1)
; -----------------------------------------------------------------------------
dk_hud_draw:
    ; Riga 0: intestazioni
    lda #COLOR_RED
    jsr text_set_color
    lda #0
    ldx #2
    jsr text_gotoxy
    lda #>dk_str_1up
    ldx #<dk_str_1up
    jsr text_print

    lda #0
    ldx #13
    jsr text_gotoxy
    lda #>dk_str_hiscore
    ldx #<dk_str_hiscore
    jsr text_print

    lda #COLOR_CYAN
    jsr text_set_color
    lda #0
    ldx #29
    jsr text_gotoxy
    lda #>dk_str_bonus
    ldx #<dk_str_bonus
    jsr text_print

    ; Riga 1: valori numerici
    lda #COLOR_WHITE
    jsr text_set_color
    lda #1
    ldx #2
    jsr text_gotoxy
    lda DK_SCORE_0
    ldx DK_SCORE_1
    ldy DK_SCORE_2
    jsr text_print_bcd6

    lda #1
    ldx #15
    jsr text_gotoxy
    lda DK_HI_0
    ldx DK_HI_1
    ldy DK_HI_2
    jsr text_print_bcd6

    ; Bonus 4 cifre (es. 5000)
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #1
    ldx #29
    jsr text_gotoxy
    lda DK_BONUS_LO
    ldx DK_BONUS_HI
    jsr text_print_bcd

    ; Livello
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #1
    ldx #35
    jsr text_gotoxy
    lda #>dk_str_level_lbl
    ldx #<dk_str_level_lbl
    jsr text_print
    lda DK_LEVEL
    jsr text_print_dec

    ; Cuori vite su riga 0 a sinistra di BONUS o riga 24
    lda #24
    ldx #$20
    ldy #COLOR_BLACK
    jsr tilemap_fill_row

    ldx #$00
.dk_hud_lives_loop:
    cpx DK_LIVES
    bcs .dk_hud_done
    stx DK_TMP
    lda #$66                ; cuore UDG
    txa
    asl
    clc
    adc #2
    tax
    lda #COLOR_LIGHTRED
    sta ZP_ARG
    lda #$66
    ldy #24
    jsr tilemap_plot
    ldx DK_TMP
    inx
    jmp .dk_hud_lives_loop
.dk_hud_done:
    rts

; -----------------------------------------------------------------------------
; dk_add_score - Aggiunge A (byte BCD basso, es. $01 = 100 pts se X=1)
; Input: A = centinaia BCD (es. $01=+100, $03=+300, $05=+500)
; -----------------------------------------------------------------------------
dk_add_score_100:
    sed
    clc
    adc DK_SCORE_1
    sta DK_SCORE_1
    lda DK_SCORE_0
    adc #$00
    sta DK_SCORE_0
    cld

    ; Aggiorna HI-SCORE se superato
    lda DK_SCORE_0
    cmp DK_HI_0
    bcc .dk_hi_keep
    bne .dk_hi_copy
    lda DK_SCORE_1
    cmp DK_HI_1
    bcc .dk_hi_keep
    bne .dk_hi_copy
    lda DK_SCORE_2
    cmp DK_HI_2
    bcc .dk_hi_keep
.dk_hi_copy:
    lda DK_SCORE_0
    sta DK_HI_0
    lda DK_SCORE_1
    sta DK_HI_1
    lda DK_SCORE_2
    sta DK_HI_2
.dk_hi_keep:
    rts
