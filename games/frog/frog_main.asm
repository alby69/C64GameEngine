; =============================================================================
; FROG (C64 GAME ENGINE) - frog_main.asm
; =============================================================================
; Gioco stile Frogger per Commodore 64 costruito sopra C64GameEngine.
; Sfrutta:
;   - vic_driver.asm (charset UDG a $3000, multicolore, 38 colonne)
;   - tilemap.asm    (schermata TITOLO 40x25, righe corsie/sponde, plot)
;   - raster_lanes.asm (11 bande raster IRQ per scroll fine $D016 per corsia)
;   - sprite_mgr.asm (slot 0 con 12 fotogrammi della rana)
;   - input.asm      (joystick porte 1/2 + tastiera WASD/P/Spazio)
;   - sid_driver.asm (effetti sonori SID)
;   - text.asm       (punteggi BCD a 6 cifre e messaggi)
;
; COMPILAZIONE (dalla radice del progetto)
;   make game GAME=frog
;   acme -f cbm -o games/frog/frog.prg -I engine -I games/frog games/frog/frog_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp frog_entry

* = $0813
; Configurazione specifica del gioco prima dell'inclusione dell'engine
!src "frog_config.inc"

; Libreria riutilizzabile dell'engine (inclusa una sola volta)
!src "engine.asm"

; Dati grafici degli sprite ($2000) e del charset UDG ($3000)
!src "frog_sprites.asm"
!src "frog_charset.asm"

* = $3800
; Dati schermate/mappe corsie e HUD del gioco
!src "frog_screens.asm"
!src "frog_hud.asm"

; -----------------------------------------------------------------------------
; frog_entry - Inizializzazione tramite API dell'engine e avvio IRQ raster
; -----------------------------------------------------------------------------
frog_entry:
    sei
    cld
    jsr frog_init
    cli

frog_main_loop:
    jsr raster_lanes_wait_frame
    jsr input_read_kbd
    jsr input_read_joy_any
    jsr frog_update
    jsr sid_tick
    jmp frog_main_loop

; -----------------------------------------------------------------------------
; frog_init - Inizializza video, audio, sprite, charset, bande raster e titolo
; -----------------------------------------------------------------------------
frog_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init

    lda #COLOR_BLACK
    jsr vic_set_border
    jsr vic_set_bg

    ; Multicolore testo: %01 = blu (acqua), %10 = marrone (legno)
    lda #COLOR_BLUE
    ldx #COLOR_BROWN
    ldy #$01
    jsr vic_set_bg_multicolor

    ; Modalita' 38 colonne per mascherare gli 8 pixel di scroll ai bordi
    lda #$01
    jsr vic_set_cols_38

    ; Attiva charset UDG a $3000 ($D018 = $1C)
    jsr vic_set_charset_3000

    ; Azzera hi-score all'avvio
    lda #$00
    sta FROG_HI_0
    sta FROG_HI_1
    sta FROG_HI_2
    sta FROG_LAST_FRM

    ; Configura e avvia lo sequenziatore raster su 11 bande
    lda #<frog_evl
    sta ZP_SRC
    lda #>frog_evl
    sta ZP_SRC + 1
    lda #<frog_evv
    sta ZP_DST
    lda #>frog_evv
    sta ZP_DST + 1
    lda #11
    ldx #$10
    jsr raster_lanes_setup
    jsr raster_lanes_init

    jsr frog_enter_title
    rts

; -----------------------------------------------------------------------------
; frog_enter_title - Prepara schermata TITOLO e sprite rana animato
; -----------------------------------------------------------------------------
frog_enter_title:
    lda #FROG_STATE_TITLE
    sta FROG_STATE
    jsr sid_init
    jsr raster_lanes_reset_scroll

    lda #<frog_title_chars
    sta ZP_SRC
    lda #>frog_title_chars
    sta ZP_SRC + 1
    lda #<frog_title_colors
    sta ZP_DST
    lda #>frog_title_colors
    sta ZP_DST + 1
    jsr tilemap_draw_screen

    lda #24
    ldx #10
    jsr frog_hud_hiscore

    lda #$00
    ldx #FROG_BLOCK_BASE + 6
    jsr sprite_set_frame
    lda #$00
    ldx #COLOR_LIGHTGREEN
    jsr sprite_set_color
    lda #$00
    jsr sprite_enable

    lda #16
    sta FROG_TITLE_X_LO
    lda #$00
    sta FROG_TITLE_X_HI
    sta FROG_TITLE_T
    sta FROG_FRAME
    lda #$01
    sta FROG_WAIT_FIRE
    rts

; -----------------------------------------------------------------------------
; frog_update - Dispatch macchina a stati finiti
; -----------------------------------------------------------------------------
frog_update:
    inc FROG_FRAME
    lda FROG_STATE
    cmp #FROG_STATE_TITLE
    beq .fu_title
    cmp #FROG_STATE_PLAYING
    beq .fu_play
    cmp #FROG_STATE_DYING
    beq .fu_dying
    jmp frog_update_gameover
.fu_title:
    jmp frog_update_title
.fu_play:
    jmp frog_update_playing
.fu_dying:
    jmp frog_update_dying

; -----------------------------------------------------------------------------
; frog_update_title - Animazione rana sul titolo e attesa FIRE / SPAZIO
; -----------------------------------------------------------------------------
frog_update_title:
    ; Ogni 8 frame aggiorna l'animazione orizzontale e il colore della riga 23
    lda FROG_FRAME
    and #$07
    beq .fut_do_anim
    jmp .fut_check_input
.fut_do_anim:

    inc FROG_TITLE_T
    lda FROG_TITLE_T
    cmp #4
    bcc .fut_no_step
    lda #$00
    sta FROG_TITLE_T
    lda FROG_TITLE_X_LO
    clc
    adc #8
    sta FROG_TITLE_X_LO
    bcc .fut_chk_wrap
    inc FROG_TITLE_X_HI
.fut_chk_wrap:
    ; Wrap se X > 288 ($0120)
    lda FROG_TITLE_X_HI
    cmp #$01
    bcc .fut_no_step
    lda FROG_TITLE_X_LO
    cmp #33
    bcc .fut_no_step
    lda #16
    sta FROG_TITLE_X_LO
    lda #$00
    sta FROG_TITLE_X_HI

.fut_no_step:
    lda #FROG_BLOCK_BASE + 6
    ldx FROG_TITLE_T
    cpx #2
    bcs .fut_frame_ok
    lda #FROG_BLOCK_BASE + 7
.fut_frame_ok:
    tax
    lda #$00
    jsr sprite_set_frame

    ; Posizione X + 24, Y = 106
    lda FROG_TITLE_X_LO
    clc
    adc #24
    sta FROG_TMP0
    lda FROG_TITLE_X_HI
    adc #$00
    sta FROG_TMP1
    lda #$00
    ldx FROG_TMP0
    ldy #106
    jsr sprite_move
    lda #$00
    ldx FROG_TMP1
    jsr sprite_set_msb

    ; Colore lampeggiante giallo/bianco sulla riga 23 (col 10..29)
    lda #COLOR_YELLOW
    ldx FROG_TITLE_X_LO
    txa
    and #$10
    beq .fut_col_ok
    lda #COLOR_WHITE
    jmp .fut_paint_row
.fut_col_ok:
    lda #COLOR_YELLOW
.fut_paint_row:
    sta FROG_TMP2
    ldy #10
.fut_row_loop:
    sty FROG_K
    lda frog_title_chars + 23 * 40,y
    pha
    lda FROG_TMP2
    sta ZP_ARG
    pla
    ldx FROG_K
    ldy #23
    jsr tilemap_plot
    ldy FROG_K
    iny
    cpy #30
    bcc .fut_row_loop

.fut_check_input:
    jsr frog_is_start_pressed
    beq .fut_released
    lda FROG_WAIT_FIRE
    bne .fut_done
    jsr sprite_hide_all
    jsr frog_start_game
    rts
.fut_released:
    lda #$00
    sta FROG_WAIT_FIRE
.fut_done:
    rts

; Restituisce A = 1 se FIRE o SPAZIO premuti
frog_is_start_pressed:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .fisp_yes
    lda #$20
    jsr input_key_pressed
    bne .fisp_yes
    lda #$00
    rts
.fisp_yes:
    lda #$01
    rts

; -----------------------------------------------------------------------------
; frog_start_game - Avvia una nuova partita al livello 1
; -----------------------------------------------------------------------------
frog_start_game:
    lda #$00
    sta FROG_SCORE_0
    sta FROG_SCORE_1
    sta FROG_SCORE_2
    sta FROG_PAUSED
    sta FROG_PKEY
    sta FROG_NEXT_B_2
    lda #$50
    sta FROG_NEXT_B_1
    lda #FROG_LIVES_START
    sta FROG_LIVES
    lda #$01
    sta FROG_LEVEL

    jsr frog_setup_level
    jsr frog_respawn

    lda #15
    ldx #<frog_str_ready
    ldy #>frog_str_ready
    jsr frog_msg_show
    lda #60
    sta FROG_MSGT

    lda #FROG_STATE_PLAYING
    sta FROG_STATE
    rts

; -----------------------------------------------------------------------------
; frog_setup_level - Prepara tane, sponde, anelli corsie, tartarughe e HUD
; -----------------------------------------------------------------------------
frog_setup_level:
    lda #COLOR_WHITE
    jsr text_set_color
    jsr vic_clear_screen

    ldx #4
    lda #$00
.fsl_clr_bay:
    sta FROG_BAY,x
    dex
    bpl .fsl_clr_bay
    sta FROG_BAYS

    jsr frog_draw_banks
    jsr frog_init_lanes

    lda #$00
    sta FROG_DV_LO
    sta FROG_DV_HI
    sta FROG_SUNK
    sta FROG_CURG
    sta FROG_MSGT
    jsr frog_turtle_gfx
    jsr frog_hud_all
    rts

; -----------------------------------------------------------------------------
; frog_init_lanes - Popola FROG_RT / FROG_RB (9 x 80), colori e velocita'
; -----------------------------------------------------------------------------
frog_init_lanes:
    ldx FROG_LEVEL
    dex
    cpx #7
    bcc .fil_m_ok
    ldx #6
.fil_m_ok:
    stx FROG_TMP3               ; m = min(level - 1, 6)

    lda #$00
    sta FROG_LANE
.fil_lane_loop:
    ldx FROG_LANE
    lda frog_off80_lo,x
    sta FROG_P0_LO
    lda frog_off80_hi,x
    sta FROG_P0_HI

    ; Base sorgente LANEDEF + l*40
    lda frog_off40_lo,x
    clc
    adc #<frog_lanedef
    sta ZP_SRC
    lda frog_off40_hi,x
    adc #>frog_lanedef
    sta ZP_SRC + 1

    ; Copia 40 caselle duplicate nei buffer FROG_RT e FROG_RB
    ldy #$00
.fil_copy_40:
    lda (ZP_SRC),y
    sta FROG_TMP0               ; carattere sopra

    ; Destinazione FROG_RT + off80 + y
    clc
    lda FROG_P0_LO
    adc #<FROG_RT
    sta ZP_DST
    lda FROG_P0_HI
    adc #>FROG_RT
    sta ZP_DST + 1
    lda FROG_TMP0
    sta (ZP_DST),y

    ; Duplica a +40
    tya
    pha
    clc
    adc #40
    tay
    lda FROG_TMP0
    sta (ZP_DST),y
    pla
    tay

    ; Carattere inferiore: se != 32 allora c + 32
    lda FROG_TMP0
    cmp #FROG_C_SPACE
    beq .fil_bot_space
    clc
    adc #32
.fil_bot_space:
    sta FROG_TMP1

    clc
    lda FROG_P0_LO
    adc #<FROG_RB
    sta ZP_DST
    lda FROG_P0_HI
    adc #>FROG_RB
    sta ZP_DST + 1
    lda FROG_TMP1
    sta (ZP_DST),y

    tya
    pha
    clc
    adc #40
    tay
    lda FROG_TMP1
    sta (ZP_DST),y
    pla
    tay

    iny
    cpy #40
    bcc .fil_copy_40

    ; Azzera stato corsia e imposta velocita' scalata per livello
    ldx FROG_LANE
    lda #$00
    sta FROG_OFF,x
    sta FROG_XS,x
    sta FROG_ACC,x
    txa
    ldx #$00
    jsr raster_lanes_set_scroll

    ldx FROG_LANE
    lda frog_bspd,x
    sta FROG_TMP0
    lsr
    lsr
    sta FROG_TMP1               ; delta = sp >> 2
    lda FROG_TMP0
    ldy FROG_TMP3
    beq .fil_spd_ok
.fil_spd_mul:
    clc
    adc FROG_TMP1
    dey
    bne .fil_spd_mul
.fil_spd_ok:
    sta FROG_SPD,x

    ; Colora le 2 righe della corsia con bit 3 attivo (multicolore)
    lda frog_lcolr,x
    clc
    adc #$08
    sta FROG_TMP2
    lda frog_lane_rows,x
    sta FROG_TMP0

    lda FROG_TMP0
    ldx #FROG_C_SPACE
    ldy FROG_TMP2
    jsr tilemap_fill_row

    lda FROG_TMP0
    clc
    adc #$01
    ldx #FROG_C_SPACE
    ldy FROG_TMP2
    jsr tilemap_fill_row

    lda FROG_LANE
    jsr frog_rot_lane

    inc FROG_LANE
    lda FROG_LANE
    cmp #9
    bcs .fil_done
    jmp .fil_lane_loop
.fil_done:
    rts

; -----------------------------------------------------------------------------
; frog_rot_lane - A = indice corsia (0-8): copia 40 colonne dall'anello a Screen RAM
; -----------------------------------------------------------------------------
frog_rot_lane:
    sta FROG_TMP0
    tax
    lda frog_off80_lo,x
    clc
    adc FROG_OFF,x
    sta FROG_TMP1
    lda frog_off80_hi,x
    adc #$00
    sta FROG_TMP2

    ; Riga superiore
    clc
    lda FROG_TMP1
    adc #<FROG_RT
    sta ZP_SRC
    lda FROG_TMP2
    adc #>FROG_RT
    sta ZP_SRC + 1
    ldx FROG_TMP0
    lda frog_lane_rows,x
    jsr tilemap_copy_row

    ; Riga inferiore
    clc
    lda FROG_TMP1
    adc #<FROG_RB
    sta ZP_SRC
    lda FROG_TMP2
    adc #>FROG_RB
    sta ZP_SRC + 1
    ldx FROG_TMP0
    lda frog_lane_rows,x
    clc
    adc #$01
    jsr tilemap_copy_row
    rts

; -----------------------------------------------------------------------------
; frog_turtle_gfx - Aggiorna i 4 caratteri delle tartarughe (68, 100, 69, 101)
; Input: FROG_CURG = stato (0 = nuoto A, 1 = nuoto B, 2 = sott'acqua)
; -----------------------------------------------------------------------------
frog_turtle_gfx:
    lda FROG_CURG
    asl
    asl
    asl
    asl
    asl                         ; f * 32 (max 64)
    clc
    adc #<frog_tg_frames
    sta FROG_P1_LO
    lda #$00
    adc #>frog_tg_frames
    sta FROG_P1_HI

    lda FROG_P1_LO
    sta ZP_SRC
    lda FROG_P1_HI
    sta ZP_SRC + 1
    lda #FROG_C_TURT
    jsr vic_set_char_bitmap

    lda FROG_P1_LO
    clc
    adc #8
    sta ZP_SRC
    lda FROG_P1_HI
    adc #$00
    sta ZP_SRC + 1
    lda #FROG_C_TURT_BL
    jsr vic_set_char_bitmap

    lda FROG_P1_LO
    clc
    adc #16
    sta ZP_SRC
    lda FROG_P1_HI
    adc #$00
    sta ZP_SRC + 1
    lda #FROG_C_TURTR
    jsr vic_set_char_bitmap

    lda FROG_P1_LO
    clc
    adc #24
    sta ZP_SRC
    lda FROG_P1_HI
    adc #$00
    sta ZP_SRC + 1
    lda #FROG_C_TURT_BR
    jsr vic_set_char_bitmap
    rts

; -----------------------------------------------------------------------------
; frog_respawn - Riposiziona la rana alla riga di partenza (u = 11)
; -----------------------------------------------------------------------------
frog_respawn:
    lda #152
    sta FROG_FX_LO
    lda #$00
    sta FROG_FX_HI
    sta FROG_FACE
    sta FROG_HOPT
    sta FROG_HVX
    sta FROG_HVY
    sta FROG_DEAD
    sta FROG_HOME
    sta FROG_TCNT

    lda #11
    sta FROG_FU
    sta FROG_BEST
    lda #10
    sta FROG_HC
    lda #12
    sta FROG_BARN
    jsr frog_hud_draw_bar

    lda #$FF
    sta FROG_CURF
    lda #$00
    ldx #COLOR_LIGHTGREEN
    jsr sprite_set_color
    jsr frog_draw_sprite
    lda #$00
    jsr sprite_enable
    rts

; -----------------------------------------------------------------------------
; frog_draw_sprite - Aggiorna fotogramma e coordinate hardware sprite 0
; -----------------------------------------------------------------------------
frog_draw_sprite:
    lda FROG_FACE
    asl
    ldx FROG_HOPT
    beq .fds_frame_ok
    clc
    adc #$01
.fds_frame_ok:
    cmp FROG_CURF
    beq .fds_pos
    sta FROG_CURF
    clc
    adc #FROG_BLOCK_BASE
    tax
    lda #$00
    jsr sprite_set_frame

.fds_pos:
    ; sx = fx + 24 + signed(FROG_HVX)
    lda FROG_HVX
    bpl .fds_hvx_pos
    lda #$FF
    jmp .fds_hvx_hi
.fds_hvx_pos:
    lda #$00
.fds_hvx_hi:
    sta FROG_TMP1

    lda FROG_FX_LO
    clc
    adc #24
    sta FROG_TMP0
    lda FROG_FX_HI
    adc #$00
    sta FROG_TMP2

    lda FROG_TMP0
    clc
    adc FROG_HVX
    sta FROG_TMP0
    lda FROG_TMP2
    adc FROG_TMP1
    sta FROG_TMP1

    ; sy = 58 + 16 * fu + signed(FROG_HVY)
    lda FROG_FU
    asl
    asl
    asl
    asl
    clc
    adc #58
    clc
    adc FROG_HVY
    tay
    ldx FROG_TMP0
    lda #$00
    jsr sprite_move

    lda #$00
    ldx FROG_TMP1
    jsr sprite_set_msb
    rts

; -----------------------------------------------------------------------------
; frog_read_dir - Restituisce in A: 0=su, 1=giu, 2=sx, 3=dx, 4=nessuno
; -----------------------------------------------------------------------------
frog_read_dir:
    lda #JOY_UP
    jsr input_is_pressed
    bne .frd_up
    lda #JOY_DOWN
    jsr input_is_pressed
    bne .frd_down
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .frd_left
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .frd_right

    ; W A S D tramite matrice e codice ASCII
    lda #1
    ldx #$02                    ; W
    jsr input_key_matrix
    bne .frd_up
    lda #2
    ldx #$02                    ; S
    jsr input_key_matrix
    bne .frd_down
    lda #2
    ldx #$01                    ; A
    jsr input_key_matrix
    bne .frd_left
    lda #2
    ldx #$04                    ; D
    jsr input_key_matrix
    bne .frd_right

    lda #$04
    rts
.frd_up:
    lda #$00
    rts
.frd_down:
    lda #$01
    rts
.frd_left:
    lda #$02
    rts
.frd_right:
    lda #$03
    rts

; -----------------------------------------------------------------------------
; frog_hop - Esegue un salto nella direzione A (0-3)
; -----------------------------------------------------------------------------
frog_hop:
    sta FROG_FACE
    lda #$00
    sta FROG_MOVED

    lda FROG_FACE
    beq .fhop_up
    cmp #1
    beq .fhop_down
    cmp #2
    beq .fhop_left
    jmp .fhop_right

.fhop_up:
    lda FROG_FU
    bne .fhop_up_ok
    jmp .fhop_chk
.fhop_up_ok:
    dec FROG_FU
    lda #0
    sta FROG_HVX
    lda #16
    sta FROG_HVY
    lda #0
    sta FROG_HSX
    lda #252                    ; -4
    sta FROG_HSY
    lda #1
    sta FROG_MOVED
    jmp .fhop_chk

.fhop_down:
    lda FROG_FU
    cmp #11
    bcc .fhop_down_ok
    jmp .fhop_chk
.fhop_down_ok:
    inc FROG_FU
    lda #0
    sta FROG_HVX
    lda #240                    ; -16
    sta FROG_HVY
    lda #0
    sta FROG_HSX
    lda #4
    sta FROG_HSY
    lda #1
    sta FROG_MOVED
    jmp .fhop_chk

.fhop_left:
    ; fx > 12 -> move -8
    lda FROG_FX_HI
    bne .fhop_do_left
    lda FROG_FX_LO
    cmp #13
    bcc .fhop_chk
.fhop_do_left:
    lda FROG_FX_LO
    sec
    sbc #8
    sta FROG_FX_LO
    bcs .fhop_l_hi
    dec FROG_FX_HI
.fhop_l_hi:
    lda #8
    sta FROG_HVX
    lda #0
    sta FROG_HVY
    lda #254                    ; -2
    sta FROG_HSX
    lda #0
    sta FROG_HSY
    lda #1
    sta FROG_MOVED
    jmp .fhop_chk

.fhop_right:
    ; fx < 292 ($0124)
    lda FROG_FX_HI
    beq .fhop_do_right
    lda FROG_FX_LO
    cmp #36
    bcs .fhop_chk
.fhop_do_right:
    lda FROG_FX_LO
    clc
    adc #8
    sta FROG_FX_LO
    bcc .fhop_r_hi
    inc FROG_FX_HI
.fhop_r_hi:
    lda #248                    ; -8
    sta FROG_HVX
    lda #0
    sta FROG_HVY
    lda #2
    sta FROG_HSX
    lda #0
    sta FROG_HSY
    lda #1
    sta FROG_MOVED

.fhop_chk:
    lda FROG_MOVED
    beq .fhop_done
    lda #4
    sta FROG_HOPT
    lda #7
    sta FROG_HC
    lda #SID_SFX_BLIP
    jsr sid_play_sfx

    lda FROG_FU
    cmp FROG_BEST
    bcs .fhop_done
    sta FROG_BEST
    lda #$01                    ; +10 punti
    jsr frog_score_up
.fhop_done:
    rts

; -----------------------------------------------------------------------------
; frog_land - Verifica atterraggio nelle tane (fu == 0)
; -----------------------------------------------------------------------------
frog_land:
    lda FROG_FU
    bne .fl_done
    lda #$00
    sta FROG_TMP0               ; ok = 0
    ldx #$00
.fl_loop:
    stx FROG_K
    ; c0 = BAYC[k] * 8 (8-bit in 0..256? 32*8 = 256 -> serve 16 bit!)
    lda frog_bayc,x
    sta FROG_TMP1
    lda #$00
    sta FROG_TMP2
    asl FROG_TMP1
    rol FROG_TMP2
    asl FROG_TMP1
    rol FROG_TMP2
    asl FROG_TMP1
    rol FROG_TMP2               ; c0 in TMP1/TMP2

    ; Verifica fx + 4 >= c0
    lda FROG_FX_LO
    clc
    adc #4
    sta ZP_TMP
    lda FROG_FX_HI
    adc #$00
    cmp FROG_TMP2
    bcc .fl_next
    bne .fl_chk_right
    lda ZP_TMP
    cmp FROG_TMP1
    bcc .fl_next

.fl_chk_right:
    ; Verifica fx <= c0 + 20 -> c0 + 21 > fx
    lda FROG_TMP1
    clc
    adc #21
    sta ZP_TMP
    lda FROG_TMP2
    adc #$00
    cmp FROG_FX_HI
    bcc .fl_next
    bne .fl_chk_empty
    lda ZP_TMP
    cmp FROG_FX_LO
    beq .fl_next
    bcc .fl_next

.fl_chk_empty:
    ldx FROG_K
    lda FROG_BAY,x
    bne .fl_next
    stx FROG_HB
    lda #$01
    sta FROG_TMP0

.fl_next:
    ldx FROG_K
    inx
    cpx #5
    bcc .fl_loop

    lda FROG_TMP0
    beq .fl_die
    lda #$01
    sta FROG_HOME
    rts
.fl_die:
    lda #$01
    sta FROG_DEAD
.fl_done:
    rts

; -----------------------------------------------------------------------------
; frog_step_lane - Avanza di 1 pixel la corsia FROG_LANE (0-8)
; -----------------------------------------------------------------------------
frog_step_lane:
    ldx FROG_LANE
    lda #$00
    sta FROG_CARRY
    cpx #5
    bcs .fsl_no_carry
    lda frog_lane_u,x
    cmp FROG_FU
    bne .fsl_no_carry
    lda FROG_HOPT
    bne .fsl_no_carry
    lda #$01
    sta FROG_CARRY
.fsl_no_carry:
    lda frog_dirr,x
    beq .fsl_left

    ; Scorrimento a destra
    lda FROG_XS,x
    clc
    adc #$01
    sta FROG_XS,x
    lda FROG_CARRY
    beq .fsl_r_scroll
    inc FROG_FX_LO
    bne .fsl_r_scroll
    inc FROG_FX_HI
.fsl_r_scroll:
    ldx FROG_LANE
    lda FROG_XS,x
    cmp #8
    beq .fsl_r_wrap
    stx FROG_TMP0
    tax
    lda FROG_TMP0
    jsr raster_lanes_set_scroll
    rts
.fsl_r_wrap:
    lda #$00
    sta FROG_XS,x
    txa
    ldx #$00
    jsr raster_lanes_set_scroll
    ldx FROG_LANE
    lda FROG_OFF,x
    beq .fsl_r_39
    sec
    sbc #$01
    sta FROG_OFF,x
    jmp .fsl_r_rot
.fsl_r_39:
    lda #39
    sta FROG_OFF,x
.fsl_r_rot:
    lda FROG_LANE
    jsr frog_rot_lane
    rts

.fsl_left:
    ; Scorrimento a sinistra
    lda FROG_CARRY
    beq .fsl_l_chk0
    lda FROG_FX_LO
    ora FROG_FX_HI
    beq .fsl_l_chk0
    lda FROG_FX_LO
    bne .fsl_l_dec
    dec FROG_FX_HI
.fsl_l_dec:
    dec FROG_FX_LO

.fsl_l_chk0:
    ldx FROG_LANE
    lda FROG_XS,x
    beq .fsl_l_wrap
    sec
    sbc #$01
    sta FROG_XS,x
    stx FROG_TMP0
    tax
    lda FROG_TMP0
    jsr raster_lanes_set_scroll
    rts
.fsl_l_wrap:
    lda #7
    sta FROG_XS,x
    txa
    ldx #7
    jsr raster_lanes_set_scroll
    ldx FROG_LANE
    lda FROG_OFF,x
    cmp #39
    beq .fsl_l_0
    clc
    adc #$01
    sta FROG_OFF,x
    jmp .fsl_l_rot
.fsl_l_0:
    lda #$00
    sta FROG_OFF,x
.fsl_l_rot:
    lda FROG_LANE
    jsr frog_rot_lane
    rts

; -----------------------------------------------------------------------------
; frog_sample_rt - A = offset X pixel (3, 8, 12) sulla corsia FROG_TMP0
; Restituisce in A il codice carattere della corsia (FROG_RT[base + k])
; -----------------------------------------------------------------------------
frog_sample_rt:
    sta FROG_TMP1
    ldx FROG_TMP0               ; corsia l
    lda FROG_FX_LO
    clc
    adc FROG_TMP1
    sta ZP_TMP
    lda FROG_FX_HI
    adc #$00
    sta ZP_TMP2

    lda ZP_TMP
    sec
    sbc FROG_XS,x
    sta ZP_TMP
    lda ZP_TMP2
    sbc #$00
    bpl .fsr_nonneg
    lda #$00
    sta ZP_TMP
.fsr_nonneg:
    lsr
    ror ZP_TMP
    lsr
    ror ZP_TMP
    lsr
    ror ZP_TMP
    lda ZP_TMP                  ; k = 0..39

    clc
    adc frog_off80_lo,x
    sta ZP_SRC
    lda frog_off80_hi,x
    adc #$00
    sta ZP_SRC + 1

    lda ZP_SRC
    clc
    adc FROG_OFF,x
    sta ZP_SRC
    bcc .fsr_add_base
    inc ZP_SRC + 1
.fsr_add_base:
    lda ZP_SRC
    clc
    adc #<FROG_RT
    sta ZP_SRC
    lda ZP_SRC + 1
    adc #>FROG_RT
    sta ZP_SRC + 1

    ldy #$00
    lda (ZP_SRC),y
    rts

; -----------------------------------------------------------------------------
; frog_hazard - Restituisce A = 1 se la rana e' su acqua/veicolo letale
; -----------------------------------------------------------------------------
frog_hazard:
    ldx FROG_FU
    lda frog_lane_of_u,x
    cmp #255
    bne .fh_in_lane
    lda #$00
    rts
.fh_in_lane:
    sta FROG_TMP0
    cmp #5
    bcs .fh_road

    ; Fiume: controlla appoggio centrale (+8)
    lda #8
    jsr frog_sample_rt
    cmp #65
    bcc .fh_hit
    cmp #70
    bcs .fh_hit
    cmp #68
    bcc .fh_safe
    lda FROG_SUNK
    bne .fh_hit
.fh_safe:
    lda #$00
    rts
.fh_road:
    ; Strada: controlla piedi (+3 e +12)
    lda #3
    jsr frog_sample_rt
    cmp #FROG_C_SPACE
    bne .fh_hit
    lda #12
    jsr frog_sample_rt
    cmp #FROG_C_SPACE
    bne .fh_hit
    lda #$00
    rts
.fh_hit:
    lda #$01
    rts

; -----------------------------------------------------------------------------
; frog_update_playing - Logica di gioco frame-per-frame
; -----------------------------------------------------------------------------
frog_update_playing:
    ; Tasto P ($50 o riga 5 col 1) -> toggle pausa
    lda #$50
    jsr input_key_pressed
    bne .fup_p_down
    lda #5
    ldx #$02
    jsr input_key_matrix
    bne .fup_p_down
    lda #$00
    sta FROG_PKEY
    jmp .fup_chk_pause
.fup_p_down:
    lda FROG_PKEY
    bne .fup_chk_pause
    lda #$01
    sta FROG_PKEY
    lda FROG_PAUSED
    eor #$01
    sta FROG_PAUSED
    beq .fup_unpause
    lda #17
    ldx #<frog_str_pausa
    ldy #>frog_str_pausa
    jsr frog_msg_show
    lda #$00
    jsr sid_set_volume
    jmp .fup_chk_pause
.fup_unpause:
    jsr frog_msg_clear
    lda #15
    jsr sid_set_volume

.fup_chk_pause:
    lda FROG_PAUSED
    beq .fup_active
    rts
.fup_active:
    lda FROG_MSGT
    beq .fup_hop_logic
    dec FROG_MSGT
    bne .fup_hop_logic
    jsr frog_msg_clear

.fup_hop_logic:
    lda FROG_HC
    beq .fup_chk_hop
    dec FROG_HC
.fup_chk_hop:
    lda FROG_HOPT
    beq .fup_wait_dir
    dec FROG_HOPT
    lda FROG_HVX
    clc
    adc FROG_HSX
    sta FROG_HVX
    lda FROG_HVY
    clc
    adc FROG_HSY
    sta FROG_HVY
    lda FROG_HOPT
    bne .fup_lanes
    sta FROG_HVX
    sta FROG_HVY
    jsr frog_land
    jmp .fup_lanes

.fup_wait_dir:
    lda FROG_HC
    bne .fup_lanes
    jsr frog_read_dir
    cmp #4
    bcs .fup_lanes
    jsr frog_hop

.fup_lanes:
    lda #$00
    sta FROG_LANE
.fup_lane_loop:
    ldx FROG_LANE
    lda FROG_ACC,x
    clc
    adc FROG_SPD,x
    sta FROG_ACC,x
.fup_acc_loop:
    ldx FROG_LANE
    lda FROG_ACC,x
    cmp #16
    bcc .fup_next_lane
    sec
    sbc #16
    sta FROG_ACC,x
    jsr frog_step_lane
    jmp .fup_acc_loop
.fup_next_lane:
    inc FROG_LANE
    lda FROG_LANE
    cmp #9
    bcc .fup_lane_loop

    ; Animazione tartarughe (ciclo 600 frame: $0258)
    inc FROG_DV_LO
    bne .fup_dv_ok
    inc FROG_DV_HI
.fup_dv_ok:
    lda FROG_DV_HI
    cmp #$02
    bcc .fup_dv_calc
    lda FROG_DV_LO
    cmp #$58
    bcc .fup_dv_calc
    lda #$00
    sta FROG_DV_LO
    sta FROG_DV_HI

.fup_dv_calc:
    lda #$00
    sta FROG_SUNK_TMP
    lda FROG_DV_LO
    lsr
    lsr
    lsr
    lsr
    and #$01
    sta FROG_G_TMP

    ; dv >= 420 ($01A4) ?
    lda FROG_DV_HI
    cmp #$01
    bcc .fup_turtle_apply
    bne .fup_chk_480            ; >= 512 ($0200) -> subito stato sommerso/riemergi
    lda FROG_DV_LO
    cmp #$A4
    bcc .fup_turtle_apply
    cmp #$E0                    ; 480 = $01E0
    bcs .fup_sunk_phase
    ; 420..479: lampeggia fra frame 0 e sott'acqua (2)
    lda #$00
    sta FROG_G_TMP
    lda FROG_DV_LO
    and #$04
    beq .fup_turtle_apply
    lda #$02
    sta FROG_G_TMP
    jmp .fup_turtle_apply

.fup_chk_480:
    ; dv >= 570 ($023A) -> riemerge prima della fine del ciclo
    lda FROG_DV_LO
    cmp #$3A
    bcs .fup_turtle_apply
.fup_sunk_phase:
    lda #$01
    sta FROG_SUNK_TMP
    lda #$02
    sta FROG_G_TMP

.fup_turtle_apply:
    lda FROG_SUNK_TMP
    sta FROG_SUNK
    lda FROG_G_TMP
    cmp FROG_CURG
    beq .fup_timer
    sta FROG_CURG
    jsr frog_turtle_gfx

.fup_timer:
    inc FROG_TCNT
    lda FROG_TCNT
    cmp #200
    bcc .fup_chk_hazard
    lda #$00
    sta FROG_TCNT
    lda FROG_BARN
    beq .fup_timeout
    dec FROG_BARN
    jsr frog_hud_draw_bar
    jmp .fup_chk_hazard
.fup_timeout:
    lda #$01
    sta FROG_DEAD

.fup_chk_hazard:
    lda FROG_HOPT
    bne .fup_draw
    lda FROG_DEAD
    bne .fup_handle_dead
    lda FROG_HOME
    bne .fup_handle_home
    jsr frog_hazard
    beq .fup_bounds
    lda #$01
    sta FROG_DEAD
    jmp .fup_handle_dead
.fup_bounds:
    ; Morte se fx < 4 o fx > 300 ($012C)
    lda FROG_FX_HI
    bne .fup_chk_right_edge
    lda FROG_FX_LO
    cmp #4
    bcc .fup_oob
    jmp .fup_draw
.fup_chk_right_edge:
    lda FROG_FX_LO
    cmp #45                     ; 256 + 45 = 301
    bcc .fup_draw
.fup_oob:
    lda #$01
    sta FROG_DEAD

.fup_handle_dead:
    jmp frog_enter_dying

.fup_handle_home:
    jmp frog_handle_bay_ok

.fup_draw:
    jsr frog_draw_sprite
    rts

; -----------------------------------------------------------------------------
; frog_enter_dying / frog_update_dying - Animazione morte senza loop bloccanti
; -----------------------------------------------------------------------------
frog_enter_dying:
    lda #$00
    sta FROG_HVX
    sta FROG_HVY
    sta FROG_HOPT
    sta FROG_DIE_K
    lda #7
    sta FROG_DIE_T

    lda FROG_FU
    beq .fed_road
    cmp #6
    bcs .fed_road
    lda #10                     ; tuffo
    sta FROG_DIE_F
    lda #$00
    ldx #COLOR_CYAN
    jsr sprite_set_color
    jmp .fed_sfx
.fed_road:
    lda #8                      ; spiaccicata
    sta FROG_DIE_F
    lda #$00
    ldx #COLOR_RED
    jsr sprite_set_color
.fed_sfx:
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    lda #$00
    ldx #FROG_BLOCK_BASE + 8
    ldy FROG_DIE_F
    cpy #10
    bne .fed_set_frm
    ldx #FROG_BLOCK_BASE + 10
.fed_set_frm:
    jsr sprite_set_frame
    jsr frog_draw_sprite
    lda #FROG_STATE_DYING
    sta FROG_STATE
    rts

frog_update_dying:
    dec FROG_DIE_T
    bne .fud_wait
    inc FROG_DIE_K
    lda FROG_DIE_K
    cmp #8
    bcc .fud_anim
    beq .fud_hide
    cmp #12
    bcc .fud_wait_delay
    ; Fine morte: scala vita o Game Over
    dec FROG_LIVES
    beq .fud_gameover
    jsr frog_hud_lives
    jsr frog_respawn
    lda #FROG_STATE_PLAYING
    sta FROG_STATE
    rts
.fud_gameover:
    jsr frog_enter_gameover
    rts
.fud_hide:
    lda #$00
    jsr sprite_disable
    lda #30
    sta FROG_DIE_T
    rts
.fud_anim:
    lda #7
    sta FROG_DIE_T
    lda FROG_DIE_K
    lsr
    lsr
    clc
    adc FROG_DIE_F
    clc
    adc #FROG_BLOCK_BASE
    tax
    lda #$00
    jsr sprite_set_frame
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
    rts
.fud_wait_delay:
    lda #1
    sta FROG_DIE_T
.fud_wait:
    rts

; -----------------------------------------------------------------------------
; frog_handle_bay_ok - Rana arrivata in una tana libera -> punti / livello
; -----------------------------------------------------------------------------
frog_handle_bay_ok:
    ldx FROG_HB
    lda #$01
    sta FROG_BAY,x
    inc FROG_BAYS
    txa
    jsr frog_draw_bay
    lda #$00
    jsr sprite_disable

    ; Punteggio tana = 50 + barn * 20 -> in decine: 5 + barn * 2
    lda FROG_BARN
    asl
    clc
    adc #5
    jsr frog_score_up

    lda #SID_SFX_HYPERSPACE
    jsr sid_play_sfx

    lda FROG_BAYS
    cmp #5
    bcc .fhb_next_frog

    ; Livello completato!
    lda #12
    ldx #<frog_str_clear
    ldy #>frog_str_clear
    jsr frog_msg_show
    lda #100                    ; +1000 punti
    jsr frog_score_up

    lda FROG_LEVEL
    cmp #99
    bcs .fhb_same_lvl
    inc FROG_LEVEL
.fhb_same_lvl:
    jsr frog_setup_level

.fhb_next_frog:
    jsr frog_respawn
    rts

; -----------------------------------------------------------------------------
; frog_enter_gameover / frog_update_gameover
; -----------------------------------------------------------------------------
frog_enter_gameover:
    lda #FROG_STATE_GAMEOVER
    sta FROG_STATE
    lda #180
    sta FROG_OVER_T
    jsr frog_hud_show_game_over
    rts

frog_update_gameover:
    jsr frog_is_start_pressed
    bne .fug_exit
    dec FROG_OVER_T
    bne .fug_done
.fug_exit:
    jsr frog_enter_title
.fug_done:
    rts
