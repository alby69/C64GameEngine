import { useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN_PROJECTS, GameProject } from './data/c64Catalog';
import { WorkspaceView } from './components/WorkspaceView';
import { WizardView } from './components/WizardView';
import { SpriteStudioView } from './components/SpriteStudioView';
import { CharsetEditorView } from './components/CharsetEditorView';
import { ScreenEditorView } from './components/ScreenEditorView';
import { LevelMapEditorView } from './components/LevelMapEditorView';
import { SidStudioView } from './components/SidStudioView';
import { RoadmapView } from './components/RoadmapView';
import { HelpView } from './components/HelpView';
import { CharTile, createInitialCharsetForProject } from './utils/charsetData';
import { LEGO_TEMPLATES } from './data/legoRegistry';
import { generateProjectFromManifest } from './utils/legoCodegen';
import {
  LEGACY_LOCAL_STORAGE_KEY,
  loadPersistedStudioSnapshot,
  savePersistedStudioSnapshot,
} from './utils/projectStorage';

type StudioTab = 'workspace' | 'wizard' | 'editor' | 'sid' | 'roadmap' | 'help';
type EditorSubTab = 'sprites' | 'charset' | 'screen' | 'levels';

function createDefaultPingPongProject(): GameProject {
  const pongTpl = LEGO_TEMPLATES.find((t) => t.id === 'pong-arena') ?? LEGO_TEMPLATES[0];
  return generateProjectFromManifest(pongTpl.defaultManifest);
}

function mergeWithBuiltInProjects(custom: GameProject[]): GameProject[] {
  const defaultPong = createDefaultPingPongProject();
  const builtInIds = new Set(BUILTIN_PROJECTS.map((p) => p.id));
  const filteredCustom = custom.filter((p) => p && p.id && !builtInIds.has(p.id));
  const hasPong = filteredCustom.some((p) => p.id === defaultPong.id);
  return hasPong
    ? [...BUILTIN_PROJECTS, ...filteredCustom]
    : [...BUILTIN_PROJECTS, defaultPong, ...filteredCustom];
}

function loadInitialProjects(): GameProject[] {
  const defaultPong = createDefaultPingPongProject();
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    if (!raw) return [...BUILTIN_PROJECTS, defaultPong];
    const custom: GameProject[] = JSON.parse(raw);
    if (!Array.isArray(custom)) return [...BUILTIN_PROJECTS, defaultPong];
    return mergeWithBuiltInProjects(custom);
  } catch {
    return [...BUILTIN_PROJECTS, defaultPong];
  }
}

function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('workspace');
  const [editorSubTab, setEditorSubTab] = useState<EditorSubTab>('charset');
  const [projects, setProjects] = useState<GameProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>('ping-pong');
  const [charsetsByProject, setCharsetsByProject] = useState<Record<string, CharTile[]>>(() => {
    const map: Record<string, CharTile[]> = {};
    for (const p of loadInitialProjects()) {
      map[p.id] = createInitialCharsetForProject(p.slug);
    }
    return map;
  });
  const idbHydratedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadPersistedStudioSnapshot().then((snap) => {
      if (cancelled) return;
      if (snap) {
        if (snap.customProjects.length > 0) {
          setProjects(mergeWithBuiltInProjects(snap.customProjects));
        }
        if (snap.charsetsByProject && Object.keys(snap.charsetsByProject).length > 0) {
          setCharsetsByProject((prev) => ({ ...prev, ...snap.charsetsByProject }));
        }
      }
      idbHydratedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!idbHydratedRef.current) return;
    const customOnly = projects.filter((p) => !p.isBuiltIn);
    void savePersistedStudioSnapshot(customOnly, charsetsByProject);
  }, [projects, charsetsByProject]);

  const usedPrefixes = useMemo(() => projects.map((p) => p.prefix), [projects]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const activeCharset =
    charsetsByProject[activeProject.id] ?? createInitialCharsetForProject(activeProject.slug);

  const handleOpenGameInWorkspace = (projectId: string) => {
    setActiveProjectId(projectId);
    setActiveTab('workspace');
  };

  const handleCreateProject = (newProject: GameProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === newProject.id);
      if (exists) {
        return prev.map((p) => (p.id === newProject.id ? newProject : p));
      }
      return [...prev, newProject];
    });
    setCharsetsByProject((prev) => ({
      ...prev,
      [newProject.id]: prev[newProject.id] ?? createInitialCharsetForProject(newProject.slug),
    }));
    setActiveProjectId(newProject.id);
    setActiveTab('workspace');
  };

  const handleUpdateFileContent = (projectId: string, fileId: string, newContent: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        return {
          ...proj,
          files: proj.files.map((f) => (f.id === fileId ? { ...f, content: newContent } : f)),
        };
      })
    );
  };

  const handleUpdateProject = (updatedProject: GameProject) => {
    setProjects((prev) => prev.map((p) => (p.id === updatedProject.id ? updatedProject : p)));
  };

  const handleResetProject = (projectId: string) => {
    const original = BUILTIN_PROJECTS.find((p) => p.id === projectId);
    if (!original) return;
    setProjects((prev) => prev.map((p) => (p.id === projectId ? original : p)));
  };

  const handleSaveSpriteToProject = (projectId: string, label: string, asmBlock: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        const sprFile = proj.files.find((f) => f.name.includes('sprites'));
        if (!sprFile) {
          const newFile = {
            id: `${proj.id}-spr`,
            path: `games/${proj.slug}/${proj.prefix}_sprites.asm`,
            name: `${proj.prefix}_sprites.asm`,
            folder: 'game' as const,
            content: `* = $2000\n\n${asmBlock}\n`,
          };
          return { ...proj, usesSprites: true, files: [...proj.files, newFile] };
        }

        const blockRegex = new RegExp(`(;[^\\n]*\\n)?${label}:[\\s\\S]*?!byte\\s+\\$00[^\\n]*`, 'm');
        const nextContent = blockRegex.test(sprFile.content)
          ? sprFile.content.replace(blockRegex, asmBlock)
          : `${sprFile.content.trimEnd()}\n\n${asmBlock}\n`;

        return {
          ...proj,
          files: proj.files.map((f) => (f.id === sprFile.id ? { ...f, content: nextContent } : f)),
        };
      })
    );
  };

  const handleSaveFileToProject = (projectId: string, filename: string, content: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        const existing = proj.files.find((f) => f.name === filename);
        if (existing) {
          return {
            ...proj,
            files: proj.files.map((f) => (f.id === existing.id ? { ...f, content } : f)),
          };
        }
        const newFile = {
          id: `${proj.id}-${filename.replace(/[^a-z0-9]/gi, '-')}`,
          path: `games/${proj.slug}/${filename}`,
          name: filename,
          folder: 'game' as const,
          content,
        };
        return { ...proj, files: [...proj.files, newFile] };
      })
    );
  };

  const handleUpdateChar = (id: number, pixels: number[][], label?: string) => {
    setCharsetsByProject((prev) => {
      const current = prev[activeProject.id] ?? createInitialCharsetForProject(activeProject.slug);
      return {
        ...prev,
        [activeProject.id]: current.map((c) =>
          c.id === id
            ? {
                ...c,
                pixels,
                ...(label !== undefined ? { label } : {}),
              }
            : c
        ),
      };
    });
  };

  const handleAddChar = (tile: CharTile) => {
    setCharsetsByProject((prev) => {
      const current = prev[activeProject.id] ?? createInitialCharsetForProject(activeProject.slug);
      if (current.some((c) => c.id === tile.id)) return prev;
      return {
        ...prev,
        [activeProject.id]: [...current, tile],
      };
    });
  };

  const navItems: { id: StudioTab; label: string }[] = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'editor', label: 'Editor' },
    { id: 'sid', label: 'Audio SID' },
    { id: 'roadmap', label: 'Roadmap' },
    { id: 'help', label: 'Guida' },
  ];

  const editorTabs: { id: EditorSubTab; label: string; subtitle: string }[] = [
    { id: 'charset', label: 'Caratteri (8×8)', subtitle: 'Charset / UDG $3000' },
    { id: 'screen', label: 'Schermi (40×25)', subtitle: 'Screen RAM $0400 + Color' },
    { id: 'levels', label: 'Mappe Livelli', subtitle: 'Tilemap, Collisioni & Test' },
    { id: 'sprites', label: 'Sprite (24×21)', subtitle: 'Blocchi $2000+' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0d1117] text-[#e6edf3]">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 border-b border-[#2a3347] bg-[#0d1117]/95 backdrop-blur">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f6df5] rounded"
          >
            C64 Game Engine Studio
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigazione principale">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-[#4f6df5] text-white'
                    : 'border-transparent text-[#8b949e] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('wizard')}
              className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              Nuovo Gioco
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <nav className="md:hidden flex items-center gap-4 px-4 pb-2 overflow-x-auto border-t border-[#1c2333]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'border-[#4f6df5] text-white'
                  : 'border-transparent text-[#8b949e]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'workspace' && (
          <WorkspaceView
            projects={projects}
            activeProjectId={activeProject.id}
            activeCharset={activeCharset}
            onSelectProject={setActiveProjectId}
            onUpdateFileContent={handleUpdateFileContent}
            onUpdateProject={handleUpdateProject}
            onImportProject={(importedProject, importedCharset) => {
              setProjects((prev) => {
                const exists = prev.some((p) => p.id === importedProject.id);
                return exists
                  ? prev.map((p) => (p.id === importedProject.id ? importedProject : p))
                  : [...prev, importedProject];
              });
              setCharsetsByProject((prev) => ({
                ...prev,
                [importedProject.id]:
                  importedCharset ?? prev[importedProject.id] ?? createInitialCharsetForProject(importedProject.slug),
              }));
              setActiveProjectId(importedProject.id);
            }}
            onResetProject={handleResetProject}
            onOpenWizard={() => setActiveTab('wizard')}
          />
        )}

        {activeTab === 'wizard' && <WizardView onCreateProject={handleCreateProject} usedPrefixes={usedPrefixes} />}

        {activeTab === 'editor' && (
          <div className="space-y-6">
            {/* Sub-menu Editor Suite (stile SeeLike) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 rounded-lg border border-[#2a3347] bg-[#161b26]">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                {editorTabs.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setEditorSubTab(sub.id)}
                    className={`px-3.5 py-2 rounded-md text-left transition-colors border ${
                      editorSubTab === sub.id
                        ? 'bg-[#232d42] border-[#4f6df5] text-white'
                        : 'bg-[#0d1117] border-transparent text-[#8b949e] hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold">{sub.label}</div>
                    <div className="text-[10px] font-mono opacity-80">{sub.subtitle}</div>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 px-2 text-xs text-[#8b949e]">
                <span>Progetto attivo:</span>
                <select
                  value={activeProject.id}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  aria-label="Seleziona progetto attivo per gli editor"
                  className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {editorSubTab === 'charset' && (
              <CharsetEditorView
                charset={activeCharset}
                onUpdateChar={handleUpdateChar}
                onAddChar={handleAddChar}
                activeProject={activeProject}
                onSaveFileToProject={handleSaveFileToProject}
              />
            )}

            {editorSubTab === 'screen' && (
              <ScreenEditorView
                charset={activeCharset}
                activeProject={activeProject}
                onSaveFileToProject={handleSaveFileToProject}
              />
            )}

            {editorSubTab === 'levels' && (
              <LevelMapEditorView
                charset={activeCharset}
                activeProject={activeProject}
                onSaveFileToProject={handleSaveFileToProject}
              />
            )}

            {editorSubTab === 'sprites' && (
              <SpriteStudioView
                activeProject={activeProject}
                onSaveSpriteToProject={handleSaveSpriteToProject}
              />
            )}
          </div>
        )}

        {activeTab === 'sid' && <SidStudioView />}

        {activeTab === 'roadmap' && (
          <RoadmapView
            onOpenWizard={() => setActiveTab('wizard')}
            onOpenGameInWorkspace={handleOpenGameInWorkspace}
            onOpenTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 'help' && (
          <HelpView
            onOpenGameInWorkspace={handleOpenGameInWorkspace}
            onOpenTab={(t) => setActiveTab(t)}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#2a3347] py-4 px-4 sm:px-6 text-xs text-[#8b949e]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>C64 Game Engine Studio · Motore Assembly 6502 modulare per Commodore 64</span>
          <a
            href="https://github.com/alby69/c64-space-invaders"
            target="_blank"
            rel="noreferrer"
            className="text-[#79c0ff] hover:underline"
          >
            Origine refactoring: alby69/c64-space-invaders
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
