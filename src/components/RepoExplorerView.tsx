import { Check, Copy, FileCode2, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { RepoFile, RepoFileGroup } from '../data/repoFiles';

interface RepoExplorerViewProps {
  files: RepoFile[];
  selectedPath: string;
  initialGroup?: 'all' | RepoFileGroup;
  onSelectPath: (path: string) => void;
  onUpdateFile: (path: string, content: string) => void;
  onAddFile: (file: RepoFile) => void;
  onDeleteFile: (path: string) => void;
  onResetAll: () => void;
}

type GroupFilter = 'all' | RepoFile['group'];

const GROUP_LABELS: { id: GroupFilter; label: string }[] = [
  { id: 'all', label: 'Tutti' },
  { id: 'layer0', label: 'Layer 0' },
  { id: 'layer1', label: 'Layer 1' },
  { id: 'layer2', label: 'Layer 2' },
  { id: 'layer3', label: 'Layer 3' },
  { id: 'layer4', label: 'Layer 4' },
  { id: 'docs', label: 'Docs' },
  { id: 'examples', label: 'Esempi' },
  { id: 'scripts', label: 'Script' },
  { id: 'tests', label: 'Test' },
  { id: 'root', label: 'Root' },
];

export function RepoExplorerView({
  files,
  selectedPath,
  initialGroup = 'all',
  onSelectPath,
  onUpdateFile,
  onAddFile,
  onDeleteFile,
  onResetAll,
}: RepoExplorerViewProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<GroupFilter>(initialGroup);
  const [copied, setCopied] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newPath, setNewPath] = useState('src/c64lib/engine/tilemap.py');
  const [newDesc, setNewDesc] = useState('Gestione griglia tile 40x25 e collisioni scenario.');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setGroup(initialGroup);
  }, [initialGroup]);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (group !== 'all' && f.group !== group) return false;
      if (!q) return true;
      return f.path.toLowerCase().includes(q) || f.description.toLowerCase().includes(q);
    });
  }, [files, group, query]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? files[0];
  const lineCount = activeFile ? activeFile.content.split('\n').length : 0;

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPath.trim().replace(/^\/+/, '');
    if (!cleaned) {
      setFormError('Inserisci un percorso valido per il file.');
      return;
    }
    if (files.some((f) => f.path === cleaned)) {
      setFormError('Esiste già un file con questo percorso.');
      return;
    }
    const ext = cleaned.split('.').pop()?.toLowerCase();
    const language: RepoFile['language'] =
      ext === 'py'
        ? 'python'
        : ext === 'md'
          ? 'markdown'
          : ext === 'toml'
            ? 'toml'
            : ext === 'yml' || ext === 'yaml'
              ? 'yaml'
              : 'text';
    const guessedGroup: RepoFile['group'] = cleaned.startsWith('examples/')
      ? 'examples'
      : cleaned.startsWith('tests/')
        ? 'tests'
        : cleaned.startsWith('docs/')
          ? 'docs'
          : cleaned.startsWith('scripts/')
            ? 'scripts'
            : cleaned.startsWith('src/c64lib/core/')
              ? 'layer0'
              : cleaned.startsWith('src/c64lib/hardware/')
                ? 'layer1'
                : cleaned.startsWith('src/c64lib/subsystems/')
                  ? 'layer2'
                  : cleaned.startsWith('src/c64lib/storage/')
                    ? 'layer3'
                    : cleaned.startsWith('src/c64lib/engine/')
                      ? 'layer4'
                      : cleaned.startsWith('.github/')
                        ? 'github'
                        : 'root';

    onAddFile({
      path: cleaned,
      language,
      group: guessedGroup,
      description: newDesc.trim() || 'Modulo personalizzato c64lib.',
      content:
        language === 'python'
          ? `"""${newDesc.trim() || 'Modulo personalizzato c64lib.'}"""\n\nfrom ..core.ir import ProgramBuilder\n\n\ndef init(builder: ProgramBuilder) -> None:\n    pass\n`
          : `# ${cleaned}\n`,
    });
    onSelectPath(cleaned);
    setShowNewForm(false);
    setNewPath('src/c64lib/');
    setNewDesc('');
    setFormError('');
  };

  const canDelete = activeFile && !['README.md', 'pyproject.toml', 'src/c64lib/__init__.py'].includes(activeFile.path);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Repository Python</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Esplora e modifica i file sorgenti di <code className="font-mono text-xs text-ink">c64lib</code> prima di esportare lo ZIP per GitHub.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowNewForm(true);
              setFormError('');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Nuovo modulo
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink cursor-pointer whitespace-nowrap shrink-0"
            title="Ripristina i file predefiniti"
          >
            <RotateCcw className="h-4 w-4" />
            Ripristina
          </button>
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreateFile}
          className="rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Aggiungi file al repository</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Percorso nel repository</span>
              <input
                type="text"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                placeholder="src/c64lib/tilemap.py"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Descrizione</span>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Breve descrizione del modulo"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
              />
            </label>
          </div>
          {formError && <p className="text-xs font-medium text-red-600">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-line px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-lg bg-cobalt px-3.5 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer"
            >
              Crea file
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* File tree sidebar */}
        <div className="lg:col-span-4 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="p-3 border-b border-line space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtra file..."
                className="w-full rounded-lg border border-line bg-canvas py-1.5 pl-9 pr-3 text-sm text-ink focus:border-cobalt focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {GROUP_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGroup(item.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    group === item.id
                      ? 'bg-cobalt text-white'
                      : 'bg-surface-muted text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="studio-scroll max-h-[540px] divide-y divide-line overflow-y-auto">
            {filteredFiles.length === 0 ? (
              <div className="p-6 text-center text-sm text-ink-muted">
                Nessun file corrisponde al filtro attuale.
              </div>
            ) : (
              filteredFiles.map((file) => {
                const isSelected = activeFile?.path === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => onSelectPath(file.path)}
                    className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-cobalt-soft' : 'hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FileCode2
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? 'text-cobalt' : 'text-ink-muted'
                        }`}
                      />
                      <span
                        className={`truncate font-mono text-xs font-medium ${
                          isSelected ? 'text-cobalt' : 'text-ink'
                        }`}
                      >
                        {file.path}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 pl-6 text-xs text-ink-muted">
                      {file.description}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Editable code pane */}
        <div className="lg:col-span-8 rounded-xl border border-line bg-surface overflow-hidden">
          {activeFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold text-ink">
                    {activeFile.path}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {activeFile.language} · <span className="tabular-nums">{lineCount}</span> righe · Salvataggio locale automatico
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copiato' : 'Copia'}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteFile(activeFile.path)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0"
                      title="Elimina file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Elimina
                    </button>
                  )}
                </div>
              </div>
              <div className="flex bg-code-bg text-code-ink">
                <div
                  aria-hidden="true"
                  className="select-none border-r border-code-line px-3 py-4 text-right font-mono text-xs leading-6 text-slate-500 tabular-nums"
                >
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  value={activeFile.content}
                  onChange={(e) => onUpdateFile(activeFile.path, e.target.value)}
                  spellCheck={false}
                  aria-label={`Contenuto di ${activeFile.path}`}
                  className="studio-scroll min-h-[500px] w-full resize-y bg-transparent p-4 font-mono text-xs leading-6 text-code-ink focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-sm text-ink-muted">
              Seleziona un file dal repository per visualizzarlo o modificarlo.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
