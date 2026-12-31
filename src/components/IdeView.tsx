import {
  Check,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Monitor,
  Play,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChangeEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { RepoFile } from '../data/repoFiles';
import { getC64LibPythonSources } from '../lib/c64libPyBundle';
import {
  CompileResult,
  PyodideLoadPhase,
  PythonExecutionMode,
  checkServerPythonHealth,
  compilePythonHybrid,
} from '../lib/hybridPythonRunner';
import { IDE_TEMPLATES } from '../lib/ideTemplates';

export interface IdeTarget {
  path: string;
  code: string;
  nonce: number;
}

interface IdeViewProps {
  files: RepoFile[];
  incomingTarget?: IdeTarget | null;
  onSaveFileToRepo: (path: string, content: string, description?: string) => void;
  onRunInMonitor?: (name: string, prgBytes: Uint8Array) => void;
}

type OutputTab = 'asm' | 'hex' | 'artifacts' | 'console';

const STORAGE_EXEC_MODE_KEY = 'c64lib_ide_exec_mode_v1';

function loadExecMode(): PythonExecutionMode {
  try {
    const val = localStorage.getItem(STORAGE_EXEC_MODE_KEY);
    if (val === 'auto' || val === 'server' || val === 'pyodide') return val;
  } catch {
    // Ignora errori storage
  }
  return 'auto';
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function downloadBase64File(name: string, b64: string, mime = 'application/octet-stream') {
  const bytes = base64ToBytes(b64);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadTextFile(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function formatPrgHexDump(bytes: Uint8Array): { dump: string; loadAddr: string; hasSysStub: boolean } {
  if (bytes.length < 2) {
    return { dump: 'File PRG vuoto o troppo corto.', loadAddr: '$0000', hasSysStub: false };
  }
  const loadWord = bytes[0] | (bytes[1] << 8);
  const loadAddr = '$' + loadWord.toString(16).toUpperCase().padStart(4, '0');
  const ascii = Array.from(bytes.slice(2, Math.min(bytes.length, 32)))
    .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.'))
    .join('');
  const hasSysStub = loadWord === 0x0801 && ascii.includes('2061');

  const lines: string[] = [];
  const maxRows = Math.min(Math.ceil((bytes.length - 2) / 16), 96);
  lines.push(`LOAD ADDR: ${loadAddr}  (2 byte header)  |  BODY: ${bytes.length - 2} byte`);
  lines.push('');

  for (let r = 0; r < maxRows; r++) {
    const offset = 2 + r * 16;
    const addr = (loadWord + r * 16) & 0xffff;
    const addrStr = '$' + addr.toString(16).toUpperCase().padStart(4, '0');
    const slice = bytes.slice(offset, Math.min(offset + 16, bytes.length));
    const hexPart = Array.from(slice)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascPart = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${addrStr}:  ${hexPart}  |${ascPart}|`);
  }
  if (bytes.length - 2 > maxRows * 16) {
    lines.push(`... (${bytes.length - 2 - maxRows * 16} byte aggiuntivi troncati nell'anteprima)`);
  }

  return { dump: lines.join('\n'), loadAddr, hasSysStub };
}

function formatBytesSize(size: number): string {
  if (size < 1024) return `${size} B`;
  return `${(size / 1024).toFixed(1)} KB`;
}

export function IdeView({ files, incomingTarget, onSaveFileToRepo, onRunInMonitor }: IdeViewProps) {
  const [activePath, setActivePath] = useState<string>('examples/' + IDE_TEMPLATES[0].filename);
  const [code, setCode] = useState<string>(IDE_TEMPLATES[0].code);
  const [savedCode, setSavedCode] = useState<string>(IDE_TEMPLATES[0].code);
  const [compiling, setCompiling] = useState(false);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [outputTab, setOutputTab] = useState<OutputTab>('asm');
  const [selectedAsmName, setSelectedAsmName] = useState<string>('');
  const [copiedAsm, setCopiedAsm] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showLibFiles, setShowLibFiles] = useState(false);
  const [cursorLine, setCursorLine] = useState(1);
  const [execMode, setExecMode] = useState<PythonExecutionMode>(loadExecMode);
  const [pyodidePhase, setPyodidePhase] = useState<PyodideLoadPhase>('idle');
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [runtimeInfo, setRuntimeInfo] = useState<string>('');
  const [mobilePane, setMobilePane] = useState<'explorer' | 'editor' | 'output'>('editor');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const c64libSources = useMemo(() => getC64LibPythonSources(), []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_EXEC_MODE_KEY, execMode);
    } catch {
      // Ignora errori storage
    }
  }, [execMode]);

  useEffect(() => {
    let active = true;
    checkServerPythonHealth().then((health) => {
      if (!active) return;
      if (health.online) {
        setServerStatus('online');
        setRuntimeInfo(`Python ${health.pythonVersion ?? ''} · c64lib v${health.c64libVersion ?? '0.4.0'}`);
      } else {
        setServerStatus('offline');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!incomingTarget) return;
    setActivePath(incomingTarget.path);
    setCode(incomingTarget.code);
    setSavedCode(incomingTarget.code);
    setMobilePane('editor');
  }, [incomingTarget]);

  const exampleFiles = useMemo(
    () => files.filter((f) => f.path.startsWith('examples/') && f.path.endsWith('.py')),
    [files]
  );

  const libFiles = useMemo(
    () => files.filter((f) => f.path.startsWith('src/c64lib/') && f.path.endsWith('.py')),
    [files]
  );

  const asmArtifacts = useMemo(
    () => result?.artifacts.filter((a) => a.kind === 'asm') ?? [],
    [result]
  );

  const prgArtifact = useMemo(
    () => result?.artifacts.find((a) => a.kind === 'prg') ?? null,
    [result]
  );

  const activeAsm = useMemo(() => {
    if (asmArtifacts.length === 0) return null;
    return asmArtifacts.find((a) => a.name === selectedAsmName) ?? asmArtifacts[0];
  }, [asmArtifacts, selectedAsmName]);

  const hexInfo = useMemo(() => {
    if (!prgArtifact) return null;
    return formatPrgHexDump(base64ToBytes(prgArtifact.base64));
  }, [prgArtifact]);

  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const isDirty = code !== savedCode;

  const openRepoFile = (file: RepoFile) => {
    setActivePath(file.path);
    setCode(file.content);
    setSavedCode(file.content);
    setMobilePane('editor');
  };

  const applyTemplate = (templateId: string) => {
    const tpl = IDE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setActivePath(`examples/${tpl.filename}`);
    setCode(tpl.code);
    setSavedCode(tpl.code);
    setMobilePane('editor');
  };

  const handleNewFile = () => {
    const idx = exampleFiles.length + 1;
    const path = `examples/script_${String(idx).padStart(2, '0')}.py`;
    const boilerplate = `"""Nuovo script c64lib."""

from c64lib import C64Game, Simple6502Assembler

game = C64Game("NuovoGioco")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

with game.main_loop():
    pass

Simple6502Assembler(game.builder).compile_to_prg("dist/nuovo.prg")
print("Compilazione completata.")
`;
    setActivePath(path);
    setCode(boilerplate);
    setSavedCode('');
    setMobilePane('editor');
  };

  const handleImportDiskFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const cleanName = file.name.endsWith('.py') ? file.name : `${file.name}.py`;
      setActivePath(`examples/${cleanName}`);
      setCode(content);
      setSavedCode('');
      setMobilePane('editor');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleSaveToRepo = () => {
    const targetPath = activePath.startsWith('src/') ? `examples/${activePath.split('/').pop()}` : activePath;
    onSaveFileToRepo(targetPath, code, 'Script modificato o creato in c64lib Studio IDE.');
    setActivePath(targetPath);
    setSavedCode(code);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleCompile = async () => {
    if (compiling) return;
    setCompiling(true);
    setMobilePane('output');
    const filename = activePath.split('/').pop() || 'main.py';

    try {
      const data = await compilePythonHybrid({
        mode: execMode,
        filename,
        code,
        serverOnline: serverStatus === 'online',
        c64libFiles: c64libSources,
        onPhase: (phase) => setPyodidePhase(phase),
        onServerFallback: () => setServerStatus('offline'),
      });
      setResult(data);
      if (data.ok && data.artifacts.length > 0) {
        const firstAsm = data.artifacts.find((a) => a.kind === 'asm');
        if (firstAsm) {
          setSelectedAsmName(firstAsm.name);
          setOutputTab('asm');
        } else if (data.artifacts.some((a) => a.kind === 'prg')) {
          setOutputTab('hex');
        } else {
          setOutputTab('artifacts');
        }
      } else {
        setOutputTab('console');
      }
    } finally {
      setCompiling(false);
    }
  };

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleCompile();
      return;
    }
    if (e.key === 'F5') {
      e.preventDefault();
      handleCompile();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSaveToRepo();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      setCode(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      });
    }
  };

  const updateCursorLine = () => {
    if (!textareaRef.current) return;
    const pos = textareaRef.current.selectionStart;
    const line = code.slice(0, pos).split('\n').length;
    setCursorLine(line);
  };

  const handleEditorScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleCopyAsm = async () => {
    if (!activeAsm?.text) return;
    await navigator.clipboard.writeText(activeAsm.text);
    setCopiedAsm(true);
    setTimeout(() => setCopiedAsm(false), 1500);
  };

  return (
    <div className="space-y-4">
      {/* Compact studio toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink">IDE Python → 6502</h1>
            <span className="text-xs text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-ink truncate">
              {activePath}
              {isDirty ? ' *' : ''}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            {compiling && pyodidePhase === 'loading-pyodide'
              ? 'Caricamento runtime Pyodide WebAssembly nel browser...'
              : compiling && pyodidePhase === 'mounting-lib'
                ? 'Montaggio 29 moduli c64lib in MEMFS...'
                : execMode === 'pyodide'
                  ? `Pyodide WASM (Browser · ${Object.keys(c64libSources).length} moduli c64lib) · Ctrl+Invio o F5`
                  : serverStatus === 'online'
                    ? `${runtimeInfo} · Ibrido Server/Pyodide · Ctrl+Invio o F5`
                    : serverStatus === 'checking'
                      ? 'Verifica runtime Python · fallback Pyodide WASM pronto...'
                      : `Pyodide WASM (Modalita statica/offline · ${Object.keys(c64libSources).length} moduli c64lib)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Motore esecuzione Python"
            className="flex items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5 text-xs"
          >
            {(
              [
                ['auto', 'Auto'],
                ['server', 'Server'],
                ['pyodide', 'Pyodide'],
              ] as [PythonExecutionMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setExecMode(m)}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  execMode === m
                    ? 'bg-cobalt text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Scegli template iniziale"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) applyTemplate(e.target.value);
              e.target.value = '';
            }}
            className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs font-medium text-ink focus:border-cobalt focus:outline-none cursor-pointer"
          >
            <option value="" disabled>
              Template rapidi
            </option>
            {IDE_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".py,.txt"
            onChange={handleImportDiskFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Importa .py
          </button>

          <button
            type="button"
            onClick={handleSaveToRepo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Salvato' : 'Salva nel repo'}
          </button>

          <button
            type="button"
            onClick={handleCompile}
            disabled={compiling}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-cobalt-hover disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {compiling ? 'Compilazione...' : 'Compila PRG'}
          </button>
        </div>
      </div>

      {/* Mobile pane switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface-muted p-1 lg:hidden">
        {(
          [
            ['explorer', 'File'],
            ['editor', 'Editor'],
            ['output', 'Output'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobilePane(id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              mobilePane === id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 3-pane desktop workbench */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch min-h-[600px]">
        {/* Left: File explorer */}
        <aside
          className={`lg:col-span-2 flex flex-col rounded-xl border border-line bg-surface overflow-hidden ${
            mobilePane === 'explorer' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="text-xs font-semibold text-ink">Esplora</span>
            <button
              type="button"
              onClick={handleNewFile}
              title="Nuovo script Python"
              className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="studio-scroll flex-1 overflow-y-auto p-2 space-y-3 text-xs">
            <div>
              <p className="px-2 pb-1 text-[11px] font-medium text-ink-muted">Template IDE</p>
              <div className="space-y-0.5">
                {IDE_TEMPLATES.map((tpl) => {
                  const tplPath = `examples/${tpl.filename}`;
                  const active = activePath === tplPath;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left font-mono text-[11px] cursor-pointer ${
                        active
                          ? 'bg-cobalt-soft text-cobalt font-medium'
                          : 'text-ink-muted hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tpl.filename}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="px-2 pb-1 text-[11px] font-medium text-ink-muted">examples/</p>
              <div className="space-y-0.5">
                {exampleFiles.map((f) => {
                  const active = activePath === f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => openRepoFile(f)}
                      className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left font-mono text-[11px] cursor-pointer ${
                        active
                          ? 'bg-cobalt-soft text-cobalt font-medium'
                          : 'text-ink-muted hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{f.path.replace('examples/', '')}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowLibFiles((v) => !v)}
                className="flex w-full items-center justify-between px-2 pb-1 text-[11px] font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <FolderOpen className="h-3 w-3" />
                  src/c64lib/
                </span>
                <span className="tabular-nums">{showLibFiles ? '−' : libFiles.length}</span>
              </button>
              {showLibFiles && (
                <div className="space-y-0.5">
                  {libFiles.map((f) => {
                    const active = activePath === f.path;
                    return (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => openRepoFile(f)}
                        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left font-mono text-[10px] cursor-pointer ${
                          active
                            ? 'bg-cobalt-soft text-cobalt font-medium'
                            : 'text-ink-muted hover:bg-canvas hover:text-ink'
                        }`}
                      >
                        <span className="truncate">{f.path.replace('src/c64lib/', '')}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Center: Code editor */}
        <section
          className={`lg:col-span-5 flex flex-col rounded-xl border border-line bg-code-bg overflow-hidden ${
            mobilePane === 'editor' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-slate-300">
            <span className="font-mono truncate">{activePath.split('/').pop()}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadTextFile(activePath.split('/').pop() || 'main.py', code)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                title="Scarica sorgente Python"
              >
                <Download className="h-3 w-3" />
                .py
              </button>
              <button
                type="button"
                onClick={() => {
                  setCode('');
                  setCursorLine(1);
                }}
                className="inline-flex items-center rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                title="Svuota editor"
                aria-label="Svuota editor"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="relative flex flex-1 min-h-[460px] max-h-[600px] overflow-hidden">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-11 shrink-0 select-none overflow-hidden border-r border-white/10 bg-black/20 py-3 pr-2.5 text-right font-mono text-[12px] leading-6 text-slate-500 tabular-nums"
            >
              {Array.from({ length: Math.max(lineCount, 1) }, (_, idx) => (
                <div
                  key={idx}
                  className={idx + 1 === cursorLine ? 'text-slate-200 font-medium' : undefined}
                >
                  {idx + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={handleEditorKeyDown}
              onKeyUp={updateCursorLine}
              onClick={updateCursorLine}
              onScroll={handleEditorScroll}
              spellCheck={false}
              aria-label="Editor codice Python c64lib"
              className="studio-scroll flex-1 resize-none bg-transparent p-3 font-mono text-[12px] leading-6 text-code-ink focus:outline-none whitespace-pre overflow-auto"
            />
          </div>

          <div className="flex items-center justify-between border-t border-white/10 px-4 py-2 font-mono text-[11px] text-slate-400 tabular-nums">
            <span>
              Riga {cursorLine} / {lineCount}
            </span>
            <span>Tab = 4 spazi · {code.length} caratteri</span>
          </div>
        </section>

        {/* Right: Output inspector */}
        <section
          className={`lg:col-span-5 flex flex-col rounded-xl border border-line bg-surface overflow-hidden ${
            mobilePane === 'output' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2 gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1 overflow-x-auto">
              {(
                [
                  ['asm', `Assembly${asmArtifacts.length ? ` (${asmArtifacts.length})` : ''}`],
                  ['hex', 'PRG Hex'],
                  ['artifacts', `Artefatti${result?.artifacts.length ? ` (${result.artifacts.length})` : ''}`],
                  ['console', 'Console'],
                ] as [OutputTab, string][]
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOutputTab(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    outputTab === tab
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {result && (
              <span
                className={`font-mono text-[11px] tabular-nums shrink-0 ${
                  result.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {result.ok ? `OK · ${result.durationMs}ms` : `ERR · ${result.exitCode}`}
              </span>
            )}
          </div>

          <div className="flex-1 flex flex-col min-h-[460px] max-h-[600px] overflow-hidden">
            {outputTab === 'asm' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {activeAsm ? (
                  <>
                    <div className="flex items-center justify-between gap-2 border-b border-line bg-canvas px-3 py-2">
                      <select
                        aria-label="Seleziona file assembly generato"
                        value={activeAsm.name}
                        onChange={(e) => setSelectedAsmName(e.target.value)}
                        className="rounded-md border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink focus:outline-none"
                      >
                        {asmArtifacts.map((a) => (
                          <option key={a.relativePath} value={a.name}>
                            {a.name} ({formatBytesSize(a.size)})
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyAsm}
                          className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
                        >
                          {copiedAsm ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedAsm ? 'Copiato' : 'Copia'}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile(activeAsm.name, activeAsm.text ?? '')}
                          className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Scarica
                        </button>
                      </div>
                    </div>
                    <pre className="studio-scroll flex-1 overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
                      <code>{activeAsm.text}</code>
                    </pre>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-ink">Nessun assembly generato</p>
                    <p className="text-xs text-ink-muted max-w-xs">
                      Premi <span className="font-mono text-ink">Compila PRG</span> (o{' '}
                      <span className="font-mono text-ink">F5</span>) per eseguire lo script Python
                      e ispezionare il sorgente MOS 6502 prodotto.
                    </p>
                  </div>
                )}
              </div>
            )}

            {outputTab === 'hex' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {prgArtifact && hexInfo ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-3 py-2 text-[11px]">
                      <span className="font-mono text-ink tabular-nums">
                        {prgArtifact.name} · {prgArtifact.size} byte · {hexInfo.loadAddr}
                        {hexInfo.hasSysStub ? ' · SYS 2061 OK' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onRunInMonitor && (
                          <button
                            type="button"
                            onClick={() =>
                              onRunInMonitor(prgArtifact.name, base64ToBytes(prgArtifact.base64))
                            }
                            className="inline-flex items-center gap-1 rounded border border-cobalt bg-cobalt-soft px-2.5 py-1 text-[11px] font-medium text-cobalt hover:bg-cobalt hover:text-white cursor-pointer whitespace-nowrap"
                          >
                            <Monitor className="h-3 w-3" />
                            Esegui nel Monitor 6502
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadBase64File(prgArtifact.name, prgArtifact.base64)}
                          className="inline-flex items-center gap-1 rounded bg-cobalt px-2.5 py-1 text-[11px] font-medium text-white hover:bg-cobalt-hover cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Scarica .prg
                        </button>
                      </div>
                    </div>
                    <pre className="studio-scroll flex-1 overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
                      <code>{hexInfo.dump}</code>
                    </pre>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-ink">Nessun file .prg disponibile</p>
                    <p className="text-xs text-ink-muted max-w-xs">
                      Compila uno script che invochi{' '}
                      <code className="font-mono text-ink">Simple6502Assembler.compile_to_prg()</code>{' '}
                      per visualizzare l&apos;hexdump da <code className="font-mono text-ink">$0801</code>.
                    </p>
                  </div>
                )}
              </div>
            )}

            {outputTab === 'artifacts' && (
              <div className="studio-scroll flex-1 overflow-auto p-4">
                {result && result.artifacts.length > 0 ? (
                  <div className="divide-y divide-line rounded-lg border border-line">
                    {result.artifacts.map((art) => (
                      <div
                        key={art.relativePath}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-medium text-ink truncate">{art.name}</p>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            {art.relativePath} · {art.kind.toUpperCase()} · {formatBytesSize(art.size)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {art.kind === 'prg' && onRunInMonitor && (
                            <button
                              type="button"
                              onClick={() => onRunInMonitor(art.name, base64ToBytes(art.base64))}
                              className="inline-flex items-center gap-1 rounded-md border border-cobalt bg-cobalt-soft px-2.5 py-1.5 text-xs font-medium text-cobalt hover:bg-cobalt hover:text-white cursor-pointer"
                            >
                              <Monitor className="h-3.5 w-3.5" />
                              Monitor
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadBase64File(art.name, art.base64)}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Scarica
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-8 text-center space-y-2">
                    <p className="text-sm font-medium text-ink">Nessun artefatto generato</p>
                    <p className="text-xs text-ink-muted max-w-xs">
                      I file <code className="font-mono text-ink">.prg</code>,{' '}
                      <code className="font-mono text-ink">.crt</code>,{' '}
                      <code className="font-mono text-ink">.d64</code> e{' '}
                      <code className="font-mono text-ink">.asm</code> scritti in{' '}
                      <code className="font-mono text-ink">dist/</code> compariranno qui pronti al download.
                    </p>
                  </div>
                )}
              </div>
            )}

            {outputTab === 'console' && (
              <div className="studio-scroll flex-1 overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 space-y-4">
                {!result ? (
                  <p className="text-slate-400">
                    Pronto. Premi Compila PRG (F5 / Ctrl+Invio) per eseguire lo script con c64lib.
                  </p>
                ) : (
                  <>
                    <div className="text-slate-400 border-b border-white/10 pb-2 tabular-nums">
                      $ python3 {result.filename} · {result.engine === 'pyodide' ? 'Pyodide WASM' : 'Server nativo'} · exit {result.exitCode} · {result.durationMs} ms
                    </div>
                    {result.stdout && (
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                          stdout
                        </p>
                        <pre className="whitespace-pre-wrap text-emerald-300">{result.stdout}</pre>
                      </div>
                    )}
                    {result.stderr && (
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                          stderr
                        </p>
                        <pre className="whitespace-pre-wrap text-rose-300">{result.stderr}</pre>
                      </div>
                    )}
                    {!result.stdout && !result.stderr && (
                      <p className="text-slate-400">Nessun output testuale prodotto.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
