; =============================================================================
; C64 GAME ENGINE - engine_api.inc
; =============================================================================
; Modalità Strict API (Separazione Netta Frontend/Backend).
; Il gioco include questo file anziché "engine.asm" per comunicare con l'engine
; tramite una Jump Table a indirizzo fisso, isolando completamente il namespace
; e la Zero Page dell'engine.
; =============================================================================

#ifndef ENGINE_API_INC
#define ENGINE_API_INC

; Jump Table del Backend (indirizzi di salto fissi)
ENGINE_API_VIC_INIT         = $C000
ENGINE_API_VIC_SET_BORDER   = $C003
ENGINE_API_VIC_SET_BG       = $C006
ENGINE_API_VIC_CLEAR_SCREEN = $C009
ENGINE_API_VIC_WAIT_RASTER  = $C00C
ENGINE_API_SID_INIT         = $C00F
ENGINE_API_SID_PLAY_SFX     = $C012
ENGINE_API_SPRITE_INIT      = $C015
ENGINE_API_SPRITE_ALLOC     = $C018
ENGINE_API_SPRITE_MOVE      = $C01B
ENGINE_API_SPRITE_ENABLE    = $C01E
ENGINE_API_SPRITE_DISABLE   = $C021
ENGINE_API_INPUT_INIT       = $C024
ENGINE_API_INPUT_READ_JOY   = $C027
ENGINE_API_TEXT_INIT        = $C02A
ENGINE_API_TEXT_GOTOXY      = $C02D
ENGINE_API_TEXT_PRINT       = $C030

; Macro per chiamate sicure
!macro engine.vic_init {
    jsr ENGINE_API_VIC_INIT
}

!macro engine.vic_set_border {
    jsr ENGINE_API_VIC_SET_BORDER
}

!macro engine.vic_set_bg {
    jsr ENGINE_API_VIC_SET_BG
}

!macro engine.vic_wait_raster {
    jsr ENGINE_API_VIC_WAIT_RASTER
}

!macro engine.sid_init {
    jsr ENGINE_API_SID_INIT
}

!macro engine.sid_play_sfx {
    jsr ENGINE_API_SID_PLAY_SFX
}

!macro engine.sprite_init {
    jsr ENGINE_API_SPRITE_INIT
}

!macro engine.sprite_alloc {
    jsr ENGINE_API_SPRITE_ALLOC
}

!macro engine.sprite_move {
    jsr ENGINE_API_SPRITE_MOVE
}

!macro engine.input_init {
    jsr ENGINE_API_INPUT_INIT
}

!macro engine.input_read_joy {
    jsr ENGINE_API_INPUT_READ_JOY
}

!macro engine.text_init {
    jsr ENGINE_API_TEXT_INIT
}

#endif
