import { GameProject } from '../../core/c64Types';
import {
  LegoComponentInstance,
  LegoProjectManifest,
  LegoRule,
  LegoRuleTrigger,
  migrateManifestV1ToV2,
} from '../../data/legoRegistry';
import { createInitialCharset, PONG_GLYPH_BYTES } from '../../core/baseCharset';
import {
  createEmptySpriteGrid,
  WizardProjectConfig,
} from '../c64Utils';

export type PresetSpriteKind =
  | 'player'
  | 'enemy'
  | 'vehicle'
  | 'bullet'
  | 'paddle_ply'
  | 'paddle_cpu'
  | 'ball'
  | 'brick_paddle'
  | 'puzzle_cursor'
  | 'race_car'
  | 'fighter';

export function createPresetSpriteGrid(kind: PresetSpriteKind): number[][] {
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
  } else if (kind === 'brick_paddle') {
    drawRows(
      [
        '.####################.',
        '######################',
        '##..##############..##',
        '######################',
        '.####################.',
      ],
      1,
      8
    );
  } else if (kind === 'puzzle_cursor') {
    drawRows(
      [
        '##########',
        '##......##',
        '##......##',
        '##......##',
        '##......##',
        '##......##',
        '##......##',
        '##########',
      ],
      7,
      6
    );
  } else if (kind === 'race_car') {
    drawRows(
      [
        '...####...',
        '..######..',
        '##.####.##',
        '##########',
        '..######..',
        '..##..##..',
        '##########',
        '##.####.##',
        '..######..',
      ],
      7,
      5
    );
  } else if (kind === 'fighter') {
    drawRows(
      [
        '...####...',
        '...####...',
        '..######..',
        '##########',
        '..######..',
        '...####...',
        '..##..##..',
        '.##....##.',
        '###....###',
      ],
      7,
      5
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

export function sfxEnumConst(kind?: string): string {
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

export function getRulesForTrigger(rules: LegoRule[], trigger: LegoRuleTrigger): LegoRule[] {
  return rules.filter((r) => r.enabled && r.trigger === trigger);
}

export function buildPongCharsetAsm(projectName: string, p: string): string {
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
  byId.set(0x28, [0x0c, 0x18, 0x30, 0x30, 0x30, 0x18, 0x0c, 0x00]);
  byId.set(0x29, [0x30, 0x18, 0x0c, 0x0c, 0x0c, 0x18, 0x30, 0x00]);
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
; =============================================================================
* = $3000

${p}_charset_data:
${rows.join('\n')}
`;
}
