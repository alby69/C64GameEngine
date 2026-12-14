import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe } from 'lucide-react';
import { BUILTIN_PROJECTS, ENGINE_FILES, GameProject } from './data/c64Catalog';
import { CharTile, createInitialCharsetForProject } from './utils/charsetData';
import { LEGO_TEMPLATES } from './data/legoRegistry';
import { generateProjectFromManifest, parseLegoManifest } from './utils/legoCodegen';
import { assembleProject } from './utils/acmeAssembler';
import { parseDecentralizedGameBundle } from './utils/agentMeshEngine';
import { getStudioStrings, useStudioLocale } from './utils/i18n';
import { ENGINE_VERSION, SUPPORTED_MANIFEST_SCHEMA_VERSION, validateManifest } from './utils/manifestValidator';
import {
  LEGACY_LOCAL_STORAGE_KEY,
  loadPersistedStudioSnapshot,
  parseImportedProjectArchive,
  savePersistedStudioSnapshot,
} from './utils/projectStorage';

const WorkspaceView = lazy(() =>
  import('./components/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const WizardView = lazy(() =>
  import('./components/WizardView').then((m) => ({ default: m.WizardView }))
);
const SpriteStudioView = lazy(() =>
  import('./components/SpriteStudioView').then((m) => ({ default: m.SpriteStudioView }))
);
const CharsetEditorView = lazy(() =>
  import('./components/CharsetEditorView').then((m) => ({ default: m.CharsetEditorView }))
);
const ScreenEditorView = lazy(() =>
  import('./components/ScreenEditorView').then((m) => ({ default: m.ScreenEditorView }))
);
const LevelMapEditorView = lazy(() =>
  import('./components/LevelMapEditorView').then((m) => ({ default: m.LevelMapEditorView }))
);
const SidStudioView = lazy(() =>
  import('./components/SidStudioView').then((m) => ({ default: m.SidStudioView }))
);
const RoadmapView = lazy(() =>
  import('./components/RoadmapView').then((m) => ({ default: m.RoadmapView }))
);
const HelpView = lazy(() =>
  import('./components/HelpView').then((m) => ({ default: m.HelpView }))
);
const C64Monitor = lazy(() =>
  import('./components/C64Monitor').then((m) => ({ default: m.C64Monitor }))
);
const WorkspacePlayExportStation = lazy(() =>
  import('./components/WorkspacePlayExportStation').then((m) => ({
    default: m.WorkspacePlayExportStation,
  }))
);
const GameGalleryView = lazy(() =>
  import('./components/GameGalleryView').then((m) => ({ default: m.GameGalleryView }))
);

type StudioTab = 'workspace' | 'editor' | 'play' | 'wizard' | 'roadmap' | 'help';
type EditorSubTab = 'charset' | 'screen' | 'levels' | 'sprites' | 'sid';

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

function decodeBase64UrlToUtf8(encoded: string): string {
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function App() {
  const [locale, setLocale] = useStudioLocale();
  const strings = useMemo(() => getStudioStrings(locale), [locale]);

  const [activeTab, setActiveTab] = useState<StudioTab>('workspace');
  const [editorSubTab, setEditorSubTab] = useState<EditorSubTab>('charset');
  const [moreOpen, setMoreOpen] = useState(false);
  const [projects, setProjects] = useState<GameProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>('ping-pong');
  const [charsetsByProject, setCharsetsByProject] = useState<Record<string, CharTile[]>>(() => {
    const map: Record<string, CharTile[]> = {};
    for (const p of loadInitialProjects()) {
      map[p.id] = createInitialCharsetForProject(p.slug);
    }
    return map;
  });
  const [shareBanner, setShareBanner] = useState<string | null>(null);
  const idbHydratedRef = useRef(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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

  // Import shared project from #c64game=... URL hash on mount (R7.2)
  useEffect(() => {
    const hash = window.location.hash || '';
    if (!hash.includes('#c64game=')) return;
    const encoded = hash.split('#c64game=')[1].split('&')[0];
    if (!encoded) return;
    let cancelled = false;
    (async () => {
      try {
        const jsonText = decodeBase64UrlToUtf8(encoded);
        if (jsonText.includes('c64-nostr-ipfs-bundle/1')) {
          const res = await parseDecentralizedGameBundle(jsonText);
          if (!cancelled && res.ok && res.project) {
            handleImportProject(res.project, res.charset);
            setActiveTab('play');
            setShareBanner(`Progetto condiviso "${res.project.title}" caricato (asset & CREDITS verificati).`);
          }
        } else {
          const res = parseImportedProjectArchive(jsonText);
          if (!cancelled && res.ok && res.bundle) {
            handleImportProject(res.bundle.project, res.bundle.charset);
            setActiveTab('play');
            setShareBanner(`Progetto condiviso "${res.bundle.project.title}" importato nella Galleria.`);
          }
        }
      } catch {
        // Ignore malformed share links without crashing
      } finally {
        if (!cancelled) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    })();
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

  const playAssembly = useMemo(() => {
    if (activeTab !== 'play') return null;
    return assembleProject(activeProject, ENGINE_FILES);
  }, [activeTab, activeProject]);

  const playManifest = useMemo(() => {
    if (activeTab !== 'play') return null;
    return parseLegoManifest(activeProject);
  }, [activeTab, activeProject]);

  const playValidation = useMemo(() => {
    if (activeTab !== 'play' || !playManifest) return null;
    return validateManifest(playManifest, activeProject, ENGINE_FILES);
  }, [activeTab, playManifest, activeProject]);

  const handleOpenGameInWorkspace = (projectId: string) => {
    setActiveProjectId(projectId);
    setActiveTab('workspace');
  };

  const handleImportProject = (importedProject: GameProject, importedCharset?: CharTile[]) => {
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

  const primaryNavItems: { id: StudioTab; label: string }[] = [
    { id: 'workspace', label: strings.navCreate },
    { id: 'editor', label: strings.navRefine },
    { id: 'play', label: strings.navPlay },
  ];

  const editorTabs: { id: EditorSubTab; label: string; subtitle: string }[] = [
    { id: 'charset', label: strings.subCharset, subtitle: 'Charset / UDG $3000' },
    { id: 'screen', label: strings.subScreen, subtitle: 'Screen RAM $0400 + Color' },
    { id: 'levels', label: strings.subLevels, subtitle: 'Tilemap RLE & Test' },
    { id: 'sprites', label: strings.subSprites, subtitle: 'Sprites $2000+' },
    { id: 'sid', label: strings.subSid, subtitle: 'MOS 6581 / 50 Hz' },
  ];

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

  return (
    <div className="min-h-screen flex flex-col bg-[#0d1117] text-[#e6edf3]">
      {/* Top Bar: 3 Primary Spaces + Altro Dropdown + Locale + Nuovo Gioco CTA (R2.5, R7.3) */}
      <header className="sticky top-0 z-40 border-b border-[#2a3347] bg-[#0d1117]/95 backdrop-blur">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f6df5] rounded"
          >
            {strings.brand}
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigazione principale a 3 spazi">
            {primaryNavItems.map((item) => (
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

            {/* Secondary Menu: Roadmap & Guide/Tutorial (R2.5) */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
                className={`inline-flex items-center gap-1 py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'roadmap' || activeTab === 'help'
                    ? 'border-[#4f6df5] text-white'
                    : 'border-transparent text-[#8b949e] hover:text-white'
                }`}
              >
                {strings.navMore}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {moreOpen && (
                <div className="absolute left-0 mt-2 w-48 rounded-lg border border-[#2a3347] bg-[#161b26] shadow-xl py-1 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('help');
                      setMoreOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                      activeTab === 'help' ? 'bg-[#232d42] text-white font-semibold' : 'text-[#c9d1d9] hover:bg-[#1f2738]'
                    }`}
                  >
                    {strings.navHelp}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('roadmap');
                      setMoreOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                      activeTab === 'roadmap'
                        ? 'bg-[#232d42] text-white font-semibold'
                        : 'text-[#c9d1d9] hover:bg-[#1f2738]'
                    }`}
                  >
                    {strings.navRoadmap}
                  </button>
                </div>
              )}
            </div>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocale(locale === 'it' ? 'en' : 'it')}
              title={locale === 'it' ? 'Switch Studio language to English' : 'Passa interfaccia Studio in Italiano'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-xs font-mono text-[#c9d1d9] hover:text-white transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#79c0ff]" />
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('wizard')}
              className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              {strings.navWizard}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <nav className="md:hidden flex items-center gap-4 px-4 pb-2 overflow-x-auto border-t border-[#1c2333]">
          {[
            ...primaryNavItems,
            { id: 'help' as StudioTab, label: strings.navHelp },
            { id: 'roadmap' as StudioTab, label: strings.navRoadmap },
          ].map((item) => (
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
        {shareBanner && (
          <div className="mb-4 px-4 py-2.5 rounded-lg border border-[#2ea043]/50 bg-[#132219] flex items-center justify-between gap-3 text-xs text-[#7ee787]">
            <span>{shareBanner}</span>
            <button
              type="button"
              onClick={() => setShareBanner(null)}
              className="text-[#8b949e] hover:text-white font-mono"
            >
              OK
            </button>
          </div>
        )}

        <Suspense fallback={<div className="p-8 text-sm text-[#8b949e]">Caricamento modulo Studio...</div>}>
          {activeTab === 'workspace' && (
            <WorkspaceView
              projects={projects}
              activeProjectId={activeProject.id}
              activeCharset={activeCharset}
              locale={locale}
              onSelectProject={setActiveProjectId}
              onUpdateFileContent={handleUpdateFileContent}
              onUpdateProject={handleUpdateProject}
              onImportProject={handleImportProject}
              onResetProject={handleResetProject}
              onOpenWizard={() => setActiveTab('wizard')}
            />
          )}

          {activeTab === 'wizard' && <WizardView onCreateProject={handleCreateProject} usedPrefixes={usedPrefixes} />}

          {activeTab === 'editor' && (
            <div className="space-y-6">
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
                  <span>{strings.activeProject}:</span>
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

              {editorSubTab === 'sid' && <SidStudioView />}
            </div>
          )}

          {activeTab === 'play' && playAssembly && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-4">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">{strings.playHeader}</h2>
                  <p className="text-xs text-[#8b949e] mt-1">{strings.playSub}</p>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#8b949e]">
                  <span>{strings.activeProject}:</span>
                  <select
                    value={activeProject.id}
                    onChange={(e) => setActiveProjectId(e.target.value)}
                    aria-label="Seleziona progetto in Gioca/Esporta"
                    className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs font-medium text-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-6">
                  <C64Monitor project={activeProject} expanded />
                </div>

                <div className="xl:col-span-6 space-y-4">
                  <WorkspacePlayExportStation
                    activeProject={activeProject}
                    activeCharset={activeCharset}
                    draftManifest={playManifest}
                    manifestValidation={playValidation}
                    assembly={playAssembly}
                    onImportProject={handleImportProject}
                    onShowBuildTab={() => setActiveTab('workspace')}
                    compact={false}
                  />

                  <div className="p-4 rounded-lg border border-[#2a3347] bg-[#161b26] space-y-2 text-xs">
                    <div className="font-semibold text-white">Compatibilità Hardware &amp; Formati di Rilascio</div>
                    <ul className="space-y-1 text-[#c9d1d9] list-disc pl-4">
                      <li>
                        <code className="text-[#7ee787]">.PRG</code>: eseguibile standard da caricare su VICE (<code className="text-[#79c0ff]">x64sc</code>), Ultimate64 o SD2IEC.
                      </li>
                      <li>
                        <code className="text-[#79c0ff]">.D64</code>: disco 1541 a 35 tracce con directory formattata (174.848 byte).
                      </li>
                      <li>
                        <code className="text-[#ffa657]">.CRT</code>: immagine cartuccia C64 Normal (8KB / 16KB con firma <code className="text-[#d2a8ff]">CBM80</code>) per VICE e Kung Fu Flash.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <GameGalleryView
                projects={projects}
                activeProjectId={activeProject.id}
                charsetsByProject={charsetsByProject}
                onPlayProject={(projId) => setActiveProjectId(projId)}
                onImportProject={(proj, chr) => {
                  handleImportProject(proj, chr);
                  setShareBanner(`Ripristinato "${proj.title}" con asset e CREDITS.`);
                }}
              />
            </div>
          )}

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
        </Suspense>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#2a3347] py-4 px-4 sm:px-6 text-xs text-[#8b949e]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            {strings.footerTag} ·{' '}
            <span className="font-mono text-[#79c0ff]">
              Engine v{ENGINE_VERSION} · Schema v{SUPPORTED_MANIFEST_SCHEMA_VERSION}
            </span>
          </span>
          <a
            href="https://github.com/alby69/c64-space-invaders"
            target="_blank"
            rel="noreferrer"
            className="text-[#79c0ff] hover:underline"
          >
            {strings.footerOrigin}
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
