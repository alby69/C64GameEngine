import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Download,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  StepForward,
  Upload,
} from 'lucide-react';
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { C64_PALETTE, GameProject } from '../core/c64Types';
import { BUILTIN_GAMES, ENGINE_FILES } from '../data/engineGamesCatalog';
import { AssemblyResult, assembleProject, downloadBinaryFile } from '../utils/acmeAssembler';
import { translateAcmeError } from '../utils/acmeErrorTranslator';
import {
  C64Emulator,
  C64InputState,
  EmulatorSnapshot,
  HardwareSpriteInfo,
  parseBasicSysEntry,
} from '../utils/c64Emulator';

export interface MonitorPrgTarget {
  name: string;
  bytes: Uint8Array;
  nonce: number;
  sourceLabel?: string;
}

interface C64MonitorViewProps {
  incomingPrg?: MonitorPrgTarget | null;
  onNavigateToIde?: () => void;
}

type PhosphorMode = 'rgb' | 'green' | 'amber';
type SourceMode = 'builtin' | 'external';

const SCREEN_W = 360;
const SCREEN_H = 240;

const FLAG_BITS: { mask: number; label: string }[] = [
  { mask: 0x80, label: 'N' },
  { mask: 0x40, label: 'V' },
  { mask: 0x20, label: '-' },
  { mask: 0x10, label: 'B' },
  { mask: 0x08, label: 'D' },
  { mask: 0x04, label: 'I' },
  { mask: 0x02, label: 'Z' },
  { mask: 0x01, label: 'C' },
];

function hex2(v: number): string {
  return '$' + (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

function hex4(v: number): string {
  return '$' + (v & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

function applyPhosphor(buf: Uint8ClampedArray, mode: PhosphorMode): void {
  if (mode === 'rgb') return;
  for (let i = 0; i < buf.length; i += 4) {
    const lum = Math.round(0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2]);
    if (mode === 'green') {
      buf[i] = Math.round(lum * 0.16);
      buf[i + 1] = Math.min(255, Math.round(lum * 1.08));
      buf[i + 2] = Math.round(lum * 0.24);
    } else {
      buf[i] = Math.min(255, Math.round(lum * 1.1));
      buf[i + 1] = Math.round(lum * 0.72);
      buf[i + 2] = Math.round(lum * 0.14);
    }
  }
}

export function C64MonitorView({ incomingPrg, onNavigateToIde }: C64MonitorViewProps) {
  const [sourceMode, setSourceMode] = useState<SourceMode>('builtin');
  const [selectedSlug, setSelectedSlug] = useState<string>(BUILTIN_GAMES[0].slug);
  const [externalPrg, setExternalPrg] = useState<MonitorPrgTarget | null>(null);
  const [running, setRunning] = useState<boolean>(true);
  const [scanlines, setScanlines] = useState<boolean>(true);
  const [phosphor, setPhosphor] = useState<PhosphorMode>('rgb');
  const [showSpriteBoxes, setShowSpriteBoxes] = useState<boolean>(false);
  const [captureKeyboard, setCaptureKeyboard] = useState<boolean>(true);
  const [rightTab, setRightTab] = useState<'cpu' | 'sprites' | 'build'>('cpu');

  const [snapshot, setSnapshot] = useState<EmulatorSnapshot | null>(null);
  const [sprites, setSprites] = useState<HardwareSpriteInfo[]>([]);
  const [assembly, setAssembly] = useState<AssemblyResult | null>(null);
  const [activePrgInfo, setActivePrgInfo] = useState<{
    name: string;
    size: number;
    loadAddr: number;
    entryAddr: number;
    sourceLabel: string;
  } | null>(null);

  const emuRef = useRef<C64Emulator>(new C64Emulator());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prgFileInputRef = useRef<HTMLInputElement | null>(null);
  const activePrgBytesRef = useRef<Uint8Array | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const padRef = useRef({ left: false, right: false, up: false, down: false, fire: false });
  const [padUi, setPadUi] = useState(padRef.current);

  const selectedProject: GameProject = useMemo(
    () => BUILTIN_GAMES.find((g) => g.slug === selectedSlug) ?? BUILTIN_GAMES[0],
    [selectedSlug]
  );

  const syncInputToEmu = useCallback(() => {
    const next: C64InputState = {
      ...padRef.current,
      keys: new Set(keysRef.current),
    };
    emuRef.current.setInputState(next);
  }, []);

  const renderCanvasAndState = useCallback(() => {
    const emu = emuRef.current;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(SCREEN_W, SCREEN_H);
        emu.renderFrameToBuffer(img.data);
        applyPhosphor(img.data, phosphor);
        ctx.putImageData(img, 0, 0);
      }
    }
    setSnapshot(emu.getSnapshot());
    setSprites(emu.getHardwareSprites());
  }, [phosphor]);

  const bootBytes = useCallback(
    (bytes: Uint8Array, name: string, sourceLabel: string) => {
      activePrgBytesRef.current = bytes;
      const loadAddr = bytes.length >= 2 ? bytes[0] | (bytes[1] << 8) : 0x0801;
      const entryAddr = parseBasicSysEntry(bytes);
      emuRef.current.loadPrg(bytes);
      // Esegue un frame di inizializzazione cosi il primo render mostra gia lo schermo reale
      emuRef.current.runFrame();
      setActivePrgInfo({
        name,
        size: bytes.length,
        loadAddr,
        entryAddr,
        sourceLabel,
      });
      renderCanvasAndState();
    },
    [renderCanvasAndState]
  );

  // Caricamento PRG esterno passato dall'IDE Python
  useEffect(() => {
    if (!incomingPrg || incomingPrg.bytes.length < 3) return;
    setExternalPrg(incomingPrg);
    setSourceMode('external');
    setAssembly(null);
    setRunning(true);
    bootBytes(
      incomingPrg.bytes,
      incomingPrg.name,
      incomingPrg.sourceLabel ?? 'Compilato da IDE Python (c64lib)'
    );
  }, [incomingPrg, bootBytes]);

  // Assemblaggio e avvio reale del gioco selezionato quando si e in modalita 'builtin'
  useEffect(() => {
    if (sourceMode !== 'builtin') return;
    const res = assembleProject(selectedProject, ENGINE_FILES);
    setAssembly(res);
    if (res.ok && res.prgBytes.length >= 3) {
      bootBytes(
        res.prgBytes,
        `${selectedProject.slug}.prg`,
        `ACME Browser · games/${selectedProject.slug}`
      );
      setRunning(true);
    } else {
      activePrgBytesRef.current = null;
      setRunning(false);
      setActivePrgInfo(null);
      emuRef.current.reset();
      renderCanvasAndState();
    }
  }, [sourceMode, selectedProject, bootBytes, renderCanvasAndState]);

  // Loop PAL 50 FPS reale su C64Emulator
  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let lastTick = performance.now();
    const FRAME_MS = 1000 / 50;

    const tick = (now: number) => {
      if (now - lastTick >= FRAME_MS) {
        lastTick = now - ((now - lastTick) % FRAME_MS);
        const emu = emuRef.current;
        if (!emu.halted) {
          emu.runFrame();
        }
        renderCanvasAndState();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, renderCanvasAndState]);

  // Ridipinge subito quando cambia solo la modalita fosforo
  useEffect(() => {
    renderCanvasAndState();
  }, [phosphor, renderCanvasAndState]);

  // Cattura tastiera per Joystick Port 2 + matrice C64 ($DC00/$DC01)
  useEffect(() => {
    if (!captureKeyboard) return;
    const CONTROLLED_CODES = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'Enter',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
    ]);

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!CONTROLLED_CODES.has(e.code)) return;
      e.preventDefault();
      keysRef.current.add(e.code);
      syncInputToEmu();
    };

    const onKeyUp = (e: globalThis.KeyboardEvent) => {
      if (!keysRef.current.has(e.code)) return;
      keysRef.current.delete(e.code);
      syncInputToEmu();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keysRef.current.clear();
      syncInputToEmu();
    };
  }, [captureKeyboard, syncInputToEmu]);

  const setPadButton = (btn: keyof typeof padRef.current, active: boolean) => {
    padRef.current = { ...padRef.current, [btn]: active };
    setPadUi(padRef.current);
    syncInputToEmu();
  };

  const handleReset = () => {
    if (activePrgBytesRef.current && activePrgInfo) {
      bootBytes(activePrgBytesRef.current, activePrgInfo.name, activePrgInfo.sourceLabel);
    }
  };

  const handleStepInstruction = () => {
    setRunning(false);
    emuRef.current.stepInstruction();
    renderCanvasAndState();
  };

  const handleStepFrame = () => {
    setRunning(false);
    emuRef.current.runFrame();
    renderCanvasAndState();
  };

  const handleUploadPrg = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result;
      if (!(buf instanceof ArrayBuffer)) return;
      const bytes = new Uint8Array(buf);
      const target: MonitorPrgTarget = {
        name: file.name,
        bytes,
        nonce: Date.now(),
        sourceLabel: 'File locale .prg',
      };
      setExternalPrg(target);
      setSourceMode('external');
      setAssembly(null);
      setRunning(true);
      bootBytes(bytes, target.name, target.sourceLabel!);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const borderColor = C64_PALETTE[snapshot?.vicBorder ?? 14] ?? C64_PALETTE[14];
  const bgColor = C64_PALETTE[snapshot?.vicBg ?? 6] ?? C64_PALETTE[6];
  const activeSpritesCount = sprites.filter((s) => s.enabled).length;
  const translatedErrors = useMemo(
    () => (assembly && !assembly.ok ? assembly.errors.map(translateAcmeError) : []),
    [assembly]
  );

  return (
    <div className="space-y-4">
      {/* Barra controllo sorgente ed esecuzione reale 6502 */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink">
              Monitor 6502 &amp; VIC-II
            </h1>
            <span className="text-xs text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-ink truncate tabular-nums">
              {activePrgInfo
                ? `${activePrgInfo.name} · ${activePrgInfo.size} byte · Entry ${hex4(activePrgInfo.entryAddr)}`
                : 'Nessun binario caricato'}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            {activePrgInfo
              ? `${activePrgInfo.sourceLabel} · Esecuzione istruzioni reali MOS 6502 PAL (312 linee/frame)`
              : 'Seleziona un gioco ACME dal catalogo o compila uno script Python dall’IDE.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Seleziona gioco o PRG da eseguire"
            value={sourceMode === 'builtin' ? selectedSlug : '__external__'}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__external__') {
                if (externalPrg) {
                  setSourceMode('external');
                  setAssembly(null);
                  bootBytes(
                    externalPrg.bytes,
                    externalPrg.name,
                    externalPrg.sourceLabel ?? 'PRG esterno'
                  );
                }
              } else {
                setSourceMode('builtin');
                setSelectedSlug(val);
              }
            }}
            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink focus:border-cobalt focus:outline-none cursor-pointer"
          >
            {externalPrg && (
              <option value="__external__">PRG: {externalPrg.name}</option>
            )}
            {BUILTIN_GAMES.map((g) => (
              <option key={g.slug} value={g.slug}>
                Gioco: {g.title}
              </option>
            ))}
          </select>

          <input
            ref={prgFileInputRef}
            type="file"
            accept=".prg"
            onChange={handleUploadPrg}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => prgFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Carica .prg
          </button>

          <button
            type="button"
            disabled={!activePrgBytesRef.current}
            onClick={() => {
              if (activePrgBytesRef.current && activePrgInfo) {
                downloadBinaryFile(activePrgInfo.name, activePrgBytesRef.current);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Scarica .prg
          </button>

          {onNavigateToIde && (
            <button
              type="button"
              onClick={onNavigateToIde}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3.5 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
            >
              Apri IDE Python
            </button>
          )}
        </div>
      </div>

      {/* Layout principale 12 colonne: VIC-II Screen (7) + Hardware Inspector (5) */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch">
        {/* Left: Schermo VIC-II + trasporto + joystick */}
        <section className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-line bg-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!activePrgInfo}
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3 py-1.5 text-xs font-medium text-white hover:bg-cobalt-hover disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {running ? 'Pausa' : 'Avvia'}
              </button>
              <button
                type="button"
                disabled={!activePrgInfo}
                onClick={handleStepInstruction}
                title="Esegui una singola istruzione 6502"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <StepForward className="h-3.5 w-3.5" />
                Step
              </button>
              <button
                type="button"
                disabled={!activePrgInfo}
                onClick={handleStepFrame}
                title="Avanza di un frame PAL completo (19.656 cicli)"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <SkipForward className="h-3.5 w-3.5" />
                +1 Frame
              </button>
              <button
                type="button"
                disabled={!activePrgInfo}
                onClick={handleReset}
                title="Ricarica il PRG da capo"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-0.5 rounded-lg bg-surface-muted p-0.5">
                {(
                  [
                    ['rgb', 'RGB'],
                    ['green', 'Verde'],
                    ['amber', 'Ambra'],
                  ] as [PhosphorMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPhosphor(m)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                      phosphor === m ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setScanlines((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  scanlines
                    ? 'border-cobalt bg-cobalt-soft text-cobalt'
                    : 'border-line bg-surface text-ink-muted'
                }`}
              >
                CRT Scanlines
              </button>

              <button
                type="button"
                onClick={() => setShowSpriteBoxes((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  showSpriteBoxes
                    ? 'border-cobalt bg-cobalt-soft text-cobalt'
                    : 'border-line bg-surface text-ink-muted'
                }`}
              >
                Hitbox Sprite
              </button>
            </div>
          </div>

          {/* Cornice monitor CRT scura */}
          <div className="relative overflow-hidden rounded-xl border border-code-line bg-code-bg p-3">
            <div className="relative mx-auto w-full max-w-[720px] aspect-[3/2] overflow-hidden rounded-lg border border-white/10 bg-black">
              <canvas
                ref={canvasRef}
                width={SCREEN_W}
                height={SCREEN_H}
                className="h-full w-full block"
                style={{ imageRendering: 'pixelated' }}
              />

              {scanlines && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, rgba(0,0,0,0.85) 0px, rgba(0,0,0,0.85) 1px, transparent 1px, transparent 3px)',
                  }}
                />
              )}

              {showSpriteBoxes &&
                sprites
                  .filter((s) => s.enabled)
                  .map((s) => (
                    <div
                      key={s.slot}
                      aria-hidden="true"
                      className="pointer-events-none absolute border border-amber-300/90"
                      style={{
                        left: `${(s.canvasX / SCREEN_W) * 100}%`,
                        top: `${(s.canvasY / SCREEN_H) * 100}%`,
                        width: `${(s.width / SCREEN_W) * 100}%`,
                        height: `${(s.height / SCREEN_H) * 100}%`,
                      }}
                    >
                      <span className="bg-black/80 px-1 font-mono text-[9px] text-amber-200 tabular-nums">
                        S{s.slot}
                      </span>
                    </div>
                  ))}
            </div>

            {snapshot?.illegalOpcode !== null && snapshot?.illegalOpcode !== undefined && (
              <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 font-mono text-xs text-red-200">
                Opcode 6502 non legale incontrato: {hex2(snapshot.illegalOpcode)} a{' '}
                {hex4(snapshot.pc)}. Premi Reset per riavviare.
              </div>
            )}

            {translatedErrors.length > 0 && (
              <div className="mt-3 space-y-2 rounded-lg border border-red-500/40 bg-red-950/50 p-3 text-xs text-red-100">
                <p className="font-semibold">Errori di assemblaggio ACME</p>
                {translatedErrors.map((err, i) => (
                  <div key={i} className="space-y-0.5 font-mono text-[11px]">
                    <p className="text-red-200">{err.original}</p>
                    <p className="font-sans text-red-100">{err.summary}</p>
                    <p className="font-sans text-red-200/80">{err.hint}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Controller Joystick Port 2 + tastiera */}
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-medium text-ink">
                Joystick Port 2 (<code className="font-mono">$DC00</code>) &amp; Tastiera
              </p>
              <p className="text-[11px] text-ink-muted">
                Usa Frecce o WASD per muovere, Spazio o Invio per Fire.
              </p>
              <label className="inline-flex items-center gap-2 text-[11px] text-ink cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={captureKeyboard}
                  onChange={(e) => setCaptureKeyboard(e.target.checked)}
                  className="accent-cobalt"
                />
                Cattura tastiera attiva
              </label>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="grid grid-cols-3 gap-1">
                <div />
                <button
                  type="button"
                  aria-label="Su"
                  onPointerDown={() => setPadButton('up', true)}
                  onPointerUp={() => setPadButton('up', false)}
                  onPointerLeave={() => setPadButton('up', false)}
                  className={`flex h-9 w-9 items-center justify-center rounded-md border border-line cursor-pointer ${
                    padUi.up ? 'bg-cobalt text-white' : 'bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Sinistra"
                  onPointerDown={() => setPadButton('left', true)}
                  onPointerUp={() => setPadButton('left', false)}
                  onPointerLeave={() => setPadButton('left', false)}
                  className={`flex h-9 w-9 items-center justify-center rounded-md border border-line cursor-pointer ${
                    padUi.left
                      ? 'bg-cobalt text-white'
                      : 'bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Giu"
                  onPointerDown={() => setPadButton('down', true)}
                  onPointerUp={() => setPadButton('down', false)}
                  onPointerLeave={() => setPadButton('down', false)}
                  className={`flex h-9 w-9 items-center justify-center rounded-md border border-line cursor-pointer ${
                    padUi.down
                      ? 'bg-cobalt text-white'
                      : 'bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Destra"
                  onPointerDown={() => setPadButton('right', true)}
                  onPointerUp={() => setPadButton('right', false)}
                  onPointerLeave={() => setPadButton('right', false)}
                  className={`flex h-9 w-9 items-center justify-center rounded-md border border-line cursor-pointer ${
                    padUi.right
                      ? 'bg-cobalt text-white'
                      : 'bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onPointerDown={() => setPadButton('fire', true)}
                onPointerUp={() => setPadButton('fire', false)}
                onPointerLeave={() => setPadButton('fire', false)}
                className={`h-11 px-4 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  padUi.fire
                    ? 'border-red-700 bg-red-600 text-white'
                    : 'border-line bg-surface text-ink hover:bg-surface-muted'
                }`}
              >
                FIRE
              </button>
            </div>
          </div>
        </section>

        {/* Right: Hardware Inspector 6502 + VIC-II Sprites + Build details */}
        <aside className="lg:col-span-5 flex flex-col rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2 gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
              {(
                [
                  ['cpu', 'CPU & VIC-II'],
                  ['sprites', `Sprite (${activeSpritesCount}/8)`],
                  ['build', 'Segmenti & Simboli'],
                ] as ['cpu' | 'sprites' | 'build', string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRightTab(id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    rightTab === id
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums shrink-0">
              {snapshot?.halted ? 'HALT' : running ? '50 Hz' : 'PAUSA'}
            </span>
          </div>

          <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-4">
            {rightTab === 'cpu' && (
              <>
                <div>
                  <p className="text-xs font-medium text-ink-muted mb-2">Registri MOS 6502</p>
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                    {(
                      [
                        ['PC', snapshot ? hex4(snapshot.pc) : '$0000'],
                        ['A', snapshot ? hex2(snapshot.a) : '$00'],
                        ['X', snapshot ? hex2(snapshot.x) : '$00'],
                        ['Y', snapshot ? hex2(snapshot.y) : '$00'],
                        ['SP', snapshot ? hex2(snapshot.sp) : '$FD'],
                        ['SR', snapshot ? hex2(snapshot.p) : '$24'],
                      ] as const
                    ).map(([reg, val]) => (
                      <div key={reg} className="rounded-lg border border-line bg-canvas px-3 py-2">
                        <p className="text-[10px] text-ink-muted">{reg}</p>
                        <p className="text-sm font-semibold text-ink">{val}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-ink-muted mb-2">Flag stato (P)</p>
                  <div className="grid grid-cols-8 gap-1 font-mono text-center text-xs tabular-nums">
                    {FLAG_BITS.map((flag) => {
                      const set = snapshot ? (snapshot.p & flag.mask) !== 0 : false;
                      return (
                        <div
                          key={flag.label}
                          className={`rounded-md border py-1.5 ${
                            set
                              ? 'border-cobalt bg-cobalt-soft text-cobalt font-semibold'
                              : 'border-line bg-canvas text-ink-muted'
                          }`}
                        >
                          <div className="text-[10px]">{flag.label}</div>
                          <div>{set ? '1' : '0'}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-ink-muted mb-2">Temporizzazione &amp; VIC-II</p>
                  <div className="divide-y divide-line rounded-lg border border-line text-xs">
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-ink-muted">Cicli eseguiti</span>
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {(snapshot?.cycles ?? 0).toLocaleString('it-IT')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-ink-muted">Linea Raster ($D012)</span>
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {snapshot?.rasterLine ?? 0} / 312
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-ink-muted">Bordo ($D020)</span>
                      <span className="inline-flex items-center gap-2 font-mono text-ink tabular-nums">
                        <span
                          className="inline-block h-3 w-3 rounded-xs border border-line"
                          style={{ backgroundColor: borderColor.hex }}
                        />
                        {borderColor.id} · {borderColor.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-ink-muted">Sfondo ($D021)</span>
                      <span className="inline-flex items-center gap-2 font-mono text-ink tabular-nums">
                        <span
                          className="inline-block h-3 w-3 rounded-xs border border-line"
                          style={{ backgroundColor: bgColor.hex }}
                        />
                        {bgColor.id} · {bgColor.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-ink-muted">Abilitazione Sprite ($D015)</span>
                      <span className="font-mono text-ink tabular-nums">
                        {snapshot ? hex2(snapshot.sprEnable) : '$00'} (%{((snapshot?.sprEnable ?? 0)).toString(2).padStart(8, '0')})
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {rightTab === 'sprites' && (
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-[11px] font-sans font-medium text-ink-muted">
                      <th className="px-2.5 py-2">Slot</th>
                      <th className="px-2.5 py-2">X / Y</th>
                      <th className="px-2.5 py-2">Ptr $07F8</th>
                      <th className="px-2.5 py-2">Modo</th>
                      <th className="px-2.5 py-2">Colore</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {sprites.map((s) => {
                      const col = C64_PALETTE[s.color] ?? C64_PALETTE[1];
                      return (
                        <tr key={s.slot} className={s.enabled ? 'bg-surface' : 'bg-canvas opacity-55'}>
                          <td className="px-2.5 py-2 font-semibold text-ink">
                            S{s.slot} · {s.enabled ? 'ON' : 'OFF'}
                          </td>
                          <td className="px-2.5 py-2 text-ink">
                            {s.x}, {s.y}
                          </td>
                          <td className="px-2.5 py-2 text-ink">
                            {s.pointerBlock} ({hex4(s.pointerBlock * 64)})
                          </td>
                          <td className="px-2.5 py-2 text-ink-muted">
                            {s.multicolor ? 'MC' : 'HiRes'}
                          </td>
                          <td className="px-2.5 py-2">
                            <span className="inline-flex items-center gap-1.5 text-ink">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-xs border border-line"
                                style={{ backgroundColor: col.hex }}
                              />
                              {col.id}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {rightTab === 'build' && (
              <div className="space-y-4">
                {sourceMode === 'builtin' && (
                  <div className="rounded-lg border border-line bg-canvas p-3 text-xs space-y-1">
                    <p className="font-semibold text-ink">{selectedProject.title}</p>
                    <p className="text-ink-muted">{selectedProject.description}</p>
                    <p className="font-mono text-[11px] text-ink-muted pt-1">
                      File progetto: {selectedProject.files.map((f) => f.name).join(', ')}
                    </p>
                  </div>
                )}

                {assembly && assembly.segments.length > 0 ? (
                  <div>
                    <p className="text-xs font-medium text-ink-muted mb-2">
                      Segmenti PRG assemblati ({assembly.segments.length})
                    </p>
                    <div className="divide-y divide-line rounded-lg border border-line font-mono text-[11px] tabular-nums">
                      {assembly.segments.map((seg, i) => (
                        <div key={i} className="flex items-center justify-between px-3 py-1.5">
                          <span className="truncate text-ink">{seg.label}</span>
                          <span className="text-ink-muted shrink-0">
                            {hex4(seg.start)}–{hex4(seg.end)} ({seg.bytes} B)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">
                    {sourceMode === 'external'
                      ? 'PRG binario caricato direttamente in memoria C64.'
                      : 'Nessun segmento registrato.'}
                  </p>
                )}

                {assembly && assembly.symbolsText && (
                  <div>
                    <p className="text-xs font-medium text-ink-muted mb-2">Tabella simboli</p>
                    <pre className="studio-scroll max-h-60 overflow-auto rounded-lg bg-code-bg p-3 font-mono text-[11px] leading-5 text-code-ink">
                      <code>{assembly.symbolsText}</code>
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
