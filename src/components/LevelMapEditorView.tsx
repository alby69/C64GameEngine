import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import { CharTile, drawCharTileToCanvas } from '../utils/charsetData';
import { FROG_GLYPH_BYTES, FROG_LANEDEF, drawMulticolorCharCell } from '../utils/frogPresets';
import { buildF1TrackMap } from '../utils/f1Presets';
import { buildDkStage1AttrGrid, buildDkStage1VisualGrid } from '../utils/dkPresets';
import { downloadTextFile } from '../utils/c64Utils';
import { C64Asset, importTiledMapJson } from '../utils/c64AssetIR';
import { playSidPresetSfx } from '../utils/sidAudio';

interface LevelMapEditorViewProps {
  charset: CharTile[];
  activeProject: GameProject;
  onSaveFileToProject: (projectId: string, filename: string, content: string) => void;
}

type TileBehavior =
  | 'empty'
  | 'solid'
  | 'platform'
  | 'ladder'
  | 'ladder_broken'
  | 'pickup'
  | 'hazard'
  | 'spawn';

type ProjectScope = 'common' | 'frog' | 'f1' | 'donkey-kong';

interface TileBrush {
  tileIdx: number;
  charId: number;
  color: number;
  name: string;
  behavior: TileBehavior;
  scope: ProjectScope;
  multicolor?: boolean;
  dkAttr?: 0 | 1 | 2 | 3; // 0=vuoto, 1=trave solida, 2=scala, 3=scala rotta
}

const TILE_PALETTE: TileBrush[] = [
  // Common (0..9)
  { tileIdx: 0, charId: 0x20, color: 1, name: 'Vuoto / Sfondo', behavior: 'empty', scope: 'common', dkAttr: 0 },
  { tileIdx: 1, charId: 0x60, color: 8, name: 'Muro Mattoni', behavior: 'solid', scope: 'common', dkAttr: 1 },
  { tileIdx: 2, charId: 0x61, color: 15, name: 'Blocco Solido', behavior: 'solid', scope: 'common', dkAttr: 1 },
  { tileIdx: 3, charId: 0x62, color: 3, name: 'Piattaforma', behavior: 'platform', scope: 'common', dkAttr: 1 },
  { tileIdx: 4, charId: 0x63, color: 7, name: 'Scala', behavior: 'ladder', scope: 'common', dkAttr: 2 },
  { tileIdx: 5, charId: 0x64, color: 7, name: 'Gemma (+100)', behavior: 'pickup', scope: 'common', dkAttr: 0 },
  { tileIdx: 6, charId: 0x65, color: 2, name: 'Spuntoni', behavior: 'hazard', scope: 'common', dkAttr: 0 },
  { tileIdx: 7, charId: 0x66, color: 13, name: 'Spawn Giocatore', behavior: 'spawn', scope: 'common', dkAttr: 0 },
  { tileIdx: 8, charId: 0x6e, color: 14, name: 'Acqua', behavior: 'hazard', scope: 'common', dkAttr: 0 },
  { tileIdx: 9, charId: 0x6f, color: 5, name: 'Cespuglio', behavior: 'empty', scope: 'common', dkAttr: 0 },

  // Frog (10..21)
  { tileIdx: 10, charId: 64, color: 15, name: 'Fiume (Frog)', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 11, charId: 65, color: 15, name: 'Tronco Sx (Frog)', behavior: 'platform', scope: 'frog', multicolor: true },
  { tileIdx: 12, charId: 66, color: 15, name: 'Tronco C (Frog)', behavior: 'platform', scope: 'frog', multicolor: true },
  { tileIdx: 13, charId: 67, color: 15, name: 'Tronco Dx (Frog)', behavior: 'platform', scope: 'frog', multicolor: true },
  { tileIdx: 14, charId: 68, color: 13, name: 'Tartaruga Sx', behavior: 'platform', scope: 'frog', multicolor: true },
  { tileIdx: 15, charId: 69, color: 13, name: 'Tartaruga Dx', behavior: 'platform', scope: 'frog', multicolor: true },
  { tileIdx: 16, charId: 72, color: 11, name: 'Auto A Sx', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 17, charId: 73, color: 11, name: 'Auto A Dx', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 18, charId: 74, color: 10, name: 'Bolide Sx', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 19, charId: 75, color: 10, name: 'Bolide Dx', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 20, charId: 76, color: 15, name: 'Camion Rimorchio', behavior: 'hazard', scope: 'frog', multicolor: true },
  { tileIdx: 21, charId: 77, color: 9, name: 'Camion Cabina', behavior: 'hazard', scope: 'frog', multicolor: true },

  // F1 2026 (22..26)
  { tileIdx: 22, charId: 0x61, color: 5, name: 'Erba Circuito F1', behavior: 'hazard', scope: 'f1' },
  { tileIdx: 23, charId: 0x61, color: 11, name: 'Asfalto F1', behavior: 'empty', scope: 'f1' },
  { tileIdx: 24, charId: 0x61, color: 2, name: 'Cordolo Rosso F1', behavior: 'platform', scope: 'f1' },
  { tileIdx: 25, charId: 0x61, color: 1, name: 'Traguardo F1', behavior: 'pickup', scope: 'f1' },
  { tileIdx: 26, charId: 0x60, color: 12, name: 'Tribuna / Box F1', behavior: 'solid', scope: 'f1' },

  // Donkey Kong 25m (27..35)
  { tileIdx: 27, charId: 0x60, color: 2, name: 'Trave Acciaio', behavior: 'solid', scope: 'donkey-kong', dkAttr: 1 },
  { tileIdx: 28, charId: 0x61, color: 3, name: 'Scala Normale', behavior: 'ladder', scope: 'donkey-kong', dkAttr: 2 },
  { tileIdx: 29, charId: 0x62, color: 10, name: 'Scala Rotta', behavior: 'ladder_broken', scope: 'donkey-kong', dkAttr: 3 },
  { tileIdx: 30, charId: 0x63, color: 14, name: 'Bidone OIL Sup', behavior: 'solid', scope: 'donkey-kong', dkAttr: 1 },
  { tileIdx: 31, charId: 0x64, color: 14, name: 'Bidone OIL Inf', behavior: 'solid', scope: 'donkey-kong', dkAttr: 1 },
  { tileIdx: 32, charId: 0x65, color: 8, name: 'Pila Barili', behavior: 'solid', scope: 'donkey-kong', dkAttr: 1 },
  { tileIdx: 33, charId: 0x66, color: 10, name: 'Spawn / Cuore', behavior: 'spawn', scope: 'donkey-kong', dkAttr: 0 },
  { tileIdx: 34, charId: 0x67, color: 3, name: 'Martello', behavior: 'pickup', scope: 'donkey-kong', dkAttr: 0 },
  { tileIdx: 35, charId: 0x69, color: 7, name: 'Fiamma Bidone', behavior: 'hazard', scope: 'donkey-kong', dkAttr: 0 },
];

const FROG_CHAR_TO_TILE: Record<number, number> = {
  32: 0,
  64: 10,
  65: 11,
  66: 12,
  67: 13,
  68: 14,
  69: 15,
  72: 16,
  73: 17,
  74: 18,
  75: 19,
  76: 20,
  77: 21,
};

const DK_CHAR_TO_TILE: Record<number, number> = {
  0x20: 0,
  0x60: 27,
  0x61: 28,
  0x62: 29,
  0x63: 30,
  0x64: 31,
  0x65: 32,
  0x66: 33,
  0x67: 34,
  0x69: 35,
  0x6a: 35,
};

function getBrushesForProject(slug: string): TileBrush[] {
  if (slug === 'frog') {
    return [TILE_PALETTE[0], ...TILE_PALETTE.filter((t) => t.scope === 'frog')];
  }
  if (slug === 'f1') {
    return [TILE_PALETTE[0], ...TILE_PALETTE.filter((t) => t.scope === 'f1')];
  }
  if (slug === 'donkey-kong') {
    return [TILE_PALETTE[0], ...TILE_PALETTE.filter((t) => t.scope === 'donkey-kong')];
  }
  return TILE_PALETTE.filter((t) => t.scope === 'common');
}

interface LevelData {
  id: string;
  name: string;
  cols: number;
  rows: number;
  cells: number[][]; // tileIdx globale in TILE_PALETTE
}

interface ProjectLevelState {
  levels: LevelData[];
  activeLevelId: string;
  useRle: boolean;
  exportAttrMap: boolean;
}

function createSampleLevel(cols = 20, rows = 12): number[][] {
  const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
  for (let c = 0; c < cols; c++) {
    grid[0][c] = 1;
    grid[rows - 1][c] = 1;
  }
  for (let r = 0; r < rows; r++) {
    grid[r][0] = 1;
    grid[r][cols - 1] = 1;
  }
  for (let c = 4; c <= 9; c++) grid[rows - 4][c] = 3;
  for (let c = 12; c <= 16; c++) grid[rows - 6][c] = 3;
  grid[rows - 2][2] = 7; // Spawn
  grid[rows - 5][6] = 5;
  grid[rows - 5][7] = 5;
  grid[rows - 7][14] = 5;
  grid[rows - 2][11] = 6; // Spuntoni
  grid[rows - 2][12] = 6;
  grid[rows - 3][9] = 4;
  grid[rows - 4][9] = 4;
  return grid;
}

function buildFrogLevelData(): LevelData {
  const frogCells = FROG_LANEDEF.map((row) =>
    row.map((code) => FROG_CHAR_TO_TILE[code] ?? 0)
  );
  return { id: 'lvl-frog', name: 'Corsie Frog', cols: 40, rows: 9, cells: frogCells };
}

function buildF1LevelData(): LevelData {
  const f1Map = buildF1TrackMap();
  const mappedCells = f1Map.cells.map((row) =>
    row.map((v) => (v === 0 ? 22 : v === 1 ? 23 : v === 2 ? 24 : v === 3 ? 25 : 26))
  );
  return {
    id: 'lvl-f1-monza',
    name: 'Circuito F1 Monza',
    cols: f1Map.width,
    rows: f1Map.height,
    cells: mappedCells,
  };
}

function buildDkStage1LevelData(): LevelData {
  const vis = buildDkStage1VisualGrid();
  const attr = buildDkStage1AttrGrid();
  const cells = vis.map((row, r) =>
    row.map((cell, c) => {
      const mapped = DK_CHAR_TO_TILE[cell.charId];
      if (mapped !== undefined) return mapped;
      const a = attr[r]?.[c] ?? 0;
      if (a === 1) return 27;
      if (a === 2) return 28;
      if (a === 3) return 29;
      return 0;
    })
  );
  // Segna spawn Jumpman in basso a sinistra sopra P1 e martelli raccoglibili
  cells[21][6] = 33;
  cells[13][7] = 34;
  cells[16][33] = 34;
  return {
    id: 'lvl-dk-25m',
    name: 'Stage 1 - 25m',
    cols: 40,
    rows: 25,
    cells,
  };
}

function buildInitialProjectLevelState(project: GameProject): ProjectLevelState {
  if (project.slug === 'frog') {
    return {
      levels: [buildFrogLevelData()],
      activeLevelId: 'lvl-frog',
      useRle: false,
      exportAttrMap: false,
    };
  }
  if (project.slug === 'f1') {
    return {
      levels: [buildF1LevelData()],
      activeLevelId: 'lvl-f1-monza',
      useRle: false,
      exportAttrMap: false,
    };
  }
  if (project.slug === 'donkey-kong') {
    return {
      levels: [buildDkStage1LevelData()],
      activeLevelId: 'lvl-dk-25m',
      useRle: false,
      exportAttrMap: true,
    };
  }
  return {
    levels: [{ id: 'lvl-1', name: 'Livello 1', cols: 20, rows: 12, cells: createSampleLevel(20, 12) }],
    activeLevelId: 'lvl-1',
    useRle: false,
    exportAttrMap: false,
  };
}

const BEHAVIOR_FLAG: Record<TileBehavior, number> = {
  empty: 0,
  solid: 1,
  platform: 2,
  ladder: 4,
  ladder_broken: 64,
  pickup: 8,
  hazard: 16,
  spawn: 32,
};

function brushToAttrByte(brush: TileBrush): number {
  if (brush.dkAttr !== undefined) return brush.dkAttr;
  if (brush.behavior === 'solid' || brush.behavior === 'platform') return 1;
  if (brush.behavior === 'ladder') return 2;
  if (brush.behavior === 'ladder_broken') return 3;
  return 0;
}

export const LevelMapEditorView: React.FC<LevelMapEditorViewProps> = ({
  charset,
  activeProject,
  onSaveFileToProject,
}) => {
  const [levelsByProject, setLevelsByProject] = useState<Record<string, ProjectLevelState>>(() => ({
    [activeProject.id]: buildInitialProjectLevelState(activeProject),
  }));

  const projectBrushes = useMemo(() => getBrushesForProject(activeProject.slug), [activeProject.slug]);
  const [selectedBrush, setSelectedBrush] = useState<number>(() => projectBrushes[1]?.tileIdx ?? 1);
  const [isPainting, setIsPainting] = useState(false);
  const [playMode, setPlayMode] = useState(false);
  const [playScore, setPlayScore] = useState(0);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [ioMessage, setIoMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const playerRef = useRef<{ r: number; c: number; collected: Set<string> }>({
    r: 10,
    c: 2,
    collected: new Set(),
  });

  useEffect(() => {
    setLevelsByProject((prev) => {
      if (prev[activeProject.id]) return prev;
      return {
        ...prev,
        [activeProject.id]: buildInitialProjectLevelState(activeProject),
      };
    });
    const firstNonEmpty = projectBrushes[1]?.tileIdx ?? projectBrushes[0]?.tileIdx ?? 0;
    setSelectedBrush(firstNonEmpty);
    setPlayMode(false);
  }, [activeProject.id, projectBrushes]);

  const currentProjectState =
    levelsByProject[activeProject.id] ?? buildInitialProjectLevelState(activeProject);
  const { levels, activeLevelId, useRle, exportAttrMap } = currentProjectState;
  const activeLevel = levels.find((l) => l.id === activeLevelId) ?? levels[0];

  const updateProjectState = (updater: (cur: ProjectLevelState) => ProjectLevelState) => {
    setLevelsByProject((prev) => {
      const cur = prev[activeProject.id] ?? buildInitialProjectLevelState(activeProject);
      return {
        ...prev,
        [activeProject.id]: updater(cur),
      };
    });
  };

  const charMap = useMemo(() => {
    const m = new Map<number, CharTile>();
    for (const c of charset) m.set(c.id, c);
    return m;
  }, [charset]);

  const paintCell = (r: number, c: number) => {
    if (playMode) return;
    updateProjectState((cur) => ({
      ...cur,
      levels: cur.levels.map((lvl) => {
        if (lvl.id !== activeLevel.id) return lvl;
        if (r < 0 || r >= lvl.rows || c < 0 || c >= lvl.cols) return lvl;
        return {
          ...lvl,
          cells: lvl.cells.map((row, ri) =>
            ri !== r ? row : row.map((v, ci) => (ci !== c ? v : selectedBrush))
          ),
        };
      }),
    }));
  };

  const resizeLevel = (cols: number, rows: number) => {
    updateProjectState((cur) => ({
      ...cur,
      levels: cur.levels.map((lvl) => {
        if (lvl.id !== activeLevel.id) return lvl;
        const cells = Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (__, c) => lvl.cells[r]?.[c] ?? 0)
        );
        return { ...lvl, cols, rows, cells };
      }),
    }));
  };

  const addLevel = () => {
    const idx = levels.length + 1;
    const newId = `lvl-${Date.now()}`;
    const blankOrSample =
      activeProject.slug === 'donkey-kong' || activeProject.slug === 'frog' || activeProject.slug === 'f1'
        ? Array.from({ length: activeLevel.rows }, () => Array.from({ length: activeLevel.cols }, () => 0))
        : createSampleLevel(activeLevel.cols, activeLevel.rows);
    updateProjectState((cur) => ({
      ...cur,
      levels: [
        ...cur.levels,
        {
          id: newId,
          name: `Livello ${idx}`,
          cols: activeLevel.cols,
          rows: activeLevel.rows,
          cells: blankOrSample,
        },
      ],
      activeLevelId: newId,
    }));
  };

  const deleteLevel = (id: string) => {
    if (levels.length <= 1) return;
    updateProjectState((cur) => {
      const remaining = cur.levels.filter((l) => l.id !== id);
      return {
        ...cur,
        levels: remaining,
        activeLevelId: cur.activeLevelId === id ? remaining[0].id : cur.activeLevelId,
      };
    });
  };

  const restoreProjectPreset = () => {
    setPlayMode(false);
    if (activeProject.slug === 'frog') {
      const preset = buildFrogLevelData();
      updateProjectState((cur) => ({
        ...cur,
        levels: [preset, ...cur.levels.filter((l) => l.id !== preset.id)],
        activeLevelId: preset.id,
      }));
      setSelectedBrush(11);
      return;
    }
    if (activeProject.slug === 'f1') {
      const preset = buildF1LevelData();
      updateProjectState((cur) => ({
        ...cur,
        levels: [preset, ...cur.levels.filter((l) => l.id !== preset.id)],
        activeLevelId: preset.id,
      }));
      setSelectedBrush(23);
      return;
    }
    if (activeProject.slug === 'donkey-kong') {
      const preset = buildDkStage1LevelData();
      updateProjectState((cur) => ({
        ...cur,
        levels: [preset, ...cur.levels.filter((l) => l.id !== preset.id)],
        activeLevelId: preset.id,
      }));
      setSelectedBrush(27);
    }
  };

  const startPlayTest = () => {
    let spawnR = 1;
    let spawnC = 1;
    for (let r = 0; r < activeLevel.rows; r++) {
      for (let c = 0; c < activeLevel.cols; c++) {
        const brush = TILE_PALETTE[activeLevel.cells[r][c]];
        if (brush?.behavior === 'spawn') {
          spawnR = r;
          spawnC = c;
        }
      }
    }
    playerRef.current = { r: spawnR, c: spawnC, collected: new Set() };
    setPlayScore(0);
    setPlayMode(true);
  };

  // Keyboard movement in "Prova Livello"
  useEffect(() => {
    if (!playMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      let dr = 0;
      let dc = 0;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dr = -1;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dr = 1;
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dc = -1;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dc = 1;
      else return;

      e.preventDefault();
      const nr = playerRef.current.r + dr;
      const nc = playerRef.current.c + dc;
      if (nr < 0 || nr >= activeLevel.rows || nc < 0 || nc >= activeLevel.cols) return;

      const tileId = activeLevel.cells[nr][nc];
      const brush = TILE_PALETTE[tileId] ?? TILE_PALETTE[0];
      if (brush.behavior === 'solid' || brush.behavior === 'ladder_broken') return;

      if (brush.behavior === 'hazard') {
        playSidPresetSfx('explosion');
        startPlayTest();
        return;
      }

      playerRef.current.r = nr;
      playerRef.current.c = nc;

      const key = `${nr},${nc}`;
      if (brush.behavior === 'pickup' && !playerRef.current.collected.has(key)) {
        playerRef.current.collected.add(key);
        setPlayScore((s) => s + 100);
        playSidPresetSfx('blip');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playMode, activeLevel]);

  // Render map canvas
  useEffect(() => {
    let animId = 0;
    const isFrog = activeProject.slug === 'frog';
    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cellPx = Math.floor(Math.min(640 / activeLevel.cols, 384 / activeLevel.rows));
      const scale = Math.max(1, Math.floor(cellPx / 8));
      const step = scale * 8;

      canvas.width = activeLevel.cols * step;
      canvas.height = activeLevel.rows * step;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < activeLevel.rows; r++) {
        for (let c = 0; c < activeLevel.cols; c++) {
          const tileIdx = activeLevel.cells[r][c];
          const brush = TILE_PALETTE[tileIdx] ?? TILE_PALETTE[0];
          if (playMode && brush.behavior === 'pickup' && playerRef.current.collected.has(`${r},${c}`)) {
            continue;
          }
          if (playMode && brush.behavior === 'spawn') continue;
          const frogBytes = isFrog ? FROG_GLYPH_BYTES[brush.charId] : undefined;
          if (isFrog && brush.multicolor && frogBytes) {
            drawMulticolorCharCell(
              ctx,
              frogBytes,
              c * step,
              r * step,
              brush.color,
              '#000000',
              C64_PALETTE[6].hex,
              C64_PALETTE[9].hex,
              scale
            );
          } else {
            const tile = charMap.get(brush.charId);
            const hex = C64_PALETTE[brush.color]?.hex ?? '#FFFFFF';
            drawCharTileToCanvas(ctx, tile, c * step, r * step, hex, scale);
          }
        }
      }

      if (!playMode) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        for (let c = 1; c < activeLevel.cols; c++) {
          ctx.beginPath();
          ctx.moveTo(c * step + 0.5, 0);
          ctx.lineTo(c * step + 0.5, canvas.height);
          ctx.stroke();
        }
        for (let r = 1; r < activeLevel.rows; r++) {
          ctx.beginPath();
          ctx.moveTo(0, r * step + 0.5);
          ctx.lineTo(canvas.width, r * step + 0.5);
          ctx.stroke();
        }
      } else {
        const heroTile = charMap.get(0x67) ?? charMap.get(0x66);
        drawCharTileToCanvas(
          ctx,
          heroTile,
          playerRef.current.c * step,
          playerRef.current.r * step,
          '#94E089',
          scale
        );
      }

      if (playMode) {
        animId = requestAnimationFrame(render);
      }
    };
    render();
    return () => cancelAnimationFrame(animId);
  }, [activeLevel, charMap, playMode, playScore, activeProject.slug]);

  const levelsAsm = useMemo(() => {
    const p = activeProject.prefix;
    const globalToLocalIdx = new Map<number, number>();
    projectBrushes.forEach((b, i) => globalToLocalIdx.set(b.tileIdx, i));

    const tileCharsLine = projectBrushes
      .map((t) => `$${t.charId.toString(16).toUpperCase().padStart(2, '0')}`)
      .join(', ');
    const tileColsLine = projectBrushes
      .map((t) => `$${t.color.toString(16).toUpperCase().padStart(2, '0')}`)
      .join(', ');
    const tileFlagsLine = projectBrushes
      .map((t) => `$${BEHAVIOR_FLAG[t.behavior].toString(16).toUpperCase().padStart(2, '0')}`)
      .join(', ');

    const levelBlocks = levels.map((lvl, idx) => {
      const n = idx + 1;
      const mappedCells = lvl.cells.map((row) =>
        row.map((globalIdx) => globalToLocalIdx.get(globalIdx) ?? 0)
      );

      let mainSection = '';
      if (!useRle) {
        const rows = mappedCells.map((row) => `    !byte ${row.join(', ')}`).join('\n');
        mainSection = `; ${lvl.name} (${lvl.cols}x${lvl.rows}) - ${lvl.cols * lvl.rows} byte
${p}_level_${n}_cols = ${lvl.cols}
${p}_level_${n}_rows = ${lvl.rows}
${p}_level_${n}_map:
${rows}`;
      } else {
        const flat = mappedCells.flat();
        const rlePairs: string[] = [];
        let i = 0;
        while (i < flat.length) {
          const val = flat[i];
          let count = 1;
          while (i + count < flat.length && flat[i + count] === val && count < 255) {
            count++;
          }
          rlePairs.push(`${count},${val}`);
          i += count;
        }
        mainSection = `; ${lvl.name} (RLE: [ripetizioni, tileId], fine = $00) - ${rlePairs.length * 2 + 1} byte
${p}_level_${n}_cols = ${lvl.cols}
${p}_level_${n}_rows = ${lvl.rows}
${p}_level_${n}_rle:
    !byte ${rlePairs.join(', ')}, $00`;
      }

      if (!exportAttrMap) return mainSection;

      const attrRows = lvl.cells.map((row) => {
        const vals = row.map((globalIdx) => brushToAttrByte(TILE_PALETTE[globalIdx] ?? TILE_PALETTE[0]));
        return `    !byte ${vals.join(',')}`;
      });
      return `${mainSection}

; Mappa Attributi Collisione Secondaria per tile_collision_ext.asm (${lvl.cols}x${lvl.rows})
; 0 = Vuoto, 1 = Solido/Trave, 2 = Scala Normale, 3 = Scala Rotta
${p}_level_${n}_attr:
${attrRows.join('\n')}`;
    });

    return `; =============================================================================
; ${activeProject.title.toUpperCase()} - ${p}_levels.asm
; =============================================================================
; Mappe dei livelli e proprieta' di collisione (generato da Level Map Editor).
; Richiede: ENGINE_USE_TILEMAP = 1${exportAttrMap ? ' + ENGINE_USE_TILE_COLLISION_EXT = 1' : ''}
; Flag collisione: $01=Solido, $02=Piattaforma, $04=Scala, $08=Gemma, $10=Pericolo
; =============================================================================

${p}_load_level_1:
    lda #${p}_level_1_cols
    sta TILE_WIDTH
    lda #${p}_level_1_rows
    sta TILE_HEIGHT
    lda #<${p}_tile_chars
    sta ZP_PTR2
    lda #>${p}_tile_chars
    sta ZP_PTR2 + 1
    lda #<${p}_tile_colors
    sta ZP_PTR3
    lda #>${p}_tile_colors
    sta ZP_PTR3 + 1
    jsr tilemap_set_lookup
${
  useRle
    ? `    lda #<${p}_level_1_rle\n    sta ZP_PTR2\n    lda #>${p}_level_1_rle\n    sta ZP_PTR2 + 1\n    lda #$00\n    sta ZP_PTR3\n    lda #$C2                 ; buffer RLE decompresso a $C200\n    sta ZP_PTR3 + 1\n    jsr tilemap_unpack_rle\n    lda #$00\n    sta ZP_PTR2\n    lda #$C2\n    sta ZP_PTR2 + 1`
    : `    lda #<${p}_level_1_map\n    sta ZP_PTR2\n    lda #>${p}_level_1_map\n    sta ZP_PTR2 + 1`
}
    jsr tilemap_render_grid${
      exportAttrMap
        ? `\n    lda #<${p}_level_1_attr\n    sta ZP_PTR2\n    lda #>${p}_level_1_attr\n    sta ZP_PTR2 + 1\n    jsr tcoll_set_map`
        : ''
    }
    rts

${p}_tile_chars:
    !byte ${tileCharsLine}

${p}_tile_colors:
    !byte ${tileColsLine}

${p}_tile_flags:
    !byte ${tileFlagsLine}

${levelBlocks.join('\n\n')}
`;
  }, [activeProject.prefix, activeProject.title, levels, useRle, exportAttrMap, projectBrushes]);

  const handleMousePaint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (playMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.max(
      0,
      Math.min(activeLevel.cols - 1, Math.floor(((e.clientX - rect.left) / rect.width) * activeLevel.cols))
    );
    const row = Math.max(
      0,
      Math.min(activeLevel.rows - 1, Math.floor(((e.clientY - rect.top) / rect.height) * activeLevel.rows))
    );
    paintCell(row, col);
  };

  const handleSave = () => {
    onSaveFileToProject(activeProject.id, `${activeProject.prefix}_levels.asm`, levelsAsm);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleExportLevelIR = () => {
    const ir: C64Asset = {
      schema: 'c64asset/1',
      id: `${activeProject.prefix}_${activeLevel.id}`,
      kind: 'tilemap',
      mode: activeProject.slug === 'frog' ? 'multicolor' : 'hires',
      size: { w: activeLevel.cols, h: activeLevel.rows },
      colors: { palette: 'studio', own: 0 },
      screenMap: activeLevel.cells.map((row) => [...row]),
      provenance: {
        source: { type: 'library', ref: 'LevelMapEditorView', retrievedOn: new Date().toISOString().slice(0, 10) },
        author: activeProject.title,
        license: { id: 'own', class: 'own', attributionRequired: false },
        hash: `level:${activeProject.slug}:${activeLevel.cols}x${activeLevel.rows}`,
        importer: { name: 'LevelMapEditorView', version: '1.0' },
      },
      constraints: { status: 'ok', issues: [] },
    };
    downloadTextFile(`${activeProject.prefix}_${activeLevel.id}.c64asset.json`, JSON.stringify(ir, null, 2));
    setIoMessage('Esportato livello in IR c64asset/1.');
  };

  const handleImportLevelJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const asset: C64Asset =
        parsed.schema === 'c64asset/1'
          ? (parsed as C64Asset)
          : importTiledMapJson(raw, file.name.replace(/\.[^.]+$/, ''));

      if (!asset.screenMap || asset.screenMap.length === 0) {
        setIoMessage('Nessun layer tilemap trovato nel file.');
        return;
      }
      const cols = Math.min(40, asset.size.w || asset.screenMap[0].length);
      const rows = Math.min(25, asset.size.h || asset.screenMap.length);
      const allowedSet = new Set(projectBrushes.map((b) => b.tileIdx));
      const cells = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (__, c) => {
          const v = asset.screenMap?.[r]?.[c] ?? 0;
          return allowedSet.has(v) ? v : projectBrushes[v % projectBrushes.length]?.tileIdx ?? 0;
        })
      );
      const newId = `lvl-${Date.now()}`;
      updateProjectState((cur) => ({
        ...cur,
        levels: [
          ...cur.levels,
          { id: newId, name: asset.id.slice(0, 24), cols, rows, cells },
        ],
        activeLevelId: newId,
      }));
      const warnText =
        asset.constraints.issues.length > 0
          ? ` (${asset.constraints.issues.map((i) => i.code).join(', ')})`
          : '';
      setIoMessage(`Importato livello ${asset.id} (${cols}×${rows})${warnText}.`);
    } catch (err) {
      setIoMessage(err instanceof Error ? err.message : 'Errore importazione JSON livello.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Editor Mappe dei Livelli (Tilemap & Collisioni)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Progetta livelli multi-stanza per <code className="text-[#ffa657]">{activeProject.title}</code> ed esporta in{' '}
            <code className="text-[#ffa657]">{activeProject.prefix}_levels.asm</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeProject.slug === 'f1' && (
            <button
              type="button"
              onClick={restoreProjectPreset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#ffa657] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
            >
              Circuito F1 Monza (32×16)
            </button>
          )}
          {activeProject.slug === 'frog' && (
            <button
              type="button"
              onClick={restoreProjectPreset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
            >
              Corsie Frog (40×9)
            </button>
          )}
          {activeProject.slug === 'donkey-kong' && (
            <button
              type="button"
              onClick={restoreProjectPreset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#ffa657] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
            >
              Stage 1 25m (40×25)
            </button>
          )}
          {!playMode ? (
            <button
              type="button"
              onClick={startPlayTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2ea043] hover:bg-[#3fb950] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Prova Livello
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPlayMode(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#da3633] hover:bg-[#f85149] text-xs font-semibold text-white transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              Termina Test (Punti: {playScore})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(levelsAsm).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiato' : 'Copia ASM'}
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,.tmj,.c64asset.json"
            onChange={handleImportLevelJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Upload className="w-3.5 h-3.5" />
            Importa Tiled/IR
          </button>
          <button
            type="button"
            onClick={handleExportLevelIR}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            IR
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(`${activeProject.prefix}_levels.asm`, levelsAsm)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            .asm
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Salvato' : 'Salva nel Progetto'}
          </button>
        </div>
      </div>
      {ioMessage && (
        <div className="px-3.5 py-2 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#79c0ff]">
          {ioMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Rooms & Tile Palette */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-5">
          {/* Level Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#8b949e]">Stanze / Livelli ({levels.length})</span>
              <button
                type="button"
                onClick={addLevel}
                className="inline-flex items-center gap-1 text-xs text-[#79c0ff] hover:text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Nuovo Livello
              </button>
            </div>
            <div className="space-y-1">
              {levels.map((lvl) => (
                <div
                  key={lvl.id}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-xs ${
                    lvl.id === activeLevel.id
                      ? 'bg-[#232d42] border-[#4f6df5] text-white'
                      : 'bg-[#0d1117] border-[#242c3d] text-[#8b949e]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlayMode(false);
                      updateProjectState((cur) => ({ ...cur, activeLevelId: lvl.id }));
                    }}
                    className="flex-1 text-left font-medium"
                  >
                    {lvl.name} ({lvl.cols}×{lvl.rows})
                  </button>
                  {levels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteLevel(lvl.id)}
                      className="text-[#8b949e] hover:text-[#f85149] ml-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Dimensions & Compression */}
          <div className="space-y-2.5 border-t border-[#2a3347] pt-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-[#8b949e]">Dimensioni Griglia</span>
                <select
                  value={`${activeLevel.cols}x${activeLevel.rows}`}
                  onChange={(e) => {
                    const [c, r] = e.target.value.split('x').map(Number);
                    resizeLevel(c, r);
                  }}
                  className="w-full px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                >
                  <option value="16x12">16×12 (192 byte)</option>
                  <option value="20x12">20×12 (240 byte)</option>
                  <option value="32x16">32×16 (512 byte)</option>
                  <option value="40x9">40×9 (Corsie 40×9)</option>
                  <option value="40x25">40×25 (Schermo intero)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-5 text-xs text-[#c9d1d9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useRle}
                  onChange={(e) => updateProjectState((cur) => ({ ...cur, useRle: e.target.checked }))}
                  className="w-4 h-4 accent-[#4f6df5]"
                />
                <span>Comprimi RLE</span>
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#c9d1d9] cursor-pointer">
              <input
                type="checkbox"
                checked={exportAttrMap}
                onChange={(e) => updateProjectState((cur) => ({ ...cur, exportAttrMap: e.target.checked }))}
                className="w-4 h-4 accent-[#4f6df5]"
              />
              <span>Esporta Mappa Attributi ($00-$03 · tile_collision_ext)</span>
            </label>
          </div>

          {/* Tile Palette */}
          <div className="border-t border-[#2a3347] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#8b949e]">
              Tavolozza {activeProject.title} ({projectBrushes.length} tile)
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1">
              {projectBrushes.map((t, localIdx) => {
                const tile = charMap.get(t.charId);
                return (
                  <button
                    key={t.tileIdx}
                    type="button"
                    onClick={() => setSelectedBrush(t.tileIdx)}
                    className={`p-2 rounded border text-left flex items-center gap-2.5 transition-colors ${
                      selectedBrush === t.tileIdx
                        ? 'bg-[#232d42] border-[#4f6df5] text-white'
                        : 'bg-[#0d1117] border-[#242c3d] text-[#c9d1d9] hover:border-[#445373]'
                    }`}
                  >
                    <div className="p-1 rounded bg-black shrink-0">
                      <div className="grid" style={{ gridTemplateColumns: 'repeat(8, 2px)' }}>
                        {(tile?.pixels ?? Array(8).fill(Array(8).fill(0))).flatMap((row, r) =>
                          row.map((v: number, c: number) => (
                            <div
                              key={`${r}-${c}`}
                              style={{
                                width: 2,
                                height: 2,
                                backgroundColor: v ? C64_PALETTE[t.color & 15]?.hex ?? '#FFF' : 'transparent',
                              }}
                            />
                          ))
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{t.name}</div>
                      <div className="text-[10px] font-mono text-[#8b949e]">
                        ID {localIdx} · {t.behavior === 'ladder_broken' ? 'rotta' : t.behavior}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right: Level Grid & Live ACME Preview */}
        <section
          className="lg:col-span-8 space-y-4"
          onMouseUp={() => setIsPainting(false)}
          onMouseLeave={() => setIsPainting(false)}
        >
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8b949e]">
                {playMode
                  ? 'Modalità Test attiva: usa WASD o Frecce per muoverti; le scale rotte bloccano il passaggio.'
                  : `Disegno su ${activeLevel.name} (${activeLevel.cols}×${activeLevel.rows})`}
              </span>
              <span className="font-mono text-[#d2a8ff] tabular-nums">
                {activeLevel.cols * activeLevel.rows} tile
              </span>
            </div>

            <div className="rounded-lg border border-[#2a3347] bg-[#05070a] p-3 flex justify-center overflow-x-auto">
              <canvas
                ref={canvasRef}
                onMouseDown={(e) => {
                  setIsPainting(true);
                  handleMousePaint(e);
                }}
                onMouseMove={(e) => {
                  if (isPainting) handleMousePaint(e);
                }}
                className="max-w-full cursor-crosshair rounded-sm"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-2">
            <div className="text-xs font-semibold text-white">
              Anteprima Dati ACME ({useRle ? 'Compresso RLE' : 'Matrice Piatta'}
              {exportAttrMap ? ' + Attributi $00-$03' : ''})
            </div>
            <pre className="p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-48">
              {levelsAsm}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
};
