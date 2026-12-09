import { C64_PALETTE, GameProject, VirtualFile } from '../data/c64Catalog';

export interface ParsedSprite {
  id: string;
  label: string;
  blockHex: string;
  defaultColor: number;
  pixels: number[][]; // 21 righe x 24 colonne (0 o 1)
}

export function createEmptySpriteGrid(): number[][] {
  return Array.from({ length: 21 }, () => Array.from({ length: 24 }, () => 0));
}

function parseByteToken(token: string): number | null {
  const t = token.trim();
  if (!t) return null;
  if (t.startsWith('%')) {
    const bits = t.slice(1);
    if (/^[01]{1,8}$/.test(bits)) return parseInt(bits, 2) & 0xff;
    return null;
  }
  if (t.startsWith('$')) {
    const hex = t.slice(1);
    if (/^[0-9a-fA-F]{1,2}$/.test(hex)) return parseInt(hex, 16) & 0xff;
    return null;
  }
  if (/^\d+$/.test(t)) {
    const dec = parseInt(t, 10);
    if (dec >= 0 && dec <= 255) return dec;
  }
  return null;
}

function bytesToSpriteRows(blockBytes: number[]): number[][] {
  const rows: number[][] = [];
  for (let r = 0; r < 21; r++) {
    const row: number[] = [];
    for (let byteIdx = 0; byteIdx < 3; byteIdx++) {
      const b = blockBytes[r * 3 + byteIdx] ?? 0;
      for (let bit = 7; bit >= 0; bit--) {
        row.push((b >> bit) & 1);
      }
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Estrae i dati bitmap 24x21 reali dai file *_sprites.asm in formato ACME
 * (supporta !byte binari %xxxxxxxx, esadecimali $XX e decimali, 64 byte per blocco).
 */
export function parseSpritesFromAsm(asmSource: string): ParsedSprite[] {
  const lines = asmSource.split(/\r?\n/);
  const sprites: ParsedSprite[] = [];
  let currentLabel = '';
  let pendingCommentLabel = '';
  let bytesBuf: number[] = [];
  let blockIndex = 0;
  let subIndex = 0;

  const flushBlock = (blockBytes: number[]) => {
    if (blockBytes.length < 3) return;
    const label =
      subIndex === 0
        ? currentLabel || pendingCommentLabel || `sprite_${blockIndex}`
        : pendingCommentLabel || `${currentLabel || 'sprite'}_${subIndex}`;
    sprites.push({
      id: `${label}-${blockIndex}`,
      label,
      blockHex: `$${(0x80 + blockIndex).toString(16).toUpperCase()}`,
      defaultColor: guessSpriteColor(label),
      pixels: bytesToSpriteRows(blockBytes),
    });
    blockIndex++;
    subIndex++;
    pendingCommentLabel = '';
  };

  for (const rawLine of lines) {
    const semiIdx = rawLine.indexOf(';');
    const code = (semiIdx >= 0 ? rawLine.slice(0, semiIdx) : rawLine).trim();
    const comment = semiIdx >= 0 ? rawLine.slice(semiIdx + 1).trim() : '';

    if (!code) {
      if (bytesBuf.length === 0 && comment) {
        const frameMatch = comment.match(/Frame\s+\d+[^:]*:\s*([^-]+)/i);
        if (frameMatch) {
          const slug = frameMatch[1]
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '');
          if (slug) pendingCommentLabel = `spr_${slug}`;
        }
      }
      continue;
    }

    const labelMatch = code.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*$/);
    if (labelMatch) {
      if (bytesBuf.length >= 3) {
        flushBlock(bytesBuf);
      }
      bytesBuf = [];
      currentLabel = labelMatch[1];
      subIndex = 0;
      continue;
    }

    if (/^!bytes?\b/i.test(code)) {
      const payload = code.replace(/^!bytes?\b/i, '');
      const parts = payload.split(',');
      for (const part of parts) {
        const val = parseByteToken(part);
        if (val !== null) {
          bytesBuf.push(val);
          if (bytesBuf.length >= 64) {
            flushBlock(bytesBuf.slice(0, 64));
            bytesBuf = bytesBuf.slice(64);
          }
        }
      }
    }
  }

  if (bytesBuf.length >= 3) {
    flushBlock(bytesBuf);
  }
  return sprites;
}

function guessSpriteColor(label: string): number {
  const lower = label.toLowerCase();
  if (lower.includes('splash') || lower.includes('tuffo')) return 3; // Ciano
  if (lower.includes('squish') || lower.includes('spiaccic')) return 2; // Rosso
  if (lower.includes('frog') || lower.startsWith('spr_')) return 13; // Verde chiaro
  if (lower.includes('ship')) return 1; // Bianco
  if (lower.includes('rock_sm')) return 7; // Giallo
  if (lower.includes('rock_')) return 15; // Grigio chiaro
  if (lower.includes('shot')) return 7; // Giallo
  if (lower.includes('expl')) return 8; // Arancione
  if (lower.includes('ast_spr_ufo')) return 5; // Verde
  if (lower.includes('player')) return 13; // Verde chiaro
  if (lower.includes('invader1')) return 3; // Ciano
  if (lower.includes('invader2')) return 7; // Giallo
  if (lower.includes('invader3')) return 10; // Rosso chiaro
  if (lower.includes('ufo')) return 2; // Rosso
  if (lower.includes('explosion')) return 8; // Arancione
  if (lower.includes('bullet')) return 1; // Bianco
  if (lower.includes('bomb')) return 3; // Ciano
  return 1;
}

export function spriteGridToAcmeAsm(label: string, pixels: number[][], blockOffset = 0): string {
  const blockHex = `$${(0x80 + blockOffset).toString(16).toUpperCase()}`;
  const addrHex = `$${(0x2000 + blockOffset * 64).toString(16).toUpperCase()}`;
  const lines: string[] = [
    `; Blocco ${blockHex} (${addrHex}) — 24x21 pixel hires (64 byte)`,
    `${label}:`,
  ];

  for (let y = 0; y < 21; y++) {
    const row = pixels[y] ?? Array(24).fill(0);
    const b0 = row.slice(0, 8).join('');
    const b1 = row.slice(8, 16).join('');
    const b2 = row.slice(16, 24).join('');
    lines.push(`    !byte %${b0}, %${b1}, %${b2}`);
  }
  lines.push('    !byte $00   ; padding 64° byte');
  return lines.join('\n');
}

export function spriteGridToAcmeMulticolorAsm(
  label: string,
  pixels: number[][], // 21 righe x 12 colonne (valori 0..3 per bitpair)
  blockOffset = 0
): string {
  const blockHex = `$${(0x80 + blockOffset).toString(16).toUpperCase()}`;
  const addrHex = `$${(0x2000 + blockOffset * 64).toString(16).toUpperCase()}`;
  const lines: string[] = [
    `; Blocco ${blockHex} (${addrHex}) — 12x21 multicolore $D01C (64 byte)`,
    `; Bitpair: 00=Trasp, 01=MCOL0 ($D025), 10=Colore Sprite ($D027), 11=MCOL1 ($D026)`,
    `${label}:`,
  ];

  const toPair = (v: number) => (v & 0x03).toString(2).padStart(2, '0');
  for (let y = 0; y < 21; y++) {
    const row = pixels[y] ?? Array(12).fill(0);
    const b0 = row.slice(0, 4).map(toPair).join('');
    const b1 = row.slice(4, 8).map(toPair).join('');
    const b2 = row.slice(8, 12).map(toPair).join('');
    lines.push(`    !byte %${b0}, %${b1}, %${b2}`);
  }
  lines.push('    !byte $00   ; padding 64° byte');
  return lines.join('\n');
}

export interface DiagnosticItem {
  severity: 'error' | 'warning' | 'info';
  file: string;
  line?: number;
  message: string;
}

/**
 * Analizzatore statico locale per progetti ACME basati su C64GameEngine.
 * Controlla le regole reali documentate in docs/getting_started.md.
 */
export function analyzeProjectAsm(project: GameProject): DiagnosticItem[] {
  const diagnostics: DiagnosticItem[] = [];
  const localLabels = new Map<string, { file: string; line: number }[]>();
  let engineIncludedCount = 0;
  let hasSpriteOrigin = false;
  let hasDirectVicAccess = false;

  for (const file of project.files) {
    if (!file.name.endsWith('.asm') && !file.name.endsWith('.inc')) continue;
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const noComment = line.split(';')[0].trim();
      if (!noComment) return;

      if (noComment.includes('!src') && noComment.includes('engine.asm')) {
        engineIncludedCount++;
      }

      if (noComment.includes('* = $2000') || noComment.includes('*=$2000')) {
        hasSpriteOrigin = true;
      }

      // Label locale (.nome:)
      const localMatch = noComment.match(/^(\.[a-zA-Z_][a-zA-Z0-9_]*):/);
      if (localMatch) {
        const lbl = localMatch[1];
        const list = localLabels.get(lbl) ?? [];
        list.push({ file: file.name, line: idx + 1 });
        localLabels.set(lbl, list);
      }

      // Accesso diretto ai registri hardware nel codice di gioco
      if (!file.name.includes('config') && !file.name.includes('sprites')) {
        if (/\b(sta|stx|sty)\s+(VIC_|SID_|CIA1_|\$D0|\$D4|\$DC)/.test(noComment)) {
          hasDirectVicAccess = true;
          diagnostics.push({
            severity: 'warning',
            file: file.name,
            line: idx + 1,
            message: `Accesso hardware diretto (${noComment}): usa le API dell'engine per mantenere il gioco portabile.`,
          });
        }
      }

      // Controllo !scr con lettere maiuscole (trappola PETSCII ACME)
      const scrMatch = noComment.match(/!scr\s+"([^"]+)"/);
      if (scrMatch && /[A-Z]/.test(scrMatch[1])) {
        diagnostics.push({
          severity: 'warning',
          file: file.name,
          line: idx + 1,
          message: `Stringa !scr con maiuscole ("${scrMatch[1]}"): in ACME le maiuscole producono caratteri grafici PETSCII. Scrivi in minuscolo.`,
        });
      }
    });
  }

  if (engineIncludedCount === 0) {
    diagnostics.push({
      severity: 'error',
      file: `${project.prefix}_main.asm`,
      message: 'Manca !src "engine.asm": il gioco non include la libreria dell’engine.',
    });
  } else if (engineIncludedCount > 1) {
    diagnostics.push({
      severity: 'error',
      file: `${project.prefix}_main.asm`,
      message: `engine.asm è incluso ${engineIncludedCount} volte: ACME richiede che sia incluso una sola volta.`,
    });
  }

  for (const [label, occurrences] of localLabels.entries()) {
    if (occurrences.length > 1) {
      diagnostics.push({
        severity: 'error',
        file: occurrences.map((o) => `${o.file}:${o.line}`).join(', '),
        message: `Label locale duplicata "${label}": in ACME i label .nome sono condivisi tra tutti i file inclusi.`,
      });
    }
  }

  if (project.usesSprites && !hasSpriteOrigin) {
    diagnostics.push({
      severity: 'warning',
      file: `${project.prefix}_sprites.asm`,
      message: 'Nessuna sezione * = $2000 trovata per i blocchi sprite ($80+).',
    });
  }

  if (!hasDirectVicAccess && diagnostics.length === 0) {
    diagnostics.push({
      severity: 'info',
      file: `${project.prefix}_main.asm`,
      message: `Verifica statica superata: 0 label locali duplicate, 1 inclusione engine.asm, pronto per acme -f cbm.`,
    });
  }

  return diagnostics;
}

export interface WizardProjectConfig {
  title: string;
  slug: string;
  prefix: string;
  description: string;
  borderColor: number;
  bgColor: number;
  textColor: number;
  titleLine1: string;
  titleLine2: string;
  usesSprites: boolean;
  usesSid: boolean;
  usesInput: boolean;
  playerStartX: number;
  playerStartY: number;
  playerColor: number;
  playerSpeed: number;
  sfxKind: 'laser' | 'explosion' | 'ufo' | 'blip';
  spritePixels: number[][];
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
