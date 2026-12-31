import { Download, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BlocklyView } from './components/BlocklyView';
import { C64MonitorView, MonitorPrgTarget } from './components/C64MonitorView';
import { CharEditorView } from './components/CharEditorView';
import { DocsView } from './components/DocsView';
import { IdeTarget, IdeView } from './components/IdeView';
import { MemoryMapView } from './components/MemoryMapView';
import { NotebookImportView } from './components/NotebookImportView';
import { OverviewView } from './components/OverviewView';
import { PrgBuilderView } from './components/PrgBuilderView';
import { RepoExplorerView } from './components/RepoExplorerView';
import { ScreenMapEditorView } from './components/ScreenMapEditorView';
import { SidStudioView } from './components/SidStudioView';
import { SpriteEditorView } from './components/SpriteEditorView';
import { DEFAULT_REPO_FILES, RepoFile, RepoFileGroup } from './data/repoFiles';
import { StudioAssetsState, createDefaultAssets } from './lib/assetTypes';
import {
  StudioTab,
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  getStudioToolTitle,
  getStudioTools,
} from './lib/toolRegistry';
import {
  downloadProjectArchive,
  parseProjectArchive,
  serializeProjectArchive,
} from './lib/projectArchive';
import { exportRepositoryZip } from './lib/zipExport';

const STORAGE_FILES_KEY = 'c64lib_repo_files_v10';
const STORAGE_NOTES_KEY = 'c64lib_notebook_notes_v1';
const STORAGE_ASSETS_KEY = 'c64lib_studio_assets_v1';

function loadSavedFiles(): RepoFile[] {
  try {
    const raw = localStorage.getItem(STORAGE_FILES_KEY);
    if (!raw) return DEFAULT_REPO_FILES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_REPO_FILES;
  } catch {
    return DEFAULT_REPO_FILES;
  }
}

function loadSavedNotes(): string {
  try {
    return localStorage.getItem(STORAGE_NOTES_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadSavedAssets(): StudioAssetsState {
  try {
    const raw = localStorage.getItem(STORAGE_ASSETS_KEY);
    if (!raw) return createDefaultAssets();
    const parsed = JSON.parse(raw) as StudioAssetsState;
    if (
      Array.isArray(parsed?.sprites) &&
      parsed.sprites.length > 0 &&
      Array.isArray(parsed?.chars) &&
      parsed.chars.length > 0 &&
      Array.isArray(parsed?.screen?.tiles)
    ) {
      return parsed;
    }
    return createDefaultAssets();
  } catch {
    return createDefaultAssets();
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('ide');
  const [files, setFiles] = useState<RepoFile[]>(loadSavedFiles);
  const [assets, setAssets] = useState<StudioAssetsState>(loadSavedAssets);
  const [selectedPath, setSelectedPath] = useState<string>('src/c64lib/core/assembler.py');
  const [selectedDocPath, setSelectedDocPath] = useState<string>('README.md');
  const [repoFilter, setRepoFilter] = useState<'all' | RepoFileGroup>('all');
  const [notebookNotes, setNotebookNotes] = useState<string>(loadSavedNotes);
  const [ideTarget, setIdeTarget] = useState<IdeTarget | null>(null);
  const [monitorTarget, setMonitorTarget] = useState<MonitorPrgTarget | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const tools = getStudioTools();

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
    } catch {
      // Ignore storage quota errors
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ASSETS_KEY, JSON.stringify(assets));
    } catch {
      // Ignore storage quota errors
    }
  }, [assets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_NOTES_KEY, notebookNotes);
    } catch {
      // Ignore storage quota errors
    }
  }, [notebookNotes]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const handleUpdateFile = (path: string, content: string) => {
    setFiles((prev) => prev.map((f) => (f.path === path ? { ...f, content } : f)));
  };

  const handleUpsertFile = (path: string, content: string, description?: string) => {
    setFiles((prev) => {
      const exists = prev.some((f) => f.path === path);
      if (exists) {
        return prev.map((f) =>
          f.path === path ? { ...f, content, description: description ?? f.description } : f
        );
      }
      const group: RepoFileGroup = path.startsWith('examples/')
        ? 'examples'
        : path.startsWith('docs/')
          ? 'docs'
          : 'root';
      return [
        ...prev,
        {
          path,
          language: path.endsWith('.md') ? 'markdown' : 'python',
          group,
          description: description ?? `File creato in c64lib Studio (${path}).`,
          content,
        },
      ];
    });
    setSelectedPath(path);
    showToast(`Salvato ${path}`);
  };

  const handleAddFile = (file: RepoFile) => {
    setFiles((prev) => [...prev, file]);
    showToast(`Creato ${file.path}`);
  };

  const handleDeleteFile = (path: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.path !== path);
      if (selectedPath === path && next.length > 0) {
        setSelectedPath(next[0].path);
      }
      return next;
    });
    showToast(`Rimosso ${path}`);
  };

  const handleResetAll = () => {
    setFiles(DEFAULT_REPO_FILES);
    setSelectedPath('src/c64lib/core/assembler.py');
    setRepoFilter('all');
    showToast('Repository ripristinato alla struttura v0.4.0');
  };

  const handleOpenInIde = (path: string, code: string) => {
    setIdeTarget({ path, code, nonce: Date.now() });
    setActiveTab('ide');
    setMobileMenuOpen(false);
    showToast(`Aperto ${path} nell'IDE`);
  };

  const handleRunInMonitor = (
    name: string,
    bytes: Uint8Array,
    sourceLabel = 'Compilato da IDE Python (c64lib)'
  ) => {
    setMonitorTarget({
      name,
      bytes,
      nonce: Date.now(),
      sourceLabel,
    });
    setActiveTab('monitor');
    setMobileMenuOpen(false);
    showToast(`Avviato ${name} nel Monitor 6502`);
  };

  const handleCreateModuleFromNotebook = (heading: string, body: string) => {
    const slug = heading
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28);
    const filename = slug || 'modulo_notebook';
    const path = `src/c64lib/engine/${filename}.py`;
    if (files.some((f) => f.path === path)) {
      setSelectedPath(path);
      setActiveTab('repo');
      return;
    }
    const stub = `"""${heading}

Origine: note importate dal Notebook di progetto.
${body}
"""

from ..core.ir import ProgramBuilder


def configure(builder: ProgramBuilder) -> None:
    """Implementare qui le routine 6502 descritte nelle note."""
    pass
`;
    handleAddFile({
      path,
      language: 'python',
      group: 'layer4',
      layer: 4,
      description: heading,
      content: stub,
    });
  };

  const handleExportZip = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportRepositoryZip({
        files,
        notebookNotes,
      });
      showToast('Archivio c64lib-github-repo.zip scaricato');
    } finally {
      setExporting(false);
    }
  };

  const handleExportProjectJson = () => {
    const defaultPaths = new Set(DEFAULT_REPO_FILES.map((f) => f.path));
    const json = serializeProjectArchive({
      projectName: assets.screen.name || 'C64GameEngine_Project',
      assets,
      files,
      defaultPaths,
      notebookNotes,
    });
    downloadProjectArchive(json, assets.screen.name || 'C64GameEngine_Project');
    showToast('Progetto .c64studio.json esportato');
  };

  const handleImportProjectJson = (rawJson: string) => {
    try {
      const archive = parseProjectArchive(rawJson);
      setAssets(archive.assets);
      setNotebookNotes(archive.notebookNotes);
      if (archive.customFiles.length > 0) {
        setFiles((prev) => {
          const mergedMap = new Map(prev.map((f) => [f.path, f]));
          for (const custom of archive.customFiles) {
            mergedMap.set(custom.path, custom);
          }
          return [...mergedMap.values()];
        });
      }
      showToast(
        `Importato "${archive.projectName}" (${archive.assets.sprites.length} sprite, ${archive.customFiles.length} file)`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Archivio progetto non valido');
    }
  };

  const navigate = (tab: StudioTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const renderSidebarNav = () => (
    <nav aria-label="Navigazione Studio" className="flex-1 overflow-y-auto p-3 space-y-5">
      {TOOL_CATEGORIES.map((category) => {
        const items = tools.filter((t) => t.category === category);
        return (
          <div key={category} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {TOOL_CATEGORY_LABELS[category]}
            </p>
            {items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-cobalt-soft text-cobalt'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const isWideWorkspace =
    activeTab === 'ide' ||
    activeTab === 'monitor' ||
    activeTab === 'screen' ||
    activeTab === 'sid' ||
    activeTab === 'blockly';

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:shrink-0 border-r border-line bg-surface">
        <div className="flex h-16 items-center px-6 border-b border-line">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="font-display text-xl font-bold tracking-tight text-ink cursor-pointer whitespace-nowrap"
          >
            c64lib Studio
          </button>
        </div>

        {renderSidebarNav()}

        <div className="border-t border-line p-4 text-xs text-ink-muted space-y-1">
          <p className="font-medium text-ink">C64GameEngine · Studio v0.8.0</p>
          <p>Python ≥ 3.10 + ACME 6502 · MIT</p>
          <p className="font-mono tabular-nums">{files.length} file pronti per GitHub</p>
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col bg-surface border-r border-line">
            <div className="flex h-16 items-center justify-between px-5 border-b border-line">
              <span className="font-display text-xl font-bold tracking-tight text-ink">
                c64lib Studio
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                aria-label="Chiudi menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex lg:hidden items-center justify-center rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              aria-label="Apri menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-ink lg:hidden">c64lib</span>
              <span className="hidden sm:inline text-ink-muted">c64lib Studio</span>
              <span className="hidden sm:inline text-ink-muted" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-ink">{getStudioToolTitle(activeTab)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportZip}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-cobalt px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-cobalt-hover disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? 'Esportazione...' : 'Esporta ZIP GitHub'}</span>
          </button>
        </header>

        <main
          className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-6 ${
            isWideWorkspace ? 'max-w-[1600px]' : 'max-w-[1280px] sm:px-8 sm:py-8'
          }`}
        >
          {activeTab === 'overview' && (
            <OverviewView
              files={files}
              onNavigate={navigate}
              onSelectDoc={(docPath) => setSelectedDocPath(docPath)}
              onFilterRepoGroup={(group) => {
                setRepoFilter(group);
                const first = files.find((f) => group === 'all' || f.group === group);
                if (first) setSelectedPath(first.path);
              }}
              onExportZip={handleExportZip}
              onExportProjectJson={handleExportProjectJson}
              onImportProjectJson={handleImportProjectJson}
            />
          )}

          {activeTab === 'ide' && (
            <IdeView
              files={files}
              incomingTarget={ideTarget}
              onSaveFileToRepo={handleUpsertFile}
              onRunInMonitor={handleRunInMonitor}
            />
          )}

          {activeTab === 'monitor' && (
            <C64MonitorView
              incomingPrg={monitorTarget}
              onNavigateToIde={() => navigate('ide')}
            />
          )}

          {activeTab === 'blockly' && (
            <BlocklyView
              onOpenInIde={handleOpenInIde}
              onSaveToRepo={(code, name) =>
                handleUpsertFile(
                  `examples/${name}.py`,
                  code,
                  'Script generato con Visual Blocks.'
                )
              }
              onRunPrgInMonitor={handleRunInMonitor}
            />
          )}

          {activeTab === 'sprite' && (
            <SpriteEditorView
              sprites={assets.sprites}
              onChangeSprites={(sprites) => setAssets((prev) => ({ ...prev, sprites }))}
              onSaveToRepo={(code, name) =>
                handleUpsertFile(
                  `examples/sprite_${name.replace(/[^a-zA-Z0-9_]/g, '_')}.py`,
                  code,
                  `Sprite ${name} generato con SpritePad.`
                )
              }
              onOpenInIde={handleOpenInIde}
            />
          )}

          {activeTab === 'char' && (
            <CharEditorView
              chars={assets.chars}
              onChangeChars={(chars) => setAssets((prev) => ({ ...prev, chars }))}
              onSaveToRepo={(code, name) =>
                handleUpsertFile(
                  `examples/${name}.py`,
                  code,
                  'Charset 8×8 generato con CharPad.'
                )
              }
              onOpenInIde={handleOpenInIde}
            />
          )}

          {activeTab === 'screen' && (
            <ScreenMapEditorView
              chars={assets.chars}
              screen={assets.screen}
              onChangeScreen={(screen) => setAssets((prev) => ({ ...prev, screen }))}
              onSaveToRepo={(code, name) =>
                handleUpsertFile(
                  `examples/map_${name.replace(/[^a-zA-Z0-9_]/g, '_')}.py`,
                  code,
                  `Livello 40×25 ${name} generato con Screen & Map Editor.`
                )
              }
              onOpenInIde={handleOpenInIde}
            />
          )}

          {activeTab === 'sid' && (
            <SidStudioView
              onOpenInIde={handleOpenInIde}
              onSaveToRepo={(code, name) =>
                handleUpsertFile(
                  `examples/${name}.py`,
                  code,
                  'Traccia SID polifonica generata con SID Studio.'
                )
              }
            />
          )}

          {activeTab === 'docs' && (
            <DocsView
              files={files}
              selectedDocPath={selectedDocPath}
              onSelectDocPath={setSelectedDocPath}
              onEditInRepo={(path) => {
                setSelectedPath(path);
                setRepoFilter(path.startsWith('docs/') ? 'docs' : 'root');
                navigate('repo');
              }}
            />
          )}

          {activeTab === 'repo' && (
            <RepoExplorerView
              files={files}
              selectedPath={selectedPath}
              initialGroup={repoFilter}
              onSelectPath={setSelectedPath}
              onUpdateFile={handleUpdateFile}
              onAddFile={handleAddFile}
              onDeleteFile={handleDeleteFile}
              onResetAll={handleResetAll}
            />
          )}

          {activeTab === 'builder' && <PrgBuilderView />}

          {activeTab === 'memory' && <MemoryMapView />}

          {activeTab === 'notebook' && (
            <NotebookImportView
              notes={notebookNotes}
              onChangeNotes={setNotebookNotes}
              onCreateModuleFromSection={handleCreateModuleFromNotebook}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
