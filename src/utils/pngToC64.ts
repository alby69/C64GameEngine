import { C64_PALETTE } from '../data/c64Catalog';

export interface PngSpriteConversionResult {
  mode: 'hires' | 'multicolor';
  pixels: number[][]; // 21x24 (0/1) per hires o 21x12 (0..3) per multicolor
  primaryColor: number;
  distinctColors: number;
  warning: string | null;
}

function nearestC64Color(r: number, g: number, b: number): number {
  let bestId = 1;
  let bestDist = Infinity;
  for (const c of C64_PALETTE) {
    const cr = parseInt(c.hex.slice(1, 3), 16);
    const cg = parseInt(c.hex.slice(3, 5), 16);
    const cb = parseInt(c.hex.slice(5, 7), 16);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestId = c.id;
    }
  }
  return bestId;
}

async function sampleImageFile(file: File, width: number, height: number): Promise<Uint8ClampedArray> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossibile leggere immagine PNG'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D non disponibile');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Converte un file PNG in una griglia sprite 24x21 hires o 12x21 multicolore C64,
 * rilevando l'eventuale superamento dei vincoli colore VIC-II.
 */
export async function convertPngToC64Sprite(
  file: File,
  mode: 'hires' | 'multicolor'
): Promise<PngSpriteConversionResult> {
  const w = mode === 'multicolor' ? 12 : 24;
  const h = 21;
  const rgba = await sampleImageFile(file, w, h);

  const colorCounts = new Map<number, number>();
  const rawIds: number[][] = [];

  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = rgba[idx + 3];
      if (a < 64) {
        row.push(-1); // trasparente
        continue;
      }
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      // Tratta il nero quasi puro su sfondo pieno come trasparente solo se alpha non usato?
      // Manteniamo trasparente se alpha < 64 o se luminosità bassissima < 18
      if (r + g + b < 24) {
        row.push(-1);
        continue;
      }
      const c64Id = nearestC64Color(r, g, b);
      row.push(c64Id);
      colorCounts.set(c64Id, (colorCounts.get(c64Id) ?? 0) + 1);
    }
    rawIds.push(row);
  }

  const ranked = [...colorCounts.entries()].sort((a, b) => b[1] - a[1]);
  const primaryColor = ranked[0]?.[0] ?? 1;
  const distinctColors = ranked.length;

  if (mode === 'hires') {
    const pixels = rawIds.map((row) => row.map((id) => (id >= 0 ? 1 : 0)));
    return {
      mode,
      pixels,
      primaryColor,
      distinctColors,
      warning:
        distinctColors > 1
          ? `Trovati ${distinctColors} colori nell'immagine: in modalità Hires lo sprite VIC-II supporta 1 solo colore attivo (${C64_PALETTE[primaryColor]?.name}). Passa a Multicolor ($D01C) o riduci i colori.`
          : null,
    };
  }

  // Multicolore: mappa i 3 colori più frequenti ai bitpair 10 (primario), 01 (MCOL0), 11 (MCOL1)
  const top3 = ranked.slice(0, 3).map((e) => e[0]);
  const pixels = rawIds.map((row) =>
    row.map((id) => {
      if (id < 0) return 0;
      if (id === top3[0]) return 2; // bitpair 10 = colore sprite
      if (id === top3[1]) return 1; // bitpair 01 = MCOL0
      return 3; // bitpair 11 = MCOL1
    })
  );

  return {
    mode,
    pixels,
    primaryColor,
    distinctColors,
    warning:
      distinctColors > 3
        ? `Vincolo VIC-II Multicolor superato (${distinctColors} colori rilevati, max 3 + trasparente): ridotto automaticamente ai 3 toni principali.`
        : null,
  };
}

/**
 * Converte un file PNG in un carattere/tile 8x8 ($3000) con avviso sul vincolo 2 colori per cella 8x8.
 */
export async function convertPngToC64CharTile(file: File): Promise<{
  pixels: number[][];
  distinctColors: number;
  warning: string | null;
}> {
  const rgba = await sampleImageFile(file, 8, 8);
  const pixels: number[][] = [];
  const colorCounts = new Map<number, number>();

  for (let y = 0; y < 8; y++) {
    const row: number[] = [];
    for (let x = 0; x < 8; x++) {
      const idx = (y * 8 + x) * 4;
      const a = rgba[idx + 3];
      const lum = (rgba[idx] + rgba[idx + 1] + rgba[idx + 2]) / 3;
      if (a >= 64 && lum >= 48) {
        row.push(1);
        const id = nearestC64Color(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
        colorCounts.set(id, (colorCounts.get(id) ?? 0) + 1);
      } else {
        row.push(0);
      }
    }
    pixels.push(row);
  }

  const distinctColors = colorCounts.size;
  return {
    pixels,
    distinctColors,
    warning:
      distinctColors > 1
        ? `Vincolo cella 8x8 C64: rilevati ${distinctColors} colori di primo piano (una cella Hires supporta 1 colore ink + 1 colore sfondo).`
        : null,
  };
}
