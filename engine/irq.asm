; =============================================================================
; C64 GAME ENGINE - irq.asm
; =============================================================================
; Arbitro IRQ raster unificato ($0314/$0315) con callback utente registrabile.
; Usa 4 byte di stato in c64hw.inc ($036E-$0371):
;   IRQ_CB_LO / IRQ_CB_HI   = callback utente chiamato ad ogni raster IRQ
;   IRQ_OLD_LO / IRQ_OLD_HI = vettore IRQ precedente salvato per irq_restore
; =============================================================================

!src "c64hw.inc"

;; @name irq_init
;; @in A = linea raster iniziale (0-255)
;; @out Interrupt raster configurato su VIC-II con CIA1 disabilitato
irq_init:
    sei
    sta ZP_TMP

    ; Salva il vettore IRQ precedente se non ancora salvato
    lda IRQ_VEC_LO
    sta IRQ_OLD_LO
    lda IRQ_VEC_HI
    sta IRQ_OLD_HI

    ; Azzera callback utente
    lda #$00
    sta IRQ_CB_LO
    sta IRQ_CB_HI

    ; Disabilita timer IRQ CIA1
    lda #$7F
    sta CIA1_ICR
    lda CIA1_ICR

    ; Imposta linea raster richiesta (bit 8 = 0)
    lda ZP_TMP
    sta VIC_RASTER
    lda VIC_CTRL_1
    and #$7F
    sta VIC_CTRL_1

    ; Installa irq_handler in $0314/$0315 e abilita raster IRQ VIC-II
    lda #<irq_handler
    sta IRQ_VEC_LO
    lda #>irq_handler
    sta IRQ_VEC_HI

    lda #$01
    sta VIC_IRQ_STATUS
    sta VIC_IRQ_MASK
    cli
    rts

;; @name irq_register
;; @in X = low byte callback, A = high byte callback
;; @out Callback raster registrato su IRQ_CB_LO/HI
irq_register:
    sei
    stx IRQ_CB_LO
    sta IRQ_CB_HI
    cli
    rts

;; @name irq_clear
;; @out Azzera il flag IRQ raster del VIC-II ($D019)
irq_clear:
    lda #$01
    sta VIC_IRQ_STATUS
    rts

;; @name irq_restore
;; @out Ripristina il vettore IRQ precedente e disabilita il raster IRQ
irq_restore:
    sei
    lda #$00
    sta VIC_IRQ_MASK
    lda #$01
    sta VIC_IRQ_STATUS
    lda IRQ_OLD_LO
    sta IRQ_VEC_LO
    lda IRQ_OLD_HI
    sta IRQ_VEC_HI
    lda #$81
    sta CIA1_ICR
    cli
    rts

;; @name irq_handler
;; @out Esegue l'eventuale callback registrato, azzera $D019 e ritorna
irq_handler:
    jsr irq_clear
    lda IRQ_CB_HI
    beq .irq_done
    jsr .irq_call_cb
.irq_done:
    jmp KERNAL_IRQ

.irq_call_cb:
    jmp (IRQ_CB_LO)
