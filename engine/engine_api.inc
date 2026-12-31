; =============================================================================
; C64 GAME ENGINE - engine_api.inc
; =============================================================================
; Modalita Jump Table & Costanti Contratto ABI (Separazione Frontend/Backend).
; Compilabile sia con ACME 0.96+ sia con l'assembler integrato nel browser.
;
; Uso opzionale:
;   ENGINE_USE_API_TABLE = 1
;   !src "engine.asm"
; oppure includere dopo "!src \"engine.asm\"" per ottenere i vettori jmp.
; =============================================================================

ENGINE_API_VER       = 1
ENGINE_ZP_START      = $02
ENGINE_ZP_END        = $1F
ENGINE_GAME_ZP_START = $20
ENGINE_GAME_ZP_END   = $7F

; Jump Table relocabile subito dopo i driver dell'engine (3 byte per vettore)
engine_api_table:
engine_api_vic_init:         jmp vic_init
engine_api_vic_set_border:   jmp vic_set_border
engine_api_vic_set_bg:       jmp vic_set_bg
engine_api_vic_clear_screen: jmp vic_clear_screen
engine_api_vic_wait_raster:  jmp vic_wait_raster
engine_api_sid_init:         jmp sid_init
engine_api_sid_play_sfx:     jmp sid_play_sfx
engine_api_sprite_init:      jmp sprite_init
engine_api_sprite_alloc:     jmp sprite_alloc
engine_api_sprite_move:      jmp sprite_move
engine_api_sprite_enable:    jmp sprite_enable
engine_api_sprite_disable:   jmp sprite_disable
engine_api_input_init:       jmp input_init
engine_api_input_read_joy:   jmp input_read_joy_any
engine_api_text_init:        jmp text_init
engine_api_text_gotoxy:      jmp text_gotoxy
engine_api_text_print:       jmp text_print
