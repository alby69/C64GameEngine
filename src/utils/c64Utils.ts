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

export function generateProjectFromWizard(cfg: WizardProjectConfig): GameProject {
  const slug = cfg.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-|-$/g, '') || 'nuovo-gioco';
  const p = cfg.prefix.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'gm';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const borderConst = C64_PALETTE[cfg.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[cfg.bgColor]?.constant ?? 'COLOR_BLACK';
  const textConst = C64_PALETTE[cfg.textColor]?.constant ?? 'COLOR_WHITE';
  const playerConst = C64_PALETTE[cfg.playerColor]?.constant ?? 'COLOR_LIGHTGREEN';
  const sfxConst =
    cfg.sfxKind === 'laser'
      ? 'SID_SFX_LASER'
      : cfg.sfxKind === 'explosion'
      ? 'SID_SFX_EXPLOSION'
      : cfg.sfxKind === 'ufo'
      ? 'SID_SFX_UFO'
      : 'SID_SFX_BLIP';

  const line1Lower = cfg.titleLine1.toLowerCase().replace(/"/g, "'");
  const line2Lower = cfg.titleLine2.toLowerCase().replace(/"/g, "'");

  const configContent = `; =============================================================================
; ${cfg.title.toUpperCase()} - ${p}_config.inc
; =============================================================================
; Costanti specifiche del gioco e variabili in Zero Page ($20 - $7F).
; Regola dell'engine: nessuna costante hardware ($D000-$DC0F) va qui dentro.
; =============================================================================

; Colori e layout
${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}
${P}_PLAYER_COLOR    = ${playerConst}

; Blocchi sprite ($2000 / 64 = $80)
${P}_BLOCK_PLAYER    = $80

; Parametri giocatore
${P}_PLAYER_START_X  = ${cfg.playerStartX}
${P}_PLAYER_START_Y  = ${cfg.playerStartY}
${P}_PLAYER_MIN_X    = 24
${P}_PLAYER_MAX_X    = 230
${P}_PLAYER_SPEED    = ${cfg.playerSpeed}

; Stati macchina a stati finiti
${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1

; Zero Page del gioco ($20 - $7F riservata ai giochi)
${P}_STATE           = $20
${P}_PLAYER_X        = $21
${P}_PLAYER_Y        = $22
${P}_SLOT_PLAYER     = $23
${P}_FRAME           = $24
`;

  const mainContent = `; =============================================================================
; ${cfg.title.toUpperCase()} - ${p}_main.asm
; =============================================================================
; Generato dal Wizard C64 Game Engine Studio.
;
; Compilazione:
;   make game GAME=${slug}
;   acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ${p}_entry

* = $0813
; Libreria riutilizzabile (includere una sola volta)
!src "engine.asm"

* = $1800
; Configurazione e zero page del gioco
!src "${p}_config.inc"

* = $1810
${p}_entry:
    sei
    cld
    jsr ${p}_init
    cli

${p}_main_loop:
    jsr vic_wait_raster      ; 1 frame = 1 sincronizzazione raster
    jsr ${p}_update
    jmp ${p}_main_loop

; -----------------------------------------------------------------------------
; ${p}_init - Inizializza tutti i driver dell'engine e la schermata iniziale
; -----------------------------------------------------------------------------
${p}_init:
    ${cfg.usesSid ? 'jsr sid_init' : '; sid_init disabilitato dal wizard'}
    jsr vic_init
    ${cfg.usesSprites ? 'jsr sprite_init' : '; sprite_init disabilitato dal wizard'}
    ${cfg.usesInput ? 'jsr input_init' : '; input_init disabilitato dal wizard'}
    jsr text_init

    lda #${P}_BORDER_COLOR
    jsr vic_set_border
    lda #${P}_BG_COLOR
    jsr vic_set_bg

    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    jsr ${p}_draw_title
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_title - Disegna titolo e istruzioni con text.asm
; -----------------------------------------------------------------------------
${p}_draw_title:
    lda #${P}_TEXT_COLOR
    jsr text_set_color

    lda #6
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_title
    ldx #<${p}_str_title
    jsr text_print

    lda #10
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print
    rts

; -----------------------------------------------------------------------------
; ${p}_start_game - Attiva il gameplay e alloca lo sprite del giocatore
; -----------------------------------------------------------------------------
${p}_start_game:
    jsr vic_clear_screen
    lda #${P}_PLAYER_START_X
    sta ${P}_PLAYER_X
    lda #${P}_PLAYER_START_Y
    sta ${P}_PLAYER_Y
${
  cfg.usesSprites
    ? `
    jsr sprite_alloc
    sta ${P}_SLOT_PLAYER
    ldx #${P}_BLOCK_PLAYER
    jsr sprite_set_frame
    lda ${P}_SLOT_PLAYER
    ldx #${P}_PLAYER_COLOR
    jsr sprite_set_color
    lda ${P}_SLOT_PLAYER
    ldx ${P}_PLAYER_X
    ldy ${P}_PLAYER_Y
    jsr sprite_move
    lda ${P}_SLOT_PLAYER
    jsr sprite_enable`
    : '    ; Nessuno sprite configurato'
}
    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

; -----------------------------------------------------------------------------
; ${p}_update - Logica per frame
; -----------------------------------------------------------------------------
${p}_update:
    inc ${P}_FRAME
${
  cfg.usesInput
    ? `    jsr input_read_joy_any
    jsr input_read_kbd`
    : ''
}
    lda ${P}_STATE
    cmp #${P}_STATE_TITLE
    beq .${p}_upd_title
    jmp .${p}_upd_play

.${p}_upd_title:
${
  cfg.usesInput
    ? `    lda #JOY_FIRE
    jsr input_is_pressed
    bne .${p}_go_play
    lda INPUT_KEY
    cmp #$20
    bne .${p}_upd_done
.${p}_go_play:
    jsr ${p}_start_game`
    : `    ; Aggiungi qui l'avvio del gioco`
}
.${p}_upd_done:
    rts

.${p}_upd_play:
${
  cfg.usesInput && cfg.usesSprites
    ? `    lda #JOY_LEFT
    jsr input_is_pressed
    beq .${p}_chk_right
    lda ${P}_PLAYER_X
    sec
    sbc #${P}_PLAYER_SPEED
    cmp #${P}_PLAYER_MIN_X
    bcc .${p}_chk_right
    sta ${P}_PLAYER_X
.${p}_chk_right:
    lda #JOY_RIGHT
    jsr input_is_pressed
    beq .${p}_chk_fire
    lda ${P}_PLAYER_X
    clc
    adc #${P}_PLAYER_SPEED
    cmp #${P}_PLAYER_MAX_X
    bcs .${p}_chk_fire
    sta ${P}_PLAYER_X
.${p}_chk_fire:
    lda #JOY_FIRE
    ldx #12
    jsr input_debounce
    beq .${p}_sync_spr
${cfg.usesSid ? `    lda #${sfxConst}\n    jsr sid_play_sfx` : ''}
.${p}_sync_spr:
    lda ${P}_SLOT_PLAYER
    ldx ${P}_PLAYER_X
    ldy ${P}_PLAYER_Y
    jsr sprite_move`
    : '    ; Aggiorna entita di gioco qui'
}
${cfg.usesSid ? '    jsr sid_tick' : ''}
    rts

; Stringhe PETSCII in minuscolo (ACME le converte nei codici schermo corretti)
${p}_str_title:
    !scr "${line1Lower}", 0
${p}_str_hint:
    !scr "${line2Lower}", 0

${cfg.usesSprites ? `; Dati grafici degli sprite (devono stare per ultimi: impongono * = $2000)\n!src "${p}_sprites.asm"` : ''}
`;

  const files: VirtualFile[] = [
    {
      id: `${slug}-main`,
      path: `games/${slug}/${p}_main.asm`,
      name: `${p}_main.asm`,
      folder: 'game',
      content: mainContent,
    },
    {
      id: `${slug}-cfg`,
      path: `games/${slug}/${p}_config.inc`,
      name: `${p}_config.inc`,
      folder: 'game',
      content: configContent,
    },
  ];

  if (cfg.usesSprites) {
    const spritesContent = `; =============================================================================
; ${cfg.title.toUpperCase()} - ${p}_sprites.asm
; =============================================================================
; Dati grafici 24x21 hires (64 byte per blocco, caricati a $2000).
; =============================================================================
* = $2000

${spriteGridToAcmeAsm(`${p}_sprite_player`, cfg.spritePixels, 0)}
`;
    files.push({
      id: `${slug}-spr`,
      path: `games/${slug}/${p}_sprites.asm`,
      name: `${p}_sprites.asm`,
      folder: 'game',
      content: spritesContent,
    });
  }

  return {
    id: slug,
    slug,
    prefix: p,
    title: cfg.title,
    description: cfg.description,
    borderColor: cfg.borderColor,
    bgColor: cfg.bgColor,
    textColor: cfg.textColor,
    usesSprites: cfg.usesSprites,
    usesSid: cfg.usesSid,
    usesInput: cfg.usesInput,
    titleLine1: cfg.titleLine1.toUpperCase(),
    titleLine2: cfg.titleLine2.toUpperCase(),
    isBuiltIn: false,
    files,
  };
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
