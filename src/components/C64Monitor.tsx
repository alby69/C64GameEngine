import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Monitor, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import {
  AST_SPRITES_RAW,
  C64_PALETTE,
  DK_SPRITES_RAW,
  ENGINE_FILES,
  F1_SPRITES_RAW,
  FROG_SPRITES_RAW,
  GameProject,
  SI_SPRITES_RAW,
} from '../data/c64Catalog';
import { assembleProject } from '../utils/acmeAssembler';
import { C64Emulator, EmulatorSnapshot, HardwareSpriteInfo } from '../utils/c64Emulator';
import { parseSpritesFromAsm } from '../utils/c64Utils';
import {
  buildDkStage1AttrGrid,
  buildDkStage1VisualGrid,
  buildDkTitleGrid,
} from '../utils/dkPresets';
import { playSidPresetSfx } from '../utils/sidAudio';
import {
  HudStats,
  KeysState,
  LiveHardwareState,
  PWX,
  PWY,
  SimRenderContext,
  TX32,
  TY32,
  applyCrtAndPhosphorOverlay,
  createInitialBunkers,
  extractScrStrings,
  wrapX,
  wrapY,
} from './monitor/monitorShared';
import {
  AstSimState,
  createInitialAstState,
  spawnAstWave,
  stepAndDrawAsteroids,
} from './monitor/simAsteroids';
import {
  DkSimState,
  createInitialDkState,
  stepAndDrawDonkeyKong,
} from './monitor/simDonkeyKong';
import {
  F1SimState,
  createInitialF1State,
  resetF1State,
  startF1RaceState,
  stepAndDrawF1,
  triggerF1Direction,
} from './monitor/simF1';
import {
  FrogSimState,
  createInitialFrogState,
  initFrogLanes,
  respawnFrog,
  stepAndDrawFrog,
} from './monitor/simFrog';
import {
  GenericSimState,
  createInitialGenericState,
  resetAliens,
  stepAndDrawSpaceInvadersOrGeneric,
} from './monitor/simSpaceInvaders';

export type { LiveHardwareState };

interface C64MonitorProps {
  project: GameProject;
  onHardwareStateChange?: (state: LiveHardwareState) => void;
  onRealCpuStateChange?: (snapshot: EmulatorSnapshot, mem: Uint8Array, sprites: HardwareSpriteInfo[]) => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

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
  const [hudStats, setHudStats] = useState<HudStats>({ score: 0, hiScore: 300, lives: 3, wave: 1 });

  const keysRef = useRef<KeysState>({
    left: false,
    right: false,
    up: false,
    down: false,
    thrust: false,
    fire: false,
    hyper: false,
  });

  const frogRef = useRef<FrogSimState>(createInitialFrogState(0));
  const f1Ref = useRef<F1SimState>(createInitialF1State());
  const simRef = useRef<GenericSimState>(createInitialGenericState(300));
  const astRef = useRef<AstSimState>(createInitialAstState(0));
  const dkRef = useRef<DkSimState>(createInitialDkState(5000));

  useEffect(() => {
    const lego = project.files.some((f) => f.name === 'project.json');
    const rich = ['space-invaders', 'asteroids', 'frog', 'f1', 'donkey-kong'].includes(project.slug);
    setEmuMode(lego || !rich ? 'real' : 'sim');
  }, [project.id, project.slug, project.files]);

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
          setHudStats((prev) => ({ ...prev, hiScore: n }));
          if (project.slug === 'asteroids') astRef.current.hiScore = n;
          if (project.slug === 'frog') frogRef.current.hiScore = n;
          if (project.slug === 'space-invaders') simRef.current.hiScore = n;
          if (project.slug === 'donkey-kong') dkRef.current.hiScore = n;
        }
      }
    } catch {
      // ignore
    }
  }, [project.slug]);

  useEffect(() => {
    try {
      if (hudStats.hiScore > 0) {
        localStorage.setItem(`c64_hiscore_${project.slug}`, String(hudStats.hiScore));
      }
    } catch {
      // ignore
    }
  }, [hudStats.hiScore, project.slug]);

  const resetSimulation = (keepHi = true) => {
    if (emuMode === 'real') {
      reloadRealPrg();
      setMode('TITLE');
      setHudStats((prev) => ({ score: 0, hiScore: keepHi ? prev.hiScore : 0, lives: 3, wave: 1 }));
      setRunning(true);
      return;
    }

    if (project.slug === 'f1') {
      resetF1State(f1Ref.current, keepHi);
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: 0, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'donkey-kong') {
      const prevHi = keepHi ? dkRef.current.hiScore : 5000;
      dkRef.current = createInitialDkState(prevHi);
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'frog') {
      const prevHi = keepHi ? frogRef.current.hiScore : 0;
      frogRef.current = createInitialFrogState(prevHi);
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    if (project.slug === 'asteroids') {
      const prevHi = keepHi ? astRef.current.hiScore : 0;
      astRef.current = createInitialAstState(prevHi);
      setMode('TITLE');
      setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
      setRunning(true);
      return;
    }

    const prevHi = keepHi ? simRef.current.hiScore : 300;
    simRef.current = createInitialGenericState(prevHi);
    setMode('TITLE');
    setHudStats({ score: 0, hiScore: prevHi, lives: 3, wave: 1 });
    setRunning(true);
  };

  useEffect(() => {
    resetSimulation(false);
  }, [project.id]);

  const startPlay = () => {
    if (project.slug === 'f1') {
      const f = f1Ref.current;
      if (f.mode === 'TITLE') f.mode = 'MENU_CIRCUIT';
      else if (f.mode === 'MENU_CIRCUIT') f.mode = 'MENU_TEAM';
      else if (f.mode === 'MENU_TEAM') f.mode = 'MENU_DRIVER';
      else if (f.mode === 'MENU_DRIVER') startF1RaceState(f, soundEnabled, setMode);
      else if (f.mode === 'GAMEOVER') {
        resetF1State(f, true);
        f.mode = 'MENU_CIRCUIT';
      }
      if (soundEnabled) playSidPresetSfx('blip');
      return;
    }

    if (project.slug === 'donkey-kong') {
      const d = dkRef.current;
      dkRef.current = { ...createInitialDkState(d.hiScore), mode: 'PLAYING', dkTmr: 30 };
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
      initFrogLanes(f, 1);
      respawnFrog(f);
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
    if (soundEnabled && project.usesSid) playSidPresetSfx('blip');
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
      if (f.mode === 'RACE_ACTIVE') {
        if (f.boostEnergy > 5) {
          f.isBoosting = true;
          if (soundEnabled) playSidPresetSfx('laser');
        }
      } else {
        startPlay();
      }
      return;
    }

    if (project.slug === 'donkey-kong') {
      const d = dkRef.current;
      if (d.mode === 'TITLE' || d.mode === 'GAMEOVER') {
        startPlay();
      } else if (d.mode === 'PLAYING' && d.pState !== 'JUMP' && d.pState !== 'CLIMB') {
        d.pState = 'JUMP';
        d.vy = -4.2;
        d.jumpScored = false;
        if (soundEnabled) playSidPresetSfx('blip');
      }
      return;
    }

    if (project.slug === 'frog') {
      if (frogRef.current.mode === 'TITLE' || frogRef.current.mode === 'GAMEOVER') startPlay();
      return;
    }

    if (project.slug === 'asteroids') {
      const a = astRef.current;
      if (a.mode === 'TITLE' || a.mode === 'GAMEOVER') {
        startPlay();
        return;
      }
      if (!a.shipOn) return;
      if (a.bullets.filter((b) => !b.fromUfo).length < 4) {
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
      if (project.usesSprites || project.slug === 'space-invaders') startPlay();
      return;
    }
    if (!s.bulletOn && project.usesSprites) {
      s.bulletOn = true;
      s.bulletX = s.playerX;
      s.bulletY = s.playerY - 10;
      if (soundEnabled && project.usesSid) playSidPresetSfx('laser');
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
        if (e.code === 'ArrowUp' || k === 'w') {
          e.preventDefault();
          triggerF1Direction(f, 'up', soundEnabled);
        } else if (e.code === 'ArrowDown' || k === 's') {
          e.preventDefault();
          triggerF1Direction(f, 'down', soundEnabled);
        } else if (e.code === 'ArrowLeft' || k === 'a') {
          e.preventDefault();
          triggerF1Direction(f, 'left', soundEnabled);
        } else if (e.code === 'ArrowRight' || k === 'd') {
          e.preventDefault();
          triggerF1Direction(f, 'right', soundEnabled);
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startPlay();
        }
        return;
      }

      if (project.slug === 'frog' || project.slug === 'donkey-kong') {
        if (project.slug === 'frog' && k === 'p' && !e.repeat && frogRef.current.mode === 'PLAYING') {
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

      if (e.code === 'ArrowLeft' || k === 'a' || k === 'o') keysRef.current.left = true;
      if (e.code === 'ArrowRight' || k === 'd' || k === 'p') keysRef.current.right = true;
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
      if (e.code === 'ArrowLeft' || k === 'a' || k === 'o') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || k === 'd' || k === 'p') keysRef.current.right = false;
      if (e.code === 'ArrowUp' || k === 'w' || k === 'q') {
        keysRef.current.thrust = false;
        keysRef.current.up = false;
      }
      if (e.code === 'ArrowDown' || k === 'h' || k === 's') {
        keysRef.current.down = false;
        keysRef.current.hyper = false;
      }
      if (e.code === 'Space') keysRef.current.fire = false;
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
    const dkGrids =
      project.slug === 'donkey-kong'
        ? {
            title: buildDkTitleGrid(),
            visual: buildDkStage1VisualGrid(),
            attr: buildDkStage1AttrGrid(),
          }
        : null;

    const borderHex = C64_PALETTE[project.borderColor]?.hex ?? '#000000';
    const bgHex = C64_PALETTE[project.bgColor]?.hex ?? '#000000';
    const textHex = C64_PALETTE[project.textColor]?.hex ?? '#FFFFFF';

    let animId = 0;
    let lastTick = performance.now();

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
          if (running) emu.runFrame();
          if (!emuImgRef.current) emuImgRef.current = ctx.createImageData(360, 240);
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

          applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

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
            onHardwareStateChange?.({
              gameState: gameStateVal,
              rasterLine: snap.rasterLine & 0xff,
              playerX: hwSprites[0]?.x ?? 152,
              playerY: hwSprites[0]?.y ?? 196,
              bulletOn: (snap.sprEnable & 0x04) !== 0,
              bulletX: hwSprites[2]?.x ?? 0,
              bulletY: hwSprites[2]?.y ?? 0,
              score: liveScore,
              hiScore: liveScore,
              lives: liveLives,
              wave: 1,
              frame: frameNum,
            });
            onRealCpuStateChange?.(snap, emu.mem, hwSprites);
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

      const simCtx: SimRenderContext = {
        ctx,
        project,
        sprites,
        scrStrings,
        keys: keysRef.current,
        running,
        soundEnabled,
        crtEnabled,
        phosphor,
        showHitboxes,
        borderHex,
        bgHex,
        textHex,
        setMode,
        setHudStats,
        onHardwareStateChange,
      };

      if (project.slug === 'donkey-kong' && dkGrids) {
        stepAndDrawDonkeyKong(dkRef.current, simCtx, dkGrids);
      } else if (project.slug === 'frog') {
        stepAndDrawFrog(frogRef.current, simCtx);
      } else if (project.slug === 'asteroids') {
        stepAndDrawAsteroids(astRef.current, simCtx);
      } else if (project.slug === 'f1') {
        stepAndDrawF1(f1Ref.current, simCtx);
      } else {
        stepAndDrawSpaceInvadersOrGeneric(simRef.current, simCtx);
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
              ? isF1
                ? 'Titolo F1'
                : 'Titolo'
              : mode === 'GAMEOVER'
              ? isF1
                ? 'Classifica Gara'
                : 'Game Over'
              : isFrog || isDk
              ? `Livello ${hudStats.wave}`
              : isF1
              ? f1State.mode === 'MENU_CIRCUIT'
                ? 'Scelta Circuito'
                : f1State.mode === 'MENU_TEAM'
                ? 'Scelta Scuderia'
                : f1State.mode === 'MENU_DRIVER'
                ? 'Scelta Pilota'
                : f1State.mode === 'RACE_COUNTDOWN'
                ? 'Semaforo F1'
                : `Giro ${f1State.currentLap}/${f1State.lapsTotal}`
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
            onClick={() => setPhosphor((p) => (p === 'white' ? 'green' : p === 'green' ? 'amber' : 'white'))}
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
              ? `POS ${f1State.position}/22 · GIRO ${f1State.currentLap}/${f1State.lapsTotal} · ${Math.floor(
                  f1State.speed
                )} MPH · BST ${Math.floor(f1State.boostEnergy)}%`
              : `SCORE ${String(hudStats.score).padStart(isFrog || isDk ? 6 : 4, '0')} · HI ${String(
                  hudStats.hiScore
                ).padStart(isFrog || isDk ? 6 : 4, '0')} · VITE ${hudStats.lives}`}
          </span>
        </div>
      </div>

      {/* Virtual Joystick / Keyboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onMouseDown={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'left', soundEnabled);
              else keysRef.current.left = true;
            }}
            onMouseUp={() => {
              keysRef.current.left = false;
            }}
            onMouseLeave={() => {
              keysRef.current.left = false;
            }}
            onTouchStart={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'left', soundEnabled);
              else keysRef.current.left = true;
            }}
            onTouchEnd={() => {
              keysRef.current.left = false;
            }}
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            {isAsteroids
              ? 'Ruota ← (O)'
              : isF1
              ? f1State.mode === 'RACE_ACTIVE'
                ? 'Sterza ← (A)'
                : '← Sel (A)'
              : 'Sinistra (A / ←)'}
          </button>
          <button
            type="button"
            onMouseDown={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'right', soundEnabled);
              else keysRef.current.right = true;
            }}
            onMouseUp={() => {
              keysRef.current.right = false;
            }}
            onMouseLeave={() => {
              keysRef.current.right = false;
            }}
            onTouchStart={() => {
              if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'right', soundEnabled);
              else keysRef.current.right = true;
            }}
            onTouchEnd={() => {
              keysRef.current.right = false;
            }}
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            {isAsteroids
              ? 'Ruota → (P)'
              : isF1
              ? f1State.mode === 'RACE_ACTIVE'
                ? 'Sterza → (D)'
                : '→ Sel (D)'
              : 'Destra (D / →)'}
          </button>
          {(isFrog || isF1 || isDk || emuMode === 'real') && (
            <>
              <button
                type="button"
                onMouseDown={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'up', soundEnabled);
                  else keysRef.current.up = true;
                }}
                onMouseUp={() => {
                  keysRef.current.up = false;
                }}
                onMouseLeave={() => {
                  keysRef.current.up = false;
                }}
                onTouchStart={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'up', soundEnabled);
                  else keysRef.current.up = true;
                }}
                onTouchEnd={() => {
                  keysRef.current.up = false;
                }}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#94E089] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                {isF1
                  ? f1State.mode === 'RACE_ACTIVE'
                    ? 'Accelera (W / ↑)'
                    : 'Su (W / ↑)'
                  : isDk
                  ? 'Su/Scala (W / ↑)'
                  : 'Su (W / ↑)'}
              </button>
              <button
                type="button"
                onMouseDown={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'down', soundEnabled);
                  else keysRef.current.down = true;
                }}
                onMouseUp={() => {
                  keysRef.current.down = false;
                }}
                onMouseLeave={() => {
                  keysRef.current.down = false;
                }}
                onTouchStart={() => {
                  if (isF1 && f1State.mode !== 'RACE_ACTIVE') triggerF1Direction(f1State, 'down', soundEnabled);
                  else keysRef.current.down = true;
                }}
                onTouchEnd={() => {
                  keysRef.current.down = false;
                }}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#BFCE72] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
              >
                {isF1
                  ? f1State.mode === 'RACE_ACTIVE'
                    ? 'Frena (S / ↓)'
                    : 'Giù (S / ↓)'
                  : isDk
                  ? 'Giu/Scala (S / ↓)'
                  : 'Giu (S / ↓)'}
              </button>
              {isF1 && f1State.mode === 'RACE_ACTIVE' && (
                <button
                  type="button"
                  onMouseDown={() => {
                    keysRef.current.fire = true;
                  }}
                  onMouseUp={() => {
                    keysRef.current.fire = false;
                  }}
                  onMouseLeave={() => {
                    keysRef.current.fire = false;
                  }}
                  onTouchStart={() => {
                    keysRef.current.fire = true;
                  }}
                  onTouchEnd={() => {
                    keysRef.current.fire = false;
                  }}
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
                onMouseDown={() => {
                  keysRef.current.thrust = true;
                }}
                onMouseUp={() => {
                  keysRef.current.thrust = false;
                }}
                onMouseLeave={() => {
                  keysRef.current.thrust = false;
                }}
                onTouchStart={() => {
                  keysRef.current.thrust = true;
                }}
                onTouchEnd={() => {
                  keysRef.current.thrust = false;
                }}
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
            ? f1State.mode === 'RACE_ACTIVE'
              ? 'Turbo Boost'
              : 'Conferma (Spazio)'
            : 'Fuoco (Spazio)'}
        </button>
      </div>
    </div>
  );
};
