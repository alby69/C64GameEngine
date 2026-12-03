import { F1_SCREENS_RAW } from '../data/c64Catalog';

function parseByteArrayFromAsm(source: string, label: string): number[] {
  const regex = new RegExp(`${label}:([\\s\\S]*?)(?=\\n[a-zA-Z_][a-zA-Z0-9_]*:|$)`);
  const match = source.match(regex);
  if (!match) return [];
  const nums: number[] = [];
  for (const line of match[1].split(/\r?\n/)) {
    const clean = line.split(';')[0].trim();
    if (!clean.startsWith('!byte')) continue;
    const parts = clean.slice(5).split(',');
    for (const p of parts) {
      const t = p.trim();
      if (!t) continue;
      const val = t.startsWith('$') ? parseInt(t.slice(1), 16) : parseInt(t, 10);
      if (!Number.isNaN(val)) nums.push(val & 0xff);
    }
  }
  return nums;
}

export function buildF1TitleGrid(): { charId: number; color: number }[][] {
  const chars = parseByteArrayFromAsm(F1_SCREENS_RAW, 'f1_title_chars');
  const colors = parseByteArrayFromAsm(F1_SCREENS_RAW, 'f1_title_colors');
  return Array.from({ length: 25 }, (_, r) =>
    Array.from({ length: 40 }, (_, c) => {
      const idx = r * 40 + c;
      return {
        charId: chars[idx] ?? 32,
        color: colors[idx] ?? 1,
      };
    })
  );
}

/**
 * Costruisce una mappa circuito 32x16 ispirata al tracciato F1 di Monza
 * (prato, asfalto scuro, cordoli rossi/bianchi, linea di partenza e chicane)
 * pronta per l'Editor Mappe dei Livelli.
 */
export function buildF1TrackMap(): {
  width: number;
  height: number;
  cells: number[][];
} {
  const width = 32;
  const height = 16;
  // 0 = Erba/Prato (#5), 1 = Asfalto (#11), 2 = Cordolo Rosso (#2), 3 = Traguardo Bianco (#1), 4 = Tribuna/Box (#12)
  const cells = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));

  const setTrack = (r: number, c: number, tile: number) => {
    if (r >= 0 && r < height && c >= 0 && c < width) cells[r][c] = tile;
  };

  // Rettilineo principale (righe 12-13)
  for (let c = 4; c <= 26; c++) {
    setTrack(12, c, 1);
    setTrack(13, c, 1);
    setTrack(14, c, c % 2 === 0 ? 2 : 3);
    if (c >= 10 && c <= 21) setTrack(11, c, 4);
  }
  // Traguardo
  setTrack(12, 14, 3);
  setTrack(13, 14, 3);

  // Prima Variante (destra alto -> curva 1)
  for (let c = 25; c <= 28; c++) {
    setTrack(10, c, 1);
    setTrack(11, c, 1);
  }
  for (let r = 4; r <= 10; r++) {
    setTrack(r, 27, 1);
    setTrack(r, 28, 1);
    setTrack(r, 29, r % 2 === 0 ? 2 : 3);
  }

  // Curva Grande & Rettilineo superiore (righe 2-3)
  for (let c = 12; c <= 28; c++) {
    setTrack(2, c, 1);
    setTrack(3, c, 1);
    setTrack(1, c, c % 2 === 0 ? 2 : 3);
  }

  // Lesmo / Variante Ascari (centro-sinistra)
  for (let r = 3; r <= 7; r++) {
    setTrack(r, 11, 1);
    setTrack(r, 12, 1);
  }
  for (let c = 4; c <= 11; c++) {
    setTrack(6, c, 1);
    setTrack(7, c, 1);
  }

  // Parabolica verso il rettilineo finale
  for (let r = 7; r <= 13; r++) {
    setTrack(r, 4, 1);
    setTrack(r, 5, 1);
    setTrack(r, 3, r % 2 === 0 ? 2 : 3);
  }

  return { width, height, cells };
}
