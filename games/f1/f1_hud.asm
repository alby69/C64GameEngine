; ==============================================================================
; F1 2026 Grand Prix - HUD & Telemetry Rendering
; ==============================================================================

f1_draw_hud:
    lda #0
    ldx #0
    jsr text_gotoxy
    lda #>f1_hud_str1
    ldx #<f1_hud_str1
    jsr text_print
    rts

f1_fix_tcol:
    lda #COLOR_BLUE
    jsr vic_set_border
    rts

f1_hud_str1:
    !scr "LAP:01/03 POS:01/22 SPD:000 MPH BST:99"
    !byte 0
