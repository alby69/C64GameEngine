import { RepoFile } from '../data/repoTypes';
import {
  CHAR_BANK_SIZE,
  CHAR_SIZE,
  SCREEN_COLS,
  SCREEN_ROWS,
  SPRITE_H,
  SPRITE_MC_W,
  SPRITE_W,
  StudioAssetsState,
  createDefaultAssets,
} from './assetTypes';

export const PROJECT_ARCHIVE_SCHEMA = 'c64gameengine.studio.project';
export const PROJECT_ARCHIVE_VERSION = 1;

export interface C64StudioArchive {
  schema: typeof PROJECT_ARCHIVE_SCHEMA;
  version: number;
  exportedAt: string;
  projectName: string;
  assets: StudioAssetsState;
  customFiles: RepoFile[];
  notebookNotes: string;
}

function normalizeMatrix(
  raw: unknown,
  rows: number,
  cols: number,
  maxValue: number,
  fallbackValue = 0
): number[][] {
  if (!Array.isArray(raw)) {
    return Array.from({ length: rows }, () => Array(cols).fill(fallbackValue));
  }
  return Array.from({ length: rows }, (_, y) => {
    const srcRow = Array.isArray(raw[y]) ? raw[y] : [];
    return Array.from({ length: cols }, (_, x) => {
      const v = Number(srcRow[x]);
      if (!Number.isFinite(v)) return fallbackValue;
      return Math.max(0, Math.min(maxValue, Math.trunc(v)));
    });
  });
}

/** Esporta stato completo Studio (sprite, charset, schermo, file custom/examples, appunti) in JSON portabile. */
export function serializeProjectArchive(params: {
  projectName: string;
  assets: StudioAssetsState;
  files: RepoFile[];
  defaultPaths?: Set<string>;
  notebookNotes: string;
}): string {
  const customFiles = params.defaultPaths
    ? params.files.filter(
        (f) => !params.defaultPaths!.has(f.path) || f.group === 'examples'
      )
    : params.files;

  const archive: C64StudioArchive = {
    schema: PROJECT_ARCHIVE_SCHEMA,
    version: PROJECT_ARCHIVE_VERSION,
    exportedAt: new Date().toISOString(),
    projectName: params.projectName.trim() || 'C64GameEngine_Project',
    assets: params.assets,
    customFiles,
    notebookNotes: params.notebookNotes,
  };
  return JSON.stringify(archive, null, 2);
}

/** Valida e ripristina un archivio JSON .c64studio.json con normalizzazione sicura di ogni griglia. */
export function parseProjectArchive(rawJson: string): C64StudioArchive {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File archivio non valido: sintassi JSON corrotta.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Archivio progetto non valido: atteso oggetto JSON.');
  }
  const obj = parsed as Partial<C64StudioArchive>;
  if (obj.schema !== PROJECT_ARCHIVE_SCHEMA) {
    throw new Error(
      `Schema archivio non riconosciuto (${String(obj.schema ?? 'assente')}). Atteso "${PROJECT_ARCHIVE_SCHEMA}".`
    );
  }

  const defaults = createDefaultAssets();
  const rawAssets = obj.assets as Partial<StudioAssetsState> | undefined;

  const sprites =
    Array.isArray(rawAssets?.sprites) && rawAssets.sprites.length > 0
      ? rawAssets.sprites.map((sp, i) => {
          const multicolor = Boolean(sp?.multicolor);
          const w = multicolor ? SPRITE_MC_W : SPRITE_W;
          return {
            id: typeof sp?.id === 'string' && sp.id ? sp.id : `spr-imp-${i}`,
            name: typeof sp?.name === 'string' && sp.name ? sp.name : `sprite_${i}`,
            multicolor,
            pixels: normalizeMatrix(sp?.pixels, SPRITE_H, w, multicolor ? 3 : 1, 0),
            spriteColor: Number.isFinite(Number(sp?.spriteColor)) ? Number(sp.spriteColor) & 0x0f : 7,
            mcColor1: Number.isFinite(Number(sp?.mcColor1)) ? Number(sp.mcColor1) & 0x0f : 1,
            mcColor2: Number.isFinite(Number(sp?.mcColor2)) ? Number(sp.mcColor2) & 0x0f : 2,
            bgColor: Number.isFinite(Number(sp?.bgColor)) ? Number(sp.bgColor) & 0x0f : 0,
          };
        })
      : defaults.sprites;

  const rawChars = Array.isArray(rawAssets?.chars) ? rawAssets.chars : [];
  const chars = Array.from({ length: CHAR_BANK_SIZE }, (_, idx) => {
    const src = rawChars[idx] ?? defaults.chars[idx];
    return {
      index: idx,
      name: typeof src?.name === 'string' && src.name ? src.name : `char_${idx}`,
      pixels: normalizeMatrix(src?.pixels, CHAR_SIZE, CHAR_SIZE, 1, 0),
    };
  });

  const rawScreen = rawAssets?.screen;
  const screen = rawScreen
    ? {
        name:
          typeof rawScreen.name === 'string' && rawScreen.name
            ? rawScreen.name
            : defaults.screen.name,
        bgColor: Number.isFinite(Number(rawScreen.bgColor))
          ? Number(rawScreen.bgColor) & 0x0f
          : defaults.screen.bgColor,
        borderColor: Number.isFinite(Number(rawScreen.borderColor))
          ? Number(rawScreen.borderColor) & 0x0f
          : defaults.screen.borderColor,
        tiles: normalizeMatrix(rawScreen.tiles, SCREEN_ROWS, SCREEN_COLS, CHAR_BANK_SIZE - 1, 0),
        colors: normalizeMatrix(rawScreen.colors, SCREEN_ROWS, SCREEN_COLS, 15, 14),
      }
    : defaults.screen;

  const customFiles: RepoFile[] = Array.isArray(obj.customFiles)
    ? obj.customFiles
        .filter(
          (f): f is RepoFile =>
            Boolean(f) && typeof f.path === 'string' && typeof f.content === 'string'
        )
        .map((f) => ({
          path: f.path,
          language: f.language === 'markdown' ? 'markdown' : f.language === 'text' ? 'text' : 'python',
          group: f.group ?? 'examples',
          layer: f.layer,
          description: typeof f.description === 'string' ? f.description : `Importato (${f.path})`,
          content: f.content,
        }))
    : [];

  return {
    schema: PROJECT_ARCHIVE_SCHEMA,
    version: typeof obj.version === 'number' ? obj.version : PROJECT_ARCHIVE_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    projectName:
      typeof obj.projectName === 'string' && obj.projectName
        ? obj.projectName
        : 'C64GameEngine_Project',
    assets: { sprites, chars, screen },
    customFiles,
    notebookNotes: typeof obj.notebookNotes === 'string' ? obj.notebookNotes : '',
  };
}

export function downloadProjectArchive(jsonContent: string, projectName: string): void {
  if (typeof document === 'undefined') return;
  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'c64gameengine-project';
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.c64studio.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
