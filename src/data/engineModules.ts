// AUTO-GENERATO da tools/gen_deps.sh — fonte unica: engine/modules.tsv
// Non modificare manualmente; esegui ./tools/gen_deps.sh dopo ogni modifica.

export interface EngineModuleSpec {
  id: string;
  fileName: string;
  flag: string;
  isCore: boolean;
  requiresFlags: string[];
  zpBytes: number;
  ramBytes: number;
  description: string;
}

export const ENGINE_MODULES: EngineModuleSpec[] = [
  {
    id: 'vic_driver',
    fileName: 'vic_driver.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 6,
    ramBytes: 10,
    description: 'Driver video VIC-II: init, colori, schermo, raster sync, scroll e charset UDG',
  },
  {
    id: 'sid_driver',
    fileName: 'sid_driver.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 4,
    ramBytes: 20,
    description: 'Driver audio SID 3 voci: onde, inviluppi ADSR, note, SFX predefiniti e sweep',
  },
  {
    id: 'sprite_mgr',
    fileName: 'sprite_mgr.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 5,
    ramBytes: 25,
    description: 'Gestore 8 sprite hardware ($D000-$D02E) con allocazione e frame/colore',
  },
  {
    id: 'input',
    fileName: 'input.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 6,
    ramBytes: 29,
    description: 'Driver input CIA 1: joystick porte 1/2, edge debounce e matrice tastiera',
  },
  {
    id: 'text',
    fileName: 'text.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 6,
    ramBytes: 5,
    description: 'Rendering testo Screen/Color RAM, cursori, numeri BCD 4/6 cifre e decimali',
  },
  {
    id: 'math',
    fileName: 'math.asm',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 4,
    ramBytes: 5,
    description: 'Aritmetica 8/16 bit (mul8, div8, abs, clamp), RNG xorshift e vettori 32 angoli',
  },
  {
    id: 'macros',
    fileName: 'macros.inc',
    flag: 'CORE',
    isCore: true,
    requiresFlags: [],
    zpBytes: 0,
    ramBytes: 0,
    description: 'Macro ACME condivise (set_ptr, frame_loop, set_raster_hook)',
  },
  {
    id: 'irq',
    fileName: 'irq.asm',
    flag: 'ENGINE_USE_IRQ',
    isCore: false,
    requiresFlags: [],
    zpBytes: 0,
    ramBytes: 4,
    description: 'Arbitro IRQ raster unificato ($0314/$0315) con registrazione callback',
  },
  {
    id: 'sprite_mux',
    fileName: 'sprite_mux.asm',
    flag: 'ENGINE_USE_SPRITE_MUX',
    isCore: false,
    requiresFlags: [],
    zpBytes: 5,
    ramBytes: 270,
    description: 'Multiplexer raster VIC-II fino a 24 sprite virtuali ($C000-$C10D)',
  },
  {
    id: 'tilemap',
    fileName: 'tilemap.asm',
    flag: 'ENGINE_USE_TILEMAP',
    isCore: false,
    requiresFlags: [],
    zpBytes: 4,
    ramBytes: 6,
    description: 'Schermate 40x25, decompressione RLE, lookup tile e rendering griglia',
  },
  {
    id: 'collision',
    fileName: 'collision.asm',
    flag: 'ENGINE_USE_COLLISION',
    isCore: false,
    requiresFlags: [],
    zpBytes: 4,
    ramBytes: 2,
    description: 'Collisioni AABB, toroidali e latch hardware $D01E/$D01F',
  },
  {
    id: 'music_player',
    fileName: 'music_player.asm',
    flag: 'ENGINE_USE_MUSIC',
    isCore: false,
    requiresFlags: [],
    zpBytes: 3,
    ramBytes: 7,
    description: 'Sequenziatore musicale 50 Hz su Voce 2 SID compatibile con SID Studio',
  },
  {
    id: 'raster_lanes',
    fileName: 'raster_lanes.asm',
    flag: 'ENGINE_USE_RASTER_LANES',
    isCore: false,
    requiresFlags: [],
    zpBytes: 2,
    ramBytes: 53,
    description: 'Scorrimento fine orizzontale ($D016) indipendente fino a 16 corsie raster',
  },
  {
    id: 'tile_collision_ext',
    fileName: 'tile_collision_ext.asm',
    flag: 'ENGINE_USE_TILE_COLLISION_EXT',
    isCore: false,
    requiresFlags: ['ENGINE_USE_TILEMAP'],
    zpBytes: 4,
    ramBytes: 2,
    description: 'Collisioni su mappa attributi 40x25 (solido/scale) e AABB su object pool',
  },
  {
    id: 'object_pool',
    fileName: 'object_pool.asm',
    flag: 'ENGINE_USE_OBJECT_POOL',
    isCore: false,
    requiresFlags: ['ENGINE_USE_SPRITE_MUX'],
    zpBytes: 4,
    ramBytes: 164,
    description: 'Pool dinamico fino a 16 entita\' SoA integrato con sprite_mux',
  },
  {
    id: 'platformer_physics',
    fileName: 'platformer_physics.asm',
    flag: 'ENGINE_USE_PLATFORMER_PHYSICS',
    isCore: false,
    requiresFlags: ['ENGINE_USE_TILE_COLLISION_EXT', 'ENGINE_USE_OBJECT_POOL'],
    zpBytes: 2,
    ramBytes: 4,
    description: 'Fisica platformer: gravita\', pendenze stepped e discesa probabilistica scale',
  },
  {
    id: 'platformer_player',
    fileName: 'platformer_player.asm',
    flag: 'ENGINE_USE_PLATFORMER_PLAYER',
    isCore: false,
    requiresFlags: ['ENGINE_USE_TILE_COLLISION_EXT'],
    zpBytes: 2,
    ramBytes: 24,
    description: 'Macchina a stati finiti del giocatore platformer (IDLE/WALK/CLIMB/JUMP)',
  },
  {
    id: 'engine_api',
    fileName: 'engine_api.inc',
    flag: 'ENGINE_USE_API_TABLE',
    isCore: false,
    requiresFlags: [],
    zpBytes: 0,
    ramBytes: 51,
    description: 'Jump table relocabile e costanti ABI (ENGINE_API_VER)',
  },
  {
    id: 'c64assert',
    fileName: 'c64assert.inc',
    flag: 'ENGINE_USE_ASSERT',
    isCore: false,
    requiresFlags: [],
    zpBytes: 0,
    ramBytes: 0,
    description: 'Macro di asserzione runtime e debug_panic controllati da DEBUG_MODE',
  },
];

export const ENGINE_MODULES_BY_FLAG: Record<string, EngineModuleSpec> = Object.fromEntries(
  ENGINE_MODULES.filter((m) => !m.isCore).map((m) => [m.flag, m])
);

export function validateEngineModuleFlags(enabledFlags: Iterable<string>): string[] {
  const enabled = new Set(enabledFlags);
  const errors: string[] = [];
  for (const mod of ENGINE_MODULES) {
    if (mod.isCore || !enabled.has(mod.flag)) continue;
    for (const reqFlag of mod.requiresFlags) {
      if (!enabled.has(reqFlag)) {
        errors.push(`${mod.flag} richiede ${reqFlag}`);
      }
    }
  }
  return errors;
}
