import { C64_PALETTE } from '../core/c64Types';
import { CLASSIC_MANIFEST_PRESETS, type ClassicPresetId } from './classicManifestPresets';
import { LEGO_COMPONENT_CATALOG } from './legoComponents';
import { GENRE_PROFILES } from './legoGenreProfiles';
import { LEGO_TEMPLATES } from './legoTemplates';
import type {
  AssetLicense,
  GameFamilyId,
  GenreProfileSpec,
  LegoComponentInstance,
  LegoComponentMeta,
  LegoComponentType,
  LegoManifestAiMeta,
  LegoManifestAsset,
  LegoManifestAudio,
  LegoManifestCredit,
  LegoManifestLevel,
  LegoManifestProfile,
  LegoManifestProgression,
  LegoParamField,
  LegoProjectManifest,
  LegoRule,
  LegoRuleAction,
  LegoRuleActionType,
  LegoRuleTrigger,
  LegoTemplateId,
  LegoTemplateSpec,
} from './legoTypes';

export {
  CLASSIC_MANIFEST_PRESETS,
  GENRE_PROFILES,
  LEGO_COMPONENT_CATALOG,
  LEGO_TEMPLATES,
  type AssetLicense,
  type ClassicPresetId,
  type GameFamilyId,
  type GenreProfileSpec,
  type LegoComponentInstance,
  type LegoComponentMeta,
  type LegoComponentType,
  type LegoManifestAiMeta,
  type LegoManifestAsset,
  type LegoManifestAudio,
  type LegoManifestCredit,
  type LegoManifestLevel,
  type LegoManifestProfile,
  type LegoManifestProgression,
  type LegoParamField,
  type LegoProjectManifest,
  type LegoRule,
  type LegoRuleAction,
  type LegoRuleActionType,
  type LegoRuleTrigger,
  type LegoTemplateId,
  type LegoTemplateSpec,
};

export const ENGINE_VERSION = '2.4.0';
export const SUPPORTED_MANIFEST_SCHEMA_VERSION = 2;

export function templateToFamily(templateId: LegoTemplateId): GameFamilyId {
  switch (templateId) {
    case 'space-shooter':
      return 'shooter';
    case 'platformer-25m':
      return 'platformer';
    case 'river-crosser':
      return 'crosser';
    case 'pong-arena':
      return 'paddle';
    case 'brick-breaker':
      return 'breakout';
    case 'puzzle-blocks':
      return 'puzzle';
    case 'scrolling-shooter':
      return 'scrolling-shooter';
    case 'maze-collector':
      return 'maze';
    case 'scrolling-platformer':
      return 'scrolling-platformer';
    case 'top-down-racing':
      return 'racing';
    case 'top-down-adventure':
      return 'adventure';
    case 'sports-combat':
      return 'sports';
    default:
      return 'arcade';
  }
}

export const BUILTIN_RESERVED_PREFIXES = ['si', 'ast', 'frog', 'f1', 'dk', 'cav', 'hel', 'pp'];

export function deriveUniquePrefix(slug: string, usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES): string {
  const used = new Set(Array.from(usedPrefixes, (p) => p.toLowerCase()));
  const parts = slug
    .toLowerCase()
    .split(/[-_]+/)
    .map((p) => p.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  const joined = parts.join('') || 'gm';

  const candidates: string[] = [];
  if (parts.length >= 2) {
    const initials = parts.map((p) => p[0]).join('').slice(0, 4);
    if (initials.length >= 2) candidates.push(initials);
  }
  candidates.push(joined.slice(0, 3), joined.slice(0, 2), joined.slice(0, 4), joined.slice(0, 5));

  const base = (candidates[0] || joined.slice(0, 3)).padEnd(2, 'x').slice(0, 4);
  for (const cand of candidates) {
    if (cand.length >= 2 && !used.has(cand)) return cand;
  }

  for (let n = 2; n < 100; n++) {
    const suff = `${base.slice(0, 3)}${n}`.slice(0, 5);
    if (!used.has(suff)) return suff;
  }
  return base;
}

export function cloneLegoManifest(manifest: LegoProjectManifest): LegoProjectManifest {
  return JSON.parse(JSON.stringify(manifest)) as LegoProjectManifest;
}

export function migrateManifestV1ToV2(manifest: LegoProjectManifest): LegoProjectManifest {
  const m = cloneLegoManifest(manifest);
  const family = m.profile?.family ?? templateToFamily(m.templateId);
  const profileSpec = GENRE_PROFILES[family] ?? GENRE_PROFILES.arcade;
  const hud = m.components.find((c) => c.type === 'ScoreHUD');
  const lives = m.progression?.lives ?? hud?.params.initialLives ?? 3;

  return {
    ...m,
    schemaVersion: 2,
    engineVersion: m.engineVersion ?? ENGINE_VERSION,
    profile: m.profile ?? {
      family,
      subtype: m.templateId,
      scroll: profileSpec.defaultScroll,
      colorMode: profileSpec.defaultColorMode,
      players: 1,
    },
    progression: m.progression ?? {
      lives,
      levels: m.levels?.length || 1,
      ...(family === 'paddle' ? { winScore: lives } : {}),
    },
    assets: m.assets ?? [],
    levels: m.levels ?? [],
    audio: m.audio ?? [],
    credits: m.credits ?? [],
  };
}

/**
 * Converte una descrizione testuale in linguaggio naturale in un manifest Lego v2
 * completo e immediatamente compilabile su C64GameEngine (supporta tutte le 13 famiglie R6.1–R6.9).
 */
export function promptToLegoManifest(
  promptText: string,
  usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES
): LegoProjectManifest {
  const q = promptText.toLowerCase();

  let baseTemplate: LegoTemplateId = 'space-shooter';
  if (/breakout|arkanoid|matton|brick/.test(q)) {
    baseTemplate = 'brick-breaker';
  } else if (/puzzle|match-?3|blocchi|tetris|griglia\s+colorat|combo\s+gemm/.test(q)) {
    baseTemplate = 'puzzle-blocks';
  } else if (/scorriment.*sparat|sparat.*scorriment|scrolling\s+shoot|shmup|starfield|orizzontale.*caccia/.test(q)) {
    baseTemplate = 'scrolling-shooter';
  } else if (/piattaform.*scorriment|platform.*scorriment|side-?scroll|sky\s+runner|corridore/.test(q)) {
    baseTemplate = 'scrolling-platformer';
  } else if (/cors[ae]\s+dall|top-?down\s+rac|formula\s*1|\bf1\b|autodrom|monoposto|sorpass.*pista|turbo\s+gp/.test(q)) {
    baseTemplate = 'top-down-racing';
  } else if (/avventura\s+(top-?down|a\s+schermate)|stanze\s+collegate|multi-?stanz|zelda|sidonia|guardiani\s+e\s+chiav/.test(q)) {
    baseTemplate = 'top-down-adventure';
  } else if (/combattiment|duell|karate|pugilat|sport|1v1|lottator|sfidante\s+cpu/.test(q)) {
    baseTemplate = 'sports-combat';
  } else if (/pac-?man|boulder\s*dash|pillol|labirinto\s+con\s+muri|muri\s+e\s+gemm|\bmaze\b/.test(q)) {
    baseTemplate = 'maze-collector';
  } else if (/ping\s*pong|pong|tennis|racchett|tavol|cpu/.test(q)) {
    baseTemplate = 'pong-arena';
  } else if (/rana|frog|traffic|corsie|fiume|tronc|strada|auto|macchin/.test(q)) {
    baseTemplate = 'river-crosser';
  } else if (/salt|platform|piattaform|baril|scale|kong|eroe|mario|grav|castell/.test(q)) {
    baseTemplate = 'platformer-25m';
  } else if (/sparatutt|shooter|navicell|astronav|invasor|alien|ufo|cannone|asteroid/.test(q)) {
    baseTemplate = 'space-shooter';
  } else if (/labirint|esplor|cavern|dungeon|gemm|monet|tesor|fantasm|minim|vuot|semplic|ciao|hello|base|arcade/.test(q)) {
    baseTemplate = 'minimal-arcade';
  }

  const tpl = LEGO_TEMPLATES.find((t) => t.id === baseTemplate) ?? LEGO_TEMPLATES[0];
  const m = migrateManifestV1ToV2(tpl.defaultManifest);

  const isFast = /veloce|rapid|fast|turboracer|frenet|turbo/.test(q);
  const isSlow = /lent|calm|facil|rilass/.test(q);
  const speedDelta = isFast ? 2 : isSlow ? -1 : 0;

  if (baseTemplate === 'pong-arena') {
    m.projectName = 'Ping Pong 2D';
    m.slug = 'ping-pong';
    m.prefix = 'pp';
    m.screen.titleLine1 = 'PING PONG 2D - C64 EDITION';
  } else if (baseTemplate === 'river-crosser') {
    m.projectName = 'Frog Crossing 64';
    m.slug = 'frog-crossing';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'FROG CROSSING 64';
    const laneMatch = q.match(/(\d+)\s+cors/);
    const laneCount = laneMatch ? Math.max(1, Math.min(4, parseInt(laneMatch[1], 10))) : 2;
    const baseCars = m.components.filter((c) => c.type !== 'TrafficPool');
    const laneYs = [164, 134, 104, 80];
    const laneCols = [2, 7, 10, 3];
    for (let i = 0; i < laneCount; i++) {
      baseCars.push({
        id: `car_${i + 1}`,
        type: 'TrafficPool',
        label: `Traffico Corsia ${i + 1}`,
        x: 70 + i * 55,
        y: laneYs[i] ?? 120,
        color: laneCols[i] ?? 2,
        spriteSlot: (i % 2) + 1,
        params: {
          speed: Math.max(1, Math.min(6, 2 + (i % 3) + speedDelta)),
          pattern: 'lane_scroll',
          frequency: 1,
        },
      });
    }
    m.components = baseCars;
  } else if (baseTemplate === 'platformer-25m') {
    m.projectName = 'Kong Runner 64';
    m.slug = 'kong-runner';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'KONG RUNNER 64';
  } else if (baseTemplate === 'space-shooter') {
    m.projectName = 'Galaxy Blaster 64';
    m.slug = 'galaxy-blaster';
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
    m.screen.titleLine1 = 'GALAXY BLASTER 64';
  } else {
    m.prefix = deriveUniquePrefix(m.slug, usedPrefixes);
  }

  for (const comp of m.components) {
    if (comp.params.speed !== undefined && speedDelta !== 0 && comp.type !== 'TrafficPool') {
      comp.params.speed = Math.max(1, Math.min(6, comp.params.speed + speedDelta));
    }
  }

  for (const col of C64_PALETTE) {
    if (col.id > 0 && q.includes(col.name.toLowerCase())) {
      const ply = m.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer');
      if (ply) ply.color = col.id;
      break;
    }
  }

  m.description = `Generato da prompt: "${promptText.trim().slice(0, 90)}"`;
  m.ai = { prompt: promptText.trim(), generator: 'promptToLegoManifest', revision: 1 };
  return m;
}

export function buildManifestForFamily(
  family: GameFamilyId,
  usedPrefixes: Iterable<string> = BUILTIN_RESERVED_PREFIXES
): LegoProjectManifest {
  const spec = GENRE_PROFILES[family];
  const tpl = LEGO_TEMPLATES.find((t) => t.id === spec.defaultTemplateId) ?? LEGO_TEMPLATES[0];
  const base = migrateManifestV1ToV2(tpl.defaultManifest);
  base.prefix = deriveUniquePrefix(base.slug, usedPrefixes);
  return base;
}
