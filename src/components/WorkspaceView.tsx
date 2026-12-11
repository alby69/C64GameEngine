import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Binary,
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCode,
  FolderOpen,
  HardDrive,
  Info,
  Layers,
  Redo2,
  RotateCcw,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  C64_PALETTE,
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
import { assembleProject, downloadBinaryFile } from '../utils/acmeAssembler';
import { EmulatorSnapshot } from '../utils/c64Emulator';
import { analyzeProjectAsm, downloadTextFile } from '../utils/c64Utils';
import { CharTile } from '../utils/charsetData';
import { buildD64DiskImage } from '../utils/d64Builder';
import {
  generateProjectFromManifest,
  inferLegoManifestFromProject,
  parseLegoManifest,
} from '../utils/legoCodegen';
import { validateManifest } from '../utils/manifestValidator';
import { translateAcmeError } from '../utils/acmeErrorTranslator';
import { generateCreditsText } from '../utils/c64AssetIR';
import { exportProjectArchiveJson, parseImportedProjectArchive } from '../utils/projectStorage';
import { AssetBrowserModal } from './AssetBrowserModal';
import { C64Monitor, LiveHardwareState } from './C64Monitor';
import {
  LegoCenterViewport,
  LegoInspectorPanel,
  LegoPaletteSidebar,
} from './LegoStudioPanels';

interface WorkspaceViewProps {
  projects: GameProject[];
  activeProjectId: string;
  activeCharset?: CharTile[];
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
  onSelectProject,
  onUpdateFileContent,
  onUpdateProject,
  onImportProject,
  onResetProject,
  onOpenWizard,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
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
  const [dumpRegion, setDumpRegion] = useState<'zp-engine' | 'zp-game' | 'engine-ram' | 'mux' | 'prg'>('zp-game');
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

  // Calcola snapshot live memoria 6502 combinando PRG compilato + stato monitor
  const liveMemoryRows = useMemo(() => {
    const hex2 = (v: number) => (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
    const hex4 = (v: number) => (v & 0xffff).toString(16).toUpperCase().padStart(4, '0');
    const scoreLoBcd = parseInt((hwState.score % 100).toString().padStart(2, '0'), 16) || 0;
    const scoreHiBcd = parseInt((Math.floor(hwState.score / 100) % 100).toString().padStart(2, '0'), 16) || 0;

    const readLiveByte = (addr: number): number => {
      if (realRamCopy && addr >= 0 && addr < realRamCopy.length) {
        return realRamCopy[addr];
      }
      if (activeProject.slug === 'frog') {
        const fu = Math.max(0, Math.min(11, Math.round((hwState.playerY - 8) / 16)));
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 3;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0023) return hwState.playerX & 0xff;
        if (addr === 0x0024) return (hwState.playerX >> 8) & 1;
        if (addr === 0x0025) return fu;
        if (addr === 0x0032) return hwState.lives & 0xff;
        if (addr === 0x0033) return hwState.wave & 0xff;
        if (addr === 0x003e) return scoreLoBcd;
        if (addr === 0x003f) return scoreHiBcd;
        if (addr === 0x0314) return (assembly.symbols['raster_lanes_irq'] ?? 0xea31) & 0xff;
        if (addr === 0x0315) return ((assembly.symbols['raster_lanes_irq'] ?? 0xea31) >> 8) & 0xff;
        if (addr === 0x0365) return 11;
        if (addr === 0x0367) return hwState.frame & 0xff;
        if (addr === 0x0368) return 0xc0;
        if (addr === 0x0369) return 0x30;
      }

      if (activeProject.slug === 'f1') {
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 5 : 6;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0022) return Math.max(0, (hwState.wave - 1) % 24);
        if (addr === 0x0023) return 3;
        if (addr === 0x0027) return Math.max(1, Math.min(22, hwState.lives));
        if (addr === 0x0029) return Math.max(10, Math.min(246, Math.round((hwState.playerX - 10) * 0.9)));
        if (addr === 0x002a) return Math.min(72, Math.floor(hwState.score / 5));
        if (addr === 0x002b) return hwState.bulletOn ? 120 : 200;
        if (addr === 0x036a) return 0;  // PAL
        if (addr === 0x036b) return 50; // 50 Hz
      }

      if (activeProject.slug === 'donkey-kong') {
        const dkScore0 = parseInt(String(Math.floor(hwState.score / 10000) % 100).padStart(2, '0'), 16) || 0;
        const dkScore1 = parseInt(String(Math.floor(hwState.score / 100) % 100).padStart(2, '0'), 16) || 0;
        const dkScore2 = parseInt(String(hwState.score % 100).padStart(2, '0'), 16) || 0;
        const dkBonusHi = parseInt(String(hwState.bulletY % 100).padStart(2, '0'), 16) || 0;
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 4;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0022) return hwState.lives & 0xff;
        if (addr === 0x0023) return hwState.wave & 0xff;
        if (addr === 0x0025) return dkScore0;
        if (addr === 0x0026) return dkScore1;
        if (addr === 0x0027) return dkScore2;
        if (addr === 0x002b) return dkBonusHi;
        if (addr === 0x0031) return hwState.bulletOn ? 1 : 0;
        if (addr === 0x0384) return 10;
        if (addr === 0x0385) return hwState.bulletX & 0xff;
        if (addr === 0x0388) return 1;
        if (addr === 0x0389) return 4;
        if (addr === 0x038a) return 0x40;
        if (addr === 0x038b) return 12;
        if (addr === 0x0390) return hwState.gameState === 'PLAYING' ? 1 : 0;
        if (addr === 0x0391) return hwState.playerX & 0xff;
        if (addr === 0x0392) return (hwState.playerX >> 8) & 1;
        if (addr === 0x0393) return hwState.playerY & 0xff;
        if (addr === 0x0398) return 1;
        if (addr === 0x03a2) return 0xff;
        if (addr === 0x03a3) return 0x80;
        if (addr === 0x03a4) return 10;
        if (addr === 0xc108) return hwState.gameState === 'TITLE' ? 4 : Math.min(24, 6 + hwState.bulletX);
      }

      if (addr === 0x0009) return hwState.playerX & 0xff;
      if (addr === 0x000a) return hwState.playerY & 0xff;
      if (addr === 0x001c) return (hwState.frame * 37 + 0x5a) & 0xff;
      if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 2;
      if (addr === 0x0021) return hwState.playerX & 0xff;
      if (addr === 0x0022) return hwState.playerY & 0xff;
      if (addr === 0x0024) return hwState.frame & 0xff;
      if (addr === 0x0025) return hwState.bulletOn ? 1 : 0;
      if (addr === 0x0026) return hwState.bulletX & 0xff;
      if (addr === 0x0027) return hwState.bulletY & 0xff;
      if (addr === 0x0033) return scoreLoBcd;
      if (addr === 0x0034) return scoreHiBcd;
      if (addr === 0x0035) return hwState.lives & 0xff;
      if (addr === 0x0036) return hwState.wave & 0xff;
      if (addr === 0x0304) return activeProject.textColor & 0x0f;
      if (addr === 0x0305) return activeProject.usesSprites ? (hwState.bulletOn ? 0x03 : 0x01) : 0x00;
      if (addr === 0x0306) return hwState.playerX & 0xff;
      if (addr === 0x0314) return (assembly.symbols['mux_irq_handler'] ?? 0xea31) & 0xff;
      if (addr === 0x0315) return ((assembly.symbols['mux_irq_handler'] ?? 0xea31) >> 8) & 0xff;
      if (addr === 0x033a) return hwState.rasterLine & 0xff;
      if (addr === 0x036a) return 0x00;
      if (addr === 0x036b) return 50;
      if (addr === 0xc000) return hwState.playerY & 0xff;
      if (addr === 0xc018) return hwState.playerX & 0xff;
      if (addr === 0xc108) return activeProject.id === 'asteroids' ? Math.min(24, 4 + hwState.wave * 2) : 0;
      if (addr === 0xc10d) return hwState.frame & 0xff;
      if (addr >= assembly.loadAddress && addr <= assembly.endAddress && assembly.prgBytes.length > 2) {
        return assembly.prgBytes[2 + (addr - assembly.loadAddress)] ?? 0;
      }
      return 0;
    };

    const spec =
      dumpRegion === 'zp-engine'
        ? { start: 0x0000, count: 32 }
        : dumpRegion === 'zp-game'
        ? { start: 0x0020, count: 48 }
        : dumpRegion === 'engine-ram'
        ? { start: 0x0300, count: 168 }
        : dumpRegion === 'mux'
        ? { start: activeProject.slug === 'frog' ? 0xc110 : 0xc000, count: 48 }
        : { start: assembly.loadAddress, count: 48 };

    const rows: { addr: string; bytes: string[]; ascii: string }[] = [];
    for (let off = 0; off < spec.count; off += 8) {
      const base = spec.start + off;
      const bytes: string[] = [];
      let ascii = '';
      for (let k = 0; k < 8; k++) {
        const b = readLiveByte(base + k);
        bytes.push(hex2(b));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      }
      rows.push({ addr: `$${hex4(base)}`, bytes, ascii });
    }
    return rows;
  }, [dumpRegion, hwState, activeProject, assembly, realRamCopy]);

  const livePc = useMemo(() => {
    if (realCpuSnap) {
      return realCpuSnap.pc.toString(16).toUpperCase().padStart(4, '0');
    }
    const loopAddr =
      assembly.symbols[`${activeProject.prefix}_main_loop`] ??
      assembly.symbols[`${activeProject.prefix}_entry`] ??
      0x0810;
    return ((loopAddr + (hwState.frame % 9)) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  }, [assembly.symbols, activeProject.prefix, hwState.frame, realCpuSnap]);

  const frameProfile = useMemo(() => {
    const baseCycles =
      activeProject.slug === 'f1'
        ? 8420
        : activeProject.slug === 'donkey-kong'
        ? 7980
        : activeProject.slug === 'asteroids'
        ? 7640
        : activeProject.slug === 'frog'
        ? 6380
        : activeProject.slug === 'space-invaders'
        ? 4920
        : 1280;
    const dynamicJitter = hwState.gameState === 'PLAYING' ? (hwState.frame % 7) * 64 + (hwState.bulletOn ? 320 : 0) : -baseCycles * 0.45;
    const usedCycles = Math.max(920, Math.round(baseCycles + dynamicJitter));
    const palBudget = 19656; // 63 cicli/linea * 312 linee PAL
    const pct = Math.min(99, Math.round((usedCycles / palBudget) * 100));
    return { usedCycles, palBudget, pct };
  }, [activeProject.slug, hwState.frame, hwState.gameState, hwState.bulletOn]);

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

          {/* Toggle Builder Lego (3 Pannelli) vs Codice ASM */}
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
              <button
                type="button"
                onClick={() => setShowAssetBrowser(true)}
                className="w-full py-1.5 px-2.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-medium text-[#7ee787] flex items-center justify-center gap-1.5 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Catalogo Asset ({draftManifest.assets?.length ?? 0})
              </button>
            </div>
          )}
        </div>

        {studioMode === 'lego' && draftManifest ? (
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
        ) : (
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
        )}
      </aside>

      {/* Center Pane: 3-Panel Lego Viewport OR Code Editor */}
      {!monitorExpanded && studioMode === 'lego' && (
        <section className="lg:col-span-5 xl:col-span-6 rounded-lg border border-[#2a3347] bg-[#111622] flex flex-col overflow-hidden">
          {draftManifest ? (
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
                  <code className="text-[#ffa657]">project.json</code>. Puoi convertirlo in un gioco modulare
                  Lego o creare un nuovo progetto dalla Galleria Template.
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
          )}
        </section>
      )}

      {!monitorExpanded && studioMode === 'code' && (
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
              value={activeFile.content || ''}
              onChange={(e) => onUpdateFileContent(activeProject.id, activeFile.id, e.target.value)}
              spellCheck={false}
              className="w-full h-full min-h-[560px] p-4 bg-[#0d1117] text-[#e6edf3] font-mono text-xs leading-6 resize-none focus:outline-none"
            />
          ) : (
            <pre className="p-4 text-xs leading-6 font-mono bg-[#0d1117] min-h-full overflow-x-auto">
              {(activeFile.content || '').split(/\r?\n/).map((line, i) => (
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
          onRealCpuStateChange={(snap, mem) => {
            setRealCpuSnap(snap);
            setRealRamCopy(mem.slice(0, 0x1000));
          }}
          expanded={monitorExpanded}
          onToggleExpand={() => setMonitorExpanded((v) => !v)}
        />

        {/* Sub-inspector tabs + Direct PRG Compiler */}
        <div className="border-t border-[#2a3347] pt-3 flex flex-col gap-3 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded bg-[#0d1117] border border-[#242c3d]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                <Binary className="w-3.5 h-3.5 text-[#7ee787] shrink-0" />
                <span>Compilatore Browser 6502</span>
              </div>
              <div className="text-[11px] font-mono text-[#8b949e] tabular-nums truncate mt-0.5">
                {assembly.ok
                  ? `$${assembly.loadAddress.toString(16).toUpperCase().padStart(4, '0')}–$${assembly.endAddress
                      .toString(16)
                      .toUpperCase()
                      .padStart(4, '0')} · ${assembly.sizeBytes} B · ${Object.keys(assembly.symbols).length} simboli`
                  : `${assembly.errors.length} errori di compilazione`}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!assembly.ok}
                onClick={() => downloadBinaryFile(`${gameFileSlug}.prg`, assembly.prgBytes)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2ea043] hover:bg-[#3fb950] disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Scarica .PRG
              </button>
              <button
                type="button"
                disabled={!assembly.ok}
                onClick={() => {
                  const d64 = buildD64DiskImage(activeProject.title, [
                    { name: gameFileSlug, prgBytes: assembly.prgBytes },
                  ]);
                  downloadBinaryFile(`${gameFileSlug}.d64`, d64);
                }}
                title="Esporta immagine disco Commodore 1541 a 35 tracce (.D64)"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] disabled:opacity-40 text-xs font-medium text-[#79c0ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5" />
                .D64
              </button>
              {assembly.ok && (
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${gameFileSlug}.symbols`, assembly.symbolsText)}
                  className="px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
                >
                  .symbols
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const archiveJson = exportProjectArchiveJson(activeProject, activeCharset);
                  downloadTextFile(`${gameFileSlug}.c64proj.json`, archiveJson);
                }}
                title="Esporta archivio completo progetto + charset in JSON (R0.7)"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
              >
                <Download className="w-3 h-3" />
                .json
              </button>
              <button
                type="button"
                onClick={() => {
                  if (manifestValidation && !manifestValidation.canExportPublic) {
                    setImportError(
                      'Esportazione pubblica CREDITS.txt bloccata: sono presenti asset con licenza "unknown" o non approvata (vedi ispettore ACME).'
                    );
                    setInspectorTab('build');
                    return;
                  }
                  const creditsTxt = generateCreditsText(
                    activeProject.title,
                    draftManifest?.assets ?? [],
                    draftManifest?.credits
                  );
                  downloadTextFile('CREDITS.txt', creditsTxt);
                }}
                title="Genera CREDITS.txt con attribuzioni e controllo licenze (R3.5)"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
              >
                CREDITS.txt
              </button>
              {onImportProject && (
                <>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const res = parseImportedProjectArchive(String(reader.result ?? ''));
                        if (res.ok && res.bundle) {
                          setImportError(null);
                          onImportProject(res.bundle.project, res.bundle.charset);
                        } else {
                          setImportError(res.error ?? 'Errore importazione archivio JSON');
                        }
                      };
                      reader.readAsText(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    title="Importa archivio progetto (.json)"
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    Importa
                  </button>
                </>
              )}
            </div>
            {importError && (
              <div className="w-full text-[11px] text-[#f85149] mt-1">{importError}</div>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
            {draftManifest && (
              <button
                type="button"
                onClick={() => setInspectorTab('lego')}
                className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 ${
                  inspectorTab === 'lego'
                    ? 'bg-[#232d42] text-white'
                    : 'text-[#8b949e] hover:text-white'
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
                inspectorTab === 'hardware'
                  ? 'bg-[#232d42] text-white'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              VIC-II
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('debugger')}
              className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'debugger'
                  ? 'bg-[#232d42] text-white'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              6502
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('build')}
              className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === 'build'
                  ? 'bg-[#232d42] text-white'
                  : 'text-[#8b949e] hover:text-white'
              }`}
            >
              ACME ({diagnostics.length + (manifestValidation?.issues.length ?? 0)})
            </button>
          </div>

          {inspectorTab === 'lego' && draftManifest && (
            <LegoInspectorPanel
              manifest={draftManifest}
              selectedComp={
                draftManifest.components.find((c) => c.id === selectedCompId) ?? null
              }
              onUpdateComp={handleUpdateComp}
              onDeleteComp={handleDeleteComp}
              onUpdateScreen={handleUpdateScreen}
            />
          )}

          {inspectorTab === 'hardware' && (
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
          )}

          {inspectorTab === 'debugger' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-5 gap-1.5 font-mono tabular-nums">
                {[
                  { reg: 'PC', val: `$${livePc}`, cls: 'text-[#ffa657]' },
                  { reg: 'A', val: `$${((realCpuSnap ? realCpuSnap.a : hwState.playerX) & 0xff).toString(16).toUpperCase().padStart(2, '0')}`, cls: 'text-[#79c0ff]' },
                  { reg: 'X', val: `$${((realCpuSnap ? realCpuSnap.x : hwState.frame) & 0xff).toString(16).toUpperCase().padStart(2, '0')}`, cls: 'text-[#7ee787]' },
                  { reg: 'Y', val: `$${((realCpuSnap ? realCpuSnap.y : hwState.playerY) & 0xff).toString(16).toUpperCase().padStart(2, '0')}`, cls: 'text-[#d2a8ff]' },
                  { reg: 'SP', val: `$${(realCpuSnap ? realCpuSnap.sp : 0xfd).toString(16).toUpperCase().padStart(2, '0')}`, cls: 'text-[#e6edf3]' },
                ].map((r) => (
                  <div key={r.reg} className="p-1.5 rounded bg-[#0d1117] border border-[#242c3d] text-center">
                    <div className="text-[10px] text-[#8b949e]">{r.reg}</div>
                    <div className={`text-xs font-semibold ${r.cls}`}>{r.val}</div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] tabular-nums">
                <span className="text-[#8b949e] flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-[#7ee787]" /> Flags NV-BDIZC {realCpuSnap ? '(CPU Reale)' : ''}
                </span>
                <span className="text-[#e6edf3]">
                  {realCpuSnap
                    ? [7, 6, 5, 4, 3, 2, 1, 0].map((b) => (realCpuSnap.p >> b) & 1).join(' ')
                    : hwState.gameState === 'TITLE'
                    ? '0 0 1 0 0 1 1 0'
                    : '0 0 1 0 0 0 0 1'}
                </span>
              </div>

              {/* Profiler Cicli CPU 6502 (Budget PAL 19.656 cicli/frame) */}
              <div className="p-2.5 rounded bg-[#0d1117] border border-[#242c3d] space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-[#8b949e]">Profiler CPU / Frame (PAL 50Hz)</span>
                  <span className="text-[#7ee787]">
                    {frameProfile.usedCycles} / {frameProfile.palBudget} cyc ({frameProfile.pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-[#161b26] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      frameProfile.pct > 75 ? 'bg-[#d29922]' : 'bg-[#2ea043]'
                    }`}
                    style={{ width: `${frameProfile.pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[#8b949e] tabular-nums">
                  <span>$036A PAL · 50Hz</span>
                  <span>
                    $D01E:{hwState.bulletOn ? '$03' : '$00'} · $D01F:$00
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#8b949e] font-medium">Dump Memoria:</span>
                <select
                  value={dumpRegion}
                  onChange={(e) => setDumpRegion(e.target.value as typeof dumpRegion)}
                  aria-label="Regione dump memoria 6502"
                  className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-[11px] font-mono text-white"
                >
                  <option value="zp-game">Zero Page Gioco ($0020–$004F)</option>
                  <option value="zp-engine">Zero Page Engine ($0000–$001F)</option>
                  <option value="engine-ram">Variabili Engine ($0300–$03A7)</option>
                  <option value="mux">
                    {activeProject.slug === 'frog' ? 'Raster Lanes ($C110–$C13F)' : 'Multiplexer IRQ ($C000–$C02F)'}
                  </option>
                  <option value="prg">Codice .PRG ($0801+)</option>
                </select>
              </div>

              <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[10.5px] leading-5 overflow-x-auto max-h-40 tabular-nums">
                {liveMemoryRows.map((row) => (
                  <div key={row.addr} className="flex items-center gap-2 whitespace-nowrap">
                    <span className="text-[#d2a8ff]">{row.addr}</span>
                    <span className="text-[#c9d1d9]">{row.bytes.join(' ')}</span>
                    <span className="text-[#6e7681] ml-auto">{row.ascii}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {inspectorTab === 'build' && (
            <div className="space-y-3 text-xs">
              {manifestValidation && (
                <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[#8b949e]">Validatore Manifest v2</span>
                  <span className={manifestValidation.valid ? 'text-[#7ee787]' : 'text-[#f85149]'}>
                    ZP {manifestValidation.zpUsedBytes}/{manifestValidation.zpBudgetBytes}B ·{' '}
                    {manifestValidation.estimatedSprites}/8 SPR
                  </span>
                </div>
              )}
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {manifestValidation?.issues.map((issue, idx) => (
                  <div
                    key={`val-${idx}`}
                    className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex items-start gap-2"
                  >
                    {issue.severity === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-[#f85149] shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#d29922] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-[#79c0ff]">{issue.code}</div>
                      <div className="text-[#c9d1d9] mt-0.5">{issue.message}</div>
                    </div>
                  </div>
                ))}
                {!assembly.ok &&
                  assembly.errors.slice(0, 4).map((err, idx) => {
                    const human = translateAcmeError(err);
                    return (
                      <div
                        key={`asm-err-${idx}`}
                        className="p-2 rounded bg-[#0d1117] border border-[#f85149]/50 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 text-[#f85149] shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-mono text-[11px] text-[#ffa657]">
                            {err.file}:{err.line}
                          </div>
                          <div className="text-white font-medium">{human.summary}</div>
                          <div className="text-[11px] text-[#8b949e]">{human.hint}</div>
                          <div className="font-mono text-[10px] text-[#6e7681]">{err.message}</div>
                        </div>
                      </div>
                    );
                  })}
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
                  {`make test GAME=${activeProject.slug}\nacme -f cbm -o games/${activeProject.slug}/${gameFileSlug}.prg -I engine -I games/${activeProject.slug} games/${activeProject.slug}/${mainAsmName}`}
                </pre>
              </div>
            </div>
          )}
        </div>
      </aside>

      {showAssetBrowser && draftManifest && (
        <AssetBrowserModal
          existingAssetIds={(draftManifest.assets ?? []).map((a) => a.id)}
          onInsertAsset={(asset) => {
            const next = cloneLegoManifest(draftManifest);
            next.assets = [...(next.assets ?? []), asset];
            commitManifest(next);
          }}
          onClose={() => setShowAssetBrowser(false)}
        />
      )}
    </div>
  );
};
