; =============================================================================
; C64 GAME ENGINE - engine.asm (Punto di ingresso aggregatore modulare)
; =============================================================================
; Includere una sola volta nel file *_main.asm di ogni gioco prima del codice.
; I moduli opzionali vanno attivati definendo i relativi flag ENGINE_USE_* = 1
; prima di !src "engine.asm". Fonte unica dipendenze: engine/modules.tsv.
; =============================================================================

!src "c64hw.inc"
!src "macros.inc"
!src "engine_deps.inc"

; --- Moduli CORE (sempre inclusi) ---
!src "boot.asm"
!src "vic_driver.asm"
!src "sid_driver.asm"
!src "sprite_mgr.asm"
!src "input.asm"
!src "text.asm"
!src "math.asm"

; --- Moduli OPT-IN controllati da ENGINE_USE_* ---
!ifdef ENGINE_USE_ASSERT {
    !src "c64assert.inc"
}

!ifdef ENGINE_USE_IRQ {
    !src "irq.asm"
}

!ifdef ENGINE_USE_SPRITE_MUX {
    !src "sprite_mux.asm"
}

!ifdef ENGINE_USE_TILEMAP {
    !src "tilemap.asm"
}

!ifdef ENGINE_USE_GRID_UTILS {
    !src "grid_utils.asm"
}

!ifdef ENGINE_USE_COLLISION {
    !src "collision.asm"
}

!ifdef ENGINE_USE_MUSIC {
    !src "music_player.asm"
}

!ifdef ENGINE_USE_RASTER_LANES {
    !src "raster_lanes.asm"
}

!ifdef ENGINE_USE_TILE_COLLISION_EXT {
    !src "tile_collision_ext.asm"
}

!ifdef ENGINE_USE_OBJECT_POOL {
    !src "object_pool.asm"
}

!ifdef ENGINE_USE_PLATFORMER_PHYSICS {
    !src "platformer_physics.asm"
}

!ifdef ENGINE_USE_PLATFORMER_PLAYER {
    !src "platformer_player.asm"
}

!ifdef ENGINE_USE_API_TABLE {
    !src "engine_api.inc"
}
