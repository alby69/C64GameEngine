import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Monitor, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { AST_SPRITES_RAW, C64_PALETTE, DK_SPRITES_RAW, ENGINE_FILES, F1_SPRITES_RAW, FROG_SPRITES_RAW, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import { assembleProject } from '../utils/acmeAssembler';
import { C64Emulator, EmulatorSnapshot, HardwareSpriteInfo } from '../utils/c64Emulator';
import { ParsedSprite, parseSpritesFromAsm } from '../utils/c64Utils';
import {
  FROG_BAYC,
  FROG_BSPD,
  FROG_DIRR,
  FROG_GLYPH_BYTES,
  FROG_LANEDEF,
  FROG_LCOLR,
  FROG_TURTLE_FRAMES,
  buildFrogTitleGrid,
  drawMulticolorCharCell,
} from '../utils/frogPresets';
import {
  F1_CIRCUITS,
  F1_LAPS_OPTIONS,
  F1_ROAD_HW,
  F1_TEAMS,
} from '../utils/f1Presets';
import {
  DK_GLYPH_BYTES,
  buildDkStage1AttrGrid,
  buildDkStage1VisualGrid,
  buildDkTitleGrid,
} from '../utils/dkPresets';
import { playSidPresetSfx } from '../utils/sidAudio';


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

interface C64MonitorProps {
  project: GameProject;
  onHardwareStateChange?: (state: LiveHardwareState) => void;
  onRealCpuStateChange?: (snapshot: EmulatorSnapshot, mem: Uint8Array, sprites: HardwareSpriteInfo[]) => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

interface Bunker {
  x: number;
  y: number;
  grid: number[][];
}

interface Explosion {
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
  color: string;
}

interface AsteroidEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: 0 | 1 | 2 | 3;
  variant: number;
}

interface AstBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromUfo: boolean;
}

// 32 direction vectors (scale 12), clockwise from straight up (0)
const TX32 = [
  0, 2, 5, 7, 8, 10, 11, 12, 12, 12, 11, 10, 8, 7, 5, 2,
  0, -2, -5, -7, -8, -10, -11, -12, -12, -12, -11, -10, -8, -7, -5, -2,
];
const TY32 = [
  -12, -12, -11, -10, -8, -7, -5, -2, 0, 2, 5, 7, 8, 10, 11, 12,
  12, 12, 11, 10, 8, 7, 5, 2, 0, -2, -5, -7, -8, -10, -11, -12,
];

const PWX = 20480;
const PWY = 12800;
const AST_RADII = [0, 5, 8, 12];

function wrapX(v: number): number {
  let r = v;
  if (r < 0) r += PWX;
  if (r >= PWX) r -= PWX;
  return r;
}

function wrapY(v: number): number {
  let r = v;
  if (r < 0) r += PWY;
  if (r >= PWY) r -= PWY;
  return r;
}

function nearToroidal(x1: number, y1: number, x2: number, y2: number, r: number): boolean {
  let dx = Math.abs(x1 - x2) >> 6;
  let dy = Math.abs(y1 - y2) >> 6;
  if (dx > 160) dx = 320 - dx;
  if (dy > 100) dy = 200 - dy;
  if (dx >= r || dy >= r) return false;
  return dx + dy <= r + Math.floor(r / 2);
}

function createBunkerGrid(): number[][] {
  const rows = 10;
  const cols = 18;
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      const topChamfer = (r === 0 && (c < 3 || c >= cols - 3)) || (r === 1 && (c < 1 || c >= cols - 1));
      const bottomArch = r >= 6 && c >= 5 && c <= cols - 6;
      row.push(topChamfer || bottomArch ? 0 : 1);
    }
    grid.push(row);
  }
  return grid;
}

function createInitialBunkers(): Bunker[] {
  return [46, 114, 182, 250].map((x) => ({
    x,
    y: 162,
    grid: createBunkerGrid(),
  }));
}

function extractScrStrings(project: GameProject): string[] {
  const strings: string[] = [];
  for (const file of project.files) {
    const matches = file.content.matchAll(/!scr\s+"([^"]+)"/g);
    for (const m of matches) {
      strings.push(m[1].toUpperCase());
    }
  }
  return strings;
}

function drawSprite24x21(
  ctx: CanvasRenderingContext2D,
  sprite: ParsedSprite | undefined,
  x: number,
  y: number,
  colorHex: string,
  scale = 1
) {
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

const STARS = Array.from({ length: 28 }, (_, i) => ({
  x: 24 + ((i * 73) % 312),
  y: 26 + ((i * 41) % 184),
  phase: i * 9,
}));

export const C64Monitor: React.FC<C64MonitorProps> = ({
  project,
  onHardwareStateChange,
  onRealCpuStateChange,
  expanded = false,
  onToggleExpand,
}) => {
  const isLegoProj = project.files.some((f) => f.name === 'project.json');
  const hasRichSim = ['space-invaders', 'asteroids', 'frog', 'f1', 'donkey-kong'].includes(project.slug);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emuRef = useRef<C64Emulator | null>(null);
  const emuImgRef = useRef<ImageData | null>(null);
  const pressedCodesRef = useRef<Set<string>>(new Set());
  const firePulseRef = useRef(0);

  const [running, setRunning] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [crtEnabled, setCrtEnabled] = useState(true);
  const [phosphor, setPhosphor] = useState<'white' | 'green' | 'amber'>('white');
  const [emuMode, setEmuMode] = useState<'real' | 'sim'>(() => (isLegoProj || !hasRichSim ? 'real' : 'sim'));
  const [showHitboxes, setShowHitboxes] = useState(false);
  const [emuBuildError, setEmuBuildError] = useState<string | null>(null);
  const [mode, setMode] = useState<'TITLE' | 'PLAYING' | 'GAMEOVER'>('TITLE');
  const [hudStats, setHudStats] = useState({ score: 0, hiScore: 300, lives: 3, wave: 1 });

  useEffect(() => {
    const lego = project.files.some((f) => f.name === 'project.json');
    const rich = ['space-invaders', 'asteroids', 'frog', 'f1', 'donkey-kong'].includes(project.slug);
    setEmuMode(lego || !rich ? 'real' : 'sim');
  }, [project.id]);

  const reloadRealPrg = () => {
    const res = assembleProject(project, ENGINE_FILES);
    if (!res.ok) {
      setEmuBuildError(res.errors[0]?.message ?? 'Errore compilazione PRG');
      emuRef.current = null;
      return;
    }
    setEmuBuildError(null);
    const emu = new C64Emulator();
    emu.loadPrg(res.prgBytes);
    // Esegue i primi frame di init finche non entra nel ciclo principale
    for (let i = 0; i < 3; i++) emu.runFrame();
    emuRef.current = emu;
  };

  useEffect(() => {
    if (emuMode === 'real') {
      reloadRealPrg();
    }
  }, [project, emuMode]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`c64_hiscore_${project.slug}`);
      if (saved) {
        const n = parseInt(saved, 10);
        if (!isNaN(n)) {
          setHudStats(prev => ({ ...prev, hiScore: n }));
          if (project.slug === 'asteroids') astRef.current.hiScore = n;
          if (project.slug === 'frog') frogRef.current.hiScore = n;
          if (project.slug === 'space-invaders') simRef.current.hiScore = n;
          if (project.slug === 'donkey-kong') dkRef.current.hiScore = n;
        }
      }
    } catch {}
  }, [project.slug]);

  useEffect(() => {
    try {
      if (hudStats.hiScore > 0) {
        localStorage.setItem(`c64_hiscore_${project.slug}`, String(hudStats.hiScore));
      }
    } catch {}
  }, [hudStats.hiScore, project.slug]);

  const keysRef = useRef<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    thrust: boolean;
    fire: boolean;
    hyper: boolean;
  }>({
    left: false,
    right: false,
    up: false,
    down: false,
    thrust: false,
    fire: false,
    hyper: false,
  });

  // Frog sim state (mirrors games/frog/frog_main.asm)
  const frogRef = useRef({
    mode: 'TITLE' as 'TITLE' | 'PLAYING' | 'DYING' | 'GAMEOVER',
    frame: 0,
    titleT: 0,
    titleX: 16,
    fx: 152,
    fu: 11,
    face: 0, // 0:up, 1:down, 2:left, 3:right
    best: 11,
    hopt: 0,
    hc: 0,
    hvx: 0,
    hvy: 0,
    hsx: 0,
    hsy: 0,
    lives: 3,
    level: 1,
    score: 0,
    hiScore: 0,
    nextBonus: 5000,
    bays: [false, false, false, false, false],
    barn: 12,
    tcnt: 0,
    dv: 0,
    sunk: false,
    curG: 0,
    paused: false,
    msg: '',
    msgT: 0,
    dieT: 0,
    dieK: 0,
    dieF: 8,
    overT: 0,
    newRec: false,
    xs: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    off: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    acc: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    spd: [...FROG_BSPD],
  });

  // F1 Grand Prix 2026 sim state
  const f1Ref = useRef({
    mode: 'TITLE' as 'TITLE' | 'MENU_CIRCUIT' | 'MENU_TEAM' | 'MENU_DRIVER' | 'RACE_COUNTDOWN' | 'RACE_ACTIVE' | 'GAMEOVER',
    frame: 0,
    titleT: 0,
    titleCarX: 30,
    circuitId: 14, // default Monza
    teamId: 1,    // default Ferrari
    driverId: 0,  // default Leclerc
    lapsTotal: 3,
    currentLap: 1,
    lapDistance: 0,
    totalDistance: 0,
    speed: 0,
    targetSpeed: 0,
    boostEnergy: 99,
    isBoosting: false,
    playerX: 0, // -1 (left verge) to +1 (right verge), 0 is center
    steerAngle: 0,
    curveX: 0,
    countdown: 5,
    countdownTimer: 0,
    raceTime: 0,
    bestLapTime: 0,
    lastLapTime: 0,
    currentLapTimer: 0,
    position: 22,
    offroadTimer: 0,
    opponents: [] as { teamId: number; code: string; z: number; lane: number; speed: number }[],
    results: [] as { pos: number; name: string; team: string; time: string; pts: number; isPlayer: boolean }[],
  });

  // Space Invaders & generic sim state
  const simRef = useRef({
    mode: 'TITLE' as 'TITLE' | 'PLAYING' | 'GAMEOVER',

    frame: 0,
    playerX: 168,
    playerY: 192,
    bulletOn: false,
    bulletX: 0,
    bulletY: 0,
    bombOn: false,
    bombX: 0,
    bombY: 0,
    ufoOn: false,
    ufoX: 20,
    ufoDir: 1,
    swarmX: 46,
    swarmDir: 1,
    swarmY: 50,
    wave: 1,
    lives: 3,
    score: 0,
    hiScore: 300,
    invulnFrames: 0,
    bunkers: createInitialBunkers(),
    explosions: [] as Explosion[],
    aliensAlive: [
      [true, true, true, true, true, true],
      [true, true, true, true, true, true],
      [true, true, true, true, true, true],
    ],
  });

  // Asteroids sim state
  const astRef = useRef({
    mode: 'TITLE' as 'TITLE' | 'PLAYING' | 'GAMEOVER',
    frame: 0,
    sx: PWX / 2,
    sy: PWY / 2,
    svx: 0,
    svy: 0,
    sa: 0,
    shipOn: true,
    inv: 90,
    deadT: 0,
    rotT: 2,
    ufoOn: false,
    ux: 0,
    uy: 0,
    uvx: 0,
    ut: 520,
    ufire: 0,
    lives: 3,
    wave: 1,
    score: 0,
    hiScore: 0,
    nextLife: 10000,
    beatT: 30,
    beatN: 0,
    clearT: 0,
    overT: 0,
    waveBannerT: 0,
    asteroids: [] as AsteroidEntity[],
    bullets: [] as AstBullet[],
    explosions: [] as Explosion[],
  });

  // Donkey Kong (25m) sim state (mirrors games/donkey-kong/dk_main.asm)
  const dkRef = useRef({
    mode: 'TITLE' as 'TITLE' | 'PLAYING' | 'CLEAR' | 'DYING' | 'GAMEOVER',
    frame: 0,
    px: 72,
    py: 205,
    vy: 0,
    facing: 0, // 0=right, 1=left
    pState: 'IDLE' as 'IDLE' | 'WALK' | 'CLIMB' | 'JUMP',
    animTmr: 0,
    animFrm: 0,
    score: 0,
    hiScore: 5000,
    lives: 3,
    level: 1,
    bonus: 5000,
    bonusTmr: 90,
    dkAnim: 0,
    dkTmr: 36,
    barrelCd: 88,
    hammerTmr: 0,
    ham1Avail: true,
    ham2Avail: true,
    jumpScored: false,
    clearTmr: 0,
    dyingTmr: 0,
    fireSpawned: 0,
    entities: [] as {
      kind: 'BARREL' | 'FIREBALL';
      x: number;
      y: number;
      vx: number;
      vy: number;
      state: 'ROLL' | 'LADDER';
      timer: number;
    }[],
  });

  const resetAliens = () => [
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
  ];

  const spawnAstWave = (waveNum: number) => {
    const count = Math.min(6, 3 + waveNum);
    const list: AsteroidEntity[] = [];
    for (let i = 0; i < count; i++) {
      const fromLeft = Math.random() < 0.5;
      const x = fromLeft ? 0 : Math.floor(Math.random() * 160) * 128;
      const y = fromLeft ? Math.floor(Math.random() * 100) * 128 : 0;
      const vx = (6 + Math.floor(Math.random() * 10)) * (Math.random() < 0.5 ? -1 : 1);
      const vy = (6 + Math.floor(Math.random() * 10)) * (Math.random() < 0.5 ? -1 : 1);
      list.push({ x, y, vx, vy, size: 3, variant: Math.floor(Math.random() * 2) });
    }
    return list;
  };

  const initFrogLanes = (level: number) => {
    const f = frogRef.current;
    const m = Math.min(6, Math.max(0, level - 1));
    f.xs = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    f.off = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    f.acc = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    f.spd = FROG_BSPD.map((sp) => sp + (sp >> 2) * m);
  };

  const respawnFrog = () => {
    const f = frogRef.current;
    f.fx = 152;
    f.fu = 11;
    f.best = 11;
    f.face = 0;
    f.hopt = 0;
    f.hc = 10;
    f.hvx = 0;
    f.hvy = 0;
    f.hsx = 0;
    f.hsy = 0;
    f.barn = 12;
    f.tcnt = 0;
  };

  const resetF1 = (keepSelection = true) => {
    const f = f1Ref.current;
    f.mode = 'TITLE';
    f.frame = 0;
    f.titleT = 0;
    f.titleCarX = 30;
    if (!keepSelection) {
      f.circuitId = 14;
      f.teamId = 1;
      f.driverId = 0;
      f.lapsTotal = 3;
    }
    f.currentLap = 1;
    f.lapDistance = 0;
    f.totalDistance = 0;
    f.speed = 0;
    f.targetSpeed = 0;
    f.boostEnergy = 99;
    f.isBoosting = false;
    f.playerX = 0;
    f.steerAngle = 0;
    f.curveX = 0;
    f.countdown = 5;
    f.countdownTimer = 0;
    f.raceTime = 0;
    f.bestLapTime = 0;
    f.lastLapTime = 0;
    f.currentLapTimer = 0;
    f.position = 22;
    f.offroadTimer = 0;
    f.opponents = [];
    let oppIdx = 0;
    for (let t = 0; t < 11; t++) {
      for (let d = 0; d < 2; d++) {
        if (t === f.teamId && d === f.driverId) continue;
        const tDef = F1_TEAMS[t] || F1_TEAMS[0];
        f.opponents.push({
          teamId: t,
          code: tDef.driverCodes[d],
          z: 80 + oppIdx * 140 + (oppIdx % 3) * 40,
          lane: (oppIdx % 3) - 1,
          speed: 168 + (tDef.pace - 80) * 1.4 + (oppIdx % 4) * 2,
        });
        oppIdx++;
      }
    }
    f.results = [];
  };

  const startF1Race = () => {
    const f = f1Ref.current;
    f.mode = 'RACE_COUNTDOWN';
    f.currentLap = 1;
    f.lapDistance = 0;
    f.totalDistance = 0;
    f.speed = 0;
    f.targetSpeed = 0;
    f.boostEnergy = 99;
    f.isBoosting = false;
    f.playerX = 0;
    f.steerAngle = 0;
    f.curveX = 0;
    f.countdown = 5;
    f.countdownTimer = 35;
    f.raceTime = 0;
    f.currentLapTimer = 0;
    f.position = 22;
    f.results = [];
    setMode('PLAYING');
    if (soundEnabled) playSidPresetSfx('blip');
  };

  const resetSimulation = (keepHi = true) => {
    if (emuMode === 'real') {
      reloadRealPrg();
      setMode('TITLE');
      setHudStats((prev) => ({ score: 0, hiScore: keepHi ? prev.hiScore : 0, lives: 3, wave: 1 }));
      setRunning(true);
      return;
    }

    if (project.slug === 'f1') {
      resetF1(keepHi);
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: 0, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'donkey-kong') {
      const prevHi = keepHi ? dkRef.current.hiScore : 5000;
      dkRef.current = {
        mode: 'TITLE',
        frame: 0,
        px: 72,
        py: 205,
        vy: 0,
        facing: 0,
        pState: 'IDLE',
        animTmr: 0,
        animFrm: 0,
        score: 0,
        hiScore: prevHi,
        lives: 3,
        level: 1,
        bonus: 5000,
        bonusTmr: 90,
        dkAnim: 0,
        dkTmr: 36,
        barrelCd: 88,
        hammerTmr: 0,
        ham1Avail: true,
        ham2Avail: true,
        jumpScored: false,
        clearTmr: 0,
        dyingTmr: 0,
        fireSpawned: 0,
        entities: [],
      };
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'frog') {

      const prevHi = keepHi ? frogRef.current.hiScore : 0;
      frogRef.current = {
        mode: 'TITLE',
        frame: 0,
        titleT: 0,
        titleX: 16,
        fx: 152,
        fu: 11,
        face: 0,
        best: 11,
        hopt: 0,
        hc: 0,
        hvx: 0,
        hvy: 0,
        hsx: 0,
        hsy: 0,
        lives: 3,
        level: 1,
        score: 0,
        hiScore: prevHi,
        nextBonus: 5000,
        bays: [false, false, false, false, false],
        barn: 12,
        tcnt: 0,
        dv: 0,
        sunk: false,
        curG: 0,
        paused: false,
        msg: '',
        msgT: 0,
        dieT: 0,
        dieK: 0,
        dieF: 8,
        overT: 0,
        newRec: false,
        xs: [0, 0, 0, 0, 0, 0, 0, 0, 0],
        off: [0, 0, 0, 0, 0, 0, 0, 0, 0],
        acc: [0, 0, 0, 0, 0, 0, 0, 0, 0],
        spd: [...FROG_BSPD],
      };
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'asteroids') {
      const prevHi = keepHi ? astRef.current.hiScore : 0;
      astRef.current = {
        mode: 'TITLE',
        frame: 0,
        sx: PWX / 2,
        sy: PWY / 2,
        svx: 0,
        svy: 0,
        sa: 0,
        shipOn: true,
        inv: 90,
        deadT: 0,
        rotT: 2,
        ufoOn: false,
        ux: 0,
        uy: 0,
        uvx: 0,
        ut: 520,
        ufire: 0,
        lives: 3,
        wave: 1,
        score: 0,
        hiScore: prevHi,
        nextLife: 10000,
        beatT: 30,
        beatN: 0,
        clearT: 0,
        overT: 0,
        waveBannerT: 0,
        asteroids: [],
        bullets: [],
        explosions: [],
      };
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    const prevHi = keepHi ? simRef.current.hiScore : 300;
    simRef.current = {
      mode: 'TITLE',
      frame: 0,
      playerX: 168,
      playerY: 192,
      bulletOn: false,
      bulletX: 0,
      bulletY: 0,
      bombOn: false,
      bombX: 0,
      bombY: 0,
      ufoOn: false,
      ufoX: 20,
      ufoDir: 1,
      swarmX: 46,
      swarmDir: 1,
      swarmY: 50,
      wave: 1,
      lives: 3,
      score: 0,
      hiScore: prevHi,
      invulnFrames: 0,
      bunkers: createInitialBunkers(),
      explosions: [],
      aliensAlive: resetAliens(),
    };
    setMode('TITLE');
    setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
    setRunning(true);
  };

  useEffect(() => {
    resetSimulation(false);
  }, [project.id]);

  const triggerF1MenuUp = () => {
    const f = f1Ref.current;
    if (f.mode === 'MENU_CIRCUIT') {
      f.circuitId = (f.circuitId + 23) % F1_CIRCUITS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 10) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_DRIVER') {
      f.driverId = f.driverId === 0 ? 1 : 0;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  };

  const triggerF1MenuDown = () => {
    const f = f1Ref.current;
    if (f.mode === 'MENU_CIRCUIT') {
      f.circuitId = (f.circuitId + 1) % F1_CIRCUITS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 1) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_DRIVER') {
      f.driverId = f.driverId === 0 ? 1 : 0;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  };

  const triggerF1MenuLeft = () => {
    const f = f1Ref.current;
    if (f.mode === 'MENU_CIRCUIT') {
      const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
      f.lapsTotal = F1_LAPS_OPTIONS[(idx - 1 + F1_LAPS_OPTIONS.length) % F1_LAPS_OPTIONS.length];
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 10) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  };

  const triggerF1MenuRight = () => {
    const f = f1Ref.current;
    if (f.mode === 'MENU_CIRCUIT') {
      const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
      f.lapsTotal = F1_LAPS_OPTIONS[(idx + 1) % F1_LAPS_OPTIONS.length];
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 1) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  };

  const startPlay = () => {
    if (project.slug === 'f1') {
      const f = f1Ref.current;
      if (f.mode === 'TITLE') {
        f.mode = 'MENU_CIRCUIT';
      } else if (f.mode === 'MENU_CIRCUIT') {
        f.mode = 'MENU_TEAM';
      } else if (f.mode === 'MENU_TEAM') {
        f.mode = 'MENU_DRIVER';
      } else if (f.mode === 'MENU_DRIVER') {
        startF1Race();
      } else if (f.mode === 'GAMEOVER') {
        resetF1(true);
        f.mode = 'MENU_CIRCUIT';
      }
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    if (project.slug === 'donkey-kong') {
      const d = dkRef.current;
      d.mode = 'PLAYING';
      d.score = 0;
      d.lives = 3;
      d.level = 1;
      d.barrelCd = 88;
      d.px = 72;
      d.py = 205;
      d.vy = 0;
      d.facing = 0;
      d.pState = 'IDLE';
      d.bonus = 5000;
      d.bonusTmr = 90;
      d.dkAnim = 0;
      d.dkTmr = 30;
      d.hammerTmr = 0;
      d.ham1Avail = true;
      d.ham2Avail = true;
      d.jumpScored = false;
      d.fireSpawned = 0;
      d.entities = [];
      setMode('PLAYING');
      setHudStats({ score: 0, hiScore: d.hiScore, lives: 3, wave: 1 });
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    if (project.slug === 'frog') {
      const f = frogRef.current;
      f.mode = 'PLAYING';
      f.score = 0;
      f.nextBonus = 5000;
      f.lives = 3;
      f.level = 1;
      f.paused = false;
      f.bays = [false, false, false, false, false];
      f.dv = 0;
      f.sunk = false;
      f.curG = 0;
      f.newRec = false;
      initFrogLanes(1);
      respawnFrog();
      f.msg = 'PRONTI!';
      f.msgT = 60;
      setMode('PLAYING');
      setHudStats({ score: 0, hiScore: f.hiScore, lives: 3, wave: 1 });
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    if (project.slug === 'asteroids') {
      const a = astRef.current;
      a.mode = 'PLAYING';
      a.score = 0;
      a.nextLife = 10000;
      a.lives = 3;
      a.wave = 1;
      a.sx = PWX / 2;
      a.sy = PWY / 2;
      a.svx = 0;
      a.svy = 0;
      a.sa = 0;
      a.shipOn = true;
      a.inv = 90;
      a.deadT = 0;
      a.ufoOn = false;
      a.ut = 500 + Math.floor(Math.random() * 200);
      a.ufire = 0;
      a.beatT = 30;
      a.beatN = 0;
      a.clearT = 0;
      a.overT = 0;
      a.waveBannerT = 70;
      a.bullets = [];
      a.explosions = [];
      a.asteroids = spawnAstWave(1);
      setMode('PLAYING');
      setHudStats({ score: 0, hiScore: a.hiScore, lives: 3, wave: 1 });
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    const s = simRef.current;
    s.mode = 'PLAYING';
    s.score = 0;
    s.lives = 3;
    s.wave = 1;
    s.playerX = 168;
    s.bulletOn = false;
    s.bombOn = false;
    s.ufoOn = false;
    s.swarmX = 46;
    s.swarmY = 50;
    s.swarmDir = 1;
    s.invulnFrames = 0;
    s.bunkers = createInitialBunkers();
    s.explosions = [];
    s.aliensAlive = resetAliens();
    setMode('PLAYING');
    setHudStats({ score: 0, hiScore: s.hiScore, lives: 3, wave: 1 });
    if (soundEnabled && project.usesSid) {
      playSidPresetSfx('blip');
    }
  };

  const triggerHyperspace = () => {
    if (project.slug !== 'asteroids') return;
    const a = astRef.current;
    if (a.mode !== 'PLAYING' || !a.shipOn) return;
    a.sx = Math.floor(Math.random() * 160) * 128;
    a.sy = Math.floor(Math.random() * 100) * 128;
    a.svx = 0;
    a.svy = 0;
    if (soundEnabled) playSidPresetSfx('hyperspace');
    if (Math.floor(Math.random() * 8) === 0) {
      a.shipOn = false;
      a.explosions.push({ x: a.sx, y: a.sy, ttl: 16, maxTtl: 16, color: '#8B5429' });
      a.deadT = 110;
      a.lives = Math.max(0, a.lives - 1);
      if (soundEnabled) playSidPresetSfx('explosion');
    }
  };

  const triggerFire = () => {
    if (emuMode === 'real') {
      firePulseRef.current = 8;
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    if (project.slug === 'f1') {
      const f = f1Ref.current;
      if (f.mode === 'TITLE') {
        f.mode = 'MENU_CIRCUIT';
        if (soundEnabled) playSidPresetSfx('blip');
      } else if (f.mode === 'MENU_CIRCUIT') {
        f.mode = 'MENU_TEAM';
        if (soundEnabled) playSidPresetSfx('blip');
      } else if (f.mode === 'MENU_TEAM') {
        f.mode = 'MENU_DRIVER';
        if (soundEnabled) playSidPresetSfx('blip');
      } else if (f.mode === 'MENU_DRIVER') {
        startF1Race();
      } else if (f.mode === 'RACE_ACTIVE') {
        if (f.boostEnergy > 5) {
          f.isBoosting = true;
          if (soundEnabled) playSidPresetSfx('laser');
        }
      } else if (f.mode === 'GAMEOVER') {
        resetF1(true);
        f.mode = 'MENU_CIRCUIT';
        if (soundEnabled) playSidPresetSfx('blip');
      }
      return;
    }

    if (project.slug === 'donkey-kong') {
      const d = dkRef.current;
      if (d.mode === 'TITLE' || d.mode === 'GAMEOVER') {
        startPlay();
        return;
      }
      if (d.mode === 'PLAYING' && d.pState !== 'JUMP' && d.pState !== 'CLIMB') {
        d.pState = 'JUMP';
        d.vy = -4.2;
        d.jumpScored = false;
        if (soundEnabled) playSidPresetSfx('blip');
      }
      return;
    }

    if (project.slug === 'frog') {
      const f = frogRef.current;
      if (f.mode === 'TITLE' || f.mode === 'GAMEOVER') {
        startPlay();
      }
      return;
    }

    if (project.slug === 'asteroids') {
      const a = astRef.current;
      if (a.mode === 'TITLE' || a.mode === 'GAMEOVER') {
        startPlay();
        return;
      }
      if (!a.shipOn) return;
      const playerShots = a.bullets.filter((b) => !b.fromUfo).length;
      if (playerShots < 4) {
        a.bullets.push({
          x: wrapX(a.sx + TX32[a.sa] * 40),
          y: wrapY(a.sy + TY32[a.sa] * 40),
          vx: TX32[a.sa] * 18,
          vy: TY32[a.sa] * 18,
          life: 48,
          fromUfo: false,
        });
        if (soundEnabled) playSidPresetSfx('laser');
      }
      return;
    }

    const s = simRef.current;
    if (s.mode === 'TITLE' || s.mode === 'GAMEOVER') {
      if (project.usesSprites || project.slug === 'space-invaders') {
        startPlay();
      }
      return;
    }
    if (!s.bulletOn && project.usesSprites) {
      s.bulletOn = true;
      s.bulletX = s.playerX;
      s.bulletY = s.playerY - 10;
      if (soundEnabled && project.usesSid) {
        playSidPresetSfx('laser');
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }
      pressedCodesRef.current.add(e.code);
      const k = e.key.toLowerCase();

      if (emuMode === 'real') {
        if (e.code === 'ArrowLeft' || k === 'a') keysRef.current.left = true;
        if (e.code === 'ArrowRight' || k === 'd') keysRef.current.right = true;
        if (e.code === 'ArrowUp' || k === 'w') {
          e.preventDefault();
          keysRef.current.up = true;
        }
        if (e.code === 'ArrowDown' || k === 's') {
          e.preventDefault();
          keysRef.current.down = true;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          keysRef.current.fire = true;
        }
        return;
      }

      if (project.slug === 'f1') {
        const f = f1Ref.current;
        if (f.mode === 'TITLE') {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            f.mode = 'MENU_CIRCUIT';
            if (soundEnabled) playSidPresetSfx('blip');
          }
          return;
        }
        if (f.mode === 'MENU_CIRCUIT') {
          if (e.code === 'ArrowUp' || k === 'w') {
            e.preventDefault();
            f.circuitId = (f.circuitId + 23) % F1_CIRCUITS.length;
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'ArrowDown' || k === 's') {
            e.preventDefault();
            f.circuitId = (f.circuitId + 1) % F1_CIRCUITS.length;
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'ArrowLeft' || k === 'a') {
            e.preventDefault();
            const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
            f.lapsTotal = F1_LAPS_OPTIONS[(idx - 1 + F1_LAPS_OPTIONS.length) % F1_LAPS_OPTIONS.length];
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'ArrowRight' || k === 'd') {
            e.preventDefault();
            const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
            f.lapsTotal = F1_LAPS_OPTIONS[(idx + 1) % F1_LAPS_OPTIONS.length];
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            f.mode = 'MENU_TEAM';
            if (soundEnabled) playSidPresetSfx('blip');
          }
          return;
        }
        if (f.mode === 'MENU_TEAM') {
          if (e.code === 'ArrowUp' || k === 'w' || e.code === 'ArrowLeft' || k === 'a') {
            e.preventDefault();
            f.teamId = (f.teamId + 10) % F1_TEAMS.length;
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'ArrowDown' || k === 's' || e.code === 'ArrowRight' || k === 'd') {
            e.preventDefault();
            f.teamId = (f.teamId + 1) % F1_TEAMS.length;
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            f.mode = 'MENU_DRIVER';
            if (soundEnabled) playSidPresetSfx('blip');
          }
          return;
        }
        if (f.mode === 'MENU_DRIVER') {
          if (
            e.code === 'ArrowUp' || k === 'w' ||
            e.code === 'ArrowDown' || k === 's' ||
            e.code === 'ArrowLeft' || k === 'a' ||
            e.code === 'ArrowRight' || k === 'd'
          ) {
            e.preventDefault();
            f.driverId = f.driverId === 0 ? 1 : 0;
            if (soundEnabled) playSidPresetSfx('blip');
          } else if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            startF1Race();
          }
          return;
        }
        if (f.mode === 'RACE_ACTIVE') {
          if (e.code === 'ArrowLeft' || k === 'a') keysRef.current.left = true;
          if (e.code === 'ArrowRight' || k === 'd') keysRef.current.right = true;
          if (e.code === 'ArrowUp' || k === 'w') {
            e.preventDefault();
            keysRef.current.up = true;
          }
          if (e.code === 'ArrowDown' || k === 's') {
            e.preventDefault();
            keysRef.current.down = true;
          }
          if (e.code === 'Space') {
            e.preventDefault();
            keysRef.current.fire = true;
          }
          return;
        }
        if (f.mode === 'GAMEOVER') {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            resetF1(true);
            f.mode = 'MENU_CIRCUIT';
            if (soundEnabled) playSidPresetSfx('blip');
          }
          return;
        }
        return;
      }

      if (project.slug === 'frog') {
        if (k === 'p' && !e.repeat && frogRef.current.mode === 'PLAYING') {
          frogRef.current.paused = !frogRef.current.paused;
          return;
        }
        if (e.code === 'ArrowLeft' || k === 'a') keysRef.current.left = true;
        if (e.code === 'ArrowRight' || k === 'd') keysRef.current.right = true;
        if (e.code === 'ArrowUp' || k === 'w') {
          e.preventDefault();
          keysRef.current.up = true;
        }
        if (e.code === 'ArrowDown' || k === 's') {
          e.preventDefault();
          keysRef.current.down = true;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          keysRef.current.fire = true;
          if (!e.repeat) triggerFire();
        }
        return;
      }

      if (project.slug === 'donkey-kong') {
        if (e.code === 'ArrowLeft' || k === 'a') keysRef.current.left = true;
        if (e.code === 'ArrowRight' || k === 'd') keysRef.current.right = true;
        if (e.code === 'ArrowUp' || k === 'w') {
          e.preventDefault();
          keysRef.current.up = true;
        }
        if (e.code === 'ArrowDown' || k === 's') {
          e.preventDefault();
          keysRef.current.down = true;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          keysRef.current.fire = true;
          if (!e.repeat) triggerFire();
        }
        return;
      }

      if (e.code === 'ArrowLeft' || k === 'a' || k === 'o') {
        keysRef.current.left = true;
      }
      if (e.code === 'ArrowRight' || k === 'd' || k === 'p') {
        keysRef.current.right = true;
      }
      if (e.code === 'ArrowUp' || k === 'w' || k === 'q') {
        keysRef.current.thrust = true;
        keysRef.current.up = true;
      }
      if ((e.code === 'ArrowDown' || k === 'h' || k === 's') && !e.repeat) {
        keysRef.current.down = true;
        keysRef.current.hyper = true;
        triggerHyperspace();
      }
      if (e.code === 'Space') {
        e.preventDefault();
        keysRef.current.fire = true;
        if (!e.repeat) triggerFire();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedCodesRef.current.delete(e.code);
      const k = e.key.toLowerCase();
      if (project.slug === 'f1' && emuMode !== 'real') {
        if (e.code === 'ArrowLeft' || k === 'a') keysRef.current.left = false;
        if (e.code === 'ArrowRight' || k === 'd') keysRef.current.right = false;
        if (e.code === 'ArrowUp' || k === 'w') keysRef.current.up = false;
        if (e.code === 'ArrowDown' || k === 's') keysRef.current.down = false;
        if (e.code === 'Space') {
          keysRef.current.fire = false;
          f1Ref.current.isBoosting = false;
        }
        return;
      }
      if (e.code === 'ArrowLeft' || k === 'a' || k === 'o') {
        keysRef.current.left = false;
      }
      if (e.code === 'ArrowRight' || k === 'd' || k === 'p') {
        keysRef.current.right = false;
      }
      if (e.code === 'ArrowUp' || k === 'w' || k === 'q') {
        keysRef.current.thrust = false;
        keysRef.current.up = false;
      }
      if (e.code === 'ArrowDown' || k === 'h' || k === 's') {
        keysRef.current.down = false;
        keysRef.current.hyper = false;
      }
      if (e.code === 'Space') {
        keysRef.current.fire = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [project.id, project.slug, soundEnabled, emuMode]);

  useEffect(() => {
    const spriteFile = project.files.find((f) => f.name.includes('sprites'));
    const fallbackSprites =
      project.slug === 'asteroids'
        ? AST_SPRITES_RAW
        : project.slug === 'frog'
        ? FROG_SPRITES_RAW
        : project.slug === 'f1'
        ? F1_SPRITES_RAW
        : project.slug === 'donkey-kong'
        ? DK_SPRITES_RAW
        : SI_SPRITES_RAW;
    const sprites = parseSpritesFromAsm(spriteFile?.content || fallbackSprites);
    const scrStrings = extractScrStrings(project);
    const dkTitleGrid = project.slug === 'donkey-kong' ? buildDkTitleGrid() : null;
    const dkVisualGrid = project.slug === 'donkey-kong' ? buildDkStage1VisualGrid() : null;
    const dkAttrGrid = project.slug === 'donkey-kong' ? buildDkStage1AttrGrid() : null;

    const borderHex = C64_PALETTE[project.borderColor]?.hex ?? '#000000';
    const bgHex = C64_PALETTE[project.bgColor]?.hex ?? '#000000';
    const textHex = C64_PALETTE[project.textColor]?.hex ?? '#FFFFFF';

    let animId = 0;
    let lastTick = performance.now();

    const erodeBunker = (px: number, py: number, radius = 1): boolean => {
      const s = simRef.current;
      for (const b of s.bunkers) {
        const localCol = Math.floor((px - b.x) / 2);
        const localRow = Math.floor((py - b.y) / 2);
        if (localRow >= 0 && localRow < b.grid.length && localCol >= 0 && localCol < b.grid[0].length) {
          if (b.grid[localRow][localCol] === 1) {
            for (let dr = -radius; dr <= radius; dr++) {
              for (let dc = -radius; dc <= radius; dc++) {
                const rr = localRow + dr;
                const cc = localCol + dc;
                if (rr >= 0 && rr < b.grid.length && cc >= 0 && cc < b.grid[0].length) {
                  b.grid[rr][cc] = 0;
                }
              }
            }
            return true;
          }
        }
      }
      return false;
    };

    const addAstScore = (pts: number) => {
      const a = astRef.current;
      a.score += pts;
      if (a.score > a.hiScore) a.hiScore = a.score;
      if (a.score >= a.nextLife) {
        a.nextLife += 10000;
        if (a.lives < 9) a.lives += 1;
        if (soundEnabled) playSidPresetSfx('blip');
      }
    };

    const killAstShip = () => {
      const a = astRef.current;
      a.shipOn = false;
      a.explosions.push({ x: a.sx, y: a.sy, ttl: 16, maxTtl: 16, color: '#8B5429' });
      a.explosions.push({ x: wrapX(a.sx + 300), y: wrapY(a.sy - 200), ttl: 16, maxTtl: 16, color: '#BFCE72' });
      a.deadT = 110;
      if (a.lives > 0) a.lives -= 1;
      if (soundEnabled) playSidPresetSfx('explosion');
    };

    const hitAsteroid = (idx: number) => {
      const a = astRef.current;
      const target = a.asteroids[idx];
      if (!target || target.size === 0) return;
      const oldSize = target.size;
      const pts = oldSize === 3 ? 20 : oldSize === 2 ? 50 : 100;
      addAstScore(pts);
      a.explosions.push({ x: target.x, y: target.y, ttl: 16, maxTtl: 16, color: '#8B5429' });
      if (soundEnabled) playSidPresetSfx('explosion');

      if (oldSize > 1) {
        const nextSize = (oldSize - 1) as 1 | 2;
        const bonus = (4 - oldSize) * 7;
        const makeSpeed = () => (6 + Math.floor(Math.random() * 10) + bonus) * (Math.random() < 0.5 ? -1 : 1);
        target.size = nextSize;
        target.variant = Math.floor(Math.random() * 2);
        target.vx = makeSpeed();
        target.vy = makeSpeed();

        if (a.asteroids.length < 12) {
          a.asteroids.push({
            x: target.x,
            y: target.y,
            vx: makeSpeed(),
            vy: makeSpeed(),
            size: nextSize,
            variant: Math.floor(Math.random() * 2),
          });
        }
      } else {
        target.size = 0;
      }
      a.asteroids = a.asteroids.filter((r) => r.size > 0);
    };

    const renderFrame = (now: number) => {
      animId = requestAnimationFrame(renderFrame);
      if (now - lastTick < 33) return;
      lastTick = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (emuMode === 'real') {
        const emu = emuRef.current;
        if (emu) {
          const pulseFire = firePulseRef.current > 0;
          if (firePulseRef.current > 0) firePulseRef.current -= 1;
          emu.setInputState({
            left: keysRef.current.left,
            right: keysRef.current.right,
            up: keysRef.current.up,
            down: keysRef.current.down,
            fire: keysRef.current.fire || pulseFire,
            keys: pressedCodesRef.current,
          });
          if (running) {
            emu.runFrame();
          }
          if (!emuImgRef.current) {
            emuImgRef.current = ctx.createImageData(360, 240);
          }
          emu.renderFrameToBuffer(emuImgRef.current.data);
          ctx.putImageData(emuImgRef.current, 0, 0);

          const snap = emu.getSnapshot();
          const hwSprites = emu.getHardwareSprites();

          if (showHitboxes) {
            ctx.save();
            ctx.font = '8px monospace';
            for (const sp of hwSprites) {
              if (!sp.enabled) continue;
              ctx.strokeStyle = sp.slot === 0 ? '#7ee787' : '#ffa657';
              ctx.lineWidth = 1;
              ctx.strokeRect(sp.canvasX + 0.5, sp.canvasY + 0.5, sp.width, sp.height);
              ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
              ctx.fillRect(sp.canvasX, Math.max(2, sp.canvasY - 9), 52, 8);
              ctx.fillStyle = sp.slot === 0 ? '#7ee787' : '#ffa657';
              ctx.fillText(`S${sp.slot} ${sp.x},${sp.y}`, sp.canvasX + 2, Math.max(9, sp.canvasY - 2));
            }
            ctx.fillStyle = 'rgba(13, 17, 23, 0.8)';
            ctx.fillRect(4, 4, 152, 12);
            ctx.fillStyle = '#79c0ff';
            ctx.fillText(
              `6502 PC:$${snap.pc.toString(16).toUpperCase().padStart(4, '0')} D015:$${snap.sprEnable
                .toString(16)
                .toUpperCase()
                .padStart(2, '0')}`,
              7,
              13
            );
            ctx.restore();
          }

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

          const frameNum = Math.floor(snap.cycles / 19656);
          if (frameNum % 3 === 0) {
            const gameStateVal = emu.mem[0x0020] === 0 ? 'TITLE' : 'PLAYING';
            setMode(gameStateVal);
            const bcdToInt = (b: number) => ((b >> 4) & 0x0f) * 10 + (b & 0x0f);
            const liveScore = bcdToInt(emu.mem[0x0023]) * 100 + bcdToInt(emu.mem[0x0022]);
            const liveLives = emu.mem[0x0024] || 3;
            setHudStats((prev) => ({
              score: liveScore,
              hiScore: Math.max(prev.hiScore, liveScore),
              lives: liveLives,
              wave: 1,
            }));
            if (onHardwareStateChange) {
              const s0 = hwSprites[0];
              onHardwareStateChange({
                gameState: gameStateVal,
                rasterLine: snap.rasterLine & 0xff,
                playerX: s0?.x ?? 152,
                playerY: s0?.y ?? 196,
                bulletOn: (snap.sprEnable & 0x04) !== 0,
                bulletX: hwSprites[2]?.x ?? 0,
                bulletY: hwSprites[2]?.y ?? 0,
                score: liveScore,
                hiScore: liveScore,
                lives: liveLives,
                wave: 1,
                frame: frameNum,
              });
            }
            if (onRealCpuStateChange) {
              onRealCpuStateChange(snap, emu.mem, hwSprites);
            }
          }
        } else {
          ctx.fillStyle = '#0d1117';
          ctx.fillRect(0, 0, 360, 240);
          ctx.fillStyle = '#f85149';
          ctx.font = 'bold 11px monospace';
          ctx.fillText('ERRORE COMPILAZIONE PRG 6502', 20, 108);
          ctx.fillStyle = '#c9d1d9';
          ctx.font = '10px monospace';
          ctx.fillText((emuBuildError ?? 'Verifica il file ASM').slice(0, 44), 20, 128);
        }
        return;
      }

      if (project.slug === 'donkey-kong' && dkTitleGrid && dkVisualGrid && dkAttrGrid) {
        const d = dkRef.current;
        const probeAttr = (vicX: number, vicY: number) => {
          const col = Math.max(0, Math.min(39, Math.floor((vicX - 24) / 8)));
          const row = Math.max(0, Math.min(24, Math.floor((vicY - 50) / 8)));
          return {
            attr: dkAttrGrid[row]?.[col] ?? 0,
            col,
            row,
            centerX: col * 8 + 28,
            topY: row * 8 + 29,
          };
        };

        const addDkScore = (pts: number) => {
          d.score += pts;
          if (d.score > d.hiScore) d.hiScore = d.score;
        };

        const resetDkStage = () => {
          d.mode = 'PLAYING';
          d.px = 72;
          d.py = 205;
          d.vy = 0;
          d.facing = 0;
          d.pState = 'IDLE';
          d.bonus = 5000;
          d.bonusTmr = 90;
          d.dkAnim = 0;
          d.dkTmr = 30;
          d.hammerTmr = 0;
          d.ham1Avail = true;
          d.ham2Avail = true;
          d.jumpScored = false;
          d.fireSpawned = 0;
          d.entities = [];
        };

        if (running) {
          d.frame += 1;

          if (d.mode === 'PLAYING') {
            // 1. Update player FSM (IDLE / WALK / CLIMB / JUMP)
            const walkSpd = 2.0;
            const climbSpd = 1.8;

            const moveHoriz = () => {
              let moved = false;
              if (keysRef.current.left) {
                d.facing = 1;
                d.px = Math.max(28, d.px - walkSpd);
                moved = true;
              } else if (keysRef.current.right) {
                d.facing = 0;
                d.px = Math.min(312, d.px + walkSpd);
                moved = true;
              }
              return moved;
            };

            if (d.pState === 'JUMP') {
              moveHoriz();
              d.py = Math.max(50, d.py + d.vy);
              d.vy = Math.min(4.2, d.vy + 0.36);
              if (d.vy >= 0) {
                const foot = probeAttr(d.px + 12, d.py + 21);
                if (foot.attr === 1 || foot.attr === 2) {
                  d.py = foot.topY;
                  d.vy = 0;
                  d.pState = 'IDLE';
                }
              }
            } else if (d.pState === 'CLIMB') {
              if (keysRef.current.up) {
                d.py -= climbSpd;
                d.animTmr += 1;
                if ((d.animTmr & 3) === 0) d.animFrm ^= 1;
                const body = probeAttr(d.px + 12, d.py + 17);
                if (body.attr !== 2) {
                  const foot = probeAttr(d.px + 12, d.py + 21);
                  if (foot.attr === 1 || foot.attr === 2) {
                    d.py = foot.topY;
                    d.pState = 'IDLE';
                  }
                }
              } else if (keysRef.current.down) {
                d.py += climbSpd;
                d.animTmr += 1;
                if ((d.animTmr & 3) === 0) d.animFrm ^= 1;
                const foot = probeAttr(d.px + 12, d.py + 21);
                if (foot.attr === 1) {
                  d.py = foot.topY;
                  d.pState = 'IDLE';
                }
              } else {
                const foot = probeAttr(d.px + 12, d.py + 21);
                if ((foot.attr === 1 || foot.attr === 2) && moveHoriz()) {
                  d.pState = 'WALK';
                }
              }
            } else {
              // IDLE / WALK on girder
              let climbed = false;
              if (keysRef.current.up) {
                const body = probeAttr(d.px + 12, d.py + 14);
                if (body.attr === 2) {
                  d.px = body.centerX - 12;
                  d.pState = 'CLIMB';
                  climbed = true;
                }
              } else if (keysRef.current.down) {
                const below = probeAttr(d.px + 12, d.py + 25);
                if (below.attr === 2) {
                  d.px = below.centerX - 12;
                  d.py += 4;
                  d.pState = 'CLIMB';
                  climbed = true;
                }
              }

              if (!climbed) {
                if (moveHoriz()) {
                  d.pState = 'WALK';
                  d.animTmr += 1;
                  if (d.animTmr >= 5) {
                    d.animTmr = 0;
                    d.animFrm ^= 1;
                  }
                } else {
                  d.pState = 'IDLE';
                  d.animFrm = 0;
                }

                // Follow stepped girders up/down 1-2 px
                const f0 = probeAttr(d.px + 12, d.py + 21);
                if (f0.attr === 1 || f0.attr === 2) {
                  d.py = f0.topY;
                } else {
                  const fUp = probeAttr(d.px + 12, d.py + 20);
                  const fDn = probeAttr(d.px + 12, d.py + 23);
                  if (fUp.attr === 1) {
                    d.py -= 1;
                  } else if (fDn.attr === 1) {
                    d.py += 1;
                  } else {
                    d.pState = 'JUMP';
                    d.vy = 0;
                  }
                }
              }
            }

            // 2. Hammer pickups & timer
            if (d.hammerTmr > 0) {
              d.hammerTmr -= 1;
            } else {
              if (d.ham1Avail && Math.abs(d.px - 80) <= 14 && Math.abs(d.py - 114) <= 16) {
                d.ham1Avail = false;
                d.hammerTmr = 220;
                if (soundEnabled) playSidPresetSfx('ufo');
              } else if (d.ham2Avail && Math.abs(d.px - 292) <= 14 && Math.abs(d.py - 146) <= 16) {
                d.ham2Avail = false;
                d.hammerTmr = 220;
                if (soundEnabled) playSidPresetSfx('ufo');
              }
            }

            // 3. Donkey Kong barrel throw
            if (d.dkAnim > 0) {
              d.dkAnim -= 1;
            } else {
              d.dkTmr -= 1;
              if (d.dkTmr <= 0) {
                d.dkTmr = d.barrelCd;
                d.dkAnim = 16;
                if (d.entities.length < 10) {
                  d.entities.push({
                    kind: 'BARREL',
                    x: 96,
                    y: 85,
                    vx: 1.75,
                    vy: 0,
                    state: 'ROLL',
                    timer: 0,
                  });
                  if (soundEnabled) playSidPresetSfx('beat_lo');
                }
              }
            }

            // 4. Update barrels & fireballs (pool + stepped physics)
            const nextEntities: typeof d.entities = [];
            let hitPlayer = false;
            for (const ent of d.entities) {
              ent.timer += 1;
              let alive = true;

              if (ent.kind === 'BARREL') {
                if (ent.state === 'LADDER') {
                  ent.y += 2.2;
                  const f = probeAttr(ent.x + 12, ent.y + 21);
                  if (f.attr === 1) {
                    ent.y = f.topY;
                    ent.state = 'ROLL';
                    ent.vx = -ent.vx;
                  }
                } else {
                  ent.x += ent.vx;
                  const f0 = probeAttr(ent.x + 12, ent.y + 21);
                  if (f0.attr === 1 || f0.attr === 2) {
                    ent.y = f0.topY;
                    ent.vy = 0;
                  } else {
                    const f1 = probeAttr(ent.x + 12, ent.y + 22);
                    const f2 = probeAttr(ent.x + 12, ent.y + 24);
                    if (f1.attr === 1) {
                      ent.y += 1;
                      ent.vy = 0;
                    } else if (f2.attr === 1) {
                      ent.y += 2;
                      ent.vy = 0;
                    } else {
                      ent.vy = Math.min(4, ent.vy + 0.5);
                      ent.y += ent.vy;
                    }
                  }

                  if (ent.x >= 304) ent.vx = -Math.abs(ent.vx);
                  if (ent.x <= 44) {
                    if (ent.y >= 190) {
                      alive = false;
                      if (d.fireSpawned < 2) {
                        d.fireSpawned += 1;
                        nextEntities.push({
                          kind: 'FIREBALL',
                          x: 52,
                          y: 197,
                          vx: 1.1,
                          vy: 0,
                          state: 'ROLL',
                          timer: 0,
                        });
                      }
                    } else {
                      ent.vx = Math.abs(ent.vx);
                    }
                  } else if ((ent.timer & 3) === 0) {
                    const lad = probeAttr(ent.x + 12, ent.y + 23);
                    if (lad.attr === 2 && Math.abs(lad.centerX - (ent.x + 12)) <= 2.5 && Math.random() < 0.25) {
                      ent.x = lad.centerX - 12;
                      ent.state = 'LADDER';
                    }
                  }
                }
              } else {
                // FIREBALL
                if ((ent.timer & 1) === 0) {
                  ent.x += ent.vx;
                  const f0 = probeAttr(ent.x + 12, ent.y + 21);
                  if (f0.attr === 1 || f0.attr === 2) {
                    ent.y = f0.topY;
                    ent.vy = 0;
                  } else {
                    const f1 = probeAttr(ent.x + 12, ent.y + 23);
                    if (f1.attr === 1) ent.y += 1;
                    else {
                      ent.vy = Math.min(3.5, ent.vy + 0.4);
                      ent.y += ent.vy;
                    }
                  }
                  if (ent.x <= 44) ent.vx = Math.abs(ent.vx);
                  else if (ent.x >= 304) ent.vx = -Math.abs(ent.vx);
                  else if ((ent.timer & 63) === 0 && Math.random() < 0.25) ent.vx = -ent.vx;
                }
              }

              // Collision vs Jumpman
              if (alive) {
                const dx = Math.abs((ent.x + 12) - (d.px + 12));
                const dy = Math.abs((ent.y + 10) - (d.py + 10));
                if (dx < 10 && dy < 10) {
                  if (d.hammerTmr > 0) {
                    alive = false;
                    addDkScore(300);
                    if (soundEnabled) playSidPresetSfx('explosion');
                  } else {
                    hitPlayer = true;
                  }
                } else if (
                  ent.kind === 'BARREL' &&
                  d.pState === 'JUMP' &&
                  !d.jumpScored &&
                  dx < 10 &&
                  Math.abs((ent.y + 10) - (d.py + 24)) < 14
                ) {
                  d.jumpScored = true;
                  addDkScore(100);
                  if (soundEnabled) playSidPresetSfx('blip');
                }
              }

              if (alive) nextEntities.push(ent);
            }
            d.entities = nextEntities;

            if (hitPlayer) {
              d.mode = 'DYING';
              d.dyingTmr = 45;
              if (soundEnabled) playSidPresetSfx('explosion');
            } else if (Math.abs(d.px - 164) <= 16 && Math.abs(d.py - 61) <= 16) {
              // Pauline rescued!
              d.mode = 'CLEAR';
              d.clearTmr = 75;
              addDkScore(d.bonus);
              if (soundEnabled) playSidPresetSfx('hyperspace');
            } else {
              // Bonus countdown
              d.bonusTmr -= 1;
              if (d.bonusTmr <= 0) {
                d.bonusTmr = 90;
                d.bonus = Math.max(0, d.bonus - 100);
              }
            }
          } else if (d.mode === 'CLEAR') {
            d.clearTmr -= 1;
            if (d.clearTmr <= 0) {
              d.level += 1;
              d.barrelCd = Math.max(40, d.barrelCd - 12);
              resetDkStage();
            }
          } else if (d.mode === 'DYING') {
            d.dyingTmr -= 1;
            if (d.dyingTmr <= 0) {
              d.lives = Math.max(0, d.lives - 1);
              if (d.lives === 0) {
                d.mode = 'GAMEOVER';
                setMode('GAMEOVER');
              } else {
                resetDkStage();
              }
            }
          }

          if ((d.frame & 3) === 0) {
            setHudStats({ score: d.score, hiScore: d.hiScore, lives: d.lives, wave: d.level });
          }
        }

        // Render Donkey Kong C64 Screen
        ctx.fillStyle = borderHex;
        ctx.fillRect(0, 0, 360, 240);
        ctx.fillStyle = bgHex;
        ctx.fillRect(20, 20, 320, 200);

        const dkCodeToAscii = (id: number): string => {
          if (id === 32) return ' ';
          if (id === 33) return '!';
          if (id === 43) return '+';
          if (id === 45) return '-';
          if (id === 47) return '/';
          if (id === 61) return '=';
          if (id === 63) return '?';
          if (id >= 1 && id <= 26) return String.fromCharCode(64 + id);
          if (id >= 48 && id <= 57) return String.fromCharCode(id);
          return ' ';
        };

        const drawDkCell = (charId: number, colIdx: number, px: number, py: number) => {
          if (charId === 32) return;
          const hex = C64_PALETTE[colIdx & 15]?.hex ?? '#FFFFFF';
          const bytes = DK_GLYPH_BYTES[charId];
          if (bytes) {
            ctx.fillStyle = hex;
            for (let r = 0; r < 8; r++) {
              const b = bytes[r];
              for (let bit = 0; bit < 8; bit++) {
                if ((b & (0x80 >> bit)) !== 0) {
                  ctx.fillRect(px + bit, py + r, 1, 1);
                }
              }
            }
            return;
          }
          ctx.fillStyle = hex;
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillText(dkCodeToAscii(charId), px + 1, py);
        };

        if (d.mode === 'TITLE') {
          for (let r = 0; r < 25; r++) {
            for (let c = 0; c < 40; c++) {
              const cell = dkTitleGrid[r][c];
              if (r === 18 && (d.frame & 16) !== 0 && cell.charId !== 32) {
                drawDkCell(cell.charId, 1, 20 + c * 8, 20 + r * 8);
              } else {
                drawDkCell(cell.charId, cell.color, 20 + c * 8, 20 + r * 8);
              }
            }
          }
          const orange = C64_PALETTE[8].hex;
          drawSprite24x21(ctx, sprites[12], 144, 88, orange);
          drawSprite24x21(ctx, sprites[13], 168, 88, orange);
          drawSprite24x21(ctx, sprites[14], 144, 109, orange);
          drawSprite24x21(ctx, sprites[15], 168, 109, orange);
        } else {
          // Stage 1 visual map
          for (let r = 0; r < 25; r++) {
            for (let c = 0; c < 40; c++) {
              const cell = dkVisualGrid[r][c];
              let ch = cell.charId;
              if (r === 19 && c === 3) {
                ch = (d.frame & 16) !== 0 ? 0x69 : 0x6a;
              }
              drawDkCell(ch, cell.color, 20 + c * 8, 20 + r * 8);
            }
          }

          // HUD rows 0..1 + row 24 lives
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillStyle = C64_PALETTE[2].hex;
          ctx.fillText('1UP', 36, 20);
          ctx.fillText('HIGH SCORE', 124, 20);
          ctx.fillStyle = C64_PALETTE[3].hex;
          ctx.fillText('BONUS', 252, 20);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(String(d.score).padStart(6, '0'), 36, 28);
          ctx.fillText(String(d.hiScore).padStart(6, '0'), 140, 28);
          ctx.fillStyle = C64_PALETTE[7].hex;
          ctx.fillText(String(d.bonus).padStart(4, '0'), 252, 28);
          ctx.fillStyle = C64_PALETTE[14].hex;
          ctx.fillText(`L=${String(d.level).padStart(2, '0')}`, 300, 28);
          for (let i = 0; i < d.lives; i++) {
            drawDkCell(0x66, 10, 20 + (2 + i * 2) * 8, 20 + 24 * 8);
          }

          // Donkey Kong 48x42 (4 sprites)
          const dkOrange = C64_PALETTE[8].hex;
          drawSprite24x21(ctx, sprites[d.dkAnim > 0 ? 16 : 12], 48, 34, dkOrange);
          drawSprite24x21(ctx, sprites[d.dkAnim > 0 ? 17 : 13], 72, 34, dkOrange);
          drawSprite24x21(ctx, sprites[14], 48, 55, dkOrange);
          drawSprite24x21(ctx, sprites[15], 72, 55, dkOrange);

          // Pauline
          drawSprite24x21(ctx, sprites[18], 160, 31, C64_PALETTE[10].hex);

          // Pickup hammers
          if (d.ham1Avail) drawSprite24x21(ctx, sprites[21], 76, 84, C64_PALETTE[3].hex);
          if (d.ham2Avail) drawSprite24x21(ctx, sprites[21], 288, 116, C64_PALETTE[3].hex);

          // Jumpman sprite + active swinging hammer
          if (d.mode !== 'DYING' || (d.frame & 2) === 0) {
            let jmSpr = sprites[d.facing ? 2 : 0];
            if (d.pState === 'CLIMB') {
              jmSpr = sprites[6 + d.animFrm];
            } else if (d.pState === 'JUMP') {
              jmSpr = sprites[d.facing ? 5 : 4];
            } else if (d.pState === 'WALK') {
              jmSpr = sprites[(d.facing ? 2 : 0) + d.animFrm];
            }
            drawSprite24x21(ctx, jmSpr, d.px - 4, d.py - 30, C64_PALETTE[10].hex);

            if (d.hammerTmr > 0) {
              const upPose = (d.frame & 4) === 0;
              const hx = upPose ? d.px - 4 : (d.facing ? d.px - 18 : d.px + 10);
              const hy = upPose ? d.py - 44 : d.py - 30;
              drawSprite24x21(ctx, sprites[8], hx, hy, C64_PALETTE[7].hex);
            }
          }

          // Barrels & fireballs
          for (const ent of d.entities) {
            if (ent.kind === 'BARREL') {
              const spr = ent.state === 'LADDER' ? sprites[11] : sprites[9 + ((ent.timer >> 2) & 1)];
              drawSprite24x21(ctx, spr, ent.x - 4, ent.y - 30, dkOrange);
            } else {
              const spr = sprites[19 + ((ent.timer >> 2) & 1)];
              drawSprite24x21(ctx, spr, ent.x - 4, ent.y - 30, C64_PALETTE[7].hex);
            }
          }

          if (d.mode === 'CLEAR') {
            ctx.fillStyle = '#000000';
            ctx.fillRect(88, 108, 184, 24);
            ctx.strokeStyle = C64_PALETTE[7].hex;
            ctx.strokeRect(88, 108, 184, 24);
            ctx.fillStyle = C64_PALETTE[7].hex;
            ctx.font = 'bold 9px "JetBrains Mono", monospace';
            ctx.fillText('STAGE CLEAR! +BONUS', 100, 115);
          } else if (d.mode === 'GAMEOVER') {
            ctx.fillStyle = 'rgba(0,0,0,0.82)';
            ctx.fillRect(72, 92, 216, 54);
            ctx.strokeStyle = C64_PALETTE[2].hex;
            ctx.strokeRect(72, 92, 216, 54);
            ctx.fillStyle = C64_PALETTE[10].hex;
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.fillText('GAME OVER', 146, 102);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 8px "JetBrains Mono", monospace';
            ctx.fillText('PRESS FIRE OR SPACE', 108, 124);
          }
        }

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

        if (onHardwareStateChange && (d.frame % 3 === 0)) {
          onHardwareStateChange({
            gameState: d.mode === 'DYING' || d.mode === 'CLEAR' ? 'PLAYING' : d.mode,
            rasterLine: (d.frame * 13) % 256,
            playerX: Math.round(d.px),
            playerY: Math.round(d.py),
            bulletOn: d.hammerTmr > 0,
            bulletX: d.entities.length,
            bulletY: Math.floor(d.bonus / 100),
            score: d.score,
            hiScore: d.hiScore,
            lives: d.lives,
            wave: d.level,
            frame: d.frame,
          });
        }
        return;
      }

      if (project.slug === 'frog') {
        const f = frogRef.current;
        const FROG_LANE_U = [1, 2, 3, 4, 5, 7, 8, 9, 10];
        const FROG_LANE_OF_U: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 7: 5, 8: 6, 9: 7, 10: 8 };
        const FROG_LANE_ROWS = [3, 5, 7, 9, 11, 15, 17, 19, 21];

        const addFrogScore = (pts: number) => {
          f.score += pts;
          if (f.score > f.hiScore) {
            f.hiScore = f.score;
          }
          if (f.score >= f.nextBonus && f.nextBonus <= 60000) {
            f.nextBonus += 5000;
            if (f.lives < 4) f.lives += 1;
            f.msg = 'VITA EXTRA!';
            f.msgT = 90;
            if (soundEnabled) playSidPresetSfx('blip');
          }
        };

        const sampleRt = (lane: number, offsetPx: number) => {
          const px = Math.max(0, f.fx + offsetPx - f.xs[lane]);
          const col = ((px >> 3) + f.off[lane]) % 40;
          return FROG_LANEDEF[lane][col];
        };

        const enterDying = () => {
          f.mode = 'DYING';
          f.hvx = 0;
          f.hvy = 0;
          f.hopt = 0;
          f.dieK = 0;
          f.dieT = 7;
          f.dieF = f.fu >= 1 && f.fu <= 5 ? 10 : 8;
          if (soundEnabled) playSidPresetSfx('explosion');
        };

        if (running) {
          f.frame += 1;

          if (f.mode === 'TITLE') {
            if ((f.frame & 7) === 0) {
              f.titleT = (f.titleT + 1) & 3;
              if (f.titleT === 0) {
                f.titleX += 8;
                if (f.titleX > 288) f.titleX = 16;
              }
            }
          } else if (f.mode === 'PLAYING' && !f.paused) {
            if (f.msgT > 0) {
              f.msgT -= 1;
              if (f.msgT === 0) f.msg = '';
            }
            if (f.hc > 0) f.hc -= 1;

            if (f.hopt > 0) {
              f.hopt -= 1;
              f.hvx += f.hsx;
              f.hvy += f.hsy;
              if (f.hopt === 0) {
                f.hvx = 0;
                f.hvy = 0;
                if (f.fu === 0) {
                  let okBay = -1;
                  for (let k = 0; k < 5; k++) {
                    const c0 = FROG_BAYC[k] * 8;
                    if (f.fx + 4 >= c0 && f.fx <= c0 + 20 && !f.bays[k]) {
                      okBay = k;
                      break;
                    }
                  }
                  if (okBay >= 0) {
                    f.bays[okBay] = true;
                    addFrogScore(50 + f.barn * 20);
                    if (soundEnabled) playSidPresetSfx('hyperspace');
                    if (f.bays.every(Boolean)) {
                      addFrogScore(1000);
                      f.level = Math.min(99, f.level + 1);
                      f.bays = [false, false, false, false, false];
                      initFrogLanes(f.level);
                      f.msg = 'LIVELLO FINITO!';
                      f.msgT = 75;
                    }
                    respawnFrog();
                  } else {
                    enterDying();
                  }
                }
              }
            } else if (f.hc === 0) {
              let dir = -1;
              if (keysRef.current.up) dir = 0;
              else if (keysRef.current.down) dir = 1;
              else if (keysRef.current.left) dir = 2;
              else if (keysRef.current.right) dir = 3;

              if (dir >= 0) {
                f.face = dir;
                let moved = false;
                if (dir === 0 && f.fu > 0) {
                  f.fu -= 1;
                  f.hvx = 0;
                  f.hvy = 16;
                  f.hsx = 0;
                  f.hsy = -4;
                  moved = true;
                } else if (dir === 1 && f.fu < 11) {
                  f.fu += 1;
                  f.hvx = 0;
                  f.hvy = -16;
                  f.hsx = 0;
                  f.hsy = 4;
                  moved = true;
                } else if (dir === 2 && f.fx > 12) {
                  f.fx -= 8;
                  f.hvx = 8;
                  f.hvy = 0;
                  f.hsx = -2;
                  f.hsy = 0;
                  moved = true;
                } else if (dir === 3 && f.fx < 292) {
                  f.fx += 8;
                  f.hvx = -8;
                  f.hvy = 0;
                  f.hsx = 2;
                  f.hsy = 0;
                  moved = true;
                }
                if (moved) {
                  f.hopt = 4;
                  f.hc = 7;
                  if (soundEnabled) playSidPresetSfx('blip');
                  if (f.fu < f.best) {
                    f.best = f.fu;
                    addFrogScore(10);
                  }
                }
              }
            }

            // Advance 9 scrolling lanes
            for (let l = 0; l < 9; l++) {
              f.acc[l] += f.spd[l];
              while (f.acc[l] >= 16) {
                f.acc[l] -= 16;
                const carry = l < 5 && FROG_LANE_U[l] === f.fu && f.hopt === 0;
                if (FROG_DIRR[l] === 1) {
                  f.xs[l] += 1;
                  if (carry) f.fx += 1;
                  if (f.xs[l] >= 8) {
                    f.xs[l] = 0;
                    f.off[l] = f.off[l] === 0 ? 39 : f.off[l] - 1;
                  }
                } else {
                  if (carry && f.fx > 0) f.fx -= 1;
                  if (f.xs[l] === 0) {
                    f.xs[l] = 7;
                    f.off[l] = f.off[l] === 39 ? 0 : f.off[l] + 1;
                  } else {
                    f.xs[l] -= 1;
                  }
                }
              }
            }

            // Turtles 600-frame diving cycle
            f.dv = (f.dv + 1) % 600;
            let sunkTmp = false;
            let gTmp = (f.dv >> 4) & 1;
            if (f.dv >= 420 && f.dv < 480) {
              gTmp = (f.dv & 4) !== 0 ? 2 : 0;
            } else if (f.dv >= 480 && f.dv < 570) {
              sunkTmp = true;
              gTmp = 2;
            }
            f.sunk = sunkTmp;
            f.curG = gTmp;

            // Timer countdown
            f.tcnt += 1;
            if (f.tcnt >= 200) {
              f.tcnt = 0;
              if (f.barn > 0) {
                f.barn -= 1;
              } else if (f.mode === 'PLAYING') {
                enterDying();
              }
            }

            // Hazard & edge checks when not mid-hop
            if (f.mode === 'PLAYING' && f.hopt === 0) {
              const lane = FROG_LANE_OF_U[f.fu];
              let hit = false;
              if (lane !== undefined) {
                if (lane < 5) {
                  const ch = sampleRt(lane, 8);
                  if (ch < 65 || ch > 69 || ((ch === 68 || ch === 69) && f.sunk)) {
                    hit = true;
                  }
                } else {
                  const chL = sampleRt(lane, 3);
                  const chR = sampleRt(lane, 12);
                  if (chL !== 32 || chR !== 32) hit = true;
                }
              }
              if (f.fx < 4 || f.fx > 300) hit = true;
              if (hit) enterDying();
            }
          } else if (f.mode === 'DYING') {
            f.dieT -= 1;
            if (f.dieT <= 0) {
              f.dieK += 1;
              if (f.dieK < 8) {
                f.dieT = 7;
                if (soundEnabled) playSidPresetSfx('blip');
              } else if (f.dieK === 8) {
                f.dieT = 30;
              } else if (f.dieK < 12) {
                f.dieT = 1;
              } else {
                f.lives = Math.max(0, f.lives - 1);
                if (f.lives === 0) {
                  f.mode = 'GAMEOVER';
                  f.overT = 180;
                  if (f.score > f.hiScore) {
                    f.hiScore = f.score;
                    f.newRec = true;
                    if (soundEnabled) playSidPresetSfx('hyperspace');
                  } else {
                    f.newRec = false;
                    if (soundEnabled) playSidPresetSfx('explosion');
                  }
                  setMode('GAMEOVER');
                } else {
                  f.mode = 'PLAYING';
                  respawnFrog();
                }
              }
            }
          } else if (f.mode === 'GAMEOVER') {
            f.overT -= 1;
            if (f.overT <= 0) {
              f.mode = 'TITLE';
              setMode('TITLE');
            }
          }

          if (f.frame % 4 === 0) {
            setHudStats({
              score: f.score,
              hiScore: f.hiScore,
              lives: f.lives,
              wave: f.level,
            });
          }
        }

        // Render Frog C64 Screen (360x240, active 320x200 at [20, 20])
        ctx.fillStyle = borderHex;
        ctx.fillRect(0, 0, 360, 240);
        ctx.fillStyle = bgHex;
        ctx.fillRect(20, 20, 320, 200);

        const bg1Hex = C64_PALETTE[6].hex; // Blue water
        const bg2Hex = C64_PALETTE[9].hex; // Brown wood
        const screenCodeToChar = (id: number): string => {
          if (id === 32) return ' ';
          if (id >= 1 && id <= 26) return String.fromCharCode(64 + id);
          if (id >= 48 && id <= 57) return String.fromCharCode(id);
          return ' ';
        };

        const drawCell = (charId: number, colRam: number, px: number, py: number) => {
          if (charId === 32) return;
          let bytes = FROG_GLYPH_BYTES[charId];
          if (charId === 68 || charId === 69 || charId === 100 || charId === 101) {
            bytes = FROG_TURTLE_FRAMES[f.curG]?.[charId] ?? bytes;
          }
          if (bytes) {
            drawMulticolorCharCell(ctx, bytes, px, py, colRam, '#000000', bg1Hex, bg2Hex, 1);
            return;
          }
          ctx.fillStyle = C64_PALETTE[colRam & 15]?.hex ?? '#FFFFFF';
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillText(screenCodeToChar(charId), px + 1, py);
        };

        if (f.mode === 'TITLE') {
          const titleGrid = buildFrogTitleGrid();
          for (let r = 0; r < 25; r++) {
            for (let c = 0; c < 40; c++) {
              const cell = titleGrid[r][c];
              let col = cell.color;
              if (r === 23 && c >= 10 && c < 30 && (f.titleX & 16) !== 0) {
                col = 1;
              }
              drawCell(cell.charId, col, 20 + c * 8, 20 + r * 8);
            }
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillText(String(f.hiScore).padStart(6, '0'), 20 + 10 * 8, 20 + 24 * 8);
          const sprIdx = f.titleT < 2 ? 7 : 6;
          drawSprite24x21(ctx, sprites[sprIdx], 20 + f.titleX, 76, '#94E089');
        } else if (f.mode === 'GAMEOVER') {
          ctx.font = 'bold 10px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillStyle = C64_PALETTE[2].hex;
          ctx.fillText('GAME OVER', 142, 68);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`PUNTI   ${String(f.score).padStart(6, '0')}`, 114, 100);
          ctx.fillStyle = C64_PALETTE[3].hex;
          ctx.fillText(`LIVELLO ${f.level}`, 114, 118);
          if (f.newRec) {
            ctx.fillStyle = C64_PALETTE[7].hex;
            ctx.fillText('NUOVO RECORD!', 126, 144);
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`RECORD  ${String(f.hiScore).padStart(6, '0')}`, 114, 174);
        } else {
          // 1. HUD row 0
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(String(f.score).padStart(6, '0'), 28, 20);
          ctx.fillStyle = C64_PALETTE[3].hex;
          ctx.fillText('HI', 20 + 8 * 8, 20);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(String(f.hiScore).padStart(6, '0'), 20 + 11 * 8, 20);
          for (let i = 0; i < Math.min(4, f.lives); i++) {
            drawCell(88, 5, 20 + (18 + i) * 8, 20);
          }
          const barColor = f.barn >= 7 ? 5 : f.barn >= 4 ? 7 : 2;
          for (let i = 0; i < f.barn; i++) {
            drawCell(89, barColor, 20 + (23 + i) * 8, 20);
          }
          ctx.fillStyle = C64_PALETTE[3].hex;
          ctx.fillText('L', 20 + 36 * 8, 20);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(String(f.level), 20 + 37 * 8, 20);

          // 2. Top hedge & 5 bays (rows 1..2)
          for (let c = 0; c < 40; c++) {
            drawCell(80, 13, 20 + c * 8, 28);
            drawCell(112, 13, 20 + c * 8, 36);
          }
          for (let k = 0; k < 5; k++) {
            const c0 = FROG_BAYC[k];
            ctx.fillStyle = '#000000';
            ctx.fillRect(20 + c0 * 8, 28, 32, 16);
            if (f.bays[k]) {
              drawCell(81, 13, 20 + (c0 + 1) * 8, 28);
              drawCell(82, 13, 20 + (c0 + 2) * 8, 28);
              drawCell(113, 13, 20 + (c0 + 1) * 8, 36);
              drawCell(114, 13, 20 + (c0 + 2) * 8, 36);
            }
          }

          // 3. 9 scrolling multicolor lanes clipped to 38 columns [28..332]
          ctx.save();
          ctx.beginPath();
          ctx.rect(28, 44, 304, 160);
          ctx.clip();
          for (let l = 0; l < 9; l++) {
            const topRow = FROG_LANE_ROWS[l];
            const pyTop = 20 + topRow * 8;
            const pyBot = pyTop + 8;
            const colRam = FROG_LCOLR[l] + 8;
            if (l < 5) {
              ctx.fillStyle = bg1Hex;
              ctx.fillRect(28, pyTop, 304, 16);
            }
            for (let c = -1; c < 40; c++) {
              const ringIdx = (f.off[l] + ((c + 40) % 40)) % 40;
              const ch = FROG_LANEDEF[l][ringIdx];
              const px = 20 + c * 8 + f.xs[l];
              drawCell(ch, colRam, px, pyTop);
              drawCell(ch === 32 ? 32 : ch + 32, colRam, px, pyBot);
            }
          }
          ctx.restore();

          // 4. Grass banks (rows 13..14 and 23..24)
          for (let c = 0; c < 40; c++) {
            drawCell(79, 13, 20 + c * 8, 20 + 13 * 8);
            drawCell(111, 13, 20 + c * 8, 20 + 14 * 8);
            drawCell(79, 13, 20 + c * 8, 20 + 23 * 8);
            drawCell(111, 13, 20 + c * 8, 20 + 24 * 8);
          }
          // 38-col mask on banks edge? Keep grass full and mask lane sides cleanly
          ctx.fillStyle = '#000000';
          ctx.fillRect(20, 44, 8, 80);
          ctx.fillRect(332, 44, 8, 80);
          ctx.fillRect(20, 140, 8, 64);
          ctx.fillRect(332, 140, 8, 64);

          if (f.paused) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(148, 132, 64, 10);
            ctx.fillStyle = C64_PALETTE[7].hex;
            ctx.fillText('PAUSA', 164, 133);
          } else if (f.msgT > 0 && f.msg) {
            const mw = f.msg.length * 8 + 8;
            const mx = 180 - Math.floor(mw / 2);
            ctx.fillStyle = '#000000';
            ctx.fillRect(mx, 132, mw, 10);
            ctx.fillStyle = C64_PALETTE[7].hex;
            ctx.fillText(f.msg, mx + 4, 133);
          }

          // 5. Frog Sprite
          const sprX = 20 + f.fx + f.hvx;
          const sprY = 20 + 8 + f.fu * 16 + f.hvy;
          if (f.mode === 'DYING') {
            if (f.dieK < 8) {
              const blk = f.dieF + (f.dieK >> 2);
              const dieColor = f.dieF === 10 ? C64_PALETTE[3].hex : C64_PALETTE[2].hex;
              drawSprite24x21(ctx, sprites[blk], sprX, sprY, dieColor);
            }
          } else {
            const blk = f.face * 2 + (f.hopt > 0 ? 1 : 0);
            drawSprite24x21(ctx, sprites[blk], sprX, sprY, '#94E089');
          }
        }

        if (crtEnabled) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          for (let y = 0; y < 240; y += 2) {
            ctx.fillRect(0, y, 360, 1);
          }
        }

        if (onHardwareStateChange && f.frame % 3 === 0) {
          onHardwareStateChange({
            gameState: f.mode === 'DYING' ? 'PLAYING' : f.mode,
            rasterLine: (f.frame * 13) % 256,
            playerX: Math.round(f.fx),
            playerY: Math.round(8 + f.fu * 16),
            bulletOn: false,
            bulletX: f.fu,
            bulletY: f.dv & 0xff,
            score: f.score,
            hiScore: f.hiScore,
            lives: f.lives,
            wave: f.level,
            frame: f.frame,
          });
        }
        return;
      }

      if (project.slug === 'asteroids') {
        const a = astRef.current;
        if (running) {
          a.frame += 1;
          a.explosions = a.explosions.filter((ex) => {
            ex.ttl -= 1;
            return ex.ttl > 0;
          });
          if (a.waveBannerT > 0) a.waveBannerT -= 1;

          if (a.mode === 'PLAYING') {
            if (a.shipOn) {
              if (keysRef.current.left || keysRef.current.right) {
                a.rotT += 1;
                if (a.rotT >= 2) {
                  a.rotT = 0;
                  if (keysRef.current.left) a.sa = (a.sa + 31) & 31;
                  if (keysRef.current.right) a.sa = (a.sa + 1) & 31;
                }
              } else {
                a.rotT = 2;
              }

              if (keysRef.current.thrust) {
                a.svx = Math.max(-150, Math.min(150, a.svx + TX32[a.sa]));
                a.svy = Math.max(-150, Math.min(150, a.svy + TY32[a.sa]));
                if (a.frame % 8 === 0 && soundEnabled) playSidPresetSfx('thrust');
              }

              if (a.frame % 4 === 0) {
                a.svx -= Math.trunc(a.svx / 40);
                a.svy -= Math.trunc(a.svy / 40);
              }

              a.sx = wrapX(a.sx + a.svx);
              a.sy = wrapY(a.sy + a.svy);
              if (a.inv > 0) a.inv -= 1;
            } else {
              if (a.deadT > 0) {
                a.deadT -= 1;
              } else if (a.lives > 0) {
                const centerSafe = a.asteroids.every((r) => !nearToroidal(r.x, r.y, PWX / 2, PWY / 2, 40));
                if (centerSafe) {
                  a.sx = PWX / 2;
                  a.sy = PWY / 2;
                  a.svx = 0;
                  a.svy = 0;
                  a.sa = 0;
                  a.shipOn = true;
                  a.inv = 90;
                }
              } else {
                a.overT += 1;
                if (a.overT === 1) {
                  a.mode = 'GAMEOVER';
                  setMode('GAMEOVER');
                }
              }
            }

            // Asteroids movement
            for (const rock of a.asteroids) {
              rock.x = wrapX(rock.x + rock.vx);
              rock.y = wrapY(rock.y + rock.vy);
            }

            // Bullets update & hits
            for (const b of a.bullets) {
              b.x = wrapX(b.x + b.vx);
              b.y = wrapY(b.y + b.vy);
              b.life -= 1;
              if (b.life <= 0) continue;

              if (!b.fromUfo) {
                for (let idx = 0; idx < a.asteroids.length; idx++) {
                  const r = a.asteroids[idx];
                  if (r.size > 0 && nearToroidal(b.x, b.y, r.x, r.y, AST_RADII[r.size])) {
                    b.life = 0;
                    hitAsteroid(idx);
                    break;
                  }
                }
                if (b.life > 0 && a.ufoOn && nearToroidal(b.x, b.y, a.ux, a.uy, 11)) {
                  b.life = 0;
                  a.ufoOn = false;
                  a.explosions.push({ x: a.ux, y: a.uy, ttl: 16, maxTtl: 16, color: '#55A049' });
                  addAstScore(200);
                  a.ut = 550 + Math.floor(Math.random() * 250);
                  if (soundEnabled) playSidPresetSfx('explosion');
                }
              } else if (a.shipOn && a.inv === 0 && nearToroidal(b.x, b.y, a.sx, a.sy, 8)) {
                b.life = 0;
                killAstShip();
              }
            }
            a.bullets = a.bullets.filter((b) => b.life > 0);

            // Ship collisions
            if (a.shipOn && a.inv === 0) {
              for (let idx = 0; idx < a.asteroids.length; idx++) {
                const r = a.asteroids[idx];
                if (r.size > 0 && nearToroidal(a.sx, a.sy, r.x, r.y, AST_RADII[r.size] + 7)) {
                  hitAsteroid(idx);
                  killAstShip();
                  break;
                }
              }
              if (a.shipOn && a.ufoOn && nearToroidal(a.sx, a.sy, a.ux, a.uy, 18)) {
                a.ufoOn = false;
                a.explosions.push({ x: a.ux, y: a.uy, ttl: 16, maxTtl: 16, color: '#55A049' });
                killAstShip();
              }
            }

            // UFO AI & aimed firing
            if (a.ufoOn) {
              a.ux += a.uvx;
              if (a.frame % 15 === 0) {
                a.uy = wrapY(a.uy + (Math.floor(Math.random() * 5) - 2) * 128);
              }
              if (a.ux < 0 || a.ux >= PWX) {
                a.ufoOn = false;
                a.ut = 500 + Math.floor(Math.random() * 300);
              }
              a.ufire += 1;
              if (a.ufire >= 70 && a.shipOn) {
                a.ufire = 0;
                const ufoShots = a.bullets.filter((b) => b.fromUfo).length;
                if (ufoShots < 2) {
                  const dx = (a.sx - a.ux) / 64;
                  const dy = (a.sy - a.uy) / 64;
                  let bestAngle = 0;
                  let bestCross = 1e9;
                  for (let k = 0; k < 32; k++) {
                    if (TX32[k] * dx + TY32[k] * dy > 0) {
                      const err = Math.abs(TX32[k] * dy - TY32[k] * dx);
                      if (err < bestCross) {
                        bestCross = err;
                        bestAngle = k;
                      }
                    }
                  }
                  if (Math.random() > 0.33) {
                    bestAngle = (bestAngle + Math.floor(Math.random() * 5) + 30) & 31;
                  }
                  a.bullets.push({
                    x: a.ux,
                    y: a.uy,
                    vx: TX32[bestAngle] * 5,
                    vy: TY32[bestAngle] * 5,
                    life: 48,
                    fromUfo: true,
                  });
                }
              }
              if (a.frame % 16 === 0 && soundEnabled) playSidPresetSfx('ufo');
            } else if (a.shipOn && a.asteroids.length > 0) {
              if (a.ut > 0) {
                a.ut -= 1;
              } else {
                a.ufoOn = true;
                a.ufire = 0;
                a.uy = Math.floor(Math.random() * 100) * 128;
                const spd = Math.min(60, 24 + a.wave * 2);
                if (Math.random() < 0.5) {
                  a.ux = 0;
                  a.uvx = spd;
                } else {
                  a.ux = PWX - 1;
                  a.uvx = -spd;
                }
              }
            }

            // Heartbeat SFX
            if (a.shipOn && a.asteroids.length > 0) {
              if (a.beatT > 0) {
                a.beatT -= 1;
              } else {
                if (soundEnabled) playSidPresetSfx((a.beatN & 1) === 0 ? 'beat_lo' : 'beat_hi');
                a.beatN += 1;
                a.beatT = Math.max(14, 55 - a.asteroids.length * 2);
              }
            }

            // Wave clear
            if (a.asteroids.length === 0 && !a.ufoOn) {
              a.clearT += 1;
              if (a.clearT >= 90) {
                a.clearT = 0;
                if (a.wave < 20) a.wave += 1;
                a.asteroids = spawnAstWave(a.wave);
                a.bullets = [];
                a.waveBannerT = 70;
                if (soundEnabled) playSidPresetSfx('blip');
              }
            } else {
              a.clearT = 0;
            }

            if (a.frame % 4 === 0) {
              setHudStats({
                score: a.score,
                hiScore: a.hiScore,
                lives: a.lives,
                wave: a.wave,
              });
            }
          }
        }

        // Draw Asteroids C64 screen
        ctx.fillStyle = borderHex;
        ctx.fillRect(0, 0, 360, 240);
        ctx.fillStyle = bgHex;
        ctx.fillRect(20, 20, 320, 200);

        for (const st of STARS) {
          const bright = ((a.frame + st.phase) % 40) < 28;
          ctx.fillStyle = bright ? 'rgba(255,255,255,0.22)' : 'rgba(103,182,189,0.1)';
          ctx.fillRect(st.x, st.y, 1, 1);
        }

        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';

        if (a.mode === 'TITLE') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('ASTEROIDI', 148, 48);
          ctx.fillStyle = '#9F9F9F';
          ctx.fillText('O / P  RUOTA     Q  MOTORE', 76, 84);
          ctx.fillText('SPAZIO SPARA   H IPERSPAZIO', 74, 102);
          ctx.fillText('O JOYSTICK IN PORTA 2', 102, 120);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('ASTEROIDI 20/50/100  UFO 200', 70, 152);
          if (Math.floor(a.frame / 14) % 2 === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI FUOCO PER GIOCARE', 92, 184);
          }
          if (a.hiScore > 0) {
            ctx.fillStyle = '#67B6BD';
            ctx.fillText(`RECORD ${String(a.hiScore).padStart(5, '0')}`, 132, 202);
          }
        } else {
          // Top C64 HUD
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`PUNTI ${String(a.score).padStart(5, '0')}`, 26, 24);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText(`REC ${String(a.hiScore).padStart(5, '0')}`, 144, 24);
          ctx.fillStyle = '#94E089';
          ctx.fillText(`NAVI ${a.lives}`, 266, 24);

          const toScreenX = (px: number) => 20 + Math.round(px / 64) - 12;
          const toScreenY = (py: number) => 20 + Math.round(py / 64) - 10;

          // Asteroids (blocks 32..37)
          for (const rock of a.asteroids) {
            const blk = 32 + (3 - rock.size) * 2 + (rock.variant & 1);
            const col = rock.size === 1 ? '#BFCE72' : '#9F9F9F';
            drawSprite24x21(ctx, sprites[blk], toScreenX(rock.x), toScreenY(rock.y), col);
          }

          // Ship (blocks 0..31)
          if (a.shipOn && (a.inv === 0 || (a.frame & 4) !== 0)) {
            const col = keysRef.current.thrust ? '#BFCE72' : '#FFFFFF';
            drawSprite24x21(ctx, sprites[a.sa], toScreenX(a.sx), toScreenY(a.sy), col);
          }

          // UFO (block 38)
          if (a.ufoOn) {
            drawSprite24x21(ctx, sprites[38], toScreenX(a.ux), toScreenY(a.uy), '#55A049');
          }

          // Bullets (block 39)
          for (const b of a.bullets) {
            drawSprite24x21(ctx, sprites[39], toScreenX(b.x), toScreenY(b.y), b.fromUfo ? '#B86962' : '#BFCE72');
          }

          // Explosions (blocks 40..43)
          for (const ex of a.explosions) {
            const elapsed = ex.maxTtl - ex.ttl;
            const frameBlk = 40 + Math.min(3, Math.floor(elapsed / 4));
            drawSprite24x21(ctx, sprites[frameBlk], toScreenX(ex.x), toScreenY(ex.y), ex.color);
          }

          if (a.waveBannerT > 0 && a.mode === 'PLAYING') {
            ctx.fillStyle = '#67B6BD';
            ctx.fillText(`ONDATA ${a.wave}`, 148, 114);
          }

          if (a.mode === 'GAMEOVER') {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(72, 92, 216, 56);
            ctx.strokeStyle = '#883932';
            ctx.strokeRect(72, 92, 216, 56);
            ctx.fillStyle = '#B86962';
            ctx.fillText('FINE PARTITA', 136, 104);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI SPAZIO PER RIGIOCARE', 92, 126);
          }
        }

        if (crtEnabled) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          for (let y = 0; y < 240; y += 2) {
            ctx.fillRect(0, y, 360, 1);
          }
        }

        if (onHardwareStateChange && a.frame % 3 === 0) {
          onHardwareStateChange({
            gameState: a.mode,
            rasterLine: (a.frame * 13) % 256,
            playerX: Math.round(a.sx / 64),
            playerY: Math.round(a.sy / 64),
            bulletOn: a.bullets.length > 0,
            bulletX: a.bullets[0] ? Math.round(a.bullets[0].x / 64) : 0,
            bulletY: a.bullets[0] ? Math.round(a.bullets[0].y / 64) : 0,
            score: a.score,
            hiScore: a.hiScore,
            lives: a.lives,
            wave: a.wave,
            frame: a.frame,
          });
        }
        return;
      }

      if (project.slug === 'f1') {
        const f = f1Ref.current;
        const circuit = F1_CIRCUITS[f.circuitId] || F1_CIRCUITS[0];
        const team = F1_TEAMS[f.teamId] || F1_TEAMS[0];
        const driverName = team.drivers[f.driverId] || team.drivers[0];

        const formatLapTime = (sec: number) => {
          const m = Math.floor(sec / 60);
          const s = Math.floor(sec % 60);
          const cs = Math.floor((sec * 100) % 100);
          return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
        };

        // 1. Simulation logic
        if (running) {
          f.frame += 1;

          if (f.mode === 'TITLE') {
            f.titleT += 1;
            f.titleCarX += 3.2;
            if (f.titleCarX > 370) f.titleCarX = -40;
          } else if (f.mode === 'RACE_COUNTDOWN') {
            f.countdownTimer -= 1;
            if (f.countdownTimer <= 0) {
              f.countdown -= 1;
              f.countdownTimer = 34;
              if (f.countdown > 0) {
                if (soundEnabled) playSidPresetSfx('blip');
              } else if (f.countdown === 0) {
                if (soundEnabled) playSidPresetSfx('laser');
              } else {
                f.mode = 'RACE_ACTIVE';
              }
            }
          } else if (f.mode === 'RACE_ACTIVE') {
            // Steering
            if (keysRef.current.left) {
              f.steerAngle = Math.max(-1, f.steerAngle - 0.14);
              f.playerX = Math.max(-1.18, f.playerX - 0.04 * (f.speed / 160 + 0.3));
            } else if (keysRef.current.right) {
              f.steerAngle = Math.min(1, f.steerAngle + 0.14);
              f.playerX = Math.min(1.18, f.playerX + 0.04 * (f.speed / 160 + 0.3));
            } else {
              f.steerAngle *= 0.82;
            }

            // Throttle & Brake
            if (keysRef.current.up) {
              const maxSpd = (keysRef.current.fire && f.boostEnergy > 0) ? 336 : 288;
              f.targetSpeed = maxSpd;
            } else if (keysRef.current.down) {
              f.targetSpeed = 0;
            } else {
              f.targetSpeed = 35;
            }

            // Boost
            if (keysRef.current.fire && f.boostEnergy > 0 && f.speed > 40) {
              f.isBoosting = true;
              f.boostEnergy = Math.max(0, f.boostEnergy - 0.38);
            } else {
              f.isBoosting = false;
              if (!keysRef.current.fire && f.boostEnergy < 99 && f.frame % 3 === 0) {
                f.boostEnergy = Math.min(99, f.boostEnergy + 0.18);
              }
            }

            // Acceleration & braking curve
            if (f.speed < f.targetSpeed) {
              f.speed += f.isBoosting ? 2.8 : 1.35;
            } else if (f.speed > f.targetSpeed) {
              f.speed -= keysRef.current.down ? 3.4 : 1.6;
            }

            // Offroad drag
            const isOffroad = Math.abs(f.playerX) > 0.88;
            if (isOffroad) {
              f.offroadTimer += 1;
              if (f.speed > 110) f.speed = Math.max(110, f.speed - 3.2);
            } else {
              f.offroadTimer = 0;
            }

            // Road curve physics
            const curveSegments = circuit.curves.length > 0 ? circuit.curves : [0, 2, 0, -2];
            const lapLen = 22000;
            const segLen = lapLen / curveSegments.length;
            const segIdx = Math.floor((f.lapDistance % lapLen) / segLen) % curveSegments.length;
            const targetCurve = curveSegments[segIdx] || 0;
            f.curveX += (targetCurve - f.curveX) * 0.045;
            f.playerX -= f.curveX * 0.0034 * (f.speed / 160);

            // Distance & lap progression
            const deltaDist = (f.speed / 60) * 2.2;
            f.lapDistance += deltaDist;
            f.totalDistance += deltaDist;
            f.raceTime += 1 / 60;
            f.currentLapTimer += 1 / 60;

            if (f.lapDistance >= lapLen) {
              f.lastLapTime = f.currentLapTimer;
              if (f.bestLapTime === 0 || f.lastLapTime < f.bestLapTime) {
                f.bestLapTime = f.lastLapTime;
              }
              f.currentLapTimer = 0;
              f.lapDistance = 0;
              f.currentLap += 1;

              if (f.currentLap > f.lapsTotal) {
                f.mode = 'GAMEOVER';
                setMode('GAMEOVER');
                const resList = [
                  {
                    pos: 1,
                    name: driverName,
                    team: team.name,
                    time: formatLapTime(f.raceTime),
                    pts: 25,
                    isPlayer: true,
                  },
                ];
                let oppIdx = 0;
                for (let t = 0; t < 11; t++) {
                  for (let d = 0; d < 2; d++) {
                    if (t === f.teamId && d === f.driverId) continue;
                    const oTeam = F1_TEAMS[t] || F1_TEAMS[0];
                    const gapSec = (oppIdx + 1) * 1.84 + Math.random() * 0.9;
                    resList.push({
                      pos: oppIdx + 2,
                      name: oTeam.drivers[d],
                      team: oTeam.name,
                      time: `+${gapSec.toFixed(2)}s`,
                      pts: oppIdx < 9 ? [18, 15, 12, 10, 8, 6, 4, 2, 1][oppIdx] : 0,
                      isPlayer: false,
                    });
                    oppIdx++;
                  }
                }
                if (f.position > 1) {
                  const pPos = Math.min(resList.length, f.position);
                  const pEntry = resList[0];
                  pEntry.pos = pPos;
                  pEntry.time = `+${((pPos - 1) * 2.3).toFixed(2)}s`;
                  resList[0] = resList[pPos - 1];
                  resList[0].pos = 1;
                  resList[0].time = formatLapTime(f.raceTime - (pPos - 1) * 2.3);
                  resList[pPos - 1] = pEntry;
                }
                f.results = resList;
                if (soundEnabled) playSidPresetSfx('laser');
              }
            }

            // AI Opponents update
            let carsAhead = 0;
            for (let i = 0; i < f.opponents.length; i++) {
              const opp = f.opponents[i];
              opp.z -= (f.speed - opp.speed) * 0.045;
              if (opp.z < -45) {
                opp.z = 260 + Math.random() * 60;
                opp.lane = (Math.random() * 1.4) - 0.7;
              } else if (opp.z > 360) {
                opp.z = -30;
              }
              if (opp.z > 0) {
                carsAhead++;
              }
            }
            f.position = Math.max(1, Math.min(22, 1 + carsAhead));
          }
        }

        // 2. Rendering C64 Frame
        ctx.fillStyle = borderHex;
        ctx.fillRect(0, 0, 360, 240);
        ctx.fillStyle = bgHex;
        ctx.fillRect(20, 20, 320, 200);

        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';

        if (f.mode === 'TITLE') {
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 26);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('       FORMULA 1 2026 GRAND PRIX        ', 24, 38);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 50);

          ctx.fillStyle = '#67B6BD';
          ctx.fillText('  COMMODORE 64 ENGINE - TURBO BOOST     ', 24, 68);
          ctx.fillStyle = '#C9D1D9';
          ctx.fillText('  24 CIRCUITI UFFICIALI FIA MONDIALE    ', 24, 82);
          ctx.fillText('  11 SCUDERIE  -  22 PILOTI MONDIALI    ', 24, 96);

          // Simulated horizon & moving car
          ctx.fillStyle = '#352879';
          ctx.fillRect(20, 114, 320, 48);
          ctx.fillStyle = '#557142';
          ctx.fillRect(20, 142, 320, 20);
          ctx.fillStyle = '#505050';
          ctx.fillRect(20, 148, 320, 14);

          // Kerbs
          for (let kx = 20; kx < 340; kx += 16) {
            const kStripe = Math.floor((kx + f.frame * 2) / 16) % 2 === 0;
            ctx.fillStyle = kStripe ? '#883932' : '#FFFFFF';
            ctx.fillRect(kx, 146, 16, 2);
            ctx.fillRect(kx, 162, 16, 2);
          }

          // Animated F1 car
          drawSprite24x21(ctx, sprites[4] || sprites[0], f.titleCarX, 138, '#883932', 1);

          ctx.fillStyle = '#9F9F9F';
          ctx.fillText('  W / A / S / D : GUIDA, ACCELERATORE, FRENO', 24, 172);
          ctx.fillText('  SPAZIO        : TURBO BOOST (KERS)', 24, 186);

          if (Math.floor(f.frame / 20) % 2 === 0) {
            ctx.fillStyle = '#BFCE72';
            ctx.fillText('  PREMI FUOCO O SPAZIO PER INIZIARE   ', 40, 204);
          }
        } else if (f.mode === 'MENU_CIRCUIT') {
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 26);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('      SCEGLI IL CIRCUITO (1 - 24)       ', 24, 38);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 50);

          // Circuit Card
          ctx.fillStyle = '#161B26';
          ctx.fillRect(26, 62, 308, 92);
          ctx.strokeStyle = '#445373';
          ctx.strokeRect(26, 62, 308, 92);

          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`GP [${String(circuit.id + 1).padStart(2, '0')}/24]: ${circuit.name}`, 34, 70);
          ctx.fillStyle = '#94E089';
          ctx.fillText(`PAESE    : ${circuit.country}`, 34, 84);
          ctx.fillStyle = '#79C0FF';
          ctx.fillText(`LUNGHEZZA: ${circuit.km} KM`, 34, 98);
          ctx.fillStyle = circuit.isNight ? '#C678DD' : '#E5C07B';
          ctx.fillText(`METEO    : ${circuit.isNight ? 'NOTTURNO (FARO ACCESO)' : 'DIURNO (SOLE PAL)'}`, 34, 112);

          ctx.fillStyle = '#BFCE72';
          ctx.fillText(`GIRI     : < ${f.lapsTotal} GIRI >`, 34, 130);

          // Mini curve track radar preview
          ctx.fillStyle = '#0B0E14';
          ctx.fillRect(240, 68, 86, 78);
          ctx.strokeStyle = '#2A3347';
          ctx.strokeRect(240, 68, 86, 78);
          ctx.fillStyle = '#67B6BD';
          ctx.font = '7px "JetBrains Mono", monospace';
          ctx.fillText('PROFILO CURVE', 246, 72);
          ctx.font = 'bold 9px "JetBrains Mono", monospace';

          // Draw radar curve points
          ctx.strokeStyle = '#79C0FF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const pts = circuit.curves;
          for (let p = 0; p < pts.length; p++) {
            const px = 246 + (p / (pts.length - 1)) * 72;
            const py = 112 - pts[p] * 6;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.lineWidth = 1;

          ctx.fillStyle = '#8B949E';
          ctx.fillText('SU / GIU  : SCORRI I 24 CIRCUITI', 28, 162);
          ctx.fillText('SX / DX   : CAMBIA GIRI DI GARA', 28, 176);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('SPAZIO    : CONFERMA E SCEGLI SCUDERIA', 28, 194);
        } else if (f.mode === 'MENU_TEAM') {
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 26);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('       SCEGLI LA SCUDERIA F1 2026       ', 24, 38);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 50);

          // Team Card
          ctx.fillStyle = '#161B26';
          ctx.fillRect(26, 62, 308, 92);
          ctx.strokeStyle = team.colorHex;
          ctx.strokeRect(26, 62, 308, 92);

          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`SCUDERIA [${String(team.id + 1).padStart(2, '0')}/11]: ${team.name}`, 34, 70);
          ctx.fillStyle = '#94E089';
          ctx.fillText(`PILOTA 1 : ${team.drivers[0]} (${team.driverCodes[0]})`, 34, 86);
          ctx.fillText(`PILOTA 2 : ${team.drivers[1]} (${team.driverCodes[1]})`, 34, 100);
          ctx.fillStyle = '#79C0FF';
          ctx.fillText(`POTENZA P.U. : ${team.pace}% EFFICIENZA`, 34, 116);

          // Car Sprite Preview in Team Color
          ctx.fillStyle = '#0B0E14';
          ctx.fillRect(240, 68, 86, 78);
          ctx.strokeStyle = team.colorHex;
          ctx.strokeRect(240, 68, 86, 78);
          drawSprite24x21(ctx, sprites[4] || sprites[0], 271, 95, team.colorHex, 1.4);

          ctx.fillStyle = '#8B949E';
          ctx.fillText('SU / GIU  : SCORRI LE 11 SCUDERIE', 28, 164);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('SPAZIO    : CONFERMA E SCEGLI PILOTA', 28, 186);
        } else if (f.mode === 'MENU_DRIVER') {
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 26);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('         SCEGLI IL TUO PILOTA           ', 24, 38);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText('========================================', 24, 50);

          ctx.fillStyle = '#79C0FF';
          ctx.fillText(`SCUDERIA: ${team.name}`, 34, 68);

          // Driver 1 Option
          const d1Sel = f.driverId === 0;
          ctx.fillStyle = d1Sel ? '#1F293D' : '#161B26';
          ctx.fillRect(28, 86, 304, 32);
          ctx.strokeStyle = d1Sel ? '#79C0FF' : '#2A3347';
          ctx.strokeRect(28, 86, 304, 32);
          ctx.fillStyle = d1Sel ? '#BFCE72' : '#8B949E';
          ctx.fillText(`${d1Sel ? '►' : ' '} PILOTA 1: ${team.drivers[0]} [${team.driverCodes[0]}]`, 38, 96);

          // Driver 2 Option
          const d2Sel = f.driverId === 1;
          ctx.fillStyle = d2Sel ? '#1F293D' : '#161B26';
          ctx.fillRect(28, 124, 304, 32);
          ctx.strokeStyle = d2Sel ? '#79C0FF' : '#2A3347';
          ctx.strokeRect(28, 124, 304, 32);
          ctx.fillStyle = d2Sel ? '#BFCE72' : '#8B949E';
          ctx.fillText(`${d2Sel ? '►' : ' '} PILOTA 2: ${team.drivers[1]} [${team.driverCodes[1]}]`, 38, 134);

          ctx.fillStyle = '#8B949E';
          ctx.fillText('SU / GIU  : SELEZIONA PILOTA 1 / 2', 28, 172);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('SPAZIO    : SCHIERATI IN GRIGLIA E CORRI!', 28, 192);
        } else if (f.mode === 'RACE_COUNTDOWN' || f.mode === 'RACE_ACTIVE') {
          // 1. Sky & Environment
          const skyHex = C64_PALETTE[circuit.skyA]?.hex ?? '#6C5EB5';
          ctx.fillStyle = skyHex;
          ctx.fillRect(20, 38, 320, 34);

          // Twinkling stars if night GP
          if (circuit.isNight) {
            for (let st = 0; st < 20; st++) {
              const sx = 26 + ((st * 79 + f.frame * 2) % 308);
              const sy = 40 + ((st * 37) % 28);
              ctx.fillStyle = st % 2 === 0 ? '#FFFFFF' : '#70A4B2';
              ctx.fillRect(sx, sy, 1, 1);
            }
          }

          // Parallax Hills / Horizon
          const hillHex = C64_PALETTE[circuit.hill1]?.hex ?? '#557142';
          ctx.fillStyle = hillHex;
          const hillShift = Math.floor((f.lapDistance * 0.05) % 40);
          for (let hx = 20 - hillShift; hx < 340; hx += 40) {
            ctx.beginPath();
            ctx.arc(hx + 20, 72, 22, Math.PI, 0, false);
            ctx.fill();
          }

          // 2. 15 Perspective Road Scanlines (y = 72 to 220)
          const sliceH = 9.8;
          for (let i = 0; i < 15; i++) {
            const sy = Math.round(72 + i * sliceH);
            const hw = F1_ROAD_HW[i] * 6.5;
            const curveOffset = (f.curveX * (i * i * 0.22)) - (f.playerX * (i * 1.8));
            const roadCx = 180 + curveOffset;

            const stripe = Math.floor((f.lapDistance * 0.08 + (14 - i) * 1.5)) % 2 === 0;
            const grassHex = stripe
              ? (circuit.isNight ? '#162215' : '#557142')
              : (circuit.isNight ? '#0E180D' : '#476037');
            const kerbHex = stripe ? '#883932' : '#FFFFFF';
            const asphaltHex = stripe ? '#505050' : '#454545';

            // Left grass
            ctx.fillStyle = grassHex;
            ctx.fillRect(20, sy, Math.max(0, roadCx - hw - 6 - 20), Math.ceil(sliceH));
            // Right grass
            ctx.fillRect(Math.min(340, roadCx + hw + 6), sy, Math.max(0, 340 - (roadCx + hw + 6)), Math.ceil(sliceH));

            // Left kerb
            ctx.fillStyle = kerbHex;
            ctx.fillRect(roadCx - hw - 6, sy, 6, Math.ceil(sliceH));
            // Right kerb
            ctx.fillRect(roadCx + hw, sy, 6, Math.ceil(sliceH));

            // Asphalt
            ctx.fillStyle = asphaltHex;
            ctx.fillRect(roadCx - hw, sy, hw * 2, Math.ceil(sliceH));

            // White dashed center line
            if (stripe && i >= 3) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(roadCx - 1, sy, 2, Math.ceil(sliceH));
            }
          }

          // 3. AI Opponents in 3D Perspective
          const sortedOpps = [...f.opponents].sort((a, b) => b.z - a.z);
          for (const opp of sortedOpps) {
            if (opp.z >= 0 && opp.z <= 300) {
              const depthFactor = Math.max(0.05, Math.min(1, (300 - opp.z) / 300));
              const oppY = 72 + Math.pow(depthFactor, 1.8) * 110;
              const oppHW = (1 + depthFactor * 18) * 6.5;
              const oppCurve = (f.curveX * (depthFactor * depthFactor * 45)) - (f.playerX * depthFactor * 25);
              const oppX = 180 + oppCurve + opp.lane * (oppHW * 0.65);

              const sprIdx = depthFactor < 0.2 ? 0 : depthFactor < 0.4 ? 1 : depthFactor < 0.65 ? 2 : depthFactor < 0.85 ? 3 : 4;
              const oppTeamColor = F1_TEAMS[opp.teamId]?.colorHex ?? '#FFFFFF';

              drawSprite24x21(ctx, sprites[sprIdx], oppX - 12, oppY - 10, oppTeamColor, depthFactor < 0.4 ? 0.7 : 1);

              if (depthFactor > 0.35) {
                ctx.fillStyle = '#FFFFFF';
                ctx.font = 'bold 7px "JetBrains Mono", monospace';
                ctx.fillText(opp.code, oppX - 8, oppY - 14);
              }
            }
          }

          // 4. Player Car (Sprite 4 / Largest foreground)
          const carY = 184;
          const carX = 180 + (f.playerX * 78) - 12;

          // Twin Boost exhaust flames
          if (f.isBoosting) {
            const flameColor = f.frame % 2 === 0 ? '#BFCE72' : '#883932';
            ctx.fillStyle = flameColor;
            ctx.fillRect(carX + 4, carY + 20, 3, 6);
            ctx.fillRect(carX + 17, carY + 20, 3, 6);
          }

          // Player Car Sprite
          drawSprite24x21(ctx, sprites[4] || sprites[0], carX, carY, team.colorHex, 1);

          // Offroad Warning
          if (Math.abs(f.playerX) > 0.88) {
            ctx.fillStyle = '#8B5429';
            // Grass particles
            ctx.fillRect(carX - 4, carY + 16, 3, 3);
            ctx.fillRect(carX + 25, carY + 16, 3, 3);
            ctx.fillStyle = '#B86962';
            ctx.font = 'bold 8px "JetBrains Mono", monospace';
            ctx.fillText('FUORI PISTA!', 138, 166);
          }

          // 5. Countdown Lights Overlay
          if (f.mode === 'RACE_COUNTDOWN') {
            ctx.fillStyle = '#000000';
            ctx.fillRect(120, 44, 120, 24);
            ctx.strokeStyle = '#FFFFFF';
            ctx.strokeRect(120, 44, 120, 24);

            const redCount = 5 - f.countdown;
            for (let pod = 0; pod < 5; pod++) {
              ctx.beginPath();
              ctx.arc(132 + pod * 24, 56, 7, 0, Math.PI * 2);
              if (f.countdown === 0) {
                ctx.fillStyle = '#94E089'; // GREEN GO!
              } else if (pod < redCount) {
                ctx.fillStyle = '#883932'; // RED ACTIVE
              } else {
                ctx.fillStyle = '#2A3347'; // OFF
              }
              ctx.fill();
            }

            ctx.fillStyle = f.countdown === 0 ? '#94E089' : '#BFCE72';
            ctx.font = 'bold 8px "JetBrains Mono", monospace';
            ctx.fillText(f.countdown === 0 ? 'VIA! GO!' : 'SEMAFORO...', 144, 72);
          }

          // 6. Top Telemetry HUD
          ctx.fillStyle = '#05070A';
          ctx.fillRect(20, 20, 320, 18);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px "JetBrains Mono", monospace';
          ctx.fillText(
            `LAP ${String(f.currentLap).padStart(2, '0')}/${String(f.lapsTotal).padStart(2, '0')}  POS ${String(f.position).padStart(2, '0')}/22  SPD ${String(Math.floor(f.speed)).padStart(3, '0')} MPH  BST ${String(Math.floor(f.boostEnergy)).padStart(2, '0')}%`,
            24,
            24
          );
        } else if (f.mode === 'GAMEOVER') {
          // Checkered Flag border at top and bottom
          for (let cx = 20; cx < 340; cx += 10) {
            for (let cy = 20; cy < 30; cy += 5) {
              const chk = (Math.floor(cx / 10) + Math.floor(cy / 5)) % 2 === 0;
              ctx.fillStyle = chk ? '#FFFFFF' : '#000000';
              ctx.fillRect(cx, cy, 10, 5);
            }
          }

          ctx.fillStyle = '#BFCE72';
          ctx.fillText(`GRAN PREMIO DI ${circuit.name}`, 86, 36);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('         CLASSIFICA FINALE GARA         ', 24, 48);

          // Classification Table
          ctx.fillStyle = '#161B26';
          ctx.fillRect(26, 62, 308, 110);
          ctx.strokeStyle = '#2A3347';
          ctx.strokeRect(26, 62, 308, 110);

          ctx.fillStyle = '#67B6BD';
          ctx.fillText('POS  PILOTA          SCUDERIA       TEMPO', 32, 68);

          const topResults = f.results.slice(0, 5);
          topResults.forEach((res, idx) => {
            const ry = 82 + idx * 16;
            ctx.fillStyle = res.isPlayer ? '#BFCE72' : '#C9D1D9';
            ctx.fillText(
              `${String(res.pos).padStart(2, '0')}   ${res.name.padEnd(14, ' ')} ${res.team.padEnd(14, ' ')} ${res.time}`,
              32,
              ry
            );
          });

          // Player status footer
          ctx.fillStyle = '#79C0FF';
          ctx.fillText(`MIGLIOR GIRO : ${f.bestLapTime > 0 ? formatLapTime(f.bestLapTime) : '--:--.--'}`, 34, 180);
          ctx.fillStyle = '#BFCE72';
          ctx.fillText(`POSIZIONE FINALE: ${f.position}° SU 22`, 34, 192);

          if (Math.floor(f.frame / 20) % 2 === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI SPAZIO PER UN\'ALTRA CORSA', 68, 206);
          }
        }

        if (crtEnabled) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          for (let y = 0; y < 240; y += 2) {
            ctx.fillRect(0, y, 360, 1);
          }
        }

        if (onHardwareStateChange && f.frame % 3 === 0) {
          onHardwareStateChange({
            gameState: f.mode === 'RACE_ACTIVE' || f.mode === 'RACE_COUNTDOWN' ? 'PLAYING' : f.mode === 'GAMEOVER' ? 'GAMEOVER' : 'TITLE',
            rasterLine: (f.frame * 11) % 256,
            playerX: Math.round(180 + f.playerX * 85),
            playerY: 184,
            bulletOn: f.isBoosting,
            bulletX: Math.round(f.speed),
            bulletY: Math.round(f.boostEnergy),
            score: Math.round(f.speed),
            hiScore: Math.round(f.bestLapTime),
            lives: f.currentLap,
            wave: f.lapsTotal,
            frame: f.frame,
          });
        }
        return;
      }

      // Space Invaders & generic sim
      const s = simRef.current;
      if (running) {
        s.frame++;
        s.explosions = s.explosions.filter((ex) => {
          ex.ttl--;
          return ex.ttl > 0;
        });

        if (s.mode === 'PLAYING') {
          if (s.invulnFrames > 0) s.invulnFrames--;
          if (keysRef.current.left) s.playerX = Math.max(26, s.playerX - 3.5);
          if (keysRef.current.right) s.playerX = Math.min(310, s.playerX + 3.5);

          if (s.bulletOn) {
            s.bulletY -= 6.5;
            if (s.bulletY < 26) {
              s.bulletOn = false;
            } else if (project.slug === 'space-invaders') {
              if (erodeBunker(s.bulletX + 12, s.bulletY, 1)) {
                s.bulletOn = false;
              } else if (
                s.ufoOn &&
                s.bulletX + 12 >= s.ufoX + 2 &&
                s.bulletX + 12 <= s.ufoX + 22 &&
                s.bulletY >= 34 &&
                s.bulletY <= 48
              ) {
                s.ufoOn = false;
                s.bulletOn = false;
                s.score += 100;
                s.hiScore = Math.max(s.hiScore, s.score);
                s.explosions.push({ x: s.ufoX, y: 34, ttl: 12, maxTtl: 12, color: '#883932' });
                if (soundEnabled) playSidPresetSfx('explosion');
              } else {
                for (let r = 0; r < 3; r++) {
                  for (let c = 0; c < 6; c++) {
                    if (!s.aliensAlive[r][c]) continue;
                    const ax = s.swarmX + c * 32;
                    const ay = s.swarmY + r * 20;
                    if (
                      s.bulletX + 12 >= ax + 3 &&
                      s.bulletX + 12 <= ax + 21 &&
                      s.bulletY >= ay &&
                      s.bulletY <= ay + 14
                    ) {
                      s.aliensAlive[r][c] = false;
                      s.bulletOn = false;
                      s.score += (3 - r) * 10;
                      s.hiScore = Math.max(s.hiScore, s.score);
                      s.explosions.push({ x: ax, y: ay, ttl: 9, maxTtl: 9, color: '#BFCE72' });
                      if (soundEnabled && project.usesSid) playSidPresetSfx('explosion');
                    }
                  }
                }
              }
            }
          }

          if (project.slug === 'space-invaders') {
            const remaining = s.aliensAlive.flat().filter(Boolean).length;
            if (remaining === 0) {
              s.wave += 1;
              s.swarmX = 46;
              s.swarmY = 50 + Math.min(24, (s.wave - 1) * 6);
              s.swarmDir = 1;
              s.aliensAlive = resetAliens();
              s.bombOn = false;
              if (soundEnabled) playSidPresetSfx('blip');
            }

            const speedBoost = Math.max(0.7, (18 - remaining) * 0.08 + (s.wave - 1) * 0.3);
            s.swarmX += s.swarmDir * speedBoost;
            if (s.swarmX > 142 || s.swarmX < 26) {
              s.swarmDir *= -1;
              s.swarmY += 7;
              if (s.swarmY >= 145) {
                s.mode = 'GAMEOVER';
                setMode('GAMEOVER');
              }
            }

            if (!s.ufoOn && s.frame % 260 === 0) {
              s.ufoOn = true;
              s.ufoDir = Math.random() > 0.5 ? 1 : -1;
              s.ufoX = s.ufoDir === 1 ? 20 : 320;
              if (soundEnabled) playSidPresetSfx('ufo');
            }
            if (s.ufoOn) {
              s.ufoX += s.ufoDir * 2.2;
              if (s.ufoX < 14 || s.ufoX > 330) s.ufoOn = false;
            }

            if (!s.bombOn && remaining > 0 && s.frame % 48 === 0) {
              const aliveCoords: { x: number; y: number }[] = [];
              for (let r = 0; r < 3; r++) {
                for (let c = 0; c < 6; c++) {
                  if (s.aliensAlive[r][c]) {
                    aliveCoords.push({ x: s.swarmX + c * 32, y: s.swarmY + r * 20 });
                  }
                }
              }
              if (aliveCoords.length > 0) {
                const pick = aliveCoords[Math.floor(Math.random() * aliveCoords.length)];
                s.bombOn = true;
                s.bombX = pick.x;
                s.bombY = pick.y + 10;
              }
            }

            if (s.bombOn) {
              s.bombY += 3.2;
              if (erodeBunker(s.bombX + 12, s.bombY + 6, 1)) {
                s.bombOn = false;
              } else if (
                s.invulnFrames === 0 &&
                s.bombY + 8 >= s.playerY &&
                s.bombY <= s.playerY + 14 &&
                s.bombX + 12 >= s.playerX + 2 &&
                s.bombX + 12 <= s.playerX + 22
              ) {
                s.bombOn = false;
                s.lives = Math.max(0, s.lives - 1);
                s.invulnFrames = 45;
                s.explosions.push({ x: s.playerX, y: s.playerY, ttl: 14, maxTtl: 14, color: '#B86962' });
                if (soundEnabled) playSidPresetSfx('explosion');
                if (s.lives === 0) {
                  s.mode = 'GAMEOVER';
                  setMode('GAMEOVER');
                }
              } else if (s.bombY > 212) {
                s.bombOn = false;
              }
            }
          }

          if (s.frame % 4 === 0) {
            setHudStats({
              score: s.score,
              hiScore: s.hiScore,
              lives: s.lives,
              wave: s.wave,
            });
          }
        }
      }

      ctx.fillStyle = borderHex;
      ctx.fillRect(0, 0, 360, 240);
      ctx.fillStyle = bgHex;
      ctx.fillRect(20, 20, 320, 200);

      if (project.bgColor === 0) {
        for (const st of STARS) {
          const bright = ((s.frame + st.phase) % 40) < 28;
          ctx.fillStyle = bright ? 'rgba(255,255,255,0.28)' : 'rgba(103,182,189,0.12)';
          ctx.fillRect(st.x, st.y, 1, 1);
        }
      }

      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'top';

      if (project.slug === 'space-invaders') {
        ctx.fillStyle = '#8b949e';
        ctx.fillText('SCORE', 28, 24);
        ctx.fillText('HI-SCORE', 124, 24);
        ctx.fillText('WAVE', 222, 24);
        ctx.fillText('LIVES', 284, 24);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(s.score).padStart(4, '0'), 28, 35);
        ctx.fillStyle = '#BFCE72';
        ctx.fillText(String(s.hiScore).padStart(4, '0'), 124, 35);
        ctx.fillStyle = '#67B6BD';
        ctx.fillText(String(s.wave).padStart(2, '0'), 228, 35);

        for (let l = 0; l < s.lives; l++) {
          drawSprite24x21(ctx, sprites[0], 280 + l * 16, 33, '#94E089', 0.55);
        }

        if (s.mode === 'TITLE') {
          ctx.fillStyle = '#67B6BD';
          ctx.fillText('COMMODORE 64 SPACE INVADERS', 66, 66);

          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('= 30 PTS', 155, 96);
          ctx.fillText('= 20 PTS', 155, 118);
          ctx.fillText('= 10 PTS', 155, 140);
          ctx.fillStyle = '#B86962';
          ctx.fillText('= 100 BONUS', 155, 162);

          drawSprite24x21(ctx, sprites[1], 122, 92, '#67B6BD');
          drawSprite24x21(ctx, sprites[3], 122, 114, '#BFCE72');
          drawSprite24x21(ctx, sprites[5], 122, 136, '#B86962');
          drawSprite24x21(ctx, sprites[7], 122, 158, '#883932');

          if (Math.floor(s.frame / 14) % 2 === 0) {
            ctx.fillStyle = '#94E089';
            ctx.fillText('PRESS FIRE OR SPACE TO START', 64, 190);
          }
        } else {
          ctx.fillStyle = '#55A049';
          for (const b of s.bunkers) {
            for (let r = 0; r < b.grid.length; r++) {
              for (let c = 0; c < b.grid[r].length; c++) {
                if (b.grid[r][c]) {
                  ctx.fillRect(b.x + c * 2, b.y + r * 2, 2, 2);
                }
              }
            }
          }

          if (s.ufoOn) {
            drawSprite24x21(ctx, sprites[7], s.ufoX, 34, '#883932');
          }

          const animAlt = Math.floor(s.frame / 10) % 2 === 1;
          for (let r = 0; r < 3; r++) {
            const sprIdx = r === 0 ? (animAlt ? 2 : 1) : r === 1 ? (animAlt ? 4 : 3) : animAlt ? 6 : 5;
            const colHex = r === 0 ? '#67B6BD' : r === 1 ? '#BFCE72' : '#B86962';
            for (let c = 0; c < 6; c++) {
              if (!s.aliensAlive[r][c]) continue;
              drawSprite24x21(ctx, sprites[sprIdx], s.swarmX + c * 32, s.swarmY + r * 20, colHex);
            }
          }

          if (s.mode === 'PLAYING' && (s.invulnFrames === 0 || s.frame % 4 < 2)) {
            drawSprite24x21(ctx, sprites[0], s.playerX, s.playerY, '#94E089');
          }

          if (s.bulletOn) {
            drawSprite24x21(ctx, sprites[9], s.bulletX, s.bulletY, '#FFFFFF');
          }
          if (s.bombOn) {
            drawSprite24x21(ctx, sprites[10], s.bombX, s.bombY, '#67B6BD');
          }

          for (const ex of s.explosions) {
            drawSprite24x21(ctx, sprites[8], ex.x, ex.y, ex.color);
          }

          ctx.fillStyle = '#55A049';
          ctx.fillRect(24, 212, 312, 1);

          if (s.mode === 'GAMEOVER') {
            ctx.fillStyle = 'rgba(0,0,0,0.72)';
            ctx.fillRect(72, 92, 216, 56);
            ctx.strokeStyle = '#883932';
            ctx.strokeRect(72, 92, 216, 56);
            ctx.fillStyle = '#B86962';
            ctx.fillText('GAME OVER', 146, 104);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI SPAZIO PER RIGIOCARE', 92, 126);
          }
        }
      } else {
        const l1 = scrStrings[0] || project.titleLine1 || project.title.toUpperCase();
        const l2 = scrStrings[1] || project.titleLine2 || 'PRONTO CON C64 GAME ENGINE';

        if (s.mode === 'TITLE' || !project.usesSprites) {
          ctx.fillStyle = textHex;
          ctx.fillText(l1.slice(0, 36), 34, 72);
          ctx.fillText(l2.slice(0, 36), 34, 96);
          if (project.usesSprites && Math.floor(s.frame / 14) % 2 === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI SPAZIO / FIRE PER TESTARE', 54, 152);
          }
        } else {
          ctx.fillStyle = textHex;
          ctx.fillText(l1.slice(0, 28), 28, 26);
          drawSprite24x21(ctx, sprites[0], s.playerX, s.playerY, C64_PALETTE[sprites[0]?.defaultColor ?? 13]?.hex ?? '#94E089');
          if (s.bulletOn) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(s.bulletX + 11, s.bulletY, 2, 9);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fillRect(24, 212, 312, 1);
        }
      }

      if (showHitboxes) {
        ctx.save();
        ctx.strokeStyle = '#7ee787';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(s.playerX) - 12, Math.round(s.playerY) - 10, 24, 21);
        if (s.bulletOn) {
          ctx.strokeStyle = '#ffa657';
          ctx.strokeRect(Math.round(s.bulletX) - 4, Math.round(s.bulletY) - 6, 8, 12);
        }
        ctx.restore();
      }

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

      if (onHardwareStateChange && s.frame % 3 === 0) {
        onHardwareStateChange({
          gameState: s.mode,
          rasterLine: (s.frame * 13) % 256,
          playerX: Math.round(s.playerX),
          playerY: Math.round(s.playerY),
          bulletOn: s.bulletOn,
          bulletX: Math.round(s.bulletX),
          bulletY: Math.round(s.bulletY),
          score: s.score,
          hiScore: s.hiScore,
          lives: s.lives,
          wave: s.wave,
          frame: s.frame,
        });
      }
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [project, running, soundEnabled, crtEnabled, phosphor, emuMode, showHitboxes]);

  const isAsteroids = project.slug === 'asteroids';
  const isFrog = project.slug === 'frog';
  const isF1 = project.slug === 'f1';
  const isDk = project.slug === 'donkey-kong';
  const f1State = f1Ref.current;

  return (
    <div className="flex flex-col gap-3">
      {/* Monitor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#8b949e]">
          <Monitor className="w-3.5 h-3.5 text-[#79c0ff]" />
          <span>Monitor VIC-II</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#c9d1d9] tabular-nums">
            {mode === 'TITLE'
              ? (isF1 ? 'Titolo F1' : 'Titolo')
              : mode === 'GAMEOVER'
              ? (isF1 ? 'Classifica Gara' : 'Game Over')
              : isFrog || isDk
              ? `Livello ${hudStats.wave}`
              : isF1
              ? (f1State.mode === 'MENU_CIRCUIT'
                ? 'Scelta Circuito'
                : f1State.mode === 'MENU_TEAM'
                ? 'Scelta Scuderia'
                : f1State.mode === 'MENU_DRIVER'
                ? 'Scelta Pilota'
                : f1State.mode === 'RACE_COUNTDOWN'
                ? 'Semaforo F1'
                : `Giro ${f1State.currentLap}/${f1State.lapsTotal}`)
              : `Ondata ${hudStats.wave}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEmuMode((m) => (m === 'real' ? 'sim' : 'real'))}
            title="Alterna esecuzione reale CPU 6502 su .PRG compilato e simulazione rapida"
            className={`px-2 py-1 rounded border text-[11px] font-mono transition-colors ${
              emuMode === 'real'
                ? 'border-[#7ee787] bg-[#162b1f] text-[#7ee787]'
                : 'border-[#2a3347] bg-[#161b26] text-[#8b949e]'
            }`}
          >
            {emuMode === 'real' ? '6502 Reale' : 'Sim'}
          </button>
          <button
            type="button"
            onClick={() => setShowHitboxes((v) => !v)}
            title="Mostra hitbox AABB e coordinate hardware sprite VIC-II"
            className={`px-2 py-1 rounded border text-[11px] font-mono transition-colors ${
              showHitboxes
                ? 'border-[#ffa657] bg-[#2c2116] text-[#ffa657]'
                : 'border-[#2a3347] bg-[#161b26] text-[#8b949e]'
            }`}
          >
            Hitbox
          </button>
          <button
            type="button"
            onClick={() => setCrtEnabled((v) => !v)}
            className={`px-2 py-1 rounded border text-[11px] font-mono transition-colors ${
              crtEnabled
                ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                : 'border-[#2a3347] bg-[#161b26] text-[#8b949e]'
            }`}
          >
            CRT
          </button>
          <button
            type="button"
            onClick={() => setPhosphor((p) => p === 'white' ? 'green' : p === 'green' ? 'amber' : 'white')}
            title="Cambia tonalità fosfori CRT"
            className="px-2 py-1 rounded border border-[#2a3347] bg-[#161b26] text-[11px] font-mono text-[#79c0ff]"
          >
            {phosphor === 'white' ? 'Bianco' : phosphor === 'green' ? 'Verde' : 'Ambra'}
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Disattiva audio SID' : 'Attiva audio SID'}
            className="p-1.5 rounded border border-[#2a3347] bg-[#161b26] text-[#c9d1d9] hover:text-white hover:border-[#445373] transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#e6edf3] hover:border-[#445373] transition-colors whitespace-nowrap shrink-0"
          >
            {running ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {running ? 'Pausa' : 'Riprendi'}
          </button>
          <button
            type="button"
            onClick={() => resetSimulation(true)}
            title="Riavvia partita"
            className="p-1.5 rounded border border-[#2a3347] bg-[#161b26] text-[#c9d1d9] hover:text-white hover:border-[#445373] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={expanded ? 'Ripristina vista IDE' : 'Espandi monitor di gioco'}
              className="p-1.5 rounded border border-[#2a3347] bg-[#161b26] text-[#c9d1d9] hover:text-white hover:border-[#445373] transition-colors"
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Hardware Monitor Bezel */}
      <div className="rounded-xl border border-[#2f3a52] bg-gradient-to-b from-[#1e2433] to-[#131722] p-3 shadow-inner">
        <div className="rounded-lg border border-[#0b0e14] bg-[#05070a] p-1.5 flex justify-center">
          <canvas
            ref={canvasRef}
            width={360}
            height={240}
            className={`w-full aspect-[3/2] rounded ${expanded ? 'max-w-[720px]' : 'max-w-[390px]'}`}
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] font-mono text-[#8b949e] tabular-nums">
          <span>
            {isAsteroids
              ? 'VIC-II MUX 24-SPRITE'
              : isFrog
              ? 'VIC-II RASTER LANES $3000'
              : isF1
              ? 'VIC-II PERSPECTIVE ROAD · 24 CIRCUITI'
              : isDk
              ? 'VIC-II MUX + POOL + CHARSET $3000'
              : 'COMMODORE 1702 PAL'}
          </span>
          <span>
            {isF1
              ? `POS ${f1State.position}/22 · GIRO ${f1State.currentLap}/${f1State.lapsTotal} · ${Math.floor(f1State.speed)} MPH · BST ${Math.floor(f1State.boostEnergy)}%`
              : `SCORE ${String(hudStats.score).padStart(isFrog || isDk ? 6 : 4, '0')} · HI ${String(hudStats.hiScore).padStart(isFrog || isDk ? 6 : 4, '0')} · VITE ${hudStats.lives}`}
          </span>
        </div>
      </div>

      {/* Virtual Joystick / Keyboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onMouseDown={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuLeft();
              else keysRef.current.left = true;
            }}
            onMouseUp={() => { keysRef.current.left = false; }}
            onMouseLeave={() => { keysRef.current.left = false; }}
            onTouchStart={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuLeft();
              else keysRef.current.left = true;
            }}
            onTouchEnd={() => { keysRef.current.left = false; }}
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            {isAsteroids ? 'Ruota ← (O)' : isF1 ? (f1State.mode === 'RACE_ACTIVE' ? 'Sterza ← (A)' : '← Sel (A)') : 'Sinistra (A / ←)'}
          </button>
          <button
            type="button"
            onMouseDown={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuRight();
              else keysRef.current.right = true;
            }}
            onMouseUp={() => { keysRef.current.right = false; }}
            onMouseLeave={() => { keysRef.current.right = false; }}
            onTouchStart={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuRight();
              else keysRef.current.right = true;
            }}
            onTouchEnd={() => { keysRef.current.right = false; }}
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            {isAsteroids ? 'Ruota → (P)' : isF1 ? (f1State.mode === 'RACE_ACTIVE' ? 'Sterza → (D)' : '→ Sel (D)') : 'Destra (D / →)'}
          </button>
          {(isFrog || isF1 || isDk || emuMode === 'real') && (
            <>
              <button
                type="button"
                onMouseDown={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuUp();
                  else keysRef.current.up = true;
                }}
                onMouseUp={() => { keysRef.current.up = false; }}
                onMouseLeave={() => { keysRef.current.up = false; }}
                onTouchStart={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuUp();
                  else keysRef.current.up = true;
                }}
                onTouchEnd={() => { keysRef.current.up = false; }}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#94E089] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                {isF1 ? (f1State.mode === 'RACE_ACTIVE' ? 'Accelera (W / ↑)' : 'Su (W / ↑)') : isDk ? 'Su/Scala (W / ↑)' : 'Su (W / ↑)'}
              </button>
              <button
                type="button"
                onMouseDown={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuDown();
                  else keysRef.current.down = true;
                }}
                onMouseUp={() => { keysRef.current.down = false; }}
                onMouseLeave={() => { keysRef.current.down = false; }}
                onTouchStart={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1MenuDown();
                  else keysRef.current.down = true;
                }}
                onTouchEnd={() => { keysRef.current.down = false; }}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#BFCE72] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                {isF1 ? (f1State.mode === 'RACE_ACTIVE' ? 'Frena (S / ↓)' : 'Giù (S / ↓)') : isDk ? 'Giu/Scala (S / ↓)' : 'Giu (S / ↓)'}
              </button>
              {isF1 && f1State.mode === 'RACE_ACTIVE' && (
                <button
                  type="button"
                  onMouseDown={() => { keysRef.current.fire = true; }}
                  onMouseUp={() => { keysRef.current.fire = false; }}
                  onMouseLeave={() => { keysRef.current.fire = false; }}
                  onTouchStart={() => { keysRef.current.fire = true; }}
                  onTouchEnd={() => { keysRef.current.fire = false; }}
                  className="px-2.5 py-1.5 rounded border border-[#FF6B35] bg-[#3B1F16] text-xs font-mono text-[#FF9E64] hover:bg-[#4E2A1E] whitespace-nowrap shrink-0"
                >
                  Turbo KERS
                </button>
              )}
              {isFrog && (
                <button
                  type="button"
                  onClick={() => {
                    if (frogRef.current.mode === 'PLAYING') {
                      frogRef.current.paused = !frogRef.current.paused;
                    }
                  }}
                  className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#79c0ff] hover:bg-[#1f2737] whitespace-nowrap shrink-0"
                >
                  Pausa (P)
                </button>
              )}
            </>
          )}
          {isAsteroids && (
            <>
              <button
                type="button"
                onMouseDown={() => { keysRef.current.thrust = true; }}
                onMouseUp={() => { keysRef.current.thrust = false; }}
                onMouseLeave={() => { keysRef.current.thrust = false; }}
                onTouchStart={() => { keysRef.current.thrust = true; }}
                onTouchEnd={() => { keysRef.current.thrust = false; }}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#BFCE72] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                Motore (Q / ↑)
              </button>
              <button
                type="button"
                onClick={triggerHyperspace}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#79c0ff] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                Iperspazio (H)
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={triggerFire}
          className="px-4 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'TITLE'
            ? 'Inizia (Spazio)'
            : mode === 'GAMEOVER'
            ? 'Rigioca (Spazio)'
            : isFrog
            ? 'Avvia (Spazio)'
            : isDk
            ? 'Salta (Spazio)'
            : isF1
            ? (f1State.mode === 'RACE_ACTIVE' ? 'Turbo Boost' : 'Conferma (Spazio)')
            : 'Fuoco (Spazio)'}
        </button>
      </div>
    </div>
  );
};
