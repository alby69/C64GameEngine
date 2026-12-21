import { GameProject, VirtualFile } from '../core/c64Types';
import { validateEngineModuleFlags } from '../data/engineModules';
import {
  LEGO_COMPONENT_CATALOG,
  LegoProjectManifest,
  LegoRuleTrigger,
} from '../data/legoRegistry';
import { assembleProject } from './acmeAssembler';
import { checkExportLicenses } from './c64AssetIR';

export interface ManifestValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  field?: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: ManifestValidationIssue[];
  warnings: ManifestValidationIssue[];
  issues: ManifestValidationIssue[];
  zpUsedBytes: number;
  zpBudgetBytes: number;
  estimatedSprites: number;
  canExportPublic: boolean;
}

const VALID_TRIGGERS = new Set<LegoRuleTrigger>([
  'on_fire',
  'on_collision_player_enemy',
  'on_reach_goal',
  'on_timer_tick',
  'on_pickup',
  'on_game_over',
]);

export const ENGINE_VERSION = '2.4.0';
export const SUPPORTED_MANIFEST_SCHEMA_VERSION = 2;
export const MIN_SUPPORTED_ENGINE_VERSION = '1.0.0';

export interface ManifestCompatibilityReport {
  compatible: boolean;
  engineVersion: string;
  schemaVersion: number;
  status: 'ok' | 'migrated' | 'unsupported';
  message: string;
}

export function checkManifestCompatibility(
  manifest: Pick<LegoProjectManifest, 'schemaVersion' | 'engineVersion'>
): ManifestCompatibilityReport {
  const schemaVer = Number(manifest.schemaVersion ?? 1);
  const engVer = (manifest.engineVersion || ENGINE_VERSION).trim();
  const major = parseInt(engVer.split('.')[0] || '2', 10);
  const currentMajor = parseInt(ENGINE_VERSION.split('.')[0], 10);

  if (!Number.isInteger(schemaVer) || schemaVer < 1 || schemaVer > SUPPORTED_MANIFEST_SCHEMA_VERSION) {
    return {
      compatible: false,
      engineVersion: engVer,
      schemaVersion: schemaVer,
      status: 'unsupported',
      message: `Schema manifest v${schemaVer} non supportato da Engine v${ENGINE_VERSION} (max v${SUPPORTED_MANIFEST_SCHEMA_VERSION}).`,
    };
  }

  if (Number.isFinite(major) && major > currentMajor) {
    return {
      compatible: false,
      engineVersion: engVer,
      schemaVersion: schemaVer,
      status: 'unsupported',
      message: `Manifest destinato a Engine v${engVer} (> v${ENGINE_VERSION}). Aggiorna C64GameEngine.`,
    };
  }

  if (schemaVer === 1) {
    return {
      compatible: true,
      engineVersion: engVer,
      schemaVersion: schemaVer,
      status: 'migrated',
      message: `Manifest v1 compatibile e migrabile automaticamente a Schema v${SUPPORTED_MANIFEST_SCHEMA_VERSION}.`,
    };
  }

  return {
    compatible: true,
    engineVersion: engVer,
    schemaVersion: schemaVer,
    status: 'ok',
    message: `Compatibile con Engine v${ENGINE_VERSION} (Schema v${SUPPORTED_MANIFEST_SCHEMA_VERSION}).`,
  };
}

export function validateManifest(
  manifest: LegoProjectManifest,
  assembledProject?: GameProject,
  engineFiles: VirtualFile[] = []
): ManifestValidationResult {
  const issues: ManifestValidationIssue[] = [];
  const ZP_BUDGET = 96; // $20-$7F riservato ai giochi

  const compat = checkManifestCompatibility(manifest);
  if (!compat.compatible) {
    issues.push({
      code: 'ENGINE_COMPATIBILITY',
      severity: 'error',
      field: 'engineVersion',
      message: compat.message,
    });
  } else if (compat.status === 'migrated') {
    issues.push({
      code: 'SCHEMA_MIGRATION_RECOMMENDED',
      severity: 'info',
      field: 'schemaVersion',
      message: compat.message,
    });
  }

  if (manifest.schemaVersion !== 1 && manifest.schemaVersion !== 2) {
    issues.push({
      code: 'SCHEMA_VERSION',
      severity: 'error',
      field: 'schemaVersion',
      message: `Versione schema "${manifest.schemaVersion}" non supportata (attesi 1 o 2).`,
    });
  }

  if (!manifest.projectName || !manifest.projectName.trim()) {
    issues.push({
      code: 'MISSING_NAME',
      severity: 'error',
      field: 'projectName',
      message: 'Il titolo del progetto (projectName) non può essere vuoto.',
    });
  }

  if (!/^[a-z0-9-]+$/.test(manifest.slug || '')) {
    issues.push({
      code: 'INVALID_SLUG',
      severity: 'error',
      field: 'slug',
      message: `Lo slug "${manifest.slug}" deve contenere solo caratteri minuscoli a-z, numeri o trattini.`,
    });
  }

  if (!/^[a-z0-9]{2,5}$/.test(manifest.prefix || '')) {
    issues.push({
      code: 'INVALID_PREFIX',
      severity: 'error',
      field: 'prefix',
      message: `Il prefisso ACME "${manifest.prefix}" deve avere 2–5 caratteri alfanumerici minuscoli.`,
    });
  }

  // Verifica colori VIC-II (0..15)
  const colorChecks: [string, number][] = [
    ['screen.borderColor', manifest.screen.borderColor],
    ['screen.bgColor', manifest.screen.bgColor],
    ['screen.textColor', manifest.screen.textColor],
  ];
  for (const [field, val] of colorChecks) {
    if (!Number.isInteger(val) || val < 0 || val > 15) {
      issues.push({
        code: 'INVALID_COLOR',
        severity: 'error',
        field,
        message: `Colore VIC-II fuori intervallo hardware (0..15) su ${field}: ${val}.`,
      });
    }
  }

  // Verifica Zero Page budget ($20-$7F = 96 byte)
  let zpUsedBytes = 7; // Stato, frame, score, vite, cooldown base
  const seenSlots = new Map<number, string>();
  let estimatedSprites = 0;

  for (const comp of manifest.components) {
    const meta = LEGO_COMPONENT_CATALOG[comp.type];
    if (!meta) {
      issues.push({
        code: 'UNKNOWN_COMPONENT',
        severity: 'error',
        field: `components.${comp.id}`,
        message: `Tipo componente sconosciuto "${comp.type}" su "${comp.label}".`,
      });
      continue;
    }

    zpUsedBytes += meta.zpBytes;

    if (comp.type !== 'ScoreHUD') {
      estimatedSprites++;
      if (comp.spriteSlot < 0 || comp.spriteSlot > 23) {
        issues.push({
          code: 'INVALID_SPRITE_SLOT',
          severity: 'error',
          field: `components.${comp.id}.spriteSlot`,
          message: `Slot sprite ${comp.spriteSlot} fuori intervallo valido (0..23) su "${comp.label}".`,
        });
      }
      if (seenSlots.has(comp.spriteSlot)) {
        issues.push({
          code: 'SPRITE_SLOT_COLLISION',
          severity: 'warning',
          field: `components.${comp.id}.spriteSlot`,
          message: `Slot sprite $${(0x80 + comp.spriteSlot).toString(16).toUpperCase()} condiviso tra "${seenSlots.get(comp.spriteSlot)}" e "${comp.label}".`,
        });
      } else {
        seenSlots.set(comp.spriteSlot, comp.label);
      }

      if (comp.x < 24 || comp.x > 320 || comp.y < 50 || comp.y > 229) {
        issues.push({
          code: 'OUT_OF_SCREEN_BOUNDS',
          severity: 'warning',
          field: `components.${comp.id}`,
          message: `Coordinate sprite (${comp.x}, ${comp.y}) di "${comp.label}" vicine o oltre il bordo visibile VIC-II (X 24..320, Y 50..229).`,
        });
      }
    }
  }

  if (zpUsedBytes > ZP_BUDGET) {
    issues.push({
      code: 'ZP_BUDGET_EXCEEDED',
      severity: 'error',
      field: 'components',
      message: `Budget Zero Page gioco ($20-$7F) superato: richiesti ${zpUsedBytes} byte su ${ZP_BUDGET} disponibili.`,
    });
  }

  if (estimatedSprites > 8) {
    issues.push({
      code: 'SPRITE_MUX_REQUIRED',
      severity: 'error',
      field: 'components',
      message: `Dichiarati ${estimatedSprites} sprite simultanei oltre il limite hardware VIC-II (8) senza multiplexer attivo.`,
    });
  }

  // Coerenza regole <-> componenti
  const hasProjectile = manifest.components.some((c) => c.type === 'ProjectileEmitter');
  const hasEnemyOrTarget = manifest.components.some(
    (c) =>
      c.type === 'SwarmSpawner' ||
      c.type === 'TrafficPool' ||
      c.type === 'CpuPaddle' ||
      c.type === 'BallEntity'
  );

  for (const rule of manifest.rules) {
    if (!VALID_TRIGGERS.has(rule.trigger)) {
      issues.push({
        code: 'INVALID_TRIGGER',
        severity: 'error',
        field: `rules.${rule.id}`,
        message: `Trigger regola sconosciuto: "${rule.trigger}".`,
      });
    }
    if (!rule.enabled) continue;
    for (const act of rule.actions) {
      if (act.type === 'shoot_projectile' && !hasProjectile) {
        issues.push({
          code: 'RULE_MISSING_EMITTER',
          severity: 'warning',
          field: `rules.${rule.id}`,
          message: `La regola "${rule.label}" usa 'shoot_projectile' ma nessun componente ProjectileEmitter è presente.`,
        });
      }
    }
    if (rule.trigger === 'on_collision_player_enemy' && !hasEnemyOrTarget) {
      issues.push({
        code: 'RULE_MISSING_ENEMY',
        severity: 'warning',
        field: `rules.${rule.id}`,
        message: `La regola "${rule.label}" ascolta collisioni con nemici, ma non sono definiti nemici o palle.`,
      });
    }
  }

  // Controllo licenze asset secondo ROADMAP.md (LIC-001..LIC-003)
  // In locale le licenze unknown/restricted generano avviso, mentre canExportPublic le blocca per l'export pubblico
  const licenseCheck = checkExportLicenses(manifest.assets ?? []);
  for (const licIssue of licenseCheck.issues) {
    issues.push({
      code: licIssue.code,
      severity: licIssue.severity === 'error' ? 'warning' : licIssue.severity,
      field: 'assets',
      message: `${licIssue.message} ${licIssue.suggestion}`,
    });
  }

  const spriteAssetsCount = (manifest.assets ?? []).filter((a) => a.kind === 'sprite').length;
  if (spriteAssetsCount > 24) {
    issues.push({
      code: 'SPRITE_ASSETS_OVERFLOW',
      severity: 'error',
      field: 'assets',
      message: `Numero di sprite asset registrati (${spriteAssetsCount}) superiore al massimo del multiplexer (24). Riduci gli sprite asset o raggruppali.`,
    });
  }

  // Verifica dipendenze tra moduli engine (fonte unica: engine/modules.tsv -> engineModules.ts)
  const declaredFlags = new Set<string>();
  if (manifest.profile?.scroll === 'lanes') {
    declaredFlags.add('ENGINE_USE_RASTER_LANES');
    declaredFlags.add('ENGINE_USE_TILEMAP');
  }
  if (manifest.components.some((c) => c.type === 'PlatformerPlayer')) {
    declaredFlags.add('ENGINE_USE_PLATFORMER_PLAYER');
    declaredFlags.add('ENGINE_USE_TILE_COLLISION_EXT');
    declaredFlags.add('ENGINE_USE_TILEMAP');
  }
  if (assembledProject) {
    for (const file of assembledProject.files) {
      const matches = file.content.matchAll(/^\s*(ENGINE_USE_[A-Z0-9_]+)\s*=\s*1\b/gm);
      for (const m of matches) {
        declaredFlags.add(m[1]);
      }
    }
  }
  for (const depErr of validateEngineModuleFlags(declaredFlags)) {
    issues.push({
      code: 'MODULE_DEPENDENCY_ERROR',
      severity: 'error',
      field: 'engineFlags',
      message: `Dipendenza modulo engine mancante: ${depErr}.`,
    });
  }

  // Controllo segmenti ACME se fornito il progetto assemblato
  if (assembledProject) {
    const asm = assembleProject(assembledProject, engineFiles);
    if (!asm.ok) {
      for (const err of asm.errors) {
        issues.push({
          code: 'ASM_COMPILE_ERROR',
          severity: 'error',
          field: `${err.file}:${err.line}`,
          message: `${err.file}:${err.line} — ${err.message}`,
        });
      }
    } else {
      const sorted = [...asm.segments].sort((a, b) => a.start - b.start);
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const prevEnd = prev.end;
        if (curr.start <= prevEnd) {
          issues.push({
            code: 'MEMORY_SEGMENT_OVERLAP',
            severity: 'error',
            message: `Sovrapposizione memoria tra segmento $${prev.start.toString(16).toUpperCase()}-$${prevEnd.toString(16).toUpperCase()} e $${curr.start.toString(16).toUpperCase()}.`,
          });
        }
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    issues,
    zpUsedBytes,
    zpBudgetBytes: ZP_BUDGET,
    estimatedSprites,
    canExportPublic: licenseCheck.canExportPublic,
  };
}
