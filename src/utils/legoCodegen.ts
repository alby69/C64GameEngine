import { C64_PALETTE, GameProject, VirtualFile } from '../core/c64Types';
import {
  LEGO_COMPONENT_CATALOG,
  LegoComponentInstance,
  LegoProjectManifest,
  LegoRule,
  LegoRuleTrigger,
  migrateManifestV1ToV2,
} from '../data/legoRegistry';
import { createInitialCharset, PONG_GLYPH_BYTES } from '../core/baseCharset';
import {
  createEmptySpriteGrid,
  parseSpritesFromAsm,
  spriteGridToAcmeAsm,
  WizardProjectConfig,
} from './c64Utils';

type PresetSpriteKind = 'player' | 'enemy' | 'vehicle' | 'bullet' | 'paddle_ply' | 'paddle_cpu' | 'ball';

function createPresetSpriteGrid(kind: PresetSpriteKind): number[][] {
  const g = createEmptySpriteGrid();
  const drawRows = (rows: string[], ox: number, oy: number) => {
    rows.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) {
        if (line[dx] === '#' && oy + dy < 21 && ox + dx < 24) {
          g[oy + dy][ox + dx] = 1;
        }
      }
    });
  };

  if (kind === 'paddle_ply') {
    drawRows(
      [
        '.######.',
        '########',
        '##....##',
        '##.##.##',
        '##.##.##',
        '########',
        '##.##.##',
        '##.##.##',
        '########',
        '##.##.##',
        '##.##.##',
        '########',
        '##.##.##',
        '##.##.##',
        '########',
        '##.##.##',
        '##.##.##',
        '##....##',
        '########',
        '.######.',
      ],
      8,
      0
    );
  } else if (kind === 'paddle_cpu') {
    drawRows(
      [
        '.######.',
        '########',
        '###..###',
        '##.##.##',
        '##.##.##',
        '########',
        '###..###',
        '##....##',
        '##.##.##',
        '##....##',
        '###..###',
        '########',
        '##.##.##',
        '##.##.##',
        '###..###',
        '########',
        '##.##.##',
        '###..###',
        '########',
        '.######.',
      ],
      8,
      0
    );
  } else if (kind === 'ball') {
    drawRows(
      [
        '...####...',
        '.########.',
        '####..####',
        '###....###',
        '##########',
        '##########',
        '##########',
        '.########.',
        '.########.',
        '...####...',
      ],
      7,
      5
    );
  } else if (kind === 'player') {
    drawRows(
      [
        '....##....',
        '...####...',
        '...####...',
        '..######..',
        '.########.',
        '##########',
        '###.##.###',
        '##..##..##',
        '....##....',
      ],
      7,
      6
    );
  } else if (kind === 'enemy') {
    drawRows(
      [
        '..#....#..',
        '...#..#...',
        '..######..',
        '.##.##.##.',
        '##########',
        '#.######.#',
        '#.#....#.#',
        '...##.##..',
      ],
      7,
      6
    );
  } else if (kind === 'vehicle') {
    drawRows(
      [
        '..######..',
        '.########.',
        '##########',
        '##.####.##',
        '##########',
        '.##....##.',
      ],
      7,
      7
    );
  } else {
    drawRows(['##', '##', '##', '##', '##', '##'], 11, 7);
  }
  return g;
}

export function parseLegoManifest(project: GameProject): LegoProjectManifest | null {
  const manifestFile = project.files.find((f) => f.name === 'project.json');
  if (!manifestFile) return null;
  try {
    const parsed = JSON.parse(manifestFile.content) as LegoProjectManifest;
    if (!parsed || !Array.isArray(parsed.components) || !Array.isArray(parsed.rules)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function inferLegoManifestFromProject(project: GameProject): LegoProjectManifest {
  const existing = parseLegoManifest(project);
  if (existing) return existing;

  return {
    schemaVersion: 1,
    projectName: project.title,
    slug: project.slug,
    prefix: project.prefix,
    description: project.description,
    templateId: 'minimal-arcade',
    screen: {
      borderColor: project.borderColor,
      bgColor: project.bgColor,
      textColor: project.textColor,
      titleLine1: project.titleLine1 || project.title.toUpperCase(),
      titleLine2: project.titleLine2 || 'PREMI SPAZIO O FIRE PER GIOCARE',
    },
    components: [
      {
        id: 'ply_inferred',
        type: 'PlayerEntity',
        label: 'Giocatore Principale',
        x: 152,
        y: 196,
        color: 13,
        spriteSlot: 0,
        params: { speed: 3, inputMapping: 'JOY_ANY', movementAxis: 'horizontal' },
      },
      {
        id: 'hud_inferred',
        type: 'ScoreHUD',
        label: 'HUD Punteggio',
        x: 32,
        y: 52,
        color: project.textColor || 1,
        spriteSlot: 0,
        params: { hudRow: 1, initialLives: 3 },
      },
    ],
    rules: [
      {
        id: 'r_inferred_fire',
        enabled: true,
        label: 'Fuoco -> Suono Blip SID',
        trigger: 'on_fire',
        actions: [{ type: 'play_sfx', sfxKind: 'blip' }],
      },
    ],
  };
}

export function extractCustomHooks(asm: string): Record<string, string> {
  const hooks: Record<string, string> = {};
  const re = /^[ \t]*;\s*@custom-begin\s+([a-zA-Z0-9_-]+)[ \t]*\r?\n([\s\S]*?)^[ \t]*;\s*@custom-end\s+\1\b/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(asm)) !== null) {
    hooks[match[1]] = match[2].replace(/\r?\n$/, '');
  }
  return hooks;
}

export function renderCustomHook(id: string, preservedHooks: Record<string, string>): string {
  const body = preservedHooks[id];
  if (body && body.length > 0) {
    return `; @custom-begin ${id}\n${body}\n; @custom-end ${id}`;
  }
  return `; @custom-begin ${id}\n; @custom-end ${id}`;
}

export function wizardConfigToManifest(cfg: WizardProjectConfig): LegoProjectManifest {
  const components: LegoComponentInstance[] = [];
  const rules: LegoRule[] = [];

  if (cfg.usesSprites) {
    components.push({
      id: 'ply_1',
      type: 'PlayerEntity',
      label: 'Giocatore',
      x: cfg.playerStartX,
      y: cfg.playerStartY,
      color: cfg.playerColor,
      spriteSlot: 0,
      params: {
        speed: cfg.playerSpeed,
        inputMapping: cfg.usesInput ? 'JOY_ANY' : 'JOY_2',
        movementAxis: 'horizontal',
      },
    });
  }

  components.push({
    id: 'hud_1',
    type: 'ScoreHUD',
    label: 'HUD Punteggio',
    x: 32,
    y: 52,
    color: cfg.textColor,
    spriteSlot: 0,
    params: { hudRow: 1, initialLives: 3 },
  });

  if (cfg.usesSid) {
    rules.push({
      id: 'r_wiz_sfx',
      enabled: true,
      label: `Fuoco -> Audio ${cfg.sfxKind.toUpperCase()}`,
      trigger: 'on_fire',
      actions: [{ type: 'play_sfx', sfxKind: cfg.sfxKind }],
    });
  }

  return migrateManifestV1ToV2({
    schemaVersion: 2,
    projectName: cfg.title,
    slug: cfg.slug,
    prefix: cfg.prefix,
    description: cfg.description,
    templateId: 'minimal-arcade',
    screen: {
      borderColor: cfg.borderColor,
      bgColor: cfg.bgColor,
      textColor: cfg.textColor,
      titleLine1: cfg.titleLine1,
      titleLine2: cfg.titleLine2,
    },
    components,
    rules,
  });
}

function sfxEnumConst(kind?: string): string {
  switch (kind) {
    case 'explosion':
      return 'SID_SFX_EXPLOSION';
    case 'ufo':
      return 'SID_SFX_UFO';
    case 'blip':
      return 'SID_SFX_BLIP';
    default:
      return 'SID_SFX_LASER';
  }
}

function getRulesForTrigger(rules: LegoRule[], trigger: LegoRuleTrigger): LegoRule[] {
  return rules.filter((r) => r.enabled && r.trigger === trigger);
}

function buildPongCharsetAsm(projectName: string, p: string): string {
  const baseTiles = createInitialCharset();
  const byId = new Map<number, number[]>();
  for (const t of baseTiles) {
    if (t.id < 64) {
      byId.set(
        t.id,
        t.pixels.map((row) => parseInt(row.join(''), 2))
      );
    }
  }
  byId.set(0x28, [0x0c, 0x18, 0x30, 0x30, 0x30, 0x18, 0x0c, 0x00]); // (
  byId.set(0x29, [0x30, 0x18, 0x0c, 0x0c, 0x0c, 0x18, 0x30, 0x00]); // )
  for (const [idStr, bytes] of Object.entries(PONG_GLYPH_BYTES)) {
    byId.set(Number(idStr), bytes);
  }

  const rows: string[] = [];
  for (let id = 0; id <= 0x4d; id++) {
    const bytes = byId.get(id) ?? [0, 0, 0, 0, 0, 0, 0, 0];
    const hexList = bytes.map((b) => `$${b.toString(16).toUpperCase().padStart(2, '0')}`).join(', ');
    const hexId = `$${id.toString(16).toUpperCase().padStart(2, '0')}`;
    rows.push(`    !byte ${hexList} ; char ${hexId}`);
  }

  return `; =============================================================================
; ${projectName.toUpperCase()} - ${p}_charset.asm
; =============================================================================
; Charset custom 8x8 posizionato a $3000 ($D018 = $1C tramite vic_set_charset_3000).
; Include font C64 (0..63) + tessere campo Ping Pong ($40..$4D: sponde, rete, coppa).
; =============================================================================
* = $3000

${p}_charset_data:
${rows.join('\n')}
`;
}

function generatePongProjectFromManifest(
  manifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const slug =
    manifest.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '') || 'ping-pong';
  const p =
    manifest.prefix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || 'pp';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const plyComp = manifest.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer');
  const cpuComp = manifest.components.find((c) => c.type === 'CpuPaddle');
  const ballComp = manifest.components.find((c) => c.type === 'BallEntity');
  const hudComp = manifest.components.find((c) => c.type === 'ScoreHUD');

  const borderConst = C64_PALETTE[manifest.screen.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[manifest.screen.bgColor]?.constant ?? 'COLOR_BLUE';
  const textConst = C64_PALETTE[manifest.screen.textColor]?.constant ?? 'COLOR_WHITE';

  const plySpeed = Math.max(1, Math.min(6, Math.round(plyComp?.params.speed ?? 3)));
  const plyColorConst = C64_PALETTE[plyComp?.color ?? 13]?.constant ?? 'COLOR_LIGHTGREEN';
  const plyX = Math.max(28, Math.min(80, Math.round(plyComp?.x ?? 36)));

  const cpuSpeed = Math.max(1, Math.min(5, Math.round(cpuComp?.params.speed ?? 2)));
  const cpuColorConst = C64_PALETTE[cpuComp?.color ?? 10]?.constant ?? 'COLOR_LIGHTRED';
  const cpuX = Math.max(264, Math.min(308, Math.round(cpuComp?.x ?? 296)));

  const ballSpeed = Math.max(2, Math.min(6, Math.round(ballComp?.params.speed ?? 3)));
  const ballColorConst = C64_PALETTE[ballComp?.color ?? 7]?.constant ?? 'COLOR_YELLOW';
  const ballSfxConst = sfxEnumConst(ballComp?.params.sfxKind ?? 'blip');
  const winPoints = Math.max(1, Math.min(9, Math.round(hudComp?.params.initialLives ?? 9)));

  const line1Lower = (manifest.screen.titleLine1 || 'PING PONG 2D - C64 EDITION')
    .toLowerCase()
    .slice(0, 32)
    .replace(/"/g, "'");
  const line2Lower = (manifest.screen.titleLine2 || 'PREMI SPAZIO O FUOCO PER GIOCARE')
    .toLowerCase()
    .slice(0, 34)
    .replace(/"/g, "'");

  const existingMainFile = existingProject?.files.find((f) => f.name.endsWith('_main.asm'));
  const preservedHooks = existingMainFile ? extractCustomHooks(existingMainFile.content) : {};

  const existingSprFile = existingProject?.files.find((f) => f.name.includes('sprites'));
  const parsedSprites = existingSprFile ? parseSpritesFromAsm(existingSprFile.content) : [];
  const plyPixels = customPlayerPixels ?? parsedSprites[0]?.pixels ?? createPresetSpriteGrid('paddle_ply');
  const cpuPixels = parsedSprites[1]?.pixels ?? createPresetSpriteGrid('paddle_cpu');
  const ballPixels = parsedSprites[2]?.pixels ?? createPresetSpriteGrid('ball');

  const spriteAsm = `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_sprites.asm
; =============================================================================
; Dati sprite 24x21 ($2000+):
;   $80: Racchetta Giocatore (espansa 2x in Y = 42px via $D017)
;   $81: Racchetta Computer  (espansa 2x in Y = 42px via $D017)
;   $82: Palla Ping Pong 10x10 con riflesso
; =============================================================================
* = $2000

${spriteGridToAcmeAsm(`${p}_spr_paddle_ply`, plyPixels, 0)}

${spriteGridToAcmeAsm(`${p}_spr_paddle_cpu`, cpuPixels, 1)}

${spriteGridToAcmeAsm(`${p}_spr_ball`, ballPixels, 2)}
`;

  const charsetAsm = buildPongCharsetAsm(manifest.projectName, p);

  const configContent = `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_config.inc
; =============================================================================
; Generato dal Wizard Lego System (template pong-arena).
; Moduli attivi: vic_driver.asm, sprite_mgr.asm, input.asm, sid_driver.asm, text.asm
; =============================================================================

${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}

${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1
${P}_STATE_GAMEOVER  = 2

${P}_WIN_SCORE       = ${winPoints}
${P}_COURT_MIN_Y     = 74
${P}_COURT_MAX_Y     = 194

${P}_PLY_X           = ${plyX}
${P}_PLY_SPEED       = ${plySpeed}
${P}_PLY_COLOR       = ${plyColorConst}
${P}_PLY_BLOCK       = $80

${P}_CPU_X_LO        = $${(cpuX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_CPU_X_HI        = ${(cpuX >> 8) & 1}
${P}_CPU_SPEED       = ${cpuSpeed}
${P}_CPU_COLOR       = ${cpuColorConst}
${P}_CPU_BLOCK       = $81

${P}_BALL_SPEED      = ${ballSpeed}
${P}_BALL_COLOR      = ${ballColorConst}
${P}_BALL_BLOCK      = $82
${P}_BALL_SFX        = ${ballSfxConst}

; Zero Page allocata senza conflitti ($20-$30):
${P}_STATE           = $20
${P}_FRAME           = $21
${P}_PLY_SCORE       = $22
${P}_CPU_SCORE       = $23
${P}_WINNER          = $24
${P}_WAIT_FIRE       = $25
${P}_SERVE_CD        = $26
${P}_SERVE_DIR       = $27
${P}_PLY_Y           = $28
${P}_PLY_SLOT        = $29
${P}_CPU_Y           = $2A
${P}_CPU_SLOT        = $2B
${P}_BALL_X_LO       = $2C
${P}_BALL_X_HI       = $2D
${P}_BALL_Y          = $2E
${P}_BALL_VX         = $2F
${P}_BALL_VY         = $30
${P}_BALL_SLOT       = $31
`;

  const mainContent = `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_main.asm
; =============================================================================
; Gioco 2D di Ping Pong (Giocatore vs CPU) generato dal Wizard C64GameEngine.
; Compilazione:
;   acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ${p}_entry

* = $0813
!src "engine.asm"
!src "${p}_config.inc"

* = $2000
!src "${p}_sprites.asm"

* = $2400
${p}_entry:
    sei
    cld
    jsr ${p}_init
    cli

${p}_main_loop:
    jsr vic_wait_raster
    jsr ${p}_update
    jmp ${p}_main_loop

; -----------------------------------------------------------------------------
; ${p}_init - Setup VIC-II, charset custom $3000 e audio SID
; -----------------------------------------------------------------------------
${p}_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init
    jsr vic_set_charset_3000

    lda #${P}_BORDER_COLOR
    jsr vic_set_border
    lda #${P}_BG_COLOR
    jsr vic_set_bg

    lda #$00
    sta ${P}_PLY_SCORE
    sta ${P}_CPU_SCORE
    sta ${P}_SERVE_DIR
    sta ${P}_WAIT_FIRE
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    jsr ${p}_draw_title
${renderCustomHook('init', preservedHooks)}
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_court - Disegna il tavolo da Ping Pong con sponde e rete ($40..$4D)
; -----------------------------------------------------------------------------
${p}_draw_court:
    jsr vic_clear_screen

    ; Row 0: cornice superiore tabellone ($4D)
    lda #0
    ldx #1
    jsr text_gotoxy
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #38
.${p}_top_bar:
    txa
    pha
    lda #$4D
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_top_bar

    ; Row 2: sponda superiore tavolo ($40 + $41 + $49 + $42)
    lda #2
    ldx #1
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$40
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #18
.${p}_tr_l:
    txa
    pha
    lda #$41
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_tr_l
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$49
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #17
.${p}_tr_r:
    txa
    pha
    lda #$41
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_tr_r
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$42
    jsr text_putc

    ; Rows 3..22: linee fondo campo (col 1 e 38) e rete centrale (col 20)
    ldy #3
.${p}_field_row:
    tya
    pha
    ldx #1
    jsr text_gotoxy
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #$43
    jsr text_putc

    pla
    pha
    ldx #20
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$48
    jsr text_putc

    pla
    pha
    ldx #38
    jsr text_gotoxy
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #$44
    jsr text_putc

    pla
    tay
    iny
    cpy #23
    bne .${p}_field_row

    ; Segni geometrici di servizio sul tavolo blu
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #12
    ldx #10
    jsr text_gotoxy
    lda #$4C
    jsr text_putc
    lda #12
    ldx #30
    jsr text_gotoxy
    lda #$4C
    jsr text_putc
    lda #7
    ldx #10
    jsr text_gotoxy
    lda #$4A
    jsr text_putc
    lda #17
    ldx #10
    jsr text_gotoxy
    lda #$4A
    jsr text_putc
    lda #7
    ldx #30
    jsr text_gotoxy
    lda #$4A
    jsr text_putc
    lda #17
    ldx #30
    jsr text_gotoxy
    lda #$4A
    jsr text_putc

    ; Row 23: sponda inferiore tavolo ($45 + $46 + $49 + $47)
    lda #23
    ldx #1
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$45
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #18
.${p}_br_l:
    txa
    pha
    lda #$46
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_br_l
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$49
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #17
.${p}_br_r:
    txa
    pha
    lda #$46
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_br_r
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$47
    jsr text_putc

    ; Row 24: controlli in basso
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #24
    ldx #3
    jsr text_gotoxy
    lda #>${p}_str_footer
    ldx #<${p}_str_footer
    jsr text_print

    jsr ${p}_draw_hud
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_hud - Tabellone segnapunti TU vs CPU su riga 1
; -----------------------------------------------------------------------------
${p}_draw_hud:
    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #1
    ldx #2
    jsr text_gotoxy
    lda #>${p}_str_ply
    ldx #<${p}_str_ply
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda ${P}_PLY_SCORE
    jsr ${p}_print_2bcd

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #1
    ldx #12
    jsr text_gotoxy
    lda #$4B
    jsr text_putc
    lda #1
    ldx #14
    jsr text_gotoxy
    lda #>${p}_str_hdr
    ldx #<${p}_str_hdr
    jsr text_print
    lda #1
    ldx #27
    jsr text_gotoxy
    lda #$4B
    jsr text_putc

    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #1
    ldx #31
    jsr text_gotoxy
    lda #>${p}_str_cpu
    ldx #<${p}_str_cpu
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda ${P}_CPU_SCORE
    jsr ${p}_print_2bcd
    rts

${p}_print_2bcd:
    pha
    lsr
    lsr
    lsr
    lsr
    ora #$30
    jsr text_putc
    pla
    and #$0F
    ora #$30
    jsr text_putc
    rts

; -----------------------------------------------------------------------------
; ${p}_clear_banner - Pulisce fascia centrale per titolo / fine partita
; -----------------------------------------------------------------------------
${p}_clear_banner:
    ldy #8
.${p}_cb_row:
    tya
    pha
    ldx #4
    ldy #32
    jsr text_clear_area
    pla
    tay
    iny
    cpy #17
    bne .${p}_cb_row
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_title - Tavolo + pannello titolo centrale
; -----------------------------------------------------------------------------
${p}_draw_title:
    jsr sprite_hide_all
    jsr ${p}_draw_court
    jsr ${p}_clear_banner

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #9
    ldx #6
    jsr text_gotoxy
    lda #>${p}_str_title
    ldx #<${p}_str_title
    jsr text_print

    lda #COLOR_WHITE
    jsr text_set_color
    lda #11
    ldx #5
    jsr text_gotoxy
    lda #>${p}_str_vs
    ldx #<${p}_str_vs
    jsr text_print

    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #13
    ldx #6
    jsr text_gotoxy
    lda #>${p}_str_ctrl
    ldx #<${p}_str_ctrl
    jsr text_print

    lda #COLOR_CYAN
    jsr text_set_color
    lda #15
    ldx #5
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_gameover - Banner vittoria finale
; -----------------------------------------------------------------------------
${p}_draw_gameover:
    jsr sprite_hide_all
    jsr ${p}_draw_hud
    jsr ${p}_clear_banner

    lda ${P}_WINNER
    bne .${p}_go_cpu
    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #10
    ldx #8
    jsr text_gotoxy
    lda #>${p}_str_win_ply
    ldx #<${p}_str_win_ply
    jsr text_print
    jmp .${p}_go_sub
.${p}_go_cpu:
    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #10
    ldx #8
    jsr text_gotoxy
    lda #>${p}_str_win_cpu
    ldx #<${p}_str_win_cpu
    jsr text_print
.${p}_go_sub:
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #14
    ldx #5
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print

    lda #30
    sta ${P}_WAIT_FIRE
    lda #${P}_STATE_GAMEOVER
    sta ${P}_STATE
    rts

; -----------------------------------------------------------------------------
; ${p}_start_game - Alloca i 3 sprite ($80, $81, $82) e avvia la partita
; -----------------------------------------------------------------------------
${p}_start_game:
    jsr ${p}_draw_court
    jsr sprite_init

    lda #$00
    sta ${P}_PLY_SCORE
    sta ${P}_CPU_SCORE
    sta ${P}_SERVE_DIR
    jsr ${p}_draw_hud

    ; Espandi in altezza Y (42px) le due racchette (slot 0 e slot 1)
    lda #$03
    sta VIC_SPR_EXP_Y

    ; Slot 0: Racchetta Giocatore (sinistra)
    lda #134
    sta ${P}_PLY_Y
    jsr sprite_alloc
    sta ${P}_PLY_SLOT
    ldx #${P}_PLY_BLOCK
    jsr sprite_set_frame
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_COLOR
    jsr sprite_set_color
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_X
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    jsr sprite_enable

    ; Slot 1: Racchetta CPU (destra)
    lda #134
    sta ${P}_CPU_Y
    jsr sprite_alloc
    sta ${P}_CPU_SLOT
    ldx #${P}_CPU_BLOCK
    jsr sprite_set_frame
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_COLOR
    jsr sprite_set_color
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_LO
    ldy ${P}_CPU_Y
    jsr sprite_move
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_HI
    jsr sprite_set_msb
    lda ${P}_CPU_SLOT
    jsr sprite_enable

    ; Slot 2: Palla
    jsr sprite_alloc
    sta ${P}_BALL_SLOT
    ldx #${P}_BALL_BLOCK
    jsr sprite_set_frame
    lda ${P}_BALL_SLOT
    ldx #${P}_BALL_COLOR
    jsr sprite_set_color
    jsr ${p}_reset_ball
    lda ${P}_BALL_SLOT
    jsr sprite_enable

    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

${p}_reset_ball:
    lda #168
    sta ${P}_BALL_X_LO
    lda #$00
    sta ${P}_BALL_X_HI
    lda #144
    sta ${P}_BALL_Y

    lda ${P}_SERVE_DIR
    eor #$01
    sta ${P}_SERVE_DIR
    bne .${p}_srv_left
    lda #${P}_BALL_SPEED
    sta ${P}_BALL_VX
    lda #$01
    sta ${P}_BALL_VY
    jmp .${p}_srv_sync
.${p}_srv_left:
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_BALL_VX
    lda #$FF
    sta ${P}_BALL_VY
.${p}_srv_sync:
    lda #28
    sta ${P}_SERVE_CD
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_LO
    ldy ${P}_BALL_Y
    jsr sprite_move
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_HI
    jsr sprite_set_msb
    rts

; -----------------------------------------------------------------------------
; ${p}_update - Ciclo principale per frame
; -----------------------------------------------------------------------------
${p}_update:
    inc ${P}_FRAME
    jsr input_read_joy_any
    jsr input_read_kbd

    lda ${P}_STATE
    cmp #${P}_STATE_PLAYING
    beq .${p}_upd_play
    jmp .${p}_upd_wait_start

.${p}_upd_wait_start:
    lda ${P}_WAIT_FIRE
    beq .${p}_chk_fire_start
    dec ${P}_WAIT_FIRE
    rts
.${p}_chk_fire_start:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .${p}_do_start
    lda INPUT_KEY
    cmp #$20
    bne .${p}_wait_done
.${p}_do_start:
    jsr ${p}_start_game
.${p}_wait_done:
    rts

.${p}_upd_play:
    ; --- 1. Movimento Racchetta Giocatore (Su/Giu o W/S) ---
    lda #JOY_UP
    jsr input_is_pressed
    beq .${p}_chk_ply_dn
    lda ${P}_PLY_Y
    sec
    sbc #${P}_PLY_SPEED
    cmp #${P}_COURT_MIN_Y
    bcs .${p}_ply_set_u
    lda #${P}_COURT_MIN_Y
.${p}_ply_set_u:
    sta ${P}_PLY_Y
.${p}_chk_ply_dn:
    lda #JOY_DOWN
    jsr input_is_pressed
    beq .${p}_sync_ply
    lda ${P}_PLY_Y
    clc
    adc #${P}_PLY_SPEED
    cmp #${P}_COURT_MAX_Y
    bcc .${p}_ply_set_d
    lda #${P}_COURT_MAX_Y
.${p}_ply_set_d:
    sta ${P}_PLY_Y
.${p}_sync_ply:
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_X
    ldy ${P}_PLY_Y
    jsr sprite_move

    ; --- 2. IA Racchetta Computer (insegue palla Y con deadzone +-4) ---
    lda ${P}_BALL_VX
    bmi .${p}_cpu_center
    lda ${P}_BALL_Y
    sec
    sbc #12
    bcs .${p}_cpu_target_ok
    lda #${P}_COURT_MIN_Y
    jmp .${p}_cpu_target_ok
.${p}_cpu_center:
    lda #134
.${p}_cpu_target_ok:
    sta ZP_TMP
    sec
    sbc ${P}_CPU_Y
    bpl .${p}_cpu_diff_pos
    eor #$FF
    clc
    adc #$01
.${p}_cpu_diff_pos:
    cmp #$04
    bcc .${p}_sync_cpu
    lda ZP_TMP
    cmp ${P}_CPU_Y
    bcc .${p}_cpu_up
    lda ${P}_CPU_Y
    clc
    adc #${P}_CPU_SPEED
    cmp #${P}_COURT_MAX_Y
    bcc .${p}_cpu_store
    lda #${P}_COURT_MAX_Y
    jmp .${p}_cpu_store
.${p}_cpu_up:
    lda ${P}_CPU_Y
    sec
    sbc #${P}_CPU_SPEED
    cmp #${P}_COURT_MIN_Y
    bcs .${p}_cpu_store
    lda #${P}_COURT_MIN_Y
.${p}_cpu_store:
    sta ${P}_CPU_Y
.${p}_sync_cpu:
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_LO
    ldy ${P}_CPU_Y
    jsr sprite_move
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_HI
    jsr sprite_set_msb

    ; --- 3. Pausa servizio tra un punto e l'altro ---
    lda ${P}_SERVE_CD
    beq .${p}_move_ball
    dec ${P}_SERVE_CD
    beq .${p}_srv_sfx
    jmp .${p}_end_frame
.${p}_srv_sfx:
    lda #${P}_BALL_SFX
    jsr sid_play_sfx
    jmp .${p}_end_frame

.${p}_move_ball:
    ; Aggiorna X 16-bit con VX firmato
    lda ${P}_BALL_VX
    bmi .${p}_ball_x_neg
    clc
    lda ${P}_BALL_X_LO
    adc ${P}_BALL_VX
    sta ${P}_BALL_X_LO
    bcc .${p}_ball_y_upd
    inc ${P}_BALL_X_HI
    jmp .${p}_ball_y_upd
.${p}_ball_x_neg:
    clc
    lda ${P}_BALL_X_LO
    adc ${P}_BALL_VX
    sta ${P}_BALL_X_LO
    bcs .${p}_ball_y_upd
    dec ${P}_BALL_X_HI

.${p}_ball_y_upd:
    clc
    lda ${P}_BALL_Y
    adc ${P}_BALL_VY
    sta ${P}_BALL_Y
    cmp #69
    bcs .${p}_chk_bot_wall
    lda #69
    sta ${P}_BALL_Y
    jmp .${p}_bounce_y
.${p}_chk_bot_wall:
    cmp #220
    bcc .${p}_chk_ply_hit
    lda #219
    sta ${P}_BALL_Y
.${p}_bounce_y:
    lda #$00
    sec
    sbc ${P}_BALL_VY
    sta ${P}_BALL_VY
    lda #${P}_BALL_SFX
    jsr sid_play_sfx

.${p}_chk_ply_hit:
    lda ${P}_BALL_VX
    bmi .${p}_ply_x_chk
    jmp .${p}_chk_cpu_hit
.${p}_ply_x_chk:
    lda ${P}_BALL_X_HI
    beq .${p}_ply_x_lo
    jmp .${p}_chk_goals
.${p}_ply_x_lo:
    lda ${P}_BALL_X_LO
    cmp #${plyX}
    bcs .${p}_ply_x_hi_ok
    jmp .${p}_chk_goals
.${p}_ply_x_hi_ok:
    cmp #${plyX + 12}
    bcc .${p}_ply_y_chk
    jmp .${p}_chk_goals
.${p}_ply_y_chk:
    lda ${P}_PLY_Y
    sec
    sbc #14
    bcc .${p}_ply_y_bot
    cmp ${P}_BALL_Y
    beq .${p}_ply_y_bot
    bcc .${p}_ply_y_bot
    jmp .${p}_chk_goals
.${p}_ply_y_bot:
    lda ${P}_PLY_Y
    clc
    adc #38
    bcs .${p}_do_ply_hit
    cmp ${P}_BALL_Y
    bcs .${p}_do_ply_hit
    jmp .${p}_chk_goals
.${p}_do_ply_hit:
    lda #${plyX + 12}
    sta ${P}_BALL_X_LO
    lda #${P}_BALL_SPEED
    sta ${P}_BALL_VX
    lda ${P}_PLY_Y
    jsr ${p}_calc_spin
    sta ${P}_BALL_VY
    lda #SID_SFX_LASER
    jsr sid_play_sfx
    jmp .${p}_sync_ball

.${p}_chk_cpu_hit:
    lda ${P}_BALL_X_HI
    bne .${p}_cpu_x_lo
    jmp .${p}_chk_goals
.${p}_cpu_x_lo:
    lda ${P}_BALL_X_LO
    cmp #$${((cpuX - 12) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    bcs .${p}_cpu_x_hi_ok
    jmp .${p}_chk_goals
.${p}_cpu_x_hi_ok:
    cmp #$${((cpuX + 2) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    bcc .${p}_cpu_y_chk
    jmp .${p}_chk_goals
.${p}_cpu_y_chk:
    lda ${P}_CPU_Y
    sec
    sbc #14
    bcc .${p}_cpu_y_bot
    cmp ${P}_BALL_Y
    beq .${p}_cpu_y_bot
    bcc .${p}_cpu_y_bot
    jmp .${p}_chk_goals
.${p}_cpu_y_bot:
    lda ${P}_CPU_Y
    clc
    adc #38
    bcs .${p}_do_cpu_hit
    cmp ${P}_BALL_Y
    bcs .${p}_do_cpu_hit
    jmp .${p}_chk_goals
.${p}_do_cpu_hit:
    lda #$${((cpuX - 13) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    sta ${P}_BALL_X_LO
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_BALL_VX
    lda ${P}_CPU_Y
    jsr ${p}_calc_spin
    sta ${P}_BALL_VY
    lda #${P}_BALL_SFX
    jsr sid_play_sfx
    jmp .${p}_sync_ball

.${p}_chk_goals:
    ; Controlla uscita lato sinistro (Punto CPU)
    lda ${P}_BALL_X_HI
    bne .${p}_chk_goal_r
    lda ${P}_BALL_X_LO
    cmp #25
    bcs .${p}_sync_ball
    sed
    clc
    lda ${P}_CPU_SCORE
    adc #$01
    sta ${P}_CPU_SCORE
    cld
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    lda ${P}_CPU_SCORE
    cmp #${P}_WIN_SCORE
    bcc .${p}_score_cont
    lda #$01
    sta ${P}_WINNER
    jmp ${p}_draw_gameover

.${p}_chk_goal_r:
    lda ${P}_BALL_X_LO
    cmp #$42
    bcc .${p}_sync_ball
    sed
    clc
    lda ${P}_PLY_SCORE
    adc #$01
    sta ${P}_PLY_SCORE
    cld
    lda #SID_SFX_UFO
    jsr sid_play_sfx
    lda ${P}_PLY_SCORE
    cmp #${P}_WIN_SCORE
    bcc .${p}_score_cont
    lda #$00
    sta ${P}_WINNER
    jmp ${p}_draw_gameover

.${p}_score_cont:
    jsr ${p}_draw_hud
    jsr ${p}_reset_ball
    jmp .${p}_end_frame

.${p}_sync_ball:
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_LO
    ldy ${P}_BALL_Y
    jsr sprite_move
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_HI
    jsr sprite_set_msb

.${p}_end_frame:
${renderCustomHook('update_frame', preservedHooks)}
    jsr sid_tick
    rts

${renderCustomHook('subroutines', preservedHooks)}

; Calcola angolo verticale VY (-2..+2) in base all'impatto su racchetta (A = paddleY)
${p}_calc_spin:
    sta ZP_TMP
    lda ${P}_BALL_Y
    clc
    adc #10
    sec
    sbc ZP_TMP
    bmi .${p}_sp_top2
    cmp #8
    bcc .${p}_sp_top2
    cmp #16
    bcc .${p}_sp_top1
    cmp #25
    bcc .${p}_sp_mid
    cmp #33
    bcc .${p}_sp_bot1
    lda #$02
    rts
.${p}_sp_top2:
    lda #$FE
    rts
.${p}_sp_top1:
    lda #$FF
    rts
.${p}_sp_mid:
    lda ${P}_FRAME
    and #$01
    bne .${p}_sp_m1
    lda #$FF
    rts
.${p}_sp_m1:
    lda #$01
    rts
.${p}_sp_bot1:
    lda #$01
    rts

; Stringhe PETSCII minuscole (ACME converte in codici schermo C64)
${p}_str_hdr:
    !scr "ping pong 2d", 0
${p}_str_ply:
    !scr "tu ", 0
${p}_str_cpu:
    !scr "cpu ", 0
${p}_str_title:
    !scr "${line1Lower}", 0
${p}_str_vs:
    !scr "giocatore (verde) vs cpu (rosso)", 0
${p}_str_ctrl:
    !scr "w/s oppure frecce su/giu: muovi", 0
${p}_str_hint:
    !scr "${line2Lower}", 0
${p}_str_footer:
    !scr "w/s o frecce: muovi  primo a ${winPoints} vince", 0
${p}_str_win_ply:
    !scr "complimenti! hai vinto!", 0
${p}_str_win_cpu:
    !scr "la cpu ha vinto il match!", 0

!src "${p}_charset.asm"
`;

  return {
    id: existingProject?.id ?? slug,
    slug,
    prefix: p,
    title: manifest.projectName,
    description: manifest.description,
    borderColor: manifest.screen.borderColor,
    bgColor: manifest.screen.bgColor,
    textColor: manifest.screen.textColor,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: manifest.screen.titleLine1.toUpperCase(),
    titleLine2: manifest.screen.titleLine2.toUpperCase(),
    isBuiltIn: existingProject?.isBuiltIn ?? false,
    files: [
      {
        id: `${slug}-json`,
        path: `games/${slug}/project.json`,
        name: 'project.json',
        folder: 'game',
        content: JSON.stringify(manifest, null, 2),
      },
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
      {
        id: `${slug}-chr`,
        path: `games/${slug}/${p}_charset.asm`,
        name: `${p}_charset.asm`,
        folder: 'game',
        content: charsetAsm,
      },
      {
        id: `${slug}-spr`,
        path: `games/${slug}/${p}_sprites.asm`,
        name: `${p}_sprites.asm`,
        folder: 'game',
        content: spriteAsm,
      },
    ],
  };
}

/**
 * Generatore unificato: compila un manifest JSON ("Lego System") nei sorgenti ACME 6502
 * compatibili al 100% con engine.asm, allocando Zero Page ($20-$7F) e preservando gli sprite custom.
 */
export function generateProjectFromManifest(
  rawManifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const manifest = migrateManifestV1ToV2(rawManifest);
  const hasCpuPaddle = manifest.components.some((c) => c.type === 'CpuPaddle');
  const hasBall = manifest.components.some((c) => c.type === 'BallEntity');
  if (manifest.templateId === 'pong-arena' || (hasCpuPaddle && hasBall)) {
    return generatePongProjectFromManifest(manifest, existingProject, customPlayerPixels);
  }

  const existingMainFile = existingProject?.files.find((f) => f.name.endsWith('_main.asm'));
  const preservedHooks = existingMainFile ? extractCustomHooks(existingMainFile.content) : {};

  const slug =
    manifest.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '') || 'nuovo-gioco';
  const p =
    manifest.prefix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || 'lg';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const borderConst = C64_PALETTE[manifest.screen.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[manifest.screen.bgColor]?.constant ?? 'COLOR_BLACK';
  const textConst = C64_PALETTE[manifest.screen.textColor]?.constant ?? 'COLOR_WHITE';

  const playerComp = manifest.components.find(
    (c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer'
  );
  const projectileComp = manifest.components.find((c) => c.type === 'ProjectileEmitter');
  const enemyComps = manifest.components
    .filter((c) => c.type === 'SwarmSpawner' || c.type === 'TrafficPool')
    .slice(0, 5);
  const hudComp = manifest.components.find((c) => c.type === 'ScoreHUD');

  const usesSprites = Boolean(playerComp || projectileComp || enemyComps.length > 0);
  const usesCollision = Boolean(
    projectileComp ||
      enemyComps.length > 0 ||
      manifest.rules.some((r) => r.enabled && r.trigger === 'on_collision_player_enemy')
  );

  // Allocatore dinamico Zero Page ($20..$7F riservato ai giochi)
  let nextZp = 0x20;
  const zpLines: string[] = [];
  const allocZp = (sym: string, comment: string): string => {
    const addr = nextZp;
    if (nextZp < 0x7f) nextZp++;
    const hex = `$${addr.toString(16).toUpperCase().padStart(2, '0')}`;
    zpLines.push(`${sym.padEnd(20)} = ${hex}    ; ${comment}`);
    return sym;
  };

  allocZp(`${P}_STATE`, '0=Titolo, 1=Gioco');
  allocZp(`${P}_FRAME`, 'Contatore frame');
  allocZp(`${P}_SCORE_LO`, 'Punteggio BCD basso (decine/unita)');
  allocZp(`${P}_SCORE_HI`, 'Punteggio BCD alto (migliaia/centinaia)');
  allocZp(`${P}_LIVES`, 'Vite residue');
  allocZp(`${P}_WAIT_FIRE`, 'Timer antirimbalzo transizione titolo');
  allocZp(`${P}_GOAL_CD`, 'Cooldown rilevamento traguardo');

  if (playerComp) {
    allocZp(`${P}_PLY_X_LO`, 'Giocatore X (byte basso)');
    allocZp(`${P}_PLY_X_HI`, 'Giocatore X (bit 9 MSB)');
    allocZp(`${P}_PLY_Y`, 'Giocatore Y');
    allocZp(`${P}_PLY_SLOT`, 'Slot hardware VIC sprite giocatore');
    if (playerComp.type === 'PlatformerPlayer') {
      allocZp(`${P}_PLY_VY`, 'Velocita verticale salto (signed)');
      allocZp(`${P}_PLY_GROUND`, '1=a terra, 0=in salto');
    }
  }

  if (projectileComp) {
    allocZp(`${P}_BLT_ACT`, '1=proiettile attivo');
    allocZp(`${P}_BLT_X_LO`, 'Proiettile X basso');
    allocZp(`${P}_BLT_X_HI`, 'Proiettile X MSB');
    allocZp(`${P}_BLT_Y`, 'Proiettile Y');
    allocZp(`${P}_BLT_SLOT`, 'Slot hardware VIC sprite proiettile');
  }

  enemyComps.forEach((enm, idx) => {
    allocZp(`${P}_E${idx}_ACT`, `Nemico ${idx} (${enm.label}) attivo`);
    allocZp(`${P}_E${idx}_X_LO`, `Nemico ${idx} X basso`);
    allocZp(`${P}_E${idx}_X_HI`, `Nemico ${idx} X MSB`);
    allocZp(`${P}_E${idx}_Y`, `Nemico ${idx} Y`);
    allocZp(`${P}_E${idx}_DIR`, `Nemico ${idx} direzione/fase`);
    allocZp(`${P}_E${idx}_SLOT`, `Nemico ${idx} slot VIC`);
  });

  const pickupRules = getRulesForTrigger(manifest.rules, 'on_pickup');
  const gameOverRules = getRulesForTrigger(manifest.rules, 'on_game_over');
  const usesBonusSystem =
    pickupRules.length > 0 ||
    manifest.rules.some((r) => r.enabled && r.actions.some((a) => a.type === 'spawn_bonus'));

  if (usesBonusSystem) {
    allocZp(`${P}_BONUS_ACT`, '1=bonus raccoglibile attivo');
    allocZp(`${P}_BONUS_X_LO`, 'Bonus X basso');
    allocZp(`${P}_BONUS_X_HI`, 'Bonus X MSB');
    allocZp(`${P}_BONUS_Y`, 'Bonus Y');
    allocZp(`${P}_BONUS_SLOT`, 'Slot hardware VIC sprite bonus');
  }

  // Calcola slot grafici ($80 + k) senza duplicare blocchi esistenti
  const existingSprFile = existingProject?.files.find((f) => f.name.includes('sprites'));
  const parsedSprites = existingSprFile ? parseSpritesFromAsm(existingSprFile.content) : [];

  const blockEntries: { label: string; pixels: number[][] }[] = [];
  const getOrCreateBlock = (slotIdx: number, kind: 'player' | 'enemy' | 'vehicle' | 'bullet'): string => {
    while (blockEntries.length <= slotIdx) {
      const i = blockEntries.length;
      const existing = parsedSprites[i];
      if (i === 0 && customPlayerPixels) {
        blockEntries.push({ label: `${p}_spr_${i}`, pixels: customPlayerPixels });
      } else if (existing) {
        blockEntries.push({ label: existing.label, pixels: existing.pixels });
      } else {
        blockEntries.push({
          label: `${p}_spr_${i}`,
          pixels: createPresetSpriteGrid(kind),
        });
      }
    }
    return `$${(0x80 + slotIdx).toString(16).toUpperCase()}`;
  };

  const plyBlockHex = playerComp ? getOrCreateBlock(playerComp.spriteSlot ?? 0, 'player') : '$80';
  const bltBlockHex = projectileComp ? getOrCreateBlock(projectileComp.spriteSlot ?? 2, 'bullet') : '$82';
  const enmBlocks = enemyComps.map((e, i) =>
    getOrCreateBlock(e.spriteSlot ?? i + 1, e.type === 'TrafficPool' ? 'vehicle' : 'enemy')
  );

  // Parametri derivati
  const plyStartX = Math.max(24, Math.min(312, Math.round(playerComp?.x ?? 152)));
  const plyStartY = Math.max(52, Math.min(226, Math.round(playerComp?.y ?? 196)));
  const plySpeed = Math.max(1, Math.min(6, Math.round(playerComp?.params.speed ?? 3)));
  const plyColorConst = C64_PALETTE[playerComp?.color ?? 13]?.constant ?? 'COLOR_LIGHTGREEN';
  const jumpImpulse = Math.max(2, Math.min(7, Math.round(playerComp?.params.jumpImpulse ?? 5)));
  const bltSpeed = Math.max(2, Math.min(8, Math.round(projectileComp?.params.speed ?? 6)));
  const bltColorConst = C64_PALETTE[projectileComp?.color ?? 7]?.constant ?? 'COLOR_YELLOW';
  const hudRow = Math.max(0, Math.min(23, Math.round(hudComp?.params.hudRow ?? 1)));
  const initialLives = Math.max(1, Math.min(9, Math.round(hudComp?.params.initialLives ?? 3)));

  const line1Lower = (manifest.screen.titleLine1 || manifest.projectName).toLowerCase().replace(/"/g, "'");
  const line2Lower = (manifest.screen.titleLine2 || 'premi fuoco o spazio').toLowerCase().replace(/"/g, "'");

  // Determina moduli richiesti per commento Knowledge Base
  const usedModuleSet = new Set<string>(['vic_driver.asm', 'sid_driver.asm', 'input.asm', 'text.asm', 'math.asm']);
  if (usesSprites) usedModuleSet.add('sprite_mgr.asm');
  if (usesCollision) usedModuleSet.add('collision.asm');
  for (const c of manifest.components) {
    for (const m of LEGO_COMPONENT_CATALOG[c.type].engineModules) {
      usedModuleSet.add(m);
    }
  }

  const configContent = `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_config.inc
; =============================================================================
; Generato automaticamente dal manifest Lego (project.json).
; Allocazione dinamica Zero Page: $20 - $${(nextZp - 1).toString(16).toUpperCase().padStart(2, '0')} (spazio libero giochi: $20-$7F)
; Moduli attivi: ${[...usedModuleSet].join(', ')}
; =============================================================================

${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}

${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1
${P}_INIT_LIVES      = ${initialLives}
${P}_HUD_ROW         = ${hudRow}

${P}_PLY_START_X_LO  = $${(plyStartX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_PLY_START_X_HI  = ${(plyStartX >> 8) & 1}
${P}_PLY_START_Y     = ${plyStartY}
${P}_PLY_SPEED       = ${plySpeed}
${P}_PLY_COLOR       = ${plyColorConst}
${P}_PLY_BLOCK       = ${plyBlockHex}
${P}_PLY_JUMP_VY     = ${jumpImpulse}

${P}_BLT_SPEED       = ${bltSpeed}
${P}_BLT_COLOR       = ${bltColorConst}
${P}_BLT_BLOCK       = ${bltBlockHex}

; Zero Page allocata senza conflitti:
${zpLines.join('\n')}
`;

  // Helper emissione azioni per regole IF-THIS-THEN-THAT
  const emitRuleActions = (rules: LegoRule[], tag: string, allowEnemyDestroy: boolean): string => {
    const out: string[] = [];
    let playedSfx = false;
    let addedScoreLo = 0;
    let addedScoreHi = 0;
    let subLife = false;
    let respawnPly = false;
    let destroyEnm = false;
    let spawnBonus = false;
    let nextStateVal: number | null = null;

    for (const r of rules) {
      for (const act of r.actions) {
        if (act.type === 'play_sfx' && !playedSfx) {
          playedSfx = true;
          out.push(`    lda #${sfxEnumConst(act.sfxKind ?? projectileComp?.params.sfxKind)}`);
          out.push(`    jsr sid_play_sfx`);
        } else if (act.type === 'add_score') {
          const v = Math.max(0, Math.min(999, act.value ?? 100));
          addedScoreLo += v % 100;
          addedScoreHi += Math.floor(v / 100);
        } else if (act.type === 'subtract_life') {
          subLife = true;
        } else if (act.type === 'respawn_player') {
          respawnPly = true;
        } else if (act.type === 'destroy_enemy' && allowEnemyDestroy) {
          destroyEnm = true;
        } else if (act.type === 'spawn_bonus' && usesBonusSystem) {
          spawnBonus = true;
        } else if (act.type === 'set_state') {
          nextStateVal = Math.max(0, Math.min(255, act.value ?? 0));
        }
      }
    }

    if (addedScoreLo > 0 || addedScoreHi > 0) {
      const bcdLo = parseInt(String(Math.min(99, addedScoreLo)).padStart(2, '0'), 16);
      const bcdHi = parseInt(String(Math.min(99, addedScoreHi)).padStart(2, '0'), 16);
      out.push(`    sed`);
      out.push(`    clc`);
      out.push(`    lda ${P}_SCORE_LO`);
      out.push(`    adc #$${bcdLo.toString(16).toUpperCase().padStart(2, '0')}`);
      out.push(`    sta ${P}_SCORE_LO`);
      out.push(`    lda ${P}_SCORE_HI`);
      out.push(`    adc #$${bcdHi.toString(16).toUpperCase().padStart(2, '0')}`);
      out.push(`    sta ${P}_SCORE_HI`);
      out.push(`    cld`);
    }

    if (destroyEnm) {
      out.push(`    ; Respawn immediato del nemico sul lato opposto`);
    }

    if (spawnBonus) {
      out.push(`    jsr ${p}_spawn_bonus`);
    }

    if (subLife) {
      out.push(`    lda ${P}_LIVES`);
      out.push(`    beq .${p}_${tag}_nolife`);
      out.push(`    dec ${P}_LIVES`);
      out.push(`.${p}_${tag}_nolife:`);
    }

    if (respawnPly && playerComp) {
      out.push(`    lda #${P}_PLY_START_X_LO`);
      out.push(`    sta ${P}_PLY_X_LO`);
      out.push(`    lda #${P}_PLY_START_X_HI`);
      out.push(`    sta ${P}_PLY_X_HI`);
      out.push(`    lda #${P}_PLY_START_Y`);
      out.push(`    sta ${P}_PLY_Y`);
    }

    if (nextStateVal !== null) {
      out.push(`    lda #$${nextStateVal.toString(16).toUpperCase().padStart(2, '0')}`);
      out.push(`    sta ${P}_STATE`);
    }

    return out.join('\n');
  };

  const fireRules = getRulesForTrigger(manifest.rules, 'on_fire');
  const collRules = getRulesForTrigger(manifest.rules, 'on_collision_player_enemy');
  const goalRules = getRulesForTrigger(manifest.rules, 'on_reach_goal');
  const tickRules = getRulesForTrigger(manifest.rules, 'on_timer_tick');

  const inputReadBlock =
    playerComp?.params.inputMapping === 'JOY_2'
      ? `    lda #$01\n    jsr input_read_joy\n    jsr input_read_kbd`
      : playerComp?.params.inputMapping === 'JOY_1'
      ? `    lda #$00\n    jsr input_read_joy\n    jsr input_read_kbd`
      : `    jsr input_read_joy_any\n    jsr input_read_kbd`;

  const shouldShootOnFire = Boolean(
    projectileComp && fireRules.some((r) => r.actions.some((a) => a.type === 'shoot_projectile'))
  );

  // Costruzione blocco aggiornamento nemici & collisioni
  const enemyUpdateAsm = enemyComps
    .map((enm, idx) => {
      const spd = Math.max(1, Math.min(6, Math.round(enm.params.speed ?? 2)));
      const pattern = enm.params.pattern ?? (enm.type === 'TrafficPool' ? 'lane_scroll' : 'patrol');
      const exLo = `${P}_E${idx}_X_LO`;
      const exHi = `${P}_E${idx}_X_HI`;
      const ey = `${P}_E${idx}_Y`;
      const edir = `${P}_E${idx}_DIR`;
      const eslot = `${P}_E${idx}_SLOT`;
      const tag = `e${idx}`;

      const moveCode =
        pattern === 'lane_scroll'
          ? `; Corsia scorrimento continuo verso sinistra
    sec
    lda ${exLo}
    sbc #${spd}
    sta ${exLo}
    bcs .${p}_${tag}_no_wrap
    lda ${exHi}
    beq .${p}_${tag}_wrap_r
    dec ${exHi}
    jmp .${p}_${tag}_no_wrap
.${p}_${tag}_wrap_r:
    lda #$38                ; 312 = $0138
    sta ${exLo}
    lda #$01
    sta ${exHi}
.${p}_${tag}_no_wrap:
    lda ${exHi}
    bne .${p}_${tag}_sync
    lda ${exLo}
    cmp #24
    bcs .${p}_${tag}_sync
    lda #$38
    sta ${exLo}
    lda #$01
    sta ${exHi}`
          : `; Pattuglia orizzontale con rimbalzo (28..304 px)
    lda ${edir}
    and #$01
    bne .${p}_${tag}_go_left
    clc
    lda ${exLo}
    adc #${spd}
    sta ${exLo}
    bcc .${p}_${tag}_chk_r
    inc ${exHi}
.${p}_${tag}_chk_r:
    lda ${exHi}
    beq .${p}_${tag}_osc
    lda ${exLo}
    cmp #$30                ; 304 = $0130
    bcc .${p}_${tag}_osc
    lda #$01
    sta ${edir}
    jmp .${p}_${tag}_osc
.${p}_${tag}_go_left:
    sec
    lda ${exLo}
    sbc #${spd}
    sta ${exLo}
    bcs .${p}_${tag}_chk_l
    dec ${exHi}
.${p}_${tag}_chk_l:
    lda ${exHi}
    bne .${p}_${tag}_osc
    lda ${exLo}
    cmp #28
    bcs .${p}_${tag}_osc
    lda #$00
    sta ${edir}
.${p}_${tag}_osc:
${
  pattern === 'sine_wave'
    ? `    lda ${P}_FRAME
    and #$20
    beq .${p}_${tag}_sin_up
    lda ${ey}
    cmp #155
    bcs .${p}_${tag}_sync
    inc ${ey}
    jmp .${p}_${tag}_sync
.${p}_${tag}_sin_up:
    lda ${ey}
    cmp #68
    bcc .${p}_${tag}_sync
    dec ${ey}`
    : pattern === 'march_down'
    ? `    lda ${P}_FRAME
    and #$3F
    bne .${p}_${tag}_sync
    lda ${ey}
    cmp #185
    bcc .${p}_${tag}_step_dn
    lda #76
    sta ${ey}
    jmp .${p}_${tag}_sync
.${p}_${tag}_step_dn:
    clc
    adc #8
    sta ${ey}`
    : `    nop`
}`;

      const collWithBulletAsm =
        projectileComp && collRules.length > 0
          ? `
    ; Collisione Proiettile <-> Nemico ${idx} (X scalato /2 per gestire 0..344 senza wrap)
    lda ${P}_BLT_ACT
    beq .${p}_${tag}_chk_ply
    lda ${exHi}
    lsr
    lda ${exLo}
    ror
    sta ZP_TMP_X
    lda ${ey}
    sta ZP_TMP_Y
    lda ${P}_BLT_X_HI
    lsr
    lda ${P}_BLT_X_LO
    ror
    sta ZP_ARG
    lda ${P}_BLT_Y
    sta ZP_ARG2
    lda #11
    ldx #16
    jsr coll_check_aabb
    beq .${p}_${tag}_chk_ply
    lda #$00
    sta ${P}_BLT_ACT
    lda ${P}_BLT_SLOT
    jsr sprite_disable
${emitRuleActions(
  collRules.map((r) => ({
    ...r,
    actions: r.actions.filter((a) => a.type === 'add_score' || a.type === 'play_sfx' || a.type === 'destroy_enemy'),
  })),
  `${tag}_bhit`,
  true
)}
    ; Riposiziona nemico colpito in alto a sinistra/destra
    lda #64
    sta ${exLo}
    lda #$00
    sta ${exHi}
    lda #78
    sta ${ey}`
          : '';

      const collWithPlayerAsm =
        playerComp && collRules.length > 0
          ? `
.${p}_${tag}_chk_ply:
    lda ${exHi}
    lsr
    lda ${exLo}
    ror
    sta ZP_TMP_X
    lda ${ey}
    sta ZP_TMP_Y
    lda ${P}_PLY_X_HI
    lsr
    lda ${P}_PLY_X_LO
    ror
    sta ZP_ARG
    lda ${P}_PLY_Y
    sta ZP_ARG2
    lda #10
    ldx #15
    jsr coll_check_aabb
    bne .${p}_${tag}_phit_do
    jmp .${p}_${tag}_done
.${p}_${tag}_phit_do:
${emitRuleActions(collRules, `${tag}_phit`, false)}
    lda #$38
    sta ${exLo}
    lda #$01
    sta ${exHi}`
          : `.${p}_${tag}_chk_ply:`;

      return `
    ; --- Aggiornamento Nemico ${idx}: ${enm.label} ---
    lda ${P}_E${idx}_ACT
    bne .${p}_${tag}_run
    jmp .${p}_${tag}_done
.${p}_${tag}_run:
${moveCode}
.${p}_${tag}_sync:
    lda ${eslot}
    ldx ${exLo}
    ldy ${ey}
    jsr sprite_move
    lda ${eslot}
    ldx ${exHi}
    jsr sprite_set_msb
${collWithBulletAsm}
${collWithPlayerAsm}
.${p}_${tag}_done:`;
    })
    .join('\n');

  const mainContent = `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_main.asm
; =============================================================================
; Generato automaticamente dal Builder Visuale Lego (project.json).
; Modifica i componenti nell'editor visuale oppure personalizza questo ASM.
;
; Compilazione:
;   acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm
; =============================================================================
${usesCollision ? 'ENGINE_USE_COLLISION = 1\n' : ''}
* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ${p}_entry

* = $0813
!src "engine.asm"

!src "${p}_config.inc"
${
  usesSprites
    ? `
* = $2000
!src "${p}_sprites.asm"
`
    : ''
}
* = $2400
${p}_entry:
    sei
    cld
    jsr ${p}_init
    cli

${p}_main_loop:
    jsr vic_wait_raster
    jsr ${p}_update
    jmp ${p}_main_loop

; -----------------------------------------------------------------------------
; ${p}_init - Inizializzazione driver C64GameEngine
; -----------------------------------------------------------------------------
${p}_init:
    jsr sid_init
    jsr vic_init
    ${usesSprites ? 'jsr sprite_init' : '; sprite_init non necessario'}
    jsr input_init
    jsr text_init

    lda #${P}_BORDER_COLOR
    jsr vic_set_border
    lda #${P}_BG_COLOR
    jsr vic_set_bg

    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    lda #$00
    sta ${P}_WAIT_FIRE
    jsr ${p}_draw_title
${renderCustomHook('init', preservedHooks)}
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_title - Schermata iniziale
; -----------------------------------------------------------------------------
${p}_draw_title:
    jsr vic_clear_screen
    lda #${P}_TEXT_COLOR
    jsr text_set_color

    lda #8
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_title
    ldx #<${p}_str_title
    jsr text_print

    lda #12
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print
    rts

; -----------------------------------------------------------------------------
; ${p}_start_game - Alloca sprite e avvia il gameplay
; -----------------------------------------------------------------------------
${p}_start_game:
    jsr vic_clear_screen
    ${usesSprites ? 'jsr sprite_init' : ''}
    lda #$00
    sta ${P}_SCORE_LO
    sta ${P}_SCORE_HI
    sta ${P}_GOAL_CD
    lda #${P}_INIT_LIVES
    sta ${P}_LIVES
${
  playerComp
    ? `    lda #${P}_PLY_START_X_LO
    sta ${P}_PLY_X_LO
    lda #${P}_PLY_START_X_HI
    sta ${P}_PLY_X_HI
    lda #${P}_PLY_START_Y
    sta ${P}_PLY_Y
    ${playerComp.type === 'PlatformerPlayer' ? `lda #$00\n    sta ${P}_PLY_VY\n    lda #$01\n    sta ${P}_PLY_GROUND` : ''}
    jsr sprite_alloc
    sta ${P}_PLY_SLOT
    ldx #${P}_PLY_BLOCK
    jsr sprite_set_frame
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_COLOR
    jsr sprite_set_color
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_LO
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_HI
    jsr sprite_set_msb
    lda ${P}_PLY_SLOT
    jsr sprite_enable`
    : ''
}
${
  projectileComp
    ? `    lda #$00
    sta ${P}_BLT_ACT
    jsr sprite_alloc
    sta ${P}_BLT_SLOT
    ldx #${P}_BLT_BLOCK
    jsr sprite_set_frame
    lda ${P}_BLT_SLOT
    ldx #${P}_BLT_COLOR
    jsr sprite_set_color`
    : ''
}
${enemyComps
  .map((enm, idx) => {
    const ex = Math.max(24, Math.min(312, Math.round(enm.x)));
    const ey = Math.max(52, Math.min(226, Math.round(enm.y)));
    const colConst = C64_PALETTE[enm.color]?.constant ?? 'COLOR_YELLOW';
    return `    lda #$01
    sta ${P}_E${idx}_ACT
    lda #$${(ex & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    sta ${P}_E${idx}_X_LO
    lda #${(ex >> 8) & 1}
    sta ${P}_E${idx}_X_HI
    lda #${ey}
    sta ${P}_E${idx}_Y
    lda #$00
    sta ${P}_E${idx}_DIR
    jsr sprite_alloc
    sta ${P}_E${idx}_SLOT
    ldx #${enmBlocks[idx]}
    jsr sprite_set_frame
    lda ${P}_E${idx}_SLOT
    ldx #${colConst}
    jsr sprite_set_color
    lda ${P}_E${idx}_SLOT
    ldx ${P}_E${idx}_X_LO
    ldy ${P}_E${idx}_Y
    jsr sprite_move
    lda ${P}_E${idx}_SLOT
    ldx ${P}_E${idx}_X_HI
    jsr sprite_set_msb
    lda ${P}_E${idx}_SLOT
    jsr sprite_enable`;
  })
  .join('\n')}
${
  usesBonusSystem
    ? `    lda #$00
    sta ${P}_BONUS_ACT
    jsr sprite_alloc
    sta ${P}_BONUS_SLOT
    ldx #${plyBlockHex}
    jsr sprite_set_frame
    lda ${P}_BONUS_SLOT
    ldx #COLOR_YELLOW
    jsr sprite_set_color`
    : ''
}
    jsr ${p}_draw_hud
    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

; -----------------------------------------------------------------------------
; ${p}_draw_hud - Stampa Punteggio BCD e Vite su riga ${hudRow}
; -----------------------------------------------------------------------------
${p}_draw_hud:
    lda #${P}_TEXT_COLOR
    jsr text_set_color
    lda #${P}_HUD_ROW
    ldx #2
    jsr text_gotoxy
    lda #>${p}_str_score
    ldx #<${p}_str_score
    jsr text_print
    lda ${P}_SCORE_LO
    ldx ${P}_SCORE_HI
    jsr text_print_bcd
    lda #${P}_HUD_ROW
    ldx #26
    jsr text_gotoxy
    lda #>${p}_str_lives
    ldx #<${p}_str_lives
    jsr text_print
    lda ${P}_LIVES
    jsr text_print_digit
    rts

; -----------------------------------------------------------------------------
; ${p}_update - Ciclo logica frame per frame
; -----------------------------------------------------------------------------
${p}_update:
    inc ${P}_FRAME
${inputReadBlock}
    lda ${P}_STATE
    cmp #${P}_STATE_TITLE
    beq .${p}_upd_title
    jmp .${p}_upd_play

.${p}_upd_title:
    lda ${P}_WAIT_FIRE
    beq .${p}_chk_start
    dec ${P}_WAIT_FIRE
    rts
.${p}_chk_start:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .${p}_go_play
    lda INPUT_KEY
    cmp #$20
    bne .${p}_upd_title_done
.${p}_go_play:
    jsr ${p}_start_game
.${p}_upd_title_done:
    rts

.${p}_upd_play:
${
  playerComp
    ? `    ; --- Movimento Giocatore ---
    lda #JOY_LEFT
    jsr input_is_pressed
    bne .${p}_do_left
    jmp .${p}_chk_right
.${p}_do_left:
    sec
    lda ${P}_PLY_X_LO
    sbc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
    bcs .${p}_clamp_l
    dec ${P}_PLY_X_HI
.${p}_clamp_l:
    lda ${P}_PLY_X_HI
    bne .${p}_chk_right
    lda ${P}_PLY_X_LO
    cmp #24
    bcs .${p}_chk_right
    lda #24
    sta ${P}_PLY_X_LO
.${p}_chk_right:
    lda #JOY_RIGHT
    jsr input_is_pressed
    bne .${p}_do_right
    jmp .${p}_chk_vert
.${p}_do_right:
    clc
    lda ${P}_PLY_X_LO
    adc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
    bcc .${p}_clamp_r
    inc ${P}_PLY_X_HI
.${p}_clamp_r:
    lda ${P}_PLY_X_HI
    beq .${p}_chk_vert
    lda ${P}_PLY_X_LO
    cmp #$38
    bcc .${p}_chk_vert
    lda #$38
    sta ${P}_PLY_X_LO
.${p}_chk_vert:
${
  playerComp.type === 'PlatformerPlayer'
    ? `    ; Fisica salto PlatformerPlayer
    lda ${P}_PLY_GROUND
    beq .${p}_in_air
    lda #JOY_FIRE
    ldx #12
    jsr input_debounce
    bne .${p}_start_jump
    lda #JOY_UP
    jsr input_is_pressed
    bne .${p}_start_jump
    jmp .${p}_after_ply_move
.${p}_start_jump:
    lda #$00
    sta ${P}_PLY_GROUND
    lda #(-${jumpImpulse}) & $FF
    sta ${P}_PLY_VY
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
.${p}_in_air:
    clc
    lda ${P}_PLY_Y
    adc ${P}_PLY_VY
    sta ${P}_PLY_Y
    lda ${P}_FRAME
    and #$01
    bne .${p}_chk_floor
    inc ${P}_PLY_VY
.${p}_chk_floor:
    lda ${P}_PLY_Y
    cmp #${P}_PLY_START_Y
    bcc .${p}_after_ply_move
    lda #${P}_PLY_START_Y
    sta ${P}_PLY_Y
    lda #$00
    sta ${P}_PLY_VY
    lda #$01
    sta ${P}_PLY_GROUND`
    : playerComp.params.movementAxis === '4way'
    ? `    ; Movimento 4-Way verticale
    lda #JOY_UP
    jsr input_is_pressed
    beq .${p}_chk_down
    lda ${P}_PLY_Y
    sec
    sbc #${P}_PLY_SPEED
    cmp #56
    bcc .${p}_chk_down
    sta ${P}_PLY_Y
.${p}_chk_down:
    lda #JOY_DOWN
    jsr input_is_pressed
    beq .${p}_after_ply_move
    lda ${P}_PLY_Y
    clc
    adc #${P}_PLY_SPEED
    cmp #224
    bcs .${p}_after_ply_move
    sta ${P}_PLY_Y`
    : `    nop`
}
.${p}_after_ply_move:
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_LO
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_HI
    jsr sprite_set_msb`
    : ''
}
${
  fireRules.length > 0 && playerComp?.type !== 'PlatformerPlayer'
    ? `    ; --- Regola on_fire ---
    lda #JOY_FIRE
    ldx #10
    jsr input_debounce
    bne .${p}_on_fire_do
    jmp .${p}_after_fire
.${p}_on_fire_do:
${
  shouldShootOnFire
    ? `    lda ${P}_BLT_ACT
    bne .${p}_after_fire
    lda #$01
    sta ${P}_BLT_ACT
    lda ${P}_PLY_X_LO
    sta ${P}_BLT_X_LO
    lda ${P}_PLY_X_HI
    sta ${P}_BLT_X_HI
    lda ${P}_PLY_Y
    sec
    sbc #12
    sta ${P}_BLT_Y
    lda ${P}_BLT_SLOT
    jsr sprite_enable`
    : ''
}
${emitRuleActions(fireRules, 'fire', false)}
.${p}_after_fire:`
    : ''
}
${
  projectileComp
    ? `    ; --- Aggiornamento Proiettile ---
    lda ${P}_BLT_ACT
    beq .${p}_after_blt
    lda ${P}_BLT_Y
    sec
    sbc #${P}_BLT_SPEED
    cmp #52
    bcs .${p}_blt_alive
    lda #$00
    sta ${P}_BLT_ACT
    lda ${P}_BLT_SLOT
    jsr sprite_disable
    jmp .${p}_after_blt
.${p}_blt_alive:
    sta ${P}_BLT_Y
    lda ${P}_BLT_SLOT
    ldx ${P}_BLT_X_LO
    ldy ${P}_BLT_Y
    jsr sprite_move
    lda ${P}_BLT_SLOT
    ldx ${P}_BLT_X_HI
    jsr sprite_set_msb
.${p}_after_blt:`
    : ''
}
${enemyUpdateAsm}
${
  goalRules.length > 0 && playerComp
    ? `    ; --- Regola on_reach_goal (fascia superiore Y < 72) ---
    lda ${P}_GOAL_CD
    beq .${p}_chk_goal
    dec ${P}_GOAL_CD
    jmp .${p}_after_goal
.${p}_chk_goal:
    lda ${P}_PLY_Y
    cmp #72
    bcs .${p}_after_goal
    lda #24
    sta ${P}_GOAL_CD
${emitRuleActions(goalRules, 'goal', false)}
.${p}_after_goal:`
    : ''
}
${
  tickRules.length > 0
    ? `    ; --- Regola on_timer_tick (ogni 64 frame) ---
    lda ${P}_FRAME
    and #$3F
    bne .${p}_after_tick
${emitRuleActions(tickRules, 'tick', false)}
.${p}_after_tick:`
    : ''
}
${
  usesBonusSystem && playerComp
    ? `    ; --- Regola on_pickup (raccolta bonus attivo) ---
    lda ${P}_BONUS_ACT
    beq .${p}_after_pickup
    lda ${P}_BONUS_X_HI
    lsr
    lda ${P}_BONUS_X_LO
    ror
    sta ZP_TMP_X
    lda ${P}_BONUS_Y
    sta ZP_TMP_Y
    lda ${P}_PLY_X_HI
    lsr
    lda ${P}_PLY_X_LO
    ror
    sta ZP_ARG
    lda ${P}_PLY_Y
    sta ZP_ARG2
    lda #12
    ldx #16
    jsr coll_check_aabb
    beq .${p}_after_pickup
    lda #$00
    sta ${P}_BONUS_ACT
    lda ${P}_BONUS_SLOT
    jsr sprite_disable
${emitRuleActions(pickupRules, 'pickup', false)}
.${p}_after_pickup:`
    : ''
}
    ; Controlla Game Over (vite == 0)
    lda ${P}_LIVES
    bne .${p}_continue_play
${gameOverRules.length > 0 ? emitRuleActions(gameOverRules, 'gameover', false) : ''}
    jsr sprite_hide_all
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    lda #30
    sta ${P}_WAIT_FIRE
    jsr ${p}_draw_title
    rts

.${p}_continue_play:
${renderCustomHook('update_frame', preservedHooks)}
    jsr ${p}_draw_hud
    jsr sid_tick
    rts

${
  usesBonusSystem
    ? `${p}_spawn_bonus:
    lda ${P}_BONUS_ACT
    bne .${p}_sb_done
    lda #$01
    sta ${P}_BONUS_ACT
    lda #140
    sta ${P}_BONUS_X_LO
    lda #$00
    sta ${P}_BONUS_X_HI
    lda #120
    sta ${P}_BONUS_Y
    lda ${P}_BONUS_SLOT
    ldx ${P}_BONUS_X_LO
    ldy ${P}_BONUS_Y
    jsr sprite_move
    lda ${P}_BONUS_SLOT
    ldx ${P}_BONUS_X_HI
    jsr sprite_set_msb
    lda ${P}_BONUS_SLOT
    jsr sprite_enable
.${p}_sb_done:
    rts
`
    : ''
}
${renderCustomHook('subroutines', preservedHooks)}

; Stringhe PETSCII minuscole (ACME converte in codici schermo C64)
${p}_str_title:
    !scr "${line1Lower}", 0
${p}_str_hint:
    !scr "${line2Lower}", 0
${p}_str_score:
    !scr "punti ", 0
${p}_str_lives:
    !scr "vite ", 0
`;

  const files: VirtualFile[] = [
    {
      id: `${slug}-json`,
      path: `games/${slug}/project.json`,
      name: 'project.json',
      folder: 'game',
      content: JSON.stringify(manifest, null, 2),
    },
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

  if (usesSprites) {
    // Assicura tutti i blocchi necessari nel file sprite
    getOrCreateBlock(Math.max(0, blockEntries.length - 1), 'player');
    const spriteBlocksAsm = blockEntries
      .map((entry, idx) => spriteGridToAcmeAsm(entry.label, entry.pixels, idx))
      .join('\n\n');

    files.push({
      id: `${slug}-spr`,
      path: `games/${slug}/${p}_sprites.asm`,
      name: `${p}_sprites.asm`,
      folder: 'game',
      content: `; =============================================================================
; ${manifest.projectName.toUpperCase()} - ${p}_sprites.asm
; =============================================================================
; Dati bitmap 24x21 hires ($2000+, 64 byte per blocco) gestiti da Lego Studio.
; =============================================================================
* = $2000

${spriteBlocksAsm}
`,
    });
  }

  return {
    id: existingProject?.id ?? slug,
    slug,
    prefix: p,
    title: manifest.projectName,
    description: manifest.description,
    borderColor: manifest.screen.borderColor,
    bgColor: manifest.screen.bgColor,
    textColor: manifest.screen.textColor,
    usesSprites,
    usesSid: true,
    usesInput: true,
    titleLine1: manifest.screen.titleLine1.toUpperCase(),
    titleLine2: manifest.screen.titleLine2.toUpperCase(),
    isBuiltIn: existingProject?.isBuiltIn ?? false,
    files,
  };
}
