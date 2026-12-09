import { FROG_GLYPH_BYTES, FROG_GLYPH_LABELS } from './frogPresets';
import { DK_GLYPH_BYTES, DK_GLYPH_LABELS } from './dkPresets';

export interface CharTile {
  id: number;        // Indice screen code (0-255)
  label: string;
  char?: string;     // Carattere tastiera corrispondente se mappato
  pixels: number[][]; // 8 righe x 8 colonne (0 o 1)
  category: 'testo' | 'numeri' | 'grafica';
}

function rowsToGrid(rows: string[]): number[][] {
  return Array.from({ length: 8 }, (_, r) => {
    const line = rows[r] ?? '........';
    return Array.from({ length: 8 }, (__, c) => (line[c] === '#' ? 1 : 0));
  });
}

function bytesToGrid(bytes: number[]): number[][] {
  return Array.from({ length: 8 }, (_, r) => {
    const b = bytes[r] ?? 0;
    return Array.from({ length: 8 }, (__, c) => (b >> (7 - c)) & 1);
  });
}

// Font 8x8 fedele allo stile Commodore 64 (codici schermo standard)
const BASE_GLYPHS: { id: number; label: string; char?: string; category: CharTile['category']; rows: string[] }[] = [
  { id: 0x20, label: 'Spazio', char: ' ', category: 'testo', rows: ['........', '........', '........', '........', '........', '........', '........', '........'] },
  { id: 0x01, label: 'A', char: 'A', category: 'testo', rows: ['..####..', '.##..##.', '##....##', '########', '##....##', '##....##', '##....##', '........'] },
  { id: 0x02, label: 'B', char: 'B', category: 'testo', rows: ['#######.', '##....##', '##....##', '#######.', '##....##', '##....##', '#######.', '........'] },
  { id: 0x03, label: 'C', char: 'C', category: 'testo', rows: ['.######.', '##....##', '##......', '##......', '##......', '##....##', '.######.', '........'] },
  { id: 0x04, label: 'D', char: 'D', category: 'testo', rows: ['######..', '##...##.', '##....##', '##....##', '##....##', '##...##.', '######..', '........'] },
  { id: 0x05, label: 'E', char: 'E', category: 'testo', rows: ['########', '##......', '##......', '######..', '##......', '##......', '########', '........'] },
  { id: 0x06, label: 'F', char: 'F', category: 'testo', rows: ['########', '##......', '##......', '######..', '##......', '##......', '##......', '........'] },
  { id: 0x07, label: 'G', char: 'G', category: 'testo', rows: ['.######.', '##....##', '##......', '##..####', '##....##', '##....##', '.######.', '........'] },
  { id: 0x08, label: 'H', char: 'H', category: 'testo', rows: ['##....##', '##....##', '##....##', '########', '##....##', '##....##', '##....##', '........'] },
  { id: 0x09, label: 'I', char: 'I', category: 'testo', rows: ['.######.', '...##...', '...##...', '...##...', '...##...', '...##...', '.######.', '........'] },
  { id: 0x0a, label: 'J', char: 'J', category: 'testo', rows: ['..######', '....##..', '....##..', '....##..', '##..##..', '##..##..', '.####...', '........'] },
  { id: 0x0b, label: 'K', char: 'K', category: 'testo', rows: ['##...##.', '##..##..', '##.##...', '####....', '##.##...', '##..##..', '##...##.', '........'] },
  { id: 0x0c, label: 'L', char: 'L', category: 'testo', rows: ['##......', '##......', '##......', '##......', '##......', '##......', '########', '........'] },
  { id: 0x0d, label: 'M', char: 'M', category: 'testo', rows: ['##....##', '###..###', '########', '##.##.##', '##....##', '##....##', '##....##', '........'] },
  { id: 0x0e, label: 'N', char: 'N', category: 'testo', rows: ['##....##', '###...##', '####..##', '##.##.##', '##..####', '##...###', '##....##', '........'] },
  { id: 0x0f, label: 'O', char: 'O', category: 'testo', rows: ['.######.', '##....##', '##....##', '##....##', '##....##', '##....##', '.######.', '........'] },
  { id: 0x10, label: 'P', char: 'P', category: 'testo', rows: ['#######.', '##....##', '##....##', '#######.', '##......', '##......', '##......', '........'] },
  { id: 0x11, label: 'Q', char: 'Q', category: 'testo', rows: ['.######.', '##....##', '##....##', '##....##', '##.##.##', '##..##..', '.#####.#', '........'] },
  { id: 0x12, label: 'R', char: 'R', category: 'testo', rows: ['#######.', '##....##', '##....##', '#######.', '##.##...', '##..##..', '##...##.', '........'] },
  { id: 0x13, label: 'S', char: 'S', category: 'testo', rows: ['.######.', '##....##', '##......', '.######.', '......##', '##....##', '.######.', '........'] },
  { id: 0x14, label: 'T', char: 'T', category: 'testo', rows: ['########', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '........'] },
  { id: 0x15, label: 'U', char: 'U', category: 'testo', rows: ['##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '.######.', '........'] },
  { id: 0x16, label: 'V', char: 'V', category: 'testo', rows: ['##....##', '##....##', '##....##', '##....##', '.##..##.', '..####..', '...##...', '........'] },
  { id: 0x17, label: 'W', char: 'W', category: 'testo', rows: ['##....##', '##....##', '##....##', '##.##.##', '########', '###..###', '##....##', '........'] },
  { id: 0x18, label: 'X', char: 'X', category: 'testo', rows: ['##....##', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##', '........'] },
  { id: 0x19, label: 'Y', char: 'Y', category: 'testo', rows: ['##....##', '.##..##.', '..####..', '...##...', '...##...', '...##...', '...##...', '........'] },
  { id: 0x1a, label: 'Z', char: 'Z', category: 'testo', rows: ['########', '.....##.', '....##..', '...##...', '..##....', '.##.....', '########', '........'] },
  { id: 0x30, label: '0', char: '0', category: 'numeri', rows: ['.######.', '##...###', '##..#.##', '##.#..##', '###...##', '##....##', '.######.', '........'] },
  { id: 0x31, label: '1', char: '1', category: 'numeri', rows: ['...##...', '..###...', '...##...', '...##...', '...##...', '...##...', '.######.', '........'] },
  { id: 0x32, label: '2', char: '2', category: 'numeri', rows: ['.######.', '##....##', '.....##.', '..####..', '.##.....', '##......', '########', '........'] },
  { id: 0x33, label: '3', char: '3', category: 'numeri', rows: ['.######.', '##....##', '......##', '..#####.', '......##', '##....##', '.######.', '........'] },
  { id: 0x34, label: '4', char: '4', category: 'numeri', rows: ['....###.', '...####.', '..##.##.', '.##..##.', '########', '.....##.', '.....##.', '........'] },
  { id: 0x35, label: '5', char: '5', category: 'numeri', rows: ['########', '##......', '#######.', '......##', '......##', '##....##', '.######.', '........'] },
  { id: 0x36, label: '6', char: '6', category: 'numeri', rows: ['.######.', '##......', '#######.', '##....##', '##....##', '##....##', '.######.', '........'] },
  { id: 0x37, label: '7', char: '7', category: 'numeri', rows: ['########', '##...##.', '....##..', '...##...', '..##....', '..##....', '..##....', '........'] },
  { id: 0x38, label: '8', char: '8', category: 'numeri', rows: ['.######.', '##....##', '##....##', '.######.', '##....##', '##....##', '.######.', '........'] },
  { id: 0x39, label: '9', char: '9', category: 'numeri', rows: ['.######.', '##....##', '##....##', '.#######', '......##', '.....##.', '.#####..', '........'] },
  { id: 0x21, label: '!', char: '!', category: 'numeri', rows: ['...##...', '...##...', '...##...', '...##...', '...##...', '........', '...##...', '........'] },
  { id: 0x2b, label: '+', char: '+', category: 'numeri', rows: ['........', '...##...', '...##...', '.######.', '...##...', '...##...', '........', '........'] },
  { id: 0x2d, label: '-', char: '-', category: 'numeri', rows: ['........', '........', '........', '.######.', '........', '........', '........', '........'] },
  { id: 0x2f, label: '/', char: '/', category: 'numeri', rows: ['......##', '.....##.', '....##..', '...##...', '..##....', '.##.....', '##......', '........'] },
  { id: 0x3a, label: ':', char: ':', category: 'numeri', rows: ['........', '..##....', '..##....', '........', '..##....', '..##....', '........', '........'] },
  { id: 0x3d, label: '=', char: '=', category: 'numeri', rows: ['........', '........', '.######.', '........', '.######.', '........', '........', '........'] },
  { id: 0x3f, label: '?', char: '?', category: 'numeri', rows: ['.######.', '##....##', '.....##.', '...###..', '...##...', '........', '...##...', '........'] },

  // Tile grafici UDG base pronti per Schermi e Mappe dei Livelli
  { id: 0x60, label: 'Muro Mattoni', category: 'grafica', rows: ['########', '##....##', '##....##', '########', '....##..', '....##..', '########', '..##....'] },
  { id: 0x61, label: 'Blocco Solido', category: 'grafica', rows: ['########', '#.######', '#.######', '#.######', '#.######', '#.######', '#.......', '########'] },
  { id: 0x62, label: 'Piattaforma', category: 'grafica', rows: ['########', '########', '.#.#.#.#', '........', '........', '........', '........', '........'] },
  { id: 0x63, label: 'Scala', category: 'grafica', rows: ['##....##', '########', '##....##', '##....##', '########', '##....##', '##....##', '########'] },
  { id: 0x64, label: 'Moneta / Gemma', category: 'grafica', rows: ['..####..', '.######.', '##.##.##', '##.##.##', '##.##.##', '.######.', '..####..', '........'] },
  { id: 0x65, label: 'Spuntoni', category: 'grafica', rows: ['........', '........', '........', '...##...', '..####..', '.##..##.', '########', '########'] },
  { id: 0x66, label: 'Cuore', category: 'grafica', rows: ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...', '........'] },
  { id: 0x67, label: 'Stella', category: 'grafica', rows: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '##....##', '........'] },
  { id: 0x68, label: 'Linea Orizz.', category: 'grafica', rows: ['........', '........', '........', '########', '########', '........', '........', '........'] },
  { id: 0x69, label: 'Linea Vert.', category: 'grafica', rows: ['...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...'] },
  { id: 0x6a, label: 'Angolo Sup-Sx', category: 'grafica', rows: ['........', '........', '........', '...#####', '...#####', '...##...', '...##...', '...##...'] },
  { id: 0x6b, label: 'Angolo Sup-Dx', category: 'grafica', rows: ['........', '........', '........', '#####...', '#####...', '...##...', '...##...', '...##...'] },
  { id: 0x6c, label: 'Angolo Inf-Sx', category: 'grafica', rows: ['...##...', '...##...', '...##...', '...#####', '...#####', '........', '........', '........'] },
  { id: 0x6d, label: 'Angolo Inf-Dx', category: 'grafica', rows: ['...##...', '...##...', '...##...', '#####...', '#####...', '........', '........', '........'] },
  { id: 0x6e, label: 'Acqua / Onda', category: 'grafica', rows: ['........', '.##...##', '#..#.#..', '....#...', '.##...##', '#..#.#..', '....#...', '........'] },
  { id: 0x6f, label: 'Albero / Cesp.', category: 'grafica', rows: ['..####..', '.######.', '########', '########', '.######.', '...##...', '...##...', '.######.'] },
];

export const FROG_GLYPH_TILES: CharTile[] = Object.entries(FROG_GLYPH_BYTES)
  .map(([idStr, bytes]) => {
    const id = Number(idStr);
    return {
      id,
      label: FROG_GLYPH_LABELS[id] ?? `Frog $${id.toString(16).toUpperCase()}`,
      category: 'grafica' as const,
      pixels: bytesToGrid(bytes),
    };
  })
  .sort((a, b) => a.id - b.id);

export const DK_GLYPH_TILES: CharTile[] = Object.entries(DK_GLYPH_BYTES)
  .map(([idStr, bytes]) => {
    const id = Number(idStr);
    return {
      id,
      label: DK_GLYPH_LABELS[id] ?? `DK $${id.toString(16).toUpperCase()}`,
      category: 'grafica' as const,
      pixels: bytesToGrid(bytes),
    };
  })
  .sort((a, b) => a.id - b.id);

export function mergeFrogCharset(current: CharTile[]): CharTile[] {
  const byId = new Map<number, CharTile>(current.map((t) => [t.id, t]));
  for (const tile of FROG_GLYPH_TILES) {
    byId.set(tile.id, {
      ...tile,
      pixels: tile.pixels.map((r) => [...r]),
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

export function mergeDonkeyKongCharset(current: CharTile[]): CharTile[] {
  const byId = new Map<number, CharTile>(current.map((t) => [t.id, t]));
  for (const tile of DK_GLYPH_TILES) {
    byId.set(tile.id, {
      ...tile,
      pixels: tile.pixels.map((r) => [...r]),
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

export function createInitialCharset(): CharTile[] {
  return BASE_GLYPHS.map((g) => ({
    id: g.id,
    label: g.label,
    char: g.char,
    category: g.category,
    pixels: rowsToGrid(g.rows),
  }));
}

export function createInitialCharsetForProject(slug: string): CharTile[] {
  const base = createInitialCharset();
  if (slug === 'frog') return mergeFrogCharset(base);
  if (slug === 'donkey-kong') return mergeDonkeyKongCharset(base);
  return base;
}

export function charGridToAcmeBytes(tile: CharTile): string {
  const hexId = `$${tile.id.toString(16).toUpperCase().padStart(2, '0')}`;
  const bytes = tile.pixels.map((row) => {
    const bits = row.join('');
    return `%${bits}`;
  });
  return `    ; Carattere ${hexId} (${tile.label})\n    !byte ${bytes.join(', ')}`;
}

export function drawCharTileToCanvas(
  ctx: CanvasRenderingContext2D,
  tile: CharTile | undefined,
  x: number,
  y: number,
  fgHex: string,
  scale = 1
) {
  if (!tile) return;
  ctx.fillStyle = fgHex;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (tile.pixels[r]?.[c]) {
        ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }
}
