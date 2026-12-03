; =============================================================================
; FROG (C64 GAME ENGINE) - frog_hud.asm
; =============================================================================
; HUD riga 0 (punteggio 6 cifre BCD, hi-score, vite, barra timer, livello),
; sponde erbose/siepe/tane, messaggi in-game e schermata Game Over.
; Usa esclusivamente text.asm e tilemap.asm.
; =============================================================================

; -----------------------------------------------------------------------------
; Stringhe schermo (minuscolo -> codici schermo ACME $01-$1A per font $3000)
; -----------------------------------------------------------------------------
frog_str_hi:      !scr "hi", 0
frog_str_l:       !scr "l", 0
frog_str_extra:   !scr "vita extra!", 0
frog_str_pausa:   !scr "pausa", 0
frog_str_ready:   !scr "pronti!", 0
frog_str_clear:   !scr "livello finito!", 0
frog_str_over:    !scr "game over", 0
frog_str_punti:   !scr "punti ", 0
frog_str_lvl:     !scr "livello ", 0
frog_str_newrec:  !scr "nuovo record!", 0
frog_str_rec:     !scr "record", 0

; -----------------------------------------------------------------------------
; frog_hud_score - Aggiorna le 6 cifre del punteggio alla riga 0, col 1
; -----------------------------------------------------------------------------
frog_hud_score:
    lda #COLOR_WHITE
    jsr text_set_color
    lda #0
    ldx #1
    jsr text_gotoxy
    lda FROG_SCORE_2
    ldx FROG_SCORE_1
    ldy FROG_SCORE_0
    jsr text_print_bcd6
    rts

; -----------------------------------------------------------------------------
; frog_hud_hiscore - A = riga, X = colonna: stampa hi-score 6 cifre BCD
; -----------------------------------------------------------------------------
frog_hud_hiscore:
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda FROG_HI_2
    ldx FROG_HI_1
    ldy FROG_HI_0
    jsr text_print_bcd6
    rts

; -----------------------------------------------------------------------------
; frog_hud_lives - Disegna le icone vita (0..3) alle colonne 18..21, riga 0
; -----------------------------------------------------------------------------
frog_hud_lives:
    ldx #$00
.fhl_loop:
    stx FROG_TMP0
    txa
    clc
    adc #18
    tax                         ; colonna = 18 + i
    lda FROG_TMP0
    cmp FROG_LIVES
    bcs .fhl_blank
    lda #COLOR_GREEN
    sta ZP_ARG
    lda #FROG_C_LIFE
    jmp .fhl_plot
.fhl_blank:
    lda #COLOR_WHITE
    sta ZP_ARG
    lda #FROG_C_SPACE
.fhl_plot:
    ldy #0
    jsr tilemap_plot
    ldx FROG_TMP0
    inx
    cpx #4
    bcc .fhl_loop
    rts

; -----------------------------------------------------------------------------
; frog_hud_draw_bar - Disegna le 12 tacche del timer (col 23..34, riga 0)
; -----------------------------------------------------------------------------
frog_hud_draw_bar:
    lda #COLOR_GREEN
    ldx FROG_BARN
    cpx #7
    bcs .fhb_col_ok
    lda #COLOR_YELLOW
    cpx #4
    bcs .fhb_col_ok
    lda #COLOR_RED
.fhb_col_ok:
    sta FROG_TMP1               ; colore barra

    ldx #$00
.fhb_loop:
    stx FROG_TMP0
    txa
    clc
    adc #23
    tax
    lda FROG_TMP0
    cmp FROG_BARN
    bcs .fhb_blank
    lda FROG_TMP1
    sta ZP_ARG
    lda #FROG_C_BAR
    jmp .fhb_plot
.fhb_blank:
    lda #COLOR_BLACK
    sta ZP_ARG
    lda #FROG_C_SPACE
.fhb_plot:
    ldy #0
    jsr tilemap_plot
    ldx FROG_TMP0
    inx
    cpx #12
    bcc .fhb_loop
    rts

; -----------------------------------------------------------------------------
; frog_print_level_2d - Stampa FROG_LEVEL (1-99) senza zeri superflui
; -----------------------------------------------------------------------------
frog_print_level_2d:
    lda FROG_LEVEL
    ldx #$00
.fpl_tens:
    cmp #10
    bcc .fpl_emit
    sec
    sbc #10
    inx
    jmp .fpl_tens
.fpl_emit:
    sta FROG_TMP0               ; unita'
    txa
    beq .fpl_single
    ora #$30
    jsr text_putc
    lda FROG_TMP0
    ora #$30
    jsr text_putc
    rts
.fpl_single:
    lda FROG_TMP0
    ora #$30
    jsr text_putc
    lda #FROG_C_SPACE
    jsr text_putc
    rts

; -----------------------------------------------------------------------------
; frog_hud_all - Disegna l'intera barra HUD sulla riga 0
; -----------------------------------------------------------------------------
frog_hud_all:
    lda #COLOR_CYAN
    jsr text_set_color
    lda #0
    ldx #8
    jsr text_gotoxy
    lda #>frog_str_hi
    ldx #<frog_str_hi
    jsr text_print

    lda #0
    ldx #11
    jsr frog_hud_hiscore
    jsr frog_hud_score
    jsr frog_hud_lives

    lda #COLOR_CYAN
    jsr text_set_color
    lda #0
    ldx #36
    jsr text_gotoxy
    lda #>frog_str_l
    ldx #<frog_str_l
    jsr text_print

    lda #COLOR_WHITE
    jsr text_set_color
    lda #0
    ldx #37
    jsr text_gotoxy
    jsr frog_print_level_2d
    rts

; -----------------------------------------------------------------------------
; frog_msg_clear - Ripristina il prato nella riga 14 e azzera FROG_MSGT
; -----------------------------------------------------------------------------
frog_msg_clear:
    lda #14
    ldx #FROG_C_GRASS_B
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row
    lda #$00
    sta FROG_MSGT
    rts

; -----------------------------------------------------------------------------
; frog_msg_show - A = colonna, X = ptr lo, Y = ptr hi: stampa in riga 14
; -----------------------------------------------------------------------------
frog_msg_show:
    sta FROG_TMP0
    stx FROG_P0_LO
    sty FROG_P0_HI
    jsr frog_msg_clear
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #14
    ldx FROG_TMP0
    jsr text_gotoxy
    lda FROG_P0_HI
    ldx FROG_P0_LO
    jsr text_print
    rts

; -----------------------------------------------------------------------------
; frog_draw_bay - A = indice tana k (0-4): disegna la rana 2x2 nella tana
; -----------------------------------------------------------------------------
frog_draw_bay:
    tax
    lda frog_bayc,x
    clc
    adc #$01
    sta FROG_TMP0               ; col = BAYC[k] + 1

    lda #FROG_MCOL_GRASS
    sta ZP_ARG
    lda #FROG_C_BAY_TL
    ldx FROG_TMP0
    ldy #1
    jsr tilemap_plot

    lda #FROG_MCOL_GRASS
    sta ZP_ARG
    lda #FROG_C_BAY_TR
    ldx FROG_TMP0
    inx
    ldy #1
    jsr tilemap_plot

    lda #FROG_MCOL_GRASS
    sta ZP_ARG
    lda #FROG_C_BAY_BL
    ldx FROG_TMP0
    ldy #2
    jsr tilemap_plot

    lda #FROG_MCOL_GRASS
    sta ZP_ARG
    lda #FROG_C_BAY_BR
    ldx FROG_TMP0
    inx
    ldy #2
    jsr tilemap_plot
    rts

; -----------------------------------------------------------------------------
; frog_draw_banks - Disegna sponde erbose (13-14, 23-24) e siepe tane (1-2)
; -----------------------------------------------------------------------------
frog_draw_banks:
    lda #13
    ldx #FROG_C_GRASS_T
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row
    lda #14
    ldx #FROG_C_GRASS_B
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row

    lda #23
    ldx #FROG_C_GRASS_T
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row
    lda #24
    ldx #FROG_C_GRASS_B
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row

    lda #1
    ldx #FROG_C_HEDGE_T
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row
    lda #2
    ldx #FROG_C_HEDGE_B
    ldy #FROG_MCOL_GRASS
    jsr tilemap_fill_row

    ldx #$00
.fdb_bay_loop:
    stx FROG_K
    lda frog_bayc,x
    sta FROG_TMP1               ; prima colonna della tana
    ldy #$00
.fdb_clear_4:
    sty FROG_TMP2
    tya
    clc
    adc FROG_TMP1
    sta FROG_TMP3               ; col

    lda #COLOR_BLACK
    sta ZP_ARG
    lda #FROG_C_SPACE
    ldx FROG_TMP3
    ldy #1
    jsr tilemap_plot

    lda #COLOR_BLACK
    sta ZP_ARG
    lda #FROG_C_SPACE
    ldx FROG_TMP3
    ldy #2
    jsr tilemap_plot

    ldy FROG_TMP2
    iny
    cpy #4
    bcc .fdb_clear_4

    ldx FROG_K
    lda FROG_BAY,x
    beq .fdb_next_bay
    txa
    jsr frog_draw_bay
.fdb_next_bay:
    ldx FROG_K
    inx
    cpx #5
    bcc .fdb_bay_loop
    rts

; -----------------------------------------------------------------------------
; frog_score_inc10 - Aggiunge esattamente 10 punti ai 6 digit BCD senza SED
; -----------------------------------------------------------------------------
frog_score_inc10:
    lda FROG_SCORE_0
    clc
    adc #$10
    cmp #$A0
    bcc .fsi_s0
    sec
    sbc #$A0
    sta FROG_SCORE_0

    ; Carry sulle centinaia (nibble basso di FROG_SCORE_1)
    lda FROG_SCORE_1
    clc
    adc #$01
    sta FROG_TMP0
    and #$0F
    cmp #$0A
    bcc .fsi_s1
    lda FROG_TMP0
    clc
    adc #$06
    cmp #$A0
    bcc .fsi_s1
    sec
    sbc #$A0
    sta FROG_SCORE_1

    ; Carry sulle decine di migliaia (nibble basso di FROG_SCORE_2)
    lda FROG_SCORE_2
    clc
    adc #$01
    sta FROG_TMP0
    and #$0F
    cmp #$0A
    bcc .fsi_s2
    lda FROG_TMP0
    clc
    adc #$06
.fsi_s2:
    sta FROG_SCORE_2
    rts
.fsi_s1:
    lda FROG_TMP0
    sta FROG_SCORE_1
    rts
.fsi_s0:
    sta FROG_SCORE_0
    rts

; -----------------------------------------------------------------------------
; frog_score_up - A = numero di decine di punti (1 = +10, 5..29 = bay, 100 = +1000)
; Aggiorna punteggio, HUD e assegna vita extra ogni 5000 punti.
; -----------------------------------------------------------------------------
frog_score_up:
    tax
    beq .fsu_done
.fsu_add_loop:
    stx FROG_TMP3
    jsr frog_score_inc10
    ldx FROG_TMP3
    dex
    bne .fsu_add_loop

    jsr frog_hud_score

    ; Controllo bonus 5000 punti finche' FROG_NEXT_B_2 < $06 (60000)
    lda FROG_NEXT_B_2
    cmp #$06
    bcs .fsu_done
    lda FROG_SCORE_2
    cmp FROG_NEXT_B_2
    bcc .fsu_done
    bne .fsu_award_life
    lda FROG_SCORE_1
    cmp FROG_NEXT_B_1
    bcc .fsu_done

.fsu_award_life:
    ; nextbonus += $50 in FROG_NEXT_B_1 / FROG_NEXT_B_2 (BCD senza SED)
    lda FROG_NEXT_B_1
    beq .fsu_nb_half
    lda #$00
    sta FROG_NEXT_B_1
    inc FROG_NEXT_B_2
    jmp .fsu_nb_done
.fsu_nb_half:
    lda #$50
    sta FROG_NEXT_B_1
.fsu_nb_done:
    lda FROG_LIVES
    cmp #4
    bcs .fsu_life_msg
    inc FROG_LIVES
.fsu_life_msg:
    jsr frog_hud_lives
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
    lda #14
    ldx #<frog_str_extra
    ldy #>frog_str_extra
    jsr frog_msg_show
    lda #90
    sta FROG_MSGT
.fsu_done:
    rts

; -----------------------------------------------------------------------------
; frog_check_hiscore - Confronta score con hi-score, aggiorna se maggiore
; Output: A = 1 se nuovo record, 0 altrimenti
; -----------------------------------------------------------------------------
frog_check_hiscore:
    lda FROG_SCORE_2
    cmp FROG_HI_2
    bcc .fch_no
    bne .fch_yes
    lda FROG_SCORE_1
    cmp FROG_HI_1
    bcc .fch_no
    bne .fch_yes
    lda FROG_SCORE_0
    cmp FROG_HI_0
    bcc .fch_no
    beq .fch_no
.fch_yes:
    lda FROG_SCORE_0
    sta FROG_HI_0
    lda FROG_SCORE_1
    sta FROG_HI_1
    lda FROG_SCORE_2
    sta FROG_HI_2
    lda #$01
    rts
.fch_no:
    lda #$00
    rts

; -----------------------------------------------------------------------------
; frog_hud_show_game_over - Schermata Game Over + riepilogo punti e record
; -----------------------------------------------------------------------------
frog_hud_show_game_over:
    jsr sprite_hide_all
    jsr raster_lanes_reset_scroll
    jsr vic_clear_screen
    jsr sid_init

    lda #COLOR_RED
    jsr text_set_color
    lda #6
    ldx #15
    jsr text_gotoxy
    lda #>frog_str_over
    ldx #<frog_str_over
    jsr text_print

    lda #COLOR_WHITE
    jsr text_set_color
    lda #10
    ldx #12
    jsr text_gotoxy
    lda #>frog_str_punti
    ldx #<frog_str_punti
    jsr text_print
    lda FROG_SCORE_2
    ldx FROG_SCORE_1
    ldy FROG_SCORE_0
    jsr text_print_bcd6

    lda #COLOR_CYAN
    jsr text_set_color
    lda #12
    ldx #12
    jsr text_gotoxy
    lda #>frog_str_lvl
    ldx #<frog_str_lvl
    jsr text_print
    jsr frog_print_level_2d

    jsr frog_check_hiscore
    sta FROG_NEW_REC
    beq .fgo_no_rec

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #15
    ldx #13
    jsr text_gotoxy
    lda #>frog_str_newrec
    ldx #<frog_str_newrec
    jsr text_print
    lda #SID_SFX_HYPERSPACE
    jsr sid_play_sfx
    jmp .fgo_rec_row

.fgo_no_rec:
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx

.fgo_rec_row:
    lda #COLOR_WHITE
    jsr text_set_color
    lda #19
    ldx #12
    jsr text_gotoxy
    lda #>frog_str_rec
    ldx #<frog_str_rec
    jsr text_print
    lda #19
    ldx #19
    jsr frog_hud_hiscore
    rts
