import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
  StopCircle,
  X,
} from 'lucide-react';
import { ENGINE_FILES } from '../data/c64Catalog';
import { LegoProjectManifest, migrateManifestV1ToV2 } from '../data/legoRegistry';
import {
  AgentMeshRunState,
  DEFAULT_AGENT_MESH_BUDGET,
  executeAgentMeshPipeline,
} from '../utils/agentMeshEngine';
import { generateProjectFromManifest } from '../utils/legoCodegen';
import { validateManifest } from '../utils/manifestValidator';

interface AgentMeshRunPanelProps {
  manifest: LegoProjectManifest;
  onApplyManifest: (next: LegoProjectManifest) => void;
}

export const AgentMeshRunPanel: React.FC<AgentMeshRunPanelProps> = ({
  manifest,
  onApplyManifest,
}) => {
  const [engineMode, setEngineMode] = useState<'local' | 'agentmesh'>('agentmesh');
  const [prompt, setPrompt] = useState('');
  const [maxTokens, setMaxTokens] = useState<number>(DEFAULT_AGENT_MESH_BUDGET.maxTokens);
  const [maxSteps, setMaxSteps] = useState<number>(DEFAULT_AGENT_MESH_BUDGET.maxSteps);
  const [runState, setRunState] = useState<AgentMeshRunState | null>(null);
  const [includeSuggestedAssets, setIncludeSuggestedAssets] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    return () => {
      esRef.current?.close();
    };
  }, []);

  const handleStartRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setError(null);
    setLoading(true);
    esRef.current?.close();

    if (engineMode === 'local') {
      const localRun = executeAgentMeshPipeline({
        prompt: prompt.trim(),
        mode: 'local',
        currentManifest: manifest,
        budget: { maxSteps, maxTokens, maxDurationMs: 25000 },
      });
      setRunState(localRun);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/v1/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          currentManifest: manifest,
          mode: 'agentmesh',
          budget: { maxSteps, maxTokens, maxDurationMs: 25000 },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.run) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const created: AgentMeshRunState = data.run;
      setRunState(created);

      const es = new EventSource(`/api/v1/runs/${created.id}/events`);
      esRef.current = es;

      const handleEvt = (raw: MessageEvent) => {
        try {
          const payload = JSON.parse(raw.data);
          if (payload.run) {
            setRunState(payload.run);
          } else if (payload.step) {
            setRunState((prev) => {
              if (!prev) return prev;
              const existingIdx = prev.steps.findIndex((s) => s.id === payload.step.id);
              const nextSteps =
                existingIdx >= 0
                  ? prev.steps.map((s, i) => (i === existingIdx ? payload.step : s))
                  : [...prev.steps, payload.step];
              return {
                ...prev,
                status: payload.status ?? prev.status,
                budgetUsed: payload.budgetUsed ?? prev.budgetUsed,
                steps: nextSteps,
              };
            });
          }
          if (
            ['awaiting_approval', 'budget_exceeded', 'cancelled', 'failed', 'approved', 'rejected'].includes(
              payload.status
            )
          ) {
            setLoading(false);
            es.close();
          }
        } catch {
          // ignore malformed event chunk
        }
      };

      for (const evtName of [
        'run_started',
        'step_started',
        'step_completed',
        'budget_exceeded',
        'awaiting_approval',
        'run_cancelled',
        'run_failed',
      ]) {
        es.addEventListener(evtName, handleEvt);
      }

      es.onerror = () => {
        es.close();
        setLoading(false);
      };
    } catch {
      // Fallback locale se server offline (mantiene stesso contratto AgentMeshRunState)
      const offlineRun = executeAgentMeshPipeline({
        prompt: prompt.trim(),
        mode: 'agentmesh',
        currentManifest: manifest,
        budget: { maxSteps, maxTokens, maxDurationMs: 25000 },
      });
      setRunState(offlineRun);
      setLoading(false);
    }
  };

  const handleApproveOrReject = async (approve: boolean) => {
    if (!runState) return;
    if (runState.mode === 'agentmesh' && runState.id.startsWith('run_')) {
      try {
        await fetch(`/api/v1/runs/${runState.id}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approve }),
        });
      } catch {
        // Offline/local state update below still applies cleanly
      }
    }

    if (approve && runState.proposedManifest) {
      const normalized = migrateManifestV1ToV2(runState.proposedManifest);
      if (includeSuggestedAssets && runState.suggestedAssets.length > 0) {
        const existingIds = new Set((normalized.assets ?? []).map((a) => a.id));
        const extra = runState.suggestedAssets
          .filter((a) => a.catalogEntry && !existingIds.has(a.id))
          .map((a) => a.catalogEntry!);
        normalized.assets = [...(normalized.assets ?? []), ...extra];
      }
      const proj = generateProjectFromManifest(normalized);
      const val = validateManifest(normalized, proj, ENGINE_FILES);
      if (!val.valid) {
        setError(val.errors[0]?.message || 'Validazione fallita prima del commit.');
        return;
      }
      onApplyManifest(normalized);
      setPrompt('');
      setRunState((prev) => (prev ? { ...prev, status: 'approved' } : prev));
    } else {
      setRunState((prev) => (prev ? { ...prev, status: 'rejected' } : prev));
    }
  };

  const handleCancel = async () => {
    if (!runState) return;
    esRef.current?.close();
    setLoading(false);
    try {
      const res = await fetch(`/api/v1/runs/${runState.id}/cancel`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data?.run) setRunState(data.run);
        return;
      }
    } catch {
      // ignore
    }
    setRunState((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
  };

  const pctTokens = runState
    ? Math.min(100, Math.round((runState.budgetUsed.tokens / Math.max(1, runState.budget.maxTokens)) * 100))
    : 0;

  return (
    <div className="p-2.5 rounded border border-[#2a3347] bg-[#0d1117] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d2a8ff]">
          <Cpu className="w-3.5 h-3.5" />
          Orchestrazione Run
        </span>
        <div className="flex items-center gap-1 text-[10px] bg-[#161b26] p-0.5 rounded border border-[#242c3d]">
          <button
            type="button"
            onClick={() => setEngineMode('local')}
            className={`px-2 py-0.5 rounded ${
              engineMode === 'local' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e]'
            }`}
          >
            Locale
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('agentmesh')}
            className={`px-2 py-0.5 rounded ${
              engineMode === 'agentmesh' ? 'bg-[#8957e5] text-white' : 'text-[#8b949e]'
            }`}
          >
            AgentMesh
          </button>
        </div>
      </div>

      <form onSubmit={handleStartRun} className="space-y-2">
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Es. 'Aggiungi nemici più veloci e imposta sfondo blu scuro'"
          className="w-full px-2.5 py-1.5 rounded border border-[#242c3d] bg-[#161b26] text-xs text-white focus:outline-none focus:border-[#8957e5]"
        />
        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-[#8b949e]">
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded border border-[#242c3d] bg-[#111622]">
            <span>Max Step</span>
            <input
              type="number"
              min={1}
              max={12}
              value={maxSteps}
              onChange={(e) => setMaxSteps(Math.max(1, Number(e.target.value)))}
              className="w-10 bg-transparent text-right font-mono text-white focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded border border-[#242c3d] bg-[#111622]">
            <span>Budget Token</span>
            <input
              type="number"
              min={200}
              step={500}
              value={maxTokens}
              onChange={(e) => setMaxTokens(Math.max(200, Number(e.target.value)))}
              className="w-14 bg-transparent text-right font-mono text-white focus:outline-none"
            />
          </label>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#8957e5] hover:bg-[#9e70f3] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {loading ? 'Run in corso...' : `Avvia ${engineMode === 'agentmesh' ? 'AgentMesh' : 'Locale'}`}
          </button>
          {loading && (
            <button
              type="button"
              onClick={handleCancel}
              title="Interrompi run"
              className="px-2.5 py-1.5 rounded border border-[#f85149]/60 bg-[#161b26] text-xs text-[#f85149] hover:bg-[#2a1517]"
            >
              <StopCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>

      {error && (
        <div className="p-2 rounded border border-[#f85149]/50 bg-[#161b26] text-[11px] text-[#f85149] flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {runState && (
        <div className="p-2.5 rounded border border-[#2a3347] bg-[#111622] space-y-2.5">
          {/* Budget & Status Header */}
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-white flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#d2a8ff]" />
              Timeline Run ({runState.mode})
            </span>
            <span
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                runState.status === 'awaiting_approval'
                  ? 'bg-[#2a2112] text-[#f2cc60]'
                  : runState.status === 'approved'
                  ? 'bg-[#13291b] text-[#7ee787]'
                  : runState.status === 'budget_exceeded' || runState.status === 'failed'
                  ? 'bg-[#2a1517] text-[#f85149]'
                  : 'bg-[#1f293d] text-[#79c0ff]'
              }`}
            >
              {runState.status}
            </span>
          </div>

          <div className="space-y-1 text-[10px] font-mono text-[#8b949e]">
            <div className="flex items-center justify-between">
              <span>
                Step {runState.budgetUsed.steps}/{runState.budget.maxSteps} · Token {runState.budgetUsed.tokens}/
                {runState.budget.maxTokens}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {runState.budgetUsed.elapsedMs}ms
              </span>
            </div>
            <div className="h-1 w-full rounded bg-[#161b26] overflow-hidden">
              <div
                className={`h-full ${pctTokens >= 90 ? 'bg-[#f85149]' : 'bg-[#8957e5]'}`}
                style={{ width: `${pctTokens}%` }}
              />
            </div>
          </div>

          {/* Agent Timeline Steps */}
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {runState.steps.map((step) => (
              <div
                key={step.id}
                className="p-1.5 rounded border border-[#242c3d] bg-[#0d1117] text-[10.5px] space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#e6edf3] flex items-center gap-1">
                    {step.status === 'completed' ? (
                      <CheckCircle2 className="w-3 h-3 text-[#7ee787]" />
                    ) : step.status === 'running' ? (
                      <Loader2 className="w-3 h-3 text-[#79c0ff] animate-spin" />
                    ) : (
                      <ShieldAlert className="w-3 h-3 text-[#f85149]" />
                    )}
                    {step.title}
                  </span>
                  <span className="font-mono text-[9.5px] text-[#6e7681]">
                    {step.tokensUsed}t · {step.durationMs}ms
                  </span>
                </div>
                <div className="text-[#8b949e] leading-snug">{step.summary}</div>
              </div>
            ))}
          </div>

          {runState.error && (
            <div className="text-[11px] text-[#f2cc60] bg-[#2a2112] border border-[#d29922]/40 rounded p-1.5">
              {runState.error} (Stato salvato nel snapshot).
            </div>
          )}

          {/* Diff + Suggested Assets Gate */}
          {runState.status === 'awaiting_approval' && runState.proposedManifest && (
            <div className="space-y-2 border-t border-[#242c3d] pt-2">
              {runState.diffs.length > 0 && (
                <div className="space-y-1 text-[10.5px]">
                  <div className="font-semibold text-[#79c0ff]">Diff proposto</div>
                  {runState.diffs.map((d, i) => (
                    <div key={i} className="font-mono bg-[#0d1117] px-1.5 py-1 rounded border border-[#242c3d]">
                      <span className="text-[#8b949e]">{d.label}: </span>
                      <span className="text-[#ffa657]">{d.before}</span> →{' '}
                      <span className="text-[#7ee787]">{d.after}</span>
                    </div>
                  ))}
                </div>
              )}

              {runState.suggestedAssets.length > 0 && (
                <label className="flex items-start gap-2 text-[10.5px] text-[#c9d1d9] bg-[#0d1117] p-1.5 rounded border border-[#242c3d] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSuggestedAssets}
                    onChange={(e) => setIncludeSuggestedAssets(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Includi {runState.suggestedAssets.length} asset verificati proposti da Scout (
                    {runState.suggestedAssets.map((a) => `${a.title} [${a.license}]`).join(', ')})
                  </span>
                </label>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApproveOrReject(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-[#2ea043] hover:bg-[#3fb950] text-[11px] font-semibold text-white"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approva e Applica
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveOrReject(false)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-[#2a3347] hover:border-[#f85149] text-[11px] text-[#c9d1d9]"
                >
                  <X className="w-3.5 h-3.5" />
                  Rifiuta
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
