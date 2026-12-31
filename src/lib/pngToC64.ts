import { C64_PALETTE } from '../data/c64Palette';
import {
  CHAR_BANK_SIZE,
  CHAR_SIZE,
  CharGlyph,
  SPRITE_H,
  SPRITE_MC_W,
  SPRITE_W,
  SpriteAsset,
} from './assetTypes';

const PALETTE_RGB: [number, number, number][] = C64_PALETTE.map((c) => {
  const clean = c.hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
});

/** Converte RGB 8-bit nell'indice VIC-II (0..15) piu vicino per distanza euclidea. */
export function rgbToC64ColorIndex(r: number, g: number, b: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    const dist = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Ricampionamento nearest-neighbor per preservare pixel art nitidi prima della quantizzazione C64. */
export function resampleRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8ClampedArray {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) {
    throw new Error('Dimensioni immagine non valide per il ricampionamento.');
  }
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(src);
  }
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / dstW));
      const si = (sy * srcW + sx) * 4;
      const di = (y * dstW + x) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = src[si + 3];
    }
  }
  return out;
}

export interface PngSpriteOptions {
  id?: string;
  name?: string;
  multicolor?: boolean;
  threshold?: number;
}

/** Converte buffer RGBA di dimensioni arbitrarie in uno SpriteAsset C64 24x21 Hi-Res o 12x21 Multicolor. */
export function rgbaToSpriteAsset(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: PngSpriteOptions = {}
): SpriteAsset {
  const multicolor = Boolean(options.multicolor);
  const threshold = options.threshold ?? 110;
  const targetW = multicolor ? SPRITE_MC_W : SPRITE_W;
  const scaled = resampleRgba(rgba, srcW, srcH, targetW, SPRITE_H);

  // Conta i colori VIC-II opachi per stimare palette sprite
  const colorCounts = new Map<number, number>();
  const c64Grid: number[][] = Array.from({ length: SPRITE_H }, () => Array(targetW).fill(-1));

  for (let y = 0; y < SPRITE_H; y++) {
    for (let x = 0; x < targetW; x++) {
      const off = (y * targetW + x) * 4;
      const r = scaled[off];
      const g = scaled[off + 1];
      const b = scaled[off + 2];
      const a = scaled[off + 3];
      if (a < 128) {
        c64Grid[y][x] = -1;
        continue;
      }
      const lum = (r * 299 + g * 587 + b * 114) / 1000;
      const idx = rgbToC64ColorIndex(r, g, b);
      // In assenza di trasparenza alpha, pixel molto scuri con nero sono sfondo potenziale
      c64Grid[y][x] = idx === 0 && lum < Math.min(threshold, 45) ? -1 : idx;
      if (c64Grid[y][x] >= 0) {
        colorCounts.set(idx, (colorCounts.get(idx) ?? 0) + 1);
      }
    }
  }

  const sortedColors = [...colorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([idx]) => idx);

  if (multicolor) {
    const mcColor1 = sortedColors[0] ?? 1;
    const spriteColor = sortedColors[1] ?? sortedColors[0] ?? 3;
    const mcColor2 = sortedColors[2] ?? sortedColors[1] ?? 2;

    const mapToMcBucket = (cIdx: number): number => {
      if (cIdx < 0) return 0;
      if (cIdx === mcColor1) return 1;
      if (cIdx === spriteColor) return 2;
      if (cIdx === mcColor2) return 3;
      const candidates: [number, number][] = [
        [1, mcColor1],
        [2, spriteColor],
        [3, mcColor2],
      ];
      let bestBucket = 2;
      let bestDist = Number.POSITIVE_INFINITY;
      const [cr, cg, cb] = PALETTE_RGB[cIdx] ?? [255, 255, 255];
      for (const [bucket, palIdx] of candidates) {
        const [pr, pg, pb] = PALETTE_RGB[palIdx];
        const d = (cr - pr) ** 2 + (cg - pg) ** 2 + (cb - pb) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestBucket = bucket;
        }
      }
      return bestBucket;
    };

    const pixels = c64Grid.map((row) => row.map(mapToMcBucket));
    return {
      id: options.id ?? `spr-png-${Date.now()}`,
      name: (options.name || 'png_sprite_mc').replace(/[^a-zA-Z0-9_]/g, '_'),
      multicolor: true,
      pixels,
      spriteColor,
      mcColor1,
      mcColor2,
      bgColor: 0,
    };
  }

  const spriteColor = sortedColors[0] ?? 7;
  const pixels = Array.from({ length: SPRITE_H }, (_, y) =>
    Array.from({ length: SPRITE_W }, (_, x) => {
      const off = (y * SPRITE_W + x) * 4;
      const r = scaled[off];
      const g = scaled[off + 1];
      const b = scaled[off + 2];
      const a = scaled[off + 3];
      const lum = (r * 299 + g * 587 + b * 114) / 1000;
      return a >= 128 && lum >= threshold ? 1 : 0;
    })
  );

  return {
    id: options.id ?? `spr-png-${Date.now()}`,
    name: (options.name || 'png_sprite').replace(/[^a-zA-Z0-9_]/g, '_'),
    multicolor: false,
    pixels,
    spriteColor,
    mcColor1: 1,
    mcColor2: 2,
    bgColor: 6,
  };
}

export interface PngCharsetOptions {
  maxGlyphs?: number;
  threshold?: number;
  baseName?: string;
}

/** Converte un buffer RGBA (es. tileset PNG) in glifi 8x8 compatibili con CharPad (fino a 16). */
export function rgbaToCharGlyphs(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: PngCharsetOptions = {}
): CharGlyph[] {
  const maxGlyphs = options.maxGlyphs ?? CHAR_BANK_SIZE;
  const threshold = options.threshold ?? 110;
  const baseName = options.baseName ?? 'png_char';

  const cols = Math.max(1, Math.min(16, Math.round(srcW / CHAR_SIZE) || 1));
  const rows = Math.max(1, Math.min(16, Math.round(srcH / CHAR_SIZE) || 1));
  const normW = cols * CHAR_SIZE;
  const normH = rows * CHAR_SIZE;
  const aligned = resampleRgba(rgba, srcW, srcH, normW, normH);

  const glyphs: CharGlyph[] = [];
  for (let cy = 0; cy < rows && glyphs.length < maxGlyphs; cy++) {
    for (let cx = 0; cx < cols && glyphs.length < maxGlyphs; cx++) {
      const pixels = Array.from({ length: CHAR_SIZE }, (_, y) =>
        Array.from({ length: CHAR_SIZE }, (_, x) => {
          const px = cx * CHAR_SIZE + x;
          const py = cy * CHAR_SIZE + y;
          const off = (py * normW + px) * 4;
          const r = aligned[off];
          const g = aligned[off + 1];
          const b = aligned[off + 2];
          const a = aligned[off + 3];
          const lum = (r * 299 + g * 587 + b * 114) / 1000;
          return a >= 128 && lum >= threshold ? 1 : 0;
        })
      );
      const idx = glyphs.length;
      glyphs.push({
        index: idx,
        name: `${baseName}_${idx}`,
        pixels,
      });
    }
  }
  return glyphs;
}

/** Decodifica un File immagine del browser tramite Canvas 2D e restituisce i pixel RGBA grezzi. */
export async function decodeImageFileToRgba(
  file: File
): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  if (typeof document === 'undefined') {
    throw new Error('Decodifica File PNG disponibile solo nel browser.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Impossibile leggere l'immagine "${file.name}".`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contesto Canvas 2D non disponibile.');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { rgba: data.data, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
