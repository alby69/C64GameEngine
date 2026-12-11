import { GameProject } from '../data/c64Catalog';
import { CharTile } from './charsetData';

const IDB_NAME = 'c64_game_engine_db';
const IDB_VERSION = 1;
const STORE_STATE = 'workspace_state';
const RECORD_KEY = 'studio_snapshot_v1';
export const LEGACY_LOCAL_STORAGE_KEY = 'c64_game_engine_projects_v1';
const FALLBACK_CHARSET_STORAGE_KEY = 'c64_game_engine_charsets_v1';

export interface PersistedStudioSnapshot {
  version: 1;
  customProjects: GameProject[];
  charsetsByProject: Record<string, CharTile[]>;
  updatedAt: string;
}

export interface ProjectArchiveBundle {
  format: 'c64gameengine-archive';
  archiveVersion: 1;
  exportedAt: string;
  project: GameProject;
  charset?: CharTile[];
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadPersistedStudioSnapshot(): Promise<PersistedStudioSnapshot | null> {
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const record = await new Promise<PersistedStudioSnapshot | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_STATE, 'readonly');
        const store = tx.objectStore(STORE_STATE);
        const req = store.get(RECORD_KEY);
        req.onsuccess = () => resolve(req.result as PersistedStudioSnapshot | undefined);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
      });
      db.close();
      if (record && Array.isArray(record.customProjects)) {
        return record;
      }
    } catch {
      // Fallback gracefully to localStorage migration below
    }
  }

  try {
    if (typeof localStorage === 'undefined') return null;
    const rawProjects = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    const rawCharsets = localStorage.getItem(FALLBACK_CHARSET_STORAGE_KEY);
    const customProjects: GameProject[] = rawProjects ? JSON.parse(rawProjects) : [];
    const charsetsByProject: Record<string, CharTile[]> = rawCharsets ? JSON.parse(rawCharsets) : {};
    if (!Array.isArray(customProjects) && !Object.keys(charsetsByProject).length) return null;
    return {
      version: 1,
      customProjects: Array.isArray(customProjects) ? customProjects : [],
      charsetsByProject: charsetsByProject && typeof charsetsByProject === 'object' ? charsetsByProject : {},
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function savePersistedStudioSnapshot(
  customProjects: GameProject[],
  charsetsByProject: Record<string, CharTile[]>
): Promise<void> {
  const snapshot: PersistedStudioSnapshot = {
    version: 1,
    customProjects,
    charsetsByProject,
    updatedAt: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LEGACY_LOCAL_STORAGE_KEY, JSON.stringify(customProjects));
      localStorage.setItem(FALLBACK_CHARSET_STORAGE_KEY, JSON.stringify(charsetsByProject));
    } catch {
      // Ignore quota errors on fallback cache
    }
  }

  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_STATE, 'readwrite');
        const store = tx.objectStore(STORE_STATE);
        store.put(snapshot, RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      });
      db.close();
    } catch {
      // Fallback already persisted to localStorage
    }
  }
}

export function exportProjectArchiveJson(project: GameProject, charset?: CharTile[]): string {
  const bundle: ProjectArchiveBundle = {
    format: 'c64gameengine-archive',
    archiveVersion: 1,
    exportedAt: new Date().toISOString(),
    project,
    ...(charset ? { charset } : {}),
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseImportedProjectArchive(rawText: string): {
  ok: boolean;
  bundle?: ProjectArchiveBundle;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as Partial<ProjectArchiveBundle> & Partial<GameProject>;
    if (
      parsed &&
      parsed.format === 'c64gameengine-archive' &&
      parsed.project &&
      typeof parsed.project.id === 'string' &&
      typeof parsed.project.slug === 'string' &&
      Array.isArray(parsed.project.files)
    ) {
      return {
        ok: true,
        bundle: {
          format: 'c64gameengine-archive',
          archiveVersion: 1,
          exportedAt: parsed.exportedAt ?? new Date().toISOString(),
          project: { ...parsed.project, isBuiltIn: false },
          ...(Array.isArray(parsed.charset) ? { charset: parsed.charset } : {}),
        },
      };
    }

    // Also allow importing a raw GameProject export
    if (parsed && typeof parsed.id === 'string' && typeof parsed.slug === 'string' && Array.isArray(parsed.files)) {
      return {
        ok: true,
        bundle: {
          format: 'c64gameengine-archive',
          archiveVersion: 1,
          exportedAt: new Date().toISOString(),
          project: { ...(parsed as GameProject), isBuiltIn: false },
        },
      };
    }

    return { ok: false, error: 'Archivio JSON non valido: mancano slug, id o elenco file del progetto.' };
  } catch (err) {
    return {
      ok: false,
      error: `Errore parsing JSON archivio: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
