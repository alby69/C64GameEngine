import { GameProject, VirtualFile } from '../core/c64Types';

export interface AssemblyError {
  file: string;
  line: number;
  message: string;
}

export interface AssemblySegment {
  label: string;
  start: number;
  end: number;
  bytes: number;
}

export interface AssemblyResult {
  ok: boolean;
  loadAddress: number;
  endAddress: number;
  sizeBytes: number;
  prgBytes: Uint8Array;
  symbols: Record<string, number>;
  symbolsText: string;
  segments: AssemblySegment[];
  errors: AssemblyError[];
}

type AddrMode =
  | 'imp'
  | 'acc'
  | 'imm'
  | 'zp'
  | 'zpx'
  | 'zpy'
  | 'abs'
  | 'absx'
  | 'absy'
  | 'ind'
  | 'indx'
  | 'indy'
  | 'rel';

const OPCODES: Record<string, Partial<Record<AddrMode, number>>> = {
  ADC: { imm: 0x69, zp: 0x65, zpx: 0x75, abs: 0x6d, absx: 0x7d, absy: 0x79, indx: 0x61, indy: 0x71 },
  AND: { imm: 0x29, zp: 0x25, zpx: 0x35, abs: 0x2d, absx: 0x3d, absy: 0x39, indx: 0x21, indy: 0x31 },
  ASL: { imp: 0x0a, acc: 0x0a, zp: 0x06, zpx: 0x16, abs: 0x0e, absx: 0x1e },
  BCC: { rel: 0x90 },
  BCS: { rel: 0xb0 },
  BEQ: { rel: 0xf0 },
  BIT: { zp: 0x24, abs: 0x2c },
  BMI: { rel: 0x30 },
  BNE: { rel: 0xd0 },
  BPL: { rel: 0x10 },
  BRK: { imp: 0x00 },
  BVC: { rel: 0x50 },
  BVS: { rel: 0x70 },
  CLC: { imp: 0x18 },
  CLD: { imp: 0xd8 },
  CLI: { imp: 0x58 },
  CLV: { imp: 0xb8 },
  CMP: { imm: 0xc9, zp: 0xc5, zpx: 0xd5, abs: 0xcd, absx: 0xdd, absy: 0xd9, indx: 0xc1, indy: 0xd1 },
  CPX: { imm: 0xe0, zp: 0xe4, abs: 0xec },
  CPY: { imm: 0xc0, zp: 0xc4, abs: 0xcc },
  DEC: { zp: 0xc6, zpx: 0xd6, abs: 0xce, absx: 0xde },
  DEX: { imp: 0xca },
  DEY: { imp: 0x88 },
  EOR: { imm: 0x49, zp: 0x45, zpx: 0x55, abs: 0x4d, absx: 0x5d, absy: 0x59, indx: 0x41, indy: 0x51 },
  INC: { zp: 0xe6, zpx: 0xf6, abs: 0xee, absx: 0xfe },
  INX: { imp: 0xe8 },
  INY: { imp: 0xc8 },
  JMP: { abs: 0x4c, ind: 0x6c },
  JSR: { abs: 0x20 },
  LDA: { imm: 0xa9, zp: 0xa5, zpx: 0xb5, abs: 0xad, absx: 0xbd, absy: 0xb9, indx: 0xa1, indy: 0xb1 },
  LDX: { imm: 0xa2, zp: 0xa6, zpy: 0xb6, abs: 0xae, absy: 0xbe },
  LDY: { imm: 0xa0, zp: 0xa4, zpx: 0xb4, abs: 0xac, absx: 0xbc },
  LSR: { imp: 0x4a, acc: 0x4a, zp: 0x46, zpx: 0x56, abs: 0x4e, absx: 0x5e },
  NOP: { imp: 0xea },
  ORA: { imm: 0x09, zp: 0x05, zpx: 0x15, abs: 0x0d, absx: 0x1d, absy: 0x19, indx: 0x01, indy: 0x11 },
  PHA: { imp: 0x48 },
  PHP: { imp: 0x08 },
  PLA: { imp: 0x68 },
  PLP: { imp: 0x28 },
  ROL: { imp: 0x2a, acc: 0x2a, zp: 0x26, zpx: 0x36, abs: 0x2e, absx: 0x3e },
  ROR: { imp: 0x6a, acc: 0x6a, zp: 0x66, zpx: 0x76, abs: 0x6e, absx: 0x7e },
  RTI: { imp: 0x40 },
  RTS: { imp: 0x60 },
  SBC: { imm: 0xe9, zp: 0xe5, zpx: 0xf5, abs: 0xed, absx: 0xfd, absy: 0xf9, indx: 0xe1, indy: 0xf1 },
  SEC: { imp: 0x38 },
  SED: { imp: 0xf8 },
  SEI: { imp: 0x78 },
  STA: { zp: 0x85, zpx: 0x95, abs: 0x8d, absx: 0x9d, absy: 0x99, indx: 0x81, indy: 0x91 },
  STX: { zp: 0x86, zpy: 0x96, abs: 0x8e },
  STY: { zp: 0x84, zpx: 0x94, abs: 0x8c },
  TAX: { imp: 0xaa },
  TAY: { imp: 0xa8 },
  TSX: { imp: 0xba },
  TXA: { imp: 0x8a },
  TXS: { imp: 0x9a },
  TYA: { imp: 0x98 },
};

const BRANCH_MNEMONICS = new Set(['BCC', 'BCS', 'BEQ', 'BMI', 'BNE', 'BPL', 'BVC', 'BVS']);

function stripComment(line: string): string {
  let inQuotes = false;
  let quoteChar = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if ((ch === '"' || ch === "'") && line[i - 1] !== '\\') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (quoteChar === ch) {
        inQuotes = false;
      }
    } else if (ch === ';' && !inQuotes) {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitCommaTopLevel(input: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let inQuotes = false;
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      cur += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim().length > 0) parts.push(cur.trim());
  return parts;
}

/**
 * Converte carattere ASCII nel codice schermo C64 (!scr di ACME).
 * Minuscolo ASCII 'a'-'z' -> $01-$1A; Maiuscolo ASCII 'A'-'Z' -> $41-$5A (grafici).
 */
export function asciiToC64ScreenCode(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 97 && code <= 122) return code - 96; // 'a' -> $01
  if (code >= 65 && code <= 90) return code; // 'A' -> $41 (PETSCII shifted/gfx)
  if (code === 64) return 0; // '@' -> $00
  if (code === 91) return 27; // '['
  if (code === 93) return 29; // ']'
  if (code >= 32 && code <= 63) return code; // spazio, numeri, punteggiatura
  return 0x20;
}

interface ExprEvalResult {
  known: boolean;
  value: number;
}

function evaluateExpression(expr: string, symbols: Map<string, number>, pc: number): ExprEvalResult {
  const s = expr.trim();
  if (!s) return { known: false, value: 0 };

  let pos = 0;
  let allKnown = true;

  const skipWs = () => {
    while (pos < s.length && /\s/.test(s[pos])) pos++;
  };

  const parseBitwiseOr = (): number => {
    let left = parseBitwiseXor();
    while (true) {
      skipWs();
      if (s[pos] === '|') {
        pos++;
        left = left | parseBitwiseXor();
      } else break;
    }
    return left;
  };

  const parseBitwiseXor = (): number => {
    let left = parseBitwiseAnd();
    while (true) {
      skipWs();
      if (s[pos] === '^') {
        pos++;
        left = left ^ parseBitwiseAnd();
      } else break;
    }
    return left;
  };

  const parseBitwiseAnd = (): number => {
    let left = parseShift();
    while (true) {
      skipWs();
      if (s[pos] === '&') {
        pos++;
        left = left & parseShift();
      } else break;
    }
    return left;
  };

  const parseShift = (): number => {
    let left = parseAddSub();
    while (true) {
      skipWs();
      if (s.slice(pos, pos + 2) === '<<') {
        pos += 2;
        left = left << parseAddSub();
      } else if (s.slice(pos, pos + 2) === '>>') {
        pos += 2;
        left = left >> parseAddSub();
      } else break;
    }
    return left;
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (true) {
      skipWs();
      if (s[pos] === '+') {
        pos++;
        left = left + parseMulDiv();
      } else if (s[pos] === '-') {
        pos++;
        left = left - parseMulDiv();
      } else break;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parseUnary();
    while (true) {
      skipWs();
      if (s[pos] === '*') {
        pos++;
        left = left * parseUnary();
      } else if (s[pos] === '/') {
        pos++;
        const rhs = parseUnary();
        left = rhs !== 0 ? Math.trunc(left / rhs) : 0;
      } else break;
    }
    return left;
  };

  const parseUnary = (): number => {
    skipWs();
    if (s[pos] === '<') {
      pos++;
      return parseUnary() & 0xff;
    }
    if (s[pos] === '>') {
      pos++;
      return (parseUnary() >> 8) & 0xff;
    }
    if (s[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (s[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (s[pos] === '~') {
      pos++;
      return ~parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    skipWs();
    if (s[pos] === '(') {
      pos++;
      const val = parseBitwiseOr();
      skipWs();
      if (s[pos] === ')') pos++;
      return val;
    }
    if (s[pos] === '$') {
      pos++;
      const start = pos;
      while (pos < s.length && /[0-9a-fA-F]/.test(s[pos])) pos++;
      return parseInt(s.slice(start, pos) || '0', 16);
    }
    if (s[pos] === '%') {
      pos++;
      const start = pos;
      while (pos < s.length && /[01]/.test(s[pos])) pos++;
      return parseInt(s.slice(start, pos) || '0', 2);
    }
    if (s[pos] === "'") {
      pos++;
      const ch = s[pos] ?? '\0';
      pos++;
      if (s[pos] === "'") pos++;
      return ch.charCodeAt(0);
    }
    if (s[pos] === '*') {
      pos++;
      return pc;
    }
    if (/[0-9]/.test(s[pos])) {
      const start = pos;
      while (pos < s.length && /[0-9]/.test(s[pos])) pos++;
      return parseInt(s.slice(start, pos), 10);
    }
    if (/[a-zA-Z_.]/.test(s[pos])) {
      const start = pos;
      while (pos < s.length && /[a-zA-Z0-9_.]/.test(s[pos])) pos++;
      const ident = s.slice(start, pos);
      const val = symbols.get(ident);
      if (val === undefined) {
        allKnown = false;
        return 0;
      }
      return val;
    }
    allKnown = false;
    return 0;
  };

  const value = parseBitwiseOr();
  skipWs();
  if (pos < s.length) {
    allKnown = false;
  }
  return { known: allKnown, value };
}

interface ExpandedLine {
  file: string;
  line: number;
  text: string;
}

export function assembleProject(project: GameProject, engineFiles: VirtualFile[]): AssemblyResult {
  const errors: AssemblyError[] = [];
  const fileLookup = new Map<string, VirtualFile>();

  for (const f of engineFiles) {
    fileLookup.set(f.name.toLowerCase(), f);
    fileLookup.set(f.path.toLowerCase(), f);
  }
  for (const f of project.files) {
    fileLookup.set(f.name.toLowerCase(), f);
    fileLookup.set(f.path.toLowerCase(), f);
  }

  const mainFile =
    project.files.find((f) => f.name.endsWith('_main.asm')) ?? project.files[0];

  if (!mainFile) {
    return {
      ok: false,
      loadAddress: 0x0801,
      endAddress: 0x0801,
      sizeBytes: 0,
      prgBytes: new Uint8Array(0),
      symbols: {},
      symbolsText: '',
      segments: [],
      errors: [{ file: project.slug, line: 1, message: 'Nessun file *_main.asm trovato.' }],
    };
  }

  // Simboli noti durante la pre-espansione (!ifdef/!ifndef/!macro) e poi in Pass 1 / Pass 2
  const symbols = new Map<string, number>();
  const includedOnce = new Set<string>();
  const macros = new Map<string, { params: string[]; body: string[] }>();

  const expandLines = (
    rawLines: string[],
    sourceFileName: string,
    stack: string[],
    baseLineOffset = 0
  ): ExpandedLine[] => {
    const out: ExpandedLine[] = [];
    const ifdefStack: { active: boolean }[] = [];
    let capturingMacro: { name: string; params: string[]; body: string[]; depth: number } | null = null;

    for (let i = 0; i < rawLines.length; i++) {
      const clean = stripComment(rawLines[i]).trim();
      if (!clean) continue;

      if (capturingMacro) {
        if (clean.endsWith('{')) capturingMacro.depth++;
        if (clean === '}') {
          capturingMacro.depth--;
          if (capturingMacro.depth <= 0) {
            macros.set(capturingMacro.name, {
              params: capturingMacro.params,
              body: capturingMacro.body,
            });
            capturingMacro = null;
            continue;
          }
        }
        capturingMacro.body.push(rawLines[i]);
        continue;
      }

      const isActive = ifdefStack.every((frame) => frame.active);

      // Gestione !ifdef / !ifndef SYMBOL { e chiusura }
      const ifdefMatch = clean.match(/^!ifdef\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\{?$/);
      if (ifdefMatch) {
        const sym = ifdefMatch[1];
        ifdefStack.push({ active: isActive && symbols.has(sym) });
        continue;
      }
      const ifndefMatch = clean.match(/^!ifndef\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\{?$/);
      if (ifndefMatch) {
        const sym = ifndefMatch[1];
        ifdefStack.push({ active: isActive && !symbols.has(sym) });
        continue;
      }
      if (clean === '}') {
        if (ifdefStack.length > 0) ifdefStack.pop();
        continue;
      }
      if (!isActive) continue;

      // Direttiva !macro NAME [arg1, arg2...] {
      const macroDefMatch = clean.match(/^!macro\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(.*?))?\s*\{$/);
      if (macroDefMatch) {
        const name = macroDefMatch[1];
        const paramsRaw = (macroDefMatch[2] ?? '').trim();
        const params = paramsRaw ? splitCommaTopLevel(paramsRaw).map((p) => p.trim()).filter(Boolean) : [];
        capturingMacro = { name, params, body: [], depth: 1 };
        continue;
      }

      // Direttiva !error "..." / !warn "..."
      const errMatch = clean.match(/^!error\s+"([^"]*)"/);
      if (errMatch) {
        errors.push({
          file: sourceFileName,
          line: baseLineOffset + i + 1,
          message: errMatch[1],
        });
        continue;
      }
      if (/^!warn\s+"([^"]*)"/.test(clean)) {
        continue;
      }

      // Invocazione macro +NAME [arg1, arg2...]
      const macroCallMatch = clean.match(/^\+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(.*))?$/);
      if (macroCallMatch) {
        const mName = macroCallMatch[1];
        const macroDef = macros.get(mName);
        if (!macroDef) {
          errors.push({
            file: sourceFileName,
            line: baseLineOffset + i + 1,
            message: `Macro non definita: +${mName}`,
          });
          continue;
        }
        const callArgs = macroCallMatch[2] ? splitCommaTopLevel(macroCallMatch[2]).map((a) => a.trim()) : [];
        if (callArgs.length !== macroDef.params.length) {
          errors.push({
            file: sourceFileName,
            line: baseLineOffset + i + 1,
            message: `Macro +${mName} richiede ${macroDef.params.length} argomenti, ricevuti ${callArgs.length}`,
          });
          continue;
        }
        const substituted = macroDef.body.map((bodyLine) => {
          let replaced = stripComment(bodyLine);
          for (let p = 0; p < macroDef.params.length; p++) {
            const paramName = macroDef.params[p];
            const escaped = paramName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`(?<![a-zA-Z0-9_.])${escaped}(?![a-zA-Z0-9_])`, 'g');
            replaced = replaced.replace(re, callArgs[p]);
          }
          return replaced;
        });
        out.push(...expandLines(substituted, sourceFileName, stack, baseLineOffset + i));
        continue;
      }

      // Cattura immediata di costanti tipo FOO = val per consentire !ifdef successivi
      const eqInline = clean.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
      if (eqInline) {
        const ev = evaluateExpression(eqInline[2], symbols, 0x0801);
        if (ev.known) symbols.set(eqInline[1], ev.value & 0xffff);
      }

      const srcMatch = clean.match(/^!src\s+"([^"]+)"/);
      if (srcMatch) {
        const ref = srcMatch[1].split('/').pop()?.toLowerCase() ?? srcMatch[1].toLowerCase();
        const target = fileLookup.get(ref) ?? fileLookup.get(srcMatch[1].toLowerCase());
        if (!target) {
          errors.push({
            file: sourceFileName,
            line: baseLineOffset + i + 1,
            message: `File incluso non trovato: "${srcMatch[1]}"`,
          });
          continue;
        }
        // Evita re-includere c64hw.inc N volte inutilmente ma consenti comunque la sua lettura idempotente
        if (ref === 'c64hw.inc' && includedOnce.has('c64hw.inc')) {
          continue;
        }
        if (stack.includes(target.name)) {
          errors.push({
            file: sourceFileName,
            line: baseLineOffset + i + 1,
            message: `Inclusione circolare rilevata: ${target.name}`,
          });
          continue;
        }
        includedOnce.add(ref);
        out.push(...collectConstantsAndExpand(target, [...stack, target.name]));
        continue;
      }

      out.push({ file: sourceFileName, line: baseLineOffset + i + 1, text: clean });
    }
    return out;
  };

  const collectConstantsAndExpand = (file: VirtualFile, stack: string[]): ExpandedLine[] =>
    expandLines(file.content.split(/\r?\n/), file.name, stack, 0);

  const expanded = collectConstantsAndExpand(mainFile, [mainFile.name]);

  // Pass 1: calcola indirizzi e blocca il modo d'indirizzamento (ZP vs ABS)
  const lockedModes = new Map<number, AddrMode>();
  let pc = 0x0801;

  const parseInstruction = (
    stmt: string,
    lineIdx: number,
    pass: 1 | 2,
    lineInfo: ExpandedLine
  ): number[] => {
    const parts = stmt.trim().match(/^([a-zA-Z]{3})(?:\s+(.*))?$/);
    if (!parts) {
      errors.push({ file: lineInfo.file, line: lineInfo.line, message: `Sintassi non valida: "${stmt}"` });
      return [];
    }
    const mnem = parts[1].toUpperCase();
    const operandRaw = (parts[2] ?? '').trim();
    const table = OPCODES[mnem];
    if (!table) {
      errors.push({ file: lineInfo.file, line: lineInfo.line, message: `Opcode sconosciuto: ${mnem}` });
      return [];
    }

    let mode: AddrMode = 'imp';
    let operandExpr = operandRaw;

    if (!operandRaw) {
      mode = table.imp !== undefined ? 'imp' : 'acc';
    } else if (/^a$/i.test(operandRaw) && table.acc !== undefined) {
      mode = 'acc';
    } else if (BRANCH_MNEMONICS.has(mnem)) {
      mode = 'rel';
    } else if (operandRaw.startsWith('#')) {
      mode = 'imm';
      operandExpr = operandRaw.slice(1).trim();
    } else {
      const indXMatch = operandRaw.match(/^\((.+),\s*[xX]\)$/);
      const indYMatch = operandRaw.match(/^\((.+)\),\s*[yY]$/);
      const indMatch = operandRaw.match(/^\((.+)\)$/);
      const idxXMatch = operandRaw.match(/^(.+),\s*[xX]$/);
      const idxYMatch = operandRaw.match(/^(.+),\s*[yY]$/);

      if (indXMatch) {
        mode = 'indx';
        operandExpr = indXMatch[1].trim();
      } else if (indYMatch) {
        mode = 'indy';
        operandExpr = indYMatch[1].trim();
      } else if (indMatch) {
        mode = 'ind';
        operandExpr = indMatch[1].trim();
      } else if (idxXMatch) {
        operandExpr = idxXMatch[1].trim();
        if (pass === 1) {
          const ev = evaluateExpression(operandExpr, symbols, pc);
          mode = ev.known && ev.value >= 0 && ev.value <= 0xff && table.zpx !== undefined ? 'zpx' : 'absx';
          lockedModes.set(lineIdx, mode);
        } else {
          mode = lockedModes.get(lineIdx) ?? 'absx';
        }
      } else if (idxYMatch) {
        operandExpr = idxYMatch[1].trim();
        if (pass === 1) {
          const ev = evaluateExpression(operandExpr, symbols, pc);
          mode = ev.known && ev.value >= 0 && ev.value <= 0xff && table.zpy !== undefined ? 'zpy' : 'absy';
          lockedModes.set(lineIdx, mode);
        } else {
          mode = lockedModes.get(lineIdx) ?? 'absy';
        }
      } else {
        if (pass === 1) {
          const ev = evaluateExpression(operandExpr, symbols, pc);
          mode = ev.known && ev.value >= 0 && ev.value <= 0xff && table.zp !== undefined ? 'zp' : 'abs';
          lockedModes.set(lineIdx, mode);
        } else {
          mode = lockedModes.get(lineIdx) ?? 'abs';
        }
      }
    }

    const opByte = table[mode];
    if (opByte === undefined) {
      errors.push({
        file: lineInfo.file,
        line: lineInfo.line,
        message: `Modo "${mode}" non supportato per ${mnem} ("${operandRaw}")`,
      });
      return [];
    }

    if (mode === 'imp' || mode === 'acc') return [opByte];
    if (mode === 'imm' || mode === 'zp' || mode === 'zpx' || mode === 'zpy' || mode === 'indx' || mode === 'indy') {
      if (pass === 1) return [opByte, 0];
      const ev = evaluateExpression(operandExpr, symbols, pc);
      if (!ev.known) {
        errors.push({
          file: lineInfo.file,
          line: lineInfo.line,
          message: `Simbolo non definito nell'operando: "${operandExpr}"`,
        });
        return [opByte, 0];
      }
      return [opByte, ev.value & 0xff];
    }
    if (mode === 'rel') {
      if (pass === 1) return [opByte, 0];
      const ev = evaluateExpression(operandExpr, symbols, pc);
      if (!ev.known) {
        errors.push({
          file: lineInfo.file,
          line: lineInfo.line,
          message: `Target branch non trovato: "${operandExpr}"`,
        });
        return [opByte, 0];
      }
      const delta = ev.value - (pc + 2);
      if (delta < -128 || delta > 127) {
        errors.push({
          file: lineInfo.file,
          line: lineInfo.line,
          message: `Branch fuori intervallo (${delta} byte) verso "${operandExpr}"`,
        });
      }
      return [opByte, delta & 0xff];
    }
    // abs, absx, absy, ind
    if (pass === 1) return [opByte, 0, 0];
    const ev = evaluateExpression(operandExpr, symbols, pc);
    if (!ev.known) {
      errors.push({
        file: lineInfo.file,
        line: lineInfo.line,
        message: `Simbolo non definito: "${operandExpr}"`,
      });
      return [opByte, 0, 0];
    }
    return [opByte, ev.value & 0xff, (ev.value >> 8) & 0xff];
  };

  // Pass 1 & Pass 2 execution
  const memory = new Uint8Array(65536);
  let minAddr = 0xffff;
  let maxAddr = 0x0000;
  const segments: AssemblySegment[] = [];
  let activeSegStart = 0x0801;
  let activeSegLabel = 'Header BASIC';

  const closeSegment = (endPc: number) => {
    if (endPc > activeSegStart) {
      segments.push({
        label: activeSegLabel,
        start: activeSegStart,
        end: endPc - 1,
        bytes: endPc - activeSegStart,
      });
    }
  };

  const runPass = (pass: 1 | 2) => {
    pc = 0x0801;
    for (let idx = 0; idx < expanded.length; idx++) {
      const item = expanded[idx];
      let text = item.text;

      // Origin: * = expr
      const orgMatch = text.match(/^\*\s*=\s*(.+)$/);
      if (orgMatch) {
        const ev = evaluateExpression(orgMatch[1], symbols, pc);
        if (!ev.known) {
          if (pass === 2) {
            errors.push({ file: item.file, line: item.line, message: `Origine non risolta: ${orgMatch[1]}` });
          }
        } else {
          if (pass === 2) {
            closeSegment(pc);
            activeSegStart = ev.value & 0xffff;
            activeSegLabel = item.file;
          }
          pc = ev.value & 0xffff;
        }
        continue;
      }

      // Costante: NAME = expr
      const assignMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
      if (assignMatch) {
        const ev = evaluateExpression(assignMatch[2], symbols, pc);
        if (ev.known) {
          symbols.set(assignMatch[1], ev.value & 0xffff);
        } else if (pass === 2) {
          errors.push({ file: item.file, line: item.line, message: `Costante non risolta: ${assignMatch[1]}` });
        }
        continue;
      }

      // Label opzionale all'inizio riga
      const labelMatch = text.match(/^([a-zA-Z_.][a-zA-Z0-9_]*):(.*)$/);
      if (labelMatch) {
        if (pass === 1) {
          symbols.set(labelMatch[1], pc);
        }
        text = labelMatch[2].trim();
        if (!text) continue;
      }

      // Direttive dati
      if (text.startsWith('!byte')) {
        const args = splitCommaTopLevel(text.slice(5));
        for (const arg of args) {
          if (pass === 2) {
            const ev = evaluateExpression(arg, symbols, pc);
            if (!ev.known) {
              errors.push({ file: item.file, line: item.line, message: `Valore !byte non risolto: "${arg}"` });
            }
            memory[pc] = ev.value & 0xff;
            if (pc < minAddr) minAddr = pc;
            if (pc > maxAddr) maxAddr = pc;
          }
          pc = (pc + 1) & 0xffff;
        }
        continue;
      }

      if (text.startsWith('!word')) {
        const args = splitCommaTopLevel(text.slice(5));
        for (const arg of args) {
          if (pass === 2) {
            const ev = evaluateExpression(arg, symbols, pc);
            if (!ev.known) {
              errors.push({ file: item.file, line: item.line, message: `Valore !word non risolto: "${arg}"` });
            }
            memory[pc] = ev.value & 0xff;
            memory[(pc + 1) & 0xffff] = (ev.value >> 8) & 0xff;
            if (pc < minAddr) minAddr = pc;
            if (pc + 1 > maxAddr) maxAddr = pc + 1;
          }
          pc = (pc + 2) & 0xffff;
        }
        continue;
      }

      if (text.startsWith('!scr') || text.startsWith('!text')) {
        const isScr = text.startsWith('!scr');
        const args = splitCommaTopLevel(text.slice(isScr ? 4 : 5));
        for (const arg of args) {
          if (arg.startsWith('"') && arg.endsWith('"')) {
            const str = arg.slice(1, -1);
            for (let k = 0; k < str.length; k++) {
              if (pass === 2) {
                memory[pc] = isScr ? asciiToC64ScreenCode(str[k]) : str.charCodeAt(k) & 0xff;
                if (pc < minAddr) minAddr = pc;
                if (pc > maxAddr) maxAddr = pc;
              }
              pc = (pc + 1) & 0xffff;
            }
          } else {
            if (pass === 2) {
              const ev = evaluateExpression(arg, symbols, pc);
              memory[pc] = ev.value & 0xff;
              if (pc < minAddr) minAddr = pc;
              if (pc > maxAddr) maxAddr = pc;
            }
            pc = (pc + 1) & 0xffff;
          }
        }
        continue;
      }

      // Istruzione 6502
      const bytes = parseInstruction(text, idx, pass, item);
      if (pass === 2) {
        for (const b of bytes) {
          memory[pc] = b & 0xff;
          if (pc < minAddr) minAddr = pc;
          if (pc > maxAddr) maxAddr = pc;
          pc = (pc + 1) & 0xffff;
        }
      } else {
        pc = (pc + bytes.length) & 0xffff;
      }
    }
    if (pass === 2) {
      closeSegment(pc);
    }
  };

  runPass(1);
  // Seconda mini-passata di assestamento solo per risolvere eventuali dipendenze in avanti su costanti semplici
  runPass(2);

  if (maxAddr < minAddr || errors.length > 0) {
    return {
      ok: false,
      loadAddress: 0x0801,
      endAddress: 0x0801,
      sizeBytes: 0,
      prgBytes: new Uint8Array(0),
      symbols: Object.fromEntries(symbols.entries()),
      symbolsText: '',
      segments,
      errors,
    };
  }

  const payloadLen = maxAddr - minAddr + 1;
  const prgBytes = new Uint8Array(2 + payloadLen);
  prgBytes[0] = minAddr & 0xff;
  prgBytes[1] = (minAddr >> 8) & 0xff;
  for (let i = 0; i < payloadLen; i++) {
    prgBytes[2 + i] = memory[minAddr + i];
  }

  const symbolsObj: Record<string, number> = {};
  const symLines: string[] = [];
  for (const [k, v] of [...symbols.entries()].sort((a, b) => a[1] - b[1])) {
    symbolsObj[k] = v;
    if (!k.startsWith('.')) {
      symLines.push(`${k.padEnd(24, ' ')} = $${v.toString(16).padStart(4, '0')}`);
    }
  }

  return {
    ok: true,
    loadAddress: minAddr,
    endAddress: maxAddr,
    sizeBytes: prgBytes.length,
    prgBytes,
    symbols: symbolsObj,
    symbolsText: symLines.join('\n'),
    segments,
    errors: [],
  };
}

export function downloadBinaryFile(filename: string, data: Uint8Array): void {
  const blob = new Blob([new Uint8Array(data)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
