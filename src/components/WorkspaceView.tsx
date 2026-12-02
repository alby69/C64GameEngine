import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  FileCode,
  FolderOpen,
  Info,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  C64_PALETTE,
  DOC_FILES,
  ENGINE_API,
  ENGINE_FILES,
  GameProject,
  VirtualFile,
} from '../data/c64Catalog';
import { analyzeProjectAsm, downloadTextFile } from '../utils/c64Utils';
import { C64Monitor, LiveHardwareState } from './C64Monitor';

interface WorkspaceViewProps {
  projects: GameProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onUpdateFileContent: (projectId: string, fileId: string, newContent: string) => void;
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
  onSelectProject,
  onUpdateFileContent,
  onResetProject,
  onOpenWizard,
}) => {
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const allFiles: VirtualFile[] = useMemo(
    () => [...activeProject.files, ...ENGINE_FILES, ...DOC_FILES],
    [activeProject]
  );

  const [selectedFileId, setSelectedFileId] = useState<string>(activeProject.files[0]?.id ?? ENGINE_FILES[0].id);
  const [editorMode, setEditorMode] = useState<'highlight' | 'edit'>('highlight');
  const [inspectorTab, setInspectorTab] = useState<'hardware' | 'build'>('hardware');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [monitorExpanded, setMonitorExpanded] = useState(false);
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

  const diagnostics = useMemo(() => analyzeProjectAsm(activeProject), [activeProject]);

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

  const gameFileSlug = activeProject.slug.replace(/-/g, '_');
  const mainAsmName =
    activeProject.files.find((f) => f.name.endsWith('_main.asm'))?.name ?? `${activeProject.prefix}_main.asm`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-8.5rem)]">
      {/* Left Sidebar: Explorer + API Quick Insert */}
      <aside className="lg:col-span-3 xl:col-span-2 rounded-lg border border-[#2a3347] bg-[#161b26] flex flex-col overflow-hidden">
        <div className="p-3 border-b border-[#2a3347] space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="project-select" className="text-xs font-semibold text-[#8b949e]">
              Progetto attivo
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
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {/* Game files */}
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

          {/* Engine files */}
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

          {/* Docs files */}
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

          {/* Quick API snippets */}
          <div className="pt-2 border-t border-[#2a3347]">
            <div className="px-2 py-1 text-xs font-semibold text-[#8b949e]">
              API Rapide Engine
            </div>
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
      </aside>

      {/* Center Pane: Code Editor */}
      {!monitorExpanded && (
      <section className="lg:col-span-5 xl:col-span-6 rounded-lg border border-[#2a3347] bg-[#111622] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#2a3347] bg-[#161b26] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono font-medium text-[#e6edf3] truncate">
              {activeFile.path}
            </span>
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
                    editorMode === 'edit'
                      ? 'bg-[#232d42] text-white'
                      : 'text-[#8b949e] hover:text-white'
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
              {copiedId === 'editor' ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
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

        <div className="flex-1 overflow-auto max-h-[680px]">
          {editorMode === 'edit' && !activeFile.readOnly ? (
            <textarea
              value={activeFile.content}
              onChange={(e) => onUpdateFileContent(activeProject.id, activeFile.id, e.target.value)}
              spellCheck={false}
              className="w-full h-full min-h-[560px] p-4 bg-[#0d1117] text-[#e6edf3] font-mono text-xs leading-6 resize-none focus:outline-none"
            />
          ) : (
            <pre className="p-4 text-xs leading-6 font-mono bg-[#0d1117] min-h-full overflow-x-auto">
              {activeFile.content.split(/\r?\n/).map((line, i) => (
                <div key={i} className="flex hover:bg-[#161b26]">
                  <span className="w-10 pr-4 text-right text-[#484f58] select-none shrink-0 tabular-nums">
                    {i + 1}
                  </span>
                  <span className={`whitespace-pre ${activeFile.folder === 'docs' ? 'text-[#c9d1d9]' : getAsmLineClass(line)}`}>
                    {line || ' '}
                  </span>
                </div>
              ))}
            </pre>
          )}
        </div>
      </section>
      )}

      {/* Right Pane: C64 Monitor + Hardware / Build Diagnostics */}
      <aside
        className={`${
          monitorExpanded ? 'lg:col-span-9 xl:col-span-10' : 'lg:col-span-4 xl:col-span-4'
        } rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-4`}
      >
        <C64Monitor
          project={activeProject}
          onHardwareStateChange={setHwState}
          expanded={monitorExpanded}
          onToggleExpand={() => setMonitorExpanded((v) => !v)}
        />

        {/* Sub-inspector tabs */}
        <div className="border-t border-[#2a3347] pt-3 flex flex-col gap-3 flex-1">
          <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
            <button
              type="button"
              onClick={() => setInspectorTab('hardware')}
              className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'hardware'
                  ? 'bg-[#232d42] text-white'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              VIC-II e Zero Page
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('build')}
              className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'build'
                  ? 'bg-[#232d42] text-white'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              Verifica ACME ({diagnostics.length})
            </button>
          </div>

          {inspectorTab === 'hardware' ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$D000 SPR0_X</span>
                  <span className="text-[#79c0ff]">${hwState.playerX.toString(16).toUpperCase().padStart(2, '0')}</span>
                </div>
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$D001 SPR0_Y</span>
                  <span className="text-[#79c0ff]">${hwState.playerY.toString(16).toUpperCase().padStart(2, '0')}</span>
                </div>
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$D012 RASTER</span>
                  <span className="text-[#7ee787]">${hwState.rasterLine.toString(16).toUpperCase().padStart(2, '0')}</span>
                </div>
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$0020 STATE</span>
                  <span className="text-[#ffa657]">{hwState.gameState === 'TITLE' ? '$00' : '$01'}</span>
                </div>
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$D020 BORDER</span>
                  <span className="text-[#e6edf3]">
                    {C64_PALETTE[activeProject.borderColor]?.name ?? 'Nero'}
                  </span>
                </div>
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
                  <span className="text-[#8b949e]">$D021 BG_0</span>
                  <span className="text-[#e6edf3]">
                    {C64_PALETTE[activeProject.bgColor]?.name ?? 'Nero'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#8b949e] leading-relaxed">
                L'engine riserva la Zero Page <code className="text-[#d2a8ff]">$02–$1F</code> per i driver e lascia{' '}
                <code className="text-[#7ee787]">$20–$7F</code> completamente libera per il gioco attivo.
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {diagnostics.map((d, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex items-start gap-2"
                  >
                    {d.severity === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-[#f85149] shrink-0 mt-0.5" />
                    ) : d.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-[#d29922] shrink-0 mt-0.5" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-[#7ee787] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-[#8b949e]">
                        {d.file}
                        {d.line ? `:${d.line}` : ''}
                      </div>
                      <div className="text-[#c9d1d9] mt-0.5">{d.message}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-2.5 rounded bg-[#0d1117] border border-[#242c3d] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#8b949e]">Comando compilazione ACME</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `acme -f cbm -o games/${activeProject.slug}/${gameFileSlug}.prg -I engine -I games/${activeProject.slug} games/${activeProject.slug}/${mainAsmName}`,
                        'acme-cmd'
                      )
                    }
                    className="text-[11px] text-[#79c0ff] hover:text-white"
                  >
                    {copiedId === 'acme-cmd' ? 'Copiato' : 'Copia comando'}
                  </button>
                </div>
                <pre className="font-mono text-[11px] text-[#7ee787] overflow-x-auto whitespace-pre-wrap">
                  {`make game GAME=${activeProject.slug}\nacme -f cbm -o games/${activeProject.slug}/${gameFileSlug}.prg -I engine -I games/${activeProject.slug} games/${activeProject.slug}/${mainAsmName}`}
                </pre>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
