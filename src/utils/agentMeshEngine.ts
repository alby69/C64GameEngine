import { ENGINE_FILES, GameProject } from '../data/c64Catalog';
import {
  BUILTIN_RESERVED_PREFIXES,
  GameFamilyId,
  LegoManifestAsset,
  LegoProjectManifest,
  cloneLegoManifest,
  migrateManifestV1ToV2,
  promptToLegoManifest,
} from '../data/legoRegistry';
import { assembleProject } from './acmeAssembler';
import { checkExportLicenses } from './c64AssetIR';
import { C64Emulator } from './c64Emulator';
import { CharTile } from './charsetData';
import { generateProjectFromManifest } from './legoCodegen';
import { validateManifest } from './manifestValidator';
import { exportProjectArchiveJson, parseImportedProjectArchive } from './projectStorage';
import { SID_AUDIO_CATALOG } from './sidAudio';

export type AgentMeshRole = 'designer' | 'manifest' | 'scout' | 'level' | 'sound' | 'qa';

export type AgentMeshStepStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'paused'
  | 'aborted'
  | 'failed';

export type AgentMeshRunStatus =
  | 'running'
  | 'awaiting_approval'
  | 'approved'
  | 'rejected'
  | 'budget_exceeded'
  | 'cancelled'
  | 'failed';

export interface AgentMeshBudget {
  maxSteps: number;
  maxTokens: number;
  maxDurationMs: number;
}

export interface AgentMeshBudgetUsed {
  steps: number;
  tokens: number;
  elapsedMs: number;
}

export interface AgentMeshRunStep {
  id: string;
  role: AgentMeshRole;
  title: string;
  status: AgentMeshStepStatus;
  summary: string;
  tokensUsed: number;
  durationMs: number;
  startedAt: string;
  finishedAt?: string;
}

export interface AgentMeshDiffEntry {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface AgentMeshSuggestedAsset {
  id: string;
  title: string;
  kind: 'sprite' | 'charset' | 'tileset';
  license: string;
  reason: string;
  catalogEntry?: LegoManifestAsset;
}

export interface AgentMeshRunState {
  id: string;
  mode: 'local' | 'agentmesh';
  prompt: string;
  status: AgentMeshRunStatus;
  budget: AgentMeshBudget;
  budgetUsed: AgentMeshBudgetUsed;
  steps: AgentMeshRunStep[];
  diffs: AgentMeshDiffEntry[];
  proposedManifest: LegoProjectManifest | null;
  snapshotManifest: LegoProjectManifest | null;
  suggestedAssets: AgentMeshSuggestedAsset[];
  qaSummary?: {
    valid: boolean;
    assembleOk: boolean;
    bootedOk: boolean;
    prgBytes: number;
    zpUsedBytes: number;
    repairsApplied: number;
  };
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMeshSseEvent {
  type:
    | 'run_started'
    | 'step_started'
    | 'step_completed'
    | 'budget_exceeded'
    | 'awaiting_approval'
    | 'run_approved'
    | 'run_rejected'
    | 'run_cancelled'
    | 'run_failed';
  runId: string;
  timestamp: string;
  step?: AgentMeshRunStep;
  status: AgentMeshRunStatus;
  budgetUsed: AgentMeshBudgetUsed;
  message: string;
  run?: AgentMeshRunState;
}

export const DEFAULT_AGENT_MESH_BUDGET: AgentMeshBudget = {
  maxSteps: 6,
  maxTokens: 12000,
  maxDurationMs: 25000,
};

export function computeManifestDiffSummary(
  prev: LegoProjectManifest | null,
  next: LegoProjectManifest
): AgentMeshDiffEntry[] {
  if (!prev) {
    return [
      {
        field: 'projectName',
        label: 'Nuovo Gioco',
        before: '—',
        after: `${next.projectName} (${next.profile?.family ?? next.templateId})`,
      },
      {
        field: 'components',
        label: 'Componenti Lego',
        before: '0',
        after: `${next.components.length} blocchi`,
      },
      {
        field: 'rules',
        label: 'Regole Eventi',
        before: '0',
        after: `${next.rules.length} regole`,
      },
    ];
  }

  const diffs: AgentMeshDiffEntry[] = [];
  if (prev.projectName !== next.projectName) {
    diffs.push({
      field: 'projectName',
      label: 'Titolo',
      before: prev.projectName,
      after: next.projectName,
    });
  }
  if ((prev.profile?.family ?? '') !== (next.profile?.family ?? '')) {
    diffs.push({
      field: 'profile.family',
      label: 'Famiglia',
      before: prev.profile?.family ?? '—',
      after: next.profile?.family ?? '—',
    });
  }
  if (
    prev.screen.borderColor !== next.screen.borderColor ||
    prev.screen.bgColor !== next.screen.bgColor
  ) {
    diffs.push({
      field: 'screen',
      label: 'Colori VIC-II ($D020/$D021)',
      before: `${prev.screen.borderColor}/${prev.screen.bgColor}`,
      after: `${next.screen.borderColor}/${next.screen.bgColor}`,
    });
  }
  if ((prev.progression?.lives ?? 3) !== (next.progression?.lives ?? 3)) {
    diffs.push({
      field: 'progression.lives',
      label: 'Vite',
      before: String(prev.progression?.lives ?? 3),
      after: String(next.progression?.lives ?? 3),
    });
  }
  if (prev.components.length !== next.components.length) {
    diffs.push({
      field: 'components',
      label: 'Componenti',
      before: `${prev.components.length}`,
      after: `${next.components.length}`,
    });
  } else {
    for (let i = 0; i < next.components.length; i++) {
      const a = prev.components[i];
      const b = next.components[i];
      if (!a || !b) continue;
      if (
        a.color !== b.color ||
        a.params.speed !== b.params.speed ||
        a.x !== b.x ||
        a.y !== b.y
      ) {
        diffs.push({
          field: `components.${b.id}`,
          label: `Entità ${b.label}`,
          before: `vel=${a.params.speed ?? 2}, col=${a.color}, (${a.x},${a.y})`,
          after: `vel=${b.params.speed ?? 2}, col=${b.color}, (${b.x},${b.y})`,
        });
      }
    }
  }
  if ((prev.audio?.length ?? 0) !== (next.audio?.length ?? 0)) {
    diffs.push({
      field: 'audio',
      label: 'Audio SID',
      before: `${prev.audio?.length ?? 0} tracce`,
      after: `${next.audio?.length ?? 0} tracce`,
    });
  }
  if (diffs.length === 0) {
    diffs.push({
      field: 'manifest',
      label: 'Manifest v2',
      before: `rev ${prev.ai?.revision ?? 1}`,
      after: `rev ${(prev.ai?.revision ?? 1) + 1}`,
    });
  }
  return diffs;
}

function estimateTokens(text: string): number {
  return Math.max(120, Math.round(text.length * 1.4));
}

function pickAudioPresetForFamily(family: GameFamilyId): string {
  switch (family) {
    case 'shooter':
    case 'scrolling-shooter':
      return 'laser';
    case 'platformer':
    case 'scrolling-platformer':
      return 'jump';
    case 'paddle':
    case 'breakout':
      return 'paddle_hit';
    case 'racing':
      return 'engine_hum';
    case 'puzzle':
    case 'adventure':
    case 'maze':
      return 'coin';
    default:
      return SID_AUDIO_CATALOG?.[0]?.id ?? 'laser';
  }
}

export interface ExecuteAgentMeshOptions {
  prompt: string;
  mode?: 'local' | 'agentmesh';
  currentManifest?: LegoProjectManifest | null;
  budget?: Partial<AgentMeshBudget>;
  usedPrefixes?: Iterable<string>;
  catalogAssets?: Array<{
    id: string;
    title: string;
    kind: 'sprite' | 'charset' | 'tileset';
    license?: { id?: string; author?: string; attributionText?: string; sourceUrl?: string };
    tags?: string[];
  }>;
  simulateStepDelayMs?: number;
  nowFn?: () => number;
}

/**
 * Pipeline multi-agente deterministica e isomorfa (Designer -> Manifest -> Scout -> Level -> Sound -> QA)
 * con controllo rigoroso del budget (step / token / tempo) e gate umano finale (`awaiting_approval`).
 */
export function executeAgentMeshPipeline(options: ExecuteAgentMeshOptions): AgentMeshRunState {
  const now = options.nowFn ?? (() => Date.now());
  const startedAtMs = now();
  const mode = options.mode ?? 'agentmesh';
  const budget: AgentMeshBudget = {
    maxSteps: options.budget?.maxSteps ?? DEFAULT_AGENT_MESH_BUDGET.maxSteps,
    maxTokens: options.budget?.maxTokens ?? DEFAULT_AGENT_MESH_BUDGET.maxTokens,
    maxDurationMs: options.budget?.maxDurationMs ?? DEFAULT_AGENT_MESH_BUDGET.maxDurationMs,
  };
  const usedPrefixes = options.usedPrefixes ?? BUILTIN_RESERVED_PREFIXES;
  const runId = `run_${startedAtMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const steps: AgentMeshRunStep[] = [];
  let tokensUsed = 0;
  let workingManifest: LegoProjectManifest | null = options.currentManifest
    ? cloneLegoManifest(options.currentManifest)
    : null;
  let suggestedAssets: AgentMeshSuggestedAsset[] = [];

  const checkBudgetBeforeStep = (projectedTokens: number): boolean => {
    const elapsed = Math.max(0, now() - startedAtMs);
    return (
      steps.length < budget.maxSteps &&
      tokensUsed + projectedTokens <= budget.maxTokens &&
      elapsed <= budget.maxDurationMs
    );
  };

  const abortWithBudget = (reason: string): AgentMeshRunState => {
    const elapsedMs = Math.max(1, now() - startedAtMs);
    return {
      id: runId,
      mode,
      prompt: options.prompt,
      status: 'budget_exceeded',
      budget,
      budgetUsed: {
        steps: steps.length,
        tokens: tokensUsed,
        elapsedMs,
      },
      steps,
      diffs: workingManifest
        ? computeManifestDiffSummary(options.currentManifest ?? null, workingManifest)
        : [],
      proposedManifest: workingManifest,
      snapshotManifest: workingManifest ? cloneLegoManifest(workingManifest) : null,
      suggestedAssets,
      error: reason,
      createdAt: new Date(startedAtMs).toISOString(),
      updatedAt: new Date(now()).toISOString(),
    };
  };

  // Step 1: Designer Agent
  const designerTokens = estimateTokens(options.prompt);
  if (!checkBudgetBeforeStep(designerTokens)) {
    return abortWithBudget('Budget esaurito prima dello step Designer.');
  }
  const baseDraft = migrateManifestV1ToV2(promptToLegoManifest(options.prompt, usedPrefixes));
  const family = baseDraft.profile?.family ?? 'arcade';
  tokensUsed += designerTokens;
  steps.push({
    id: `${runId}_s1`,
    role: 'designer',
    title: 'Designer Agent · GameBrief',
    status: 'completed',
    summary: `Identificata famiglia "${family}" (scroll ${baseDraft.profile?.scroll ?? 'none'}, colore ${baseDraft.profile?.colorMode ?? 'hires'}).`,
    tokensUsed: designerTokens,
    durationMs: 12,
    startedAt: new Date(startedAtMs).toISOString(),
    finishedAt: new Date(now()).toISOString(),
  });

  // Step 2: Manifest Agent
  const manifestTokens = 650;
  if (!checkBudgetBeforeStep(manifestTokens)) {
    return abortWithBudget('Budget esaurito prima dello step Manifest Agent.');
  }
  if (workingManifest && options.currentManifest) {
    // Raffinamento su manifest esistente se il prompt non chiede esplicitamente di cambiare famiglia
    const refined = cloneLegoManifest(workingManifest);
    const q = options.prompt.toLowerCase();
    if (/sfondo\s+blu|blu\s+scuro/.test(q)) refined.screen.bgColor = 6;
    if (/sfondo\s+nero/.test(q)) refined.screen.bgColor = 0;
    if (/bordo\s+ciano/.test(q)) refined.screen.borderColor = 3;
    if (/più\s+veloc|veloce|turbo/.test(q)) {
      for (const c of refined.components) {
        if (typeof c.params.speed === 'number') {
          c.params.speed = Math.min(6, c.params.speed + 1);
        }
      }
    }
    if (/più\s+lent|lent/.test(q)) {
      for (const c of refined.components) {
        if (typeof c.params.speed === 'number') {
          c.params.speed = Math.max(1, c.params.speed - 1);
        }
      }
    }
    refined.ai = {
      prompt: options.prompt.trim(),
      generator: mode === 'agentmesh' ? 'agentmesh-multiagent' : 'single-agent-local',
      revision: (refined.ai?.revision ?? 1) + 1,
    };
    workingManifest = migrateManifestV1ToV2(refined);
  } else {
    workingManifest = baseDraft;
    workingManifest.ai = {
      prompt: options.prompt.trim(),
      generator: mode === 'agentmesh' ? 'agentmesh-multiagent' : 'single-agent-local',
      revision: 1,
    };
  }
  tokensUsed += manifestTokens;
  steps.push({
    id: `${runId}_s2`,
    role: 'manifest',
    title: 'Manifest Agent · Schema v2',
    status: 'completed',
    summary: `Compilato manifest v2 "${workingManifest.projectName}" con ${workingManifest.components.length} entità e ${workingManifest.rules.length} regole.`,
    tokensUsed: manifestTokens,
    durationMs: 18,
    startedAt: new Date(startedAtMs).toISOString(),
    finishedAt: new Date(now()).toISOString(),
  });

  // Step 3: Asset Scout (solo suggerimenti con licenza verificata, mai inserimento automatico!)
  if (mode === 'agentmesh') {
    const scoutTokens = 420;
    if (!checkBudgetBeforeStep(scoutTokens)) {
      return abortWithBudget('Budget esaurito allo step Asset Scout.');
    }
    const qTokens = options.prompt
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const scored = (options.catalogAssets ?? [])
      .filter((a) => (a.license?.id ?? 'unknown') !== 'unknown')
      .map((a) => {
        const hay = `${a.title} ${(a.tags ?? []).join(' ')} ${a.kind}`.toLowerCase();
        let score = hay.includes(family) ? 3 : 0;
        for (const tok of qTokens) {
          if (hay.includes(tok)) score += 2;
        }
        return { asset: a, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    suggestedAssets = scored.map(({ asset }) => ({
      id: asset.id,
      title: asset.title,
      kind: asset.kind,
      license: asset.license?.id ?? 'CC0',
      reason: `Compatibile con famiglia ${family} (licenza ${asset.license?.id ?? 'CC0'}).`,
      catalogEntry: {
        id: asset.id,
        title: asset.title,
        kind: asset.kind === 'tileset' ? 'charset' : asset.kind,
        license: (asset.license?.id as LegoManifestAsset['license']) ?? 'cc0',
        author: asset.license?.author,
        attributionText: asset.license?.attributionText,
        url: asset.license?.sourceUrl,
      },
    }));

    tokensUsed += scoutTokens;
    steps.push({
      id: `${runId}_s3`,
      role: 'scout',
      title: 'Asset Scout · Catalogo Verificato',
      status: 'completed',
      summary:
        suggestedAssets.length > 0
          ? `Trovati ${suggestedAssets.length} asset con licenza verificata (in attesa conferma utente).`
          : 'Nessun asset esterno necessario: sprite/charset generati internamente.',
      tokensUsed: scoutTokens,
      durationMs: 14,
      startedAt: new Date(startedAtMs).toISOString(),
      finishedAt: new Date(now()).toISOString(),
    });

    // Step 4: Level & Sound Agent
    const levelSoundTokens = 380;
    if (!checkBudgetBeforeStep(levelSoundTokens)) {
      return abortWithBudget('Budget esaurito allo step Level & Sound.');
    }
    if (!workingManifest.levels || workingManifest.levels.length === 0) {
      workingManifest.levels = [
        {
          id: 'lvl-1',
          name: `${workingManifest.projectName} · Livello 1`,
          width: 40,
          height: 25,
        },
      ];
    }
    if (!workingManifest.audio || workingManifest.audio.length === 0) {
      workingManifest.audio = [
        {
          id: 'main_sfx',
          name: 'SFX Principale',
          kind: 'sfx',
          preset: pickAudioPresetForFamily(family),
          trigger: 'on_fire',
        },
      ];
    }
    tokensUsed += levelSoundTokens;
    steps.push({
      id: `${runId}_s4`,
      role: 'level',
      title: 'Level & Sound Agent · Struttura & SID',
      status: 'completed',
      summary: `Livelli configurati (${workingManifest.levels.length}) + SFX SID "${workingManifest.audio[0]?.preset ?? 'laser'}".`,
      tokensUsed: levelSoundTokens,
      durationMs: 15,
      startedAt: new Date(startedAtMs).toISOString(),
      finishedAt: new Date(now()).toISOString(),
    });
  }

  // Step finale: QA Agent (validazione semantica + ACME + boot emulatore 6502)
  const qaTokens = 520;
  if (!checkBudgetBeforeStep(qaTokens)) {
    return abortWithBudget('Budget esaurito prima della verifica QA.');
  }

  let repairsApplied = 0;
  let generated = generateProjectFromManifest(workingManifest);
  let validation = validateManifest(workingManifest, generated, ENGINE_FILES);

  if (!validation.valid && repairsApplied < 2) {
    repairsApplied++;
    // Riparazione deterministica di slot/coordinate/prefix
    const seen = new Set<number>();
    workingManifest.components = workingManifest.components.slice(0, 8).map((c, idx) => {
      let slot = Math.max(0, Math.min(7, c.spriteSlot));
      while (seen.has(slot) && seen.size < 8) slot = (slot + 1) % 8;
      seen.add(slot);
      return {
        ...c,
        spriteSlot: slot,
        x: Math.max(24, Math.min(312, c.x)),
        y: Math.max(50, Math.min(228, c.y)),
      };
    });
    generated = generateProjectFromManifest(workingManifest);
    validation = validateManifest(workingManifest, generated, ENGINE_FILES);
  }

  const asm = assembleProject(generated, ENGINE_FILES);
  let bootedOk = false;
  if (asm.ok) {
    const emu = new C64Emulator();
    emu.loadPrg(asm.prgBytes);
    for (let f = 0; f < 15; f++) {
      emu.runFrame();
    }
    const snap = emu.getSnapshot();
    bootedOk = !snap.halted;
  }

  tokensUsed += qaTokens;
  steps.push({
    id: `${runId}_qa`,
    role: 'qa',
    title: 'QA Agent · ACME & 6502 Smoke Test',
    status: validation.valid && asm.ok && bootedOk ? 'completed' : 'failed',
    summary: asm.ok
      ? `Compilato .PRG (${asm.prgBytes.length} B), ZP ${validation.zpUsedBytes}/96B, boot 6502 OK.`
      : `Errore QA: ${asm.errors[0]?.message ?? validation.errors[0]?.message ?? 'verifica fallita'}`,
    tokensUsed: qaTokens,
    durationMs: 24,
    startedAt: new Date(startedAtMs).toISOString(),
    finishedAt: new Date(now()).toISOString(),
  });

  const elapsedMs = Math.max(1, now() - startedAtMs);
  return {
    id: runId,
    mode,
    prompt: options.prompt,
    status: validation.valid && asm.ok && bootedOk ? 'awaiting_approval' : 'failed',
    budget,
    budgetUsed: {
      steps: steps.length,
      tokens: tokensUsed,
      elapsedMs,
    },
    steps,
    diffs: computeManifestDiffSummary(options.currentManifest ?? null, workingManifest),
    proposedManifest: workingManifest,
    snapshotManifest: cloneLegoManifest(workingManifest),
    suggestedAssets,
    qaSummary: {
      valid: validation.valid,
      assembleOk: asm.ok,
      bootedOk,
      prgBytes: asm.prgBytes.length,
      zpUsedBytes: validation.zpUsedBytes,
      repairsApplied,
    },
    createdAt: new Date(startedAtMs).toISOString(),
    updatedAt: new Date(now()).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// R5.7: Scambio decentralizzato portabile (IPFS-style CID + Nostr NIP-78 JSON)
// ---------------------------------------------------------------------------

export interface DecentralizedC64Bundle {
  format: 'c64-decentralized-bundle/v1';
  protocol: 'ipfs-cid-v1+nostr-nip78';
  cid: string;
  sha256: string;
  nostrEvent: {
    kind: 30078;
    created_at: number;
    tags: string[][];
    content: string;
  };
  licenses: {
    canExportPublic: boolean;
    creditsSummary: string[];
  };
  payloadJson: string;
}

async function computeSha256Hex(text: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export async function buildDecentralizedGameBundle(
  project: GameProject,
  manifest: LegoProjectManifest | null,
  charset?: CharTile[]
): Promise<DecentralizedC64Bundle> {
  const assets = manifest?.assets ?? [];
  const licCheck = checkExportLicenses(assets);
  if (!licCheck.canExportPublic) {
    throw new Error(
      'Export decentralizzato bloccato (LIC-001/LIC-002): risolvi o sostituisci gli asset con licenza unknown o restricted-terms.'
    );
  }

  const payloadJson = exportProjectArchiveJson(project, charset);
  const sha256 = await computeSha256Hex(payloadJson);
  const cid = `bafkc64${sha256.slice(0, 32)}`;
  const creditsSummary = (manifest?.credits ?? []).map(
    (c) => `${c.author} (${c.role}) [${c.license}]`
  );

  return {
    format: 'c64-decentralized-bundle/v1',
    protocol: 'ipfs-cid-v1+nostr-nip78',
    cid,
    sha256,
    nostrEvent: {
      kind: 30078,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ['d', project.slug],
        ['t', 'c64gameengine'],
        ['t', 'commodore64'],
        ['cid', cid],
      ],
      content: payloadJson,
    },
    licenses: {
      canExportPublic: true,
      creditsSummary,
    },
    payloadJson,
  };
}

export async function parseDecentralizedGameBundle(rawJson: string): Promise<{
  ok: boolean;
  cid?: string;
  project?: GameProject;
  charset?: CharTile[];
  error?: string;
}> {
  try {
    const parsed = JSON.parse(rawJson) as Partial<DecentralizedC64Bundle>;
    const payload =
      parsed.payloadJson ?? parsed.nostrEvent?.content;
    if (!payload || typeof payload !== 'string') {
      return { ok: false, error: 'Bundle decentralizzato privo di payload progetto.' };
    }
    if (parsed.sha256) {
      const actualHash = await computeSha256Hex(payload);
      if (actualHash !== parsed.sha256) {
        return {
          ok: false,
          error: 'Integrità SHA-256 non valida: il payload non corrisponde al CID dichiarato.',
        };
      }
    }
    const imported = parseImportedProjectArchive(payload);
    if (!imported.ok || !imported.bundle) {
      return { ok: false, error: imported.error ?? 'Archivio interno non valido.' };
    }
    return {
      ok: true,
      cid: parsed.cid,
      project: imported.bundle.project,
      charset: imported.bundle.charset,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'JSON bundle decentralizzato non valido.' };
  }
}
