import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { C64_PALETTE, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import { ParsedSprite, parseSpritesFromAsm } from '../utils/c64Utils';
import { playSidPresetSfx } from '../utils/sidAudio';

export interface LiveHardwareState {
  gameState: 'TITLE' | 'PLAYING';
  rasterLine: number;
  playerX: number;
  playerY: number;
  bulletOn: boolean;
  bulletX: number;
  bulletY: number;
  score: number;
  frame: number;
}

interface C64MonitorProps {
  project: GameProject;
  onHardwareStateChange?: (state: LiveHardwareState) => void;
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

export const C64Monitor: React.FC<C64MonitorProps> = ({ project, onHardwareStateChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mode, setMode] = useState<'TITLE' | 'PLAYING'>('TITLE');

  const keysRef = useRef<{ left: boolean; right: boolean; fire: boolean }>({
    left: false,
    right: false,
    fire: false,
  });

  const simRef = useRef({
    mode: 'TITLE' as 'TITLE' | 'PLAYING',
    frame: 0,
    playerX: 160,
    playerY: 168,
    bulletOn: false,
    bulletX: 0,
    bulletY: 0,
    swarmX: 48,
    swarmDir: 1,
    swarmY: 42,
    score: 0,
    aliensAlive: [
      [true, true, true, true, true, true],
      [true, true, true, true, true, true],
      [true, true, true, true, true, true],
    ],
  });

  const resetSimulation = () => {
    simRef.current = {
      mode: 'TITLE',
      frame: 0,
      playerX: 160,
      playerY: 168,
      bulletOn: false,
      bulletX: 0,
      bulletY: 0,
      swarmX: 48,
      swarmDir: 1,
      swarmY: 42,
      score: 0,
      aliensAlive: [
        [true, true, true, true, true, true],
        [true, true, true, true, true, true],
        [true, true, true, true, true, true],
      ],
    };
    setMode('TITLE');
    setRunning(true);
  };

  useEffect(() => {
    resetSimulation();
  }, [project.id]);

  const triggerFire = () => {
    const s = simRef.current;
    if (s.mode === 'TITLE') {
      if (project.usesSprites || project.slug === 'space-invaders') {
        s.mode = 'PLAYING';
        setMode('PLAYING');
        if (soundEnabled && project.usesSid) {
          playSidPresetSfx('blip');
        }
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

    const renderFrame = (now: number) => {
      animId = requestAnimationFrame(renderFrame);
      if (now - lastTick < 33) return; // ~30fps step
      lastTick = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = simRef.current;
      if (running) {
        s.frame++;
        if (s.mode === 'PLAYING') {
          if (keysRef.current.left) s.playerX = Math.max(24, s.playerX - 3);
          if (keysRef.current.right) s.playerX = Math.min(296, s.playerX + 3);

          if (s.bulletOn) {
            s.bulletY -= 6;
            if (s.bulletY < 20) {
              s.bulletOn = false;
            } else if (project.slug === 'space-invaders') {
              // Collision check against swarm
              for (let r = 0; r < 3; r++) {
                for (let c = 0; c < 6; c++) {
                  if (!s.aliensAlive[r][c]) continue;
                  const ax = s.swarmX + c * 32;
                  const ay = s.swarmY + r * 22;
                  if (
                    s.bulletX + 12 >= ax + 4 &&
                    s.bulletX + 12 <= ax + 20 &&
                    s.bulletY >= ay &&
                    s.bulletY <= ay + 14
                  ) {
                    s.aliensAlive[r][c] = false;
                    s.bulletOn = false;
                    s.score += (3 - r) * 10;
                    if (soundEnabled && project.usesSid) {
                      playSidPresetSfx('explosion');
                    }
                  }
                }
              }
            }
          }

          if (project.slug === 'space-invaders' && s.frame % 2 === 0) {
            s.swarmX += s.swarmDir * 1.5;
            if (s.swarmX > 118 || s.swarmX < 28) {
              s.swarmDir *= -1;
              s.swarmY += 6;
              if (s.swarmY > 120) {
                s.swarmY = 42;
              }
            }
          }
        }
      }

      // Draw C64 border (360x240) & inner screen (320x200)
      ctx.fillStyle = borderHex;
      ctx.fillRect(0, 0, 360, 240);
      ctx.fillStyle = bgHex;
      ctx.fillRect(20, 20, 320, 200);

      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'top';

      if (project.slug === 'space-invaders') {
        if (s.mode === 'TITLE') {
          ctx.fillStyle = '#67B6BD';
          ctx.fillText('COMMODORE 64 SPACE INVADERS', 66, 52);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('= 30 PTS', 155, 84);
          ctx.fillText('= 20 PTS', 155, 106);
          ctx.fillText('= 10 PTS', 155, 128);
          drawSprite24x21(ctx, sprites[1], 120, 80, '#67B6BD');
          drawSprite24x21(ctx, sprites[3], 120, 102, '#BFCE72');
          drawSprite24x21(ctx, sprites[5], 120, 124, '#B86962');
          if (Math.floor(s.frame / 15) % 2 === 0) {
            ctx.fillStyle = '#94E089';
            ctx.fillText('PRESS FIRE OR SPACE TO START', 64, 168);
          }
        } else {
          // HUD
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`SCORE ${String(s.score).padStart(4, '0')}`, 28, 26);
          ctx.fillText('HI 0300', 148, 26);
          ctx.fillStyle = '#94E089';
          ctx.fillText('LIVES 3', 274, 26);

          const animAlt = Math.floor(s.frame / 12) % 2 === 1;
          for (let r = 0; r < 3; r++) {
            const sprIdx = r === 0 ? (animAlt ? 2 : 1) : r === 1 ? (animAlt ? 4 : 3) : animAlt ? 6 : 5;
            const colHex = r === 0 ? '#67B6BD' : r === 1 ? '#BFCE72' : '#B86962';
            for (let c = 0; c < 6; c++) {
              if (!s.aliensAlive[r][c]) continue;
              drawSprite24x21(ctx, sprites[sprIdx], s.swarmX + c * 32, s.swarmY + r * 22, colHex);
            }
          }

          drawSprite24x21(ctx, sprites[0], s.playerX, s.playerY, '#94E089');
          if (s.bulletOn) {
            drawSprite24x21(ctx, sprites[9], s.bulletX, s.bulletY, '#FFFFFF');
          }
        }
      } else {
        // Generic / Hello / Wizard project preview
        const l1 = scrStrings[0] || project.titleLine1 || project.title.toUpperCase();
        const l2 = scrStrings[1] || project.titleLine2 || 'PRONTO CON C64 GAME ENGINE';

        if (s.mode === 'TITLE' || !project.usesSprites) {
          ctx.fillStyle = textHex;
          ctx.fillText(l1.slice(0, 36), 32, 68);
          ctx.fillText(l2.slice(0, 36), 32, 92);
          if (project.usesSprites && Math.floor(s.frame / 15) % 2 === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('PREMI SPAZIO / FIRE PER TESTARE', 52, 148);
          }
        } else {
          ctx.fillStyle = textHex;
          ctx.fillText(l1.slice(0, 30), 28, 26);
          drawSprite24x21(ctx, sprites[0], s.playerX, s.playerY, '#94E089');
          if (s.bulletOn) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(s.bulletX + 11, s.bulletY, 2, 8);
          }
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
          frame: s.frame,
        });
      }
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [project, running, soundEnabled]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#8b949e]">
          Monitor VIC-II (PAL 320x200) · {mode === 'TITLE' ? 'Schermata Titolo' : 'In Esecuzione'}
        </span>
        <div className="flex items-center gap-1.5">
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#e6edf3] hover:border-[#445373] transition-colors whitespace-nowrap shrink-0"
          >
            {running ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {running ? 'Pausa' : 'Riprendi'}
          </button>
          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#e6edf3] hover:border-[#445373] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[#2a3347] bg-[#070a0f] p-2 flex justify-center">
        <canvas
          ref={canvasRef}
          width={360}
          height={240}
          className="w-full max-w-[360px] aspect-[3/2] rounded border border-[#1d2536]"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>

      {/* Controlli touch / mouse per il Joystick virtuale */}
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
            Sinistra (A)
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
            Destra (D)
          </button>
        </div>
        <button
          type="button"
          onClick={triggerFire}
          className="px-3.5 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          Fire / Spazio
        </button>
      </div>
    </div>
  );
};
