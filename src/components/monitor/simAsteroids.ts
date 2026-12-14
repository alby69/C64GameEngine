import { playSidPresetSfx } from '../../utils/sidAudio';
import {
  AST_RADII,
  AstBullet,
  AsteroidEntity,
  Explosion,
  PWX,
  PWY,
  STARS,
  SimRenderContext,
  TX32,
  TY32,
  applyCrtAndPhosphorOverlay,
  drawSprite24x21,
  nearToroidal,
  wrapX,
  wrapY,
} from './monitorShared';

export interface AstSimState {
  mode: 'TITLE' | 'PLAYING' | 'GAMEOVER';
  frame: number;
  sx: number;
  sy: number;
  svx: number;
  svy: number;
  sa: number;
  shipOn: boolean;
  inv: number;
  deadT: number;
  rotT: number;
  ufoOn: boolean;
  ux: number;
  uy: number;
  uvx: number;
  ut: number;
  ufire: number;
  lives: number;
  wave: number;
  score: number;
  hiScore: number;
  nextLife: number;
  beatT: number;
  beatN: number;
  clearT: number;
  overT: number;
  waveBannerT: number;
  asteroids: AsteroidEntity[];
  bullets: AstBullet[];
  explosions: Explosion[];
}

export function createInitialAstState(hiScore = 0): AstSimState {
  return {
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
    hiScore,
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
}

export function spawnAstWave(waveNum: number): AsteroidEntity[] {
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
}

export function stepAndDrawAsteroids(a: AstSimState, sc: SimRenderContext): void {
  const { ctx, sprites, keys, running, soundEnabled, crtEnabled, phosphor, borderHex, bgHex, setMode, setHudStats, onHardwareStateChange } = sc;

  const addAstScore = (pts: number) => {
    a.score += pts;
    if (a.score > a.hiScore) a.hiScore = a.score;
    if (a.score >= a.nextLife) {
      a.nextLife += 10000;
      if (a.lives < 9) a.lives += 1;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  };

  const killAstShip = () => {
    a.shipOn = false;
    a.explosions.push({ x: a.sx, y: a.sy, ttl: 16, maxTtl: 16, color: '#8B5429' });
    a.explosions.push({ x: wrapX(a.sx + 300), y: wrapY(a.sy - 200), ttl: 16, maxTtl: 16, color: '#BFCE72' });
    a.deadT = 110;
    if (a.lives > 0) a.lives -= 1;
    if (soundEnabled) playSidPresetSfx('explosion');
  };

  const hitAsteroid = (idx: number) => {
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
      const makeSpeed = () =>
        (6 + Math.floor(Math.random() * 10) + bonus) * (Math.random() < 0.5 ? -1 : 1);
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

  if (running) {
    a.frame += 1;
    a.explosions = a.explosions.filter((ex) => {
      ex.ttl -= 1;
      return ex.ttl > 0;
    });
    if (a.waveBannerT > 0) a.waveBannerT -= 1;

    if (a.mode === 'PLAYING') {
      if (a.shipOn) {
        if (keys.left || keys.right) {
          a.rotT += 1;
          if (a.rotT >= 2) {
            a.rotT = 0;
            if (keys.left) a.sa = (a.sa + 31) & 31;
            if (keys.right) a.sa = (a.sa + 1) & 31;
          }
        } else {
          a.rotT = 2;
        }

        if (keys.thrust) {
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
      } else if (a.deadT > 0) {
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

      for (const rock of a.asteroids) {
        rock.x = wrapX(rock.x + rock.vx);
        rock.y = wrapY(rock.y + rock.vy);
      }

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

      if (a.shipOn && a.asteroids.length > 0) {
        if (a.beatT > 0) {
          a.beatT -= 1;
        } else {
          if (soundEnabled) playSidPresetSfx((a.beatN & 1) === 0 ? 'beat_lo' : 'beat_hi');
          a.beatN += 1;
          a.beatT = Math.max(14, 55 - a.asteroids.length * 2);
        }
      }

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
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`PUNTI ${String(a.score).padStart(5, '0')}`, 26, 24);
    ctx.fillStyle = '#BFCE72';
    ctx.fillText(`REC ${String(a.hiScore).padStart(5, '0')}`, 144, 24);
    ctx.fillStyle = '#94E089';
    ctx.fillText(`NAVI ${a.lives}`, 266, 24);

    const toScreenX = (px: number) => 20 + Math.round(px / 64) - 12;
    const toScreenY = (py: number) => 20 + Math.round(py / 64) - 10;

    for (const rock of a.asteroids) {
      const blk = 32 + (3 - rock.size) * 2 + (rock.variant & 1);
      const col = rock.size === 1 ? '#BFCE72' : '#9F9F9F';
      drawSprite24x21(ctx, sprites[blk], toScreenX(rock.x), toScreenY(rock.y), col);
    }

    if (a.shipOn && (a.inv === 0 || (a.frame & 4) !== 0)) {
      const col = keys.thrust ? '#BFCE72' : '#FFFFFF';
      drawSprite24x21(ctx, sprites[a.sa], toScreenX(a.sx), toScreenY(a.sy), col);
    }

    if (a.ufoOn) {
      drawSprite24x21(ctx, sprites[38], toScreenX(a.ux), toScreenY(a.uy), '#55A049');
    }

    for (const b of a.bullets) {
      drawSprite24x21(ctx, sprites[39], toScreenX(b.x), toScreenY(b.y), b.fromUfo ? '#B86962' : '#BFCE72');
    }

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

  applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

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
}
