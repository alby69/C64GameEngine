import fs from 'node:fs';
import path from 'node:path';
import type { VirtualFile } from './c64Types';
import type { AssetCatalogFile } from '../utils/c64AssetIR';

export function loadEngineFilesFromDisk(rootDir = process.cwd()): VirtualFile[] {
  const engineDir = path.join(rootDir, 'engine');
  if (!fs.existsSync(engineDir)) return [];
  const entries = fs.readdirSync(engineDir).filter((name: string) => /\.(asm|inc)$/i.test(name)).sort();
  return entries.map((name: string, idx: number) => ({
    id: `eng-node-${idx}`,
    path: `engine/${name}`,
    name,
    folder: 'engine' as const,
    readOnly: true,
    content: fs.readFileSync(path.join(engineDir, name), 'utf8'),
  }));
}

export function loadGameFilesFromDisk(gameDir: string): VirtualFile[] {
  if (!fs.existsSync(gameDir)) return [];
  const entries = fs.readdirSync(gameDir).filter((name: string) => /\.(asm|inc)$/i.test(name)).sort();
  const slug = path.basename(gameDir);
  return entries.map((name: string, idx: number) => ({
    id: `game-node-${slug}-${idx}`,
    path: `games/${slug}/${name}`,
    name,
    folder: 'game' as const,
    content: fs.readFileSync(path.join(gameDir, name), 'utf8'),
  }));
}

export function loadCatalogFromDisk(rootDir = process.cwd()): AssetCatalogFile {
  const catalogPath = path.join(rootDir, 'assets', 'catalog.json');
  const raw = fs.readFileSync(catalogPath, 'utf8');
  return JSON.parse(raw) as AssetCatalogFile;
}
