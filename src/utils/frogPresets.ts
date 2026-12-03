import { C64_PALETTE } from '../data/c64Catalog';

// Mappa bit dei caratteri custom UDG Frogger (codici schermo 64..127 -> 512 byte)
export const FROG_GLYPH_BYTES: Record<number, number[]> = {
  64: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
  65: [0x55, 0x55, 0x55, 0x5a, 0x6a, 0x6e, 0x6e, 0x6a],
  66: [0x55, 0x55, 0x55, 0xaa, 0xaa, 0xba, 0xaa, 0xaa],
  67: [0x55, 0x55, 0x55, 0xa5, 0xa9, 0xb9, 0xb9, 0xa9],
  68: [0x55, 0x55, 0x57, 0x57, 0x7f, 0xfe, 0x7e, 0xfe],
  69: [0x55, 0x55, 0xd5, 0xd5, 0xfd, 0xbf, 0xbd, 0xbf],
  72: [0x00, 0x00, 0x00, 0x3f, 0xf5, 0xf5, 0xff, 0xff],
  73: [0x00, 0x00, 0x00, 0xc0, 0x7c, 0x7f, 0xff, 0xff],
  74: [0x00, 0x00, 0x00, 0x03, 0x3d, 0xfd, 0xff, 0xff],
  75: [0x00, 0x00, 0x00, 0xfc, 0x5f, 0x5f, 0xff, 0xff],
  76: [0x00, 0x00, 0x00, 0xff, 0xea, 0xea, 0xea, 0xea],
  77: [0x00, 0x00, 0x00, 0x3f, 0xf5, 0xf5, 0xff, 0xff],
  78: [0x00, 0x00, 0x00, 0xfc, 0x5f, 0x5f, 0xff, 0xff],
  79: [0x00, 0x00, 0xfb, 0xff, 0xef, 0xff, 0xfe, 0xff],
  80: [0x00, 0xff, 0xef, 0xfe, 0xff, 0xbf, 0xfb, 0xff],
  81: [0x00, 0x00, 0x34, 0x3f, 0x0f, 0xff, 0xcf, 0x0f],
  82: [0x00, 0x00, 0x1c, 0xfc, 0xf0, 0xff, 0xf3, 0xf0],
  88: [0x24, 0x7e, 0x3c, 0x7e, 0x7e, 0x3c, 0x66, 0x42],
  89: [0x00, 0x7e, 0x7e, 0x7e, 0x7e, 0x7e, 0x7e, 0x00],
  96: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
  97: [0x6a, 0x6e, 0x6e, 0x6a, 0x5a, 0x55, 0x55, 0x55],
  98: [0xaa, 0xae, 0xaa, 0xaa, 0xaa, 0x55, 0x55, 0x55],
  99: [0xa9, 0xb9, 0xb9, 0xa9, 0xa5, 0x55, 0x55, 0x55],
  100: [0x7e, 0xfe, 0x7f, 0x5f, 0x57, 0x55, 0x55, 0x55],
  101: [0xbd, 0xbf, 0xfd, 0xf5, 0xd5, 0x55, 0x55, 0x55],
  104: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  105: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  106: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  107: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  108: [0xea, 0xea, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00],
  109: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  110: [0xff, 0xff, 0x28, 0x28, 0x00, 0x00, 0x00, 0x00],
  111: [0xff, 0xbf, 0xff, 0xef, 0xff, 0xfe, 0x00, 0x00],
  112: [0xff, 0xef, 0xff, 0xfe, 0xbf, 0xff, 0xff, 0x00],
  113: [0x0f, 0x3f, 0xf3, 0xc0, 0x00, 0x00, 0x00, 0x00],
  114: [0xf0, 0xfc, 0xcf, 0x03, 0x00, 0x00, 0x00, 0x00],
};

export const FROG_GLYPH_LABELS: Record<number, string> = {
  64: 'Acqua Sup',
  65: 'Tronco Sx Sup',
  66: 'Tronco C Sup',
  67: 'Tronco Dx Sup',
  68: 'Tartaruga Sx Sup',
  69: 'Tartaruga Dx Sup',
  72: 'Auto Sx Sup',
  73: 'Auto Dx Sup',
  74: 'Bolide Sx Sup',
  75: 'Bolide Dx Sup',
  76: 'Camion Rim Sup',
  77: 'Camion Cab Sup',
  78: 'Auto B Sx Sup',
  79: 'Prato Sup',
  80: 'Siepe Sup',
  81: 'Tana Rana Sx Sup',
  82: 'Tana Rana Dx Sup',
  88: 'Vita Rana',
  89: 'Tacca Timer',
  96: 'Acqua Inf',
  97: 'Tronco Sx Inf',
  98: 'Tronco C Inf',
  99: 'Tronco Dx Inf',
  100: 'Tartaruga Sx Inf',
  101: 'Tartaruga Dx Inf',
  104: 'Auto Sx Inf',
  105: 'Auto Dx Inf',
  106: 'Bolide Sx Inf',
  107: 'Bolide Dx Inf',
  108: 'Camion Rim Inf',
  109: 'Camion Cab Inf',
  110: 'Auto B Sx Inf',
  111: 'Prato Inf',
  112: 'Siepe Inf',
  113: 'Tana Rana Sx Inf',
  114: 'Tana Rana Dx Inf',
};

// Frame tartarughe: A (0), B (1), sott'acqua (2) -> 4 tile [68, 100, 69, 101] x 8 byte
export const FROG_TURTLE_FRAMES: Record<number, Record<number, number[]>> = {
  0: {
    68: [0x55, 0x55, 0x57, 0x57, 0x7f, 0xfe, 0x7e, 0xfe],
    100: [0x7e, 0xfe, 0x7f, 0x5f, 0x57, 0x55, 0x55, 0x55],
    69: [0x55, 0x55, 0xd5, 0xd5, 0xfd, 0xbf, 0xbd, 0xbf],
    101: [0xbd, 0xbf, 0xfd, 0xf5, 0xd5, 0x55, 0x55, 0x55],
  },
  1: {
    68: [0x55, 0x55, 0x57, 0x57, 0x7f, 0x7e, 0xfe, 0x7e],
    100: [0xfe, 0x7e, 0x7f, 0x5f, 0x57, 0x55, 0x55, 0x55],
    69: [0x55, 0x55, 0xd5, 0xd5, 0xfd, 0xbd, 0xbf, 0xbd],
    101: [0xbf, 0xbd, 0xfd, 0xf5, 0xd5, 0x55, 0x55, 0x55],
  },
  2: {
    68: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
    100: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
    69: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
    101: [0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55],
  },
};

export const FROG_LANEDEF: number[][] = [
  [65, 66, 66, 66, 67, 64, 64, 64, 64, 64, 65, 66, 66, 66, 67, 64, 64, 64, 64, 64, 65, 66, 66, 66, 67, 64, 64, 64, 64, 64, 65, 66, 66, 66, 67, 64, 64, 64, 64, 64],
  [68, 69, 68, 69, 68, 69, 64, 64, 64, 64, 64, 64, 64, 64, 68, 69, 68, 69, 68, 69, 64, 64, 64, 64, 64, 64, 64, 68, 69, 68, 69, 68, 69, 64, 64, 64, 64, 64, 64, 64],
  [65, 66, 66, 66, 66, 66, 66, 67, 64, 64, 64, 64, 64, 64, 65, 66, 66, 66, 66, 66, 66, 67, 64, 64, 64, 64, 64, 65, 66, 66, 66, 66, 66, 66, 67, 64, 64, 64, 64, 64],
  [68, 69, 68, 69, 64, 64, 64, 64, 68, 69, 68, 69, 64, 64, 64, 64, 68, 69, 68, 69, 64, 64, 64, 64, 68, 69, 68, 69, 64, 64, 64, 64, 68, 69, 68, 69, 64, 64, 64, 64],
  [65, 66, 66, 67, 64, 64, 64, 64, 64, 64, 65, 66, 66, 67, 64, 64, 64, 64, 64, 64, 65, 66, 66, 67, 64, 64, 64, 64, 64, 64, 65, 66, 66, 67, 64, 64, 64, 64, 64, 64],
  [74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 74, 75, 32, 32, 32, 32, 32, 32, 32, 32],
  [76, 76, 77, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 76, 76, 77, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 76, 76, 77, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32],
  [74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 74, 75, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32],
  [76, 76, 77, 32, 32, 32, 32, 32, 32, 32, 32, 72, 73, 32, 32, 32, 32, 32, 32, 32, 32, 76, 76, 77, 32, 32, 32, 32, 32, 32, 32, 72, 73, 32, 32, 32, 32, 32, 32, 32],
];

export const FROG_DIRR = [1, 0, 1, 0, 1, 0, 1, 0, 1];
export const FROG_BSPD = [6, 9, 12, 7, 10, 14, 11, 22, 13];
export const FROG_LCOLR = [7, 5, 7, 5, 7, 2, 1, 3, 4];
export const FROG_BAYC = [4, 11, 18, 25, 32];

function textToScreenCode(ch: string): number {
  const code = ch.charCodeAt(0);
  if (ch === ' ') return 32;
  if (code >= 65 && code <= 90) return code - 64; // 'A'=1..'Z'=26
  if (code >= 48 && code <= 57) return code; // '0'=48..'9'=57
  return 32;
}

export function buildFrogTitleGrid(): { charId: number; color: number }[][] {
  const grid = Array.from({ length: 25 }, () =>
    Array.from({ length: 40 }, () => ({ charId: 32, color: 1 }))
  );

  for (let c = 1; c < 39; c++) {
    grid[1][c] = { charId: 80, color: 13 };
    grid[2][c] = { charId: 112, color: 13 };
  }

  const putText = (row: number, col: number, str: string, color: number) => {
    for (let i = 0; i < str.length; i++) {
      if (col + i >= 0 && col + i < 40) {
        grid[row][col + i] = { charId: textToScreenCode(str[i]), color };
      }
    }
  };

  putText(4, 13, 'C 6 4   F R O G', 7);
  putText(6, 6, 'UN CLASSICO PER COMMODORE 64', 3);

  grid[9][8] = { charId: 72, color: 10 };
  grid[9][9] = { charId: 73, color: 10 };
  grid[10][8] = { charId: 104, color: 10 };
  grid[10][9] = { charId: 105, color: 10 };
  putText(9, 12, 'EVITA AUTO E CAMION', 1);

  grid[12][8] = { charId: 65, color: 15 };
  grid[12][9] = { charId: 66, color: 15 };
  grid[12][10] = { charId: 67, color: 15 };
  grid[13][8] = { charId: 97, color: 15 };
  grid[13][9] = { charId: 98, color: 15 };
  grid[13][10] = { charId: 99, color: 15 };
  putText(12, 12, 'SALTA SUI TRONCHI', 1);

  grid[15][8] = { charId: 68, color: 13 };
  grid[15][9] = { charId: 69, color: 13 };
  grid[16][8] = { charId: 100, color: 13 };
  grid[16][9] = { charId: 101, color: 13 };
  putText(15, 12, 'LE TARTARUGHE SI TUFFANO', 1);

  grid[18][8] = { charId: 81, color: 13 };
  grid[18][9] = { charId: 82, color: 13 };
  grid[19][8] = { charId: 113, color: 13 };
  grid[19][9] = { charId: 114, color: 13 };
  putText(18, 12, 'RAGGIUNGI LE 5 TANE', 1);

  putText(21, 4, 'JOYSTICK PORTA 2 OPPURE W A S D', 5);
  putText(23, 10, 'PREMI FUOCO O SPAZIO', 7);
  putText(24, 3, 'RECORD', 3);
  putText(24, 21, 'FATTO CON ENGINE', 6);

  return grid;
}

export function drawMulticolorCharCell(
  ctx: CanvasRenderingContext2D,
  bytes: number[],
  x: number,
  y: number,
  colorRamVal: number,
  bg0Hex = '#000000',
  bg1Hex = C64_PALETTE[6].hex,
  bg2Hex = C64_PALETTE[9].hex,
  scale = 1
) {
  const isMulticolor = (colorRamVal & 8) !== 0;
  const fgHex = C64_PALETTE[isMulticolor ? colorRamVal & 7 : colorRamVal & 15]?.hex ?? '#FFFFFF';

  if (!isMulticolor) {
    ctx.fillStyle = fgHex;
    for (let r = 0; r < 8; r++) {
      const b = bytes[r] ?? 0;
      for (let c = 0; c < 8; c++) {
        if ((b >> (7 - c)) & 1) {
          ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
        }
      }
    }
    return;
  }

  for (let r = 0; r < 8; r++) {
    const b = bytes[r] ?? 0;
    for (let p = 0; p < 4; p++) {
      const pair = (b >> (6 - p * 2)) & 3;
      if (pair === 0) {
        if (bg0Hex !== 'transparent') {
          ctx.fillStyle = bg0Hex;
          ctx.fillRect(x + p * 2 * scale, y + r * scale, 2 * scale, scale);
        }
        continue;
      }
      ctx.fillStyle = pair === 1 ? bg1Hex : pair === 2 ? bg2Hex : fgHex;
      ctx.fillRect(x + p * 2 * scale, y + r * scale, 2 * scale, scale);
    }
  }
}
