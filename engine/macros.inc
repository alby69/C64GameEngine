; =============================================================================
; C64 GAME ENGINE - macros.inc
; =============================================================================
; Macro ACME condivise (0 byte Zero Page, 0 byte RAM).
; Implementazione completata durante il merge Fase A (sostituisce file vuoto).
;
; Macro fornite:
;   +set_ptr .zp_addr, .target     Carica indirizzo 16-bit in due byte ZP
;   +frame_loop .tick_routine      Loop principale sincronizzato sul raster
;   +set_raster_hook .handler, .line  Installa routine IRQ raster su $0314/$0315
; =============================================================================

; Carica un puntatore 16-bit (little-endian) in due locazioni consecutive.
!macro set_ptr .zp_addr, .target {
    lda #<.target
    sta .zp_addr
    lda #>.target
    sta .zp_addr + 1
}

; Loop infinito a 50/60 Hz che sincronizza ogni frame tramite vic_wait_raster.
!macro frame_loop .tick_routine {
.fl_loop:
    jsr vic_wait_raster
    jsr .tick_routine
    jmp .fl_loop
}

; Configura una routine IRQ raster e imposta la linea di confronto ($D012).
!macro set_raster_hook .handler, .line {
    sei
    lda #<.handler
    sta IRQ_VEC_LO
    lda #>.handler
    sta IRQ_VEC_HI
    lda #.line
    sta VIC_RASTER
    lda VIC_CTRL_1
    and #$7F
    sta VIC_CTRL_1
    lda #$01
    sta VIC_IRQ_STATUS
    sta VIC_IRQ_MASK
    cli
}
