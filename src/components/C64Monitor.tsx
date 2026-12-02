import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Monitor, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { C64_PALETTE, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import { ParsedSprite, parseSpritesFromAsm } from '../utils/c64Utils';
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
  expanded?: boolean;
  onToggleExpand?: () => void;
}

interface Bunker {
  x: number;
  y: number;
  grid: number[][]; // 12 rows x 22 cols (2px per cell -> 44x24px)
}

interface Explosion {
  x: number;
  y: number;
  ttl: number;
  color: string;
}

function createBunkerGrid(): number[][] {
  const rows = 10;
  const cols = 18;
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      // Chamfer top corners and arch bottom middle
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
  expanded = false,
  onToggleExpand,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [crtEnabled, setCrtEnabled] = useState(true);
  const [mode, setMode] = useState<'TITLE' | 'PLAYING' | 'GAMEOVER'>('TITLE');
  const [hudStats, setHudStats] = useState({ score: 0, hiScore: 300, lives: 3, wave: 1 });

  const keysRef = useRef<{ left: boolean; right: boolean; fire: boolean }>({
    left: false,
    right: false,
    fire: false,
  });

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

  const resetAliens = () => [
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
  ];

  const resetSimulation = (keepHi = true) => {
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

  const startPlay = () => {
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

  const triggerFire = () => {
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
      if (e.code === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
      }
      if (e.code === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        keysRef.current.fire = true;
        triggerFire();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      }
      if (e.code === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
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
  }, [project.id, soundEnabled]);

  useEffect(() => {
    const spriteFile = project.files.find((f) => f.name.includes('sprites'));
    const sprites = parseSpritesFromAsm(spriteFile?.content || SI_SPRITES_RAW);
    const scrStrings = extractScrStrings(project);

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

    const renderFrame = (now: number) => {
      animId = requestAnimationFrame(renderFrame);
      if (now - lastTick < 33) return;
      lastTick = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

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

          // Bullet movement & collisions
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
                s.explosions.push({ x: s.ufoX, y: 34, ttl: 12, color: '#883932' });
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
                      s.explosions.push({ x: ax, y: ay, ttl: 9, color: '#BFCE72' });
                      if (soundEnabled && project.usesSid) playSidPresetSfx('explosion');
                    }
                  }
                }
              }
            }
          }

          if (project.slug === 'space-invaders') {
            // Check wave clear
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

            // Swarm march (speeds up as aliens diminish or wave rises)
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

            // Mystery UFO spawn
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

            // Alien bomb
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
                s.explosions.push({ x: s.playerX, y: s.playerY, ttl: 14, color: '#B86962' });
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

      // Draw C64 border (360x240) & inner screen (320x200)
      ctx.fillStyle = borderHex;
      ctx.fillRect(0, 0, 360, 240);
      ctx.fillStyle = bgHex;
      ctx.fillRect(20, 20, 320, 200);

      // Subtle starfield on black backgrounds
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
        // Top Arcade HUD bar inside C64 screen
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

        // Mini life icons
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
          // Bunkers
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

          // Mystery UFO
          if (s.ufoOn) {
            drawSprite24x21(ctx, sprites[7], s.ufoX, 34, '#883932');
          }

          // Swarm
          const animAlt = Math.floor(s.frame / 10) % 2 === 1;
          for (let r = 0; r < 3; r++) {
            const sprIdx = r === 0 ? (animAlt ? 2 : 1) : r === 1 ? (animAlt ? 4 : 3) : animAlt ? 6 : 5;
            const colHex = r === 0 ? '#67B6BD' : r === 1 ? '#BFCE72' : '#B86962';
            for (let c = 0; c < 6; c++) {
              if (!s.aliensAlive[r][c]) continue;
              drawSprite24x21(ctx, sprites[sprIdx], s.swarmX + c * 32, s.swarmY + r * 20, colHex);
            }
          }

          // Player cannon (flicker if invulnerable)
          if (s.mode === 'PLAYING' && (s.invulnFrames === 0 || s.frame % 4 < 2)) {
            drawSprite24x21(ctx, sprites[0], s.playerX, s.playerY, '#94E089');
          }

          // Laser & bomb
          if (s.bulletOn) {
            drawSprite24x21(ctx, sprites[9], s.bulletX, s.bulletY, '#FFFFFF');
          }
          if (s.bombOn) {
            drawSprite24x21(ctx, sprites[10], s.bombX, s.bombY, '#67B6BD');
          }

          // Explosions
          for (const ex of s.explosions) {
            drawSprite24x21(ctx, sprites[8], ex.x, ex.y, ex.color);
          }

          // Ground line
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
        // Hello or Wizard Custom Project Preview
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

      // Optional CRT scanline overlay
      if (crtEnabled) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        for (let y = 0; y < 240; y += 2) {
          ctx.fillRect(0, y, 360, 1);
        }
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
  }, [project, running, soundEnabled, crtEnabled]);

  return (
    <div className="flex flex-col gap-3">
      {/* Monitor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#8b949e]">
          <Monitor className="w-3.5 h-3.5 text-[#79c0ff]" />
          <span>Monitor VIC-II</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#c9d1d9] tabular-nums">
            {mode === 'TITLE' ? 'Titolo' : mode === 'GAMEOVER' ? 'Game Over' : `Ondata ${hudStats.wave}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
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
          <span>COMMODORE 1702 PAL</span>
          <span>
            SCORE {String(hudStats.score).padStart(4, '0')} · HI {String(hudStats.hiScore).padStart(4, '0')} · VITE{' '}
            {hudStats.lives}
          </span>
        </div>
      </div>

      {/* Virtual Joystick / Keyboard Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onMouseDown={() => { keysRef.current.left = true; }}
            onMouseUp={() => { keysRef.current.left = false; }}
            onMouseLeave={() => { keysRef.current.left = false; }}
            onTouchStart={() => { keysRef.current.left = true; }}
            onTouchEnd={() => { keysRef.current.left = false; }}
            className="px-3 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            Sinistra (A / ←)
          </button>
          <button
            type="button"
            onMouseDown={() => { keysRef.current.right = true; }}
            onMouseUp={() => { keysRef.current.right = false; }}
            onMouseLeave={() => { keysRef.current.right = false; }}
            onTouchStart={() => { keysRef.current.right = true; }}
            onTouchEnd={() => { keysRef.current.right = false; }}
            className="px-3 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-mono text-[#e6edf3] hover:bg-[#1f2737] active:bg-[#2a354b] whitespace-nowrap shrink-0"
          >
            Destra (D / →)
          </button>
        </div>
        <button
          type="button"
          onClick={triggerFire}
          className="px-4 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'TITLE' ? 'Inizia (Spazio)' : mode === 'GAMEOVER' ? 'Rigioca (Spazio)' : 'Fuoco (Spazio)'}
        </button>
      </div>
    </div>
  );
};
