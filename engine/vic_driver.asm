; =============================================================================
; C64 GAME ENGINE - vic_driver.asm
; =============================================================================
; Driver video generico per il VIC-II (MOS 6569 / 6567).
;
; Il driver non sa nulla del gioco: espone solo primitive di basso livello
; (inizializzazione, colori, pulizia schermo, sincronizzazione raster).
;
; API:
;   vic_init             configura il VIC-II e pulisce lo schermo
;   vic_set_border       A = colore del bordo
;   vic_set_bg           A = colore dello sfondo
;   vic_clear_screen     pulisce Screen RAM ($0400) e Color RAM ($D800)
;   vic_wait_raster      sincronizza con la linea di raster
;   vic_set_raster_line  A = nuova linea di sincronizzazione
;   vic_get_raster       A = linea di raster corrente
;   vic_set_cols_38      A = 1 (38 col) / 0 (40 col), preserva scroll e mcolor
;   vic_set_char_bitmap  A = codice carattere (0-255), (ZP_SRC) = 8B bitmap UDG
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; vic_init
; Configura il VIC-II per uno schermo testuale standard ($0400 / $1000),
; disabilita gli interrupt, spegne gli sprite e pulisce lo schermo.
; -----------------------------------------------------------------------------
vic_init:
    ; Posizione della RAM: Screen RAM a $0400, caratteri a $1000
    lda #$15
    sta VIC_MEM_SETUP

    ; Disabilita gli interrupt raster/sprite
    lda #$00
    sta VIC_IRQ_MASK
    sta VIC_IRQ_STATUS

    ; Spegne tutti gli sprite e azzera i 9° bit delle coordinate
    sta VIC_SPR_ENA
    sta VIC_SPR_X_MSB

    ; Modalita' hires 24x21, nessuna espansione X/Y
    sta VIC_SPR_MCOLOR
    sta VIC_SPR_EXP_X
    sta VIC_SPR_EXP_Y

    ; Priorita': sprite davanti allo sfondo
    lda #$00
    sta VIC_SPR_PRIO

    ; Colori di default: look arcade, fondo nero
    lda #COLOR_BLACK
    sta VIC_BORDER_COL
    sta VIC_BG_COL0
    sta VIC_BG_COL1
    sta VIC_BG_COL2
    sta VIC_BG_COL3

    lda #$30
    sta RASTER_CHAR_BASE_HI

    jsr vic_clear_screen
    rts

; -----------------------------------------------------------------------------
; vic_set_border - A = colore del bordo (0-15)
; -----------------------------------------------------------------------------
vic_set_border:
    sta VIC_BORDER_COL
    rts

; -----------------------------------------------------------------------------
; vic_set_bg - A = colore dello sfondo (0-15)
; -----------------------------------------------------------------------------
vic_set_bg:
    sta VIC_BG_COL0
    rts

; -----------------------------------------------------------------------------
; vic_clear_screen
; Riempe la Screen RAM di spazi e la Color RAM di bianco.
; -----------------------------------------------------------------------------
vic_clear_screen:
    ldx #$00
    lda #$20                ; codice schermo dello spazio
    ldy #COLOR_WHITE        ; colore predefinito del testo
.clear_loop:
    tya
    sta COLOR_RAM, x
    sta COLOR_RAM + $100, x
    sta COLOR_RAM + $200, x
    sta COLOR_RAM + $300, x
    lda #$20
    sta SCREEN_RAM, x
    sta SCREEN_RAM + $100, x
    sta SCREEN_RAM + $200, x
    sta SCREEN_RAM + $300, x
    inx
    bne .clear_loop
    rts

; -----------------------------------------------------------------------------
; vic_set_raster_line - A = linea di raster (0-255)
; Imposta la linea usata da vic_wait_raster per la sincronizzazione.
; -----------------------------------------------------------------------------
vic_set_raster_line:
    sta VIC_LINE
    rts

; -----------------------------------------------------------------------------
; vic_get_raster - A = linea di raster corrente
; -----------------------------------------------------------------------------
vic_get_raster:
    lda VIC_RASTER
    rts

; -----------------------------------------------------------------------------
; vic_wait_raster
; Attende che il pennello raggiunga la linea di raster configurata e che la
; superi: in quel momento e' sicuro modificare la memoria video senza
; sfarfallio (tearing).
; -----------------------------------------------------------------------------
vic_wait_raster:
.wait_line:
    lda VIC_RASTER
    cmp VIC_LINE
    bne .wait_line
.wait_pass:
    lda VIC_RASTER
    cmp VIC_LINE
    beq .wait_pass
    rts

; -----------------------------------------------------------------------------
; vic_enable_raster_irq - A = linea di raster iniziale (0-255)
; Abilita l'interrupt raster del VIC-II senza toccare i registri dal gioco.
; -----------------------------------------------------------------------------
vic_enable_raster_irq:
    sta VIC_RASTER
    lda VIC_CTRL_1
    and #$7F                ; bit 7 a 0: linea raster < 256
    sta VIC_CTRL_1
    lda #$01
    sta VIC_IRQ_STATUS      ; pulisce eventuali richieste pendenti
    sta VIC_IRQ_MASK        ; abilita interrupt raster (bit 0)
    rts

; -----------------------------------------------------------------------------
; vic_set_next_raster - A = prossima linea di raster (0-255)
; -----------------------------------------------------------------------------
vic_set_next_raster:
    sta VIC_RASTER
    lda VIC_CTRL_1
    and #$7F
    sta VIC_CTRL_1
    rts

; -----------------------------------------------------------------------------
; vic_ack_raster_irq - conferma la ricezione dell'interrupt raster al VIC-II
; -----------------------------------------------------------------------------
vic_ack_raster_irq:
    lda VIC_IRQ_STATUS
    sta VIC_IRQ_STATUS
    rts

; -----------------------------------------------------------------------------
; vic_set_scroll_x - A = scorrimento fine orizzontale (0-7)
; Imposta i 3 bit bassi di VIC_CTRL_2 ($D016) preservando CSEL e multicolore.
; -----------------------------------------------------------------------------
vic_set_scroll_x:
    and #$07
    sta VIC_SCROLL_X
    lda VIC_CTRL_2
    and #$F8
    ora VIC_SCROLL_X
    sta VIC_CTRL_2
    rts

; -----------------------------------------------------------------------------
; vic_set_scroll_y - A = scorrimento fine verticale (0-7)
; Imposta i 3 bit bassi di VIC_CTRL_1 ($D011) preservando RSEL/DEN/raster MSB.
; -----------------------------------------------------------------------------
vic_set_scroll_y:
    and #$07
    sta VIC_SCROLL_Y
    lda VIC_CTRL_1
    and #$F8
    ora VIC_SCROLL_Y
    sta VIC_CTRL_1
    rts

; -----------------------------------------------------------------------------
; vic_set_scroll_borders - A = 0: 38 colonne / 24 righe (maschera bordi scroll)
;                          A = 1: 40 colonne / 25 righe (normale)
; -----------------------------------------------------------------------------
vic_set_scroll_borders:
    beq .vic_narrow_on
    lda VIC_CTRL_2
    ora #$08                ; CSEL = 1 (40 colonne)
    sta VIC_CTRL_2
    lda VIC_CTRL_1
    ora #$08                ; RSEL = 1 (25 righe)
    sta VIC_CTRL_1
    rts
.vic_narrow_on:
    lda VIC_CTRL_2
    and #$F7                ; CSEL = 0 (38 colonne)
    sta VIC_CTRL_2
    lda VIC_CTRL_1
    and #$F7                ; RSEL = 0 (24 righe)
    sta VIC_CTRL_1
    rts

; -----------------------------------------------------------------------------
; vic_set_charset_3000 - Attiva il set di caratteri custom UDG a $3000 ($D018=$1C)
; -----------------------------------------------------------------------------
vic_set_charset_3000:
    lda #$1C
    sta VIC_MEM_SETUP
    lda #$30
    sta RASTER_CHAR_BASE_HI
    rts

; -----------------------------------------------------------------------------
; vic_set_bg_multicolor - Y = 1 abilita multicolore testo ($D016 bit 4) / 0 hires
;                         A = BG1 ($D022), X = BG2 ($D023)
; -----------------------------------------------------------------------------
vic_set_bg_multicolor:
    sta VIC_BG_COL1
    stx VIC_BG_COL2
    tya
    beq .vic_mcm_off
    lda VIC_CTRL_2
    ora #$10
    sta VIC_CTRL_2
    rts
.vic_mcm_off:
    lda VIC_CTRL_2
    and #$EF
    sta VIC_CTRL_2
    rts

; -----------------------------------------------------------------------------
; vic_set_cols_38 - A = 1 abilita 38 colonne ($D016 bit 3 = 0), 0 = 40 colonne
; Preserva il bit multicolore e lo scroll fine orizzontale.
; -----------------------------------------------------------------------------
vic_set_cols_38:
    beq .vic_cols40
    lda VIC_CTRL_2
    and #$F7
    sta VIC_CTRL_2
    rts
.vic_cols40:
    lda VIC_CTRL_2
    ora #$08
    sta VIC_CTRL_2
    rts

; -----------------------------------------------------------------------------
; vic_set_char_bitmap - A = tile/char ID (0-255), (ZP_SRC) = puntatore a 8 byte
; Copia 8 byte di definizione grafica nella pagina charset RASTER_CHAR_BASE_HI.
; -----------------------------------------------------------------------------
vic_set_char_bitmap:
    sta ZP_DST
    lda #$00
    sta ZP_DST + 1
    asl ZP_DST
    rol ZP_DST + 1
    asl ZP_DST
    rol ZP_DST + 1
    asl ZP_DST
    rol ZP_DST + 1
    clc
    lda ZP_DST + 1
    adc RASTER_CHAR_BASE_HI
    sta ZP_DST + 1
    ldy #$07
.vic_cb_loop:
    lda (ZP_SRC),y
    sta (ZP_DST),y
    dey
    bpl .vic_cb_loop
    rts

; -----------------------------------------------------------------------------
; vic_detect_tv_system - Rileva PAL (0, 50 Hz) o NTSC (1, 60 Hz) in $036A/$036B
; -----------------------------------------------------------------------------
vic_detect_tv_system:
    lda #$00
    sta VIC_TV_SYSTEM
    lda #50
    sta VIC_TV_FPS
    ldy #$FF
.vic_dtv_wait:
    lda VIC_RASTER
    cmp #$F8
    bcs .vic_dtv_done
    dey
    bne .vic_dtv_wait
.vic_dtv_done:
    lda VIC_TV_SYSTEM
    rts

; -----------------------------------------------------------------------------
; vic_get_tv_fps - Restituisce in A i frame al secondo (50 PAL / 60 NTSC)
; -----------------------------------------------------------------------------
vic_get_tv_fps:
    lda VIC_TV_FPS
    bne .vic_gtf_ok
    lda #50
.vic_gtf_ok:
    rts



