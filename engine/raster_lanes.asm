; =============================================================================
; C64 GAME ENGINE - raster_lanes.asm
; =============================================================================
; Sequenziatore IRQ raster per scorrimento fine orizzontale ($D016) per banda.
; Consente di far scorrere fino a 16 corsie orizzontali a velocita' e direzioni
; diverse (es. Frogger, parallax platform, shoot'em up) mantenendo fissi HUD
; e bordi tramite maschera a 38 colonne.
;
; Si abilita definendo ENGINE_USE_RASTER_LANES = 1 prima di !src "engine.asm".
; Usa la RAM libera $C110-$C13F e $0365-$0368 (vedi c64hw.inc).
;
; API:
;   raster_lanes_setup       A = count (1-16), X = base $D016, ZP_SRC = lines, ZP_DST = map
;   raster_lanes_init        azzera scroll, aggancia IRQ su $0314/$0315 e avvia banda 0
;   raster_lanes_set_scroll  A = corsia (0-15), X = fine scroll (0-7)
;   raster_lanes_reset_scroll azzera lo scroll fine di tutte le 16 corsie
;   raster_lanes_wait_frame  sincronizza il main loop con RASTER_FRM
;   raster_lanes_irq         handler IRQ invocato per ogni split raster
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; raster_lanes_setup
; Configura le tabelle di bande raster prima di avviare l'IRQ.
; Input: A = numero bande (max 16), X = valore base VIC_CTRL_2 (es. $10),
;        ZP_SRC = puntatore linee raster, ZP_DST = puntatore mappa corsie ($FF = ferma)
; -----------------------------------------------------------------------------
raster_lanes_setup:
    cmp #17
    bcc .rl_cnt_ok
    lda #16
.rl_cnt_ok:
    sta RASTER_SPLITS_N
    stx RASTER_BASE_CTRL2

    ldy #$00
.rl_copy_loop:
    cpy RASTER_SPLITS_N
    bcs .rl_copy_done
    lda (ZP_SRC),y
    sta RASTER_LINES,y
    lda (ZP_DST),y
    sta RASTER_LANE_MAP,y
    iny
    jmp .rl_copy_loop
.rl_copy_done:
    rts

; -----------------------------------------------------------------------------
; raster_lanes_reset_scroll
; Porta a 0 il fine-scroll di tutte le 16 corsie logiche.
; -----------------------------------------------------------------------------
raster_lanes_reset_scroll:
    ldx #15
    lda #$00
.rl_clr_scroll:
    sta RASTER_SCROLL_VAL,x
    dex
    bpl .rl_clr_scroll
    rts

; -----------------------------------------------------------------------------
; raster_lanes_set_scroll - A = corsia (0-15), X = fine scroll (0-7)
; -----------------------------------------------------------------------------
raster_lanes_set_scroll:
    and #$0F
    tay
    txa
    and #$07
    sta RASTER_SCROLL_VAL,y
    rts

; -----------------------------------------------------------------------------
; raster_lanes_init
; Azzera gli offset fine, applica il base $D016, aggancia raster_lanes_irq
; sul vettore IRQ hardware ($0314/$0315) e abilita il raster IRQ sulla banda 0.
; -----------------------------------------------------------------------------
raster_lanes_init:
    jsr raster_lanes_reset_scroll
    lda #$00
    sta RASTER_SPLIT_IDX
    sta RASTER_FRM

    lda RASTER_BASE_CTRL2
    sta VIC_CTRL_2

    lda #<raster_lanes_irq
    sta IRQ_VEC_LO
    lda #>raster_lanes_irq
    sta IRQ_VEC_HI

    lda RASTER_LINES
    jsr vic_enable_raster_irq
    rts

; -----------------------------------------------------------------------------
; raster_lanes_wait_frame
; Attende il cambio frame generato dallo split 0 usando ZP_TMP per memorizzare
; l'ultimo RASTER_FRM osservato (oppure il gioco confronta RASTER_FRM).
; -----------------------------------------------------------------------------
raster_lanes_wait_frame:
    lda RASTER_FRM
.rl_wf_spin:
    cmp RASTER_FRM
    beq .rl_wf_spin
    rts

; -----------------------------------------------------------------------------
; raster_lanes_irq
; Routine di interrupt: applica lo scroll fine della banda corrente in $D016,
; avanza RASTER_SPLIT_IDX e schedula la prossima linea in RASTER_LINES.
; -----------------------------------------------------------------------------
raster_lanes_irq:
    pha
    txa
    pha
    tya
    pha

    jsr vic_ack_raster_irq

    ldx RASTER_SPLIT_IDX
    ldy RASTER_LANE_MAP,x
    cpy #$FF
    beq .rl_irq_fixed
    lda RASTER_SCROLL_VAL,y
    and #$07
    ora RASTER_BASE_CTRL2
    jmp .rl_irq_write
.rl_irq_fixed:
    lda RASTER_BASE_CTRL2
.rl_irq_write:
    sta VIC_CTRL_2

    inx
    cpx RASTER_SPLITS_N
    bcc .rl_irq_next
    ldx #$00
    inc RASTER_FRM
.rl_irq_next:
    stx RASTER_SPLIT_IDX
    lda RASTER_LINES,x
    jsr vic_set_next_raster

    pla
    tay
    pla
    tax
    pla
    rti
