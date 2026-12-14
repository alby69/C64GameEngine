import { describe, expect, it } from 'vitest';
import catalogJson from '../../../assets/catalog.json';
import { GOLDEN_PROMPTS } from '../../data/goldenPrompts';
import { promptToLegoManifest } from '../../data/legoRegistry';
import {
  buildDecentralizedGameBundle,
  executeAgentMeshPipeline,
  parseDecentralizedGameBundle,
} from '../agentMeshEngine';
import { generateProjectFromManifest } from '../legoCodegen';

describe('AgentMesh multi-agent pipeline (R5.3–R5.7)', () => {
  it('R5.3: stesso prompt produce la stessa famiglia attesa in modalità Locale e AgentMesh', () => {
    const prompt = 'Sparatutto spaziale veloce con navicella ciano e ondate aliene';
    const localRun = executeAgentMeshPipeline({ prompt, mode: 'local' });
    const meshRun = executeAgentMeshPipeline({
      prompt,
      mode: 'agentmesh',
      catalogAssets: catalogJson.assets as any[],
    });

    expect(localRun.status).toBe('awaiting_approval');
    expect(meshRun.status).toBe('awaiting_approval');
    expect(localRun.proposedManifest?.profile?.family).toBe('shooter');
    expect(meshRun.proposedManifest?.profile?.family).toBe('shooter');
    expect(meshRun.steps.map((s) => s.role)).toEqual([
      'designer',
      'manifest',
      'scout',
      'level',
      'qa',
    ]);
    expect(meshRun.qaSummary?.assembleOk).toBe(true);
    expect(meshRun.qaSummary?.bootedOk).toBe(true);
  });

  it('R5.5: pipeline multi-agente raggiunge tasso di successo >= singolo agente su tutti i 54 golden prompt', () => {
    let singlePass = 0;
    let meshPass = 0;

    for (const gp of GOLDEN_PROMPTS) {
      const single = promptToLegoManifest(gp.prompt);
      if (single.profile?.family === gp.expectedFamily) {
        singlePass++;
      }

      const run = executeAgentMeshPipeline({
        prompt: gp.prompt,
        mode: 'agentmesh',
        catalogAssets: catalogJson.assets as any[],
      });
      if (
        run.status === 'awaiting_approval' &&
        run.proposedManifest?.profile?.family === gp.expectedFamily &&
        run.qaSummary?.assembleOk &&
        run.qaSummary?.bootedOk
      ) {
        meshPass++;
      }
    }

    expect(singlePass).toBe(GOLDEN_PROMPTS.length);
    expect(meshPass).toBeGreaterThanOrEqual(singlePass);
    expect(meshPass).toBe(GOLDEN_PROMPTS.length);
  });

  it('R5.6: interrompe in modo pulito al raggiungimento della soglia budget e salva lo snapshot', () => {
    const base = promptToLegoManifest('Breakout neon veloce');
    const stoppedByTokens = executeAgentMeshPipeline({
      prompt: 'Rendi tutto più veloce',
      mode: 'agentmesh',
      currentManifest: base,
      budget: { maxSteps: 6, maxTokens: 500, maxDurationMs: 10000 },
    });

    expect(stoppedByTokens.status).toBe('budget_exceeded');
    expect(stoppedByTokens.budgetUsed.tokens).toBeLessThanOrEqual(500);
    expect(stoppedByTokens.snapshotManifest).not.toBeNull();
    expect(stoppedByTokens.error).toContain('Budget');

    const stoppedBySteps = executeAgentMeshPipeline({
      prompt: 'Nuovo gioco puzzle match-3',
      mode: 'agentmesh',
      budget: { maxSteps: 2, maxTokens: 20000, maxDurationMs: 10000 },
    });
    expect(stoppedBySteps.status).toBe('budget_exceeded');
    expect(stoppedBySteps.steps.length).toBe(2);
    expect(stoppedBySteps.snapshotManifest?.profile?.family).toBe('puzzle');
  });

  it('R5.7: export/import bundle decentralizzato Nostr/IPFS verifica SHA-256 e blocca licenze unknown', async () => {
    const manifest = promptToLegoManifest('Avventura top-down in stanze collegate');
    manifest.assets = [
      {
        id: 'oga-hero',
        title: 'Hero CC0',
        kind: 'sprite',
        license: 'cc0',
        author: 'OpenGameArt',
      },
    ];
    const project = generateProjectFromManifest(manifest);

    const bundle = await buildDecentralizedGameBundle(project, manifest);
    expect(bundle.format).toBe('c64-decentralized-bundle/v1');
    expect(bundle.cid.startsWith('bafkc64')).toBe(true);
    expect(bundle.nostrEvent.kind).toBe(30078);
    expect(bundle.licenses.canExportPublic).toBe(true);

    const imported = await parseDecentralizedGameBundle(JSON.stringify(bundle));
    expect(imported.ok).toBe(true);
    expect(imported.project?.slug).toBe(project.slug);

    // Manomissione rilevata dal controllo SHA-256
    const tampered = { ...bundle, sha256: '0'.repeat(64) };
    const tamperedRes = await parseDecentralizedGameBundle(JSON.stringify(tampered));
    expect(tamperedRes.ok).toBe(false);

    // Licenza unknown bloccata (LIC-001)
    manifest.assets = [
      ...(manifest.assets ?? []),
      {
        id: 'bad-asset',
        title: 'Sprite sconosciuto',
        kind: 'sprite',
        license: 'unknown',
      },
    ];
    await expect(buildDecentralizedGameBundle(project, manifest)).rejects.toThrow(/LIC-001/);
  });
});
