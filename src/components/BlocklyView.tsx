import {
  ArrowDown,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Monitor,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { C64_PALETTE } from '../core/c64Types';
import {
  BLOCKLY_PRESETS,
  BLOCK_CATEGORY_LABELS,
  BLOCK_DEFINITIONS,
  BlockCategoryId,
  BlockParamValue,
  WorkspaceBlock,
  generateBlocklyAcmeProject,
  generateBlocklyPythonCode,
} from '../data/blocklyCatalog';
import { ENGINE_FILES } from '../data/engineGamesCatalog';
import { assembleProject } from '../utils/acmeAssembler';
import { translateAcmeError } from '../utils/acmeErrorTranslator';

interface BlocklyViewProps {
  onOpenInIde: (path: string, code: string) => void;
  onSaveToRepo: (code: string, name: string) => void;
  onRunPrgInMonitor: (name: string, prgBytes: Uint8Array, sourceLabel?: string) => void;
}

function makePresetBlocks(presetId: string): WorkspaceBlock[] {
  const preset = BLOCKLY_PRESETS.find((p) => p.id === presetId) ?? BLOCKLY_PRESETS[0];
  return preset.blocks.map((b, i) => ({
    uid: `blk-${preset.id}-${i}-${Date.now()}`,
    defId: b.defId,
    params: { ...b.params },
  }));
}

export function BlocklyView({
  onOpenInIde,
  onSaveToRepo,
  onRunPrgInMonitor,
}: BlocklyViewProps) {
  const [blocks, setBlocks] = useState<WorkspaceBlock[]>(() => makePresetBlocks(BLOCKLY_PRESETS[1].id));
  const [codeTab, setCodeTab] = useState<'python' | 'acme'>('python');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [acmeErrorBanner, setAcmeErrorBanner] = useState<string | null>(null);

  const pythonCode = useMemo(() => generateBlocklyPythonCode(blocks), [blocks]);
  const acmeProject = useMemo(() => generateBlocklyAcmeProject(blocks), [blocks]);
  const acmeSource = acmeProject.files[0]?.content ?? '';
  const acmeCheck = useMemo(() => assembleProject(acmeProject, ENGINE_FILES), [acmeProject]);

  const addBlock = (defId: string) => {
    const def = BLOCK_DEFINITIONS.find((d) => d.id === defId);
    if (!def) return;
    setBlocks((prev) => [
      ...prev,
      {
        uid: `blk-${def.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        defId: def.id,
        params: { ...def.defaultParams },
      },
    ]);
    setAcmeErrorBanner(null);
  };

  const updateParam = (uid: string, key: string, value: BlockParamValue) => {
    setBlocks((prev) =>
      prev.map((b) => (b.uid === uid ? { ...b, params: { ...b.params, [key]: value } } : b))
    );
    setAcmeErrorBanner(null);
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeBlock = (uid: string) => {
    setBlocks((prev) => prev.filter((b) => b.uid !== uid));
    setAcmeErrorBanner(null);
  };

  const handleRunMonitor = () => {
    if (!acmeCheck.ok || acmeCheck.prgBytes.length < 3) {
      const first = acmeCheck.errors[0];
      const msg = first ? translateAcmeError(first).summary : 'Impossibile assemblare i blocchi.';
      setAcmeErrorBanner(msg);
      return;
    }
    setAcmeErrorBanner(null);
    onRunPrgInMonitor('visual_blocks.prg', acmeCheck.prgBytes, 'Visual Blocks · ACME Engine');
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(codeTab === 'python' ? pythonCode : acmeSource);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const categories = Object.keys(BLOCK_CATEGORY_LABELS) as BlockCategoryId[];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink">Visual Blocks C64</h1>
            <span className="text-xs text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-ink tabular-nums">
              {blocks.length} blocchi ·{' '}
              {acmeCheck.ok ? `ACME OK (${acmeCheck.sizeBytes} B)` : 'Controlla parametri ACME'}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Componi la logica di gioco a blocchi tipizzati e genera subito sia Python{' '}
            <code className="font-mono text-ink">c64lib</code> sia Assembly ACME su{' '}
            <code className="font-mono text-ink">engine.asm</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Carica preset di blocchi"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                setBlocks(makePresetBlocks(e.target.value));
                setAcmeErrorBanner(null);
              }
              e.target.value = '';
            }}
            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink focus:border-cobalt focus:outline-none cursor-pointer"
          >
            <option value="" disabled>
              Carica esempio
            </option>
            {BLOCKLY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleRunMonitor}
            disabled={blocks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cobalt bg-cobalt-soft px-3.5 py-2 text-xs font-medium text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Monitor className="h-3.5 w-3.5" />
            Esegui nel Monitor 6502
          </button>

          <button
            type="button"
            onClick={() => {
              onSaveToRepo(pythonCode, 'visual_blocks');
              setSavedNotice(true);
              setTimeout(() => setSavedNotice(false), 1600);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Salvato' : 'Salva .py'}
          </button>

          <button
            type="button"
            onClick={() => onOpenInIde('examples/visual_blocks.py', pythonCode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3.5 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Apri nell&apos;IDE Python
          </button>
        </div>
      </div>

      {acmeErrorBanner && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900">
          {acmeErrorBanner}
        </div>
      )}

      {/* 3-pane visual workbench */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch min-h-[580px]">
        {/* Palette blocchi */}
        <aside className="lg:col-span-3 rounded-xl border border-line bg-surface p-3 space-y-4 overflow-y-auto studio-scroll">
          <div className="border-b border-line pb-2">
            <h2 className="text-xs font-semibold text-ink">Tavolozza Blocchi Engine</h2>
          </div>

          {categories.map((cat) => {
            const defs = BLOCK_DEFINITIONS.filter((d) => d.category === cat);
            if (defs.length === 0) return null;
            return (
              <div key={cat} className="space-y-1.5">
                <p className="text-[11px] font-medium text-ink-muted">{BLOCK_CATEGORY_LABELS[cat]}</p>
                <div className="space-y-1.5">
                  {defs.map((def) => (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => addBlock(def.id)}
                      className="w-full rounded-lg border border-line bg-canvas p-2.5 text-left transition-colors hover:border-cobalt hover:bg-cobalt-soft/40 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">{def.title}</span>
                        <Plus className="h-3.5 w-3.5 text-cobalt shrink-0" />
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-muted">{def.summary}</p>
                      <p className="mt-1 font-mono text-[10px] text-ink-muted">
                        {def.engineModule} · {def.pythonClass}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Sequenza blocchi attiva */}
        <section className="lg:col-span-5 flex flex-col rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h2 className="text-xs font-semibold text-ink">Sequenza Programma C64</h2>
            <button
              type="button"
              onClick={() => setBlocks([])}
              disabled={blocks.length === 0}
              className="text-xs text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              Svuota tutto
            </button>
          </div>

          <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-3">
            {blocks.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center space-y-2">
                <p className="text-sm font-medium text-ink">Nessun blocco inserito</p>
                <p className="text-xs text-ink-muted max-w-xs">
                  Seleziona un blocco dalla colonna a sinistra oppure carica un esempio dalla barra in alto.
                </p>
              </div>
            ) : (
              blocks.map((block, idx) => {
                const def = BLOCK_DEFINITIONS.find((d) => d.id === block.defId);
                if (!def) return null;
                return (
                  <div key={block.uid} className="rounded-xl border border-line bg-canvas p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate">
                          {idx + 1}. {def.title}
                        </p>
                        <p className="font-mono text-[10px] text-ink-muted">
                          {def.engineModule} · {def.pythonClass}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Sposta su"
                          className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, 1)}
                          disabled={idx === blocks.length - 1}
                          aria-label="Sposta giu"
                          className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(block.uid)}
                          aria-label="Rimuovi blocco"
                          className="rounded p-1 text-ink-muted hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {def.params.map((p) => {
                        const val = block.params[p.key] ?? def.defaultParams[p.key];
                        if (p.type === 'color') {
                          const colorIdx = Number(val) || 0;
                          const colorObj = C64_PALETTE[colorIdx] ?? C64_PALETTE[0];
                          return (
                            <label key={p.key} className="space-y-1 text-xs">
                              <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-xs border border-line"
                                  style={{ backgroundColor: colorObj.hex }}
                                />
                                {p.label}
                              </span>
                              <select
                                value={colorIdx}
                                onChange={(e) => updateParam(block.uid, p.key, Number(e.target.value))}
                                className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
                              >
                                {C64_PALETTE.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.id} · {c.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        }
                        if (p.type === 'select' && p.options) {
                          return (
                            <label key={p.key} className="space-y-1 text-xs">
                              <span className="block text-[11px] text-ink-muted">{p.label}</span>
                              <select
                                value={String(val)}
                                onChange={(e) => updateParam(block.uid, p.key, e.target.value)}
                                className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
                              >
                                {p.options.map((o) => (
                                  <option key={o.value} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        }
                        if (p.type === 'text') {
                          return (
                            <label key={p.key} className="sm:col-span-2 space-y-1 text-xs">
                              <span className="block text-[11px] text-ink-muted">{p.label}</span>
                              <input
                                type="text"
                                maxLength={35}
                                value={String(val)}
                                onChange={(e) => updateParam(block.uid, p.key, e.target.value)}
                                className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
                              />
                            </label>
                          );
                        }
                        return (
                          <label key={p.key} className="space-y-1 text-xs">
                            <span className="block text-[11px] text-ink-muted">{p.label}</span>
                            <input
                              type="number"
                              min={p.min}
                              max={p.max}
                              value={Number(val)}
                              onChange={(e) => updateParam(block.uid, p.key, Number(e.target.value))}
                              className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-xs text-ink tabular-nums focus:border-cobalt focus:outline-none"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Output codice generato (Python c64lib + ACME engine) */}
        <section className="lg:col-span-4 flex flex-col rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => setCodeTab('python')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  codeTab === 'python' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Python c64lib
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('acme')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  codeTab === 'acme' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                ACME Engine
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>

          <pre className="studio-scroll flex-1 overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
            <code>{codeTab === 'python' ? pythonCode : acmeSource}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
