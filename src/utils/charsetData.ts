import { FROG_GLYPH_BYTES, FROG_GLYPH_LABELS } from './frogPresets';
import { DK_GLYPH_BYTES, DK_GLYPH_LABELS } from './dkPresets';
import {
  bytesToGrid,
  charGridToAcmeBytes,
  createInitialCharset,
  PONG_GLYPH_BYTES,
  type CharTile,
} from '../core/baseCharset';

export { charGridToAcmeBytes, createInitialCharset, PONG_GLYPH_BYTES };
export type { CharTile };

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



const PONG_GLYPH_LABELS: Record<number, string> = {
  0x40: 'Tavolo Angolo Sup-Sx',
  0x41: 'Tavolo Sponda Sup',
  0x42: 'Tavolo Angolo Sup-Dx',
  0x43: 'Linea Fondo Sx',
  0x44: 'Linea Fondo Dx',
  0x45: 'Tavolo Angolo Inf-Sx',
  0x46: 'Tavolo Sponda Inf',
  0x47: 'Tavolo Angolo Inf-Dx',
  0x48: 'Rete Centrale',
  0x49: 'Palo Rete',
  0x4a: 'Punto Servizio',
  0x4b: 'Trofeo Match',
  0x4c: 'Diamante Campo',
  0x4d: 'Bordo Scoreboard',
};

export const PONG_GLYPH_TILES: CharTile[] = Object.entries(PONG_GLYPH_BYTES)
  .map(([idStr, bytes]) => {
    const id = Number(idStr);
    return {
      id,
      label: PONG_GLYPH_LABELS[id] ?? `Pong $${id.toString(16).toUpperCase()}`,
      category: 'grafica' as const,
      pixels: bytesToGrid(bytes),
    };
  })
  .sort((a, b) => a.id - b.id);

export function mergePongCharset(current: CharTile[]): CharTile[] {
  const byId = new Map<number, CharTile>(current.map((t) => [t.id, t]));
  for (const tile of PONG_GLYPH_TILES) {
    byId.set(tile.id, {
      ...tile,
      pixels: tile.pixels.map((r) => [...r]),
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

export function createInitialCharsetForProject(slug: string): CharTile[] {
  const base = createInitialCharset();
  if (slug === 'frog') return mergeFrogCharset(base);
  if (slug === 'donkey-kong') return mergeDonkeyKongCharset(base);
  if (slug === 'ping-pong') return mergePongCharset(base);
  return base;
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
