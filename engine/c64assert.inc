; =============================================================================
; C64 GAME ENGINE - c64assert.inc
; =============================================================================
; Sistema di Assert in Runtime (Debug Mode) e Validazione Zero Page in Compilazione.
; Proposto nella Sezione 3 del Documento Tecnico di Evoluzione del C64GameEngine.
; =============================================================================

#ifndef C64_ASSERT_INC
#define C64_ASSERT_INC

; -----------------------------------------------------------------------------
; Validazione Zero Page a tempo di compilazione (ACME)
; L'engine riserva $02-$1F. I giochi devono usare $20-$7F.
; -----------------------------------------------------------------------------
!macro check_zero_page_safety {
    !ifdef ZP_GAME_START {
        !if (ZP_GAME_START < $20) {
            !error "ERRORE CRITICO: Il gioco sta sovrapponendo la Zero Page riservata all'engine ($02-$1F)!"
        }
    }
}

; -----------------------------------------------------------------------------
; Sistema di Assert in Runtime (Debug Mode)
; Se DEBUG_MODE = 1 è definito, verifica la condizione in ZP_TMP e blocca
; l'esecuzione stampando un codice di errore in caso di fallimento.
; -----------------------------------------------------------------------------
!macro assert_cond {
    !ifdef DEBUG_MODE {
        bne .assert_ok
        lda #$FF
        sta VIC_BORDER_COL      ; Bordo rosso lampeggiante in caso di assertion fail
        jmp .assert_fail
    .assert_ok:
    }
}

; Routine di debug panic (loop infinito con bordo rosso)
debug_panic:
    sei
.panic_loop:
    inc VIC_BORDER_COL
    jmp .panic_loop

#endif
