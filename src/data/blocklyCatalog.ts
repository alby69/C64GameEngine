import { GameProject } from '../core/c64Types';

export type BlockCategoryId = 'screen' | 'sprites' | 'audio' | 'input' | 'logic';

export type BlockParamValue = string | number | boolean;

export interface BlockParamSpec {
  key: string;
  label: string;
  type: 'number' | 'color' | 'text' | 'select';
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
}

export interface BlockDefinition {
  id: string;
  category: BlockCategoryId;
  title: string;
  summary: string;
  engineModule: string;
  pythonClass: string;
  params: BlockParamSpec[];
  defaultParams: Record<string, BlockParamValue>;
}

export interface WorkspaceBlock {
  uid: string;
  defId: string;
  params: Record<string, BlockParamValue>;
}

export interface BlockPreset {
  id: string;
  label: string;
  description: string;
  blocks: { defId: string; params: Record<string, BlockParamValue> }[];
}

export const BLOCK_CATEGORY_LABELS: Record<BlockCategoryId, string> = {
  screen: 'Schermo & VIC-II',
  sprites: 'Sprite Hardware',
  audio: 'Audio SID',
  input: 'Input Joystick',
  logic: 'Fisica & Stato',
};

export const BLOCK_DEFINITIONS: BlockDefinition[] = [
  {
    id: 'vic_colors',
    category: 'screen',
    title: 'Colori Bordo e Sfondo',
    summary: 'Imposta $D020 (bordo) e $D021 (sfondo) all’avvio.',
    engineModule: 'vic_driver.asm',
    pythonClass: 'C64Game',
    params: [
      { key: 'border', label: 'Bordo (0-15)', type: 'color', min: 0, max: 15 },
      { key: 'bg', label: 'Sfondo (0-15)', type: 'color', min: 0, max: 15 },
    ],
    defaultParams: { border: 0, bg: 6 },
  },
  {
    id: 'text_banner',
    category: 'screen',
    title: 'Stampa Testo su Schermo',
    summary: 'Posiziona il cursore e scrive un messaggio in Screen RAM ($0400).',
    engineModule: 'text.asm',
    pythonClass: 'ProgramBuilder',
    params: [
      { key: 'row', label: 'Riga (0-24)', type: 'number', min: 0, max: 24 },
      { key: 'col', label: 'Colonna (0-39)', type: 'number', min: 0, max: 35 },
      { key: 'message', label: 'Testo (A-Z / 0-9)', type: 'text' },
    ],
    defaultParams: { row: 10, col: 9, message: 'C64GAMEENGINE PRONTO' },
  },
  {
    id: 'sprite_spawn',
    category: 'sprites',
    title: 'Attiva Sprite Hardware',
    summary: 'Alloca uno slot sprite ($D015), colore e coordinate X/Y.',
    engineModule: 'sprite_mgr.asm',
    pythonClass: 'Sprite',
    params: [
      { key: 'slot', label: 'Slot (0-7)', type: 'number', min: 0, max: 7 },
      { key: 'x', label: 'X (24-320)', type: 'number', min: 24, max: 320 },
      { key: 'y', label: 'Y (50-240)', type: 'number', min: 50, max: 240 },
      { key: 'color', label: 'Colore (0-15)', type: 'color', min: 0, max: 15 },
    ],
    defaultParams: { slot: 0, x: 160, y: 185, color: 13 },
  },
  {
    id: 'sid_volume_sfx',
    category: 'audio',
    title: 'Inizializza SID & Effetto',
    summary: 'Imposta volume master SID ($D418) e prepara un effetto sonoro.',
    engineModule: 'sid_driver.asm',
    pythonClass: 'SIDMaster / SFXEnvelopeEngine',
    params: [
      { key: 'volume', label: 'Volume (0-15)', type: 'number', min: 0, max: 15 },
      {
        key: 'sfx',
        label: 'Effetto',
        type: 'select',
        options: [
          { value: 'laser', label: 'Laser' },
          { value: 'explosion', label: 'Esplosione' },
          { value: 'blip', label: 'Blip' },
        ],
      },
    ],
    defaultParams: { volume: 15, sfx: 'laser' },
  },
  {
    id: 'joy_move_x',
    category: 'input',
    title: 'Muovi Sprite con Joystick',
    summary: 'Legge Porta 2 ($DC00) e sposta orizzontalmente lo sprite.',
    engineModule: 'input.asm',
    pythonClass: 'JoystickPort2',
    params: [
      { key: 'slot', label: 'Slot Sprite', type: 'number', min: 0, max: 7 },
      { key: 'speed', label: 'Velocità (px/frame)', type: 'number', min: 1, max: 6 },
    ],
    defaultParams: { slot: 0, speed: 2 },
  },
  {
    id: 'platformer_gravity',
    category: 'logic',
    title: 'Abilita Fisica Platformer',
    summary: 'Attiva gravità e pool dinamico su ENGINE_USE_PLATFORMER_PHYSICS.',
    engineModule: 'platformer_physics.asm',
    pythonClass: 'BoundedScoreManager',
    params: [
      { key: 'gravity', label: 'Gravità (1-4)', type: 'number', min: 1, max: 4 },
    ],
    defaultParams: { gravity: 2 },
  },
];

export const BLOCKLY_PRESETS: BlockPreset[] = [
  {
    id: 'hello-banner',
    label: 'Hello Banner VIC-II',
    description: 'Imposta colori C64 e scrive un titolo centrato.',
    blocks: [
      { defId: 'vic_colors', params: { border: 14, bg: 6 } },
      { defId: 'text_banner', params: { row: 11, col: 10, message: 'CIAO COMMODORE 64' } },
    ],
  },
  {
    id: 'space-ship',
    label: 'Astronave con Joystick + Laser',
    description: 'Sprite verde controllabile via Joystick Port 2 con suono laser.',
    blocks: [
      { defId: 'vic_colors', params: { border: 0, bg: 0 } },
      { defId: 'text_banner', params: { row: 1, col: 10, message: 'STAR DEFENDER 64' } },
      { defId: 'sprite_spawn', params: { slot: 0, x: 168, y: 196, color: 13 } },
      { defId: 'sid_volume_sfx', params: { volume: 15, sfx: 'laser' } },
      { defId: 'joy_move_x', params: { slot: 0, speed: 2 } },
    ],
  },
  {
    id: 'platform-starter',
    label: 'Starter Platformer',
    description: 'Eroe su schermo con modulo platformer e audio blip.',
    blocks: [
      { defId: 'vic_colors', params: { border: 0, bg: 11 } },
      { defId: 'text_banner', params: { row: 1, col: 12, message: 'STAGE 01 START' } },
      { defId: 'sprite_spawn', params: { slot: 0, x: 96, y: 170, color: 10 } },
      { defId: 'joy_move_x', params: { slot: 0, speed: 2 } },
      { defId: 'platformer_gravity', params: { gravity: 2 } },
      { defId: 'sid_volume_sfx', params: { volume: 12, sfx: 'blip' } },
    ],
  },
];

function sanitizeAscii(raw: unknown): string {
  return String(raw ?? 'C64GAMEENGINE')
    .toLowerCase()
    .replace(/[^a-z0-9 ?!.,:-]/g, ' ')
    .trim()
    .slice(0, 36) || 'c64';
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Genera sorgente Python c64lib completo e compilabile nell'IDE / Docker.
 */
export function generateBlocklyPythonCode(blocks: WorkspaceBlock[]): string {
  const usesSprite = blocks.some((b) => b.defId === 'sprite_spawn' || b.defId === 'joy_move_x');
  const usesSid = blocks.some((b) => b.defId === 'sid_volume_sfx');
  const usesJoy = blocks.some((b) => b.defId === 'joy_move_x');
  const usesText = blocks.some((b) => b.defId === 'text_banner');

  const imports = ['C64Game', 'Simple6502Assembler'];
  if (usesText || usesJoy) imports.push('CPU6502', 'AddressingMode');
  if (usesSprite) imports.push('Sprite');
  if (usesSid) imports.push('SIDMaster', 'SFXEnvelopeEngine');
  if (usesJoy) imports.push('JoystickPort2', 'IfBlock');

  const lines: string[] = [
    `"""Progetto generato da Visual Blocks (Fase C - C64GameEngine)."""`,
    ``,
    `from c64lib import (${imports.join(', ')})`,
    ``,
    `game = C64Game("VisualBlocksGame")`,
    `game.disable_interrupts()`,
  ];

  const vic = blocks.find((b) => b.defId === 'vic_colors');
  lines.push(`game.border_color = ${clampInt(vic?.params.border, 0, 15, 0)}`);
  lines.push(`game.background_color = ${clampInt(vic?.params.bg, 0, 15, 6)}`);
  lines.push('');

  for (const block of blocks) {
    if (block.defId === 'sprite_spawn') {
      const slot = clampInt(block.params.slot, 0, 7, 0);
      const x = clampInt(block.params.x, 24, 320, 160);
      const y = clampInt(block.params.y, 50, 240, 185);
      const color = clampInt(block.params.color, 0, 15, 13);
      lines.push(`spr_${slot} = Sprite(game.builder, index=${slot})`);
      lines.push(`spr_${slot}.enable()`);
      lines.push(`spr_${slot}.set_color(${color})`);
      lines.push(`spr_${slot}.set_position(x=${x}, y=${y})`);
      lines.push('');
    } else if (block.defId === 'sid_volume_sfx') {
      const vol = clampInt(block.params.volume, 0, 15, 15);
      const sfx = String(block.params.sfx ?? 'laser');
      lines.push(`sid = SIDMaster(game.builder)`);
      lines.push(`sid.set_volume(${vol})`);
      lines.push(`sfx_eng = SFXEnvelopeEngine(game.builder)`);
      lines.push(
        sfx === 'explosion'
          ? `sfx_eng.trigger_explosion_sfx()`
          : `sfx_eng.trigger_laser_sfx()`
      );
      lines.push('');
    } else if (block.defId === 'text_banner') {
      const row = clampInt(block.params.row, 0, 24, 10);
      const col = clampInt(block.params.col, 0, 35, 9);
      const msg = sanitizeAscii(block.params.message);
      const addr = 0x0400 + row * 40 + col;
      lines.push(`# Scrittura testo in Screen RAM ($${addr.toString(16).toUpperCase().padStart(4, '0')})`);
      lines.push(`banner_bytes = [${Array.from(msg, (ch) => {
        const code = ch.charCodeAt(0);
        if (code >= 97 && code <= 122) return code - 96;
        return code & 0x3f;
      }).join(', ')}]`);
      lines.push(`for idx, sc in enumerate(banner_bytes):`);
      lines.push(`    game.builder.emit(CPU6502.LDA(sc))`);
      lines.push(`    game.builder.emit(CPU6502.STA(0x${addr.toString(16).toUpperCase()} + idx, AddressingMode.ABSOLUTE))`);
      lines.push(`    game.builder.emit(CPU6502.LDA(1))`);
      lines.push(`    game.builder.emit(CPU6502.STA(0x${(0xd800 + row * 40 + col).toString(16).toUpperCase()} + idx, AddressingMode.ABSOLUTE))`);
      lines.push('');
    }
  }

  lines.push(`with game.main_loop():`);
  const joyBlocks = blocks.filter((b) => b.defId === 'joy_move_x');
  if (joyBlocks.length > 0) {
    lines.push(`    joy = JoystickPort2(game.builder)`);
    for (const jb of joyBlocks) {
      const slot = clampInt(jb.params.slot, 0, 7, 0);
      const regX = 0xd000 + slot * 2;
      lines.push(`    with IfBlock(game.builder, joy.is_pressed_left()):`);
      lines.push(`        game.builder.emit(CPU6502.emit("DEC", 0x${regX.toString(16).toUpperCase()}, AddressingMode.ABSOLUTE))`);
      lines.push(`    with IfBlock(game.builder, joy.is_pressed_right()):`);
      lines.push(`        game.builder.emit(CPU6502.emit("INC", 0x${regX.toString(16).toUpperCase()}, AddressingMode.ABSOLUTE))`);
    }
  } else {
    lines.push(`    pass`);
  }

  lines.push('');
  lines.push(`asm = Simple6502Assembler(game.builder)`);
  lines.push(`asm.compile_to_prg("dist/visual_blocks.prg")`);
  lines.push(`with open("dist/visual_blocks.asm", "w", encoding="utf-8") as f:`);
  lines.push(`    f.write(game.builder.to_asm())`);
  lines.push(`print("PRG Visual Blocks compilato.")`);
  lines.push('');
  return lines.join('\n');
}

/**
 * Genera sorgente ACME compatibile al 100% con /engine/engine.asm per esecuzione diretta in Monitor 6502.
 */
export function generateBlocklyAcmeProject(blocks: WorkspaceBlock[]): GameProject {
  const vic = blocks.find((b) => b.defId === 'vic_colors');
  const border = clampInt(vic?.params.border, 0, 15, 0);
  const bg = clampInt(vic?.params.bg, 0, 15, 6);

  const hasPlatformer = blocks.some((b) => b.defId === 'platformer_gravity');
  const spriteBlocks = blocks.filter((b) => b.defId === 'sprite_spawn');
  const textBlocks = blocks.filter((b) => b.defId === 'text_banner');
  const sidBlock = blocks.find((b) => b.defId === 'sid_volume_sfx');
  const joyBlock = blocks.find((b) => b.defId === 'joy_move_x');

  const lines: string[] = [
    `; =============================================================================`,
    `; Progetto generato da Visual Blocks -> engine/engine.asm`,
    `; =============================================================================`,
    `* = $0801`,
    `    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00`,
    ``,
    `* = $0810`,
    `    jmp vb_entry`,
    ``,
    `* = $0813`,
  ];

  if (hasPlatformer) {
    lines.push(`ENGINE_USE_TILEMAP = 1`);
    lines.push(`ENGINE_USE_TILE_COLLISION_EXT = 1`);
    lines.push(`ENGINE_USE_SPRITE_MUX = 1`);
    lines.push(`ENGINE_USE_OBJECT_POOL = 1`);
    lines.push(`ENGINE_USE_PLATFORMER_PHYSICS = 1`);
  }
  lines.push(`!src "engine.asm"`);
  lines.push('');
  lines.push(`* = $1800`);
  lines.push(`vb_spr_x: !byte ${clampInt(spriteBlocks[0]?.params.x, 24, 250, 160)}`);
  lines.push(`vb_spr_y: !byte ${clampInt(spriteBlocks[0]?.params.y, 50, 230, 185)}`);
  lines.push('');
  lines.push(`vb_entry:`);
  lines.push(`    lda #>vb_init`);
  lines.push(`    ldx #<vb_init`);
  lines.push(`    jsr engine_start`);
  lines.push('');
  lines.push(`vb_loop:`);
  lines.push(`    jsr vic_wait_raster`);
  if (joyBlock) {
    const slot = clampInt(joyBlock.params.slot, 0, 7, 0);
    const speed = clampInt(joyBlock.params.speed, 1, 6, 2);
    lines.push(`    lda #$01`);
    lines.push(`    jsr input_read_joy`);
    lines.push(`    lda INPUT_JOY`);
    lines.push(`    and #JOY_LEFT`);
    lines.push(`    bne .chk_right`);
    lines.push(`    lda vb_spr_x`);
    lines.push(`    sec`);
    lines.push(`    sbc #${speed}`);
    lines.push(`    sta vb_spr_x`);
    lines.push(`.chk_right:`);
    lines.push(`    lda INPUT_JOY`);
    lines.push(`    and #JOY_RIGHT`);
    lines.push(`    bne .apply_pos`);
    lines.push(`    lda vb_spr_x`);
    lines.push(`    clc`);
    lines.push(`    adc #${speed}`);
    lines.push(`    sta vb_spr_x`);
    lines.push(`.apply_pos:`);
    lines.push(`    lda #${slot}`);
    lines.push(`    ldx vb_spr_x`);
    lines.push(`    ldy vb_spr_y`);
    lines.push(`    jsr sprite_move`);
  }
  lines.push(`    jmp vb_loop`);
  lines.push('');
  lines.push(`vb_init:`);
  lines.push(`    lda #${border}`);
  lines.push(`    ldx #${bg}`);
  lines.push(`    jsr vic_set_colors`);

  textBlocks.forEach((tb, idx) => {
    const row = clampInt(tb.params.row, 0, 24, 10);
    const col = clampInt(tb.params.col, 0, 35, 9);
    lines.push(`    lda #${row}`);
    lines.push(`    ldx #${col}`);
    lines.push(`    jsr text_gotoxy`);
    lines.push(`    lda #>vb_msg_${idx}`);
    lines.push(`    ldx #<vb_msg_${idx}`);
    lines.push(`    jsr text_print`);
  });

  if (sidBlock) {
    const vol = clampInt(sidBlock.params.volume, 0, 15, 15);
    const sfx = String(sidBlock.params.sfx ?? 'laser');
    const sfxConst =
      sfx === 'explosion'
        ? 'SID_SFX_EXPLOSION'
        : sfx === 'blip'
          ? 'SID_SFX_BLIP'
          : 'SID_SFX_LASER';
    lines.push(`    lda #${vol}`);
    lines.push(`    jsr sid_set_volume`);
    lines.push(`    lda #${sfxConst}`);
    lines.push(`    jsr sid_play_sfx`);
  }

  spriteBlocks.forEach((sb) => {
    const slot = clampInt(sb.params.slot, 0, 7, 0);
    const x = clampInt(sb.params.x, 24, 250, 160);
    const y = clampInt(sb.params.y, 50, 230, 185);
    const color = clampInt(sb.params.color, 0, 15, 13);
    lines.push(`    lda #${slot}`);
    lines.push(`    ldx #$80`);
    lines.push(`    jsr sprite_set_frame`);
    lines.push(`    lda #${slot}`);
    lines.push(`    ldx #${color}`);
    lines.push(`    jsr sprite_set_color`);
    lines.push(`    lda #${slot}`);
    lines.push(`    ldx #${x}`);
    lines.push(`    ldy #${y}`);
    lines.push(`    jsr sprite_move`);
    lines.push(`    lda #${slot}`);
    lines.push(`    jsr sprite_enable`);
  });

  lines.push(`    rts`);
  lines.push('');

  textBlocks.forEach((tb, idx) => {
    const msg = sanitizeAscii(tb.params.message);
    lines.push(`vb_msg_${idx}: !scr "${msg}", 0`);
  });

  if (spriteBlocks.length > 0) {
    // Dati sprite blocco $80 -> $2000 (64 byte triangolo/astronave pulita)
    lines.push('');
    lines.push('* = $2000');
    lines.push('vb_sprite_ship:');
    for (let r = 0; r < 21; r++) {
      if (r < 5) lines.push('    !byte $00, $18, $00');
      else if (r < 11) lines.push('    !byte $00, $7E, $00');
      else if (r < 17) lines.push('    !byte $07, $FF, $E0');
      else lines.push('    !byte $1C, $3C, $38');
    }
    lines.push('    !byte $00');
  }

  return {
    id: 'visual-blocks-project',
    slug: 'visual-blocks',
    prefix: 'vb',
    title: 'Visual Blocks C64',
    description: 'Progetto compilato dal compositore visuale a blocchi.',
    borderColor: border,
    bgColor: bg,
    textColor: 1,
    usesSprites: spriteBlocks.length > 0,
    usesSid: Boolean(sidBlock),
    usesInput: Boolean(joyBlock),
    titleLine1: 'VISUAL BLOCKS',
    titleLine2: '',
    files: [
      {
        id: 'vb-main',
        path: 'games/visual-blocks/vb_main.asm',
        name: 'vb_main.asm',
        folder: 'game',
        content: lines.join('\n') + '\n',
      },
    ],
  };
}
