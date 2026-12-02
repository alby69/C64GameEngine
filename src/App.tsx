import { useEffect, useState } from 'react';
import { BUILTIN_PROJECTS, GameProject } from './data/c64Catalog';
import { WorkspaceView } from './components/WorkspaceView';
import { WizardView } from './components/WizardView';
import { SpriteStudioView } from './components/SpriteStudioView';
import { SidStudioView } from './components/SidStudioView';
import { ArchitectureView } from './components/ArchitectureView';

type StudioTab = 'workspace' | 'wizard' | 'sprites' | 'sid' | 'architecture';

const STORAGE_KEY = 'c64_game_engine_projects_v1';

function loadInitialProjects(): GameProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILTIN_PROJECTS;
    const custom: GameProject[] = JSON.parse(raw);
    if (!Array.isArray(custom)) return BUILTIN_PROJECTS;
    const builtInIds = new Set(BUILTIN_PROJECTS.map((p) => p.id));
    const filteredCustom = custom.filter((p) => p && p.id && !builtInIds.has(p.id));
    return [...BUILTIN_PROJECTS, ...filteredCustom];
  } catch {
    return BUILTIN_PROJECTS;
  }
}

function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('workspace');
  const [projects, setProjects] = useState<GameProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(BUILTIN_PROJECTS[0].id);

  useEffect(() => {
    try {
      const customOnly = projects.filter((p) => !p.isBuiltIn);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      // Ignore storage quota issues
    }
  }, [projects]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const handleCreateProject = (newProject: GameProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === newProject.id);
      if (exists) {
        return prev.map((p) => (p.id === newProject.id ? newProject : p));
      }
      return [...prev, newProject];
    });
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

  const navItems: { id: StudioTab; label: string }[] = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'wizard', label: 'Wizard' },
    { id: 'sprites', label: 'Sprite' },
    { id: 'sid', label: 'Audio SID' },
    { id: 'architecture', label: 'Architettura' },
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
            onSelectProject={setActiveProjectId}
            onUpdateFileContent={handleUpdateFileContent}
            onResetProject={handleResetProject}
            onOpenWizard={() => setActiveTab('wizard')}
          />
        )}

        {activeTab === 'wizard' && <WizardView onCreateProject={handleCreateProject} />}

        {activeTab === 'sprites' && (
          <SpriteStudioView
            activeProject={activeProject}
            onSaveSpriteToProject={handleSaveSpriteToProject}
          />
        )}

        {activeTab === 'sid' && <SidStudioView />}

        {activeTab === 'architecture' && (
          <ArchitectureView onOpenWizard={() => setActiveTab('wizard')} />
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
