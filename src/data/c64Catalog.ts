import c64hw from '../../engine/c64hw.inc?raw';
import engineAsm from '../../engine/engine.asm?raw';
import vicDriver from '../../engine/vic_driver.asm?raw';
import sidDriver from '../../engine/sid_driver.asm?raw';
import spriteMgr from '../../engine/sprite_mgr.asm?raw';
import spriteMux from '../../engine/sprite_mux.asm?raw';
import inputAsm from '../../engine/input.asm?raw';
import textAsm from '../../engine/text.asm?raw';
import mathAsm from '../../engine/math.asm?raw';
import tilemapAsm from '../../engine/tilemap.asm?raw';
import collisionAsm from '../../engine/collision.asm?raw';
import musicPlayerAsm from '../../engine/music_player.asm?raw';
import rasterLanesAsm from '../../engine/raster_lanes.asm?raw';
import tileCollisionExtAsm from '../../engine/tile_collision_ext.asm?raw';
import objectPoolAsm from '../../engine/object_pool.asm?raw';
import platformerPhysicsAsm from '../../engine/platformer_physics.asm?raw';
import platformerPlayerAsm from '../../engine/platformer_player.asm?raw';
import engineApiInc from '../../engine/engine_api.inc?raw';
import c64AssertInc from '../../engine/c64assert.inc?raw';

import siConfig from '../../games/space-invaders/si_config.inc?raw';
import siMain from '../../games/space-invaders/si_main.asm?raw';
import siPlayer from '../../games/space-invaders/si_player.asm?raw';
import siInvaders from '../../games/space-invaders/si_invaders.asm?raw';
import siHud from '../../games/space-invaders/si_hud.asm?raw';
import siSprites from '../../games/space-invaders/si_sprites.asm?raw';

import astConfig from '../../games/asteroids/ast_config.inc?raw';
import astMain from '../../games/asteroids/ast_main.asm?raw';
import astPlayer from '../../games/asteroids/ast_player.asm?raw';
import astWorld from '../../games/asteroids/ast_world.asm?raw';
import astHud from '../../games/asteroids/ast_hud.asm?raw';
import astSprites from '../../games/asteroids/ast_sprites.asm?raw';

import frogConfig from '../../games/frog/frog_config.inc?raw';
import frogMain from '../../games/frog/frog_main.asm?raw';
import frogHud from '../../games/frog/frog_hud.asm?raw';
import frogScreens from '../../games/frog/frog_screens.asm?raw';
import frogCharset from '../../games/frog/frog_charset.asm?raw';
import frogSprites from '../../games/frog/frog_sprites.asm?raw';

import f1Config from '../../games/f1/f1_config.inc?raw';
import f1Main from '../../games/f1/f1_main.asm?raw';
import f1Hud from '../../games/f1/f1_hud.asm?raw';
import f1Tables from '../../games/f1/f1_tables.asm?raw';
import f1Screens from '../../games/f1/f1_screens.asm?raw';
import f1Sprites from '../../games/f1/f1_sprites.asm?raw';

import helloConfig from '../../games/hello/hello_config.inc?raw';
import helloMain from '../../games/hello/hello_main.asm?raw';

import caverneConfig from '../../games/caverne/caverne_config.inc?raw';
import caverneMain from '../../games/caverne/caverne_main.asm?raw';
import caverneScreens from '../../games/caverne/caverne_screens.asm?raw';
import caverneTables from '../../games/caverne/caverne_tables.asm?raw';
import caverneSprites from '../../games/caverne/caverne_sprites.asm?raw';

import dkConfig from '../../games/donkey-kong/dk_config.inc?raw';
import dkMain from '../../games/donkey-kong/dk_main.asm?raw';
import dkHud from '../../games/donkey-kong/dk_hud.asm?raw';
import dkScreens from '../../games/donkey-kong/dk_screens.asm?raw';
import dkCharset from '../../games/donkey-kong/dk_charset.asm?raw';
import dkSprites from '../../games/donkey-kong/dk_sprites.asm?raw';

import apiReferenceMd from '../../docs/api_reference.md?raw';
import gettingStartedMd from '../../docs/getting_started.md?raw';
import memoryMapMd from '../../docs/memory_map.md?raw';
import specAssetGraficiMd from '../../docs/SPEC_ASSET_GRAFICI.md?raw';

export interface C64Color {
  id: number;
  name: string;
  constant: string;
  hex: string;
}

export const C64_PALETTE: C64Color[] = [
  { id: 0, name: 'Nero', constant: 'COLOR_BLACK', hex: '#000000' },
  { id: 1, name: 'Bianco', constant: 'COLOR_WHITE', hex: '#FFFFFF' },
  { id: 2, name: 'Rosso', constant: 'COLOR_RED', hex: '#883932' },
  { id: 3, name: 'Ciano', constant: 'COLOR_CYAN', hex: '#67B6BD' },
  { id: 4, name: 'Viola', constant: 'COLOR_PURPLE', hex: '#8B3F96' },
  { id: 5, name: 'Verde', constant: 'COLOR_GREEN', hex: '#55A049' },
  { id: 6, name: 'Blu', constant: 'COLOR_BLUE', hex: '#40318D' },
  { id: 7, name: 'Giallo', constant: 'COLOR_YELLOW', hex: '#BFCE72' },
  { id: 8, name: 'Arancione', constant: 'COLOR_ORANGE', hex: '#8B5429' },
  { id: 9, name: 'Marrone', constant: 'COLOR_BROWN', hex: '#574200' },
  { id: 10, name: 'Rosso Chiaro', constant: 'COLOR_LIGHTRED', hex: '#B86962' },
  { id: 11, name: 'Grigio Scuro', constant: 'COLOR_DARKGREY', hex: '#505050' },
  { id: 12, name: 'Grigio', constant: 'COLOR_GREY', hex: '#787878' },
  { id: 13, name: 'Verde Chiaro', constant: 'COLOR_LIGHTGREEN', hex: '#94E089' },
  { id: 14, name: 'Blu Chiaro', constant: 'COLOR_LIGHTBLUE', hex: '#7869C4' },
  { id: 15, name: 'Grigio Chiaro', constant: 'COLOR_LIGHTGREY', hex: '#9F9F9F' },
];

export interface VirtualFile {
  id: string;
  path: string;
  name: string;
  folder: 'engine' | 'game' | 'docs';
  readOnly?: boolean;
  content: string;
}

export interface GameProject {
  id: string;
  slug: string;
  prefix: string;
  title: string;
  description: string;
  borderColor: number;
  bgColor: number;
  textColor: number;
  usesSprites: boolean;
  usesSid: boolean;
  usesInput: boolean;
  titleLine1: string;
  titleLine2: string;
  isBuiltIn?: boolean;
  files: VirtualFile[];
}

export const ENGINE_FILES: VirtualFile[] = [
  { id: 'eng-entry', path: 'engine/engine.asm', name: 'engine.asm', folder: 'engine', readOnly: true, content: engineAsm },
  { id: 'eng-hw', path: 'engine/c64hw.inc', name: 'c64hw.inc', folder: 'engine', readOnly: true, content: c64hw },
  { id: 'eng-vic', path: 'engine/vic_driver.asm', name: 'vic_driver.asm', folder: 'engine', readOnly: true, content: vicDriver },
  { id: 'eng-sid', path: 'engine/sid_driver.asm', name: 'sid_driver.asm', folder: 'engine', readOnly: true, content: sidDriver },
  { id: 'eng-spr', path: 'engine/sprite_mgr.asm', name: 'sprite_mgr.asm', folder: 'engine', readOnly: true, content: spriteMgr },
  { id: 'eng-mux', path: 'engine/sprite_mux.asm', name: 'sprite_mux.asm', folder: 'engine', readOnly: true, content: spriteMux },
  { id: 'eng-inp', path: 'engine/input.asm', name: 'input.asm', folder: 'engine', readOnly: true, content: inputAsm },
  { id: 'eng-txt', path: 'engine/text.asm', name: 'text.asm', folder: 'engine', readOnly: true, content: textAsm },
  { id: 'eng-mth', path: 'engine/math.asm', name: 'math.asm', folder: 'engine', readOnly: true, content: mathAsm },
  { id: 'eng-tile', path: 'engine/tilemap.asm', name: 'tilemap.asm', folder: 'engine', readOnly: true, content: tilemapAsm },
  { id: 'eng-coll', path: 'engine/collision.asm', name: 'collision.asm', folder: 'engine', readOnly: true, content: collisionAsm },
  { id: 'eng-mus', path: 'engine/music_player.asm', name: 'music_player.asm', folder: 'engine', readOnly: true, content: musicPlayerAsm },
  { id: 'eng-rl', path: 'engine/raster_lanes.asm', name: 'raster_lanes.asm', folder: 'engine', readOnly: true, content: rasterLanesAsm },
  { id: 'eng-tce', path: 'engine/tile_collision_ext.asm', name: 'tile_collision_ext.asm', folder: 'engine', readOnly: true, content: tileCollisionExtAsm },
  { id: 'eng-pool', path: 'engine/object_pool.asm', name: 'object_pool.asm', folder: 'engine', readOnly: true, content: objectPoolAsm },
  { id: 'eng-pphys', path: 'engine/platformer_physics.asm', name: 'platformer_physics.asm', folder: 'engine', readOnly: true, content: platformerPhysicsAsm },
  { id: 'eng-pply', path: 'engine/platformer_player.asm', name: 'platformer_player.asm', folder: 'engine', readOnly: true, content: platformerPlayerAsm },
  { id: 'eng-api', path: 'engine/engine_api.inc', name: 'engine_api.inc', folder: 'engine', readOnly: true, content: engineApiInc },
  { id: 'eng-assert', path: 'engine/c64assert.inc', name: 'c64assert.inc', folder: 'engine', readOnly: true, content: c64AssertInc },
];

export const DOC_FILES: VirtualFile[] = [
  { id: 'doc-start', path: 'docs/getting_started.md', name: 'getting_started.md', folder: 'docs', readOnly: true, content: gettingStartedMd },
  { id: 'doc-api', path: 'docs/api_reference.md', name: 'api_reference.md', folder: 'docs', readOnly: true, content: apiReferenceMd },
  { id: 'doc-mem', path: 'docs/memory_map.md', name: 'memory_map.md', folder: 'docs', readOnly: true, content: memoryMapMd },
  { id: 'doc-gfx', path: 'docs/SPEC_ASSET_GRAFICI.md', name: 'SPEC_ASSET_GRAFICI.md', folder: 'docs', readOnly: true, content: specAssetGraficiMd },
];

export const BUILTIN_PROJECTS: GameProject[] = [
  {
    id: 'space-invaders',
    slug: 'space-invaders',
    prefix: 'si',
    title: 'Space Invaders',
    description: 'Gioco completo rifattorizzato da alby69/c64-space-invaders sulle API di C64GameEngine.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'COMMODORE 64 SPACE INVADERS',
    titleLine2: 'PRESS FIRE OR SPACE TO START',
    isBuiltIn: true,
    files: [
      { id: 'si-main', path: 'games/space-invaders/si_main.asm', name: 'si_main.asm', folder: 'game', content: siMain },
      { id: 'si-cfg', path: 'games/space-invaders/si_config.inc', name: 'si_config.inc', folder: 'game', content: siConfig },
      { id: 'si-ply', path: 'games/space-invaders/si_player.asm', name: 'si_player.asm', folder: 'game', content: siPlayer },
      { id: 'si-inv', path: 'games/space-invaders/si_invaders.asm', name: 'si_invaders.asm', folder: 'game', content: siInvaders },
      { id: 'si-hud', path: 'games/space-invaders/si_hud.asm', name: 'si_hud.asm', folder: 'game', content: siHud },
      { id: 'si-spr', path: 'games/space-invaders/si_sprites.asm', name: 'si_sprites.asm', folder: 'game', content: siSprites },
    ],
  },
  {
    id: 'asteroids',
    slug: 'asteroids',
    prefix: 'ast',
    title: 'Asteroidi',
    description: 'Arcade 360° con multiplexer raster da 24 sprite virtuali, fisica 10.6, iperspazio e UFO.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'ASTEROIDI',
    titleLine2: 'PREMI FUOCO PER GIOCARE',
    isBuiltIn: true,
    files: [
      { id: 'ast-main', path: 'games/asteroids/ast_main.asm', name: 'ast_main.asm', folder: 'game', content: astMain },
      { id: 'ast-cfg', path: 'games/asteroids/ast_config.inc', name: 'ast_config.inc', folder: 'game', content: astConfig },
      { id: 'ast-ply', path: 'games/asteroids/ast_player.asm', name: 'ast_player.asm', folder: 'game', content: astPlayer },
      { id: 'ast-wld', path: 'games/asteroids/ast_world.asm', name: 'ast_world.asm', folder: 'game', content: astWorld },
      { id: 'ast-hud', path: 'games/asteroids/ast_hud.asm', name: 'ast_hud.asm', folder: 'game', content: astHud },
      { id: 'ast-spr', path: 'games/asteroids/ast_sprites.asm', name: 'ast_sprites.asm', folder: 'game', content: astSprites },
    ],
  },
  {
    id: 'frog',
    slug: 'frog',
    prefix: 'frog',
    title: 'Frog',
    description: 'Arcade stile Frogger con 11 bande raster per corsia, charset multicolore $3000 e schermate tilemap.',
    borderColor: 0,
    bgColor: 0,
    textColor: 7,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'C 6 4   F R O G',
    titleLine2: 'PREMI FUOCO O SPAZIO',
    isBuiltIn: true,
    files: [
      { id: 'frog-main', path: 'games/frog/frog_main.asm', name: 'frog_main.asm', folder: 'game', content: frogMain },
      { id: 'frog-cfg', path: 'games/frog/frog_config.inc', name: 'frog_config.inc', folder: 'game', content: frogConfig },
      { id: 'frog-hud', path: 'games/frog/frog_hud.asm', name: 'frog_hud.asm', folder: 'game', content: frogHud },
      { id: 'frog-scr', path: 'games/frog/frog_screens.asm', name: 'frog_screens.asm', folder: 'game', content: frogScreens },
      { id: 'frog-chr', path: 'games/frog/frog_charset.asm', name: 'frog_charset.asm', folder: 'game', content: frogCharset },
      { id: 'frog-spr', path: 'games/frog/frog_sprites.asm', name: 'frog_sprites.asm', folder: 'game', content: frogSprites },
    ],
  },
  {
    id: 'f1',
    slug: 'f1',
    prefix: 'f1',
    title: 'F1 2026',
    description: 'Formula 1 in prospettiva con 24 circuiti, 11 scuderie, 22 piloti, semaforo, boost e classifica finale.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'FORMULA 1 2026 GRAND PRIX',
    titleLine2: 'PREMI FUOCO O SPAZIO PER CORRERE',
    isBuiltIn: true,
    files: [
      { id: 'f1-main', path: 'games/f1/f1_main.asm', name: 'f1_main.asm', folder: 'game', content: f1Main },
      { id: 'f1-cfg', path: 'games/f1/f1_config.inc', name: 'f1_config.inc', folder: 'game', content: f1Config },
      { id: 'f1-hud', path: 'games/f1/f1_hud.asm', name: 'f1_hud.asm', folder: 'game', content: f1Hud },
      { id: 'f1-tbl', path: 'games/f1/f1_tables.asm', name: 'f1_tables.asm', folder: 'game', content: f1Tables },
      { id: 'f1-scr', path: 'games/f1/f1_screens.asm', name: 'f1_screens.asm', folder: 'game', content: f1Screens },
      { id: 'f1-spr', path: 'games/f1/f1_sprites.asm', name: 'f1_sprites.asm', folder: 'game', content: f1Sprites },
    ],
  },
  {
    id: 'hello',
    slug: 'hello',
    prefix: 'hello',
    title: 'Hello World',
    description: 'Template minimale da 30 righe per iniziare un nuovo progetto con video e testo.',
    borderColor: 14,
    bgColor: 6,
    textColor: 14,
    usesSprites: false,
    usesSid: false,
    usesInput: false,
    titleLine1: 'CIAO DAL C64 GAME ENGINE',
    titleLine2: 'QUESTO GIOCO USA SOLO L ENGINE',
    isBuiltIn: true,
    files: [
      { id: 'hello-main', path: 'games/hello/hello_main.asm', name: 'hello_main.asm', folder: 'game', content: helloMain },
      { id: 'hello-cfg', path: 'games/hello/hello_config.inc', name: 'hello_config.inc', folder: 'game', content: helloConfig },
    ],
  },
  {
    id: 'caverne',
    slug: 'caverne',
    prefix: 'caverne',
    title: 'Caverne Perdute',
    description: 'Avventura a scorrimento in 3 livelli (grotta, ghiaccio, lava) con lupi, pipistrelli e idoli segreti.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'CAVERNE PERDUTE C64',
    titleLine2: 'PREMI SPAZIO PER INIZIARE',
    isBuiltIn: true,
    files: [
      { id: 'cav-main', path: 'games/caverne/caverne_main.asm', name: 'caverne_main.asm', folder: 'game', content: caverneMain },
      { id: 'cav-cfg', path: 'games/caverne/caverne_config.inc', name: 'caverne_config.inc', folder: 'game', content: caverneConfig },
      { id: 'cav-tbl', path: 'games/caverne/caverne_tables.asm', name: 'caverne_tables.asm', folder: 'game', content: caverneTables },
      { id: 'cav-scr', path: 'games/caverne/caverne_screens.asm', name: 'caverne_screens.asm', folder: 'game', content: caverneScreens },
      { id: 'cav-spr', path: 'games/caverne/caverne_sprites.asm', name: 'caverne_sprites.asm', folder: 'game', content: caverneSprites },
    ],
  },
  {
    id: 'donkey-kong',
    slug: 'donkey-kong',
    prefix: 'dk',
    title: 'Donkey Kong (25m)',
    description: 'Stage 1 (25m) su C64GameEngine: 24 sprite mux, mappa attributi secondaria, object pool barili/fiamme e platformer player.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'DONKEY KONG 25M',
    titleLine2: 'PREMI FUOCO O SPAZIO PER GIOCARE',
    isBuiltIn: true,
    files: [
      { id: 'dk-main', path: 'games/donkey-kong/dk_main.asm', name: 'dk_main.asm', folder: 'game', content: dkMain },
      { id: 'dk-cfg', path: 'games/donkey-kong/dk_config.inc', name: 'dk_config.inc', folder: 'game', content: dkConfig },
      { id: 'dk-hud', path: 'games/donkey-kong/dk_hud.asm', name: 'dk_hud.asm', folder: 'game', content: dkHud },
      { id: 'dk-scr', path: 'games/donkey-kong/dk_screens.asm', name: 'dk_screens.asm', folder: 'game', content: dkScreens },
      { id: 'dk-chr', path: 'games/donkey-kong/dk_charset.asm', name: 'dk_charset.asm', folder: 'game', content: dkCharset },
      { id: 'dk-spr', path: 'games/donkey-kong/dk_sprites.asm', name: 'dk_sprites.asm', folder: 'game', content: dkSprites },
    ],
  },
];

export interface EngineRoutine {
  module: string;
  name: string;
  params: string;
  effect: string;
  snippet: string;
}

export const ENGINE_API: EngineRoutine[] = [
  {
    module: 'vic_driver.asm',
    name: 'vic_init',
    params: '—',
    effect: 'Configura VIC-II, spegne gli sprite, pulisce Screen e Color RAM',
    snippet: '    jsr vic_init',
  },
  {
    module: 'vic_driver.asm',
    name: 'vic_set_border / vic_set_bg',
    params: 'A = colore (0–15)',
    effect: 'Imposta colore bordo ($D020) o sfondo ($D021)',
    snippet: '    lda #COLOR_BLACK\n    jsr vic_set_border\n    jsr vic_set_bg',
  },
  {
    module: 'vic_driver.asm',
    name: 'vic_wait_raster / enable_raster_irq',
    params: 'A = linea raster (0–255)',
    effect: 'Attende la linea raster o abilita interrupt raster VIC-II ($D01A)',
    snippet: '    jsr vic_wait_raster',
  },
  {
    module: 'sprite_mgr.asm',
    name: 'sprite_alloc',
    params: '—',
    effect: 'Restituisce in A uno slot libero (0–7) oppure $FF',
    snippet: '    jsr sprite_alloc\n    sta MY_SLOT',
  },
  {
    module: 'sprite_mgr.asm',
    name: 'sprite_set_frame / color',
    params: 'A = slot, X = blocco ($80+) o colore',
    effect: 'Imposta blocco dati ($2000/64 = $80) e colore dello sprite',
    snippet: '    lda MY_SLOT\n    ldx #$80\n    jsr sprite_set_frame\n    lda MY_SLOT\n    ldx #COLOR_LIGHTGREEN\n    jsr sprite_set_color',
  },
  {
    module: 'sprite_mgr.asm',
    name: 'sprite_move / enable',
    params: 'A = slot, X = x, Y = y',
    effect: 'Posiziona lo sprite e lo rende visibile',
    snippet: '    lda MY_SLOT\n    ldx #160\n    ldy #200\n    jsr sprite_move\n    lda MY_SLOT\n    jsr sprite_enable',
  },
  {
    module: 'sprite_mux.asm',
    name: 'mux_init / begin_frame / add_sprite / publish',
    params: 'A = blk, Y = col, ZP_TMP_X/HI, ZP_TMP_Y',
    effect: 'Multiplexer raster IRQ per fino a 24 sprite virtuali ordinati per Y ($C000)',
    snippet: '    jsr mux_begin_frame\n    lda #$80\n    ldy #COLOR_WHITE\n    jsr mux_add_sprite\n    jsr mux_publish',
  },
  {
    module: 'input.asm',
    name: 'input_read_joy_any / is_pressed',
    params: 'A = maschera JOY_*',
    effect: 'Legge porte 1 e 2 e verifica la pressione (A != 0 se premuto)',
    snippet: '    jsr input_read_joy_any\n    lda #JOY_LEFT\n    jsr input_is_pressed',
  },
  {
    module: 'input.asm',
    name: 'input_read_kbd / key_matrix',
    params: 'A = riga (0–7), X = maschera colonna',
    effect: 'Scansiona CIA 1 e interroga la matrice multi-tasto KBD_MATRIX',
    snippet: '    jsr input_read_kbd\n    lda #$01\n    ldx #$01\n    jsr input_key_matrix',
  },
  {
    module: 'text.asm',
    name: 'text_gotoxy / text_print',
    params: 'A = riga (0–24), X = col (0–39) | A/X = ptr >/<',
    effect: 'Posiziona cursore e stampa stringa !scr terminata da 0',
    snippet: '    lda #10\n    ldx #8\n    jsr text_gotoxy\n    lda #>my_str\n    ldx #<my_str\n    jsr text_print',
  },
  {
    module: 'sid_driver.asm',
    name: 'sid_play_sfx / sid_tick',
    params: 'A = SID_SFX_* (0..7)',
    effect: 'Avvia 8 preset audio (laser, explosion, ufo, blip, thrust, hyperspace, beat)',
    snippet: '    lda #SID_SFX_LASER\n    jsr sid_play_sfx',
  },
  {
    module: 'math.asm',
    name: 'math_rand / math_clamp / dir32_x / dir32_y',
    params: 'A = angolo (0–31) o val',
    effect: 'Xorshift 8-bit, clamp, math_abs16 e vettori unitari 32 angoli (scala 12)',
    snippet: '    jsr math_rand\n    lda MY_ANGLE\n    jsr math_dir32_x',
  },
  {
    module: 'vic_driver.asm',
    name: 'vic_set_scroll_x / y / borders / charset_3000',
    params: 'A = 0–7 (fine) o 0/1 (38/40 col)',
    effect: 'Scrolling hardware 8-direzioni ($D016/$D011), UDG $3000 e BG multicolore',
    snippet: '    lda #$04\n    jsr vic_set_scroll_x\n    jsr vic_set_charset_3000',
  },
  {
    module: 'sprite_mgr.asm',
    name: 'sprite_set_mcolor / mcol_palette',
    params: 'A = slot (0–7), X = 0/1 | A/X = MCOL0/1',
    effect: 'Attiva sprite multicolore 12x21 ($D01C) e imposta colori comuni $D025/$D026',
    snippet: '    lda #COLOR_LIGHTGREY\n    ldx #COLOR_RED\n    jsr sprite_set_mcol_palette\n    lda #$00\n    ldx #$01\n    jsr sprite_set_mcolor',
  },
  {
    module: 'tilemap.asm',
    name: 'tilemap_draw_screen / unpack_rle / render_grid',
    params: 'ZP_SRC / ZP_DST (!ifdef ENGINE_USE_TILEMAP)',
    effect: 'Decomprime mappe RLE e copia schermate 40x25 in Screen/Color RAM',
    snippet: '    jsr tilemap_unpack_rle\n    jsr tilemap_draw_screen',
  },
  {
    module: 'collision.asm',
    name: 'coll_poll_hw / check_aabb / check_toroidal',
    params: 'A = halfW/raggio, X = halfH (!ifdef ENGINE_USE_COLLISION)',
    effect: 'Latch sicuro $D01E/$D01F e test hitbox rettangolare / toroidale',
    snippet: '    jsr coll_poll_hw\n    lda #12\n    ldx #12\n    jsr coll_check_aabb',
  },
  {
    module: 'music_player.asm',
    name: 'mus_init / mus_start / mus_tick',
    params: 'A = velocita, X/Y = ptr (!ifdef ENGINE_USE_MUSIC)',
    effect: 'Sequenziatore pattern 50 Hz su Voce 2 SID lasciando Voci 0–1 agli SFX',
    snippet: '    lda #$06\n    ldx #<my_track\n    ldy #>my_track\n    jsr mus_init\n    jsr mus_start',
  },
  {
    module: 'raster_lanes.asm',
    name: 'raster_lanes_setup / init / set_scroll / wait_frame',
    params: 'ZP_SRC/DST = tabelle, A = bande, X = scroll (!ifdef ENGINE_USE_RASTER_LANES)',
    effect: 'IRQ split multi-banda per scrolling fine $D016 indipendente su ogni corsia',
    snippet: '    lda #11\n    ldx #$10\n    jsr raster_lanes_setup\n    jsr raster_lanes_init',
  },
  {
    module: 'vic_driver.asm',
    name: 'vic_detect_tv_system / vic_get_tv_fps',
    params: '— -> A = 0 PAL / 1 NTSC o 50 / 60 Hz',
    effect: 'Rileva standard video hardware ($036A-$036B) per timer indipendenti da PAL/NTSC',
    snippet: '    jsr vic_get_tv_fps\n    sta GAME_FPS',
  },
  {
    module: 'sprite_mgr.asm',
    name: 'sprite_set_expand',
    params: 'A = slot, X = expandX (0/1), Y = expandY (0/1)',
    effect: 'Attiva/disattiva espansione 2x orizzontale ($D01D) e verticale ($D017)',
    snippet: '    lda #$00\n    ldx #$01\n    ldy #$01\n    jsr sprite_set_expand',
  },
  {
    module: 'tilemap.asm',
    name: 'tilemap_copy_color_row / fill_rows / fill_color_slice',
    params: 'A = riga, ZP_SRC = buf, ZP_ARG = colore',
    effect: 'Copia veloce strisce 40B in Color RAM, riempie bande multi-riga o fette parziali',
    snippet: '    lda #9\n    jsr tilemap_copy_color_row',
  },
  {
    module: 'sid_driver.asm',
    name: 'sid_set_pulse / sid_set_filter',
    params: 'A = voce/modo ($D415-$D418), X/Y = pulse 12-bit o cutoff/res',
    effect: 'Imposta duty-cycle quadra ($D402/$D403) e filtro risonante multimodo SID',
    snippet: '    lda #$10\n    ldx #$80\n    ldy #$43\n    jsr sid_set_filter',
  },
  {
    module: 'music_player.asm',
    name: 'mus3_init / mus3_set_voice / mus3_start / mus3_tick',
    params: 'A = voce/vel, X/Y = ptr pattern (!ifdef ENGINE_USE_MUSIC)',
    effect: 'Sequenziatore polifonico a 3 voci indipendenti + filtro 50 Hz',
    snippet: '    lda #$06\n    jsr mus3_init\n    jsr mus3_start',
  },
  {
    module: 'math.asm',
    name: 'math_mul8_signed / text_print_dec2',
    params: 'A = signed8, X = unsigned8 | A = 0..99',
    effect: 'Moltiplicazione 8x8 con segno complemento a 2 e stampa decimale 2 cifre',
    snippet: '    jsr math_mul8_signed\n    lda #42\n    jsr text_print_dec2',
  },
  {
    module: 'tile_collision_ext.asm',
    name: 'tcoll_set_map / check_tile_below / check_tile_ladder / check_aabb_pool',
    params: 'ZP_SRC = attr 40x25, ZP_TMP_X/HI, ZP_TMP_Y (!ifdef ENGINE_USE_TILE_COLLISION_EXT)',
    effect: 'Mappa attributi secondaria 40x25 ($00-$03: vuoto/solido/scala/scala rotta), sonda piedi e AABB vs pool',
    snippet: '    lda #<my_attr_map\n    sta ZP_SRC\n    lda #>my_attr_map\n    sta ZP_SRC + 1\n    jsr tcoll_set_map',
  },
  {
    module: 'object_pool.asm',
    name: 'pool_init / pool_spawn / pool_despawn / pool_update_all / pool_draw_all',
    params: 'A = cap/blk, Y = col, ZP_TMP_X/HI/Y, ZP_ARG/2 (!ifdef ENGINE_USE_OBJECT_POOL)',
    effect: 'Pool SoA fino a 16 entita dinamiche ($C140-$C1DF) con callback custom e invio automatico a sprite_mux',
    snippet: '    lda #10\n    jsr pool_init\n    lda #<my_updater\n    ldx #>my_updater\n    jsr pool_set_updater',
  },
  {
    module: 'platformer_physics.asm',
    name: 'pphys_init / apply_gravity / step_pool_entity / try_ladder_down',
    params: 'X = slot pool, A = vy (!ifdef ENGINE_USE_PLATFORMER_PHYSICS)',
    effect: 'Gravita terminale, pendenze a gradini (stepped tiles 1-2 px) e discesa probabilistica su scale normali',
    snippet: '    jsr pphys_init\n    jsr pphys_step_pool_entity',
  },
  {
    module: 'platformer_player.asm',
    name: 'pply_init / pply_update / pply_draw',
    params: 'ZP_TMP_X/HI/Y, A = base blk, X = col, Y = slot/$FF (!ifdef ENGINE_USE_PLATFORMER_PLAYER)',
    effect: 'FSM giocatore IDLE/WALK/CLIMB/JUMP con salto parabolico, aggancio scale e animazione automatica',
    snippet: '    jsr pply_init\n    jsr pply_update\n    jsr pply_draw',
  },
];

export interface MemoryRegion {
  range: string;
  owner: 'Engine' | 'Gioco' | 'Hardware' | 'Sistema';
  purpose: string;
  notes: string;
}

export const MEMORY_MAP: MemoryRegion[] = [
  { range: '$0002 – $001F', owner: 'Engine', purpose: 'Zero Page Engine', notes: 'Puntatori ZP_PTR, ZP_SRC, ZP_DST e temporanei condivisi' },
  { range: '$0020 – $007F', owner: 'Gioco', purpose: 'Zero Page Gioco', notes: '96 byte liberi per stato, coordinate, vite, punteggio' },
  { range: '$0300 – $03A7', owner: 'Engine', purpose: 'Variabili Engine v4', notes: 'VIC/scroll/sprite, IRQ $0314, KBD_MATRIX, collision, raster_lanes, PAL/NTSC ($036A), mus3 ($036C–$0381), tcoll/pool/platformer ($0382–$03A7)' },
  { range: '$0400 – $07E7', owner: 'Engine', purpose: 'Screen RAM (40x25)', notes: '1000 byte gestiti da vic_driver.asm e text.asm' },
  { range: '$07F8 – $07FF', owner: 'Engine', purpose: 'Sprite Pointers', notes: '8 puntatori ai blocchi grafici (blocco = indirizzo / 64)' },
  { range: '$0801 – $0812', owner: 'Gioco', purpose: 'Stub BASIC + Trampolino', notes: '10 SYS 2064 + JMP entry point del gioco' },
  { range: '$0813 – $1FFF', owner: 'Engine', purpose: 'Codice Libreria', notes: 'Moduli inclusi via engine.asm (mux, tilemap, raster_lanes, pool, platformer se !ifdef)' },
  { range: '$2000 – $2FFF', owner: 'Gioco', purpose: 'Dati Grafici Sprite', notes: 'Blocchi da 64 byte ($80 = $2000; 44 blocchi Asteroidi, 22 blocchi Donkey Kong, 5 blocchi F1)' },
  { range: '$3000 – $9FFF', owner: 'Gioco', purpose: 'Charset $3000, Codice & LUT $8000', notes: 'UDG $3000 (Frog, Donkey Kong), tabelle/HUD, LUT strada F1 $8000–$9067' },
  { range: '$C000 – $C1DF', owner: 'Engine', purpose: 'Buffer MUX, Lanes & Object Pool', notes: '$C000-$C10D Sprite MUX (24 virt.); $C110-$C13F Raster Lanes; $C140-$C1DF Object Pool (16 slot SoA)' },
  { range: '$C200 – $C828', owner: 'Gioco', purpose: 'Array Entita Estese', notes: 'Asteroidi, anelli corsie Frog o 22 vetture F1 ($C200–$C5DF)' },
  { range: '$D000 – $D02E', owner: 'Hardware', purpose: 'Registri VIC-II', notes: 'Coordinate sprite, raster $D012, colori bordo/sfondo' },
  { range: '$D400 – $D41C', owner: 'Hardware', purpose: 'Registri SID', notes: '3 voci audio, forme d’onda, ADSR, filtro $D415–$D418' },
  { range: '$D800 – $DBE7', owner: 'Hardware', purpose: 'Color RAM', notes: 'Colore individuale di ciascuna cella testo 40x25' },
  { range: '$DC00 – $DC0F', owner: 'Hardware', purpose: 'CIA 1', notes: 'Porte joystick 1/2 e matrice scansione tastiera' },
];

export const REFACTORING_MAPPING = [
  {
    original: 'constants.inc',
    target: 'engine/c64hw.inc + <game>_config.inc',
    summary: 'Separazione netta tra registri hardware C64 ($D000-$DC0F) e variabili/costanti del singolo gioco.',
  },
  {
    original: 'vic.asm',
    target: 'engine/vic_driver.asm',
    summary: 'Driver video generico con init schermo, colori configurabili, raster sync e IRQ raster.',
  },
  {
    original: 'sid.asm',
    target: 'engine/sid_driver.asm',
    summary: 'Le 3 voci diventano risorse indipendenti (set_wave, set_adsr, play_note, play_sfx, sid_tick).',
  },
  {
    original: 'sprites.asm',
    target: 'engine/sprite_mgr.asm + sprite_mux.asm',
    summary: 'Allocazione 8 sprite hardware e multiplexer raster 24 sprite; nel gioco restano solo i bitmap 24x21.',
  },
  {
    original: 'player.asm',
    target: 'engine/input.asm + <game>_player.asm',
    summary: 'Gestione CIA 1, matrice multi-tasto KBD_MATRIX, anti-crosstalk joystick e debounce nell’engine.',
  },
  {
    original: 'hud.asm',
    target: 'engine/text.asm + <game>_hud.asm',
    summary: 'Calcolo cursore 16-bit e stampa PETSCII/BCD nell’engine; stringhe e punteggio nel gioco.',
  },
  {
    original: 'main.asm',
    target: '<game>_main.asm',
    summary: 'Macchina a stati, collisioni e loop di gioco che invocano solo le API dell’engine.',
  },
];

export const SI_SPRITES_RAW = siSprites;
export const AST_SPRITES_RAW = astSprites;
export const FROG_SPRITES_RAW = frogSprites;
export const F1_SPRITES_RAW = f1Sprites;
export const F1_SCREENS_RAW = f1Screens;
export const DK_SPRITES_RAW = dkSprites;

