import {
  C64Asset,
  C64AssetMode,
  C64DitherMode,
  C64FitMode,
  C64PaletteId,
  C64ResampleMode,
  MAX_IMAGE_DIM,
  RgbaBuffer,
  SpriteConvertOutput,
  TilesetConvertOptions,
  TilesetConvertOutput,
  convertRgbaToC64Sprite,
  convertRgbaToC64Tileset,
  parseSpritemateJson,
} from './c64AssetIR';

export interface PngSpriteConversionResult {
  asset: C64Asset;
  mode: C64AssetMode;
  pixels: number[][]; // 21x24 (0/1) per hires o 21x12 (0..3) per multicolor
  primaryColor: number;
  mcol0: number;
  mcol1: number;
  distinctColors: number;
  errorPixels: number;
  errorMask: boolean[][];
  sampledBuffer: RgbaBuffer;
  warning: string | null;
}

export interface PngSpriteOptions {
  fit?: C64FitMode;
  resample?: C64ResampleMode;
  dither?: C64DitherMode;
  palette?: C64PaletteId;
  alphaThreshold?: number;
  transparentColorHex?: string;
  sharedColors?: [number, number];
}

export async function decodeImageFileToRgba(file: File): Promise<RgbaBuffer> {
  if (file.size > 16 * 1024 * 1024) {
    throw new Error('File immagine troppo grande (limite 16 MB).');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossibile leggere immagine PNG'));
      el.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0 || w > MAX_IMAGE_DIM || h > MAX_IMAGE_DIM) {
      throw new Error(`Dimensioni immagine non valide (${w}x${h}; max ${MAX_IMAGE_DIM}x${MAX_IMAGE_DIM}).`);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D non disponibile');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return {
      width: w,
      height: h,
      data: ctx.getImageData(0, 0, w, h).data,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Converte un file PNG in una griglia sprite 24x21 hires o 12x21 multicolore C64 + IR C64Asset,
 * preservando il nero reale (#000000), i colori condivisi $D025/$D026 e la distanza percettiva CIE Lab.
 */
export async function convertPngToC64Sprite(
  file: File,
  mode: C64AssetMode,
  options: PngSpriteOptions = {}
): Promise<PngSpriteConversionResult> {
  const rgba = await decodeImageFileToRgba(file);
  const res: SpriteConvertOutput = convertRgbaToC64Sprite(rgba, {
    id: file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]+/gi, '_').toLowerCase() || 'spr_png',
    mode,
    fit: options.fit,
    resample: options.resample,
    dither: options.dither,
    palette: options.palette,
    alphaThreshold: options.alphaThreshold,
    transparentColorHex: options.transparentColorHex,
    sharedColors: options.sharedColors,
    sourceRef: file.name,
  });

  return {
    asset: res.asset,
    mode: res.mode,
    pixels: res.pixels,
    primaryColor: res.primaryColor,
    mcol0: res.mcol0,
    mcol1: res.mcol1,
    distinctColors: res.distinctColors,
    errorPixels: res.errorPixels,
    errorMask: res.errorMask,
    sampledBuffer: res.sampledBuffer,
    warning: res.warning,
  };
}

/**
 * Converte un file PNG in un carattere/tile 8x8 ($3000) o 4x8 multicolor usando CIE Lab e nero reale valido.
 */
export async function convertPngToC64CharTile(
  file: File,
  options: { mode?: C64AssetMode; palette?: C64PaletteId; bgColor?: number } = {}
): Promise<{
  asset: C64Asset;
  pixels: number[][];
  cellColor: number;
  distinctColors: number;
  warning: string | null;
}> {
  const rgba = await decodeImageFileToRgba(file);
  // Per un singolo tile ridimensiona a 8x8 se l'immagine sorgente non è già multiplo esatto
  const cellRes = convertRgbaToC64Tileset(rgba, {
    id: file.name.replace(/\.[^.]+$/, '').toLowerCase() || 'char_png',
    mode: options.mode ?? 'hires',
    palette: options.palette ?? 'studio',
    bgColor: options.bgColor ?? 0,
    deduplicate: false,
    sourceRef: file.name,
  });

  const firstTile = cellRes.tiles[0] ?? {
    id: 0,
    pixels: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0)),
    cellColor: 1,
  };

  return {
    asset: cellRes.asset,
    pixels: firstTile.pixels,
    cellColor: firstTile.cellColor,
    distinctColors: cellRes.issues.some((i) => i.code === 'CHR-001') ? 2 : 1,
    warning: cellRes.issues[0]?.message ?? null,
  };
}

/**
 * Converte un intero PNG (es. 320x200 o tileset multiplo di 8x8) in tileset deduplicato + mappa schermo (R3.11).
 */
export async function convertPngToC64Tileset(
  file: File,
  options: TilesetConvertOptions
): Promise<TilesetConvertOutput> {
  const rgba = await decodeImageFileToRgba(file);
  return convertRgbaToC64Tileset(rgba, {
    ...options,
    sourceRef: options.sourceRef ?? file.name,
  });
}

export async function importSpritemateFile(file: File): Promise<C64Asset[]> {
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('File Spritemate .spm troppo grande (limite 4 MB).');
  }
  const text = await file.text();
  return parseSpritemateJson(text);
}
