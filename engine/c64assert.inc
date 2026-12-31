; =============================================================================
; C64 GAME ENGINE - c64assert.inc
; =============================================================================
; Primitive di assert runtime compatibili con ACME 0.96+ e assembler browser.
; Definire DEBUG_MODE = 1 prima di "!src \"engine.asm\"" (con ENGINE_USE_ASSERT = 1)
; per attivare il controllo con blocco visivo sul bordo VIC-II.
; =============================================================================

; -----------------------------------------------------------------------------
; assert_a_nonzero - Fallisce in debug_panic se il registro A vale 0
; -----------------------------------------------------------------------------
assert_a_nonzero:
!ifdef DEBUG_MODE {
    cmp #$00
    bne .assert_nz_ok
    jmp debug_panic
.assert_nz_ok:
}
    rts

; -----------------------------------------------------------------------------
; assert_a_eq_arg - Fallisce in debug_panic se A != ZP_ARG
; -----------------------------------------------------------------------------
assert_a_eq_arg:
!ifdef DEBUG_MODE {
    cmp ZP_ARG
    beq .assert_eq_ok
    jmp debug_panic
.assert_eq_ok:
}
    rts

; -----------------------------------------------------------------------------
; assert_zp_game_range - Verifica che A (indirizzo ZP gioco) sia in $20..$7F
; -----------------------------------------------------------------------------
assert_zp_game_range:
!ifdef DEBUG_MODE {
    cmp #$20
    bcc .assert_zp_fail
    cmp #$80
    bcs .assert_zp_fail
    rts
.assert_zp_fail:
    jmp debug_panic
}
    rts

; -----------------------------------------------------------------------------
; debug_panic - Segnala errore critico su VIC_BORDER_COL e blocca l'esecuzione
; -----------------------------------------------------------------------------
debug_panic:
    sei
    lda #$02
    sta VIC_BORDER_COL
.assert_panic_loop:
    inc VIC_BORDER_COL
    jmp .assert_panic_loop
