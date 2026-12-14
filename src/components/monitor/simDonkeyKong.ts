import { C64_PALETTE } from '../../data/c64Catalog';
import {
  DK_GLYPH_BYTES,
  buildDkStage1AttrGrid,
  buildDkStage1VisualGrid,
  buildDkTitleGrid,
} from '../../utils/dkPresets';
import { playSidPresetSfx } from '../../utils/sidAudio';
import {
  SimRenderContext,
  applyCrtAndPhosphorOverlay,
  drawSprite24x21,
} from './monitorShared';

export interface DkEntity {
  kind: 'BARREL' | 'FIREBALL';
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: 'ROLL' | 'LADDER';
  timer: number;
}

export interface DkSimState {
  mode: 'TITLE' | 'PLAYING' | 'CLEAR' | 'DYING' | 'GAMEOVER';
  frame: number;
  px: number;
  py: number;
  vy: number;
  facing: number;
  pState: 'IDLE' | 'WALK' | 'CLIMB' | 'JUMP';
  animTmr: number;
  animFrm: number;
  score: number;
  hiScore: number;
  lives: number;
  level: number;
  bonus: number;
  bonusTmr: number;
  dkAnim: number;
  dkTmr: number;
  barrelCd: number;
  hammerTmr: number;
  ham1Avail: boolean;
  ham2Avail: boolean;
  jumpScored: boolean;
  clearTmr: number;
  dyingTmr: number;
  fireSpawned: number;
  entities: DkEntity[];
}

export function createInitialDkState(hiScore = 5000): DkSimState {
  return {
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
    hiScore,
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
}

export type DkTitleGrid = ReturnType<typeof buildDkTitleGrid>;
export type DkVisualGrid = ReturnType<typeof buildDkStage1VisualGrid>;
export type DkAttrGrid = ReturnType<typeof buildDkStage1AttrGrid>;

export function stepAndDrawDonkeyKong(
  d: DkSimState,
  sc: SimRenderContext,
  grids: { title: DkTitleGrid; visual: DkVisualGrid; attr: DkAttrGrid }
): void {
  const { ctx, sprites, keys, running, soundEnabled, crtEnabled, phosphor, borderHex, bgHex, setMode, setHudStats, onHardwareStateChange } = sc;

  const probeAttr = (vicX: number, vicY: number) => {
    const col = Math.max(0, Math.min(39, Math.floor((vicX - 24) / 8)));
    const row = Math.max(0, Math.min(24, Math.floor((vicY - 50) / 8)));
    return {
      attr: grids.attr[row]?.[col] ?? 0,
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
      const walkSpd = 2.0;
      const climbSpd = 1.8;

      const moveHoriz = () => {
        let moved = false;
        if (keys.left) {
          d.facing = 1;
          d.px = Math.max(28, d.px - walkSpd);
          moved = true;
        } else if (keys.right) {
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
        if (keys.up) {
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
        } else if (keys.down) {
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
        let climbed = false;
        if (keys.up) {
          const body = probeAttr(d.px + 12, d.py + 14);
          if (body.attr === 2) {
            d.px = body.centerX - 12;
            d.pState = 'CLIMB';
            climbed = true;
          }
        } else if (keys.down) {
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

      const nextEntities: DkEntity[] = [];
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
        } else if ((ent.timer & 1) === 0) {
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

        if (alive) {
          const dx = Math.abs(ent.x + 12 - (d.px + 12));
          const dy = Math.abs(ent.y + 10 - (d.py + 10));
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
            Math.abs(ent.y + 10 - (d.py + 24)) < 14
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
        d.mode = 'CLEAR';
        d.clearTmr = 75;
        addDkScore(d.bonus);
        if (soundEnabled) playSidPresetSfx('hyperspace');
      } else {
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
        const cell = grids.title[r][c];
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
    for (let r = 0; r < 25; r++) {
      for (let c = 0; c < 40; c++) {
        const cell = grids.visual[r][c];
        let ch = cell.charId;
        if (r === 19 && c === 3) {
          ch = (d.frame & 16) !== 0 ? 0x69 : 0x6a;
        }
        drawDkCell(ch, cell.color, 20 + c * 8, 20 + r * 8);
      }
    }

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

    const dkOrange = C64_PALETTE[8].hex;
    drawSprite24x21(ctx, sprites[d.dkAnim > 0 ? 16 : 12], 48, 34, dkOrange);
    drawSprite24x21(ctx, sprites[d.dkAnim > 0 ? 17 : 13], 72, 34, dkOrange);
    drawSprite24x21(ctx, sprites[14], 48, 55, dkOrange);
    drawSprite24x21(ctx, sprites[15], 72, 55, dkOrange);

    drawSprite24x21(ctx, sprites[18], 160, 31, C64_PALETTE[10].hex);

    if (d.ham1Avail) drawSprite24x21(ctx, sprites[21], 76, 84, C64_PALETTE[3].hex);
    if (d.ham2Avail) drawSprite24x21(ctx, sprites[21], 288, 116, C64_PALETTE[3].hex);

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
        const hx = upPose ? d.px - 4 : d.facing ? d.px - 18 : d.px + 10;
        const hy = upPose ? d.py - 44 : d.py - 30;
        drawSprite24x21(ctx, sprites[8], hx, hy, C64_PALETTE[7].hex);
      }
    }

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

  applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

  if (onHardwareStateChange && d.frame % 3 === 0) {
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
}
