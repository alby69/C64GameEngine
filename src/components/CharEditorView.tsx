import {
  Check,
  Code2,
  Copy,
  FlipHorizontal,
  FlipVertical,
  ImageUp,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { C64_PALETTE } from '../data/c64Palette';
import { decodeImageFileToRgba, rgbaToCharGlyphs } from '../lib/pngToC64';
import {
  CHAR_SIZE,
  CharGlyph,
  formatCharsetBytes,
  formatCharsetJson,
  formatCharsetPython,
} from '../lib/assetTypes';

interface CharEditorViewProps {
  chars: CharGlyph[];
  onChangeChars: (next: CharGlyph[]) => void;
  onSaveToRepo: (pythonCode: string, name: string) => void;
  onOpenInIde: (path: string, code: string) => void;
}

export function CharEditorView({
  chars,
  onChangeChars,
  onSaveToRepo,
  onOpenInIde,
}: CharEditorViewProps) {
  const [selectedIndex, setSelectedIndex] = useState(1);
  const [fgColor, setFgColor] = useState(1);
  const [bgColor, setBgColor] = useState(6);
  const [outputMode, setOutputMode] = useState<'python' | 'json' | 'asm'>('python');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pngError, setPngError] = useState<string | null>(null);
  const paintRef = useRef<number | null>(null);
  const pngInputRef = useRef<HTMLInputElement | null>(null);

  const glyph = chars[selectedIndex] ?? chars[0];
  if (!glyph) return null;

  const fgHex = C64_PALETTE[fgColor]?.hex ?? '#FFFFFF';
  const bgHex = C64_PALETTE[bgColor]?.hex ?? '#2E2C9B';

  const updateGlyph = (updater: (g: CharGlyph) => CharGlyph) => {
    onChangeChars(chars.map((g, i) => (i === selectedIndex ? updater(g) : g)));
  };

  const setPixel = (y: number, x: number, val: number) => {
    updateGlyph((g) => ({
      ...g,
      pixels: g.pixels.map((row, ry) =>
        ry === y ? row.map((cell, rx) => (rx === x ? val : cell)) : row
      ),
    }));
  };

  const handlePointerDown = (y: number, x: number) => {
    const next = glyph.pixels[y]?.[x] ? 0 : 1;
    paintRef.current = next;
    setPixel(y, x, next);
  };

  const handlePointerEnter = (y: number, x: number) => {
    if (paintRef.current !== null) setPixel(y, x, paintRef.current);
  };

  const stopPainting = () => {
    paintRef.current = null;
  };

  const invertGlyph = () => {
    updateGlyph((g) => ({ ...g, pixels: g.pixels.map((r) => r.map((v) => (v ? 0 : 1))) }));
  };

  const flipH = () => {
    updateGlyph((g) => ({ ...g, pixels: g.pixels.map((r) => [...r].reverse()) }));
  };

  const flipV = () => {
    updateGlyph((g) => ({ ...g, pixels: [...g.pixels].reverse() }));
  };

  const clearGlyph = () => {
    updateGlyph((g) => ({
      ...g,
      pixels: Array.from({ length: CHAR_SIZE }, () => Array(CHAR_SIZE).fill(0)),
    }));
  };

  const { pythonCode, jsonCode, asmCode } = useMemo(() => {
    const bytes = formatCharsetBytes(chars);
    const lines: string[] = ['custom_charset:'];
    chars.forEach((g, idx) => {
      const slice = bytes
        .slice(idx * 8, idx * 8 + 8)
        .map((b) => '$' + b.toString(16).toUpperCase().padStart(2, '0'));
      lines.push(`    .byte ${slice.join(', ')}  ; #${idx} ${g.name}`);
    });
    return {
      pythonCode: formatCharsetPython(chars),
      jsonCode: formatCharsetJson(chars),
      asmCode: lines.join('\n'),
    };
  }, [chars]);

  const activeCode =
    outputMode === 'python' ? pythonCode : outputMode === 'json' ? jsonCode : asmCode;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSave = () => {
    onSaveToRepo(pythonCode, 'custom_charset');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleImportPng = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPngError(null);
    try {
      const { rgba, width, height } = await decodeImageFileToRgba(file);
      const baseName = (file.name.replace(/\.[^.]+$/, '') || 'png').replace(/[^a-zA-Z0-9_]/g, '_');
      const imported = rgbaToCharGlyphs(rgba, width, height, {
        maxGlyphs: chars.length,
        baseName,
      });
      if (imported.length === 0) return;
      const merged = chars.map((existing, idx) =>
        idx < imported.length ? { ...imported[idx], index: idx } : existing
      );
      onChangeChars(merged);
      setSelectedIndex(0);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'Errore importazione PNG.');
    }
  };

  return (
    <div className="space-y-6" onMouseUp={stopPainting} onMouseLeave={stopPainting}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">CharPad</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Banco condiviso di {chars.length} caratteri 8×8 ({chars.length * 8} byte) con import PNG. Le modifiche
            si riflettono subito in <span className="font-medium text-ink">Screen &amp; Map</span>.
          </p>
          {pngError && <p className="mt-1 text-xs text-red-700">{pngError}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={pngInputRef}
            type="file"
            accept="image/png,image/webp,image/gif"
            onChange={handleImportPng}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => pngInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <ImageUp className="h-3.5 w-3.5" />
            Importa PNG
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Salvato' : 'Salva nel repo'}
          </button>
          <button
            type="button"
            onClick={() => onOpenInIde('examples/custom_charset.py', pythonCode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-4 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Apri nell&apos;IDE
          </button>
        </div>
      </div>

      {/* 16-glyph bank */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-medium text-ink-muted">Banco caratteri (0–{chars.length - 1})</p>
          <p className="font-mono text-xs text-ink-muted tabular-nums">
            Selezionato: #{selectedIndex} · {glyph.name}
          </p>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-16">
          {chars.map((g, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`flex flex-col items-center gap-1 rounded-lg border p-2 cursor-pointer transition-colors ${
                idx === selectedIndex
                  ? 'border-cobalt bg-cobalt-soft'
                  : 'border-line bg-canvas hover:bg-surface-muted'
              }`}
              title={`#${idx} ${g.name}`}
            >
              <div
                className="grid rounded-xs"
                style={{
                  backgroundColor: bgHex,
                  gridTemplateColumns: `repeat(${CHAR_SIZE}, 4px)`,
                  gridTemplateRows: `repeat(${CHAR_SIZE}, 4px)`,
                }}
              >
                {g.pixels.map((row, y) =>
                  row.map((v, x) => (
                    <span
                      key={`${y}-${x}`}
                      style={{ backgroundColor: v ? fgHex : 'transparent' }}
                    />
                  ))
                )}
              </div>
              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                {idx.toString(16).toUpperCase().padStart(2, '0')}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={glyph.name}
              onChange={(e) => updateGlyph((g) => ({ ...g, name: e.target.value }))}
              aria-label="Nome carattere"
              className="rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink focus:border-cobalt focus:outline-none"
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={invertGlyph}
                title="Inverti bit"
                className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Inverti
              </button>
              <button
                type="button"
                onClick={flipH}
                title="Specchia orizzontale"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <FlipHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={flipV}
                title="Specchia verticale"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <FlipVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={clearGlyph}
                title="Pulisci carattere"
                className="rounded-md border border-line p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            className="mx-auto max-w-[340px] select-none rounded-lg border border-line p-3"
            style={{ backgroundColor: bgHex }}
          >
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${CHAR_SIZE}, 1fr)` }}
            >
              {glyph.pixels.map((row, y) =>
                row.map((v, x) => (
                  <div
                    key={`${y}-${x}`}
                    onMouseDown={() => handlePointerDown(y, x)}
                    onMouseEnter={() => handlePointerEnter(y, x)}
                    className="aspect-square cursor-crosshair rounded-[2px]"
                    style={{
                      backgroundColor: v ? fgHex : 'rgba(255,255,255,0.1)',
                    }}
                  />
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-ink-muted">Colore primo piano</span>
              <select
                value={fgColor}
                onChange={(e) => setFgColor(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-ink-muted">Sfondo anteprima</span>
              <select
                value={bgColor}
                onChange={(e) => setBgColor(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
              {(
                [
                  ['python', 'Python'],
                  ['json', 'JSON'],
                  ['asm', '.byte'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOutputMode(mode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    outputMode === mode ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <pre className="studio-scroll max-h-[460px] overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
            <code>{activeCode}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
