import { GameProject, VirtualFile } from '../core/c64Types';

// --- Engine 6502 (24 moduli e header in /engine) ---
import engBoot from '../../engine/boot.asm?raw';
import engC64Assert from '../../engine/c64assert.inc?raw';
import engC64Hw from '../../engine/c64hw.inc?raw';
import engCollision from '../../engine/collision.asm?raw';
import engEngine from '../../engine/engine.asm?raw';
import engEngineApi from '../../engine/engine_api.inc?raw';
import engEngineDeps from '../../engine/engine_deps.inc?raw';
import engGridUtils from '../../engine/grid_utils.asm?raw';
import engInput from '../../engine/input.asm?raw';
import engIrq from '../../engine/irq.asm?raw';
import engMacros from '../../engine/macros.inc?raw';
import engMath from '../../engine/math.asm?raw';
import engMusicPlayer from '../../engine/music_player.asm?raw';
import engObjectPool from '../../engine/object_pool.asm?raw';
import engPlatformerPhysics from '../../engine/platformer_physics.asm?raw';
import engPlatformerPlayer from '../../engine/platformer_player.asm?raw';
import engRasterLanes from '../../engine/raster_lanes.asm?raw';
import engSidDriver from '../../engine/sid_driver.asm?raw';
import engSpriteMgr from '../../engine/sprite_mgr.asm?raw';
import engSpriteMux from '../../engine/sprite_mux.asm?raw';
import engText from '../../engine/text.asm?raw';
import engTileCollisionExt from '../../engine/tile_collision_ext.asm?raw';
import engTilemap from '../../engine/tilemap.asm?raw';
import engVicDriver from '../../engine/vic_driver.asm?raw';

// --- Space Invaders ---
import siConfig from '../../games/space-invaders/si_config.inc?raw';
import siMain from '../../games/space-invaders/si_main.asm?raw';
import siHud from '../../games/space-invaders/si_hud.asm?raw';
import siPlayer from '../../games/space-invaders/si_player.asm?raw';
import siInvaders from '../../games/space-invaders/si_invaders.asm?raw';
import siSprites from '../../games/space-invaders/si_sprites.asm?raw';

// --- Asteroids ---
import astConfig from '../../games/asteroids/ast_config.inc?raw';
import astMain from '../../games/asteroids/ast_main.asm?raw';
import astHud from '../../games/asteroids/ast_hud.asm?raw';
import astPlayer from '../../games/asteroids/ast_player.asm?raw';
import astSprites from '../../games/asteroids/ast_sprites.asm?raw';
import astWorld from '../../games/asteroids/ast_world.asm?raw';

// --- Donkey Kong ---
import dkConfig from '../../games/donkey-kong/dk_config.inc?raw';
import dkMain from '../../games/donkey-kong/dk_main.asm?raw';
import dkCharset from '../../games/donkey-kong/dk_charset.asm?raw';
import dkHud from '../../games/donkey-kong/dk_hud.asm?raw';
import dkScreens from '../../games/donkey-kong/dk_screens.asm?raw';
import dkSprites from '../../games/donkey-kong/dk_sprites.asm?raw';

// --- F1 ---
import f1Config from '../../games/f1/f1_config.inc?raw';
import f1Main from '../../games/f1/f1_main.asm?raw';
import f1Hud from '../../games/f1/f1_hud.asm?raw';
import f1Screens from '../../games/f1/f1_screens.asm?raw';
import f1Sprites from '../../games/f1/f1_sprites.asm?raw';
import f1Tables from '../../games/f1/f1_tables.asm?raw';

// --- Frog ---
import frogConfig from '../../games/frog/frog_config.inc?raw';
import frogMain from '../../games/frog/frog_main.asm?raw';
import frogCharset from '../../games/frog/frog_charset.asm?raw';
import frogHud from '../../games/frog/frog_hud.asm?raw';
import frogScreens from '../../games/frog/frog_screens.asm?raw';
import frogSprites from '../../games/frog/frog_sprites.asm?raw';

// --- Caverne ---
import caverneConfig from '../../games/caverne/caverne_config.inc?raw';
import caverneMain from '../../games/caverne/caverne_main.asm?raw';
import caverneScreens from '../../games/caverne/caverne_screens.asm?raw';
import caverneSprites from '../../games/caverne/caverne_sprites.asm?raw';
import caverneTables from '../../games/caverne/caverne_tables.asm?raw';

// --- Pipe Mania ---
import pipeConfig from '../../games/pipe-mania/pipe_config.inc?raw';
import pipeMain from '../../games/pipe-mania/pipe_main.asm?raw';

// --- Hello ---
import helloConfig from '../../games/hello/hello_config.inc?raw';
import helloMain from '../../games/hello/hello_main.asm?raw';

function vf(id: string, path: string, folder: 'engine' | 'game', content: string): VirtualFile {
  const name = path.split('/').pop() || path;
  return {
    id,
    path,
    name,
    folder,
    readOnly: folder === 'engine',
    content,
  };
}

export const ENGINE_FILES: VirtualFile[] = [
  vf('eng-c64hw', 'engine/c64hw.inc', 'engine', engC64Hw),
  vf('eng-macros', 'engine/macros.inc', 'engine', engMacros),
  vf('eng-c64assert', 'engine/c64assert.inc', 'engine', engC64Assert),
  vf('eng-api', 'engine/engine_api.inc', 'engine', engEngineApi),
  vf('eng-deps', 'engine/engine_deps.inc', 'engine', engEngineDeps),
  vf('eng-engine', 'engine/engine.asm', 'engine', engEngine),
  vf('eng-boot', 'engine/boot.asm', 'engine', engBoot),
  vf('eng-vic', 'engine/vic_driver.asm', 'engine', engVicDriver),
  vf('eng-sid', 'engine/sid_driver.asm', 'engine', engSidDriver),
  vf('eng-spr-mgr', 'engine/sprite_mgr.asm', 'engine', engSpriteMgr),
  vf('eng-spr-mux', 'engine/sprite_mux.asm', 'engine', engSpriteMux),
  vf('eng-input', 'engine/input.asm', 'engine', engInput),
  vf('eng-irq', 'engine/irq.asm', 'engine', engIrq),
  vf('eng-text', 'engine/text.asm', 'engine', engText),
  vf('eng-math', 'engine/math.asm', 'engine', engMath),
  vf('eng-tilemap', 'engine/tilemap.asm', 'engine', engTilemap),
  vf('eng-collision', 'engine/collision.asm', 'engine', engCollision),
  vf('eng-tile-ext', 'engine/tile_collision_ext.asm', 'engine', engTileCollisionExt),
  vf('eng-music', 'engine/music_player.asm', 'engine', engMusicPlayer),
  vf('eng-raster', 'engine/raster_lanes.asm', 'engine', engRasterLanes),
  vf('eng-pool', 'engine/object_pool.asm', 'engine', engObjectPool),
  vf('eng-plat-phys', 'engine/platformer_physics.asm', 'engine', engPlatformerPhysics),
  vf('eng-plat-play', 'engine/platformer_player.asm', 'engine', engPlatformerPlayer),
  vf('eng-grid', 'engine/grid_utils.asm', 'engine', engGridUtils),
];

export const BUILTIN_GAMES: GameProject[] = [
  {
    id: 'builtin-space-invaders',
    slug: 'space-invaders',
    prefix: 'si',
    title: 'Space Invaders 64',
    description: 'Sparatutto fisso stile arcade con cannone laser, scudi, alieni ed effetti SID.',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'SPACE INVADERS 64',
    titleLine2: 'DIFENDI LA TERRA',
    isBuiltIn: true,
    files: [
      vf('si-cfg', 'games/space-invaders/si_config.inc', 'game', siConfig),
      vf('si-main', 'games/space-invaders/si_main.asm', 'game', siMain),
      vf('si-hud', 'games/space-invaders/si_hud.asm', 'game', siHud),
      vf('si-player', 'games/space-invaders/si_player.asm', 'game', siPlayer),
      vf('si-inv', 'games/space-invaders/si_invaders.asm', 'game', siInvaders),
      vf('si-spr', 'games/space-invaders/si_sprites.asm', 'game', siSprites),
    ],
  },
  {
    id: 'builtin-asteroids',
    slug: 'asteroids',
    prefix: 'ast',
    title: 'Asteroids 64',
    description: 'Navicella spaziale con spinta, fuoco laser e fascia di asteroidi.',
    borderColor: 0,
    bgColor: 0,
    textColor: 3,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'ASTEROIDS 64',
    titleLine2: 'SPARA E SCHIVA GLI ASTEROIDI',
    isBuiltIn: true,
    files: [
      vf('ast-cfg', 'games/asteroids/ast_config.inc', 'game', astConfig),
      vf('ast-main', 'games/asteroids/ast_main.asm', 'game', astMain),
      vf('ast-hud', 'games/asteroids/ast_hud.asm', 'game', astHud),
      vf('ast-player', 'games/asteroids/ast_player.asm', 'game', astPlayer),
      vf('ast-spr', 'games/asteroids/ast_sprites.asm', 'game', astSprites),
      vf('ast-world', 'games/asteroids/ast_world.asm', 'game', astWorld),
    ],
  },
  {
    id: 'builtin-donkey-kong',
    slug: 'donkey-kong',
    prefix: 'dk',
    title: 'Donkey Kong 25m',
    description: 'Platformer a schermata fissa con scale, charset custom e barili rotolanti.',
    borderColor: 0,
    bgColor: 0,
    textColor: 2,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'KONG 25M',
    titleLine2: 'PREMI FIRE PER SALTARE',
    isBuiltIn: true,
    files: [
      vf('dk-cfg', 'games/donkey-kong/dk_config.inc', 'game', dkConfig),
      vf('dk-main', 'games/donkey-kong/dk_main.asm', 'game', dkMain),
      vf('dk-chr', 'games/donkey-kong/dk_charset.asm', 'game', dkCharset),
      vf('dk-hud', 'games/donkey-kong/dk_hud.asm', 'game', dkHud),
      vf('dk-scr', 'games/donkey-kong/dk_screens.asm', 'game', dkScreens),
      vf('dk-spr', 'games/donkey-kong/dk_sprites.asm', 'game', dkSprites),
    ],
  },
  {
    id: 'builtin-f1',
    slug: 'f1',
    prefix: 'f1',
    title: 'F1 Grand Prix 64',
    description: 'Corsa automobilistica verticale con pista scrollabile e sorpassi.',
    borderColor: 0,
    bgColor: 11,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'F1 GRAND PRIX 64',
    titleLine2: 'SCHIVA LE AUTO IN PISTA',
    isBuiltIn: true,
    files: [
      vf('f1-cfg', 'games/f1/f1_config.inc', 'game', f1Config),
      vf('f1-main', 'games/f1/f1_main.asm', 'game', f1Main),
      vf('f1-hud', 'games/f1/f1_hud.asm', 'game', f1Hud),
      vf('f1-scr', 'games/f1/f1_screens.asm', 'game', f1Screens),
      vf('f1-spr', 'games/f1/f1_sprites.asm', 'game', f1Sprites),
      vf('f1-tbl', 'games/f1/f1_tables.asm', 'game', f1Tables),
    ],
  },
  {
    id: 'builtin-frog',
    slug: 'frog',
    prefix: 'frog',
    title: 'Frogger 64',
    description: 'Attraversamento corsie di traffico e fiume con charset personalizzato.',
    borderColor: 0,
    bgColor: 0,
    textColor: 13,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'FROGGER 64',
    titleLine2: 'ATTRAVERSA STRADA E FIUME',
    isBuiltIn: true,
    files: [
      vf('frog-cfg', 'games/frog/frog_config.inc', 'game', frogConfig),
      vf('frog-main', 'games/frog/frog_main.asm', 'game', frogMain),
      vf('frog-chr', 'games/frog/frog_charset.asm', 'game', frogCharset),
      vf('frog-hud', 'games/frog/frog_hud.asm', 'game', frogHud),
      vf('frog-scr', 'games/frog/frog_screens.asm', 'game', frogScreens),
      vf('frog-spr', 'games/frog/frog_sprites.asm', 'game', frogSprites),
    ],
  },
  {
    id: 'builtin-caverne',
    slug: 'caverne',
    prefix: 'caverne',
    title: 'Le Caverne del C64',
    description: 'Labirinto sotterraneo a celle 40×25 con gemme, trappole e nemici.',
    borderColor: 0,
    bgColor: 0,
    textColor: 7,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'LE CAVERNE DEL C64',
    titleLine2: 'RACCOGLI TUTTE LE GEMME',
    isBuiltIn: true,
    files: [
      vf('cav-cfg', 'games/caverne/caverne_config.inc', 'game', caverneConfig),
      vf('cav-main', 'games/caverne/caverne_main.asm', 'game', caverneMain),
      vf('cav-scr', 'games/caverne/caverne_screens.asm', 'game', caverneScreens),
      vf('cav-spr', 'games/caverne/caverne_sprites.asm', 'game', caverneSprites),
      vf('cav-tbl', 'games/caverne/caverne_tables.asm', 'game', caverneTables),
    ],
  },
  {
    id: 'builtin-pipe-mania',
    slug: 'pipe-mania',
    prefix: 'pipe',
    title: 'Pipe Mania C64',
    description: 'Puzzle game con griglia idraulica a flusso temporizzato.',
    borderColor: 0,
    bgColor: 0,
    textColor: 14,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: 'PIPE MANIA C64',
    titleLine2: "DEVIA L'ACQUA VERSO L'USCITA",
    isBuiltIn: true,
    files: [
      vf('pipe-cfg', 'games/pipe-mania/pipe_config.inc', 'game', pipeConfig),
      vf('pipe-main', 'games/pipe-mania/pipe_main.asm', 'game', pipeMain),
    ],
  },
  {
    id: 'builtin-hello',
    slug: 'hello',
    prefix: 'hello',
    title: 'Hello C64',
    description: 'Template didattico minimale C64 con schermo pulito e testo VIC-II.',
    borderColor: 14,
    bgColor: 6,
    textColor: 1,
    usesSprites: false,
    usesSid: false,
    usesInput: true,
    titleLine1: 'HELLO COMMODORE 64',
    titleLine2: 'PREMI UN TASTO',
    isBuiltIn: true,
    files: [
      vf('hel-cfg', 'games/hello/hello_config.inc', 'game', helloConfig),
      vf('hel-main', 'games/hello/hello_main.asm', 'game', helloMain),
    ],
  },
];
