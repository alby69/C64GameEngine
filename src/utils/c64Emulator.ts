import { C64_PALETTE } from '../core/c64Types';

export interface C64InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  keys: Set<string>;
}

export interface HardwareSpriteInfo {
  slot: number;
  enabled: boolean;
  x: number; // VIC-II 9-bit X (0..511)
  y: number; // VIC-II Y (0..255)
  canvasX: number; // Coordinata su canvas 360x240 (playfield inizia a +20,+20)
  canvasY: number;
  width: number; // 24 o 48
  height: number; // 21 o 42
  color: number;
  pointerBlock: number;
  multicolor: boolean;
}

export interface EmulatorSnapshot {
  pc: number;
  a: number;
  x: number;
  y: number;
  sp: number;
  p: number;
  cycles: number;
  rasterLine: number;
  vicBorder: number;
  vicBg: number;
  sprEnable: number;
  halted: boolean;
  illegalOpcode: number | null;
}

// Font C64 Screen Codes 0..63 compact 8x8 (row-major 8 byte)
// Copre @ A-Z [ £ ] ^ _ SPACE ! " # $ % & ' ( ) * + , - . / 0-9 : ; < = > ?
const ROM_GLYPHS: Record<number, number[]> = {
  0: [0x3c, 0x66, 0x6e, 0x6e, 0x60, 0x62, 0x3c, 0x00], // @
  1: [0x18, 0x3c, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00], // A
  2: [0x7c, 0x66, 0x66, 0x7c, 0x66, 0x66, 0x7c, 0x00], // B
  3: [0x3c, 0x66, 0x60, 0x60, 0x60, 0x66, 0x3c, 0x00], // C
  4: [0x78, 0x6c, 0x66, 0x66, 0x66, 0x6c, 0x78, 0x00], // D
  5: [0x7e, 0x60, 0x60, 0x78, 0x60, 0x60, 0x7e, 0x00], // E
  6: [0x7e, 0x60, 0x60, 0x78, 0x60, 0x60, 0x60, 0x00], // F
  7: [0x3c, 0x66, 0x60, 0x6e, 0x66, 0x66, 0x3e, 0x00], // G
  8: [0x66, 0x66, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00], // H
  9: [0x3c, 0x18, 0x18, 0x18, 0x18, 0x18, 0x3c, 0x00], // I
  10: [0x1e, 0x0c, 0x0c, 0x0c, 0x6c, 0x6c, 0x38, 0x00], // J
  11: [0x66, 0x6c, 0x78, 0x70, 0x78, 0x6c, 0x66, 0x00], // K
  12: [0x60, 0x60, 0x60, 0x60, 0x60, 0x60, 0x7e, 0x00], // L
  13: [0x63, 0x77, 0x7f, 0x6b, 0x63, 0x63, 0x63, 0x00], // M
  14: [0x66, 0x76, 0x7e, 0x7e, 0x6e, 0x66, 0x66, 0x00], // N
  15: [0x3c, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00], // O
  16: [0x7c, 0x66, 0x66, 0x7c, 0x60, 0x60, 0x60, 0x00], // P
  17: [0x3c, 0x66, 0x66, 0x66, 0x6a, 0x6c, 0x36, 0x00], // Q
  18: [0x7c, 0x66, 0x66, 0x7c, 0x6c, 0x66, 0x66, 0x00], // R
  19: [0x3c, 0x66, 0x60, 0x3c, 0x06, 0x66, 0x3c, 0x00], // S
  20: [0x7e, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x00], // T
  21: [0x66, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00], // U
  22: [0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x18, 0x00], // V
  23: [0x63, 0x63, 0x63, 0x6b, 0x7f, 0x77, 0x63, 0x00], // W
  24: [0x66, 0x66, 0x3c, 0x18, 0x3c, 0x66, 0x66, 0x00], // X
  25: [0x66, 0x66, 0x66, 0x3c, 0x18, 0x18, 0x18, 0x00], // Y
  26: [0x7e, 0x06, 0x0c, 0x18, 0x30, 0x60, 0x7e, 0x00], // Z
  27: [0x3c, 0x30, 0x30, 0x30, 0x30, 0x30, 0x3c, 0x00], // [
  29: [0x3c, 0x0c, 0x0c, 0x0c, 0x0c, 0x0c, 0x3c, 0x00], // ]
  32: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // SPACE
  33: [0x18, 0x18, 0x18, 0x18, 0x18, 0x00, 0x18, 0x00], // !
  34: [0x66, 0x66, 0x24, 0x00, 0x00, 0x00, 0x00, 0x00], // "
  35: [0x24, 0x7e, 0x24, 0x24, 0x7e, 0x24, 0x00, 0x00], // #
  36: [0x18, 0x3e, 0x60, 0x3c, 0x06, 0x7c, 0x18, 0x00], // $
  37: [0x62, 0x64, 0x08, 0x10, 0x26, 0x46, 0x00, 0x00], // %
  38: [0x38, 0x4c, 0x38, 0x6c, 0x66, 0x3b, 0x00, 0x00], // &
  39: [0x18, 0x18, 0x30, 0x00, 0x00, 0x00, 0x00, 0x00], // '
  40: [0x0c, 0x18, 0x30, 0x30, 0x30, 0x18, 0x0c, 0x00], // (
  41: [0x30, 0x18, 0x0c, 0x0c, 0x0c, 0x18, 0x30, 0x00], // )
  42: [0x00, 0x66, 0x3c, 0xff, 0x3c, 0x66, 0x00, 0x00], // *
  43: [0x00, 0x18, 0x18, 0x7e, 0x18, 0x18, 0x00, 0x00], // +
  44: [0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x30], // ,
  45: [0x00, 0x00, 0x00, 0x7e, 0x00, 0x00, 0x00, 0x00], // -
  46: [0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x00], // .
  47: [0x00, 0x06, 0x0c, 0x18, 0x30, 0x60, 0x00, 0x00], // /
  48: [0x3c, 0x66, 0x6e, 0x76, 0x66, 0x66, 0x3c, 0x00], // 0
  49: [0x18, 0x38, 0x18, 0x18, 0x18, 0x18, 0x7e, 0x00], // 1
  50: [0x3c, 0x66, 0x06, 0x1c, 0x30, 0x60, 0x7e, 0x00], // 2
  51: [0x3c, 0x66, 0x06, 0x1c, 0x06, 0x66, 0x3c, 0x00], // 3
  52: [0x06, 0x0e, 0x1e, 0x66, 0x7f, 0x06, 0x06, 0x00], // 4
  53: [0x7e, 0x60, 0x7c, 0x06, 0x06, 0x66, 0x3c, 0x00], // 5
  54: [0x3c, 0x60, 0x7c, 0x66, 0x66, 0x66, 0x3c, 0x00], // 6
  55: [0x7e, 0x66, 0x0c, 0x18, 0x18, 0x18, 0x18, 0x00], // 7
  56: [0x3c, 0x66, 0x66, 0x3c, 0x66, 0x66, 0x3c, 0x00], // 8
  57: [0x3c, 0x66, 0x66, 0x3e, 0x06, 0x66, 0x3c, 0x00], // 9
  58: [0x00, 0x18, 0x18, 0x00, 0x18, 0x18, 0x00, 0x00], // :
  59: [0x00, 0x18, 0x18, 0x00, 0x18, 0x18, 0x30, 0x00], // ;
  60: [0x0c, 0x18, 0x30, 0x60, 0x30, 0x18, 0x0c, 0x00], // <
  61: [0x00, 0x00, 0x7e, 0x00, 0x7e, 0x00, 0x00, 0x00], // =
  62: [0x30, 0x18, 0x0c, 0x06, 0x0c, 0x18, 0x30, 0x00], // >
  63: [0x3c, 0x66, 0x0c, 0x18, 0x18, 0x00, 0x18, 0x00], // ?
  96: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // Shifted space
  102: [0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa], // Checker
  160: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], // Block
};

const C64_RGB = C64_PALETTE.map((c) => [
  parseInt(c.hex.slice(1, 3), 16),
  parseInt(c.hex.slice(3, 5), 16),
  parseInt(c.hex.slice(5, 7), 16),
]);

// Mappa matrice tastiera C64 (riga, colonna) per CIA1 $DC00/$DC01
const KBD_MATRIX_MAP: Record<string, [number, number]> = {
  KeyQ: [1, 0],
  KeyW: [1, 1],
  KeyE: [1, 2],
  KeyR: [1, 3],
  KeyT: [1, 4],
  KeyY: [1, 5],
  KeyU: [1, 6],
  KeyI: [1, 7],
  KeyA: [2, 0],
  KeyS: [2, 1],
  KeyD: [2, 2],
  KeyF: [2, 3],
  KeyG: [2, 4],
  KeyH: [2, 5],
  KeyJ: [2, 6],
  KeyK: [2, 7],
  KeyZ: [3, 0],
  KeyX: [3, 1],
  KeyC: [3, 2],
  KeyV: [3, 3],
  KeyB: [3, 4],
  KeyN: [3, 5],
  KeyM: [3, 6],
  Space: [4, 2],
  Enter: [4, 3],
  ArrowDown: [4, 0],
  ArrowUp: [5, 0],
  ArrowRight: [0, 2],
  ArrowLeft: [0, 0],
  Digit1: [0, 0],
  Digit2: [0, 1],
  Digit3: [0, 2],
  Digit4: [0, 3],
};

export function parseBasicSysEntry(prgBytes: Uint8Array): number {
  if (prgBytes.length < 3) return 0x080d;
  const loadAddr = prgBytes[0] | (prgBytes[1] << 8);
  // Stub BASIC standard a $0801: 2 byte next-line + 2 byte numero riga + $9E (SYS) + cifre ASCII
  if (loadAddr === 0x0801 && prgBytes.length >= 11 && prgBytes[2 + 4] === 0x9e) {
    let digits = '';
    for (let i = 2 + 5; i < Math.min(prgBytes.length, 2 + 16); i++) {
      const b = prgBytes[i];
      if (b === 0) break;
      if (b >= 0x30 && b <= 0x39) {
        digits += String.fromCharCode(b);
      } else if (digits.length > 0) {
        break;
      }
    }
    if (digits.length > 0) {
      return parseInt(digits, 10) & 0xffff;
    }
  }
  return loadAddr;
}

/**
 * Emulatore 6502 + VIC-II + CIA1 compatto ed esatto per eseguire nel browser
 * i veri file .PRG generati da ACME / C64GameEngine.
 */
export class C64Emulator {
  public mem = new Uint8Array(65536);
  public a = 0;
  public x = 0;
  public y = 0;
  public sp = 0xfd;
  public p = 0x24; // I=1, unused=1
  public pc = 0x0810;
  public totalCycles = 0;
  public halted = false;
  public illegalOpcode: number | null = null;

  private rasterLine = 0;
  private rasterCompare = 0;
  private frameCycles = 0;
  private sprCollLatch = 0;
  private bgCollLatch = 0;
  private ciaPortAWrite = 0xff;
  private ciaDdrA = 0xff;
  private ciaDdrB = 0x00;

  private input: C64InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    fire: false,
    keys: new Set<string>(),
  };

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.mem.fill(0);
    this.a = 0;
    this.x = 0;
    this.y = 0;
    this.sp = 0xfd;
    this.p = 0x24;
    this.pc = 0x0810;
    this.totalCycles = 0;
    this.rasterLine = 0;
    this.rasterCompare = 0;
    this.frameCycles = 0;
    this.sprCollLatch = 0;
    this.bgCollLatch = 0;
    this.halted = false;
    this.illegalOpcode = null;

    // Registro configurazione RAM C64 ($01) e VIC defaults
    this.mem[0x0001] = 0x37;
    this.mem[0xd011] = 0x1b;
    this.mem[0xd016] = 0x08;
    this.mem[0xd018] = 0x15;
    this.mem[0xd020] = 0x0e;
    this.mem[0xd021] = 0x06;

    // Stub KERNAL/IRQ minimali per compatibilita con $0314
    // $FF48: JMP ($0314)
    const irqEntry = [0x6c, 0x14, 0x03];
    irqEntry.forEach((b, i) => (this.mem[0xff48 + i] = b));
    this.mem[0xfffe] = 0x48;
    this.mem[0xffff] = 0xff;

    // $EA31 (ROM default ISR): PLA; TAY; PLA; TAX; PLA; RTI
    const ea31 = [0x68, 0xa8, 0x68, 0xaa, 0x68, 0x40];
    ea31.forEach((b, i) => (this.mem[0xea31 + i] = b));
    // $EA81: PLA; TAY; PLA; TAX; PLA; RTI
    ea31.forEach((b, i) => (this.mem[0xea81 + i] = b));

    this.mem[0x0314] = 0x31;
    this.mem[0x0315] = 0xea;

    // Trap halt ($FFF0: JMP $FFF0)
    this.mem[0xfff0] = 0x4c;
    this.mem[0xfff1] = 0xf0;
    this.mem[0xfff2] = 0xff;
  }

  public loadPrg(prgBytes: Uint8Array): void {
    this.reset();
    if (prgBytes.length < 3) return;
    const loadAddr = prgBytes[0] | (prgBytes[1] << 8);
    for (let i = 2; i < prgBytes.length && loadAddr + (i - 2) < 65536; i++) {
      this.mem[loadAddr + (i - 2)] = prgBytes[i];
    }

    this.pc = parseBasicSysEntry(prgBytes);

    // Push return trap $FFEF (RTS poppa +1 -> $FFF0)
    this.push(0xff);
    this.push(0xef);
  }

  public setInputState(state: C64InputState): void {
    this.input = state;
  }

  public getSnapshot(): EmulatorSnapshot {
    return {
      pc: this.pc,
      a: this.a,
      x: this.x,
      y: this.y,
      sp: this.sp,
      p: this.p,
      cycles: this.totalCycles,
      rasterLine: this.rasterLine,
      vicBorder: this.mem[0xd020] & 0x0f,
      vicBg: this.mem[0xd021] & 0x0f,
      sprEnable: this.mem[0xd015],
      halted: this.halted,
      illegalOpcode: this.illegalOpcode,
    };
  }

  public getHardwareSprites(): HardwareSpriteInfo[] {
    const enabledMask = this.mem[0xd015];
    const msbMask = this.mem[0xd010];
    const mcMask = this.mem[0xd01c];
    const expXMask = this.mem[0xd01d];
    const expYMask = this.mem[0xd017];
    const sprites: HardwareSpriteInfo[] = [];

    for (let s = 0; s < 8; s++) {
      const bit = 1 << s;
      const enabled = (enabledMask & bit) !== 0;
      const x = this.mem[0xd000 + s * 2] | ((msbMask & bit) !== 0 ? 0x100 : 0);
      const y = this.mem[0xd001 + s * 2];
      const expX = (expXMask & bit) !== 0;
      const expY = (expYMask & bit) !== 0;
      const width = expX ? 48 : 24;
      const height = expY ? 42 : 21;
      sprites.push({
        slot: s,
        enabled,
        x,
        y,
        canvasX: 20 + (x - 24),
        canvasY: 20 + (y - 50),
        width,
        height,
        color: this.mem[0xd027 + s] & 0x0f,
        pointerBlock: this.mem[0x07f8 + s],
        multicolor: (mcMask & bit) !== 0,
      });
    }
    return sprites;
  }

  private getJoystickBits(): number {
    let bits = 0x1f;
    if (this.input.up || this.input.keys.has('ArrowUp') || this.input.keys.has('KeyW')) bits &= ~0x01;
    if (this.input.down || this.input.keys.has('ArrowDown') || this.input.keys.has('KeyS')) bits &= ~0x02;
    if (this.input.left || this.input.keys.has('ArrowLeft') || this.input.keys.has('KeyA')) bits &= ~0x04;
    if (this.input.right || this.input.keys.has('ArrowRight') || this.input.keys.has('KeyD')) bits &= ~0x08;
    if (this.input.fire || this.input.keys.has('Space')) bits &= ~0x10;
    return bits | 0xe0;
  }

  private getKeyboardColByte(rowMask: number): number {
    let col = 0xff;
    this.input.keys.forEach((code) => {
      const rc = KBD_MATRIX_MAP[code];
      if (!rc) return;
      const [row, colIdx] = rc;
      if ((rowMask & (1 << row)) === 0) {
        col &= ~(1 << colIdx);
      }
    });
    if (this.input.fire) {
      if ((rowMask & (1 << 4)) === 0) col &= ~(1 << 2); // Space virtuale
    }
    return col & 0xff;
  }

  private readMem(addr: number): number {
    const a = addr & 0xffff;
    if (a === 0xd012) {
      return this.rasterLine & 0xff;
    }
    if (a === 0xd011) {
      return (this.mem[0xd011] & 0x7f) | ((this.rasterLine & 0x100) >> 1);
    }
    if (a === 0xd01e) {
      const v = this.sprCollLatch;
      this.sprCollLatch = 0;
      return v;
    }
    if (a === 0xd01f) {
      const v = this.bgCollLatch;
      this.bgCollLatch = 0;
      return v;
    }
    if (a === 0xdc00) {
      return this.getJoystickBits();
    }
    if (a === 0xdc01) {
      if (this.ciaDdrB === 0xff) {
        return this.getJoystickBits();
      }
      if (this.ciaPortAWrite !== 0xff && this.ciaDdrA === 0xff) {
        return this.getKeyboardColByte(this.ciaPortAWrite);
      }
      return 0xff;
    }
    return this.mem[a];
  }

  private writeMem(addr: number, val: number): void {
    const a = addr & 0xffff;
    const v = val & 0xff;
    if (a === 0xd012) {
      this.rasterCompare = v;
      return;
    }
    if (a === 0xd019) {
      // Scrittura a 1 azzera i flag IRQ del VIC-II
      this.mem[0xd019] = this.mem[0xd019] & ~v;
      return;
    }
    if (a === 0xdc00) {
      this.ciaPortAWrite = v;
    } else if (a === 0xdc02) {
      this.ciaDdrA = v;
    } else if (a === 0xdc03) {
      this.ciaDdrB = v;
    }
    this.mem[a] = v;
  }

  private read16(addr: number): number {
    return this.readMem(addr) | (this.readMem((addr + 1) & 0xffff) << 8);
  }

  private push(v: number): void {
    this.mem[0x0100 + this.sp] = v & 0xff;
    this.sp = (this.sp - 1) & 0xff;
  }

  private pop(): number {
    this.sp = (this.sp + 1) & 0xff;
    return this.mem[0x0100 + this.sp];
  }

  private setZN(v: number): number {
    const byte = v & 0xff;
    this.p = (this.p & ~0x82) | (byte === 0 ? 0x02 : 0) | (byte & 0x80);
    return byte;
  }

  private setFlag(mask: number, cond: boolean): void {
    if (cond) this.p |= mask;
    else this.p &= ~mask;
  }

  private adc(val: number): void {
    const carry = this.p & 0x01;
    if (this.p & 0x08) {
      // Modalita decimale BCD (6502)
      let lo = (this.a & 0x0f) + (val & 0x0f) + carry;
      if (lo > 9) lo += 6;
      let hi = (this.a >> 4) + (val >> 4) + (lo > 0x0f ? 1 : 0);
      this.setFlag(0x01, hi > 9);
      if (hi > 9) hi += 6;
      const res = ((hi & 0x0f) << 4) | (lo & 0x0f);
      this.setFlag(0x40, ((~(this.a ^ val) & (this.a ^ res)) & 0x80) !== 0);
      this.a = this.setZN(res);
    } else {
      const sum = this.a + val + carry;
      this.setFlag(0x01, sum > 0xff);
      this.setFlag(0x40, ((~(this.a ^ val) & (this.a ^ sum)) & 0x80) !== 0);
      this.a = this.setZN(sum);
    }
  }

  private sbc(val: number): void {
    const borrow = 1 - (this.p & 0x01);
    if (this.p & 0x08) {
      let lo = (this.a & 0x0f) - (val & 0x0f) - borrow;
      if (lo < 0) lo = ((lo - 6) & 0x0f) - 0x10;
      let hi = (this.a >> 4) - (val >> 4) + (lo < 0 ? -1 : 0);
      const cOut = hi >= 0;
      if (hi < 0) hi -= 6;
      const res = ((hi & 0x0f) << 4) | (lo & 0x0f);
      this.setFlag(0x01, cOut);
      this.setFlag(0x40, (((this.a ^ val) & (this.a ^ res)) & 0x80) !== 0);
      this.a = this.setZN(res);
    } else {
      const diff = this.a - val - borrow;
      this.setFlag(0x01, diff >= 0);
      this.setFlag(0x40, (((this.a ^ val) & (this.a ^ diff)) & 0x80) !== 0);
      this.a = this.setZN(diff);
    }
  }

  private cmp(reg: number, val: number): void {
    const diff = reg - val;
    this.setFlag(0x01, reg >= val);
    this.setZN(diff);
  }

  private branch(cond: boolean): number {
    const rel = this.readMem(this.pc++);
    if (!cond) return 2;
    const offset = rel < 0x80 ? rel : rel - 256;
    this.pc = (this.pc + offset) & 0xffff;
    return 3;
  }

  private triggerIrq(): void {
    if (this.p & 0x04) return; // I flag set
    this.push((this.pc >> 8) & 0xff);
    this.push(this.pc & 0xff);
    this.push(this.p & ~0x10);
    this.p |= 0x04;
    this.pc = this.read16(0xfffe);
  }

  public stepInstruction(): number {
    if (this.halted) return 2;
    if (this.pc === 0xfff0) {
      this.halted = true;
      return 2;
    }

    const op = this.readMem(this.pc++);
    const imm = () => this.readMem(this.pc++);
    const zp = () => this.readMem(this.pc++);
    const zpx = () => (this.readMem(this.pc++) + this.x) & 0xff;
    const zpy = () => (this.readMem(this.pc++) + this.y) & 0xff;
    const abs = () => {
      const a = this.read16(this.pc);
      this.pc = (this.pc + 2) & 0xffff;
      return a;
    };
    const absx = () => (abs() + this.x) & 0xffff;
    const absy = () => (abs() + this.y) & 0xffff;
    const indx = () => {
      const ptr = (this.readMem(this.pc++) + this.x) & 0xff;
      return this.readMem(ptr) | (this.readMem((ptr + 1) & 0xff) << 8);
    };
    const indy = () => {
      const ptr = this.readMem(this.pc++);
      const base = this.readMem(ptr) | (this.readMem((ptr + 1) & 0xff) << 8);
      return (base + this.y) & 0xffff;
    };

    let c = 2;
    switch (op) {
      // LDA
      case 0xa9: this.a = this.setZN(imm()); c = 2; break;
      case 0xa5: this.a = this.setZN(this.readMem(zp())); c = 3; break;
      case 0xb5: this.a = this.setZN(this.readMem(zpx())); c = 4; break;
      case 0xad: this.a = this.setZN(this.readMem(abs())); c = 4; break;
      case 0xbd: this.a = this.setZN(this.readMem(absx())); c = 4; break;
      case 0xb9: this.a = this.setZN(this.readMem(absy())); c = 4; break;
      case 0xa1: this.a = this.setZN(this.readMem(indx())); c = 6; break;
      case 0xb1: this.a = this.setZN(this.readMem(indy())); c = 5; break;
      // LDX
      case 0xa2: this.x = this.setZN(imm()); c = 2; break;
      case 0xa6: this.x = this.setZN(this.readMem(zp())); c = 3; break;
      case 0xb6: this.x = this.setZN(this.readMem(zpy())); c = 4; break;
      case 0xae: this.x = this.setZN(this.readMem(abs())); c = 4; break;
      case 0xbe: this.x = this.setZN(this.readMem(absy())); c = 4; break;
      // LDY
      case 0xa0: this.y = this.setZN(imm()); c = 2; break;
      case 0xa4: this.y = this.setZN(this.readMem(zp())); c = 3; break;
      case 0xb4: this.y = this.setZN(this.readMem(zpx())); c = 4; break;
      case 0xac: this.y = this.setZN(this.readMem(abs())); c = 4; break;
      case 0xbc: this.y = this.setZN(this.readMem(absx())); c = 4; break;
      // STA
      case 0x85: this.writeMem(zp(), this.a); c = 3; break;
      case 0x95: this.writeMem(zpx(), this.a); c = 4; break;
      case 0x8d: this.writeMem(abs(), this.a); c = 4; break;
      case 0x9d: this.writeMem(absx(), this.a); c = 5; break;
      case 0x99: this.writeMem(absy(), this.a); c = 5; break;
      case 0x81: this.writeMem(indx(), this.a); c = 6; break;
      case 0x91: this.writeMem(indy(), this.a); c = 6; break;
      // STX / STY
      case 0x86: this.writeMem(zp(), this.x); c = 3; break;
      case 0x96: this.writeMem(zpy(), this.x); c = 4; break;
      case 0x8e: this.writeMem(abs(), this.x); c = 4; break;
      case 0x84: this.writeMem(zp(), this.y); c = 3; break;
      case 0x94: this.writeMem(zpx(), this.y); c = 4; break;
      case 0x8c: this.writeMem(abs(), this.y); c = 4; break;
      // Transfer & Stack
      case 0xaa: this.x = this.setZN(this.a); break;
      case 0xa8: this.y = this.setZN(this.a); break;
      case 0x8a: this.a = this.setZN(this.x); break;
      case 0x98: this.a = this.setZN(this.y); break;
      case 0xba: this.x = this.setZN(this.sp); break;
      case 0x9a: this.sp = this.x; break;
      case 0x48: this.push(this.a); c = 3; break;
      case 0x68: this.a = this.setZN(this.pop()); c = 4; break;
      case 0x08: this.push(this.p | 0x30); c = 3; break;
      case 0x28: this.p = (this.pop() & ~0x10) | 0x20; c = 4; break;
      // AND
      case 0x29: this.a = this.setZN(this.a & imm()); break;
      case 0x25: this.a = this.setZN(this.a & this.readMem(zp())); c = 3; break;
      case 0x35: this.a = this.setZN(this.a & this.readMem(zpx())); c = 4; break;
      case 0x2d: this.a = this.setZN(this.a & this.readMem(abs())); c = 4; break;
      case 0x3d: this.a = this.setZN(this.a & this.readMem(absx())); c = 4; break;
      case 0x39: this.a = this.setZN(this.a & this.readMem(absy())); c = 4; break;
      case 0x21: this.a = this.setZN(this.a & this.readMem(indx())); c = 6; break;
      case 0x31: this.a = this.setZN(this.a & this.readMem(indy())); c = 5; break;
      // ORA
      case 0x09: this.a = this.setZN(this.a | imm()); break;
      case 0x05: this.a = this.setZN(this.a | this.readMem(zp())); c = 3; break;
      case 0x15: this.a = this.setZN(this.a | this.readMem(zpx())); c = 4; break;
      case 0x0d: this.a = this.setZN(this.a | this.readMem(abs())); c = 4; break;
      case 0x1d: this.a = this.setZN(this.a | this.readMem(absx())); c = 4; break;
      case 0x19: this.a = this.setZN(this.a | this.readMem(absy())); c = 4; break;
      case 0x01: this.a = this.setZN(this.a | this.readMem(indx())); c = 6; break;
      case 0x11: this.a = this.setZN(this.a | this.readMem(indy())); c = 5; break;
      // EOR
      case 0x49: this.a = this.setZN(this.a ^ imm()); break;
      case 0x45: this.a = this.setZN(this.a ^ this.readMem(zp())); c = 3; break;
      case 0x55: this.a = this.setZN(this.a ^ this.readMem(zpx())); c = 4; break;
      case 0x4d: this.a = this.setZN(this.a ^ this.readMem(abs())); c = 4; break;
      case 0x5d: this.a = this.setZN(this.a ^ this.readMem(absx())); c = 4; break;
      case 0x59: this.a = this.setZN(this.a ^ this.readMem(absy())); c = 4; break;
      case 0x41: this.a = this.setZN(this.a ^ this.readMem(indx())); c = 6; break;
      case 0x51: this.a = this.setZN(this.a ^ this.readMem(indy())); c = 5; break;
      // BIT
      case 0x24: {
        const v = this.readMem(zp());
        this.p = (this.p & ~0xc2) | (v & 0xc0) | ((this.a & v) === 0 ? 0x02 : 0);
        c = 3;
        break;
      }
      case 0x2c: {
        const v = this.readMem(abs());
        this.p = (this.p & ~0xc2) | (v & 0xc0) | ((this.a & v) === 0 ? 0x02 : 0);
        c = 4;
        break;
      }
      // ADC
      case 0x69: this.adc(imm()); break;
      case 0x65: this.adc(this.readMem(zp())); c = 3; break;
      case 0x75: this.adc(this.readMem(zpx())); c = 4; break;
      case 0x6d: this.adc(this.readMem(abs())); c = 4; break;
      case 0x7d: this.adc(this.readMem(absx())); c = 4; break;
      case 0x79: this.adc(this.readMem(absy())); c = 4; break;
      case 0x61: this.adc(this.readMem(indx())); c = 6; break;
      case 0x71: this.adc(this.readMem(indy())); c = 5; break;
      // SBC
      case 0xe9: this.sbc(imm()); break;
      case 0xe5: this.sbc(this.readMem(zp())); c = 3; break;
      case 0xf5: this.sbc(this.readMem(zpx())); c = 4; break;
      case 0xed: this.sbc(this.readMem(abs())); c = 4; break;
      case 0xfd: this.sbc(this.readMem(absx())); c = 4; break;
      case 0xf9: this.sbc(this.readMem(absy())); c = 4; break;
      case 0xe1: this.sbc(this.readMem(indx())); c = 6; break;
      case 0xf1: this.sbc(this.readMem(indy())); c = 5; break;
      // CMP / CPX / CPY
      case 0xc9: this.cmp(this.a, imm()); break;
      case 0xc5: this.cmp(this.a, this.readMem(zp())); c = 3; break;
      case 0xd5: this.cmp(this.a, this.readMem(zpx())); c = 4; break;
      case 0xcd: this.cmp(this.a, this.readMem(abs())); c = 4; break;
      case 0xdd: this.cmp(this.a, this.readMem(absx())); c = 4; break;
      case 0xd9: this.cmp(this.a, this.readMem(absy())); c = 4; break;
      case 0xc1: this.cmp(this.a, this.readMem(indx())); c = 6; break;
      case 0xd1: this.cmp(this.a, this.readMem(indy())); c = 5; break;
      case 0xe0: this.cmp(this.x, imm()); break;
      case 0xe4: this.cmp(this.x, this.readMem(zp())); c = 3; break;
      case 0xec: this.cmp(this.x, this.readMem(abs())); c = 4; break;
      case 0xc0: this.cmp(this.y, imm()); break;
      case 0xc4: this.cmp(this.y, this.readMem(zp())); c = 3; break;
      case 0xcc: this.cmp(this.y, this.readMem(abs())); c = 4; break;
      // INC / DEC / INX / DEX / INY / DEY
      case 0xe6: { const a = zp(); this.writeMem(a, this.setZN(this.readMem(a) + 1)); c = 5; break; }
      case 0xf6: { const a = zpx(); this.writeMem(a, this.setZN(this.readMem(a) + 1)); c = 6; break; }
      case 0xee: { const a = abs(); this.writeMem(a, this.setZN(this.readMem(a) + 1)); c = 6; break; }
      case 0xfe: { const a = absx(); this.writeMem(a, this.setZN(this.readMem(a) + 1)); c = 7; break; }
      case 0xc6: { const a = zp(); this.writeMem(a, this.setZN(this.readMem(a) - 1)); c = 5; break; }
      case 0xd6: { const a = zpx(); this.writeMem(a, this.setZN(this.readMem(a) - 1)); c = 6; break; }
      case 0xce: { const a = abs(); this.writeMem(a, this.setZN(this.readMem(a) - 1)); c = 6; break; }
      case 0xde: { const a = absx(); this.writeMem(a, this.setZN(this.readMem(a) - 1)); c = 7; break; }
      case 0xe8: this.x = this.setZN(this.x + 1); break;
      case 0xca: this.x = this.setZN(this.x - 1); break;
      case 0xc8: this.y = this.setZN(this.y + 1); break;
      case 0x88: this.y = this.setZN(this.y - 1); break;
      // Shifts / Rotates
      case 0x0a: { this.setFlag(0x01, (this.a & 0x80) !== 0); this.a = this.setZN(this.a << 1); break; }
      case 0x06: { const a = zp(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN(v << 1)); c = 5; break; }
      case 0x16: { const a = zpx(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN(v << 1)); c = 6; break; }
      case 0x0e: { const a = abs(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN(v << 1)); c = 6; break; }
      case 0x1e: { const a = absx(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN(v << 1)); c = 7; break; }
      case 0x4a: { this.setFlag(0x01, (this.a & 0x01) !== 0); this.a = this.setZN(this.a >> 1); break; }
      case 0x46: { const a = zp(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN(v >> 1)); c = 5; break; }
      case 0x56: { const a = zpx(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN(v >> 1)); c = 6; break; }
      case 0x4e: { const a = abs(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN(v >> 1)); c = 6; break; }
      case 0x5e: { const a = absx(); const v = this.readMem(a); this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN(v >> 1)); c = 7; break; }
      case 0x2a: { const nc = this.p & 0x01; this.setFlag(0x01, (this.a & 0x80) !== 0); this.a = this.setZN((this.a << 1) | nc); break; }
      case 0x26: { const a = zp(); const v = this.readMem(a); const nc = this.p & 0x01; this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN((v << 1) | nc)); c = 5; break; }
      case 0x36: { const a = zpx(); const v = this.readMem(a); const nc = this.p & 0x01; this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN((v << 1) | nc)); c = 6; break; }
      case 0x2e: { const a = abs(); const v = this.readMem(a); const nc = this.p & 0x01; this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN((v << 1) | nc)); c = 6; break; }
      case 0x3e: { const a = absx(); const v = this.readMem(a); const nc = this.p & 0x01; this.setFlag(0x01, (v & 0x80) !== 0); this.writeMem(a, this.setZN((v << 1) | nc)); c = 7; break; }
      case 0x6a: { const nc = (this.p & 0x01) << 7; this.setFlag(0x01, (this.a & 0x01) !== 0); this.a = this.setZN((this.a >> 1) | nc); break; }
      case 0x66: { const a = zp(); const v = this.readMem(a); const nc = (this.p & 0x01) << 7; this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN((v >> 1) | nc)); c = 5; break; }
      case 0x76: { const a = zpx(); const v = this.readMem(a); const nc = (this.p & 0x01) << 7; this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN((v >> 1) | nc)); c = 6; break; }
      case 0x6e: { const a = abs(); const v = this.readMem(a); const nc = (this.p & 0x01) << 7; this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN((v >> 1) | nc)); c = 6; break; }
      case 0x7e: { const a = absx(); const v = this.readMem(a); const nc = (this.p & 0x01) << 7; this.setFlag(0x01, (v & 0x01) !== 0); this.writeMem(a, this.setZN((v >> 1) | nc)); c = 7; break; }
      // Branches
      case 0x90: c = this.branch((this.p & 0x01) === 0); break;
      case 0xb0: c = this.branch((this.p & 0x01) !== 0); break;
      case 0xf0: c = this.branch((this.p & 0x02) !== 0); break;
      case 0xd0: c = this.branch((this.p & 0x02) === 0); break;
      case 0x30: c = this.branch((this.p & 0x80) !== 0); break;
      case 0x10: c = this.branch((this.p & 0x80) === 0); break;
      case 0x50: c = this.branch((this.p & 0x40) === 0); break;
      case 0x70: c = this.branch((this.p & 0x40) !== 0); break;
      // Jumps & Subroutines
      case 0x4c: this.pc = abs(); c = 3; break;
      case 0x6c: {
        const ptr = abs();
        const lo = this.readMem(ptr);
        const hi = this.readMem((ptr & 0xff00) | ((ptr + 1) & 0xff));
        this.pc = lo | (hi << 8);
        c = 5;
        break;
      }
      case 0x20: {
        const target = abs();
        const ret = (this.pc - 1) & 0xffff;
        this.push((ret >> 8) & 0xff);
        this.push(ret & 0xff);
        this.pc = target;
        c = 6;
        break;
      }
      case 0x60: {
        const lo = this.pop();
        const hi = this.pop();
        this.pc = ((lo | (hi << 8)) + 1) & 0xffff;
        c = 6;
        break;
      }
      case 0x40: {
        this.p = (this.pop() & ~0x10) | 0x20;
        const lo = this.pop();
        const hi = this.pop();
        this.pc = lo | (hi << 8);
        c = 6;
        break;
      }
      // Flags & NOP
      case 0x18: this.p &= ~0x01; break;
      case 0x38: this.p |= 0x01; break;
      case 0x58: this.p &= ~0x04; break;
      case 0x78: this.p |= 0x04; break;
      case 0xb8: this.p &= ~0x40; break;
      case 0xd8: this.p &= ~0x08; break;
      case 0xf8: this.p |= 0x08; break;
      case 0xea: break;
      case 0x00: this.halted = true; c = 7; break;
      default:
        this.illegalOpcode = op;
        this.halted = true;
        break;
    }

    this.totalCycles += c;
    this.frameCycles += c;
    if (this.frameCycles >= 63) {
      const lines = Math.floor(this.frameCycles / 63);
      this.frameCycles %= 63;
      const prevLine = this.rasterLine;
      this.rasterLine = (this.rasterLine + lines) % 312;
      if (
        (this.mem[0xd01a] & 0x01) !== 0 &&
        prevLine < this.rasterCompare &&
        this.rasterLine >= this.rasterCompare
      ) {
        this.mem[0xd019] |= 0x81;
        this.triggerIrq();
      }
    }
    return c;
  }

  public runFrame(): void {
    // 1 frame PAL = 312 linee * 63 cicli = 19,656 cicli
    let executed = 0;
    while (executed < 19656 && !this.halted) {
      executed += this.stepInstruction();
    }
  }

  /**
   * Renderizza lo stato corrente di VIC-II ($0400 + $D800 + $D000-$D02E) in un buffer 360x240 RGBA.
   */
  public renderFrameToBuffer(rgbaOut: Uint8ClampedArray): void {
    const W = 360;
    const H = 240;
    const borderRgb = C64_RGB[this.mem[0xd020] & 0x0f] ?? C64_RGB[14];
    const bgRgb = C64_RGB[this.mem[0xd021] & 0x0f] ?? C64_RGB[6];

    // 1. Riempi bordo 360x240
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      rgbaOut[o] = borderRgb[0];
      rgbaOut[o + 1] = borderRgb[1];
      rgbaOut[o + 2] = borderRgb[2];
      rgbaOut[o + 3] = 255;
    }

    // 2. Renderizza area playfield 320x200 a offset (20, 20)
    const charSetup = (this.mem[0xd018] >> 1) & 0x07;
    const customCharBase = charSetup * 0x0800;
    const useCustomRamCharset = charSetup >= 4 && charSetup <= 7; // $2000, $2800, $3000, $3800

    const fgOccupied = new Uint8Array(320 * 200);

    for (let row = 0; row < 25; row++) {
      for (let col = 0; col < 40; col++) {
        const cellOffset = row * 40 + col;
        const ch = this.mem[0x0400 + cellOffset];
        const colIdx = this.mem[0xd800 + cellOffset] & 0x0f;
        const fgRgb = C64_RGB[colIdx] ?? C64_RGB[1];

        let glyph: number[] | undefined = ROM_GLYPHS[ch];
        if (useCustomRamCharset) {
          let nonZero = false;
          const customRows: number[] = [];
          for (let r = 0; r < 8; r++) {
            const b = this.mem[customCharBase + ch * 8 + r];
            if (b !== 0) nonZero = true;
            customRows.push(b);
          }
          if (nonZero || ch === 32) {
            glyph = customRows;
          }
        }

        for (let py = 0; py < 8; py++) {
          const bits = glyph ? glyph[py] : 0;
          const screenY = 20 + row * 8 + py;
          const pfY = row * 8 + py;
          for (let px = 0; px < 8; px++) {
            const isSet = (bits & (0x80 >> px)) !== 0;
            const rgb = isSet ? fgRgb : bgRgb;
            const screenX = 20 + col * 8 + px;
            const o = (screenY * W + screenX) * 4;
            rgbaOut[o] = rgb[0];
            rgbaOut[o + 1] = rgb[1];
            rgbaOut[o + 2] = rgb[2];
            if (isSet) {
              fgOccupied[pfY * 320 + (col * 8 + px)] = 1;
            }
          }
        }
      }
    }

    // 3. Renderizza gli 8 sprite hardware ($D015, $07F8-$07FF, $D000-$D010)
    const sprMask = this.mem[0xd015];
    const msbMask = this.mem[0xd010];
    const mcMask = this.mem[0xd01c];
    const expXMask = this.mem[0xd01d];
    const expYMask = this.mem[0xd017];
    const mcol0 = C64_RGB[this.mem[0xd025] & 0x0f] ?? C64_RGB[1];
    const mcol1 = C64_RGB[this.mem[0xd026] & 0x0f] ?? C64_RGB[0];
    const sprPixelOwner = new Uint8Array(320 * 200);

    for (let s = 7; s >= 0; s--) {
      const bit = 1 << s;
      if ((sprMask & bit) === 0) continue;
      const sx = this.mem[0xd000 + s * 2] | ((msbMask & bit) !== 0 ? 0x100 : 0);
      const sy = this.mem[0xd001 + s * 2];
      const baseAddr = this.mem[0x07f8 + s] * 64;
      const sprRgb = C64_RGB[this.mem[0xd027 + s] & 0x0f] ?? C64_RGB[1];
      const isMc = (mcMask & bit) !== 0;
      const scaleX = (expXMask & bit) !== 0 ? 2 : 1;
      const scaleY = (expYMask & bit) !== 0 ? 2 : 1;

      const pfStartX = sx - 24;
      const pfStartY = sy - 50;

      for (let r = 0; r < 21; r++) {
        for (let byteIdx = 0; byteIdx < 3; byteIdx++) {
          const b = this.mem[baseAddr + r * 3 + byteIdx];
          if (b === 0) continue;

          if (isMc) {
            for (let pair = 0; pair < 4; pair++) {
              const bp = (b >> (6 - pair * 2)) & 0x03;
              if (bp === 0) continue;
              const rgb = bp === 1 ? mcol0 : bp === 3 ? mcol1 : sprRgb;
              for (let dy = 0; dy < scaleY; dy++) {
                const py = pfStartY + r * scaleY + dy;
                if (py < 0 || py >= 200) continue;
                for (let dx = 0; dx < 2 * scaleX; dx++) {
                  const px = pfStartX + (byteIdx * 8 + pair * 2) * scaleX + dx;
                  if (px < 0 || px >= 320) continue;
                  const o = ((20 + py) * W + (20 + px)) * 4;
                  rgbaOut[o] = rgb[0];
                  rgbaOut[o + 1] = rgb[1];
                  rgbaOut[o + 2] = rgb[2];
                  const idx = py * 320 + px;
                  if (sprPixelOwner[idx]) {
                    this.sprCollLatch |= bit | sprPixelOwner[idx];
                  }
                  sprPixelOwner[idx] |= bit;
                  if (fgOccupied[idx]) this.bgCollLatch |= bit;
                }
              }
            }
          } else {
            for (let bitIdx = 0; bitIdx < 8; bitIdx++) {
              if ((b & (0x80 >> bitIdx)) === 0) continue;
              for (let dy = 0; dy < scaleY; dy++) {
                const py = pfStartY + r * scaleY + dy;
                if (py < 0 || py >= 200) continue;
                for (let dx = 0; dx < scaleX; dx++) {
                  const px = pfStartX + (byteIdx * 8 + bitIdx) * scaleX + dx;
                  if (px < 0 || px >= 320) continue;
                  const o = ((20 + py) * W + (20 + px)) * 4;
                  rgbaOut[o] = sprRgb[0];
                  rgbaOut[o + 1] = sprRgb[1];
                  rgbaOut[o + 2] = sprRgb[2];
                  const idx = py * 320 + px;
                  if (sprPixelOwner[idx]) {
                    this.sprCollLatch |= bit | sprPixelOwner[idx];
                  }
                  sprPixelOwner[idx] |= bit;
                  if (fgOccupied[idx]) this.bgCollLatch |= bit;
                }
              }
            }
          }
        }
      }
    }
  }
}
