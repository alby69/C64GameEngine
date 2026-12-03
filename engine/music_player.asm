; =============================================================================
; C64 GAME ENGINE - music_player.asm
; =============================================================================
; Sequenziatore musicale leggero 50 Hz per il chip SID (Voce 2).
; Lascia libere le Voci 0 e 1 per gli effetti sonori di gioco (laser, blip).
; Si abilita definendo ENGINE_USE_MUSIC = 1 prima di !src "engine.asm".
;
; Formato pattern compatibile con SID Studio:
;   Triplette di byte: !byte freq_hi, freq_lo, durata_step
;   freq_hi == $00 (con freq_lo == $00) = pausa (silenzio per durata_step)
;   durata_step == $FF = fine pattern con loop all'inizio
;   durata_step == $00 = stop definitivo
;
; API:
;   mus_init    A = velocita' (frame per step), X = <track, Y = >track
;   mus_start   avvia la riproduzione dall'inizio
;   mus_stop    ferma la musica e silenzia la Voce 2
;   mus_tick    da chiamare una volta per frame nel loop di gioco
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; mus_init - A = velocita' base (es. 6), X = ptr basso traccia, Y = ptr alto
; -----------------------------------------------------------------------------
mus_init:
    cmp #$00
    bne .mus_spd_ok
    lda #$06
.mus_spd_ok:
    sta MUS_SPEED
    stx MUS_PTR_LO
    sty MUS_PTR_HI
    lda #$00
    sta MUS_ENABLED
    sta MUS_IDX
    sta MUS_TIMER
    lda #SID_WAVE_PULSE
    sta MUS_WAVE

    ; Configura inviluppo musicale su Voce 2
    lda #$02
    ldx MUS_WAVE
    jsr sid_set_wave
    lda #$02
    ldx #$16                ; Attack=1, Decay=6
    ldy #$64                ; Sustain=6, Release=4
    jsr sid_set_adsr
    rts

; -----------------------------------------------------------------------------
; mus_start - Avvia il sequencer dal byte 0
; -----------------------------------------------------------------------------
mus_start:
    lda #$00
    sta MUS_IDX
    lda #$01
    sta MUS_TIMER
    sta MUS_ENABLED
    rts

; -----------------------------------------------------------------------------
; mus_stop - Ferma il sequencer e spegne la Voce 2
; -----------------------------------------------------------------------------
mus_stop:
    lda #$00
    sta MUS_ENABLED
    lda #$02
    jsr sid_stop_voice
    rts

; -----------------------------------------------------------------------------
; mus_tick - Avanza il sequencer di 1 frame (50 Hz)
; -----------------------------------------------------------------------------
mus_tick:
    lda MUS_ENABLED
    beq .mus_done

    dec MUS_TIMER
    bne .mus_done

    ; Copia puntatore pattern in ZP_SRC
    lda MUS_PTR_LO
    sta ZP_SRC
    lda MUS_PTR_HI
    sta ZP_SRC + 1

.mus_read_step:
    ldy MUS_IDX
    lda (ZP_SRC),y          ; freq_hi
    sta ZP_TMP              ; salva freq_hi
    iny
    lda (ZP_SRC),y          ; freq_lo
    sta ZP_TMP2             ; salva freq_lo
    iny
    lda (ZP_SRC),y          ; durata step
    cmp #$FF
    bne .mus_chk_end

    ; $FF = loop all'inizio del pattern
    lda #$00
    sta MUS_IDX
    jmp .mus_read_step

.mus_chk_end:
    cmp #$00
    bne .mus_play_step
    jsr mus_stop
    rts

.mus_play_step:
    ; Salva prossimo indice (MUS_IDX + 3)
    pha
    iny
    tya
    sta MUS_IDX
    pla

    ; Calcola timer = durata * MUS_SPEED (somma ripetuta veloce)
    sta ZP_COUNT
    lda #$00
.mus_mul_spd:
    clc
    adc MUS_SPEED
    dec ZP_COUNT
    bne .mus_mul_spd
    sta MUS_TIMER

    ; Se freq_hi == 0 e freq_lo == 0 -> pausa (mute Voce 2)
    lda ZP_TMP
    ora ZP_TMP2
    bne .mus_trigger_note
    lda #$02
    jsr sid_stop_voice
    rts

.mus_trigger_note:
    lda #$02                ; Voce 2
    ldx ZP_TMP2             ; freq_lo
    ldy ZP_TMP              ; freq_hi
    jsr sid_play_note
.mus_done:
    rts
