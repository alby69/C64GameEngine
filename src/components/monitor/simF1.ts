import { C64_PALETTE } from '../../data/c64Catalog';
import {
  F1_CIRCUITS,
  F1_LAPS_OPTIONS,
  F1_ROAD_HW,
  F1_TEAMS,
} from '../../utils/f1Presets';
import { playSidPresetSfx } from '../../utils/sidAudio';
import {
  SimRenderContext,
  applyCrtAndPhosphorOverlay,
  drawSprite24x21,
} from './monitorShared';

export interface F1SimState {
  mode: 'TITLE' | 'MENU_CIRCUIT' | 'MENU_TEAM' | 'MENU_DRIVER' | 'RACE_COUNTDOWN' | 'RACE_ACTIVE' | 'GAMEOVER';
  frame: number;
  titleT: number;
  titleCarX: number;
  circuitId: number;
  teamId: number;
  driverId: number;
  lapsTotal: number;
  currentLap: number;
  lapDistance: number;
  totalDistance: number;
  speed: number;
  targetSpeed: number;
  boostEnergy: number;
  isBoosting: boolean;
  playerX: number;
  steerAngle: number;
  curveX: number;
  countdown: number;
  countdownTimer: number;
  raceTime: number;
  bestLapTime: number;
  lastLapTime: number;
  currentLapTimer: number;
  position: number;
  offroadTimer: number;
  opponents: { teamId: number; code: string; z: number; lane: number; speed: number }[];
  results: { pos: number; name: string; team: string; time: string; pts: number; isPlayer: boolean }[];
}

export function createInitialF1State(): F1SimState {
  return {
    mode: 'TITLE',
    frame: 0,
    titleT: 0,
    titleCarX: 30,
    circuitId: 14,
    teamId: 1,
    driverId: 0,
    lapsTotal: 3,
    currentLap: 1,
    lapDistance: 0,
    totalDistance: 0,
    speed: 0,
    targetSpeed: 0,
    boostEnergy: 99,
    isBoosting: false,
    playerX: 0,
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
    opponents: [],
    results: [],
  };
}

export function resetF1State(f: F1SimState, keepSelection = true): void {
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
}

export function startF1RaceState(
  f: F1SimState,
  soundEnabled: boolean,
  setMode: (mode: 'TITLE' | 'PLAYING' | 'GAMEOVER') => void
): void {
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
}

export function triggerF1Direction(
  f: F1SimState,
  dir: 'up' | 'down' | 'left' | 'right',
  soundEnabled: boolean
): void {
  if (dir === 'up') {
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
  } else if (dir === 'down') {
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
  } else if (dir === 'left') {
    if (f.mode === 'MENU_CIRCUIT') {
      const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
      f.lapsTotal = F1_LAPS_OPTIONS[(idx - 1 + F1_LAPS_OPTIONS.length) % F1_LAPS_OPTIONS.length];
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 10) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  } else if (dir === 'right') {
    if (f.mode === 'MENU_CIRCUIT') {
      const idx = F1_LAPS_OPTIONS.indexOf(f.lapsTotal);
      f.lapsTotal = F1_LAPS_OPTIONS[(idx + 1) % F1_LAPS_OPTIONS.length];
      if (soundEnabled) playSidPresetSfx('blip');
    } else if (f.mode === 'MENU_TEAM') {
      f.teamId = (f.teamId + 1) % F1_TEAMS.length;
      if (soundEnabled) playSidPresetSfx('blip');
    }
  }
}

export function stepAndDrawF1(f: F1SimState, sc: SimRenderContext): void {
  const { ctx, sprites, keys, running, soundEnabled, crtEnabled, phosphor, borderHex, bgHex, setMode, onHardwareStateChange } = sc;

  const circuit = F1_CIRCUITS[f.circuitId] || F1_CIRCUITS[0];
  const team = F1_TEAMS[f.teamId] || F1_TEAMS[0];
  const driverName = team.drivers[f.driverId] || team.drivers[0];

  const formatLapTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec * 100) % 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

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
      if (keys.left) {
        f.steerAngle = Math.max(-1, f.steerAngle - 0.14);
        f.playerX = Math.max(-1.18, f.playerX - 0.04 * (f.speed / 160 + 0.3));
      } else if (keys.right) {
        f.steerAngle = Math.min(1, f.steerAngle + 0.14);
        f.playerX = Math.min(1.18, f.playerX + 0.04 * (f.speed / 160 + 0.3));
      } else {
        f.steerAngle *= 0.82;
      }

      if (keys.up) {
        const maxSpd = keys.fire && f.boostEnergy > 0 ? 336 : 288;
        f.targetSpeed = maxSpd;
      } else if (keys.down) {
        f.targetSpeed = 0;
      } else {
        f.targetSpeed = 35;
      }

      if (keys.fire && f.boostEnergy > 0 && f.speed > 40) {
        f.isBoosting = true;
        f.boostEnergy = Math.max(0, f.boostEnergy - 0.38);
      } else {
        f.isBoosting = false;
        if (!keys.fire && f.boostEnergy < 99 && f.frame % 3 === 0) {
          f.boostEnergy = Math.min(99, f.boostEnergy + 0.18);
        }
      }

      if (f.speed < f.targetSpeed) {
        f.speed += f.isBoosting ? 2.8 : 1.35;
      } else if (f.speed > f.targetSpeed) {
        f.speed -= keys.down ? 3.4 : 1.6;
      }

      const isOffroad = Math.abs(f.playerX) > 0.88;
      if (isOffroad) {
        f.offroadTimer += 1;
        if (f.speed > 110) f.speed = Math.max(110, f.speed - 3.2);
      } else {
        f.offroadTimer = 0;
      }

      const curveSegments = circuit.curves.length > 0 ? circuit.curves : [0, 2, 0, -2];
      const lapLen = 22000;
      const segLen = lapLen / curveSegments.length;
      const segIdx = Math.floor((f.lapDistance % lapLen) / segLen) % curveSegments.length;
      const targetCurve = curveSegments[segIdx] || 0;
      f.curveX += (targetCurve - f.curveX) * 0.045;
      f.playerX -= f.curveX * 0.0034 * (f.speed / 160);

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

      let carsAhead = 0;
      for (let i = 0; i < f.opponents.length; i++) {
        const opp = f.opponents[i];
        opp.z -= (f.speed - opp.speed) * 0.045;
        if (opp.z < -45) {
          opp.z = 260 + Math.random() * 60;
          opp.lane = Math.random() * 1.4 - 0.7;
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

    ctx.fillStyle = '#352879';
    ctx.fillRect(20, 114, 320, 48);
    ctx.fillStyle = '#557142';
    ctx.fillRect(20, 142, 320, 20);
    ctx.fillStyle = '#505050';
    ctx.fillRect(20, 148, 320, 14);

    for (let kx = 20; kx < 340; kx += 16) {
      const kStripe = Math.floor((kx + f.frame * 2) / 16) % 2 === 0;
      ctx.fillStyle = kStripe ? '#883932' : '#FFFFFF';
      ctx.fillRect(kx, 146, 16, 2);
      ctx.fillRect(kx, 162, 16, 2);
    }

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

    ctx.fillStyle = '#0B0E14';
    ctx.fillRect(240, 68, 86, 78);
    ctx.strokeStyle = '#2A3347';
    ctx.strokeRect(240, 68, 86, 78);
    ctx.fillStyle = '#67B6BD';
    ctx.font = '7px "JetBrains Mono", monospace';
    ctx.fillText('PROFILO CURVE', 246, 72);
    ctx.font = 'bold 9px "JetBrains Mono", monospace';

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

    const d1Sel = f.driverId === 0;
    ctx.fillStyle = d1Sel ? '#1F293D' : '#161B26';
    ctx.fillRect(28, 86, 304, 32);
    ctx.strokeStyle = d1Sel ? '#79C0FF' : '#2A3347';
    ctx.strokeRect(28, 86, 304, 32);
    ctx.fillStyle = d1Sel ? '#BFCE72' : '#8B949E';
    ctx.fillText(`${d1Sel ? '►' : ' '} PILOTA 1: ${team.drivers[0]} [${team.driverCodes[0]}]`, 38, 96);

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
    const skyHex = C64_PALETTE[circuit.skyA]?.hex ?? '#6C5EB5';
    ctx.fillStyle = skyHex;
    ctx.fillRect(20, 38, 320, 34);

    if (circuit.isNight) {
      for (let st = 0; st < 20; st++) {
        const sx = 26 + ((st * 79 + f.frame * 2) % 308);
        const sy = 40 + ((st * 37) % 28);
        ctx.fillStyle = st % 2 === 0 ? '#FFFFFF' : '#70A4B2';
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    const hillHex = C64_PALETTE[circuit.hill1]?.hex ?? '#557142';
    ctx.fillStyle = hillHex;
    const hillShift = Math.floor((f.lapDistance * 0.05) % 40);
    for (let hx = 20 - hillShift; hx < 340; hx += 40) {
      ctx.beginPath();
      ctx.arc(hx + 20, 72, 22, Math.PI, 0, false);
      ctx.fill();
    }

    const sliceH = 9.8;
    for (let i = 0; i < 15; i++) {
      const sy = Math.round(72 + i * sliceH);
      const hw = F1_ROAD_HW[i] * 6.5;
      const curveOffset = f.curveX * (i * i * 0.22) - f.playerX * (i * 1.8);
      const roadCx = 180 + curveOffset;

      const stripe = Math.floor(f.lapDistance * 0.08 + (14 - i) * 1.5) % 2 === 0;
      const grassHex = stripe
        ? circuit.isNight
          ? '#162215'
          : '#557142'
        : circuit.isNight
        ? '#0E180D'
        : '#476037';
      const kerbHex = stripe ? '#883932' : '#FFFFFF';
      const asphaltHex = stripe ? '#505050' : '#454545';

      ctx.fillStyle = grassHex;
      ctx.fillRect(20, sy, Math.max(0, roadCx - hw - 6 - 20), Math.ceil(sliceH));
      ctx.fillRect(Math.min(340, roadCx + hw + 6), sy, Math.max(0, 340 - (roadCx + hw + 6)), Math.ceil(sliceH));

      ctx.fillStyle = kerbHex;
      ctx.fillRect(roadCx - hw - 6, sy, 6, Math.ceil(sliceH));
      ctx.fillRect(roadCx + hw, sy, 6, Math.ceil(sliceH));

      ctx.fillStyle = asphaltHex;
      ctx.fillRect(roadCx - hw, sy, hw * 2, Math.ceil(sliceH));

      if (stripe && i >= 3) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(roadCx - 1, sy, 2, Math.ceil(sliceH));
      }
    }

    const sortedOpps = [...f.opponents].sort((a, b) => b.z - a.z);
    for (const opp of sortedOpps) {
      if (opp.z >= 0 && opp.z <= 300) {
        const depthFactor = Math.max(0.05, Math.min(1, (300 - opp.z) / 300));
        const oppY = 72 + Math.pow(depthFactor, 1.8) * 110;
        const oppHW = (1 + depthFactor * 18) * 6.5;
        const oppCurve = f.curveX * (depthFactor * depthFactor * 45) - f.playerX * depthFactor * 25;
        const oppX = 180 + oppCurve + opp.lane * (oppHW * 0.65);

        const sprIdx =
          depthFactor < 0.2 ? 0 : depthFactor < 0.4 ? 1 : depthFactor < 0.65 ? 2 : depthFactor < 0.85 ? 3 : 4;
        const oppTeamColor = F1_TEAMS[opp.teamId]?.colorHex ?? '#FFFFFF';

        drawSprite24x21(ctx, sprites[sprIdx], oppX - 12, oppY - 10, oppTeamColor, depthFactor < 0.4 ? 0.7 : 1);

        if (depthFactor > 0.35) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 7px "JetBrains Mono", monospace';
          ctx.fillText(opp.code, oppX - 8, oppY - 14);
        }
      }
    }

    const carY = 184;
    const carX = 180 + f.playerX * 78 - 12;

    if (f.isBoosting) {
      const flameColor = f.frame % 2 === 0 ? '#BFCE72' : '#883932';
      ctx.fillStyle = flameColor;
      ctx.fillRect(carX + 4, carY + 20, 3, 6);
      ctx.fillRect(carX + 17, carY + 20, 3, 6);
    }

    drawSprite24x21(ctx, sprites[4] || sprites[0], carX, carY, team.colorHex, 1);

    if (Math.abs(f.playerX) > 0.88) {
      ctx.fillStyle = '#8B5429';
      ctx.fillRect(carX - 4, carY + 16, 3, 3);
      ctx.fillRect(carX + 25, carY + 16, 3, 3);
      ctx.fillStyle = '#B86962';
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.fillText('FUORI PISTA!', 138, 166);
    }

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
          ctx.fillStyle = '#94E089';
        } else if (pod < redCount) {
          ctx.fillStyle = '#883932';
        } else {
          ctx.fillStyle = '#2A3347';
        }
        ctx.fill();
      }

      ctx.fillStyle = f.countdown === 0 ? '#94E089' : '#BFCE72';
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.fillText(f.countdown === 0 ? 'VIA! GO!' : 'SEMAFORO...', 144, 72);
    }

    ctx.fillStyle = '#05070A';
    ctx.fillRect(20, 20, 320, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.fillText(
      `LAP ${String(f.currentLap).padStart(2, '0')}/${String(f.lapsTotal).padStart(2, '0')}  POS ${String(
        f.position
      ).padStart(2, '0')}/22  SPD ${String(Math.floor(f.speed)).padStart(3, '0')} MPH  BST ${String(
        Math.floor(f.boostEnergy)
      ).padStart(2, '0')}%`,
      24,
      24
    );
  } else if (f.mode === 'GAMEOVER') {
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

    ctx.fillStyle = '#79C0FF';
    ctx.fillText(`MIGLIOR GIRO : ${f.bestLapTime > 0 ? formatLapTime(f.bestLapTime) : '--:--.--'}`, 34, 180);
    ctx.fillStyle = '#BFCE72';
    ctx.fillText(`POSIZIONE FINALE: ${f.position}° SU 22`, 34, 192);

    if (Math.floor(f.frame / 20) % 2 === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText("PREMI SPAZIO PER UN'ALTRA CORSA", 68, 206);
    }
  }

  applyCrtAndPhosphorOverlay(ctx, crtEnabled, phosphor);

  if (onHardwareStateChange && f.frame % 3 === 0) {
    onHardwareStateChange({
      gameState:
        f.mode === 'RACE_ACTIVE' || f.mode === 'RACE_COUNTDOWN'
          ? 'PLAYING'
          : f.mode === 'GAMEOVER'
          ? 'GAMEOVER'
          : 'TITLE',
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
}
