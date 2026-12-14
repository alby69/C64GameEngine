import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Code2, Loader2, Sparkles, X } from 'lucide-react';
import { LegoProjectManifest, migrateManifestV1ToV2 } from '../data/legoRegistry';
import { ENGINE_FILES, GameProject } from '../data/c64Catalog';
import { assembleProject } from '../utils/acmeAssembler';
import { generateProjectFromManifest } from '../utils/legoCodegen';
import { validateManifest } from '../utils/manifestValidator';

interface AiAssistantPanelProps {
  manifest: LegoProjectManifest;
  activeProject: GameProject;
  onApplyManifest: (next: LegoProjectManifest) => void;
  onApplyVerifiedCustomHook?: (updatedProject: GameProject) => void;
}

interface ManifestDiffItem {
  label: string;
  before: string;
  after: string;
}

function computeManifestDiff(prev: LegoProjectManifest, next: LegoProjectManifest): ManifestDiffItem[] {
  const diffs: ManifestDiffItem[] = [];
  if (prev.projectName !== next.projectName) {
    diffs.push({ label: 'Titolo', before: prev.projectName, after: next.projectName });
  }
  if ((prev.profile?.family ?? '') !== (next.profile?.family ?? '')) {
    diffs.push({
      label: 'Famiglia',
      before: prev.profile?.family ?? '—',
      after: next.profile?.family ?? '—',
    });
  }
  if (prev.screen.borderColor !== next.screen.borderColor) {
    diffs.push({
      label: 'Bordo ($D020)',
      before: String(prev.screen.borderColor),
      after: String(next.screen.borderColor),
    });
  }
  if (prev.screen.bgColor !== next.screen.bgColor) {
    diffs.push({
      label: 'Sfondo ($D021)',
      before: String(prev.screen.bgColor),
      after: String(next.screen.bgColor),
    });
  }
  if ((prev.progression?.lives ?? 3) !== (next.progression?.lives ?? 3)) {
    diffs.push({
      label: 'Vite',
      before: String(prev.progression?.lives ?? 3),
      after: String(next.progression?.lives ?? 3),
    });
  }
  if (prev.components.length !== next.components.length) {
    diffs.push({
      label: 'Componenti',
      before: `${prev.components.length} blocchi`,
      after: `${next.components.length} blocchi`,
    });
  } else {
    for (let i = 0; i < next.components.length; i++) {
      const a = prev.components[i];
      const b = next.components[i];
      if (!a || !b) continue;
      if (a.color !== b.color || a.params.speed !== b.params.speed || a.x !== b.x || a.y !== b.y) {
        diffs.push({
          label: `Entità ${b.label}`,
          before: `vel=${a.params.speed ?? 2}, col=${a.color}, (${a.x},${a.y})`,
          after: `vel=${b.params.speed ?? 2}, col=${b.color}, (${b.x},${b.y})`,
        });
      }
    }
  }
  if (prev.rules.length !== next.rules.length) {
    diffs.push({
      label: 'Regole',
      before: `${prev.rules.length} regole`,
      after: `${next.rules.length} regole`,
    });
  }
  if (diffs.length === 0) {
    diffs.push({ label: 'Dettagli manifest', before: 'Precedente', after: 'Aggiornato' });
  }
  return diffs;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  manifest,
  activeProject,
  onApplyManifest,
  onApplyVerifiedCustomHook,
}) => {
  const [mode, setMode] = useState<'refine' | 'hook'>('refine');
  const [prompt, setPrompt] = useState('');
  const [hookTarget, setHookTarget] = useState<'init' | 'update_frame' | 'subroutines'>('update_frame');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposedManifest, setProposedManifest] = useState<LegoProjectManifest | null>(null);
  const [verifiedHookPreview, setVerifiedHookPreview] = useState<{
    hook: string;
    code: string;
    summary: string;
    project: GameProject;
  } | null>(null);

  const diffs = useMemo(() => {
    if (!proposedManifest) return [];
    return computeManifestDiff(manifest, proposedManifest);
  }, [manifest, proposedManifest]);

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentManifest: manifest, prompt: prompt.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Errore HTTP ${res.status}`);
      }
      const normalized = migrateManifestV1ToV2(data.manifest);
      const previewProj = generateProjectFromManifest(normalized);
      const validation = validateManifest(normalized, previewProj, ENGINE_FILES);
      if (!validation.valid) {
        const firstErr = validation.errors[0]?.message || 'Manifest risultante non valido.';
        throw new Error(`Validazione fallita: ${firstErr}`);
      }
      setProposedManifest(normalized);
    } catch (err: any) {
      setError(err?.message || 'Impossibile completare la modifica AI.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateCustomHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setVerifiedHookPreview(null);

    try {
      const res = await fetch('/api/ai/custom-hook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prefix: manifest.prefix,
          hookName: hookTarget,
          instruction: prompt.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Errore generazione hook');

      const code = String(data.code || '').trim();
      const mainFile = activeProject.files.find((f) => f.name.endsWith('_main.asm'));
      if (!mainFile) {
        throw new Error('File principale *_main.asm non trovato.');
      }

      const beginMarker = `; @custom-begin ${hookTarget}`;
      const endMarker = `; @custom-end ${hookTarget}`;
      if (!mainFile.content.includes(beginMarker) || !mainFile.content.includes(endMarker)) {
        throw new Error(`Marker ${beginMarker} non presente nel sorgente generato.`);
      }

      const regex = new RegExp(`${beginMarker}[\\s\\S]*?${endMarker}`, 'm');
      const nextMainContent = mainFile.content.replace(
        regex,
        `${beginMarker}\n${code}\n${endMarker}`
      );
      const candidateProject: GameProject = {
        ...activeProject,
        files: activeProject.files.map((f) =>
          f.id === mainFile.id ? { ...f, content: nextMainContent } : f
        ),
      };

      // Compilazione ACME obbligatoria prima di accettare (R4.9)
      const asm = assembleProject(candidateProject, ENGINE_FILES);
      if (!asm.ok) {
        const firstAsmErr = asm.errors[0]
          ? `${asm.errors[0].file}:${asm.errors[0].line} — ${asm.errors[0].message}`
          : 'Errore ACME sconosciuto';
        throw new Error(`Hook @custom scartato (non compila): ${firstAsmErr}`);
      }

      setVerifiedHookPreview({
        hook: hookTarget,
        code,
        summary: data.summary || 'Hook compilato con successo',
        project: candidateProject,
      });
    } catch (err: any) {
      setError(err?.message || 'Errore generazione hook @custom.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-2.5 rounded border border-[#2a3347] bg-[#0d1117] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#79c0ff]">
          <Sparkles className="w-3.5 h-3.5" />
          Assistente AI
        </span>
        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => {
              setMode('refine');
              setError(null);
            }}
            className={`px-2 py-0.5 rounded ${mode === 'refine' ? 'bg-[#232d42] text-white' : 'text-[#8b949e]'}`}
          >
            Manifest
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('hook');
              setError(null);
            }}
            className={`px-2 py-0.5 rounded ${mode === 'hook' ? 'bg-[#232d42] text-[#ffa657]' : 'text-[#8b949e]'}`}
          >
            Hook @custom
          </button>
        </div>
      </div>

      {mode === 'refine' ? (
        <form onSubmit={handleRefine} className="space-y-2">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Es. 'Rendi i nemici più lenti e imposta sfondo blu scuro'"
            className="w-full px-2.5 py-1.5 rounded border border-[#242c3d] bg-[#161b26] text-xs text-white focus:outline-none focus:border-[#4f6df5]"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {loading ? 'Elaborazione...' : 'Proponi modifica (Diff)'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleGenerateCustomHook} className="space-y-2">
          <div className="text-[10px] text-[#d29922]">
            Modalità avanzata: il codice 6502 viene compilato prima dell’inserimento e scartato se fallisce ACME.
          </div>
          <select
            value={hookTarget}
            onChange={(e) => setHookTarget(e.target.value as typeof hookTarget)}
            aria-label="Seleziona hook @custom"
            className="w-full px-2 py-1 rounded border border-[#242c3d] bg-[#161b26] text-[11px] font-mono text-white"
          >
            <option value="update_frame">@custom update_frame</option>
            <option value="init">@custom init</option>
            <option value="subroutines">@custom subroutines</option>
          </select>
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Es. 'Cambia colore bordo ad ogni frame quando si preme spazio'"
            className="w-full px-2.5 py-1.5 rounded border border-[#242c3d] bg-[#161b26] text-xs text-white focus:outline-none focus:border-[#4f6df5]"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#d29922] hover:bg-[#e3b341] disabled:opacity-50 text-xs font-semibold text-black transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Code2 className="w-3.5 h-3.5" />}
            {loading ? 'Generazione & Compilazione...' : 'Genera e Compila Hook'}
          </button>
        </form>
      )}

      {error && (
        <div className="p-2 rounded border border-[#f85149]/50 bg-[#161b26] text-[11px] text-[#f85149] flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {proposedManifest && (
        <div className="p-2 rounded border border-[#4f6df5]/60 bg-[#161b26] space-y-2">
          <div className="text-[11px] font-semibold text-white">Anteprima modifiche proposte</div>
          <div className="space-y-1 max-h-32 overflow-y-auto text-[11px]">
            {diffs.map((d, idx) => (
              <div key={idx} className="flex flex-col border-b border-[#242c3d] pb-1 last:border-b-0">
                <span className="text-[#8b949e] font-medium">{d.label}</span>
                <span className="font-mono text-[#ffa657] truncate">- {d.before}</span>
                <span className="font-mono text-[#7ee787] truncate">+ {d.after}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onApplyManifest(proposedManifest);
                setProposedManifest(null);
                setPrompt('');
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded bg-[#2ea043] hover:bg-[#3fb950] text-[11px] font-semibold text-white"
            >
              <Check className="w-3 h-3" />
              Applica
            </button>
            <button
              type="button"
              onClick={() => setProposedManifest(null)}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] hover:border-[#f85149] text-[11px] text-[#c9d1d9]"
            >
              <X className="w-3 h-3" />
              Scarta
            </button>
          </div>
        </div>
      )}

      {verifiedHookPreview && onApplyVerifiedCustomHook && (
        <div className="p-2 rounded border border-[#2ea043]/60 bg-[#161b26] space-y-2">
          <div className="text-[11px] font-semibold text-[#7ee787]">
            Hook @custom {verifiedHookPreview.hook} compilato con successo
          </div>
          <div className="text-[11px] text-[#8b949e]">{verifiedHookPreview.summary}</div>
          <pre className="p-1.5 rounded bg-[#0d1117] text-[10px] font-mono text-[#79c0ff] overflow-x-auto max-h-28">
            {verifiedHookPreview.code}
          </pre>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onApplyVerifiedCustomHook(verifiedHookPreview.project);
                setVerifiedHookPreview(null);
                setPrompt('');
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded bg-[#2ea043] hover:bg-[#3fb950] text-[11px] font-semibold text-white"
            >
              <Check className="w-3 h-3" />
              Applica al sorgente
            </button>
            <button
              type="button"
              onClick={() => setVerifiedHookPreview(null)}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] text-[11px] text-[#c9d1d9]"
            >
              <X className="w-3 h-3" />
              Scarta
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
