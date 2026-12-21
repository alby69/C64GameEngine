; =============================================================================
; C64 GAME ENGINE - engine_deps.inc (AUTO-GENERATO da tools/gen_deps.sh)
; Fonte unica: engine/modules.tsv - NON modificare manualmente.
; =============================================================================

!ifdef ENGINE_USE_TILE_COLLISION_EXT {
    !ifndef ENGINE_USE_TILEMAP {
        !error "engine_deps: ENGINE_USE_TILE_COLLISION_EXT richiede ENGINE_USE_TILEMAP"
    }
}

!ifdef ENGINE_USE_OBJECT_POOL {
    !ifndef ENGINE_USE_SPRITE_MUX {
        !error "engine_deps: ENGINE_USE_OBJECT_POOL richiede ENGINE_USE_SPRITE_MUX"
    }
}

!ifdef ENGINE_USE_PLATFORMER_PHYSICS {
    !ifndef ENGINE_USE_TILE_COLLISION_EXT {
        !error "engine_deps: ENGINE_USE_PLATFORMER_PHYSICS richiede ENGINE_USE_TILE_COLLISION_EXT"
    }
    !ifndef ENGINE_USE_OBJECT_POOL {
        !error "engine_deps: ENGINE_USE_PLATFORMER_PHYSICS richiede ENGINE_USE_OBJECT_POOL"
    }
}

!ifdef ENGINE_USE_PLATFORMER_PLAYER {
    !ifndef ENGINE_USE_TILE_COLLISION_EXT {
        !error "engine_deps: ENGINE_USE_PLATFORMER_PLAYER richiede ENGINE_USE_TILE_COLLISION_EXT"
    }
}

