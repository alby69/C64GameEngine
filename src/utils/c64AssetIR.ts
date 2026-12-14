import { C64_PALETTE, C64Color } from '../core/c64Types';
import type { AssetLicense, LegoManifestAsset } from '../data/legoRegistry';

export type C64PaletteId = 'studio' | 'pepto' | 'vice';

export type C64AssetKind = 'sprite' | 'charset' | 'tilemap' | 'screen' | 'bitmap';
export type C64AssetMode = 'hires' | 'multicolor';
export type C64FitMode = 'pixel-exact' | 'contain' | 'cover' | 'stretch';
export type C64ResampleMode = 'nearest' | 'area-average';
export type C64DitherMode = 'none' | 'ordered';

export type C64LicenseClass =
  | 'free-reuse'
  | 'attribution'
  | 'restricted-terms'
  | 'own'
  | 'unknown';

export type C64LicenseId =
  | 'CC0'
  | 'CC-BY-3.0'
  | 'CC-BY-4.0'
  | 'CC-BY-SA-4.0'
  | 'public-domain'
  | 'own'
  | 'restricted-terms'
  | 'unknown';

export type C64ConstraintCode =
  | 'SPR-001'
  | 'SPR-002'
  | 'SPR-003'
  | 'SPR-004'
  | 'CHR-001'
  | 'CHR-002'
  | 'MAP-001'
  | 'MEM-001'
  | 'LIC-001'
  | 'LIC-002'
  | 'LIC-003';

export interface C64ConstraintIssue {
  code: C64ConstraintCode;
  severity: 'error' | 'warning';
  message: string;
  suggestion: string;
}

export interface C64AssetProvenance {
  source: {
    type: 'library' | 'upload' | 'url';
    ref: string;
    url?: string;
    retrievedOn: string;
  };
  author: string;
  license: {
    id: C64LicenseId;
    class: C64LicenseClass;
    attributionRequired: boolean;
    attributionText?: string;
    overrideAccepted?: boolean;
  };
  hash: string;
  importer: {
    name: string;
    version: string;
    options?: Record<string, unknown>;
  };
}

export interface C64AssetFrame {
  rows: number[][]; // Sprite: 21x24 (0/1) oppure 21x12 (0..3)
}

export interface C64AssetTile {
  id: number;
  pixels: number[][]; // 8x8 (0/1) hires o 8x4 (0..3) multicolor
  cellColor: number;
}

export interface C64Asset {
  schema: 'c64asset/1';
  id: string;
  kind: C64AssetKind;
  mode: C64AssetMode;
  size: { w: number; h: number; frames?: number };
  colors: {
    palette: C64PaletteId;
    own: number;
    shared?: [number, number]; // [MCOL0, MCOL1]
    multicolorShared?: [number, number, number]; // [BG, MC1, MC2] per charset
  };
  frames?: C64AssetFrame[];
  tiles?: C64AssetTile[];
  screenMap?: number[][];
  colorMap?: number[][];
  provenance: C64AssetProvenance;
  constraints: {
    status: 'ok' | 'warn' | 'error';
    issues: C64ConstraintIssue[];
  };
}

export interface CatalogEntry {
  id: string;
  title: string;
  author: string;
  sourceUrl: string;
  license: {
    id: C64LicenseId;
    class: C64LicenseClass;
    attributionRequired: boolean;
    attributionText?: string;
  };
  kind: C64AssetKind;
  mode: C64AssetMode;
  size: { w: number; h: number; frames?: number };
  tags: string[];
  preview?: string;
  hash: string;
  reviewedOn: string;
  reviewedBy: string;
}

export interface AssetCatalogFile {
  schemaVersion: 1;
  updatedOn: string;
  assets: CatalogEntry[];
}

export const ALLOWED_LICENSE_CLASSES = new Set<C64LicenseClass>([
  'free-reuse',
  'attribution',
  'restricted-terms',
  'own',
  'unknown',
]);

export const ALLOWED_LICENSE_IDS = new Set<C64LicenseId>([
  'CC0',
  'CC-BY-3.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'public-domain',
  'own',
  'restricted-terms',
  'unknown',
]);

const PEPTO_HEX: string[] = [
  '#000000', '#FFFFFF', '#68372B', '#70A4B2',
  '#6F3D86', '#588D43', '#352879', '#B8C76F',
  '#6F4F25', '#433900', '#9A6759', '#444444',
  '#6C6C6C', '#9AD284', '#6C5EB5', '#959595',
];

const VICE_HEX: string[] = [
  '#000000', '#FDFDFD', '#933A4C', '#67B8C5',
  '#9445A4', '#58A74E', '#403497', '#D6DC6B',
  '#966134', '#5A4A10', '#C5707D', '#525252',
  '#7D7D7D', '#9BE091', '#7A6EE0', '#B0B0B0',
];

export const C64_PALETTES: Record<C64PaletteId, C64Color[]> = {
  studio: C64_PALETTE,
  pepto: C64_PALETTE.map((c, idx) => ({ ...c, hex: PEPTO_HEX[idx] ?? c.hex })),
  vice: C64_PALETTE.map((c, idx) => ({ ...c, hex: VICE_HEX[idx] ?? c.hex })),
};

// Conversione sRGB -> CIE Lab per distanza colore percettiva (Delta E CIE76)
interface LabColor {
  L: number;
  a: number;
  b: number;
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function rgbToLab(r: number, g: number, b: number): LabColor {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  // D65 reference white
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

const PALETTE_LAB_CACHE = new Map<C64PaletteId, LabColor[]>();

function getPaletteLabs(paletteId: C64PaletteId): LabColor[] {
  const cached = PALETTE_LAB_CACHE.get(paletteId);
  if (cached) return cached;
  const labs = C64_PALETTES[paletteId].map((c) => {
    const [r, g, b] = parseHexRgb(c.hex);
    return rgbToLab(r, g, b);
  });
  PALETTE_LAB_CACHE.set(paletteId, labs);
  return labs;
}

export function labDistanceSq(a: LabColor, b: LabColor): number {
  const dL = a.L - b.L;
  const da = a.a - b.a;
  const db = a.b - b.b;
  return dL * dL + da * da + db * db;
}

export function nearestC64ColorLab(
  r: number,
  g: number,
  b: number,
  paletteId: C64PaletteId = 'studio'
): { colorId: number; distanceSq: number } {
  const target = rgbToLab(r, g, b);
  const labs = getPaletteLabs(paletteId);
  let bestId = 0;
  let bestDist = Infinity;
  for (let i = 0; i < labs.length; i++) {
    const d = labDistanceSq(target, labs[i]);
    if (d < bestDist) {
      bestDist = d;
      bestId = i;
    }
  }
  return { colorId: bestId, distanceSq: bestDist };
}

export interface RgbaBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface SpriteConvertOptions {
  id?: string;
  mode: C64AssetMode;
  fit?: C64FitMode;
  resample?: C64ResampleMode;
  dither?: C64DitherMode;
  palette?: C64PaletteId;
  alphaThreshold?: number;
  transparentColorHex?: string; // Opzionale per immagini prive di canale alpha
  sharedColors?: [number, number]; // [MCOL0, MCOL1] opzionali bloccati manualmente
  author?: string;
  sourceRef?: string;
  license?: Partial<C64AssetProvenance['license']>;
}

export interface SpriteConvertOutput {
  asset: C64Asset;
  mode: C64AssetMode;
  pixels: number[][]; // 21x24 (0/1) o 21x12 (0..3)
  primaryColor: number;
  mcol0: number;
  mcol1: number;
  distinctColors: number;
  errorPixels: number;
  totalError: number;
  errorMask: boolean[][]; // 21x24 o 21x12: pixel modificati rispetto all'originale campionato (GFX-CNV-11)
  sampledBuffer: RgbaBuffer; // Originale campionato alle dimensioni target per confronto affiancato
  warning: string | null;
}

export const MAX_IMAGE_DIM = 4096;

function assertValidRgbaBounds(buf: RgbaBuffer): void {
  if (
    !Number.isFinite(buf.width) ||
    !Number.isFinite(buf.height) ||
    buf.width <= 0 ||
    buf.height <= 0 ||
    buf.width > MAX_IMAGE_DIM ||
    buf.height > MAX_IMAGE_DIM
  ) {
    throw new Error(
      `Dimensioni immagine fuori limiti (${buf.width}x${buf.height}; max ${MAX_IMAGE_DIM}x${MAX_IMAGE_DIM}).`
    );
  }
  if (buf.data.length < buf.width * buf.height * 4) {
    throw new Error('Buffer RGBA incompleto o corrotto.');
  }
}

export function resolveFitMode(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  requested?: C64FitMode,
  doubleWidthPixel = false
): C64FitMode {
  if (requested) return requested;
  if (srcW === dstW && srcH === dstH) return 'pixel-exact';
  if (doubleWidthPixel && srcW === dstW * 2 && srcH === dstH) return 'pixel-exact';
  return 'contain';
}

export function resampleRgbaBuffer(
  src: RgbaBuffer,
  dstW: number,
  dstH: number,
  fit: C64FitMode,
  resample: C64ResampleMode = 'nearest',
  doubleWidthPixel = false
): RgbaBuffer {
  assertValidRgbaBounds(src);
  const out = new Uint8ClampedArray(dstW * dstH * 4);

  // Calcola il rettangolo sorgente/destinazione in spazio visivo (tenendo conto del pixel 2:1 in multicolor)
  const visDstW = doubleWidthPixel ? dstW * 2 : dstW;
  const visDstH = dstH;

  let drawX = 0;
  let drawY = 0;
  let drawW = visDstW;
  let drawH = visDstH;

  if (fit === 'pixel-exact') {
    const sampleScaleX = src.width === visDstW && doubleWidthPixel ? 2 : 1;
    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        const sx = Math.min(src.width - 1, Math.floor(x * sampleScaleX));
        const sy = Math.min(src.height - 1, y);
        if (x * sampleScaleX < src.width && y < src.height) {
          const si = (sy * src.width + sx) * 4;
          const di = (y * dstW + x) * 4;
          out[di] = src.data[si];
          out[di + 1] = src.data[si + 1];
          out[di + 2] = src.data[si + 2];
          out[di + 3] = src.data[si + 3];
        }
      }
    }
    return { width: dstW, height: dstH, data: out };
  }

  if (fit === 'contain' || fit === 'cover') {
    const scaleX = visDstW / src.width;
    const scaleY = visDstH / src.height;
    const scale = fit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
    drawW = src.width * scale;
    drawH = src.height * scale;
    drawX = (visDstW - drawW) / 2;
    drawY = (visDstH - drawH) / 2;
  }

  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const vx = doubleWidthPixel ? x * 2 + 1 : x + 0.5;
      const vy = y + 0.5;
      const u = (vx - drawX) / drawW;
      const v = (vy - drawY) / drawH;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;

      const di = (y * dstW + x) * 4;
      if (resample === 'nearest') {
        const sx = Math.min(src.width - 1, Math.max(0, Math.floor(u * src.width)));
        const sy = Math.min(src.height - 1, Math.max(0, Math.floor(v * src.height)));
        const si = (sy * src.width + sx) * 4;
        out[di] = src.data[si];
        out[di + 1] = src.data[si + 1];
        out[di + 2] = src.data[si + 2];
        out[di + 3] = src.data[si + 3];
      } else {
        const x0 = Math.max(0, Math.floor(((vx - (doubleWidthPixel ? 1 : 0.5) - drawX) / drawW) * src.width));
        const x1 = Math.min(src.width, Math.max(x0 + 1, Math.ceil(((vx + (doubleWidthPixel ? 1 : 0.5) - drawX) / drawW) * src.width)));
        const y0 = Math.max(0, Math.floor(((y - drawY) / drawH) * src.height));
        const y1 = Math.min(src.height, Math.max(y0 + 1, Math.ceil(((y + 1 - drawY) / drawH) * src.height)));
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sa = 0;
        let cnt = 0;
        for (let sy = y0; sy < y1; sy++) {
          for (let sx = x0; sx < x1; sx++) {
            const si = (sy * src.width + sx) * 4;
            sr += src.data[si];
            sg += src.data[si + 1];
            sb += src.data[si + 2];
            sa += src.data[si + 3];
            cnt++;
          }
        }
        if (cnt > 0) {
          out[di] = Math.round(sr / cnt);
          out[di + 1] = Math.round(sg / cnt);
          out[di + 2] = Math.round(sb / cnt);
          out[di + 3] = Math.round(sa / cnt);
        }
      }
    }
  }

  return { width: dstW, height: dstH, data: out };
}

function sampleTransparency(
  r: number,
  g: number,
  b: number,
  a: number,
  alphaThreshold: number,
  transparentRgb: [number, number, number] | null
): boolean {
  if (a < alphaThreshold) return true;
  if (transparentRgb) {
    return (
      Math.abs(r - transparentRgb[0]) <= 3 &&
      Math.abs(g - transparentRgb[1]) <= 3 &&
      Math.abs(b - transparentRgb[2]) <= 3
    );
  }
  return false;
}

function buildDefaultProvenance(
  importerName: string,
  options: SpriteConvertOptions | Record<string, unknown>,
  license?: Partial<C64AssetProvenance['license']>,
  author?: string,
  sourceRef?: string
): C64AssetProvenance {
  const licClass: C64LicenseClass = license?.class ?? 'own';
  const licId: C64LicenseId = license?.id ?? (licClass === 'own' ? 'own' : 'unknown');
  return {
    source: {
      type: 'upload',
      ref: sourceRef ?? 'local-upload',
      retrievedOn: new Date().toISOString().slice(0, 10),
    },
    author: author ?? 'Utente Studio',
    license: {
      id: licId,
      class: licClass,
      attributionRequired: license?.attributionRequired ?? licClass === 'attribution',
      attributionText: license?.attributionText,
      overrideAccepted: license?.overrideAccepted,
    },
    hash: `sha256:${Math.abs(JSON.stringify(options).length * 2654435761).toString(16).padStart(16, '0')}`,
    importer: {
      name: importerName,
      version: '1.0.0',
      options: options as Record<string, unknown>,
    },
  };
}

/**
 * Converte un buffer RGBA puro in sprite C64 (24x21 hires o 12x21 multicolor) + IR C64Asset.
 * Fix L1..L5: il nero (#000000) resta colore valido 0; trasparenza solo da alpha o colore esplicito.
 */
export function convertRgbaToC64Sprite(
  input: RgbaBuffer,
  options: SpriteConvertOptions
): SpriteConvertOutput {
  assertValidRgbaBounds(input);
  const mode = options.mode;
  const palette = options.palette ?? 'studio';
  const alphaThreshold = options.alphaThreshold ?? 64;
  const transparentRgb = options.transparentColorHex
    ? parseHexRgb(options.transparentColorHex)
    : null;
  const dstW = mode === 'multicolor' ? 12 : 24;
  const dstH = 21;
  const fit = resolveFitMode(
    input.width,
    input.height,
    dstW,
    dstH,
    options.fit,
    mode === 'multicolor'
  );
  const sampled = resampleRgbaBuffer(
    input,
    dstW,
    dstH,
    fit,
    options.resample ?? 'nearest',
    mode === 'multicolor'
  );

  const labs = getPaletteLabs(palette);
  const opaqueLabGrid: (LabColor | null)[][] = [];
  const rawC64Ids: number[][] = [];
  const counts = new Map<number, number>();
  const issues: C64ConstraintIssue[] = [];

  // Segnala proporzioni significativamente diverse da 24:21 (SPR-004)
  const srcRatio = input.width / input.height;
  const targetRatio = 24 / 21;
  if (Math.abs(srcRatio - targetRatio) > 0.35 && fit !== 'pixel-exact') {
    issues.push({
      code: 'SPR-004',
      severity: 'warning',
      message: `Proporzioni sorgente (${input.width}x${input.height}) diverse da 24:21.`,
      suggestion: 'Verifica la modalità di adattamento contain/cover prima di esportare.',
    });
  }

  const dither = options.dither ?? 'none';
  const BAYER_2X2 = [
    [-20, 20],
    [10, -10],
  ];

  for (let y = 0; y < dstH; y++) {
    const labRow: (LabColor | null)[] = [];
    const idRow: number[] = [];
    for (let x = 0; x < dstW; x++) {
      const idx = (y * dstW + x) * 4;
      const r = sampled.data[idx];
      const g = sampled.data[idx + 1];
      const b = sampled.data[idx + 2];
      const a = sampled.data[idx + 3];
      if (sampleTransparency(r, g, b, a, alphaThreshold, transparentRgb)) {
        labRow.push(null);
        idRow.push(-1);
        continue;
      }
      const dBias = dither === 'ordered' ? BAYER_2X2[y & 1][x & 1] : 0;
      const dr = Math.min(255, Math.max(0, r + dBias));
      const dg = Math.min(255, Math.max(0, g + dBias));
      const db = Math.min(255, Math.max(0, b + dBias));
      labRow.push(rgbToLab(dr, dg, db));
      const { colorId } = nearestC64ColorLab(dr, dg, db, palette);
      idRow.push(colorId);
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
    opaqueLabGrid.push(labRow);
    rawC64Ids.push(idRow);
  }

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const distinctColors = ranked.length;

  if (mode === 'hires') {
    const primaryColor = ranked[0]?.[0] ?? 1;
    const pixels = rawC64Ids.map((row) => row.map((id) => (id >= 0 ? 1 : 0)));
    const errorMask: boolean[][] = Array.from({ length: dstH }, () =>
      Array.from({ length: dstW }, () => false)
    );
    let errorPixels = 0;
    let totalError = 0;
    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        const pxLab = opaqueLabGrid[y][x];
        if (!pxLab) continue;
        if (rawC64Ids[y][x] !== primaryColor) {
          errorPixels++;
          errorMask[y][x] = true;
        }
        totalError += labDistanceSq(pxLab, labs[primaryColor]);
      }
    }
    if (distinctColors > 1) {
      issues.push({
        code: 'SPR-001',
        severity: 'error',
        message: `Sprite hires con ${distinctColors} colori rilevati (massimo 1 + trasparente).`,
        suggestion: 'Passa a modalità multicolor oppure riduci l’immagine a un solo colore pieno.',
      });
    }
    const asset: C64Asset = {
      schema: 'c64asset/1',
      id: options.id ?? 'spr_imported',
      kind: 'sprite',
      mode: 'hires',
      size: { w: 24, h: 21, frames: 1 },
      colors: { palette, own: primaryColor },
      frames: [{ rows: pixels }],
      provenance: buildDefaultProvenance('png', options, options.license, options.author, options.sourceRef),
      constraints: {
        status: issues.some((i) => i.severity === 'error')
          ? 'error'
          : issues.length > 0
          ? 'warn'
          : 'ok',
        issues,
      },
    };
    return {
      asset,
      mode: 'hires',
      pixels,
      primaryColor,
      mcol0: 0,
      mcol1: 0,
      distinctColors,
      errorPixels,
      totalError,
      errorMask,
      sampledBuffer: sampled,
      warning: issues[0]?.message ?? null,
    };
  }

  // Multicolore: scelta ottimale di (own, mcol0, mcol1) che minimizza l'errore percettivo CIE Lab
  const candidates = ranked.slice(0, 6).map(([id]) => id);
  while (candidates.length < 3) {
    const fallback = [1, 15, 2, 0].find((c) => !candidates.includes(c)) ?? 0;
    candidates.push(fallback);
  }

  let bestOwn = candidates[0];
  let bestMc0 = options.sharedColors?.[0] ?? candidates[1] ?? 15;
  let bestMc1 = options.sharedColors?.[1] ?? candidates[2] ?? 2;
  let bestScore = Infinity;

  if (options.sharedColors) {
    const [fixedMc0, fixedMc1] = options.sharedColors;
    bestMc0 = fixedMc0;
    bestMc1 = fixedMc1;
    const ownCandidates = candidates.length > 0 ? candidates : [1];
    for (const ownCand of ownCandidates) {
      let score = 0;
      for (let y = 0; y < dstH; y++) {
        for (let x = 0; x < dstW; x++) {
          const pxLab = opaqueLabGrid[y][x];
          if (!pxLab) continue;
          const d = Math.min(
            labDistanceSq(pxLab, labs[fixedMc0]),
            labDistanceSq(pxLab, labs[ownCand]),
            labDistanceSq(pxLab, labs[fixedMc1])
          );
          score += d;
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestOwn = ownCand;
      }
    }
  } else {
    // Ricerca esatta tra i top candidati (max 6*5*4 = 120 triplette)
    const pool = ranked.slice(0, 6).map(([id]) => id);
    if (pool.length <= 3) {
      bestOwn = pool[0] ?? 1;
      bestMc0 = pool[1] ?? 15;
      bestMc1 = pool[2] ?? 2;
    } else {
      for (let i = 0; i < pool.length; i++) {
        for (let j = 0; j < pool.length; j++) {
          if (j === i) continue;
          for (let k = j + 1; k < pool.length; k++) {
            if (k === i) continue;
            const cOwn = pool[i];
            const cMc0 = pool[j];
            const cMc1 = pool[k];
            let score = 0;
            for (let y = 0; y < dstH; y++) {
              for (let x = 0; x < dstW; x++) {
                const pxLab = opaqueLabGrid[y][x];
                if (!pxLab) continue;
                score += Math.min(
                  labDistanceSq(pxLab, labs[cMc0]),
                  labDistanceSq(pxLab, labs[cOwn]),
                  labDistanceSq(pxLab, labs[cMc1])
                );
              }
            }
            if (score < bestScore) {
              bestScore = score;
              bestOwn = cOwn;
              bestMc0 = cMc0;
              bestMc1 = cMc1;
            }
          }
        }
      }
    }
  }

  let errorPixels = 0;
  let totalError = 0;
  const pixels: number[][] = [];
  const errorMask: boolean[][] = [];
  for (let y = 0; y < dstH; y++) {
    const row: number[] = [];
    const errRow: boolean[] = [];
    for (let x = 0; x < dstW; x++) {
      const pxLab = opaqueLabGrid[y][x];
      if (!pxLab) {
        row.push(0);
        errRow.push(false);
        continue;
      }
      const dMc0 = labDistanceSq(pxLab, labs[bestMc0]); // bit-pair 01 -> 1
      const dOwn = labDistanceSq(pxLab, labs[bestOwn]); // bit-pair 10 -> 2
      const dMc1 = labDistanceSq(pxLab, labs[bestMc1]); // bit-pair 11 -> 3

      let pair = 2;
      let chosenColor = bestOwn;
      let minD = dOwn;
      if (dMc0 < minD) {
        minD = dMc0;
        pair = 1;
        chosenColor = bestMc0;
      }
      if (dMc1 < minD) {
        minD = dMc1;
        pair = 3;
        chosenColor = bestMc1;
      }
      const changed = rawC64Ids[y][x] !== chosenColor;
      if (changed) errorPixels++;
      errRow.push(changed);
      totalError += minD;
      row.push(pair);
    }
    pixels.push(row);
    errorMask.push(errRow);
  }

  if (distinctColors > 3) {
    issues.push({
      code: 'SPR-002',
      severity: 'error',
      message: `Sprite multicolor con ${distinctColors} colori rilevati (max 3 + trasparente). Quantizzato su proprio=${bestOwn}, MCOL0=${bestMc0}, MCOL1=${bestMc1}.`,
      suggestion: 'Riduci la palette sorgente a 3 colori + sfondo trasparente o accetta la quantizzazione ottimale.',
    });
  }

  const asset: C64Asset = {
    schema: 'c64asset/1',
    id: options.id ?? 'spr_imported',
    kind: 'sprite',
    mode: 'multicolor',
    size: { w: 12, h: 21, frames: 1 },
    colors: { palette, own: bestOwn, shared: [bestMc0, bestMc1] },
    frames: [{ rows: pixels }],
    provenance: buildDefaultProvenance('png', options, options.license, options.author, options.sourceRef),
    constraints: {
      status: issues.some((i) => i.severity === 'error')
        ? 'error'
        : issues.length > 0
        ? 'warn'
        : 'ok',
      issues,
    },
  };

  return {
    asset,
    mode: 'multicolor',
    pixels,
    primaryColor: bestOwn,
    mcol0: bestMc0,
    mcol1: bestMc1,
    distinctColors,
    errorPixels,
    totalError,
    errorMask,
    sampledBuffer: sampled,
    warning: issues[0]?.message ?? null,
  };
}

/**
 * Ottimizza MCOL0/MCOL1 comuni a un insieme di sprite multicolor (L6 fix, GFX-CNV-06).
 */
export function convertRgbaSetToC64Sprites(
  inputs: { id: string; buffer: RgbaBuffer }[],
  options: Omit<SpriteConvertOptions, 'id'>
): {
  sharedColors: [number, number];
  results: SpriteConvertOutput[];
  totalError: number;
} {
  if (inputs.length === 0) {
    return { sharedColors: options.sharedColors ?? [15, 2], results: [], totalError: 0 };
  }

  if (options.mode === 'hires' || options.sharedColors) {
    const results = inputs.map((item) =>
      convertRgbaToC64Sprite(item.buffer, { ...options, id: item.id })
    );
    const totalError = results.reduce((acc, r) => acc + r.totalError, 0);
    return {
      sharedColors: options.sharedColors ?? [0, 0],
      results,
      totalError,
    };
  }

  // Raccoglie i colori C64 piu frequenti sull'intero set
  const palette = options.palette ?? 'studio';
  const alphaThreshold = options.alphaThreshold ?? 64;
  const transparentRgb = options.transparentColorHex
    ? parseHexRgb(options.transparentColorHex)
    : null;
  const globalCounts = new Map<number, number>();

  for (const item of inputs) {
    const fit = resolveFitMode(item.buffer.width, item.buffer.height, 12, 21, options.fit, true);
    const sampled = resampleRgbaBuffer(item.buffer, 12, 21, fit, options.resample ?? 'nearest', true);
    for (let i = 0; i < sampled.data.length; i += 4) {
      const r = sampled.data[i];
      const g = sampled.data[i + 1];
      const b = sampled.data[i + 2];
      const a = sampled.data[i + 3];
      if (sampleTransparency(r, g, b, a, alphaThreshold, transparentRgb)) continue;
      const { colorId } = nearestC64ColorLab(r, g, b, palette);
      globalCounts.set(colorId, (globalCounts.get(colorId) ?? 0) + 1);
    }
  }

  const candidatePool = [...globalCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id]) => id);
  while (candidatePool.length < 2) {
    const fb = [15, 2, 1, 0].find((c) => !candidatePool.includes(c)) ?? 0;
    candidatePool.push(fb);
  }

  let bestPair: [number, number] = [candidatePool[0], candidatePool[1]];
  let bestResults: SpriteConvertOutput[] = [];
  let bestError = Infinity;

  for (let i = 0; i < candidatePool.length; i++) {
    for (let j = i + 1; j < candidatePool.length; j++) {
      const pair: [number, number] = [candidatePool[i], candidatePool[j]];
      const trial = inputs.map((item) =>
        convertRgbaToC64Sprite(item.buffer, {
          ...options,
          id: item.id,
          sharedColors: pair,
        })
      );
      const err = trial.reduce((acc, r) => acc + r.totalError, 0);
      if (err < bestError) {
        bestError = err;
        bestPair = pair;
        bestResults = trial;
      }
    }
  }

  return {
    sharedColors: bestPair,
    results: bestResults,
    totalError: bestError,
  };
}

export interface TilesetConvertOptions {
  id?: string;
  mode: C64AssetMode; // 'hires' (8x8) | 'multicolor' (4x8)
  palette?: C64PaletteId;
  bgColor?: number; // Default 0 ($D021)
  multicolorShared?: [number, number]; // [$D022, $D023]
  deduplicate?: boolean;
  detectFlips?: boolean;
  maxChars?: number; // Default 256
  author?: string;
  sourceRef?: string;
  license?: Partial<C64AssetProvenance['license']>;
}

export interface TilesetConvertOutput {
  asset: C64Asset;
  tiles: C64AssetTile[];
  screenMap: number[][];
  colorMap: number[][];
  cellCols: number;
  cellRows: number;
  uniqueCount: number;
  totalCells: number;
  issues: C64ConstraintIssue[];
}

function serializeTilePixels(pixels: number[][]): string {
  return pixels.map((r) => r.join(',')).join(';');
}

function flipTilePixels(pixels: number[][], flipX: boolean, flipY: boolean): number[][] {
  const h = pixels.length;
  const w = pixels[0]?.length ?? 0;
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (__, x) => {
      const sy = flipY ? h - 1 - y : y;
      const sx = flipX ? w - 1 - x : x;
      return pixels[sy][sx];
    })
  );
}

/**
 * Converte un buffer RGBA (es. 320x200 o griglia di tile) in tileset + screenMap + colorMap
 * con deduplica dei tile identici e controllo limite 256 caratteri (R3.11, GFX-CNV-09).
 */
export function convertRgbaToC64Tileset(
  input: RgbaBuffer,
  options: TilesetConvertOptions
): TilesetConvertOutput {
  assertValidRgbaBounds(input);
  const mode = options.mode;
  const palette = options.palette ?? 'studio';
  const bgColor = options.bgColor ?? 0;
  const mc1 = options.multicolorShared?.[0] ?? 11;
  const mc2 = options.multicolorShared?.[1] ?? 15;
  const maxChars = options.maxChars ?? 256;
  const deduplicate = options.deduplicate ?? true;

  const cellW = mode === 'multicolor' ? 4 : 8;
  const stepX = mode === 'multicolor' ? 2 : 1; // multicolor: pixel doppio orizzontale
  const physCellW = 8;
  const physCellH = 8;

  const cellCols = Math.max(1, Math.floor(input.width / physCellW));
  const cellRows = Math.max(1, Math.floor(input.height / physCellH));
  const labs = getPaletteLabs(palette);

  const tiles: C64AssetTile[] = [];
  const seenKeys = new Map<string, number>();
  const screenMap: number[][] = [];
  const colorMap: number[][] = [];
  const issues: C64ConstraintIssue[] = [];
  let colorViolationCells = 0;

  for (let cy = 0; cy < cellRows; cy++) {
    const sRow: number[] = [];
    const cRow: number[] = [];

    for (let cx = 0; cx < cellCols; cx++) {
      const cellCounts = new Map<number, number>();
      const cellIds: number[][] = [];
      const cellLabs: LabColor[][] = [];

      for (let py = 0; py < 8; py++) {
        const idRow: number[] = [];
        const labRow: LabColor[] = [];
        for (let px = 0; px < cellW; px++) {
          const sx = cx * physCellW + px * stepX;
          const sy = cy * physCellH + py;
          const idx = (sy * input.width + sx) * 4;
          const a = input.data[idx + 3];
          const r = a < 64 ? parseHexRgb(C64_PALETTES[palette][bgColor].hex)[0] : input.data[idx];
          const g = a < 64 ? parseHexRgb(C64_PALETTES[palette][bgColor].hex)[1] : input.data[idx + 1];
          const b = a < 64 ? parseHexRgb(C64_PALETTES[palette][bgColor].hex)[2] : input.data[idx + 2];
          const { colorId } = nearestC64ColorLab(r, g, b, palette);
          idRow.push(colorId);
          labRow.push(rgbToLab(r, g, b));
          if (colorId !== bgColor) {
            cellCounts.set(colorId, (cellCounts.get(colorId) ?? 0) + 1);
          }
        }
        cellIds.push(idRow);
        cellLabs.push(labRow);
      }

      let tilePixels: number[][];
      let cellColor = 1;

      if (mode === 'hires') {
        const rankedInk = [...cellCounts.entries()].sort((a, b) => b[1] - a[1]);
        if (rankedInk.length > 1) colorViolationCells++;
        cellColor = rankedInk[0]?.[0] ?? (bgColor === 1 ? 0 : 1);
        tilePixels = cellLabs.map((row) =>
          row.map((pxLab) =>
            labDistanceSq(pxLab, labs[cellColor]) < labDistanceSq(pxLab, labs[bgColor]) ? 1 : 0
          )
        );
      } else {
        // Multicolor: colori 0..7 ammessi nella cella (+ bit 3 flag multicolor in Color RAM)
        const nonShared = [...cellCounts.entries()]
          .filter(([c]) => c !== bgColor && c !== mc1 && c !== mc2 && c <= 7)
          .sort((a, b) => b[1] - a[1]);
        cellColor = nonShared[0]?.[0] ?? 7;
        const distinctTotal = new Set([...cellCounts.keys(), bgColor]).size;
        if (distinctTotal > 4) colorViolationCells++;

        tilePixels = cellLabs.map((row) =>
          row.map((pxLab) => {
            const d0 = labDistanceSq(pxLab, labs[bgColor]);
            const d1 = labDistanceSq(pxLab, labs[mc1]);
            const d2 = labDistanceSq(pxLab, labs[mc2]);
            const d3 = labDistanceSq(pxLab, labs[cellColor]);
            const min = Math.min(d0, d1, d2, d3);
            if (min === d0) return 0;
            if (min === d1) return 1;
            if (min === d2) return 2;
            return 3;
          })
        );
      }

      let tileId = -1;
      if (deduplicate) {
        const directKey = serializeTilePixels(tilePixels);
        if (seenKeys.has(directKey)) {
          tileId = seenKeys.get(directKey)!;
        } else if (options.detectFlips) {
          for (const [fx, fy] of [
            [true, false],
            [false, true],
            [true, true],
          ] as const) {
            const k = serializeTilePixels(flipTilePixels(tilePixels, fx, fy));
            if (seenKeys.has(k)) {
              tileId = seenKeys.get(k)!;
              break;
            }
          }
        }
      }

      if (tileId < 0) {
        tileId = tiles.length;
        tiles.push({ id: tileId, pixels: tilePixels, cellColor });
        if (deduplicate) {
          seenKeys.set(serializeTilePixels(tilePixels), tileId);
        }
      }

      sRow.push(tileId);
      cRow.push(mode === 'multicolor' ? (cellColor | 0x08) : cellColor);
    }

    screenMap.push(sRow);
    colorMap.push(cRow);
  }

  if (colorViolationCells > 0) {
    issues.push({
      code: 'CHR-001',
      severity: 'error',
      message: `${colorViolationCells} celle superano il limite di colori per cella C64 (${mode}).`,
      suggestion: 'Riduci i colori per cella 8x8 o passa alla modalità multicolor.',
    });
  }

  if (tiles.length > maxChars) {
    issues.push({
      code: 'CHR-002',
      severity: 'error',
      message: `Rilevati ${tiles.length} caratteri univoci (limite hardware C64: ${maxChars}).`,
      suggestion: 'Semplifica i dettagli ripetuti o attiva la deduplica con rilevamento specchiature.',
    });
  }

  const asset: C64Asset = {
    schema: 'c64asset/1',
    id: options.id ?? 'charset_imported',
    kind: 'charset',
    mode,
    size: { w: cellW, h: 8, frames: tiles.length },
    colors: {
      palette,
      own: bgColor,
      multicolorShared: mode === 'multicolor' ? [bgColor, mc1, mc2] : undefined,
    },
    tiles,
    screenMap,
    colorMap,
    provenance: buildDefaultProvenance('png-tileset', options, options.license, options.author, options.sourceRef),
    constraints: {
      status: issues.some((i) => i.severity === 'error')
        ? 'error'
        : issues.length > 0
        ? 'warn'
        : 'ok',
      issues,
    },
  };

  return {
    asset,
    tiles,
    screenMap,
    colorMap,
    cellCols,
    cellRows,
    uniqueCount: tiles.length,
    totalCells: cellCols * cellRows,
    issues,
  };
}

/**
 * Importa file JSON nativo Spritemate (.spm) producendo IR C64Asset[] (GFX-IMP-02, R3.6).
 */
export function parseSpritemateJson(rawJson: string): C64Asset[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File Spritemate .spm non valido (JSON malformato).');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struttura .spm non valida.');
  }

  const doc = parsed as {
    colors?: Record<string, number>;
    sprites?: {
      name?: string;
      color?: number;
      multicolor?: boolean;
      pixels?: number[][];
    }[];
  };

  if (!Array.isArray(doc.sprites) || doc.sprites.length === 0) {
    throw new Error('Nessuno sprite trovato nel file .spm.');
  }
  if (doc.sprites.length > 256) {
    throw new Error('Numero di sprite nel file .spm superiore al limite di sicurezza (256).');
  }

  const mcol0 = Number(doc.colors?.['1'] ?? doc.colors?.mc1 ?? 15) & 0x0f;
  const mcol1 = Number(doc.colors?.['3'] ?? doc.colors?.mc2 ?? 2) & 0x0f;

  return doc.sprites.map((spr, idx) => {
    const isMc = Boolean(spr.multicolor);
    const w = isMc ? 12 : 24;
    const h = 21;
    const rawPixels = Array.isArray(spr.pixels) ? spr.pixels : [];

    // Spritemate memorizza le righe multicolor o come 24 colonne duplicate o come 12 bit-pair
    const rows: number[][] = Array.from({ length: h }, (_, y) => {
      const srcRow = rawPixels[y] ?? [];
      if (!isMc) {
        return Array.from({ length: 24 }, (__, x) => (srcRow[x] ? 1 : 0));
      }
      if (srcRow.length >= 24) {
        return Array.from({ length: 12 }, (__, x) => {
          const val = Number(srcRow[x * 2] ?? 0);
          // Spritemate palette index: 0=bg, 1=mc1, 2=own, 3=mc2
          return val >= 0 && val <= 3 ? val : 0;
        });
      }
      return Array.from({ length: 12 }, (__, x) => {
        const val = Number(srcRow[x] ?? 0);
        return val >= 0 && val <= 3 ? val : 0;
      });
    });

    const own = Number(spr.color ?? 1) & 0x0f;
    const cleanId =
      (spr.name || `spm_sprite_${idx}`)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '') || `spm_sprite_${idx}`;

    return {
      schema: 'c64asset/1',
      id: cleanId,
      kind: 'sprite',
      mode: isMc ? 'multicolor' : 'hires',
      size: { w, h, frames: 1 },
      colors: {
        palette: 'studio',
        own,
        shared: isMc ? [mcol0, mcol1] : undefined,
      },
      frames: [{ rows }],
      provenance: buildDefaultProvenance(
        'spritemate-spm',
        { index: idx, multicolor: isMc },
        { id: 'own', class: 'own', attributionRequired: false },
        'Utente Spritemate',
        spr.name ?? `spritemate#${idx}`
      ),
      constraints: { status: 'ok', issues: [] },
    };
  });
}

/**
 * Esporta uno sprite C64Asset in blocco ACME da 64 byte con metadati licenza/colori (GFX-EXP-01).
 */
export function exportC64SpriteToAcmeAsm(asset: C64Asset, prefix: string): string {
  const frame = asset.frames?.[0];
  if (!frame) {
    throw new Error(`Asset "${asset.id}" privo di frame sprite da esportare.`);
  }
  const cleanPfx = prefix.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app';
  const cleanId = asset.id.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const label = cleanId.startsWith(`${cleanPfx}_`) ? cleanId : `${cleanPfx}_${cleanId}`;
  const isMc = asset.mode === 'multicolor';
  const mcolInfo = isMc
    ? `  MCOL0($D025)=$${(asset.colors.shared?.[0] ?? 0).toString(16).padStart(2, '0')}  MCOL1($D026)=$${(asset.colors.shared?.[1] ?? 0).toString(16).padStart(2, '0')}`
    : '';

  const lines: string[] = [
    `; asset: ${asset.id}  mode: ${asset.mode}`,
    `; own=$${asset.colors.own.toString(16).padStart(2, '0')}${mcolInfo}`,
    `; source: ${asset.provenance.source.ref} — ${asset.provenance.license.id} (${asset.provenance.license.class})`,
    `${label}:`,
  ];

  for (let y = 0; y < 21; y++) {
    const row = frame.rows[y] ?? [];
    const bytes: number[] = [0, 0, 0];
    if (!isMc) {
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let bit = 0; bit < 8; bit++) {
          if (row[b * 8 + bit]) val |= 1 << (7 - bit);
        }
        bytes[b] = val;
      }
    } else {
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let p = 0; p < 4; p++) {
          const pair = (row[b * 4 + p] ?? 0) & 0x03;
          val |= pair << (6 - p * 2);
        }
        bytes[b] = val;
      }
    }
    lines.push(
      `    !byte ${bytes.map((n) => `$${n.toString(16).padStart(2, '0')}`).join(',')}`
    );
  }
  lines.push('    !byte $00 ; padding a 64 byte');
  return lines.join('\n');
}

export interface LicenseCheckInput {
  id: string;
  title: string;
  author?: string;
  source?: string;
  url?: string;
  license: AssetLicense | C64LicenseClass | C64LicenseId | string;
  attributionText?: string;
  overrideAccepted?: boolean;
}

export function normalizeLicenseClass(raw: string): C64LicenseClass {
  const v = raw.trim().toLowerCase();
  if (v === 'free-reuse' || v === 'cc0' || v === 'public-domain') return 'free-reuse';
  if (v === 'attribution' || v === 'cc-by' || v === 'cc-by-3.0' || v === 'cc-by-4.0' || v === 'cc-by-sa' || v === 'cc-by-sa-4.0') {
    return 'attribution';
  }
  if (v === 'restricted-terms') return 'restricted-terms';
  if (v === 'own' || v === 'original') return 'own';
  return 'unknown';
}

/**
 * Verifica le licenze degli asset prima di un export pubblico e genera CREDITS.txt (R3.5, GFX-SRC-04).
 */
export function checkExportLicenses(assets: LicenseCheckInput[]): {
  canExportPublic: boolean;
  issues: C64ConstraintIssue[];
} {
  const issues: C64ConstraintIssue[] = [];

  for (const asset of assets) {
    const licClass = normalizeLicenseClass(asset.license);
    if (licClass === 'unknown') {
      issues.push({
        code: 'LIC-001',
        severity: 'error',
        message: `Asset "${asset.title}" (${asset.id}) ha licenza "unknown": export pubblico bloccato.`,
        suggestion: 'Verifica la provenienza dell’asset e dichiara una licenza valida nel manifest.',
      });
    } else if (licClass === 'restricted-terms' && !asset.overrideAccepted) {
      issues.push({
        code: 'LIC-002',
        severity: 'error',
        message: `Asset "${asset.title}" (${asset.id}) usa termini ristretti ("restricted-terms") senza accettazione esplicita.`,
        suggestion: 'Rimuovi l’asset oppure registra overrideAccepted dopo aver verificato la licenza.',
      });
    } else if (licClass === 'attribution' && !asset.author && !asset.attributionText) {
      issues.push({
        code: 'LIC-003',
        severity: 'warning',
        message: `Asset "${asset.title}" (${asset.id}) richiede attribuzione ma autore/attributionText risultano mancanti.`,
        suggestion: 'Compila il campo author o attributionText per includerlo in CREDITS.txt.',
      });
    }
  }

  return {
    canExportPublic: !issues.some((i) => i.severity === 'error'),
    issues,
  };
}

export function generateCreditsText(
  projectName: string,
  assets: (LegoManifestAsset | LicenseCheckInput)[],
  extraCredits?: { role?: string; name?: string; author?: string; license?: string; source?: string }[]
): string {
  const lines: string[] = [
    `CREDITS — ${projectName}`,
    '========================================',
    'Generato automaticamente da C64GameEngine Studio',
    '',
  ];

  if (extraCredits && extraCredits.length > 0) {
    lines.push('Autori del progetto:');
    for (const c of extraCredits) {
      const person = c.author ?? c.name ?? 'Autore';
      const role = c.role ? `${c.role}: ` : '';
      const lic = c.license ? ` (${c.license})` : '';
      const src = c.source ? ` — ${c.source}` : '';
      lines.push(`- ${role}${person}${lic}${src}`);
    }
    lines.push('');
  }

  lines.push('Asset e licenze:');
  if (assets.length === 0) {
    lines.push('- Nessun asset esterno registrato (grafica originale/built-in).');
  } else {
    for (const a of assets) {
      const licClass = normalizeLicenseClass(a.license);
      const author = a.author || 'Autore non specificato';
      const source = a.url || a.source || 'origine locale';
      const attrNote =
        'attributionText' in a && a.attributionText ? ` — Nota: ${a.attributionText}` : '';
      lines.push(`- ${a.title} [${a.id}] — ${author} (${a.license} / ${licClass}) — ${source}${attrNote}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Esporta uno sprite C64Asset in blocco binario da 64 byte (opzionalmente con header PRG) (GFX-EXP-02).
 */
export function exportC64SpriteToBinary(
  asset: C64Asset,
  includeLoadHeader = false,
  loadAddress = 0x2000
): Uint8Array {
  const frame = asset.frames?.[0];
  if (!frame) {
    throw new Error(`Asset "${asset.id}" privo di frame sprite da esportare in binario.`);
  }
  const body = new Uint8Array(64);
  const isMc = asset.mode === 'multicolor';
  let offset = 0;
  for (let y = 0; y < 21; y++) {
    const row = frame.rows[y] ?? [];
    if (!isMc) {
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let bit = 0; bit < 8; bit++) {
          if (row[b * 8 + bit]) val |= 1 << (7 - bit);
        }
        body[offset++] = val;
      }
    } else {
      for (let b = 0; b < 3; b++) {
        let val = 0;
        for (let p = 0; p < 4; p++) {
          const pair = (row[b * 4 + p] ?? 0) & 0x03;
          val |= pair << (6 - p * 2);
        }
        body[offset++] = val;
      }
    }
  }
  body[63] = isMc ? (asset.colors.own & 0x0f) | 0x80 : asset.colors.own & 0x0f;

  if (!includeLoadHeader) return body;
  const out = new Uint8Array(66);
  out[0] = loadAddress & 0xff;
  out[1] = (loadAddress >> 8) & 0xff;
  out.set(body, 2);
  return out;
}

/**
 * Esporta uno o piu sprite C64Asset nel formato nativo JSON Spritemate (.spm) (GFX-EXP-06).
 */
export function exportC64SpriteToSpritemateJson(assets: C64Asset[]): string {
  const firstMc = assets.find((a) => a.mode === 'multicolor');
  const mcol0 = firstMc?.colors.shared?.[0] ?? 15;
  const mcol1 = firstMc?.colors.shared?.[1] ?? 2;

  const spm = {
    colors: {
      '0': 0,
      '1': mcol0,
      '3': mcol1,
    },
    sprites: assets.map((a) => {
      const rows = a.frames?.[0]?.rows ?? [];
      const isMc = a.mode === 'multicolor';
      const pixels = Array.from({ length: 21 }, (_, y) => {
        const srcRow = rows[y] ?? [];
        if (!isMc) {
          return Array.from({ length: 24 }, (__, x) => (srcRow[x] ? 1 : 0));
        }
        return Array.from({ length: 24 }, (__, x) => srcRow[Math.floor(x / 2)] ?? 0);
      });
      return {
        name: a.id,
        color: a.colors.own & 0x0f,
        multicolor: isMc,
        pixels,
      };
    }),
  };

  return JSON.stringify(spm, null, 2);
}

/**
 * Importa un charset binario grezzo C64 (2048 byte = 256 caratteri 8x8) in IR C64Asset (GFX-IMP-05).
 */
export function importRawCharsetBinary(
  bytes: Uint8Array,
  options: { id?: string; mode?: C64AssetMode; cellColor?: number; bgColor?: number } = {}
): C64Asset {
  if (bytes.length < 8 || bytes.length > 2050) {
    throw new Error(`Dimensione charset binario non valida (${bytes.length} byte; attesi max 2048 + 2 header).`);
  }
  const hasPrgHeader = bytes.length === 2050;
  const payload = hasPrgHeader ? bytes.subarray(2) : bytes;
  const charCount = Math.min(256, Math.floor(payload.length / 8));
  const mode = options.mode ?? 'hires';
  const cellColor = options.cellColor ?? 1;

  const tiles: C64AssetTile[] = [];
  for (let i = 0; i < charCount; i++) {
    const pixels: number[][] = [];
    for (let r = 0; r < 8; r++) {
      const byteVal = payload[i * 8 + r];
      if (mode === 'hires') {
        pixels.push(
          Array.from({ length: 8 }, (_, bit) => ((byteVal >> (7 - bit)) & 1 ? 1 : 0))
        );
      } else {
        pixels.push(
          Array.from({ length: 4 }, (_, p) => (byteVal >> (6 - p * 2)) & 0x03)
        );
      }
    }
    tiles.push({ id: i, pixels, cellColor });
  }

  return {
    schema: 'c64asset/1',
    id: options.id ?? 'charset_bin',
    kind: 'charset',
    mode,
    size: { w: mode === 'multicolor' ? 4 : 8, h: 8, frames: charCount },
    colors: { palette: 'studio', own: options.bgColor ?? 0 },
    tiles,
    provenance: buildDefaultProvenance('raw-charset-bin', options, {
      id: 'own',
      class: 'own',
      attributionRequired: false,
    }),
    constraints: { status: 'ok', issues: [] },
  };
}

/**
 * Esporta i caratteri di un charset C64Asset (fino a 256 tile 8x8) in file binario grezzo 2048B.
 */
export function exportC64CharsetToBinary(
  tiles: { id: number; pixels: number[][] }[],
  mode: C64AssetMode = 'hires'
): Uint8Array {
  const out = new Uint8Array(2048);
  for (const tile of tiles) {
    if (tile.id < 0 || tile.id >= 256) continue;
    for (let r = 0; r < 8; r++) {
      const row = tile.pixels[r] ?? [];
      let byteVal = 0;
      if (mode === 'multicolor') {
        for (let p = 0; p < 4; p++) {
          const pair = ((row[p * 2] ? 2 : 0) | (row[p * 2 + 1] ? 1 : 0)) & 0x03;
          byteVal |= pair << (6 - p * 2);
        }
      } else {
        for (let bit = 0; bit < 8; bit++) {
          if (row[bit]) byteVal |= 1 << (7 - bit);
        }
      }
      out[tile.id * 8 + r] = byteVal;
    }
  }
  return out;
}

/**
 * Importa una tilemap JSON di Tiled nel formato IR C64Asset con controllo limite <= 256 tile (GFX-IMP-04).
 */
export function importTiledMapJson(rawJson: string, mapId = 'tiled_level'): C64Asset {
  let doc: unknown;
  try {
    doc = JSON.parse(rawJson);
  } catch {
    throw new Error('File Tiled JSON non valido (JSON malformato).');
  }
  if (!doc || typeof doc !== 'object') {
    throw new Error('Struttura Tiled JSON non valida.');
  }
  const tiled = doc as {
    width?: number;
    height?: number;
    layers?: { type?: string; name?: string; width?: number; height?: number; data?: number[] }[];
  };
  const layer = (tiled.layers ?? []).find((l) => Array.isArray(l.data));
  if (!layer || !Array.isArray(layer.data)) {
    throw new Error('Nessun tile layer trovato nel file Tiled JSON.');
  }
  const width = Number(layer.width ?? tiled.width ?? 0);
  const height = Number(layer.height ?? tiled.height ?? 0);
  if (width <= 0 || height <= 0 || width > 256 || height > 256 || layer.data.length < width * height) {
    throw new Error(`Dimensioni mappa Tiled non valide (${width}x${height}).`);
  }

  const issues: C64ConstraintIssue[] = [];
  const screenMap: number[][] = [];
  const uniqueTiles = new Set<number>();
  let outOfRange = false;

  for (let y = 0; y < height; y++) {
    const row: number[] = [];
    for (let x = 0; x < width; x++) {
      const gid = Number(layer.data[y * width + x] ?? 0);
      const tileId = gid > 0 ? gid - 1 : 0; // Tiled usa 0 = vuoto e 1-based GID
      if (tileId < 0 || tileId > 255) outOfRange = true;
      uniqueTiles.add(tileId);
      row.push(tileId & 0xff);
    }
    screenMap.push(row);
  }

  if (outOfRange) {
    issues.push({
      code: 'MAP-001',
      severity: 'error',
      message: 'Uno o più indici tile Tiled superano il limite 0..255.',
      suggestion: 'Riduci il tileset entro 256 tile prima di esportare per C64.',
    });
  }
  if (uniqueTiles.size > 256) {
    issues.push({
      code: 'CHR-002',
      severity: 'error',
      message: `La mappa usa ${uniqueTiles.size} tile distinti (limite C64: 256).`,
      suggestion: 'Deduplica o semplifica i tile utilizzati nella mappa Tiled.',
    });
  }

  return {
    schema: 'c64asset/1',
    id: mapId,
    kind: 'tilemap',
    mode: 'hires',
    size: { w: width, h: height },
    colors: { palette: 'studio', own: 0 },
    screenMap,
    provenance: buildDefaultProvenance('tiled-json', { width, height, layer: layer.name }, {
      id: 'own',
      class: 'own',
      attributionRequired: false,
    }),
    constraints: {
      status: issues.some((i) => i.severity === 'error') ? 'error' : 'ok',
      issues,
    },
  };
}

/**
 * Esporta una griglia schermo 40x25 nel formato binario grezzo 2000B (1000B Screen RAM + 1000B Color RAM).
 */
export function exportC64ScreenToRawBinary(screen: { charId: number; color: number }[][]): Uint8Array {
  const out = new Uint8Array(2000);
  for (let r = 0; r < 25; r++) {
    for (let c = 0; c < 40; c++) {
      const idx = r * 40 + c;
      const cell = screen[r]?.[c];
      out[idx] = (cell?.charId ?? 0x20) & 0xff;
      out[1000 + idx] = (cell?.color ?? 1) & 0x0f;
    }
  }
  return out;
}

/**
 * Importa uno schermo binario grezzo 2000 byte (1000 Screen RAM + 1000 Color RAM) in IR C64Asset.
 */
export function importRawScreenBinary(bytes: Uint8Array, screenId = 'raw_screen'): C64Asset {
  if (bytes.length < 2000) {
    throw new Error(`File screen binario troppo corto (${bytes.length} B): attesi almeno 2000 B (1000 chars + 1000 colors).`);
  }
  const screenMap: number[][] = [];
  const colorMap: number[][] = [];
  for (let r = 0; r < 25; r++) {
    const charRow: number[] = [];
    const colRow: number[] = [];
    for (let c = 0; c < 40; c++) {
      const idx = r * 40 + c;
      charRow.push(bytes[idx] & 0xff);
      colRow.push(bytes[1000 + idx] & 0x0f);
    }
    screenMap.push(charRow);
    colorMap.push(colRow);
  }
  return {
    schema: 'c64asset/1',
    id: screenId,
    kind: 'screen',
    mode: 'hires',
    size: { w: 40, h: 25 },
    colors: { palette: 'studio', own: 0 },
    screenMap,
    colorMap,
    provenance: buildDefaultProvenance('raw-screen-2000b', { bytes: bytes.length }, {
      id: 'own',
      class: 'own',
      attributionRequired: false,
    }),
    constraints: { status: 'ok', issues: [] },
  };
}

/**
 * Esporta qualsiasi C64Asset (sprite, charset, tilemap, screen) in blocco ACME pronto per l'engine.
 */
export function exportC64AssetToAcmeAsm(asset: C64Asset, prefix = 'asset'): string {
  if (asset.kind === 'sprite') {
    return exportC64SpriteToAcmeAsm(asset, prefix);
  }
  if (asset.kind === 'charset' && asset.tiles) {
    const lines: string[] = [`; Charset IR ${asset.id} (${asset.tiles.length} tile)`];
    for (const tile of asset.tiles) {
      const hexId = `$${tile.id.toString(16).toUpperCase().padStart(2, '0')}`;
      const byteRows = tile.pixels.map((row) => {
        if (asset.mode === 'multicolor') {
          let b = 0;
          for (let mc = 0; mc < 4; mc++) b |= ((row[mc] ?? 0) & 3) << ((3 - mc) * 2);
          return `$${b.toString(16).toUpperCase().padStart(2, '0')}`;
        }
        let b = 0;
        for (let c = 0; c < 8; c++) if (row[c]) b |= 1 << (7 - c);
        return `$${b.toString(16).toUpperCase().padStart(2, '0')}`;
      });
      lines.push(`${prefix}_char_${tile.id}: ; ${hexId}\n    !byte ${byteRows.join(', ')}`);
    }
    return `${lines.join('\n')}\n`;
  }
  if ((asset.kind === 'screen' || asset.kind === 'tilemap') && asset.screenMap) {
    const lines: string[] = [`; Mappa/Schermo IR ${asset.id} (${asset.size.w}x${asset.size.h})`];
    lines.push(`${prefix}_${asset.id}_chars:`);
    for (const row of asset.screenMap) {
      lines.push(`    !byte ${row.map((v) => `$${(v & 0xff).toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}`);
    }
    if (asset.colorMap) {
      lines.push(`\n${prefix}_${asset.id}_colors:`);
      for (const row of asset.colorMap) {
        lines.push(`    !byte ${row.map((v) => `$${(v & 0x0f).toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}`);
      }
    }
    return `${lines.join('\n')}\n`;
  }
  return `; Asset IR ${asset.id} senza dati esportabili.\n`;
}

/**
 * Importa sprite binari grezzi / SpritePad (.spr / .spd header opzionale) a blocchi da 64 byte (R3.6).
 */
export function importSpritePadBinary(
  bytes: Uint8Array,
  options: { id?: string; mode?: C64AssetMode; sharedColors?: [number, number] } = {}
): C64Asset[] {
  let payload = bytes;
  let globalBg = 0;
  let mcol0 = options.sharedColors?.[0] ?? 15;
  let mcol1 = options.sharedColors?.[1] ?? 2;

  // Rilevamento header SpritePad v1 ("SPD" + 3 byte colori)
  if (bytes.length >= 70 && bytes[0] === 0x53 && bytes[1] === 0x50 && bytes[2] === 0x44) {
    globalBg = bytes[3] & 0x0f;
    mcol0 = bytes[4] & 0x0f;
    mcol1 = bytes[5] & 0x0f;
    payload = bytes.subarray(6);
  } else if (bytes.length >= 66 && bytes.length % 64 === 2) {
    // PRG load address (2 byte)
    payload = bytes.subarray(2);
  }

  const count = Math.floor(payload.length / 64);
  if (count === 0) {
    throw new Error(`File SpritePad/SPR troppo corto (${bytes.length} byte; attesi multipli di 64B).`);
  }

  const assets: C64Asset[] = [];
  for (let s = 0; s < count; s++) {
    const base = s * 64;
    const attr = payload[base + 63];
    const isMc = options.mode ? options.mode === 'multicolor' : (attr & 0x80) !== 0;
    const ownColor = attr & 0x0f || 1;
    const rows: number[][] = [];

    for (let y = 0; y < 21; y++) {
      const b0 = payload[base + y * 3];
      const b1 = payload[base + y * 3 + 1];
      const b2 = payload[base + y * 3 + 2];
      const combined = (b0 << 16) | (b1 << 8) | b2;
      if (isMc) {
        const row: number[] = [];
        for (let x = 0; x < 12; x++) {
          row.push((combined >> (22 - x * 2)) & 0x03);
        }
        rows.push(row);
      } else {
        const row: number[] = [];
        for (let x = 0; x < 24; x++) {
          row.push((combined >> (23 - x)) & 1);
        }
        rows.push(row);
      }
    }

    assets.push({
      schema: 'c64asset/1',
      id: `${options.id ?? 'spd'}_${s}`,
      kind: 'sprite',
      mode: isMc ? 'multicolor' : 'hires',
      size: { w: isMc ? 12 : 24, h: 21, frames: 1 },
      colors: {
        palette: 'studio',
        own: ownColor,
        ...(isMc ? { shared: [mcol0, mcol1] as [number, number] } : {}),
      },
      frames: [{ rows }],
      provenance: buildDefaultProvenance('spritepad-binary', { index: s }, {
        id: 'own',
        class: 'own',
        attributionRequired: false,
      }),
      constraints: { status: 'ok', issues: [] },
    });
  }
  return assets;
}

/**
 * Importa immagine Koala Painter (.kla/.koa — 10003 byte standard: 2B addr + 8000 bitmap + 1000 screen + 1000 color + 1 bg) (R3.6).
 */
export function importKoalaBitmapBinary(bytes: Uint8Array, id = 'koala_bmp'): C64Asset {
  if (bytes.length !== 10003 && bytes.length !== 10001) {
    throw new Error(`Dimensione file Koala non valida (${bytes.length} B; attesi 10003 B con load address o 10001 B raw).`);
  }
  const off = bytes.length === 10003 ? 2 : 0;
  const screenStart = off + 8000;
  const colorStart = off + 9000;
  const bgColor = bytes[off + 10000] & 0x0f;

  const screenMap: number[][] = [];
  const colorMap: number[][] = [];
  for (let r = 0; r < 25; r++) {
    const sRow: number[] = [];
    const cRow: number[] = [];
    for (let c = 0; c < 40; c++) {
      const idx = r * 40 + c;
      sRow.push(bytes[screenStart + idx]);
      cRow.push(bytes[colorStart + idx] & 0x0f);
    }
    screenMap.push(sRow);
    colorMap.push(cRow);
  }

  return {
    schema: 'c64asset/1',
    id,
    kind: 'bitmap',
    mode: 'multicolor',
    size: { w: 160, h: 200 },
    colors: { palette: 'studio', own: bgColor },
    screenMap,
    colorMap,
    provenance: buildDefaultProvenance('koala-kla', { bytes: bytes.length }, {
      id: 'own',
      class: 'own',
      attributionRequired: false,
    }),
    constraints: { status: 'ok', issues: [] },
  };
}

/**
 * Importa file progetto CharPad (.ctm v5+) estraendo il charset e gli attributi base (R3.6).
 */
export function importCharPadCtmBinary(bytes: Uint8Array, id = 'charpad_ctm'): C64Asset {
  if (bytes.length < 24 || bytes[0] !== 0x43 || bytes[1] !== 0x54 || bytes[2] !== 0x4d) {
    throw new Error('Intestazione CharPad .ctm non valida (atteso magic "CTM").');
  }
  const version = bytes[3];
  if (version < 5) {
    throw new Error(`Versione CharPad CTM v${version} non supportata (minimo v5).`);
  }
  const bgColor = bytes[4] & 0x0f;
  const mc1 = bytes[5] & 0x0f;
  const mc2 = bytes[6] & 0x0f;
  const colorMode = bytes[8] === 1 ? 'multicolor' : 'hires';
  const numChars = Math.min(256, Math.max(1, bytes[10] | (bytes[11] << 8)));
  const charDataStart = 20;
  if (bytes.length < charDataStart + numChars * 8) {
    throw new Error('File .ctm troncato prima del blocco dati charset.');
  }

  const tiles: C64AssetTile[] = [];
  for (let i = 0; i < numChars; i++) {
    const pixels: number[][] = [];
    for (let r = 0; r < 8; r++) {
      const b = bytes[charDataStart + i * 8 + r];
      if (colorMode === 'hires') {
        pixels.push(Array.from({ length: 8 }, (_, bit) => ((b >> (7 - bit)) & 1)));
      } else {
        pixels.push(Array.from({ length: 4 }, (_, p) => (b >> (6 - p * 2)) & 0x03));
      }
    }
    tiles.push({ id: i, pixels, cellColor: 1 });
  }

  return {
    schema: 'c64asset/1',
    id,
    kind: 'charset',
    mode: colorMode,
    size: { w: colorMode === 'multicolor' ? 4 : 8, h: 8, frames: numChars },
    colors: { palette: 'studio', own: bgColor, shared: [mc1, mc2] },
    tiles,
    provenance: buildDefaultProvenance('charpad-ctm', { version, numChars }, {
      id: 'own',
      class: 'own',
      attributionRequired: false,
    }),
    constraints: { status: 'ok', issues: [] },
  };
}
