import { Check, Copy, Download, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { C64_PALETTE } from '../data/c64Palette';
import { compileGameConfig, downloadBytes, GameConfig } from '../lib/assembler6502';

type CodeTab = 'python' | 'asm' | 'hex';

export function PrgBuilderView() {
  const [config, setConfig] = useState<GameConfig>({
    preset: 'raster',
    title: 'STARFIGHTER 64',
    subtitle: 'BUILT WITH C64LIB',
    borderColor: 0,
    bgColor: 6,
    textColor: 7,
    rasterLine: 112,
    sidNote: 'A4',
  });
  const [codeTab, setCodeTab] = useState<CodeTab>('python');
  const [copied, setCopied] = useState(false);

  const compiled = useMemo(() => compileGameConfig(config), [config]);

  const borderHex = C64_PALETTE[config.borderColor]?.hex ?? '#000000';
  const bgHex = C64_PALETTE[config.bgColor]?.hex ?? '#2E2C9B';
  const textHex = C64_PALETTE[config.textColor]?.hex ?? '#EDF171';

  const hexDump = useMemo(() => {
    const bytes = Array.from(compiled.prgBytes);
    const lines: string[] = [];
    for (let i = 0; i < bytes.length; i += 16) {
      const addr = (compiled.loadAddress + Math.max(0, i - 2))
        .toString(16)
        .toUpperCase()
        .padStart(4, '0');
      const slice = bytes.slice(i, i + 16);
      const hexPart = slice.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
      const asciiPart = slice
        .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
        .join('');
      lines.push(`${i === 0 ? 'HDR ' : `$${addr}`}  ${hexPart.padEnd(47, ' ')}  |${asciiPart}|`);
    }
    return lines.join('\n');
  }, [compiled]);

  const activeCode =
    codeTab === 'python'
      ? compiled.pythonSnippet
      : codeTab === 'asm'
        ? compiled.assemblyText
        : hexDump;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadPrg = () => {
    const slug = (config.title || 'c64lib_game')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    downloadBytes(compiled.prgBytes, `${slug || 'game'}.prg`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Generatore 6502 e binario PRG
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Configura una scena di gioco, ispeziona il codice Python e l&apos;assembly generato, e
            scarica un vero file <code className="font-mono text-xs text-ink">.prg</code> eseguibile su VICE.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPrg}
          className="inline-flex items-center gap-2 rounded-lg bg-cobalt px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Scarica .prg ({compiled.prgBytes.length} byte)
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls panel */}
        <div className="lg:col-span-5 rounded-xl border border-line bg-surface p-5 space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-medium text-ink-muted">Modello di partenza</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-surface-muted p-1">
              {(
                [
                  { id: 'title', label: 'Titolo' },
                  { id: 'raster', label: 'Raster bar' },
                  { id: 'sid_pulse', label: 'Audio SID' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, preset: p.id }))}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    config.preset === p.id
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Testo principale (Screen RAM)</span>
              <input
                type="text"
                maxLength={28}
                value={config.title}
                onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value.toUpperCase() }))}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Sottotitolo</span>
              <input
                type="text"
                maxLength={34}
                value={config.subtitle}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, subtitle: e.target.value.toUpperCase() }))
                }
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Bordo $D020</span>
              <select
                value={config.borderColor}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, borderColor: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Sfondo $D021</span>
              <select
                value={config.bgColor}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, bgColor: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Testo Color RAM</span>
              <select
                value={config.textColor}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, textColor: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-muted">Linea di sync raster ($D012)</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                Riga {config.rasterLine} (${config.rasterLine.toString(16).toUpperCase().padStart(2, '0')})
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={240}
              value={config.rasterLine}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, rasterLine: Number(e.target.value) }))
              }
              className="w-full accent-cobalt"
            />
          </div>

          {config.preset === 'sid_pulse' && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-ink-muted">Nota voce 1 SID ($D400/$D401)</span>
              <div className="grid grid-cols-6 gap-1.5">
                {(['C4', 'E4', 'G4', 'A4', 'C5', 'E5'] as const).map((note) => (
                  <button
                    key={note}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, sidNote: note }))}
                    className={`rounded-md py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer ${
                      config.sidNote === note
                        ? 'bg-cobalt text-white'
                        : 'bg-surface-muted text-ink-muted hover:text-ink'
                    }`}
                  >
                    {note}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Byte breakdown */}
          <div className="border-t border-line pt-4 grid grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-ink-muted">Indirizzo load</p>
              <p className="font-mono font-semibold text-ink tabular-nums">$0801</p>
            </div>
            <div>
              <p className="text-ink-muted">Stub BASIC</p>
              <p className="font-mono font-semibold text-ink tabular-nums">
                {compiled.basicStub.length} byte
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Codice 6502</p>
              <p className="font-mono font-semibold text-ink tabular-nums">
                {compiled.machineCode.length} byte
              </p>
            </div>
          </div>
        </div>

        {/* CRT preview + code output */}
        <div className="lg:col-span-7 space-y-6">
          {/* Authentic C64 screen preview */}
          <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span className="font-medium text-ink">Anteprima output schermo 40×25 (320×200 px)</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Play className="h-3 w-3" />
                SYS 2061
              </span>
            </div>
            <div
              className="relative mx-auto aspect-[4/3] w-full max-w-[520px] overflow-hidden rounded-lg border border-line p-6 sm:p-8 flex items-center justify-center transition-colors"
              style={{ backgroundColor: borderHex }}
            >
              {config.preset === 'raster' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 flex flex-col"
                  style={{ top: `${Math.min(72, Math.max(8, (config.rasterLine / 255) * 85))}%` }}
                >
                  <div className="h-1.5" style={{ backgroundColor: '#706DEB' }} />
                  <div className="h-1.5" style={{ backgroundColor: '#75CEC8' }} />
                  <div className="h-2" style={{ backgroundColor: '#FFFFFF' }} />
                  <div className="h-1.5" style={{ backgroundColor: '#75CEC8' }} />
                  <div className="h-1.5" style={{ backgroundColor: '#706DEB' }} />
                </div>
              )}
              <div
                className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-3 px-4 text-center transition-colors"
                style={{ backgroundColor: bgHex }}
              >
                <p
                  className="font-mono text-lg font-bold tracking-wider sm:text-xl break-all"
                  style={{ color: textHex }}
                >
                  {config.title || 'C64LIB'}
                </p>
                {config.subtitle && (
                  <p className="font-mono text-xs tracking-wider text-white sm:text-sm break-all">
                    {config.subtitle}
                  </p>
                )}
                {config.preset === 'sid_pulse' && (
                  <p className="mt-2 font-mono text-[11px] text-white/80">
                    SID V1 PULSE · {config.sidNote}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Code inspector */}
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
                {(
                  [
                    { id: 'python', label: 'Python c64lib' },
                    { id: 'asm', label: 'Assembly 6502' },
                    { id: 'hex', label: 'Dump Hex PRG' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCodeTab(t.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      codeTab === t.id
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiato' : 'Copia'}
              </button>
            </div>
            <pre className="studio-scroll max-h-[300px] overflow-auto bg-code-bg p-4 font-mono text-xs leading-6 text-code-ink">
              <code>{activeCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
