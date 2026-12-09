; =============================================================================
; C64 GAME ENGINE - sprite_mux.asm
; =============================================================================
; Multiplexer hardware degli sprite VIC-II a interrupt raster.
; Permette di visualizzare fino a 24 sprite virtuali usando gli 8 slot reali
; del VIC-II, riordinandoli per Y e riassegnando gli slot al passaggio del
; pennello elettronico.
;
; Si abilita definendo ENGINE_USE_SPRITE_MUX = 1 prima di !src "engine.asm".
; Usa la RAM libera $C000-$C10D (vedi c64hw.inc).
;
; API:
;   mux_init          inizializza le tabelle e aggancia l'interrupt raster
;   mux_begin_frame   azzera la coda virtuale del frame (MUX_VCOUNT = 0)
;   mux_add_sprite    aggiunge uno sprite virtuale (ZP_TMP_X/HI, ZP_TMP_Y, A=blk, Y=col)
;   mux_publish       ordina per Y e pubblica atomicamente la coda all'IRQ
;   mux_irq_handler   routine chiamata dall'interrupt raster
; =============================================================================

!src "c64hw.inc"

mux_hw_enable_mask:
    !byte $00, $01, $03, $07, $0F, $1F, $3F, $7F, $FF

mux_bit_mask:
    !byte $01, $02, $04, $08, $10, $20, $40, $80

; -----------------------------------------------------------------------------
; mux_init
; Azzera le tabelle del multiplexer, installa il vettore IRQ e avvia il
; primo interrupt raster alla linea 4.
; -----------------------------------------------------------------------------
mux_init:
    lda #$00
    sta MUX_VCOUNT
    sta MUX_CN
    sta MUX_MI
    sta MUX_LOCK
    sta MUX_FRM
    lda #$09
    sta MUX_PH
    lda #$00
    sta VIC_SPR_ENA
    sta VIC_SPR_X_MSB
    sta VIC_SPR_MCOLOR
    sta VIC_SPR_EXP_X
    sta VIC_SPR_EXP_Y

    ; Installa la routine raster sul vettore IRQ ($0314-$0315)
    lda #<mux_irq_handler
    sta IRQ_VEC_LO
    lda #>mux_irq_handler
    sta IRQ_VEC_HI

    lda #$04
    jsr vic_enable_raster_irq
    rts

; -----------------------------------------------------------------------------
; mux_begin_frame - Azzera la lista virtuale prima di disegnare le entita'
; -----------------------------------------------------------------------------
mux_begin_frame:
    lda #$00
    sta MUX_VCOUNT
    rts

; -----------------------------------------------------------------------------
; mux_add_sprite
; Input:
;   A         = blocco grafico sprite ($80+)
;   Y         = colore VIC-II (0-15)
;   ZP_TMP_X  = coordinata X bassa (0-255)
;   ZP_TMP_HI = 9° bit X (0 o 1)
;   ZP_TMP_Y  = coordinata Y (0-255)
; -----------------------------------------------------------------------------
mux_add_sprite:
    ldx MUX_VCOUNT
    cpx #MUX_MAX
    bcs .mux_add_full
    sta MUX_VBK,x
    tya
    sta MUX_VCL,x
    lda ZP_TMP_X
    sta MUX_VX_LO,x
    lda ZP_TMP_HI
    sta MUX_VX_HI,x
    lda ZP_TMP_Y
    sta MUX_VY,x
    inc MUX_VCOUNT
.mux_add_full:
    rts

; -----------------------------------------------------------------------------
; mux_publish
; Ordina gli sprite virtuali per Y crescente (insertion sort su MUX_IDX)
; e li copia nei buffer letti dall'interrupt quando MUX_PH == 9.
; -----------------------------------------------------------------------------
mux_publish:
    ldx #$00
.mux_idx_init:
    cpx MUX_VCOUNT
    beq .mux_sort_start
    txa
    sta MUX_IDX,x
    inx
    jmp .mux_idx_init

.mux_sort_start:
    lda MUX_VCOUNT
    cmp #$02
    bcc .mux_wait_lock

    ldx #$01
.mux_sort_outer:
    cpx MUX_VCOUNT
    bcs .mux_wait_lock
    lda MUX_IDX,x
    sta ZP_TMP              ; k = IDX[i]
    tay
    lda MUX_VY,y
    sta ZP_TMP2             ; y = VY[k]
    stx ZP_TMP3             ; j = i
.mux_sort_inner:
    ldy ZP_TMP3
    beq .mux_sort_place
    dey
    lda MUX_IDX,y
    sta ZP_TMP4
    tay
    lda MUX_VY,y
    cmp ZP_TMP2
    bcc .mux_sort_place
    beq .mux_sort_place
    ldy ZP_TMP3
    lda ZP_TMP4
    sta MUX_IDX,y
    dec ZP_TMP3
    jmp .mux_sort_inner
.mux_sort_place:
    ldy ZP_TMP3
    lda ZP_TMP
    sta MUX_IDX,y
    inx
    jmp .mux_sort_outer

.mux_wait_lock:
    lda #$01
    sta MUX_LOCK
    lda MUX_PH
    cmp #$09
    beq .mux_copy_pub
    lda #$00
    sta MUX_LOCK
    jmp .mux_wait_lock

.mux_copy_pub:
    ldx #$00
.mux_copy_loop:
    cpx MUX_VCOUNT
    beq .mux_pub_done
    lda MUX_IDX,x
    tay
    lda MUX_VY,y
    sta MUX_CY,x
    lda MUX_VX_LO,y
    sta MUX_CX_LO,x
    lda MUX_VX_HI,y
    sta MUX_CX_HI,x
    lda MUX_VBK,y
    sta MUX_CBK,x
    lda MUX_VCL,y
    sta MUX_CCL,x
    inx
    jmp .mux_copy_loop

.mux_pub_done:
    lda MUX_VCOUNT
    sta MUX_CN
    lda #$00
    sta MUX_LOCK
    rts

; -----------------------------------------------------------------------------
; mux_place_hw - Programma lo slot hardware X con lo sprite pubblicato Y
; -----------------------------------------------------------------------------
mux_place_hw:
    txa
    asl                     ; slot * 2 per $D000..$D00F
    sta ZP_TMP
    lda MUX_CX_LO,y
    ldx ZP_TMP
    sta VIC_SPR0_X,x
    lda MUX_CY,y
    sta VIC_SPR0_Y,x

    txa
    lsr                     ; torna a slot 0..7
    tax
    lda MUX_CBK,y
    sta SPRITE_PTR_BASE,x
    lda MUX_CCL,y
    sta VIC_SPR0_COL,x

    ; Aggiorna bit MSB della X in $D010
    lda mux_bit_mask,x
    sta ZP_MASK
    lda MUX_CX_HI,y
    beq .mux_msb_clr
    lda VIC_SPR_X_MSB
    ora ZP_MASK
    sta VIC_SPR_X_MSB
    rts
.mux_msb_clr:
    lda ZP_MASK
    eor #$FF
    and VIC_SPR_X_MSB
    sta VIC_SPR_X_MSB
    rts

; -----------------------------------------------------------------------------
; mux_irq_handler - Interrupt raster del multiplexer
; -----------------------------------------------------------------------------
mux_irq_handler:
    pha
    txa
    pha
    tya
    pha

    jsr vic_ack_raster_irq

    lda MUX_PH
    cmp #$09
    beq .mux_irq_top
    cmp #$00
    bne .mux_irq_split

.mux_irq_top:
    inc MUX_FRM
    lda MUX_LOCK
    beq .mux_irq_load8
    lda #$04
    jsr vic_set_next_raster
    jmp .mux_irq_exit

.mux_irq_load8:
    lda #$01
    sta MUX_PH
    lda MUX_CN
    cmp #$09
    bcc .mux_irq_n_ok
    lda #$08
.mux_irq_n_ok:
    sta ZP_COUNT
    tax
    lda mux_hw_enable_mask,x
    sta VIC_SPR_ENA

    ldy #$00
.mux_irq_top_loop:
    cpy ZP_COUNT
    bcs .mux_irq_top_done
    tya
    tax
    jsr mux_place_hw
    iny
    jmp .mux_irq_top_loop

.mux_irq_top_done:
    lda #$08
    sta MUX_MI
    lda MUX_CN
    cmp #$09
    bcc .mux_irq_finish_frame
    lda MUX_CY
    clc
    adc #22
    bcs .mux_top_clamp
    cmp #255
    bcc .mux_top_set
.mux_top_clamp:
    lda #254
.mux_top_set:
    jsr vic_set_next_raster
    jmp .mux_irq_exit

.mux_irq_split:
    ldy MUX_MI
    cpy MUX_CN
    bcs .mux_irq_finish_frame
    tya
    sec
    sbc #$08
    tax
    lda MUX_CY,x
    clc
    adc #22
    bcs .mux_irq_assign
    cmp #255
    bcc .mux_split_cmp
    lda #254
.mux_split_cmp:
    cmp VIC_RASTER
    bcc .mux_irq_assign
    beq .mux_irq_assign
    jsr vic_set_next_raster
    jmp .mux_irq_exit

.mux_irq_assign:
    lda MUX_MI
    and #$07
    tax
    ldy MUX_MI
    jsr mux_place_hw
    inc MUX_MI
    jmp .mux_irq_split

.mux_irq_finish_frame:
    lda #$09
    sta MUX_PH
    lda #$04
    jsr vic_set_next_raster

.mux_irq_exit:
    pla
    tay
    pla
    tax
    pla
    rti
