; =============================================================================
; C64 GAME ENGINE - tilemap.asm
; =============================================================================
; Driver generico per schermate 40x25, decompressione RLE e mappe a tile.
; Si abilita definendo ENGINE_USE_TILEMAP = 1 prima di !src "engine.asm".
;
; Compatibile con i file esportati da Screen Editor e Level Map Editor:
;   - Schermate 40x25: 1000 byte caratteri + 1000 byte colori
;   - Mappe RLE: coppie [count, value] terminate da $00
;
; API:
;   tilemap_draw_screen   (ZP_SRC)=chars 1000B, (ZP_DST)=colors 1000B -> Screen/Color RAM
;   tilemap_unpack_rle    (ZP_SRC)=dati RLE ([count, val], $00) -> (ZP_DST)
;   tilemap_set_lookup    ZP_SRC=tile_chars, ZP_DST=tile_colors (memorizza puntatori)
;   tilemap_render_grid   (ZP_SRC)=griglia byte TILE_WIDTH x TILE_HEIGHT -> Screen/Color RAM
;   tilemap_fill_row      A=riga (0-24), X=char, Y=color -> riempie 40 colonne
;   tilemap_copy_row      A=riga (0-24), (ZP_SRC)=40 byte -> copia su Screen RAM
;   tilemap_plot          A=char, X=col, Y=row, ZP_ARG=colore -> scrive cella
; =============================================================================

!src "c64hw.inc"

; -----------------------------------------------------------------------------
; tilemap_draw_screen
; Copia 1000 byte da (ZP_SRC) a SCREEN_RAM ($0400) e da (ZP_DST) a COLOR_RAM ($D800).
; Preserva la struttura a pagine: 3 pagine complete (768B) + 232 byte finali.
; -----------------------------------------------------------------------------
tilemap_draw_screen:
    lda #<SCREEN_RAM
    sta ZP_PTR
    lda #>SCREEN_RAM
    sta ZP_PTR + 1
    lda #<COLOR_RAM
    sta ZP_RESULT_LO
    lda #>COLOR_RAM
    sta ZP_RESULT_HI

    ldx #$03                ; 3 pagine complete da 256 byte = 768 byte
.tm_scr_page:
    ldy #$00
.tm_scr_byte:
    lda (ZP_SRC),y
    sta (ZP_PTR),y
    lda (ZP_DST),y
    sta (ZP_RESULT_LO),y
    iny
    bne .tm_scr_byte

    inc ZP_SRC + 1
    inc ZP_DST + 1
    inc ZP_PTR + 1
    inc ZP_RESULT_HI
    dex
    bne .tm_scr_page

    ; Ultimi 232 byte (1000 - 768 = $E8)
    ldy #$00
.tm_scr_tail:
    lda (ZP_SRC),y
    sta (ZP_PTR),y
    lda (ZP_DST),y
    sta (ZP_RESULT_LO),y
    iny
    cpy #$E8
    bne .tm_scr_tail
    rts

; -----------------------------------------------------------------------------
; tilemap_unpack_rle
; Decodifica stream RLE formato [count, val], terminato da count == $00,
; da (ZP_SRC) verso il buffer a (ZP_DST).
; -----------------------------------------------------------------------------
tilemap_unpack_rle:
    ldy #$00
.tm_rle_next:
    lda (ZP_SRC),y
    beq .tm_rle_done        ; count == 0 termina lo stream
    sta ZP_COUNT

    ; Avanza ZP_SRC di 1 per leggere il valore
    inc ZP_SRC
    bne .tm_rle_val
    inc ZP_SRC + 1
.tm_rle_val:
    lda (ZP_SRC),y
    sta ZP_TMP

    ; Avanza ZP_SRC alla coppia successiva
    inc ZP_SRC
    bne .tm_rle_fill
    inc ZP_SRC + 1

.tm_rle_fill:
    lda ZP_TMP
    sta (ZP_DST),y
    inc ZP_DST
    bne .tm_rle_dec
    inc ZP_DST + 1
.tm_rle_dec:
    dec ZP_COUNT
    bne .tm_rle_fill
    jmp .tm_rle_next

.tm_rle_done:
    rts

; -----------------------------------------------------------------------------
; tilemap_set_lookup
; Memorizza in $0361-$0364 le tabelle di conversione tileId -> PETSCII / Colore
; passate in ZP_SRC (tile_chars) e ZP_DST (tile_colors).
; -----------------------------------------------------------------------------
tilemap_set_lookup:
    lda ZP_SRC
    sta TILE_CHARS_LO
    lda ZP_SRC + 1
    sta TILE_CHARS_HI
    lda ZP_DST
    sta TILE_COLS_LO
    lda ZP_DST + 1
    sta TILE_COLS_HI
    rts

; -----------------------------------------------------------------------------
; tilemap_render_grid
; Disegna una mappa piana di dimensioni TILE_WIDTH x TILE_HEIGHT a partire
; dall'angolo in alto a sinistra dello schermo (riga 0, colonna 0).
; Input: (ZP_SRC) = puntatore alla matrice TILE_WIDTH x TILE_HEIGHT di tileId.
; -----------------------------------------------------------------------------
tilemap_render_grid:
    lda #<SCREEN_RAM
    sta ZP_PTR
    lda #>SCREEN_RAM
    sta ZP_PTR + 1
    lda #<COLOR_RAM
    sta ZP_RESULT_LO
    lda #>COLOR_RAM
    sta ZP_RESULT_HI

    lda #$00
    sta ZP_ROW
.tm_row_loop:
    lda ZP_ROW
    cmp TILE_HEIGHT
    bcs .tm_grid_done

    ldy #$00
.tm_col_loop:
    cpy TILE_WIDTH
    bcs .tm_row_next

    lda (ZP_SRC),y          ; tileId
    tax

    ; Carica carattere da TILE_CHARS
    lda TILE_CHARS_LO
    sta ZP_DST
    lda TILE_CHARS_HI
    sta ZP_DST + 1
    sty ZP_TMP2
    txa
    tay
    lda (ZP_DST),y
    ldy ZP_TMP2
    sta (ZP_PTR),y

    ; Carica colore da TILE_COLS
    lda TILE_COLS_LO
    sta ZP_DST
    lda TILE_COLS_HI
    sta ZP_DST + 1
    txa
    tay
    lda (ZP_DST),y
    ldy ZP_TMP2
    sta (ZP_RESULT_LO),y

    iny
    jmp .tm_col_loop

.tm_row_next:
    ; Avanza ZP_SRC di TILE_WIDTH
    lda ZP_SRC
    clc
    adc TILE_WIDTH
    sta ZP_SRC
    bcc .tm_src_ok
    inc ZP_SRC + 1
.tm_src_ok:
    ; Avanza ZP_PTR e COLOR ptr di 40 colonne
    lda ZP_PTR
    clc
    adc #40
    sta ZP_PTR
    bcc .tm_ptr_ok
    inc ZP_PTR + 1
.tm_ptr_ok:
    lda ZP_RESULT_LO
    clc
    adc #40
    sta ZP_RESULT_LO
    bcc .tm_cptr_ok
    inc ZP_RESULT_HI
.tm_cptr_ok:
    inc ZP_ROW
    jmp .tm_row_loop

.tm_grid_done:
    rts

; -----------------------------------------------------------------------------
; tilemap_row_addrs (helper interno) - A = riga (0-24)
; Calcola SCREEN_RAM + riga * 40 in ZP_PTR e COLOR_RAM + riga * 40 in ZP_DST.
; -----------------------------------------------------------------------------
.tm_row_addrs:
    sta ZP_ROW
    asl
    asl
    clc
    adc ZP_ROW
    sta ZP_OFFSET
    lda #$00
    sta ZP_OFFSET_HI
    ldx #$03
.tm_ra_shift:
    asl ZP_OFFSET
    rol ZP_OFFSET_HI
    dex
    bne .tm_ra_shift

    clc
    lda ZP_OFFSET
    adc #<SCREEN_RAM
    sta ZP_PTR
    lda ZP_OFFSET_HI
    adc #>SCREEN_RAM
    sta ZP_PTR + 1

    clc
    lda ZP_OFFSET
    adc #<COLOR_RAM
    sta ZP_DST
    lda ZP_OFFSET_HI
    adc #>COLOR_RAM
    sta ZP_DST + 1
    rts

; -----------------------------------------------------------------------------
; tilemap_fill_row - A = riga (0-24), X = char, Y = color RAM value
; Riempie una riga di 40 colonne con lo stesso carattere e colore.
; -----------------------------------------------------------------------------
tilemap_fill_row:
    stx ZP_TMP
    sty ZP_TMP2
    jsr .tm_row_addrs
    ldy #39
.tm_fr_loop:
    lda ZP_TMP
    sta (ZP_PTR),y
    lda ZP_TMP2
    sta (ZP_DST),y
    dey
    bpl .tm_fr_loop
    rts

; -----------------------------------------------------------------------------
; tilemap_copy_row - A = riga (0-24), (ZP_SRC) = puntatore sorgente (40 byte)
; Copia 40 byte nella Screen RAM alla riga specificata.
; -----------------------------------------------------------------------------
tilemap_copy_row:
    jsr .tm_row_addrs
    ldy #39
.tm_cr_loop:
    lda (ZP_SRC),y
    sta (ZP_PTR),y
    dey
    bpl .tm_cr_loop
    rts

; -----------------------------------------------------------------------------
; tilemap_plot - A = carattere, X = colonna (0-39), Y = riga (0-24), ZP_ARG = colore
; Scrive direttamente un carattere e il relativo colore senza spostare il cursore.
; -----------------------------------------------------------------------------
tilemap_plot:
    sta ZP_TMP
    stx ZP_COL
    tya
    jsr .tm_row_addrs
    ldy ZP_COL
    lda ZP_TMP
    sta (ZP_PTR),y
    lda ZP_ARG
    sta (ZP_DST),y
    rts

