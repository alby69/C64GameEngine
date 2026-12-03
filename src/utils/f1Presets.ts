import { F1_SCREENS_RAW } from '../data/c64Catalog';

export interface F1CircuitDef {
  id: number;
  name: string;
  country: string;
  km: string;
  skyA: number; // C64 color index (0-15)
  skyB: number;
  hill1: number;
  hill2: number;
  isNight: boolean;
  curves: number[];
}

export interface F1TeamDef {
  id: number;
  name: string;
  colorIdx: number;
  colorHex: string;
  drivers: [string, string];
  driverCodes: [string, string];
  pace: number;
}

export const F1_LAPS_OPTIONS = [1, 3, 5, 10, 20];

export const F1_ROAD_HW = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 15, 17, 19];

export const F1_CIRCUITS: F1CircuitDef[] = [
  { id: 0, name: 'MELBOURNE', country: 'AUSTRALIA', km: '5.3', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 2, 0, -3, 0, 1, 0, -2] },
  { id: 1, name: 'SHANGHAI', country: 'CINA', km: '5.4', skyA: 14, skyB: 3, hill1: 11, hill2: 12, isNight: false, curves: [0, 4, 2, 0, -2, 0, 3, 0] },
  { id: 2, name: 'SUZUKA', country: 'GIAPPONE', km: '5.8', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, -3, 3, -2, 2, 0, -4, 0] },
  { id: 3, name: 'SAKHIR', country: 'BAHREIN', km: '5.4', skyA: 6, skyB: 0, hill1: 8, hill2: 7, isNight: true, curves: [0, 3, 0, -2, 0, 2, -3, 0] },
  { id: 4, name: 'JEDDAH', country: 'ARABIA SAUDITA', km: '6.2', skyA: 6, skyB: 0, hill1: 6, hill2: 4, isNight: true, curves: [0, 2, -2, 3, -3, 2, -2, 0] },
  { id: 5, name: 'MIAMI', country: 'STATI UNITI', km: '5.4', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 2, 0, -3, 0, 3, -2, 0] },
  { id: 6, name: 'MONTREAL', country: 'CANADA', km: '4.4', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, -2, 2, 0, -3, 0, 4, 0] },
  { id: 7, name: 'MONACO', country: 'MONACO', km: '3.3', skyA: 14, skyB: 3, hill1: 11, hill2: 12, isNight: false, curves: [0, 3, -2, 4, -4, 3, -2, 0] },
  { id: 8, name: 'BARCELLONA', country: 'SPAGNA', km: '4.7', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 2, 3, 0, -2, 0, -3, 0] },
  { id: 9, name: 'SPIELBERG', country: 'AUSTRIA', km: '4.3', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 3, 0, -2, 0, 3, -3, 0] },
  { id: 10, name: 'SILVERSTONE', country: 'GRAN BRETAGNA', km: '5.9', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 2, 0, 3, -2, 0, -3, 0] },
  { id: 11, name: 'SPA', country: 'BELGIO', km: '7.0', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, -2, 3, 0, -3, 2, -2, 0] },
  { id: 12, name: 'BUDAPEST', country: 'UNGHERIA', km: '4.4', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 3, -3, 2, -2, 3, 0, 0] },
  { id: 13, name: 'ZANDVOORT', country: 'PAESI BASSI', km: '4.3', skyA: 14, skyB: 3, hill1: 7, hill2: 13, isNight: false, curves: [0, 3, 0, -3, 2, 0, -2, 0] },
  { id: 14, name: 'MONZA', country: 'ITALIA', km: '5.8', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, 2, 0, 1, 0, -2, 0, 3] },
  { id: 15, name: 'MADRID', country: 'SPAGNA', km: '5.5', skyA: 14, skyB: 3, hill1: 7, hill2: 8, isNight: false, curves: [0, 3, -2, 0, 2, -3, 0, 0] },
  { id: 16, name: 'BAKU', country: 'AZERBAIJAN', km: '6.0', skyA: 14, skyB: 3, hill1: 7, hill2: 8, isNight: false, curves: [0, -3, 2, -2, 3, 0, 0, 0] },
  { id: 17, name: 'SINGAPORE', country: 'SINGAPORE', km: '4.9', skyA: 6, skyB: 0, hill1: 0, hill2: 4, isNight: true, curves: [0, 3, -3, 2, -2, 3, -3, 0] },
  { id: 18, name: 'AUSTIN', country: 'STATI UNITI', km: '5.5', skyA: 14, skyB: 3, hill1: 7, hill2: 8, isNight: false, curves: [0, -3, 2, -2, 3, 0, -2, 0] },
  { id: 19, name: 'CITTA DEL MESSICO', country: 'MESSICO', km: '4.3', skyA: 14, skyB: 3, hill1: 7, hill2: 8, isNight: false, curves: [0, 2, -2, 0, 3, 0, -3, 0] },
  { id: 20, name: 'SAN PAOLO', country: 'BRASILE', km: '4.3', skyA: 14, skyB: 3, hill1: 5, hill2: 13, isNight: false, curves: [0, -3, 2, 0, -2, 3, 0, 0] },
  { id: 21, name: 'LAS VEGAS', country: 'STATI UNITI', km: '6.2', skyA: 6, skyB: 0, hill1: 0, hill2: 4, isNight: true, curves: [0, 2, 0, -2, 0, 3, -3, 0] },
  { id: 22, name: 'LUSAIL', country: 'QATAR', km: '5.4', skyA: 6, skyB: 0, hill1: 6, hill2: 4, isNight: true, curves: [0, 2, -2, 3, -2, 0, 2, 0] },
  { id: 23, name: 'ABU DHABI', country: 'EMIRATI ARABI', km: '5.3', skyA: 4, skyB: 6, hill1: 7, hill2: 8, isNight: true, curves: [0, 3, 0, -3, 2, -2, 0, 0] },
];

export const F1_TEAMS: F1TeamDef[] = [
  { id: 0, name: 'MERCEDES', colorIdx: 3, colorHex: '#70A4B2', drivers: ['RUSSELL', 'ANTONELLI'], driverCodes: ['RUS', 'ANT'], pace: 96 },
  { id: 1, name: 'FERRARI', colorIdx: 2, colorHex: '#883932', drivers: ['LECLERC', 'HAMILTON'], driverCodes: ['LEC', 'HAM'], pace: 95 },
  { id: 2, name: 'MCLAREN', colorIdx: 8, colorHex: '#8B5429', drivers: ['NORRIS', 'PIASTRI'], driverCodes: ['NOR', 'PIA'], pace: 97 },
  { id: 3, name: 'RED BULL', colorIdx: 6, colorHex: '#352879', drivers: ['VERSTAPPEN', 'HADJAR'], driverCodes: ['VER', 'HAD'], pace: 98 },
  { id: 4, name: 'WILLIAMS', colorIdx: 14, colorHex: '#6C5EB5', drivers: ['ALBON', 'SAINZ'], driverCodes: ['ALB', 'SAI'], pace: 89 },
  { id: 5, name: 'RACING BULLS', colorIdx: 1, colorHex: '#FFFFFF', drivers: ['LAWSON', 'LINDBLAD'], driverCodes: ['LAW', 'LIN'], pace: 88 },
  { id: 6, name: 'ALPINE', colorIdx: 4, colorHex: '#8F3D84', drivers: ['GASLY', 'COLAPINTO'], driverCodes: ['GAS', 'COL'], pace: 86 },
  { id: 7, name: 'AUDI', colorIdx: 10, colorHex: '#B86962', drivers: ['HULKENBERG', 'BORTOLETO'], driverCodes: ['HUL', 'BOR'], pace: 85 },
  { id: 8, name: 'HAAS', colorIdx: 15, colorHex: '#959595', drivers: ['BEARMAN', 'CAMARA'], driverCodes: ['BEA', 'CAM'], pace: 84 },
  { id: 9, name: 'ASTON MARTIN', colorIdx: 5, colorHex: '#557142', drivers: ['ALONSO', 'STROLL'], driverCodes: ['ALO', 'STR'], pace: 90 },
  { id: 10, name: 'CADILLAC', colorIdx: 11, colorHex: '#505050', drivers: ['PEREZ', 'BOTTAS'], driverCodes: ['PER', 'BOT'], pace: 83 },
];

function parseByteArrayFromAsm(source: string, label: string): number[] {
  const regex = new RegExp(`${label}:([\\s\\S]*?)(?=\\n[a-zA-Z_][a-zA-Z0-9_]*:|$)`);
  const match = source.match(regex);
  if (!match) return [];
  const nums: number[] = [];
  for (const line of match[1].split(/\r?\n/)) {
    const clean = line.split(';')[0].trim();
    if (!clean.startsWith('!byte')) continue;
    const parts = clean.slice(5).split(',');
    for (const p of parts) {
      const t = p.trim();
      if (!t) continue;
      const val = t.startsWith('$') ? parseInt(t.slice(1), 16) : parseInt(t, 10);
      if (!Number.isNaN(val)) nums.push(val & 0xff);
    }
  }
  return nums;
}

export function buildF1TitleGrid(): { charId: number; color: number }[][] {
  const chars = parseByteArrayFromAsm(F1_SCREENS_RAW, 'f1_title_chars');
  const colors = parseByteArrayFromAsm(F1_SCREENS_RAW, 'f1_title_colors');
  return Array.from({ length: 25 }, (_, r) =>
    Array.from({ length: 40 }, (_, c) => {
      const idx = r * 40 + c;
      return {
        charId: chars[idx] ?? 32,
        color: colors[idx] ?? 1,
      };
    })
  );
}

/**
 * Costruisce una mappa circuito 32x16 ispirata al tracciato F1 di Monza
 * (prato, asfalto scuro, cordoli rossi/bianchi, linea di partenza e chicane)
 * pronta per l'Editor Mappe dei Livelli.
 */
export function buildF1TrackMap(): {
  width: number;
  height: number;
  cells: number[][];
} {
  const width = 32;
  const height = 16;
  // 0 = Erba/Prato (#5), 1 = Asfalto (#11), 2 = Cordolo Rosso (#2), 3 = Traguardo Bianco (#1), 4 = Tribuna/Box (#12)
  const cells = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));

  const setTrack = (r: number, c: number, tile: number) => {
    if (r >= 0 && r < height && c >= 0 && c < width) cells[r][c] = tile;
  };

  // Rettilineo principale (righe 12-13)
  for (let c = 4; c <= 26; c++) {
    setTrack(12, c, 1);
    setTrack(13, c, 1);
    setTrack(14, c, c % 2 === 0 ? 2 : 3);
    if (c >= 10 && c <= 21) setTrack(11, c, 4);
  }
  // Traguardo
  setTrack(12, 14, 3);
  setTrack(13, 14, 3);

  // Prima Variante (destra alto -> curva 1)
  for (let c = 25; c <= 28; c++) {
    setTrack(10, c, 1);
    setTrack(11, c, 1);
  }
  for (let r = 4; r <= 10; r++) {
    setTrack(r, 27, 1);
    setTrack(r, 28, 1);
    setTrack(r, 29, r % 2 === 0 ? 2 : 3);
  }

  // Curva Grande & Rettilineo superiore (righe 2-3)
  for (let c = 12; c <= 28; c++) {
    setTrack(2, c, 1);
    setTrack(3, c, 1);
    setTrack(1, c, c % 2 === 0 ? 2 : 3);
  }

  // Lesmo / Variante Ascari (centro-sinistra)
  for (let r = 3; r <= 7; r++) {
    setTrack(r, 11, 1);
    setTrack(r, 12, 1);
  }
  for (let c = 4; c <= 11; c++) {
    setTrack(6, c, 1);
    setTrack(7, c, 1);
  }

  // Parabolica verso il rettilineo finale
  for (let r = 7; r <= 13; r++) {
    setTrack(r, 4, 1);
    setTrack(r, 5, 1);
    setTrack(r, 3, r % 2 === 0 ? 2 : 3);
  }

  return { width, height, cells };
}
