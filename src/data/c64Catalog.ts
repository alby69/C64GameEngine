import c64hw from '../../engine/c64hw.inc?raw';
import engineAsm from '../../engine/engine.asm?raw';
import vicDriver from '../../engine/vic_driver.asm?raw';
import sidDriver from '../../engine/sid_driver.asm?raw';
import spriteMgr from '../../engine/sprite_mgr.asm?raw';
import inputAsm from '../../engine/input.asm?raw';
import textAsm from '../../engine/text.asm?raw';
import mathAsm from '../../engine/math.asm?raw';

import siConfig from '../../games/space-invaders/si_config.inc?raw';
import siMain from '../../games/space-invaders/si_main.asm?raw';
import siPlayer from '../../games/space-invaders/si_player.asm?raw';
import siInvaders from '../../games/space-invaders/si_invaders.asm?raw';
import siHud from '../../games/space-invaders/si_hud.asm?raw';
import siSprites from '../../games/space-invaders/si_sprites.asm?raw';

import helloConfig from '../../games/hello/hello_config.inc?raw';
import helloMain from '../../games/hello/hello_main.asm?raw';

import apiReferenceMd from '../../docs/api_reference.md?raw';
import gettingStartedMd from '../../docs/getting_started.md?raw';
import memoryMapMd from '../../docs/memory_map.md?raw';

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
  { id: 'eng-inp', path: 'engine/input.asm', name: 'input.asm', folder: 'engine', readOnly: true, content: inputAsm },
  { id: 'eng-txt', path: 'engine/text.asm', name: 'text.asm', folder: 'engine', readOnly: true, content: textAsm },
  { id: 'eng-mth', path: 'engine/math.asm', name: 'math.asm', folder: 'engine', readOnly: true, content: mathAsm },
];

export const DOC_FILES: VirtualFile[] = [
  { id: 'doc-start', path: 'docs/getting_started.md', name: 'getting_started.md', folder: 'docs', readOnly: true, content: gettingStartedMd },
  { id: 'doc-api', path: 'docs/api_reference.md', name: 'api_reference.md', folder: 'docs', readOnly: true, content: apiReferenceMd },
  { id: 'doc-mem', path: 'docs/memory_map.md', name: 'memory_map.md', folder: 'docs', readOnly: true, content: memoryMapMd },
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
    name: 'vic_wait_raster',
    params: '—',
    effect: 'Attende la linea raster configurata (1 chiamata per frame)',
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
    module: 'input.asm',
    name: 'input_read_joy_any / is_pressed',
    params: 'A = maschera JOY_*',
    effect: 'Legge porte 1 e 2 e verifica la pressione (A != 0 se premuto)',
    snippet: '    jsr input_read_joy_any\n    lda #JOY_LEFT\n    jsr input_is_pressed',
  },
  {
    module: 'input.asm',
    name: 'input_read_kbd',
    params: '—',
    effect: 'Scansiona matrice CIA 1 evitando cross-talk joystick, A = ASCII/PETSCII',
    snippet: '    jsr input_read_kbd',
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
    params: 'A = SID_SFX_*',
    effect: 'Avvia effetto sonoro su una voce e lo aggiorna ogni frame',
    snippet: '    lda #SID_SFX_LASER\n    jsr sid_play_sfx',
  },
  {
    module: 'math.asm',
    name: 'math_rand / math_clamp',
    params: 'A = val, X = min, Y = max',
    effect: 'Generatore xorshift 8-bit deterministico e clamp intervallo',
    snippet: '    jsr math_rand',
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
  { range: '$0300 – $034B', owner: 'Engine', purpose: 'Variabili Engine', notes: 'Stato VIC, tabelle sprite, input CIA, inviluppi SID' },
  { range: '$0400 – $07E7', owner: 'Engine', purpose: 'Screen RAM (40x25)', notes: '1000 byte gestiti da vic_driver.asm e text.asm' },
  { range: '$07F8 – $07FF', owner: 'Engine', purpose: 'Sprite Pointers', notes: '8 puntatori ai blocchi grafici (blocco = indirizzo / 64)' },
  { range: '$0801 – $0812', owner: 'Gioco', purpose: 'Stub BASIC + Trampolino', notes: '10 SYS 2064 + JMP entry point del gioco' },
  { range: '$0813 – $17FF', owner: 'Engine', purpose: 'Codice Libreria', notes: 'Tutti i moduli inclusi tramite !src "engine.asm"' },
  { range: '$1800 – $1FFF', owner: 'Gioco', purpose: 'Codice Gioco', notes: 'Game loop, stato, logica nemici/giocatore, HUD' },
  { range: '$2000 – $2FFF', owner: 'Gioco', purpose: 'Dati Grafici Sprite', notes: 'Blocchi da 64 byte ($80 = $2000, $81 = $2040, ...)' },
  { range: '$D000 – $D02E', owner: 'Hardware', purpose: 'Registri VIC-II', notes: 'Coordinate sprite, raster $D012, colori bordo/sfondo' },
  { range: '$D400 – $D41C', owner: 'Hardware', purpose: 'Registri SID', notes: '3 voci audio, forme d’onda, inviluppi ADSR, volume' },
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
    summary: 'Driver video generico con init schermo, colori configurabili e sincronizzazione raster.',
  },
  {
    original: 'sid.asm',
    target: 'engine/sid_driver.asm',
    summary: 'Le 3 voci diventano risorse indipendenti (set_wave, set_adsr, play_note, play_sfx, sid_tick).',
  },
  {
    original: 'sprites.asm',
    target: 'engine/sprite_mgr.asm + <game>_sprites.asm',
    summary: 'Logica di allocazione/movimento estratta nell’engine; nel gioco restano solo i bitmap 24x21.',
  },
  {
    original: 'player.asm',
    target: 'engine/input.asm + <game>_player.asm',
    summary: 'Gestione CIA 1, anti-crosstalk joystick/tastiera e debounce spostati nell’engine.',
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
