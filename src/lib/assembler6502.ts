import { C64_PALETTE } from '../data/c64Palette';

export interface AsmLineResult {
  address: number;
  bytes: number[];
  source: string;
}

export interface CompileResult {
  loadAddress: number;
  codeOrigin: number;
  basicStub: number[];
  machineCode: number[];
  prgBytes: Uint8Array;
  listing: AsmLineResult[];
  pythonSnippet: string;
  assemblyText: string;
  error?: string;
}

export interface GameConfig {
  preset: 'title' | 'raster' | 'sid_pulse';
  title: string;
  subtitle: string;
  borderColor: number;
  bgColor: number;
  textColor: number;
  rasterLine: number;
  sidNote: 'C4' | 'E4' | 'G4' | 'A4' | 'C5' | 'E5';
}

const SID_FREQ_PAL: Record<GameConfig['sidNote'], number> = {
  C4: 4389,
  E4: 5530,
  G4: 6577,
  A4: 7382,
  C5: 8779,
  E5: 11060,
};

export function asciiToScreencode(ch: string): number {
  const code = ch.toUpperCase().charCodeAt(0);
  if (code >= 65 && code <= 90) return code - 64;
  if (code >= 32 && code <= 63) return code;
  return 32;
}

export function buildBasicSysStub(targetAddr = 0x080d): number[] {
  const digits = Array.from(String(targetAddr)).map((c) => c.charCodeAt(0));
  const nextLine = 0x0801 + 6 + digits.length;
  return [
    nextLine & 0xff,
    (nextLine >> 8) & 0xff,
    10,
    0,
    0x9e, // BASIC token: SYS
    ...digits,
    0x00,
    0x00,
    0x00,
  ];
}

class MiniAsm6502 {
  private cursor: number;
  private labels = new Map<string, number>();
  private entries: Array<{
    addr: number;
    bytes?: number[];
    op?: number;
    mode?: 'imp' | 'imm' | 'abs' | 'rel';
    operand?: number | string;
    source: string;
  }> = [];

  constructor(private origin = 0x080d) {
    this.cursor = origin;
  }

  label(name: string): this {
    this.labels.set(name, this.cursor);
    this.entries.push({ addr: this.cursor, bytes: [], source: `${name}:` });
    return this;
  }

  private emit(
    op: number,
    mode: 'imp' | 'imm' | 'abs' | 'rel',
    operand: number | string | undefined,
    source: string
  ): this {
    const size = mode === 'imp' ? 1 : mode === 'abs' ? 3 : 2;
    this.entries.push({ addr: this.cursor, op, mode, operand, source });
    this.cursor += size;
    return this;
  }

  ldaImm(v: number): this {
    return this.emit(0xa9, 'imm', v & 0xff, `    LDA #$${hex2(v)}`);
  }
  ldaAbs(a: number): this {
    return this.emit(0xad, 'abs', a & 0xffff, `    LDA $${hex4(a)}`);
  }
  ldxImm(v: number): this {
    return this.emit(0xa2, 'imm', v & 0xff, `    LDX #$${hex2(v)}`);
  }
  staAbs(a: number): this {
    return this.emit(0x8d, 'abs', a & 0xffff, `    STA $${hex4(a)}`);
  }
  staAbsX(a: number): this {
    return this.emit(0x9d, 'abs', a & 0xffff, `    STA $${hex4(a)},X`);
  }
  cmpImm(v: number): this {
    return this.emit(0xc9, 'imm', v & 0xff, `    CMP #$${hex2(v)}`);
  }
  inx(): this {
    return this.emit(0xe8, 'imp', undefined, `    INX`);
  }
  sei(): this {
    return this.emit(0x78, 'imp', undefined, `    SEI`);
  }
  bne(target: string): this {
    return this.emit(0xd0, 'rel', target, `    BNE ${target}`);
  }
  jmp(target: string): this {
    return this.emit(0x4c, 'abs', target, `    JMP ${target}`);
  }

  build(): { machineCode: number[]; listing: AsmLineResult[]; assemblyText: string } {
    const machineCode: number[] = [];
    const listing: AsmLineResult[] = [];

    for (const entry of this.entries) {
      if (entry.op === undefined) {
        listing.push({ address: entry.addr, bytes: [], source: entry.source });
        continue;
      }
      const bytes: number[] = [entry.op];
      if (entry.mode === 'imm') {
        bytes.push(Number(entry.operand) & 0xff);
      } else if (entry.mode === 'abs') {
        const val =
          typeof entry.operand === 'string'
            ? (this.labels.get(entry.operand) ?? this.origin)
            : Number(entry.operand);
        bytes.push(val & 0xff, (val >> 8) & 0xff);
      } else if (entry.mode === 'rel') {
        const target =
          typeof entry.operand === 'string'
            ? (this.labels.get(entry.operand) ?? entry.addr)
            : Number(entry.operand);
        const rel = (target - (entry.addr + 2)) & 0xff;
        bytes.push(rel);
      }
      machineCode.push(...bytes);
      listing.push({ address: entry.addr, bytes, source: entry.source });
    }

    const header = `; Assemblato da c64lib Studio\n; Indirizzo avvio: $${hex4(this.origin)} (SYS ${this.origin})\n* = $${hex4(this.origin)}\n`;
    const assemblyText = header + listing.map((l) => l.source).join('\n');
    return { machineCode, listing, assemblyText };
  }
}

function hex2(v: number): string {
  return (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

function hex4(v: number): string {
  return (v & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

export function compileGameConfig(cfg: GameConfig): CompileResult {
  const loadAddress = 0x0801;
  const codeOrigin = 0x080d;
  const asm = new MiniAsm6502(codeOrigin);

  const borderName = C64_PALETTE[cfg.borderColor]?.constant ?? 'BLACK';
  const bgName = C64_PALETTE[cfg.bgColor]?.constant ?? 'BLUE';
  const textName = C64_PALETTE[cfg.textColor]?.constant ?? 'YELLOW';

  asm.sei();
  asm.ldaImm(cfg.borderColor).staAbs(0xd020);
  asm.ldaImm(cfg.bgColor).staAbs(0xd021);

  // Clear Screen RAM ($0400-$07E7)
  asm.ldxImm(0x00).ldaImm(0x20);
  asm.label('cls_loop');
  asm.staAbsX(0x0400);
  asm.staAbsX(0x0500);
  asm.staAbsX(0x0600);
  asm.staAbsX(0x06e8);
  asm.inx();
  asm.bne('cls_loop');

  const safeTitle = (cfg.title || 'C64LIB').slice(0, 32);
  const safeSub = (cfg.subtitle || '').slice(0, 36);
  const titleX = Math.max(0, Math.floor((40 - safeTitle.length) / 2));
  const subX = Math.max(0, Math.floor((40 - safeSub.length) / 2));

  for (let i = 0; i < safeTitle.length; i++) {
    const sc = asciiToScreencode(safeTitle[i]);
    const offset = 10 * 40 + titleX + i;
    asm.ldaImm(sc).staAbs(0x0400 + offset);
    asm.ldaImm(cfg.textColor).staAbs(0xd800 + offset);
  }

  for (let i = 0; i < safeSub.length; i++) {
    const sc = asciiToScreencode(safeSub[i]);
    const offset = 13 * 40 + subX + i;
    asm.ldaImm(sc).staAbs(0x0400 + offset);
    asm.ldaImm(1).staAbs(0xd800 + offset);
  }

  if (cfg.preset === 'sid_pulse') {
    const freq = SID_FREQ_PAL[cfg.sidNote];
    asm.ldaImm(0x0f).staAbs(0xd418);
    asm.ldaImm(freq & 0xff).staAbs(0xd400);
    asm.ldaImm((freq >> 8) & 0xff).staAbs(0xd401);
    asm.ldaImm(0x09).staAbs(0xd405);
    asm.ldaImm(0xa4).staAbs(0xd406);
    asm.ldaImm(0x41).staAbs(0xd404);
  }

  asm.label('main_loop');
  asm.label('wait_raster');
  asm.ldaAbs(0xd012).cmpImm(cfg.rasterLine).bne('wait_raster');

  if (cfg.preset === 'raster') {
    const barColors = [cfg.borderColor, 14, 3, 1, 3, 14, cfg.borderColor];
    barColors.forEach((col, i) => {
      const targetLine = (cfg.rasterLine + i * 6) & 0xff;
      asm.label(`bar_${i}`);
      asm.ldaAbs(0xd012).cmpImm(targetLine).bne(`bar_${i}`);
      asm.ldaImm(col).staAbs(0xd020);
    });
  }

  asm.jmp('main_loop');

  const { machineCode, listing, assemblyText } = asm.build();
  const basicStub = buildBasicSysStub(codeOrigin);

  // Assemble full PRG: [loadLo, loadHi, basicStub..., padding..., machineCode...]
  const prg: number[] = [loadAddress & 0xff, (loadAddress >> 8) & 0xff, ...basicStub];
  const padCount = Math.max(0, codeOrigin - (loadAddress + basicStub.length));
  for (let i = 0; i < padCount; i++) prg.push(0x00);
  prg.push(...machineCode);

  const pythonSnippet = [
    `from c64lib import Asm6502, Color, Screen, SID, VIC2, Waveform`,
    ``,
    `asm = Asm6502(origin=0x080D)`,
    `asm.sei()`,
    `VIC2.set_colors(asm, border=Color.${borderName}, background=Color.${bgName})`,
    `Screen.clear(asm)`,
    `Screen.print_at(asm, ${titleX}, 10, ${JSON.stringify(safeTitle)}, color=Color.${textName})`,
    safeSub
      ? `Screen.print_at(asm, ${subX}, 13, ${JSON.stringify(safeSub)}, color=Color.WHITE)`
      : `# Nessun sottotitolo`,
    ...(cfg.preset === 'sid_pulse'
      ? [
          `SID.play_note(asm, voice=1, note="${cfg.sidNote}", waveform=Waveform.PULSE)`,
        ]
      : []),
    ``,
    `asm.label("main_loop")`,
    `VIC2.wait_raster(asm, ${cfg.rasterLine})`,
    ...(cfg.preset === 'raster'
      ? [`# Effetto raster bar sincronizzato sul bordo VIC-II`, `asm.lda_imm(Color.CYAN).sta_abs(VIC2.BORDER)`]
      : []),
    `asm.jmp("main_loop")`,
    ``,
    `prg = asm.write_prg("dist/game.prg")`,
    `print(f"Generato {prg} ({len(asm.to_prg())} byte)")`,
  ].join('\n');

  return {
    loadAddress,
    codeOrigin,
    basicStub,
    machineCode,
    prgBytes: new Uint8Array(prg),
    listing,
    pythonSnippet,
    assemblyText,
  };
}

export function downloadBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
