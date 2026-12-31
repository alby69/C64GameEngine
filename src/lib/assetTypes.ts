export const SPRITE_W = 24;
export const SPRITE_MC_W = 12;
export const SPRITE_H = 21;

export const CHAR_SIZE = 8;
export const CHAR_BANK_SIZE = 16;

export const SCREEN_COLS = 40;
export const SCREEN_ROWS = 25;

export interface SpriteAsset {
  id: string;
  name: string;
  multicolor: boolean;
  /** Griglia 21x24 (hi-res: 0/1) o 21x12 (multicolor: 0..3) */
  pixels: number[][];
  spriteColor: number;
  mcColor1: number;
  mcColor2: number;
  bgColor: number;
}

export interface CharGlyph {
  index: number;
  name: string;
  /** Griglia 8x8 con valori 0 o 1 */
  pixels: number[][];
}

export interface ScreenMapAsset {
  name: string;
  bgColor: number;
  borderColor: number;
  /** 25 righe x 40 colonne di indici glifo (0..15) */
  tiles: number[][];
  /** 25 righe x 40 colonne di colori VIC-II (0..15) */
  colors: number[][];
}

export interface StudioAssetsState {
  sprites: SpriteAsset[];
  chars: CharGlyph[];
  screen: ScreenMapAsset;
}

export function parseAsciiGrid(rows: string[], width: number, height: number): number[][] {
  const map: Record<string, number> = { '.': 0, ' ': 0, '0': 0, '#': 1, '1': 1, '2': 2, '3': 3 };
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => map[rows[y]?.[x] ?? '.'] ?? 0)
  );
}

export const SHIP_HIRES_ROWS = [
  '...........##...........',
  '...........##...........',
  '..........####..........',
  '..........####..........',
  '.........######.........',
  '.........#.##.#.........',
  '........########........',
  '........########........',
  '.......##.####.##.......',
  '......###.####.###......',
  '.....####.####.####.....',
  '....#####.####.#####....',
  '...######.####.######...',
  '..#######.####.#######..',
  '..##..###.####.###..##..',
  '..##..###..##..###..##..',
  '......##...##...##......',
  '......##........##......',
  '.......#........#.......',
  '........................',
  '........................',
];

export const ALIEN_HIRES_ROWS = [
  '........................',
  '......##........##......',
  '.......##......##.......',
  '......############......',
  '....####..####..####....',
  '...##################...',
  '...##..##########..##...',
  '...##..##......##..##...',
  '.......####..####.......',
  '......##........##......',
  '.....##..##..##..##.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

export const SHIP_MC_ROWS = [
  '.....11.....',
  '.....11.....',
  '....1221....',
  '....1331....',
  '...123321...',
  '...121121...',
  '..11222211..',
  '..12222221..',
  '.1212222121.',
  '.2212222122.',
  '222122221222',
  '122122221221',
  '112122221211',
  '11.122221.11',
  '1..122221..1',
  '...1.33.1...',
  '...3.33.3...',
  '...2....2...',
  '............',
  '............',
  '............',
];

const DEFAULT_CHAR_TEMPLATES: { name: string; rows: string[] }[] = [
  {
    name: 'Vuoto',
    rows: ['........', '........', '........', '........', '........', '........', '........', '........'],
  },
  {
    name: 'Muro mattoni',
    rows: ['########', '#...#...', '#...#...', '########', '..#...#.', '..#...#.', '########', '........'],
  },
  {
    name: 'Blocco pieno',
    rows: ['########', '#......#', '#.####.#', '#.#..#.#', '#.#..#.#', '#.####.#', '#......#', '########'],
  },
  {
    name: 'Pavimento',
    rows: ['########', '##.##.##', '........', '........', '........', '........', '........', '........'],
  },
  {
    name: 'Stella',
    rows: ['...##...', '...##...', '..####..', '########', '..####..', '.##..##.', '.#....#.', '........'],
  },
  {
    name: 'Moneta',
    rows: ['..####..', '.##..##.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.##..##.', '..####..'],
  },
  {
    name: 'Punta',
    rows: ['...##...', '...##...', '..####..', '..####..', '.######.', '.######.', '########', '########'],
  },
  {
    name: 'Cuore',
    rows: ['.###.###', '########', '########', '########', '.######.', '..####..', '...##...', '........'],
  },
  {
    name: 'Albero',
    rows: ['...##...', '..####..', '.######.', '########', '.######.', '...##...', '...##...', '..####..'],
  },
  {
    name: 'Acqua',
    rows: ['........', '.##..##.', '#..##..#', '........', '.##..##.', '#..##..#', '........', '........'],
  },
  {
    name: 'Porta',
    rows: ['..####..', '.######.', '.#....#.', '.#...##.', '.#....#.', '.#....#.', '.#....#.', '########'],
  },
  {
    name: 'Scacchiera',
    rows: ['##..##..', '##..##..', '..##..##', '..##..##', '##..##..', '##..##..', '..##..##', '..##..##'],
  },
  {
    name: 'Piattaforma',
    rows: ['########', '#.#.#.#.', '.######.', '........', '........', '........', '........', '........'],
  },
  {
    name: 'Freccia',
    rows: ['...##...', '..####..', '.######.', '##.##.##', '...##...', '...##...', '...##...', '...##...'],
  },
  {
    name: 'Diamante',
    rows: ['...##...', '..####..', '.##..##.', '##....##', '##....##', '.##..##.', '..####..', '...##...'],
  },
  {
    name: 'Punteggio',
    rows: ['########', '#......#', '#.####.#', '#......#', '#.####.#', '#......#', '########', '........'],
  },
];

export function buildArenaPreset(): { tiles: number[][]; colors: number[][] } {
  const tiles = Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(0));
  const colors = Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(14));

  for (let x = 0; x < SCREEN_COLS; x++) {
    tiles[0][x] = 1;
    colors[0][x] = 14;
    tiles[SCREEN_ROWS - 1][x] = 1;
    colors[SCREEN_ROWS - 1][x] = 14;
  }
  for (let y = 0; y < SCREEN_ROWS; y++) {
    tiles[y][0] = 1;
    colors[y][0] = 14;
    tiles[y][SCREEN_COLS - 1] = 1;
    colors[y][SCREEN_COLS - 1] = 14;
  }

  // Piattaforme simmetriche
  for (let x = 6; x <= 14; x++) {
    tiles[18][x] = 12;
    colors[18][x] = 3;
    tiles[18][SCREEN_COLS - 1 - x] = 12;
    colors[18][SCREEN_COLS - 1 - x] = 3;
  }
  for (let x = 15; x <= 24; x++) {
    tiles[13][x] = 12;
    colors[13][x] = 7;
  }

  // Monete e stelle
  const stars: [number, number][] = [
    [3, 8], [5, 19], [4, 31], [9, 12], [9, 27], [11, 20],
  ];
  for (const [r, c] of stars) {
    tiles[r][c] = 4;
    colors[r][c] = 1;
  }

  const coins: [number, number][] = [
    [16, 8], [16, 10], [16, 12], [16, 27], [16, 29], [16, 31], [11, 17], [11, 22],
  ];
  for (const [r, c] of coins) {
    tiles[r][c] = 5;
    colors[r][c] = 7;
  }

  // Porta e cuori
  tiles[23][19] = 10;
  colors[23][19] = 8;
  tiles[23][20] = 10;
  colors[23][20] = 8;
  tiles[2][3] = 7;
  tiles[2][4] = 7;
  tiles[2][5] = 7;
  colors[2][3] = 2;
  colors[2][4] = 2;
  colors[2][5] = 2;

  return { tiles, colors };
}

export function buildCavePreset(): { tiles: number[][]; colors: number[][] } {
  const tiles = Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(0));
  const colors = Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(12));

  for (let x = 0; x < SCREEN_COLS; x++) {
    const topH = 2 + Math.round(Math.sin(x * 0.35) * 1.4 + 1.4);
    const botH = 2 + Math.round(Math.cos(x * 0.28) * 1.4 + 1.4);
    for (let y = 0; y < topH; y++) {
      tiles[y][x] = 2;
      colors[y][x] = 11;
    }
    for (let y = SCREEN_ROWS - botH; y < SCREEN_ROWS; y++) {
      tiles[y][x] = 2;
      colors[y][x] = 9;
    }
  }
  for (let x = 10; x < 30; x += 4) {
    tiles[12][x] = 14;
    colors[12][x] = 3;
  }
  for (let x = 14; x < 26; x++) {
    tiles[21][x] = 9;
    colors[21][x] = 6;
  }
  return { tiles, colors };
}

export function createDefaultAssets(): StudioAssetsState {
  const arena = buildArenaPreset();
  return {
    sprites: [
      {
        id: 'spr-0',
        name: 'player_ship',
        multicolor: false,
        pixels: parseAsciiGrid(SHIP_HIRES_ROWS, SPRITE_W, SPRITE_H),
        spriteColor: 7,
        mcColor1: 1,
        mcColor2: 3,
        bgColor: 6,
      },
      {
        id: 'spr-1',
        name: 'alien_scout',
        multicolor: false,
        pixels: parseAsciiGrid(ALIEN_HIRES_ROWS, SPRITE_W, SPRITE_H),
        spriteColor: 13,
        mcColor1: 1,
        mcColor2: 2,
        bgColor: 0,
      },
      {
        id: 'spr-2',
        name: 'hero_ship_mc',
        multicolor: true,
        pixels: parseAsciiGrid(SHIP_MC_ROWS, SPRITE_MC_W, SPRITE_H),
        spriteColor: 3,
        mcColor1: 1,
        mcColor2: 2,
        bgColor: 0,
      },
    ],
    chars: DEFAULT_CHAR_TEMPLATES.map((tpl, index) => ({
      index,
      name: tpl.name,
      pixels: parseAsciiGrid(tpl.rows, CHAR_SIZE, CHAR_SIZE),
    })),
    screen: {
      name: 'level_01_arena',
      bgColor: 6,
      borderColor: 0,
      tiles: arena.tiles,
      colors: arena.colors,
    },
  };
}

export function formatSpriteBytes(sprite: SpriteAsset): number[] {
  const out: number[] = [];
  if (sprite.multicolor) {
    for (let y = 0; y < SPRITE_H; y++) {
      const row = sprite.pixels[y] ?? [];
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let k = 0; k < 4; k++) {
          val = (val << 2) | ((row[b * 4 + k] ?? 0) & 0x03);
        }
        out.push(val);
      }
    }
  } else {
    for (let y = 0; y < SPRITE_H; y++) {
      const row = sprite.pixels[y] ?? [];
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let k = 0; k < 8; k++) {
          val = (val << 1) | (row[b * 8 + k] ? 1 : 0);
        }
        out.push(val);
      }
    }
  }
  out.push(0x00); // padding 64° byte
  return out;
}

export function formatSpriteJson(sprite: SpriteAsset): string {
  const w = sprite.multicolor ? SPRITE_MC_W : SPRITE_W;
  const rows = sprite.pixels.map((row) =>
    row
      .slice(0, w)
      .map((v) => (sprite.multicolor ? String(v & 0x03) : v ? '#' : '.'))
      .join('')
  );
  return JSON.stringify(
    {
      name: sprite.name,
      multicolor: sprite.multicolor,
      width: w,
      height: SPRITE_H,
      spriteColor: sprite.spriteColor,
      mcColor1: sprite.mcColor1,
      mcColor2: sprite.mcColor2,
      pixels: rows,
    },
    null,
    2
  );
}

export function formatSpritePython(sprite: SpriteAsset): string {
  const safe = (sprite.name || 'sprite_0').replace(/[^a-zA-Z0-9_]/g, '_');
  const w = sprite.multicolor ? SPRITE_MC_W : SPRITE_W;
  const rows = sprite.pixels.map((row) =>
    row
      .slice(0, w)
      .map((v) => (sprite.multicolor ? String(v & 0x03) : v ? '#' : '.'))
      .join('')
  );

  return `"""Sprite '${safe}' generato da c64lib SpritePad."""

from c64lib import (
    C64Game,
    Simple6502Assembler,
    Sprite,
    SpriteAssetImporter,
    SpriteDataImporter,
)

SPRITE_DATA = {
    "name": "${safe}",
    "multicolor": ${sprite.multicolor ? 'True' : 'False'},
    "width": ${w},
    "height": ${SPRITE_H},
    "pixels": [
${rows.map((r) => `        "${r}",`).join('\n')}
    ],
}

sprite_bytes = SpriteAssetImporter.from_json(SPRITE_DATA)
assert len(sprite_bytes) == 64

game = C64Game("SpritePreview")
game.disable_interrupts()
game.border_color = ${sprite.bgColor}
game.background_color = ${sprite.bgColor}

# Copia il blocco sprite a un indirizzo allineato a 64 byte (es. $2000 = blocco 128)
SpriteAssetImporter.emit_sprite_data_block(game.builder, "${safe}_data", sprite_bytes)
SpriteDataImporter.set_sprite_pointer(game.builder, sprite_index=0, block_index=128)

player = Sprite(game.builder, index=0)
player.enable()
player.set_color(${sprite.spriteColor})
player.set_position(x=160, y=120)

with game.main_loop():
    pass

asm_path, prg_path = Simple6502Assembler(game.builder).compile_to_prg("dist/${safe}.prg")
print(f"Generato {prg_path} ({len(sprite_bytes)} byte sprite)")
`;
}

export function formatCharsetJson(chars: CharGlyph[]): string {
  return JSON.stringify(
    {
      name: 'custom_charset',
      multicolor: false,
      chars: chars.map((g) => g.pixels.map((r) => r.map((v) => (v ? '#' : '.')).join(''))),
    },
    null,
    2
  );
}

export function formatCharsetBytes(chars: CharGlyph[]): number[] {
  const out: number[] = [];
  for (const glyph of chars) {
    for (let y = 0; y < CHAR_SIZE; y++) {
      let byte = 0;
      for (let x = 0; x < CHAR_SIZE; x++) {
        byte = (byte << 1) | (glyph.pixels[y]?.[x] ? 1 : 0);
      }
      out.push(byte);
    }
  }
  return out;
}

export function formatCharsetPython(chars: CharGlyph[]): string {
  const jsonText = formatCharsetJson(chars)
    .replace(/\btrue\b/g, 'True')
    .replace(/\bfalse\b/g, 'False');

  return `"""Charset custom (${chars.length} glifi 8x8) generato da c64lib CharPad."""

from c64lib import CharsetAssetImporter, C64Game, Simple6502Assembler

CHARSET_DATA = ${jsonText}

charset_bytes = CharsetAssetImporter.from_json(CHARSET_DATA)
print(f"Charset codificato: {len(charset_bytes)} byte ({len(charset_bytes) // 8} caratteri)")

game = C64Game("CharsetDemo")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

CharsetAssetImporter.emit_charset_data_block(game.builder, "custom_charset", charset_bytes)

with game.main_loop():
    pass

Simple6502Assembler(game.builder).compile_to_prg("dist/charset_demo.prg")
`;
}

export function rleEncodeBytes(data: number[]): number[] {
  // Usa lo stesso marker $FE di RLERunLengthEncoder in c64lib.storage.compression
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const val = data[i] & 0xff;
    let count = 1;
    while (i + count < data.length && (data[i + count] & 0xff) === val && count < 255) {
      count++;
    }
    if (count >= 3 || val === 0xfe) {
      out.push(0xfe, count, val);
    } else {
      for (let k = 0; k < count; k++) out.push(val);
    }
    i += count;
  }
  return out;
}

export function formatScreenTiledJson(screen: ScreenMapAsset): string {
  return JSON.stringify(
    {
      width: SCREEN_COLS,
      height: SCREEN_ROWS,
      tilewidth: 8,
      tileheight: 8,
      layers: [
        {
          name: 'tiles',
          type: 'tilelayer',
          width: SCREEN_COLS,
          height: SCREEN_ROWS,
          data: screen.tiles.flat(),
        },
        {
          name: 'colors',
          type: 'tilelayer',
          width: SCREEN_COLS,
          height: SCREEN_ROWS,
          data: screen.colors.flat(),
        },
      ],
    },
    null,
    2
  );
}

export function formatScreenPython(screen: ScreenMapAsset): string {
  const safe = (screen.name || 'level_01').replace(/[^a-zA-Z0-9_]/g, '_');
  const flatTiles = screen.tiles.flat();
  const rle = rleEncodeBytes(flatTiles);
  const ratio = ((1 - rle.length / flatTiles.length) * 100).toFixed(1);

  return `"""Livello '${safe}' (40x25) generato da c64lib Screen & Map Editor."""

from c64lib import (
    C64Game,
    CPU6502CycleProfiler,
    RLERunLengthEncoder,
    Simple6502Assembler,
    TilemapLevelImporter,
)

LEVEL_TILES_RLE = bytes(${JSON.stringify(rle)})
level_raw = RLERunLengthEncoder.decompress(LEVEL_TILES_RLE)
assert len(level_raw) == 1000
print(f"RLE ${safe}: {len(LEVEL_TILES_RLE)} byte (risparmio {${ratio}}%)")

game = C64Game("Map_${safe}")
game.disable_interrupts()
game.border_color = ${screen.borderColor}
game.background_color = ${screen.bgColor}

# Imposta Color RAM uniforme e include i dati del livello nella build
importer = TilemapLevelImporter(game.builder)
importer.emit_fill_color_ram(color=1)
game.builder.create_data_block("${safe}_rle", LEVEL_TILES_RLE)

with game.main_loop():
    pass

profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

Simple6502Assembler(game.builder).compile_to_prg("dist/${safe}.prg")
`;
}
