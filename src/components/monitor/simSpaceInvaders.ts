import { C64_PALETTE } from '../../data/c64Catalog';
import { playSidPresetSfx } from '../../utils/sidAudio';
import {
  Bunker,
  Explosion,
  STARS,
  SimRenderContext,
  applyCrtAndPhosphorOverlay,
  createInitialBunkers,
  drawSprite24x21,
} from './monitorShared';

export interface GenericSimState {
  mode: 'TITLE' | 'PLAYING' | 'GAMEOVER';
  frame: number;
  playerX: number;
  playerY: number;
  bulletOn: boolean;
  bulletX: number;
  bulletY: number;
  bombOn: boolean;
  bombX: number;
  bombY: number;
  ufoOn: boolean;
  ufoX: number;
  ufoDir: number;
  swarmX: number;
  swarmDir: number;
  swarmY: number;
  wave: number;
  lives: number;
  score: number;
  hiScore: number;
  invulnFrames: number;
  bunkers: Bunker[];
  explosions: Explosion[];
  aliensAlive: boolean[][];
}

export function resetAliens(): boolean[][] {
  return [
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
    [true, true, true, true, true, true],
  ];
}

export function createInitialGenericState(hiScore = 300): GenericSimState {
  return {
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
    hiScore,
    invulnFrames: 0,
    bunkers: createInitialBunkers(),
    explosions: [],
    aliensAlive: resetAliens(),
  };
}

export function stepAndDrawSpaceInvadersOrGeneric(s: GenericSimState, sc: SimRenderContext): void {
  const {
    ctx,
    project,
    sprites,
    scrStrings,
    keys,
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
  } = sc;

  const erodeBunker = (px: number, py: number, radius = 1): boolean => {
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

  if (running) {
    s.frame++;
    s.explosions = s.explosions.filter((ex) => {
      ex.ttl--;
      return ex.ttl > 0;
    });

    if (s.mode === 'PLAYING') {
      if (s.invulnFrames > 0) s.invulnFrames--;
      if (keys.left) s.playerX = Math.max(26, s.playerX - 3.5);
      if (keys.right) s.playerX = Math.min(310, s.playerX + 3.5);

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
      drawSprite24x21(
        ctx,
        sprites[0],
        s.playerX,
        s.playerY,
        C64_PALETTE[sprites[0]?.defaultColor ?? 13]?.hex ?? '#94E089'
      );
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

  applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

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
}
