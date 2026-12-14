import { C64_PALETTE } from '../../data/c64Catalog';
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
} from '../../utils/frogPresets';
import { playSidPresetSfx } from '../../utils/sidAudio';
import {
  SimRenderContext,
  applyCrtAndPhosphorOverlay,
  drawSprite24x21,
} from './monitorShared';

export interface FrogSimState {
  mode: 'TITLE' | 'PLAYING' | 'DYING' | 'GAMEOVER';
  frame: number;
  titleT: number;
  titleX: number;
  fx: number;
  fu: number;
  face: number;
  best: number;
  hopt: number;
  hc: number;
  hvx: number;
  hvy: number;
  hsx: number;
  hsy: number;
  lives: number;
  level: number;
  score: number;
  hiScore: number;
  nextBonus: number;
  bays: boolean[];
  barn: number;
  tcnt: number;
  dv: number;
  sunk: boolean;
  curG: number;
  paused: boolean;
  msg: string;
  msgT: number;
  dieT: number;
  dieK: number;
  dieF: number;
  overT: number;
  newRec: boolean;
  xs: number[];
  off: number[];
  acc: number[];
  spd: number[];
}

export function createInitialFrogState(hiScore = 0): FrogSimState {
  return {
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
    hiScore,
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
}

export function initFrogLanes(f: FrogSimState, level: number): void {
  const m = Math.min(6, Math.max(0, level - 1));
  f.xs = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  f.off = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  f.acc = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  f.spd = FROG_BSPD.map((sp) => sp + (sp >> 2) * m);
}

export function respawnFrog(f: FrogSimState): void {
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
}

const FROG_LANE_U = [1, 2, 3, 4, 5, 7, 8, 9, 10];
const FROG_LANE_OF_U: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 7: 5, 8: 6, 9: 7, 10: 8 };
const FROG_LANE_ROWS = [3, 5, 7, 9, 11, 15, 17, 19, 21];

export function stepAndDrawFrog(f: FrogSimState, sc: SimRenderContext): void {
  const { ctx, sprites, keys, running, soundEnabled, crtEnabled, phosphor, borderHex, bgHex, setMode, setHudStats, onHardwareStateChange } = sc;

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
                initFrogLanes(f, f.level);
                f.msg = 'LIVELLO FINITO!';
                f.msgT = 75;
              }
              respawnFrog(f);
            } else {
              enterDying();
            }
          }
        }
      } else if (f.hc === 0) {
        let dir = -1;
        if (keys.up) dir = 0;
        else if (keys.down) dir = 1;
        else if (keys.left) dir = 2;
        else if (keys.right) dir = 3;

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

      f.tcnt += 1;
      if (f.tcnt >= 200) {
        f.tcnt = 0;
        if (f.barn > 0) {
          f.barn -= 1;
        } else if (f.mode === 'PLAYING') {
          enterDying();
        }
      }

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
            respawnFrog(f);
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

  ctx.fillStyle = borderHex;
  ctx.fillRect(0, 0, 360, 240);
  ctx.fillStyle = bgHex;
  ctx.fillRect(20, 20, 320, 200);

  const bg1Hex = C64_PALETTE[6].hex;
  const bg2Hex = C64_PALETTE[9].hex;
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

    for (let c = 0; c < 40; c++) {
      drawCell(79, 13, 20 + c * 8, 20 + 13 * 8);
      drawCell(111, 13, 20 + c * 8, 20 + 14 * 8);
      drawCell(79, 13, 20 + c * 8, 20 + 23 * 8);
      drawCell(111, 13, 20 + c * 8, 20 + 24 * 8);
    }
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

  applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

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
}
