import dkScreensRaw from '../../games/donkey-kong/dk_screens.asm?raw';

// 11 tile grafici custom Donkey Kong ($60-$6A in dk_charset.asm)
export const DK_GLYPH_BYTES: Record<number, number[]> = {
  0x60: [0xff, 0xff, 0x66, 0x3c, 0x66, 0xff, 0xff, 0x00], // Trave d'acciaio
  0x61: [0xc3, 0xff, 0xc3, 0xc3, 0xff, 0xc3, 0xc3, 0xff], // Scala normale
  0x62: [0xc3, 0xff, 0xc3, 0x00, 0x00, 0xc3, 0xff, 0xc3], // Scala rotta
  0x63: [0x7e, 0xff, 0x81, 0xbd, 0xa5, 0xbd, 0xff, 0x81], // Bidone OIL sup
  0x64: [0xbd, 0x99, 0xbd, 0x81, 0xff, 0xff, 0x7e, 0x00], // Bidone OIL inf
  0x65: [0x7e, 0xdb, 0xff, 0xdb, 0x7e, 0xdb, 0xff, 0x7e], // Pila barili
  0x66: [0x66, 0xff, 0xff, 0xff, 0x7e, 0x3c, 0x18, 0x00], // Cuore / Vita
  0x67: [0x7e, 0xff, 0xff, 0x7e, 0x18, 0x18, 0x18, 0x18], // Martello icona
  0x68: [0xff, 0xff, 0x18, 0x3c, 0x18, 0xff, 0xff, 0x00], // Trave cap
  0x69: [0x18, 0x3c, 0x7e, 0x6e, 0xe7, 0xff, 0x7e, 0x3c], // Fiamma bidone A
  0x6a: [0x42, 0x6c, 0x7e, 0xf7, 0xdb, 0xff, 0x7e, 0x3c], // Fiamma bidone B
};

export const DK_GLYPH_LABELS: Record<number, string> = {
  0x60: 'DK Trave Acciaio',
  0x61: 'DK Scala Normale',
  0x62: 'DK Scala Rotta',
  0x63: 'DK Bidone OIL Sup',
  0x64: 'DK Bidone OIL Inf',
  0x65: 'DK Pila Barili',
  0x66: 'DK Cuore Vita',
  0x67: 'DK Martello',
  0x68: 'DK Trave Cap',
  0x69: 'DK Fiamma A',
  0x6a: 'DK Fiamma B',
};

function parseByteArrayFromAsm(source: string, label: string): number[] {
  const regex = new RegExp(`${label}:([\\s\\S]*?)(?=\\n[a-zA-Z_][a-zA-Z0-9_]*:|$)`);
  const match = source.match(regex);
  if (!match) return [];
  const nums: number[] = [];
  for (const line of match[1].split(/\r?\n/)) {
    const clean = line.split(';')[0].trim();
    if (!clean.startsWith('!byte')) continue;
    for (const part of clean.slice(5).split(',')) {
      const t = part.trim();
      if (!t) continue;
      const val = t.startsWith('$') ? parseInt(t.slice(1), 16) : parseInt(t, 10);
      if (!Number.isNaN(val)) nums.push(val & 0xff);
    }
  }
  return nums;
}

function textToScreenCode(ch: string): number {
  const code = ch.charCodeAt(0);
  if (ch === ' ') return 32;
  if (ch === '!') return 33;
  if (ch === '?') return 63;
  if (ch === '+') return 43;
  if (ch === '-') return 45;
  if (ch === '/') return 47;
  if (ch === '=') return 61;
  if (code >= 65 && code <= 90) return code - 64; // A=1..Z=26
  if (code >= 48 && code <= 57) return code; // 0=48..9=57
  return 32;
}

export function buildDkTitleGrid(): { charId: number; color: number }[][] {
  const grid = Array.from({ length: 25 }, () =>
    Array.from({ length: 40 }, () => ({ charId: 32, color: 1 }))
  );

  for (let c = 0; c < 40; c++) {
    grid[2][c] = { charId: 0x60, color: 2 };
    grid[21][c] = { charId: 0x60, color: 2 };
  }

  const putText = (row: number, col: number, str: string, color: number) => {
    for (let i = 0; i < str.length; i++) {
      if (col + i >= 0 && col + i < 40) {
        grid[row][col + i] = { charId: textToScreenCode(str[i]), color };
      }
    }
  };

  putText(5, 11, 'DONKEY KONG  25M', 10);
  putText(7, 9, 'C64 GAME ENGINE EDITION', 3);
  putText(10, 8, 'HOW HIGH CAN YOU GET?', 7);
  putText(13, 7, 'WASD/FRECCE + SPAZIO SALTA', 1);
  putText(18, 7, 'PREMI FUOCO O SPAZIO PER GIOCARE', 13);

  return grid;
}

export function buildDkStage1VisualGrid(): { charId: number; color: number }[][] {
  const chars = parseByteArrayFromAsm(dkScreensRaw, 'dk_stage1_chars');
  const colors = parseByteArrayFromAsm(dkScreensRaw, 'dk_stage1_colors');
  const grid = Array.from({ length: 25 }, (_, r) =>
    Array.from({ length: 40 }, (_, c) => {
      const idx = r * 40 + c;
      return {
        charId: chars[idx] ?? 0x20,
        color: colors[idx] ?? 1,
      };
    })
  );

  // "HELP!" sopra piattaforma Pauline + fiamma iniziale bidone
  const help = 'HELP!';
  for (let i = 0; i < help.length; i++) {
    grid[2][21 + i] = { charId: textToScreenCode(help[i]), color: 1 };
  }
  grid[19][3] = { charId: 0x69, color: 7 };
  return grid;
}

export function buildDkStage1AttrGrid(): number[][] {
  const attr = parseByteArrayFromAsm(dkScreensRaw, 'dk_stage1_attr');
  return Array.from({ length: 25 }, (_, r) =>
    Array.from({ length: 40 }, (_, c) => attr[r * 40 + c] ?? 0)
  );
}
