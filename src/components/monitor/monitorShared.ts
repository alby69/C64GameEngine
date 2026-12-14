import { GameProject } from '../../data/c64Catalog';
import { ParsedSprite } from '../../utils/c64Utils';

export interface LiveHardwareState {
  gameState: 'TITLE' | 'PLAYING' | 'GAMEOVER';
  rasterLine: number;
  playerX: number;
  playerY: number;
  bulletOn: boolean;
  bulletX: number;
  bulletY: number;
  score: number;
  hiScore: number;
  lives: number;
  wave: number;
  frame: number;
}

export interface KeysState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  thrust: boolean;
  fire: boolean;
  hyper: boolean;
}

export interface HudStats {
  score: number;
  hiScore: number;
  lives: number;
  wave: number;
}

export interface SimRenderContext {
  ctx: CanvasRenderingContext2D;
  project: GameProject;
  sprites: ParsedSprite[];
  scrStrings: string[];
  keys: KeysState;
  running: boolean;
  soundEnabled: boolean;
  crtEnabled: boolean;
  phosphor: 'white' | 'green' | 'amber';
  showHitboxes: boolean;
  borderHex: string;
  bgHex: string;
  textHex: string;
  setMode: (mode: 'TITLE' | 'PLAYING' | 'GAMEOVER') => void;
  setHudStats: (stats: HudStats) => void;
  onHardwareStateChange?: (state: LiveHardwareState) => void;
}

export interface Bunker {
  x: number;
  y: number;
  grid: number[][];
}

export interface Explosion {
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
  color: string;
}

export interface AsteroidEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: 0 | 1 | 2 | 3;
  variant: number;
}

export interface AstBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromUfo: boolean;
}

// 32 direction vectors (scale 12), clockwise from straight up (0)
export const TX32 = [
  0, 2, 5, 7, 8, 10, 11, 12, 12, 12, 11, 10, 8, 7, 5, 2,
  0, -2, -5, -7, -8, -10, -11, -12, -12, -12, -11, -10, -8, -7, -5, -2,
];

export const TY32 = [
  -12, -12, -11, -10, -8, -7, -5, -2, 0, 2, 5, 7, 8, 10, 11, 12,
  12, 12, 11, 10, 8, 7, 5, 2, 0, -2, -5, -7, -8, -10, -11, -12,
];

export const PWX = 20480;
export const PWY = 12800;
export const AST_RADII = [0, 5, 8, 12];

export const STARS = Array.from({ length: 28 }, (_, i) => ({
  x: 24 + ((i * 73) % 312),
  y: 26 + ((i * 41) % 184),
  phase: i * 9,
}));

export function wrapX(v: number): number {
  let r = v;
  if (r < 0) r += PWX;
  if (r >= PWX) r -= PWX;
  return r;
}

export function wrapY(v: number): number {
  let r = v;
  if (r < 0) r += PWY;
  if (r >= PWY) r -= PWY;
  return r;
}

export function nearToroidal(x1: number, y1: number, x2: number, y2: number, r: number): boolean {
  let dx = Math.abs(x1 - x2) >> 6;
  let dy = Math.abs(y1 - y2) >> 6;
  if (dx > 160) dx = 320 - dx;
  if (dy > 100) dy = 200 - dy;
  if (dx >= r || dy >= r) return false;
  return dx + dy <= r + Math.floor(r / 2);
}

export function createBunkerGrid(): number[][] {
  const rows = 10;
  const cols = 18;
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      const topChamfer =
        (r === 0 && (c < 3 || c >= cols - 3)) || (r === 1 && (c < 1 || c >= cols - 1));
      const bottomArch = r >= 6 && c >= 5 && c <= cols - 6;
      row.push(topChamfer || bottomArch ? 0 : 1);
    }
    grid.push(row);
  }
  return grid;
}

export function createInitialBunkers(): Bunker[] {
  return [46, 114, 182, 250].map((x) => ({
    x,
    y: 162,
    grid: createBunkerGrid(),
  }));
}

export function extractScrStrings(project: GameProject): string[] {
  const strings: string[] = [];
  for (const file of project.files) {
    const matches = file.content.matchAll(/!scr\s+"([^"]+)"/g);
    for (const m of matches) {
      strings.push(m[1].toUpperCase());
    }
  }
  return strings;
}

export function drawSprite24x21(
  ctx: CanvasRenderingContext2D,
  sprite: ParsedSprite | undefined,
  x: number,
  y: number,
  colorHex: string,
  scale = 1
): void {
  if (!sprite) return;
  ctx.fillStyle = colorHex;
  for (let row = 0; row < 21; row++) {
    const rowData = sprite.pixels[row];
    if (!rowData) continue;
    for (let col = 0; col < 24; col++) {
      if (rowData[col]) {
        ctx.fillRect(Math.round(x + col * scale), Math.round(y + row * scale), scale, scale);
      }
    }
  }
}

export function applyCrtAndPhosphorOverlay(
  ctx: CanvasRenderingContext2D,
  crtEnabled: boolean,
  phosphor: 'white' | 'green' | 'amber'
): void {
  if (crtEnabled) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < 240; y += 2) {
      ctx.fillRect(0, y, 360, 1);
    }
  }
  if (phosphor === 'green') {
    ctx.fillStyle = 'rgba(148, 224, 137, 0.12)';
    ctx.fillRect(0, 0, 360, 240);
  } else if (phosphor === 'amber') {
    ctx.fillStyle = 'rgba(255, 176, 0, 0.14)';
    ctx.fillRect(0, 0, 360, 240);
  }
}
