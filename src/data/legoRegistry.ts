import { C64_PALETTE } from '../core/c64Types';

export type GameFamilyId = 'shooter' | 'platformer' | 'crosser' | 'paddle' | 'arcade';

export interface GenreProfileSpec {
  family: GameFamilyId;
  title: string;
  defaultTemplateId: LegoTemplateId;
  summary: string;
  recommendedModules: string[];
  defaultScroll: 'none' | 'horizontal' | 'vertical' | 'lanes' | '4way';
  defaultColorMode: 'hires' | 'multicolor' | 'mixed';
  movementAxes: ('horizontal' | 'vertical' | '4way')[];
  exampleGames: string[];
}

export const GENRE_PROFILES: Record<GameFamilyId, GenreProfileSpec> = {
  shooter: {
    family: 'shooter',
    title: "Shoot 'em up / Difesa Arcade",
    defaultTemplateId: 'space-shooter',
    summary: 'Cannone orizzontale o navicella, proiettili con debounce e ondate nemiche con AABB.',
    recommendedModules: ['vic_driver.asm', 'sprite_mgr.asm', 'collision.asm', 'sid_driver.asm', 'text.asm'],
    defaultScroll: 'none',
    defaultColorMode: 'hires',
    movementAxes: ['horizontal', '4way'],
    exampleGames: ['space-invaders', 'asteroids'],
  },
  platformer: {
    family: 'platformer',
    title: 'Platformer a Schermata Fissa',
    defaultTemplateId: 'platformer-25m',
    summary: 'Salto parabolico con gravità, piattaforme, scale e pool dinamico di ostacoli.',
    recommendedModules: ['platformer_player.asm', 'platformer_physics.asm', 'tile_collision_ext.asm', 'object_pool.asm'],
    defaultScroll: 'none',
    defaultColorMode: 'mixed',
    movementAxes: ['horizontal'],
    exampleGames: ['donkey-kong'],
  },
  crosser: {
    family: 'crosser',
    title: 'Attraversamento Corsie / Traffico',
    defaultTemplateId: 'river-crosser',
    summary: 'Movimento 4-way su corsie parallele scorrevoli, ostacoli continui e meta superiore.',
    recommendedModules: ['raster_lanes.asm', 'tilemap.asm', 'collision.asm', 'input.asm'],
    defaultScroll: 'lanes',
    defaultColorMode: 'multicolor',
    movementAxes: ['4way'],
    exampleGames: ['frog'],
  },
  paddle: {
    family: 'paddle',
    title: 'Ping Pong / Breakout 2D',
    defaultTemplateId: 'pong-arena',
    summary: 'Racchette verticali/orizzontali ($D017), fisica rimbalzo con spin e tabellone match.',
    recommendedModules: ['vic_driver.asm', 'sprite_mgr.asm', 'sid_driver.asm', 'text.asm'],
    defaultScroll: 'none',
    defaultColorMode: 'hires',
    movementAxes: ['vertical', 'horizontal'],
    exampleGames: ['ping-pong'],
  },
  arcade: {
    family: 'arcade',
    title: 'Arcade / Esplorazione Libera',
    defaultTemplateId: 'minimal-arcade',
    summary: 'Starter flessibile 4-direzioni per labirinti, raccolta oggetti ed esperimenti VIC-II.',
    recommendedModules: ['vic_driver.asm', 'sprite_mgr.asm', 'input.asm', 'text.asm'],
    defaultScroll: '4way',
    defaultColorMode: 'hires',
    movementAxes: ['4way', 'horizontal', 'vertical'],
    exampleGames: ['caverne', 'hello'],
  },
};

export type LegoTemplateId =
  | 'space-shooter'
  | 'platformer-25m'
  | 'river-crosser'
  | 'pong-arena'
  | 'minimal-arcade';

export type LegoComponentType =
  | 'PlayerEntity'
  | 'PlatformerPlayer'
  | 'SwarmSpawner'
  | 'TrafficPool'
  | 'CpuPaddle'
  | 'BallEntity'
  | 'ProjectileEmitter'
  | 'ScoreHUD';

export type LegoRuleTrigger =
  | 'on_fire'
  | 'on_collision_player_enemy'
  | 'on_reach_goal'
  | 'on_timer_tick'
  | 'on_pickup'
  | 'on_game_over';

export type LegoRuleActionType =
  | 'shoot_projectile'
  | 'play_sfx'
  | 'add_score'
  | 'subtract_life'
  | 'destroy_enemy'
  | 'respawn_player'
  | 'set_state'
  | 'spawn_bonus';

export interface LegoRuleAction {
  type: LegoRuleActionType;
  sfxKind?: 'laser' | 'explosion' | 'ufo' | 'blip';
  value?: number;
}

export interface LegoRule {
  id: string;
  enabled: boolean;
  label: string;
  trigger: LegoRuleTrigger;
  actions: LegoRuleAction[];
}

export interface LegoComponentInstance {
  id: string;
  type: LegoComponentType;
  label: string;
  x: number; // Pixel X VIC-II (24..312)
  y: number; // Pixel Y VIC-II (50..228)
  color: number; // Indice C64_PALETTE (0..15)
  spriteSlot: number; // Indice blocco sprite relativo ($80 + spriteSlot)
  params: {
    speed?: number;
    inputMapping?: 'JOY_ANY' | 'JOY_2' | 'JOY_1' | 'WASD';
    movementAxis?: 'horizontal' | 'vertical' | '4way';
    pattern?: 'sine_wave' | 'march_down' | 'lane_scroll' | 'patrol' | 'ai_track';
    frequency?: number;
    count?: number;
    sfxKind?: 'laser' | 'explosion' | 'ufo' | 'blip';
    hudRow?: number;
    initialLives?: number;
    jumpImpulse?: number;
  };
}

export type AssetLicense = 'cc0' | 'cc-by' | 'cc-by-sa' | 'public-domain' | 'original' | 'unknown';

export interface LegoManifestProfile {
  family: GameFamilyId;
  subtype?: string;
  scroll: 'none' | 'horizontal' | 'vertical' | 'lanes' | '4way';
  colorMode: 'hires' | 'multicolor' | 'mixed';
  players: number;
}

export interface LegoManifestProgression {
  lives: number;
  levels: number;
  winScore?: number;
}

export interface LegoManifestAsset {
  id: string;
  kind: 'sprite' | 'charset' | 'tilemap' | 'audio';
  title: string;
  source?: string;
  author?: string;
  license: AssetLicense;
  url?: string;
}

export interface LegoManifestLevel {
  id: string;
  name: string;
  width?: number;
  height?: number;
  screenFile?: string;
}

export interface LegoManifestAudio {
  id: string;
  name: string;
  kind: 'sfx' | 'music';
  preset?: string;
  trigger?: string;
}

export interface LegoManifestCredit {
  author: string;
  role?: string;
  license: string;
  source?: string;
}

export interface LegoManifestAiMeta {
  prompt?: string;
  generator?: string;
  revision?: number;
}

export interface LegoProjectManifest {
  schemaVersion: 1 | 2;
  projectName: string;
  slug: string;
  prefix: string;
  description: string;
  templateId: LegoTemplateId;
  profile?: LegoManifestProfile;
  progression?: LegoManifestProgression;
  screen: {
    borderColor: number;
    bgColor: number;
    textColor: number;
    titleLine1: string;
    titleLine2: string;
  };
  components: LegoComponentInstance[];
  rules: LegoRule[];
  assets?: LegoManifestAsset[];
  levels?: LegoManifestLevel[];
  audio?: LegoManifestAudio[];
  credits?: LegoManifestCredit[];
  ai?: LegoManifestAiMeta;
}

export interface LegoParamField {
  key: keyof LegoComponentInstance['params'];
  label: string;
  kind: 'slider' | 'select' | 'number';
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  knowledge: {
    gameEffect: string;
    hardwareDetail: string;
    registers: string;
  };
}

export interface LegoComponentMeta {
  type: LegoComponentType;
  name: string;
  category: 'Giocatore' | 'Nemici & Pool' | 'Armi & Eventi' | 'HUD & Audio';
  summary: string;
  engineModules: string[];
  requiredFlags: string[];
  zpBytes: number;
  defaultColor: number;
  defaultSpriteSlot: number;
  defaultParams: LegoComponentInstance['params'];
  fields: LegoParamField[];
  knowledge: {
    gameEffect: string;
    hardwareDetail: string;
    registers: string;
  };
}

export const LEGO_COMPONENT_CATALOG: Record<LegoComponentType, LegoComponentMeta> = {
  PlayerEntity: {
    type: 'PlayerEntity',
    name: 'Giocatore Arcade',
    category: 'Giocatore',
    summary: 'Entità controllata dal giocatore via CIA 1 (Joystick/Tastiera) su sprite hardware VIC-II.',
    engineModules: ['sprite_mgr.asm', 'input.asm'],
    requiredFlags: [],
    zpBytes: 4,
    defaultColor: 13,
    defaultSpriteSlot: 0,
    defaultParams: {
      speed: 3,
      inputMapping: 'JOY_ANY',
      movementAxis: 'horizontal',
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità (px/frame)',
        kind: 'slider',
        min: 1,
        max: 6,
        knowledge: {
          gameEffect: 'Controlla quanti pixel per frame si muove il giocatore sullo schermo.',
          hardwareDetail: 'Imposta la costante *_PLAYER_SPEED sommata/sottratta alla Zero Page prima di sprite_move.',
          registers: '$D000/$D001 + MSB $D010',
        },
      },
      {
        key: 'inputMapping',
        label: 'Sorgente Input (CIA 1)',
        kind: 'select',
        options: [
          { value: 'JOY_ANY', label: 'Porta 1 + 2 + Tastiera' },
          { value: 'JOY_2', label: 'Joystick Porta 2' },
          { value: 'JOY_1', label: 'Joystick Porta 1' },
          { value: 'WASD', label: 'Solo Tastiera (WASD/Frecce)' },
        ],
        knowledge: {
          gameEffect: 'Seleziona quale joystick o gruppo di tasti muove lo sprite.',
          hardwareDetail: 'Chiama input_read_joy_any / input_read_joy2 senza interferenze con la scansione matrice tasti.',
          registers: '$DC00 (CIA1 Port A), $DC01 (Port B)',
        },
      },
      {
        key: 'movementAxis',
        label: 'Assi di Movimento',
        kind: 'select',
        options: [
          { value: 'horizontal', label: 'Orizzontale (Shooter)' },
          { value: 'vertical', label: 'Verticale (Ping Pong / Tennis)' },
          { value: '4way', label: '4 Direzioni (Top-Down)' },
        ],
        knowledge: {
          gameEffect: 'Permette movimento solo X, solo Y (Ping Pong) oppure X/Y completo.',
          hardwareDetail: 'Abilita rami JOY_UP / JOY_DOWN / JOY_LEFT / JOY_RIGHT nel game loop con clamp sicuro in 50..229.',
          registers: '$D000/$D001 (VIC SPR X/Y)',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Gestisce posizione, limiti schermo e movimento fluido del protagonista.',
      hardwareDetail: 'Alloca 1 slot hardware con sprite_alloc e aggiorna coordinate VIC-II tramite sprite_move + sprite_set_msb.',
      registers: 'VIC $D000-$D010 · $07F8-$07FF',
    },
  },
  PlatformerPlayer: {
    type: 'PlatformerPlayer',
    name: 'Giocatore Platformer',
    category: 'Giocatore',
    summary: 'Macchina a stati IDLE/WALK/CLIMB/JUMP con gravità parabolica.',
    engineModules: ['platformer_player.asm', 'sprite_mgr.asm', 'input.asm'],
    requiredFlags: ['ENGINE_USE_COLLISION', 'ENGINE_USE_TILEMAP'],
    zpBytes: 5,
    defaultColor: 10,
    defaultSpriteSlot: 0,
    defaultParams: {
      speed: 2,
      jumpImpulse: 4,
      inputMapping: 'JOY_ANY',
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità Camminata',
        kind: 'slider',
        min: 1,
        max: 4,
        knowledge: {
          gameEffect: 'Imposta la velocità orizzontale su travi e piattaforme.',
          hardwareDetail: 'Scrive il passo orizzontale applicato alle coordinate in Zero Page durante gli stati WALK e JUMP.',
          registers: '$D000 / ZP X-coord',
        },
      },
      {
        key: 'jumpImpulse',
        label: 'Altezza Salto',
        kind: 'slider',
        min: 2,
        max: 7,
        knowledge: {
          gameEffect: 'Determina la spinta verticale iniziale quando il giocatore preme Fuoco/Spazio.',
          hardwareDetail: 'Imposta la velocità verticale negativa iniziale decrementata a ogni frame dalla gravità.',
          registers: '$D001 / ZP VY',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Aggiunge salto con gravità e atterraggio automatico su pavimento o piattaforme.',
      hardwareDetail: 'Integra una macchina a stati finiti 6502 (Terra vs Salto) con aggiornamento frame per frame.',
      registers: 'VIC $D000/$D001 · ZP $20-$2F',
    },
  },
  SwarmSpawner: {
    type: 'SwarmSpawner',
    name: 'Spawner Nemici',
    category: 'Nemici & Pool',
    summary: 'Genera nemici con pattugliamento orizzontale o sinusoidale e collisione AABB.',
    engineModules: ['sprite_mgr.asm', 'math.asm', 'collision.asm'],
    requiredFlags: ['ENGINE_USE_COLLISION'],
    zpBytes: 5,
    defaultColor: 7,
    defaultSpriteSlot: 1,
    defaultParams: {
      speed: 2,
      pattern: 'patrol',
      count: 1,
      frequency: 2,
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità Nemico',
        kind: 'slider',
        min: 1,
        max: 5,
        knowledge: {
          gameEffect: 'Aumenta o riduce la rapidità con cui il nemico attraversa lo schermo.',
          hardwareDetail: 'Modifica il delta aggiunto a ogni frame prima di aggiornare lo sprite tramite sprite_move.',
          registers: '$D002/$D003 (VIC SPR1)',
        },
      },
      {
        key: 'pattern',
        label: 'Pattern Movimento',
        kind: 'select',
        options: [
          { value: 'patrol', label: 'Pattuglia Orizzontale' },
          { value: 'sine_wave', label: 'Onda Sinusoidale (math.asm)' },
          { value: 'march_down', label: 'Discesa Progressiva (Invaders)' },
        ],
        knowledge: {
          gameEffect: 'Sceglie la traiettoria geometrica seguita dal nemico.',
          hardwareDetail: 'Usa una lookup/oscillazione tramite math_dir32 o inversione ai margini 32..220 px.',
          registers: 'math.asm + sprite_move',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Gestisce i bersagli nemici mobili e la loro rinascita automatica.',
      hardwareDetail: 'Alloca uno slot sprite dedicato, calcola il rimbalzo sui bordi ed espone le coordinate a coll_check_aabb.',
      registers: 'VIC $D002-$D003 · collision.asm',
    },
  },
  TrafficPool: {
    type: 'TrafficPool',
    name: 'Corsia Traffico / Ostacoli',
    category: 'Nemici & Pool',
    summary: 'Ostacoli mobili a scorrimento continuo da destra a sinistra con wrap su bordo.',
    engineModules: ['sprite_mgr.asm', 'collision.asm'],
    requiredFlags: ['ENGINE_USE_COLLISION'],
    zpBytes: 4,
    defaultColor: 10,
    defaultSpriteSlot: 1,
    defaultParams: {
      speed: 2,
      pattern: 'lane_scroll',
      frequency: 1,
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità Corsia',
        kind: 'slider',
        min: 1,
        max: 6,
        knowledge: {
          gameEffect: 'Regola la velocità di scorrimento dei veicoli o dei tronchi lungo la corsia.',
          hardwareDetail: 'Sottrae/somma il passo configurato su X con riciclo continuo ai limiti 24..232 px.',
          registers: 'VIC $D004/$D005',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Crea corsie di traffico o ostacoli ricorrenti tipici di Frogger o arcade a corsie.',
      hardwareDetail: 'Aggiorna le coordinate sprite in loop continuo e verifica la collisione AABB con il giocatore.',
      registers: 'VIC SPR2+ · coll_check_aabb',
    },
  },
  CpuPaddle: {
    type: 'CpuPaddle',
    name: 'Racchetta CPU (IA)',
    category: 'Nemici & Pool',
    summary: 'Avversario controllato dal computer che insegue la palla con velocità e reattività regolabili.',
    engineModules: ['sprite_mgr.asm', 'math.asm'],
    requiredFlags: [],
    zpBytes: 5,
    defaultColor: 10,
    defaultSpriteSlot: 1,
    defaultParams: {
      speed: 2,
      pattern: 'ai_track',
    },
    fields: [
      {
        key: 'speed',
        label: 'Reattività CPU (px/frame)',
        kind: 'slider',
        min: 1,
        max: 5,
        knowledge: {
          gameEffect: 'Determina la difficoltà e la rapidità della racchetta CPU nell’intercettare la palla.',
          hardwareDetail: 'Confronta ZP BALL_Y con CPU_Y con una deadzone di ±4 px per evitare tremolii raster.',
          registers: '$D002/$D003 (VIC SPR1) + $D017 EXP_Y',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Fornisce un avversario intelligente per Ping Pong o Tennis 2D.',
      hardwareDetail: 'Usa espansione verticale VIC ($D017) per raddoppiare l’altezza della racchetta a 42 pixel senza extra sprite.',
      registers: 'VIC SPR1 · $D017 EXP_Y · $D010 MSB',
    },
  },
  BallEntity: {
    type: 'BallEntity',
    name: 'Palla Rimbalzo 2D',
    category: 'Armi & Eventi',
    summary: 'Palla fisica con rimbalzi su pareti, effetto spin dalle racchette e suoni SID.',
    engineModules: ['sprite_mgr.asm', 'sid_driver.asm'],
    requiredFlags: [],
    zpBytes: 7,
    defaultColor: 7,
    defaultSpriteSlot: 2,
    defaultParams: {
      speed: 3,
      sfxKind: 'blip',
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità Palla (px/frame)',
        kind: 'slider',
        min: 2,
        max: 6,
        knowledge: {
          gameEffect: 'Controlla il ritmo degli scambi sul tavolo da Ping Pong.',
          hardwareDetail: 'Somma velocità X/Y firmata su coordinate 16 bit e calcola angolo di rimbalzo in base al punto d’impatto.',
          registers: 'VIC SPR2 · SID $D400-$D418',
        },
      },
      {
        key: 'sfxKind',
        label: 'Suono Impatto SID',
        kind: 'select',
        options: [
          { value: 'blip', label: 'Blip Pong Classico' },
          { value: 'laser', label: 'Laser Sweep' },
          { value: 'ufo', label: 'Chime Vittoria' },
        ],
        knowledge: {
          gameEffect: 'Effetto sonoro generato al rimbalzo su racchette e sponde.',
          hardwareDetail: 'Chiama sid_play_sfx con SID_SFX_BLIP o SID_SFX_LASER per distinguere parete e racchetta.',
          registers: 'SID $D400-$D406',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Gestisce rimbalzi elastici, spin angolare e assegnazione automatica punti Giocatore/CPU.',
      hardwareDetail: 'Aggiorna coordinate X 9-bit + Y in Zero Page e sincronizza sprite_move + sprite_set_msb.',
      registers: 'VIC SPR2 · ZP Palla VX/VY',
    },
  },
  ProjectileEmitter: {
    type: 'ProjectileEmitter',
    name: 'Arma / Proiettile',
    category: 'Armi & Eventi',
    summary: 'Sparo laser verticale con debounce input, sprite proiettile e sintesi SID.',
    engineModules: ['sprite_mgr.asm', 'sid_driver.asm', 'collision.asm'],
    requiredFlags: ['ENGINE_USE_COLLISION'],
    zpBytes: 4,
    defaultColor: 1,
    defaultSpriteSlot: 2,
    defaultParams: {
      speed: 5,
      sfxKind: 'laser',
    },
    fields: [
      {
        key: 'speed',
        label: 'Velocità Proiettile',
        kind: 'slider',
        min: 3,
        max: 8,
        knowledge: {
          gameEffect: 'Velocità di salita del colpo verso i nemici.',
          hardwareDetail: 'Decrementa la coordinata Y dello sprite proiettile ad ogni frame fino al bordo superiore (Y < 50).',
          registers: 'VIC $D005 · $D015',
        },
      },
      {
        key: 'sfxKind',
        label: 'Effetto Sonoro SID',
        kind: 'select',
        options: [
          { value: 'laser', label: 'Laser (Sweep Triangolo)' },
          { value: 'explosion', label: 'Esplosione (Noise)' },
          { value: 'blip', label: 'Blip Pulse' },
          { value: 'ufo', label: 'Sirena UFO' },
        ],
        knowledge: {
          gameEffect: 'Suono riprodotto dal chip SID 6581 quando premi Fuoco.',
          hardwareDetail: 'Passa la costante SID_SFX_* a sid_play_sfx pilotando frequenza e ADSR su $D400-$D406.',
          registers: 'SID $D400-$D418 (Voce 1)',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Consente al giocatore di sparare colpi singoli su pressione di Fuoco o Spazio.',
      hardwareDetail: 'Verifica input_debounce, posiziona lo sprite proiettile sopra al giocatore e attiva sid_play_sfx.',
      registers: 'VIC $D015 · SID $D400-$D406',
    },
  },
  ScoreHUD: {
    type: 'ScoreHUD',
    name: 'HUD Punteggio & Vite',
    category: 'HUD & Audio',
    summary: 'Barra superiore in Screen RAM con punteggio decimale BCD a 4 cifre e vite.',
    engineModules: ['text.asm', 'math.asm'],
    requiredFlags: [],
    zpBytes: 3,
    defaultColor: 7,
    defaultSpriteSlot: 0,
    defaultParams: {
      hudRow: 1,
      initialLives: 3,
    },
    fields: [
      {
        key: 'hudRow',
        label: 'Riga HUD (0–23)',
        kind: 'slider',
        min: 0,
        max: 23,
        knowledge: {
          gameEffect: 'Sceglie la riga testuale 40×25 in cui stampare Punteggio e Vite.',
          hardwareDetail: 'Passata nel registro A a text_gotoxy con calcolo indirizzo 16 bit su $0400 + $D800.',
          registers: '$0400-$07E7 · $D800-$DBE7',
        },
      },
      {
        key: 'initialLives',
        label: 'Vite Iniziali',
        kind: 'slider',
        min: 1,
        max: 9,
        knowledge: {
          gameEffect: 'Numero iniziale di tentativi prima del Game Over.',
          hardwareDetail: 'Inizializza la variabile in Zero Page *_LIVES stampata tramite text_print_hex.',
          registers: 'ZP *_LIVES · text_print_hex',
        },
      },
    ],
    knowledge: {
      gameEffect: 'Mostra il punteggio aggiornato in tempo reale e il numero di vite residue.',
      hardwareDetail: 'Usa aritmetica decimale hardware (SED/CLD) su 2 byte in Zero Page e stampa via text_print_hex.',
      registers: 'CPU Flag D (BCD) · $0400 Screen RAM',
    },
  },
};

export interface LegoTemplateSpec {
  id: LegoTemplateId;
  title: string;
  subtitle: string;
  description: string;
  engineModules: string[];
  knowledgeSummary: string;
  defaultManifest: LegoProjectManifest;
}

export const LEGO_TEMPLATES: LegoTemplateSpec[] = [
  {
    id: 'space-shooter',
    title: "Shoot 'em up Verticale",
    subtitle: 'Navicella + Sparo Laser + Spawner Nemici',
    description: 'Template arcade classico stile Space Invaders con collisioni AABB, sparo SID e HUD BCD.',
    engineModules: ['vic_driver.asm', 'sprite_mgr.asm', 'collision.asm', 'sid_driver.asm', 'text.asm', 'input.asm'],
    knowledgeSummary:
      'Usa ENGINE_USE_COLLISION = 1 per verificare i colpi tra sprite proiettile e nemico tramite coll_check_aabb e text.asm per aggiornare il punteggio BCD su $0400.',
    defaultManifest: {
      schemaVersion: 1,
      projectName: 'Star Defender 64',
      slug: 'star-defender',
      prefix: 'sd',
      description: 'Shooter verticale componibile creato con C64 Studio Lego System.',
      templateId: 'space-shooter',
      screen: {
        borderColor: 0,
        bgColor: 0,
        textColor: 1,
        titleLine1: 'STAR DEFENDER 64',
        titleLine2: 'PREMI FUOCO O SPAZIO PER VOLARE',
      },
      components: [
        {
          id: 'ply_1',
          type: 'PlayerEntity',
          label: 'Navicella Giocatore',
          x: 152,
          y: 196,
          color: 13,
          spriteSlot: 0,
          params: { speed: 3, inputMapping: 'JOY_ANY', movementAxis: 'horizontal' },
        },
        {
          id: 'spw_1',
          type: 'SwarmSpawner',
          label: 'Alieno Pattuglia',
          x: 148,
          y: 84,
          color: 3,
          spriteSlot: 1,
          params: { speed: 2, pattern: 'sine_wave', count: 1, frequency: 2 },
        },
        {
          id: 'wpn_1',
          type: 'ProjectileEmitter',
          label: 'Cannone Laser',
          x: 152,
          y: 180,
          color: 7,
          spriteSlot: 2,
          params: { speed: 6, sfxKind: 'laser' },
        },
        {
          id: 'hud_1',
          type: 'ScoreHUD',
          label: 'HUD Punteggio & Vite',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 0,
          params: { hudRow: 1, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_fire',
          enabled: true,
          label: 'Fuoco -> Spara Laser + Audio SID',
          trigger: 'on_fire',
          actions: [
            { type: 'shoot_projectile' },
            { type: 'play_sfx', sfxKind: 'laser' },
          ],
        },
        {
          id: 'r_hit_enemy',
          enabled: true,
          label: 'Collisione Proiettile/Giocatore <-> Nemico -> +100 pt + Esplosione',
          trigger: 'on_collision_player_enemy',
          actions: [
            { type: 'add_score', value: 100 },
            { type: 'play_sfx', sfxKind: 'explosion' },
            { type: 'destroy_enemy' },
          ],
        },
      ],
    },
  },
  {
    id: 'platformer-25m',
    title: 'Platformer Arcade (Gravità & Salto)',
    subtitle: 'Giocatore Platformer + Ostacoli + Punteggio',
    description: 'Template platform con salto parabolico, gravità, nemico pattugliante e HUD.',
    engineModules: ['vic_driver.asm', 'sprite_mgr.asm', 'collision.asm', 'sid_driver.asm', 'text.asm', 'input.asm'],
    knowledgeSummary:
      'Esegue una macchina a stati IDLE/WALK/JUMP in Zero Page con gravità verticale e collisione AABB contro gli ostacoli in corsa.',
    defaultManifest: {
      schemaVersion: 1,
      projectName: 'Jump Hero 64',
      slug: 'jump-hero',
      prefix: 'jh',
      description: 'Platformer con salto parabolico e ostacoli generato dal sistema Lego.',
      templateId: 'platformer-25m',
      screen: {
        borderColor: 0,
        bgColor: 0,
        textColor: 7,
        titleLine1: 'JUMP HERO 64',
        titleLine2: 'MUOVI A/D E SALTA CON SPAZIO',
      },
      components: [
        {
          id: 'ply_plat',
          type: 'PlatformerPlayer',
          label: 'Eroe Saltatore',
          x: 72,
          y: 196,
          color: 10,
          spriteSlot: 0,
          params: { speed: 2, jumpImpulse: 5, inputMapping: 'JOY_ANY' },
        },
        {
          id: 'trf_barrel',
          type: 'TrafficPool',
          label: 'Barile Rotolante',
          x: 240,
          y: 196,
          color: 8,
          spriteSlot: 1,
          params: { speed: 2, pattern: 'lane_scroll', frequency: 1 },
        },
        {
          id: 'hud_plat',
          type: 'ScoreHUD',
          label: 'HUD Score & Vite',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 0,
          params: { hudRow: 1, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_plat_hit',
          enabled: true,
          label: 'Collisione Eroe <-> Barile -> -1 Vita + Respawn',
          trigger: 'on_collision_player_enemy',
          actions: [
            { type: 'subtract_life', value: 1 },
            { type: 'play_sfx', sfxKind: 'explosion' },
            { type: 'respawn_player' },
          ],
        },
        {
          id: 'r_plat_tick',
          enabled: true,
          label: 'Sopravvivenza -> +10 pt periodici',
          trigger: 'on_timer_tick',
          actions: [{ type: 'add_score', value: 10 }],
        },
      ],
    },
  },
  {
    id: 'river-crosser',
    title: 'Attraversamento Corsie (Frog Style)',
    subtitle: 'Giocatore 4-Way + Traffico Corsie + Traguardo',
    description: 'Template a 4 direzioni con traffico veloce su corsie orizzontali e traguardo in alto.',
    engineModules: ['vic_driver.asm', 'sprite_mgr.asm', 'collision.asm', 'input.asm', 'sid_driver.asm', 'text.asm'],
    knowledgeSummary:
      'Combina movimento 4-way su PlayerEntity con ostacoli TrafficPool scorrevoli e regola di vittoria al raggiungimento della fascia superiore (Y < 76).',
    defaultManifest: {
      schemaVersion: 1,
      projectName: 'Highway Frog',
      slug: 'highway-frog',
      prefix: 'hf',
      description: 'Attraversa le corsie di traffico veloce evitando collisioni.',
      templateId: 'river-crosser',
      screen: {
        borderColor: 0,
        bgColor: 6,
        textColor: 13,
        titleLine1: 'HIGHWAY FROG 64',
        titleLine2: 'ATTRAVERSA LE CORSIE CON WASD',
      },
      components: [
        {
          id: 'ply_frog',
          type: 'PlayerEntity',
          label: 'Rana 4-Direzioni',
          x: 152,
          y: 204,
          color: 13,
          spriteSlot: 0,
          params: { speed: 2, inputMapping: 'JOY_ANY', movementAxis: '4way' },
        },
        {
          id: 'car_1',
          type: 'TrafficPool',
          label: 'Veicolo Corsia 1',
          x: 220,
          y: 148,
          color: 2,
          spriteSlot: 1,
          params: { speed: 3, pattern: 'lane_scroll', frequency: 1 },
        },
        {
          id: 'car_2',
          type: 'TrafficPool',
          label: 'Veicolo Corsia 2',
          x: 96,
          y: 112,
          color: 7,
          spriteSlot: 2,
          params: { speed: 4, pattern: 'lane_scroll', frequency: 1 },
        },
        {
          id: 'hud_frog',
          type: 'ScoreHUD',
          label: 'HUD Corsie',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 0,
          params: { hudRow: 1, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_frog_hit',
          enabled: true,
          label: 'Impatto Traffico -> -1 Vita + Respawn',
          trigger: 'on_collision_player_enemy',
          actions: [
            { type: 'subtract_life', value: 1 },
            { type: 'play_sfx', sfxKind: 'explosion' },
            { type: 'respawn_player' },
          ],
        },
        {
          id: 'r_frog_goal',
          enabled: true,
          label: 'Arrivo in cima -> +100 pt + Blip',
          trigger: 'on_reach_goal',
          actions: [
            { type: 'add_score', value: 100 },
            { type: 'play_sfx', sfxKind: 'blip' },
            { type: 'respawn_player' },
          ],
        },
      ],
    },
  },
  {
    id: 'pong-arena',
    title: 'Ping Pong 2D (Giocatore vs CPU)',
    subtitle: 'Racchetta Player + IA CPU + Tavolo Custom $3000',
    description:
      'Ping Pong arcade a colori con campo 8x8 custom, rete centrale, racchette alte 42px ($D017), rimbalzi con angolo variabile e avversario CPU.',
    engineModules: ['vic_driver.asm', 'sprite_mgr.asm', 'input.asm', 'sid_driver.asm', 'text.asm'],
    knowledgeSummary:
      'Attiva il charset custom a $3000 ($D018=$1C) per disegnare tavolo, sponde e rete centrale, usa $D017 per racchette da 42px e gestisce fisica rimbalzo + IA CPU in Zero Page.',
    defaultManifest: {
      schemaVersion: 1,
      projectName: 'Ping Pong 2D',
      slug: 'ping-pong',
      prefix: 'pp',
      description: 'Sfida 2D Giocatore vs Computer su tavolo da Ping Pong con grafica custom $3000 e audio SID.',
      templateId: 'pong-arena',
      screen: {
        borderColor: 0,
        bgColor: 6,
        textColor: 1,
        titleLine1: 'PING PONG 2D - C64 EDITION',
        titleLine2: 'PREMI SPAZIO O FUOCO PER GIOCARE',
      },
      components: [
        {
          id: 'ply_pong',
          type: 'PlayerEntity',
          label: 'Racchetta Giocatore',
          x: 36,
          y: 134,
          color: 13,
          spriteSlot: 0,
          params: { speed: 3, inputMapping: 'JOY_ANY', movementAxis: 'vertical' },
        },
        {
          id: 'cpu_pong',
          type: 'CpuPaddle',
          label: 'Racchetta Computer (IA)',
          x: 296,
          y: 134,
          color: 10,
          spriteSlot: 1,
          params: { speed: 2, pattern: 'ai_track' },
        },
        {
          id: 'ball_pong',
          type: 'BallEntity',
          label: 'Palla Ping Pong',
          x: 164,
          y: 140,
          color: 7,
          spriteSlot: 2,
          params: { speed: 3, sfxKind: 'blip' },
        },
        {
          id: 'hud_pong',
          type: 'ScoreHUD',
          label: 'Tabellone Punti Match',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 0,
          params: { hudRow: 1, initialLives: 9 },
        },
      ],
      rules: [
        {
          id: 'r_pong_hit',
          enabled: true,
          label: 'Impatto Racchetta -> Rimbalzo Spin + Blip SID',
          trigger: 'on_collision_player_enemy',
          actions: [{ type: 'play_sfx', sfxKind: 'laser' }],
        },
        {
          id: 'r_pong_goal',
          enabled: true,
          label: 'Punto Segnato -> +1 Tabellone + Suono SID',
          trigger: 'on_reach_goal',
          actions: [
            { type: 'add_score', value: 1 },
            { type: 'play_sfx', sfxKind: 'ufo' },
          ],
        },
      ],
    },
  },
  {
    id: 'minimal-arcade',
    title: 'Starter Minimalista C64',
    subtitle: 'Schermo VIC-II + Giocatore Libero',
    description: 'Scheletro leggero e pulito per sperimentare con VIC-II, sprite e input senza extra.',
    engineModules: ['vic_driver.asm', 'sprite_mgr.asm', 'input.asm', 'text.asm'],
    knowledgeSummary:
      'Include solo il nucleo minimo di engine.asm senza moduli opzionali, ideale per capire come funzionano i driver base.',
    defaultManifest: {
      schemaVersion: 1,
      projectName: 'Mini Arcade 64',
      slug: 'mini-arcade',
      prefix: 'ma',
      description: 'Template minimale con movimento 4-way e feedback SID.',
      templateId: 'minimal-arcade',
      screen: {
        borderColor: 14,
        bgColor: 6,
        textColor: 1,
        titleLine1: 'MINI ARCADE 64',
        titleLine2: 'PREMI SPAZIO O FIRE PER INIZIARE',
      },
      components: [
        {
          id: 'ply_min',
          type: 'PlayerEntity',
          label: 'Sprite Principale',
          x: 156,
          y: 140,
          color: 1,
          spriteSlot: 0,
          params: { speed: 3, inputMapping: 'JOY_ANY', movementAxis: '4way' },
        },
        {
          id: 'hud_min',
          type: 'ScoreHUD',
          label: 'HUD Base',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 0,
          params: { hudRow: 1, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_min_blip',
          enabled: true,
          label: 'Fuoco -> Suono Blip SID',
          trigger: 'on_fire',
          actions: [{ type: 'play_sfx', sfxKind: 'blip' }],
        },
      ],
    },
  },
];

export function templateToFamily(templateId: LegoTemplateId): GameFamilyId {
  switch (templateId) {
    case 'space-shooter':
      return 'shooter';
    case 'platformer-25m':
      return 'platformer';
    case 'river-crosser':
      return 'crosser';
    case 'pong-arena':
      return 'paddle';
    default:
      return 'arcade';
  }
}

export const BUILTIN_RESERVED_PREFIXES = ['si', 'ast', 'frog', 'f1', 'dk', 'cav', 'hel', 'pp'];

export function deriveUniquePrefix(slug: string, usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES): string {
  const used = new Set(Array.from(usedPrefixes, (p) => p.toLowerCase()));
  const parts = slug
    .toLowerCase()
    .split(/[-_]+/)
    .map((p) => p.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  const joined = parts.join('') || 'gm';

  const candidates: string[] = [];
  if (parts.length >= 2) {
    const initials = parts.map((p) => p[0]).join('').slice(0, 4);
    if (initials.length >= 2) candidates.push(initials);
  }
  candidates.push(joined.slice(0, 3), joined.slice(0, 2), joined.slice(0, 4), joined.slice(0, 5));

  const base = (candidates[0] || joined.slice(0, 3)).padEnd(2, 'x').slice(0, 4);
  for (const cand of candidates) {
    if (cand.length >= 2 && !used.has(cand)) return cand;
  }

  for (let n = 2; n < 100; n++) {
    const suff = `${base.slice(0, 3)}${n}`.slice(0, 5);
    if (!used.has(suff)) return suff;
  }
  return base;
}

export function migrateManifestV1ToV2(manifest: LegoProjectManifest): LegoProjectManifest {
  const m = cloneLegoManifest(manifest);
  const family = m.profile?.family ?? templateToFamily(m.templateId);
  const profileSpec = GENRE_PROFILES[family];
  const hud = m.components.find((c) => c.type === 'ScoreHUD');
  const lives = m.progression?.lives ?? hud?.params.initialLives ?? 3;

  return {
    ...m,
    schemaVersion: 2,
    profile: m.profile ?? {
      family,
      subtype: m.templateId,
      scroll: profileSpec.defaultScroll,
      colorMode: profileSpec.defaultColorMode,
      players: 1,
    },
    progression: m.progression ?? {
      lives,
      levels: m.levels?.length || 1,
      ...(family === 'paddle' ? { winScore: lives } : {}),
    },
    assets: m.assets ?? [],
    levels: m.levels ?? [],
    audio: m.audio ?? [],
    credits: m.credits ?? [],
  };
}

export function cloneLegoManifest(manifest: LegoProjectManifest): LegoProjectManifest {
  return JSON.parse(JSON.stringify(manifest)) as LegoProjectManifest;
}

/**
 * Converte una descrizione testuale in linguaggio naturale in un manifest Lego v2
 * completo e immediatamente compilabile su C64GameEngine.
 */
export function promptToLegoManifest(
  promptText: string,
  usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES
): LegoProjectManifest {
  const q = promptText.toLowerCase();

  let baseTemplate: LegoTemplateId = 'space-shooter';
  if (/ping\s*pong|pong|tennis|racchett|tavol|computer|cpu/.test(q)) {
    baseTemplate = 'pong-arena';
  } else if (/rana|frog|traffic|corsie|fiume|tronc|strada|auto|macchin/.test(q)) {
    baseTemplate = 'river-crosser';
  } else if (/salt|platform|baril|scale|kong|eroe|mario|grav/.test(q)) {
    baseTemplate = 'platformer-25m';
  } else if (/minim|vuot|semplic|ciao|hello|base/.test(q)) {
    baseTemplate = 'minimal-arcade';
  }

  const tpl = LEGO_TEMPLATES.find((t) => t.id === baseTemplate) ?? LEGO_TEMPLATES[0];
  const m = migrateManifestV1ToV2(tpl.defaultManifest);

  const isFast = /veloce|rapid|fast|turboracer|frenet/.test(q);
  const isSlow = /lent|calm|facil|rilass/.test(q);
  const speedDelta = isFast ? 2 : isSlow ? -1 : 0;

  if (baseTemplate === 'pong-arena') {
    m.projectName = 'Ping Pong 2D';
    m.slug = 'ping-pong';
    m.prefix = 'pp';
    m.screen.titleLine1 = 'PING PONG 2D - C64 EDITION';
  } else if (baseTemplate === 'river-crosser') {
    m.projectName = 'Frog Crossing 64';
    m.slug = 'frog-crossing';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'FROG CROSSING 64';
    const laneMatch = q.match(/(\d+)\s+cors/);
    const laneCount = laneMatch ? Math.max(1, Math.min(4, parseInt(laneMatch[1], 10))) : 2;
    const baseCars = m.components.filter((c) => c.type !== 'TrafficPool');
    const laneYs = [164, 134, 104, 80];
    const laneCols = [2, 7, 10, 3];
    for (let i = 0; i < laneCount; i++) {
      baseCars.push({
        id: `car_${i + 1}`,
        type: 'TrafficPool',
        label: `Traffico Corsia ${i + 1}`,
        x: 70 + i * 55,
        y: laneYs[i] ?? 120,
        color: laneCols[i] ?? 2,
        spriteSlot: (i % 2) + 1,
        params: {
          speed: Math.max(1, Math.min(6, 2 + (i % 3) + speedDelta)),
          pattern: 'lane_scroll',
          frequency: 1,
        },
      });
    }
    m.components = baseCars;
  } else if (baseTemplate === 'platformer-25m') {
    m.projectName = 'Kong Runner 64';
    m.slug = 'kong-runner';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'KONG RUNNER 64';
  } else if (baseTemplate === 'space-shooter') {
    m.projectName = 'Galaxy Blaster 64';
    m.slug = 'galaxy-blaster';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'GALAXY BLASTER 64';
  }

  for (const comp of m.components) {
    if (comp.params.speed !== undefined && speedDelta !== 0 && comp.type !== 'TrafficPool') {
      comp.params.speed = Math.max(1, Math.min(6, comp.params.speed + speedDelta));
    }
  }

  for (const col of C64_PALETTE) {
    if (col.id > 0 && q.includes(col.name.toLowerCase())) {
      const ply = m.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer');
      if (ply) ply.color = col.id;
      break;
    }
  }

  m.description = `Generato da prompt: "${promptText.trim().slice(0, 90)}"`;
  m.ai = { prompt: promptText.trim(), generator: 'promptToLegoManifest', revision: 1 };
  return m;
}

export function buildManifestForFamily(
  family: GameFamilyId,
  usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES
): LegoProjectManifest {
  const spec = GENRE_PROFILES[family];
  const tpl = LEGO_TEMPLATES.find((t) => t.id === spec.defaultTemplateId) ?? LEGO_TEMPLATES[0];
  const base = migrateManifestV1ToV2(tpl.defaultManifest);
  base.prefix = deriveUniquePrefix(base.slug, usedPrefixes);
  return base;
}

/**
 * R1.7 — Espressione di giochi classici esistenti (Asteroids, Donkey Kong) come Manifest Lego v2 completi e compilabili.
 */
export const CLASSIC_MANIFEST_PRESETS: Record<'asteroids' | 'donkey-kong', LegoProjectManifest> = {
  asteroids: {
    schemaVersion: 2,
    templateId: 'space-shooter',
    projectName: 'Asteroids Arena (Manifest)',
    slug: 'asteroids-lego',
    prefix: 'astm',
    description: 'Arena spaziale con asteroide errante e sparo multi-direzione derivata da games/asteroids.',
    profile: {
      family: 'shooter',
      subtype: 'arena-asteroids',
      scroll: 'none',
      colorMode: 'hires',
      players: 1,
    },
    progression: {
      lives: 3,
      levels: 3,
    },
    screen: {
      borderColor: 0,
      bgColor: 0,
      textColor: 1,
      titleLine1: 'ASTEROIDS 64 - ARENA MANIFEST',
      titleLine2: 'PREMI FIRE PER SPARARE AGLI ASTEROIDI',
    },
    components: [
      {
        id: 'ast_ply',
        type: 'PlayerEntity',
        label: 'Astronave Arena',
        x: 168,
        y: 135,
        color: 3,
        spriteSlot: 0,
        params: { speed: 3, inputMapping: 'JOY_ANY', movementAxis: '4way' },
      },
      {
        id: 'ast_rock_1',
        type: 'SwarmSpawner',
        label: 'Asteroide Grande',
        x: 84,
        y: 84,
        color: 15,
        spriteSlot: 1,
        params: { speed: 2, pattern: 'patrol', count: 2, frequency: 2 },
      },
      {
        id: 'ast_laser',
        type: 'ProjectileEmitter',
        label: 'Laser Plasma',
        x: 168,
        y: 120,
        color: 7,
        spriteSlot: 2,
        params: { speed: 5, frequency: 10, sfxKind: 'laser' },
      },
      {
        id: 'ast_hud',
        type: 'ScoreHUD',
        label: 'HUD Punteggio & Vite',
        x: 24,
        y: 50,
        color: 1,
        spriteSlot: 7,
        params: { hudRow: 0, initialLives: 3 },
      },
    ],
    rules: [
      {
        id: 'r_ast_shoot',
        enabled: true,
        label: 'Fire spara laser',
        trigger: 'on_fire',
        actions: [{ type: 'shoot_projectile' }, { type: 'play_sfx', sfxKind: 'laser' }],
      },
      {
        id: 'r_ast_hit',
        enabled: true,
        label: 'Impatto con asteroide',
        trigger: 'on_collision_player_enemy',
        actions: [{ type: 'subtract_life' }, { type: 'play_sfx', sfxKind: 'explosion' }, { type: 'respawn_player' }],
      },
    ],
    assets: [],
    levels: [{ id: 'ast-lvl-1', name: 'Fascia Asteroidi 1', width: 40, height: 25 }],
    audio: [{ id: 'ast-sfx-fire', name: 'Laser Cannone', kind: 'sfx', preset: 'laser', trigger: 'on_fire' }],
    credits: [{ author: 'C64GameEngine', role: 'Preset Manifest', license: 'CC0' }],
  },
  'donkey-kong': {
    schemaVersion: 2,
    templateId: 'platformer-25m',
    projectName: 'Donkey Kong 25m (Manifest)',
    slug: 'dk-25m-lego',
    prefix: 'dkm',
    description: 'Platformer a schermata fissa con salto parabolico e barili derivato da games/donkey-kong.',
    profile: {
      family: 'platformer',
      subtype: 'stage-25m',
      scroll: 'none',
      colorMode: 'mixed',
      players: 1,
    },
    progression: {
      lives: 3,
      levels: 1,
    },
    screen: {
      borderColor: 0,
      bgColor: 0,
      textColor: 2,
      titleLine1: 'KONG 25M - HOW HIGH CAN YOU GET',
      titleLine2: 'PREMI FIRE O SPAZIO PER SALTARE',
    },
    components: [
      {
        id: 'dk_hero',
        type: 'PlatformerPlayer',
        label: 'Jumpman Eroe',
        x: 72,
        y: 196,
        color: 10,
        spriteSlot: 0,
        params: { speed: 2, jumpImpulse: 5, inputMapping: 'JOY_ANY' },
      },
      {
        id: 'dk_barrel',
        type: 'SwarmSpawner',
        label: 'Barile Rotolante',
        x: 240,
        y: 112,
        color: 8,
        spriteSlot: 1,
        params: { speed: 2, pattern: 'patrol', count: 2, frequency: 2 },
      },
      {
        id: 'dk_hud',
        type: 'ScoreHUD',
        label: 'HUD Punteggio Stage',
        x: 24,
        y: 50,
        color: 1,
        spriteSlot: 7,
        params: { hudRow: 0, initialLives: 3 },
      },
    ],
    rules: [
      {
        id: 'r_dk_hit',
        enabled: true,
        label: 'Collisione Barile',
        trigger: 'on_collision_player_enemy',
        actions: [{ type: 'subtract_life' }, { type: 'play_sfx', sfxKind: 'explosion' }, { type: 'respawn_player' }],
      },
      {
        id: 'r_dk_bonus',
        enabled: true,
        label: 'Raccolta Martello / Bonus',
        trigger: 'on_pickup',
        actions: [{ type: 'add_score', value: 100 }, { type: 'play_sfx', sfxKind: 'blip' }],
      },
    ],
    assets: [],
    levels: [{ id: 'dk-stage-1', name: 'Stage 1 - 25m', width: 40, height: 25 }],
    audio: [{ id: 'dk-sfx-jump', name: 'Bonus Pickup', kind: 'sfx', preset: 'blip', trigger: 'on_pickup' }],
    credits: [{ author: 'C64GameEngine', role: 'Preset Manifest', license: 'CC0' }],
  },
};


