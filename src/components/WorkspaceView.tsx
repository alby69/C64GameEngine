import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode,
  FolderOpen,
  Info,
  Layers,
  Redo2,
  RotateCcw,
  Sliders,
  Undo2,
} from 'lucide-react';
import {
  DOC_FILES,
  ENGINE_API,
  ENGINE_FILES,
  GameProject,
  VirtualFile,
} from '../data/c64Catalog';
import {
  LEGO_COMPONENT_CATALOG,
  LegoComponentInstance,
  LegoComponentType,
  LegoProjectManifest,
  LegoRule,
  cloneLegoManifest,
} from '../data/legoRegistry';
import { assembleProject } from '../utils/acmeAssembler';
import { EmulatorSnapshot } from '../utils/c64Emulator';
import { analyzeProjectAsm, downloadTextFile } from '../utils/c64Utils';
import { CharTile } from '../utils/charsetData';
import { StudioLocale, getStudioStrings } from '../utils/i18n';
import {
  generateProjectFromManifest,
  inferLegoManifestFromProject,
  parseLegoManifest,
} from '../utils/legoCodegen';
import { validateManifest } from '../utils/manifestValidator';
import { AgentMeshRunPanel } from './AgentMeshRunPanel';
import { AiAssistantPanel } from './AiAssistantPanel';
import { C64Monitor, LiveHardwareState } from './C64Monitor';
import {
  LegoCenterViewport,
  LegoInspectorPanel,
  LegoPaletteSidebar,
} from './LegoStudioPanels';
import { WorkspaceErrorConsole } from './WorkspaceErrorConsole';
import { WorkspaceInspectorPanel } from './WorkspaceInspectorPanel';
import { WorkspacePlayExportStation } from './WorkspacePlayExportStation';

const AssetBrowserModal = lazy(() =>
  import('./AssetBrowserModal').then((m) => ({ default: m.AssetBrowserModal }))
);

interface WorkspaceViewProps {
  projects: GameProject[];
  activeProjectId: string;
  activeCharset?: CharTile[];
  locale?: StudioLocale;
  onSelectProject: (id: string) => void;
  onUpdateFileContent: (projectId: string, fileId: string, newContent: string) => void;
  onUpdateProject?: (updatedProject: GameProject) => void;
  onImportProject?: (project: GameProject, charset?: CharTile[]) => void;
  onResetProject: (projectId: string) => void;
  onOpenWizard: () => void;
}

function getAsmLineClass(line: string): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith(';')) return 'text-[#6e7681] italic';
  if (/^(\* =|\*=|!src|!byte|!scr|!word|!text)/.test(trimmed)) return 'text-[#ff7b72]';
  if (/^[a-zA-Z_.][a-zA-Z0-9_]*:/.test(trimmed)) return 'text-[#ffa657] font-medium';
  if (/^[A-Z0-9_]+\s*=/.test(trimmed)) return 'text-[#d2a8ff]';
  if (
    /^(lda|ldx|ldy|sta|stx|sty|jsr|rts|jmp|beq|bne|bcc|bcs|bmi|bpl|cmp|cpx|cpy|adc|sbc|clc|sec|cld|sed|sei|cli|inx|iny|dex|dey|inc|dec|tax|tay|txa|tya|pha|pla|ora|and|eor|asl|lsr|rol|ror|bit|nop)\b/i.test(
      trimmed
    )
  ) {
    return 'text-[#79c0ff]';
  }
  return 'text-[#c9d1d9]';
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  projects,
  activeProjectId,
  activeCharset,
  locale = 'it',
  onSelectProject,
  onUpdateFileContent,
  onUpdateProject,
  onImportProject,
  onResetProject,
  onOpenWizard,
}) => {
  const strings = getStudioStrings(locale);
  const [showAssetBrowser, setShowAssetBrowser] = useState(false);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const allFiles: VirtualFile[] = useMemo(
    () => [...activeProject.files, ...ENGINE_FILES, ...DOC_FILES],
    [activeProject]
  );

  const parsedManifest = useMemo(() => parseLegoManifest(activeProject), [activeProject]);
  const [studioMode, setStudioMode] = useState<'lego' | 'code'>(() =>
    parseLegoManifest(activeProject) ? 'lego' : 'code'
  );
  const [draftManifest, setDraftManifest] = useState<LegoProjectManifest | null>(parsedManifest);
  const [undoStack, setUndoStack] = useState<LegoProjectManifest[]>([]);
  const [redoStack, setRedoStack] = useState<LegoProjectManifest[]>([]);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(
    parsedManifest?.components[0]?.id ?? null
  );
  const [realCpuSnap, setRealCpuSnap] = useState<EmulatorSnapshot | null>(null);
  const [realRamCopy, setRealRamCopy] = useState<Uint8Array | null>(null);

  const [selectedFileId, setSelectedFileId] = useState<string>(activeProject.files[0]?.id ?? ENGINE_FILES[0].id);
  const [editorMode, setEditorMode] = useState<'highlight' | 'edit'>('highlight');
  const [inspectorTab, setInspectorTab] = useState<'lego' | 'hardware' | 'debugger' | 'build'>(
    parsedManifest ? 'lego' : 'hardware'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [monitorExpanded, setMonitorExpanded] = useState(false);
  const [leftTab, setLeftTab] = useState<'palette' | 'agentmesh'>('palette');
  const [hwState, setHwState] = useState<LiveHardwareState>({
    gameState: 'TITLE',
    rasterLine: 0,
    playerX: 168,
    playerY: 192,
    bulletOn: false,
    bulletX: 0,
    bulletY: 0,
    score: 0,
    hiScore: 300,
    lives: 3,
    wave: 1,
    frame: 0,
  });

  const activeFile =
    allFiles.find((f) => f.id === selectedFileId) ?? activeProject.files[0] ?? ENGINE_FILES[0];

  React.useEffect(() => {
    if (activeProject.files.length > 0) {
      setSelectedFileId(activeProject.files[0].id);
    }
    const m = parseLegoManifest(activeProject);
    setDraftManifest(m);
    setStudioMode(m ? 'lego' : 'code');
    setInspectorTab(m ? 'lego' : 'hardware');
    setSelectedCompId(m?.components[0]?.id ?? null);
    setRealCpuSnap(null);
    setRealRamCopy(null);
    setUndoStack([]);
    setRedoStack([]);
  }, [activeProject.id]);

  React.useEffect(() => {
    setDraftManifest(parsedManifest);
  }, [parsedManifest]);

  const commitManifest = (next: LegoProjectManifest, recordHistory = true) => {
    if (recordHistory && draftManifest) {
      setUndoStack((prev) => [...prev.slice(-19), cloneLegoManifest(draftManifest)]);
      setRedoStack([]);
    }
    setDraftManifest(next);
    if (!onUpdateProject) return;
    const regenerated = generateProjectFromManifest(next, activeProject);
    onUpdateProject(regenerated);
  };

  const handleUndoManifest = () => {
    if (undoStack.length === 0 || !draftManifest) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, cloneLegoManifest(draftManifest)]);
    commitManifest(previous, false);
  };

  const handleRedoManifest = () => {
    if (redoStack.length === 0 || !draftManifest) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, cloneLegoManifest(draftManifest)]);
    commitManifest(next, false);
  };

  const handleEnableLegoOnProject = () => {
    const inferred = inferLegoManifestFromProject(activeProject);
    commitManifest(inferred);
    setStudioMode('lego');
    setInspectorTab('lego');
    setSelectedCompId(inferred.components[0]?.id ?? null);
  };

  const handleAddLegoComponent = (type: LegoComponentType) => {
    if (!draftManifest) return;
    const meta = LEGO_COMPONENT_CATALOG[type];
    const usedSlots = new Set(draftManifest.components.map((c) => c.spriteSlot));
    let nextSlot = meta.defaultSpriteSlot;
    while (usedSlots.has(nextSlot) && nextSlot < 7) nextSlot++;
    const nextComp: LegoComponentInstance = {
      id: `${type.toLowerCase()}_${Date.now().toString(36).slice(-4)}`,
      type,
      label: meta.name,
      x: type === 'ScoreHUD' ? 32 : 148 + ((draftManifest.components.length * 16) % 80),
      y: type === 'ScoreHUD' ? 52 : 120 + ((draftManifest.components.length * 16) % 64),
      color: meta.defaultColor,
      spriteSlot: nextSlot,
      params: { ...meta.defaultParams },
    };
    const next = cloneLegoManifest(draftManifest);
    next.components.push(nextComp);
    setSelectedCompId(nextComp.id);
    setInspectorTab('lego');
    commitManifest(next);
  };

  const handleMoveComp = (id: string, x: number, y: number, commit: boolean) => {
    if (!draftManifest) return;
    const next = {
      ...draftManifest,
      components: draftManifest.components.map((c) => (c.id === id ? { ...c, x, y } : c)),
    };
    if (commit) commitManifest(next);
    else setDraftManifest(next);
  };

  const handleUpdateComp = (updated: LegoComponentInstance) => {
    if (!draftManifest) return;
    const next = {
      ...draftManifest,
      components: draftManifest.components.map((c) => (c.id === updated.id ? updated : c)),
    };
    commitManifest(next);
  };

  const handleDeleteComp = (id: string) => {
    if (!draftManifest) return;
    const next = {
      ...draftManifest,
      components: draftManifest.components.filter((c) => c.id !== id),
    };
    setSelectedCompId(next.components[0]?.id ?? null);
    commitManifest(next);
  };

  const handleUpdateRules = (rules: LegoRule[]) => {
    if (!draftManifest) return;
    commitManifest({ ...draftManifest, rules });
  };

  const handleUpdateScreen = (screen: LegoProjectManifest['screen']) => {
    if (!draftManifest) return;
    commitManifest({ ...draftManifest, screen });
  };

  const diagnostics = useMemo(() => analyzeProjectAsm(activeProject), [activeProject]);
  const assembly = useMemo(() => assembleProject(activeProject, ENGINE_FILES), [activeProject]);
  const manifestValidation = useMemo(
    () => (draftManifest ? validateManifest(draftManifest, activeProject, ENGINE_FILES) : null),
    [draftManifest, activeProject]
  );

  const handleProjectSwitch = (newProjectId: string) => {
    onSelectProject(newProjectId);
    const nextProj = projects.find((p) => p.id === newProjectId);
    if (nextProj && nextProj.files.length > 0) {
      setSelectedFileId(nextProj.files[0].id);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleInsertSnippet = (snippet: string) => {
    if (activeFile.readOnly || activeFile.folder !== 'game') {
      handleCopy(snippet, `api-${snippet}`);
      return;
    }
    const updated = `${activeFile.content.trimEnd()}\n\n${snippet}\n`;
    onUpdateFileContent(activeProject.id, activeFile.id, updated);
    setEditorMode('edit');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-8.5rem)]">
      {/* Column 1 (Crea Left): Project Selector + AI/AgentMesh Run Panel + Lego Palette / Files */}
      <aside className="lg:col-span-3 rounded-lg border border-[#2a3347] bg-[#161b26] flex flex-col overflow-hidden">
        <div className="p-3 border-b border-[#2a3347] space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="project-select" className="text-xs font-semibold text-[#8b949e]">
              {strings.activeProject}
            </label>
            <button
              type="button"
              onClick={onOpenWizard}
              className="text-xs font-medium text-[#79c0ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              + Wizard
            </button>
          </div>
          <select
            id="project-select"
            value={activeProject.id}
            onChange={(e) => handleProjectSwitch(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-[#e6edf3] focus:outline-none focus:border-[#4f6df5]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (games/{p.slug})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1 p-0.5 rounded border border-[#2a3347] bg-[#0d1117]">
            <button
              type="button"
              onClick={() => setStudioMode('lego')}
              className={`flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors ${
                studioMode === 'lego' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              <Layers className="w-3 h-3" />
              Builder Lego
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('code')}
              className={`flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors ${
                studioMode === 'code' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              <Code2 className="w-3 h-3" />
              Codice ASM
            </button>
          </div>

          {draftManifest && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndoManifest}
                  title="Annulla ultima modifica al manifest"
                  className="py-1 px-2 rounded border border-[#2a3347] bg-[#0d1117] disabled:opacity-40 hover:border-[#4f6df5] text-[11px] font-medium text-[#c9d1d9] flex items-center justify-center gap-1"
                >
                  <Undo2 className="w-3 h-3" />
                  Annulla
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={handleRedoManifest}
                  title="Ripristina modifica annullata"
                  className="py-1 px-2 rounded border border-[#2a3347] bg-[#0d1117] disabled:opacity-40 hover:border-[#4f6df5] text-[11px] font-medium text-[#c9d1d9] flex items-center justify-center gap-1"
                >
                  <Redo2 className="w-3 h-3" />
                  Ripristina
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setShowAssetBrowser(true)}
                  className="py-1.5 px-2 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-medium text-[#7ee787] flex items-center justify-center gap-1 transition-colors"
                >
                  <FolderOpen className="w-3 h-3" />
                  Asset ({draftManifest.assets?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab((t) => (t === 'palette' ? 'agentmesh' : 'palette'))}
                  className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-colors ${
                    leftTab === 'agentmesh'
                      ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                      : 'border-[#2a3347] bg-[#0d1117] text-[#79c0ff] hover:border-[#4f6df5]'
                  }`}
                >
                  {leftTab === 'agentmesh' ? 'Palette Lego' : 'AgentMesh AI'}
                </button>
              </div>
            </div>
          )}
        </div>

        {studioMode === 'lego' && draftManifest ? (
          leftTab === 'agentmesh' ? (
            <div className="flex-1 overflow-y-auto p-3">
              <AgentMeshRunPanel
                manifest={draftManifest}
                onApplyManifest={(next) => commitManifest(next, true)}
              />
            </div>
          ) : (
            <LegoPaletteSidebar
              manifest={draftManifest}
              activeProject={activeProject}
              selectedCompId={selectedCompId}
              onSelectComp={(id) => {
                setSelectedCompId(id);
                setInspectorTab('lego');
              }}
              onAddComponent={handleAddLegoComponent}
            />
          )
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-4">
            <div>
              <div className="px-2 py-1 text-xs font-semibold text-[#ffa657] flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5" />
                games/{activeProject.slug}/
              </div>
              <div className="mt-1 space-y-0.5">
                {activeProject.files.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono flex items-center gap-2 transition-colors ${
                      activeFile.id === file.id
                        ? 'bg-[#232d42] text-white font-medium'
                        : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2333]'
                    }`}
                  >
                    <FileCode className="w-3.5 h-3.5 shrink-0 text-[#ffa657]" />
                    <span className="truncate">{file.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="px-2 py-1 text-xs font-semibold text-[#7ee787] flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5" />
                engine/ (libreria)
              </div>
              <div className="mt-1 space-y-0.5">
                {ENGINE_FILES.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono flex items-center gap-2 transition-colors ${
                      activeFile.id === file.id
                        ? 'bg-[#232d42] text-white font-medium'
                        : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2333]'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5 shrink-0 text-[#7ee787]" />
                    <span className="truncate">{file.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="px-2 py-1 text-xs font-semibold text-[#79c0ff] flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5" />
                docs/
              </div>
              <div className="mt-1 space-y-0.5">
                {DOC_FILES.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono flex items-center gap-2 transition-colors ${
                      activeFile.id === file.id
                        ? 'bg-[#232d42] text-white font-medium'
                        : 'text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#1c2333]'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5 shrink-0 text-[#79c0ff]" />
                    <span className="truncate">{file.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#2a3347]">
              <div className="px-2 py-1 text-xs font-semibold text-[#8b949e]">API Rapide Engine</div>
              <div className="mt-1 space-y-1">
                {ENGINE_API.slice(0, 6).map((api) => (
                  <button
                    key={api.name}
                    type="button"
                    onClick={() => handleInsertSnippet(api.snippet)}
                    title={
                      activeFile.readOnly
                        ? `Copia snippet ${api.name}`
                        : `Inserisci ${api.name} in ${activeFile.name}`
                    }
                    className="w-full text-left px-2 py-1.5 rounded border border-[#242c3d] bg-[#111622] hover:border-[#4f6df5] text-xs transition-colors"
                  >
                    <div className="font-mono text-[#79c0ff] truncate">{api.name}</div>
                    <div className="text-[11px] text-[#8b949e] truncate">{api.params}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Column 2 (Crea Center): Lego Viewport / ASM Editor + Live Error Console */}
      {!monitorExpanded && (
        <section className="lg:col-span-5 rounded-lg border border-[#2a3347] bg-[#111622] flex flex-col overflow-hidden">
          {studioMode === 'lego' ? (
            draftManifest ? (
              <LegoCenterViewport
                manifest={draftManifest}
                activeProject={activeProject}
                selectedCompId={selectedCompId}
                onSelectComp={(id) => {
                  setSelectedCompId(id);
                  setInspectorTab('lego');
                }}
                onMoveComp={handleMoveComp}
                onUpdateRules={handleUpdateRules}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
                <Layers className="w-10 h-10 text-[#4f6df5]" />
                <div className="max-w-md space-y-1.5">
                  <h3 className="text-sm font-semibold text-white">
                    Progetto Assembly Manuale ({activeProject.title})
                  </h3>
                  <p className="text-xs text-[#8b949e] leading-relaxed">
                    Questo progetto usa sorgenti Assembly scritti a mano e non ha ancora un manifest{' '}
                    <code className="text-[#ffa657]">project.json</code>. Puoi convertirlo in un gioco modulare Lego o
                    creare un nuovo progetto dalla Galleria Template.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleEnableLegoOnProject}
                    className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
                  >
                    Attiva Builder Lego su questo progetto
                  </button>
                  <button
                    type="button"
                    onClick={onOpenWizard}
                    className="px-4 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-xs font-medium text-white"
                  >
                    Apri Galleria Template
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-2.5 border-b border-[#2a3347] bg-[#161b26] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono font-medium text-[#e6edf3] truncate">{activeFile.path}</span>
                  <span className="text-xs text-[#8b949e] whitespace-nowrap">
                    {activeFile.readOnly ? 'Sola lettura (Engine)' : 'Modificabile'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!activeFile.readOnly && (
                    <div className="flex items-center rounded border border-[#2a3347] bg-[#0d1117] p-0.5">
                      <button
                        type="button"
                        onClick={() => setEditorMode('highlight')}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          editorMode === 'highlight'
                            ? 'bg-[#232d42] text-white'
                            : 'text-[#8b949e] hover:text-white'
                        }`}
                      >
                        Lettura
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorMode('edit')}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          editorMode === 'edit' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                        }`}
                      >
                        Modifica
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopy(activeFile.content, 'editor')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-[#e6edf3] hover:border-[#445373] transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'editor' ? (
                      <Check className="w-3.5 h-3.5 text-[#7ee787]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === 'editor' ? 'Copiato' : 'Copia'}
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadTextFile(activeFile.name, activeFile.content)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-[#e6edf3] hover:border-[#445373] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Scarica
                  </button>

                  {activeProject.isBuiltIn && !activeFile.readOnly && (
                    <button
                      type="button"
                      onClick={() => onResetProject(activeProject.id)}
                      title="Ripristina i sorgenti originali del repository"
                      className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#8b949e] hover:text-white hover:border-[#445373] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-auto max-h-[540px]">
                {editorMode === 'edit' && !activeFile.readOnly ? (
                  <textarea
                    value={activeFile.content || ''}
                    onChange={(e) => onUpdateFileContent(activeProject.id, activeFile.id, e.target.value)}
                    spellCheck={false}
                    className="w-full h-full min-h-[420px] p-4 bg-[#0d1117] text-[#e6edf3] font-mono text-xs leading-6 resize-none focus:outline-none"
                  />
                ) : (
                  <pre className="p-4 text-xs leading-6 font-mono bg-[#0d1117] min-h-full overflow-x-auto">
                    {(activeFile.content || '').split(/\r?\n/).map((line, i) => (
                      <div key={i} className="flex hover:bg-[#161b26]">
                        <span className="w-10 pr-4 text-right text-[#484f58] select-none shrink-0 tabular-nums">
                          {i + 1}
                        </span>
                        <span
                          className={`whitespace-pre ${
                            activeFile.folder === 'docs' ? 'text-[#c9d1d9]' : getAsmLineClass(line)
                          }`}
                        >
                          {line || ' '}
                        </span>
                      </div>
                    ))}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* Live Error Console in Crea center column (R2.6) */}
          <WorkspaceErrorConsole
            assembly={assembly}
            manifestValidation={manifestValidation}
            diagnostics={diagnostics}
            title={strings.consoleTitle}
            emptyLabel={strings.noErrors}
          />
        </section>
      )}

      {/* Column 3 (Crea Right): Live C64 Monitor + Export Bar + Inspector */}
      <aside
        className={`${
          monitorExpanded ? 'lg:col-span-9' : 'lg:col-span-4'
        } rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-4`}
      >
        <C64Monitor
          project={activeProject}
          onHardwareStateChange={setHwState}
          onRealCpuStateChange={(snap, mem) => {
            setRealCpuSnap(snap);
            setRealRamCopy(mem.slice(0, 0x1000));
          }}
          expanded={monitorExpanded}
          onToggleExpand={() => setMonitorExpanded((v) => !v)}
        />

        <div className="border-t border-[#2a3347] pt-3 flex flex-col gap-3 flex-1">
          <WorkspacePlayExportStation
            activeProject={activeProject}
            activeCharset={activeCharset}
            draftManifest={draftManifest}
            manifestValidation={manifestValidation}
            assembly={assembly}
            onImportProject={onImportProject}
            onShowBuildTab={() => setInspectorTab('build')}
          />

          <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
            {draftManifest && (
              <button
                type="button"
                onClick={() => setInspectorTab('lego')}
                className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 ${
                  inspectorTab === 'lego' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                }`}
              >
                <Sliders className="w-3 h-3" />
                Inspector
              </button>
            )}
            <button
              type="button"
              onClick={() => setInspectorTab('hardware')}
              className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'hardware' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              VIC-II
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('debugger')}
              className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'debugger' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              6502
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('build')}
              className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'build' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              ACME ({diagnostics.length + (manifestValidation?.issues.length ?? 0)})
            </button>
          </div>

          {inspectorTab === 'lego' && draftManifest ? (
            <div className="space-y-3">
              <AiAssistantPanel
                manifest={draftManifest}
                activeProject={activeProject}
                onApplyManifest={(next) => commitManifest(next, true)}
                onApplyVerifiedCustomHook={(updatedProj) => {
                  onUpdateProject?.(updatedProj);
                }}
              />
              <LegoInspectorPanel
                manifest={draftManifest}
                selectedComp={draftManifest.components.find((c) => c.id === selectedCompId) ?? null}
                onUpdateComp={handleUpdateComp}
                onDeleteComp={handleDeleteComp}
                onUpdateScreen={handleUpdateScreen}
              />
            </div>
          ) : (
            <WorkspaceInspectorPanel
              tab={inspectorTab === 'lego' ? 'hardware' : inspectorTab}
              activeProject={activeProject}
              assembly={assembly}
              hwState={hwState}
              realCpuSnap={realCpuSnap}
              realRamCopy={realRamCopy}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          )}
        </div>
      </aside>

      {showAssetBrowser && draftManifest && (
        <Suspense fallback={null}>
          <AssetBrowserModal
            existingAssetIds={(draftManifest.assets ?? []).map((a) => a.id)}
            onInsertAsset={(asset) => {
              const next = cloneLegoManifest(draftManifest);
              next.assets = [...(next.assets ?? []), asset];
              commitManifest(next);
            }}
            onClose={() => setShowAssetBrowser(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
