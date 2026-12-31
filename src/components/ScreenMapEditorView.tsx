import { Check, Code2, Copy, Eraser, PaintBucket, Pencil, Save, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { C64_PALETTE } from '../data/c64Palette';
import {
  CHAR_SIZE,
  CharGlyph,
  SCREEN_COLS,
  SCREEN_ROWS,
  ScreenMapAsset,
  buildArenaPreset,
  buildCavePreset,
  formatScreenPython,
  formatScreenTiledJson,
  rleEncodeBytes,
} from '../lib/assetTypes';

interface ScreenMapEditorViewProps {
  chars: CharGlyph[];
  screen: ScreenMapAsset;
  onChangeScreen: (next: ScreenMapAsset) => void;
  onSaveToRepo: (pythonCode: string, name: string) => void;
  onOpenInIde: (path: string, code: string) => void;
}

function GlyphPreview({
  glyph,
  fgHex,
  bgHex,
  sizePx = 16,
}: {
  glyph: CharGlyph;
  fgHex: string;
  bgHex: string;
  sizePx?: number;
}) {
  const step = sizePx / CHAR_SIZE;
  return (
    <div
      className="grid shrink-0"
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        backgroundColor: bgHex,
        gridTemplateColumns: `repeat(${CHAR_SIZE}, ${step}px)`,
        gridTemplateRows: `repeat(${CHAR_SIZE}, ${step}px)`,
      }}
    >
      {glyph.pixels.map((row, y) =>
        row.map((v, x) => (
          <span key={`${y}-${x}`} style={{ backgroundColor: v ? fgHex : 'transparent' }} />
        ))
      )}
    </div>
  );
}

export function ScreenMapEditorView({
  chars,
  screen,
  onChangeScreen,
  onSaveToRepo,
  onOpenInIde,
}: ScreenMapEditorViewProps) {
  const [selectedChar, setSelectedChar] = useState(1);
  const [selectedColor, setSelectedColor] = useState(14);
  const [tool, setTool] = useState<'draw' | 'erase' | 'border'>('draw');
  const [outputMode, setOutputMode] = useState<'python' | 'tiled' | 'rle'>('python');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const draggingRef = useRef(false);

  const bgHex = C64_PALETTE[screen.bgColor]?.hex ?? '#2E2C9B';
  const borderHex = C64_PALETTE[screen.borderColor]?.hex ?? '#000000';

  const paintCell = (r: number, c: number) => {
    const nextChar = tool === 'erase' ? 0 : selectedChar;
    if (screen.tiles[r]?.[c] === nextChar && screen.colors[r]?.[c] === selectedColor) return;
    onChangeScreen({
      ...screen,
      tiles: screen.tiles.map((row, ry) =>
        ry === r ? row.map((v, cx) => (cx === c ? nextChar : v)) : row
      ),
      colors: screen.colors.map((row, ry) =>
        ry === r ? row.map((v, cx) => (cx === c ? selectedColor : v)) : row
      ),
    });
  };

  const applyBorder = () => {
    const tiles = screen.tiles.map((row, r) =>
      row.map((v, c) =>
        r === 0 || r === SCREEN_ROWS - 1 || c === 0 || c === SCREEN_COLS - 1 ? selectedChar : v
      )
    );
    const colors = screen.colors.map((row, r) =>
      row.map((v, c) =>
        r === 0 || r === SCREEN_ROWS - 1 || c === 0 || c === SCREEN_COLS - 1 ? selectedColor : v
      )
    );
    onChangeScreen({ ...screen, tiles, colors });
  };

  const clearScreen = () => {
    onChangeScreen({
      ...screen,
      tiles: Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(0)),
      colors: Array.from({ length: SCREEN_ROWS }, () => Array(SCREEN_COLS).fill(selectedColor)),
    });
  };

  const { pythonCode, tiledJson, rleText, rleSize, savingPct } = useMemo(() => {
    const flat = screen.tiles.flat();
    const rle = rleEncodeBytes(flat);
    const rleLines: string[] = [
      `; Schermata '${screen.name}' (40x25 = 1000 byte -> ${rle.length} byte RLE marker $FE)`,
      `${screen.name.replace(/[^a-zA-Z0-9_]/g, '_')}_rle:`,
    ];
    for (let i = 0; i < rle.length; i += 12) {
      const chunk = rle
        .slice(i, i + 12)
        .map((b) => '$' + b.toString(16).toUpperCase().padStart(2, '0'));
      rleLines.push(`    .byte ${chunk.join(', ')}`);
    }
    return {
      pythonCode: formatScreenPython(screen),
      tiledJson: formatScreenTiledJson(screen),
      rleText: rleLines.join('\n'),
      rleSize: rle.length,
      savingPct: ((1 - rle.length / flat.length) * 100).toFixed(1),
    };
  }, [screen]);

  const activeCode =
    outputMode === 'python' ? pythonCode : outputMode === 'tiled' ? tiledJson : rleText;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSave = () => {
    onSaveToRepo(pythonCode, screen.name);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className="space-y-6"
      onMouseUp={() => {
        draggingRef.current = false;
      }}
      onMouseLeave={() => {
        draggingRef.current = false;
      }}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Screen &amp; Map Editor</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Griglia C64 40×25 (1000 celle) collegata ai glifi di <span className="font-medium text-ink">CharPad</span>.
            Compressione RLE live: <span className="font-mono text-xs text-ink tabular-nums">{rleSize} byte ({savingPct}% risparmio)</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            onClick={() =>
              onOpenInIde(
                `examples/${(screen.name || 'level_01').replace(/[^a-zA-Z0-9_]/g, '_')}.py`,
                pythonCode
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-4 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Apri nell&apos;IDE
          </button>
        </div>
      </div>

      {/* Controls bar */}
      <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => setTool('draw')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  tool === 'draw' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                }`}
              >
                <Pencil className="h-3 w-3" />
                Disegna
              </button>
              <button
                type="button"
                onClick={() => setTool('erase')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  tool === 'erase' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                }`}
              >
                <Eraser className="h-3 w-3" />
                Cancella
              </button>
              <button
                type="button"
                onClick={() => {
                  setTool('border');
                  applyBorder();
                }}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <PaintBucket className="h-3 w-3" />
                Cornice
              </button>
            </div>

            <button
              type="button"
              onClick={() => onChangeScreen({ ...screen, ...buildArenaPreset() })}
              className="rounded-md bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line/70 cursor-pointer"
            >
              Preset Arena
            </button>
            <button
              type="button"
              onClick={() => onChangeScreen({ ...screen, ...buildCavePreset() })}
              className="rounded-md bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line/70 cursor-pointer"
            >
              Preset Caverna
            </button>
            <button
              type="button"
              onClick={clearScreen}
              className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Svuota
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
                className="accent-cobalt"
              />
              Griglia
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={screen.name}
              onChange={(e) => onChangeScreen({ ...screen, name: e.target.value })}
              aria-label="Nome livello"
              className="w-36 rounded-md border border-line bg-canvas px-2.5 py-1 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
            />
            <select
              aria-label="Colore sfondo schermo"
              value={screen.bgColor}
              onChange={(e) => onChangeScreen({ ...screen, bgColor: Number(e.target.value) })}
              className="rounded-md border border-line bg-canvas px-2 py-1 text-xs text-ink focus:outline-none"
            >
              {C64_PALETTE.map((c) => (
                <option key={c.index} value={c.index}>
                  Sfondo: {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Colore bordo schermo"
              value={screen.borderColor}
              onChange={(e) => onChangeScreen({ ...screen, borderColor: Number(e.target.value) })}
              className="rounded-md border border-line bg-canvas px-2 py-1 text-xs text-ink focus:outline-none"
            >
              {C64_PALETTE.map((c) => (
                <option key={c.index} value={c.index}>
                  Bordo: {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Glyph palette */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          {chars.map((g, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSelectedChar(idx);
                setTool('draw');
              }}
              title={`#${idx} ${g.name}`}
              className={`rounded-md border p-1 cursor-pointer transition-colors ${
                selectedChar === idx && tool === 'draw'
                  ? 'border-cobalt bg-cobalt-soft'
                  : 'border-line bg-canvas hover:bg-surface-muted'
              }`}
            >
              <GlyphPreview
                glyph={g}
                fgHex={C64_PALETTE[selectedColor]?.hex ?? '#fff'}
                bgHex={bgHex}
                sizePx={16}
              />
            </button>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {C64_PALETTE.map((c) => (
              <button
                key={c.index}
                type="button"
                onClick={() => setSelectedColor(c.index)}
                title={`${c.index} — ${c.name}`}
                className={`h-5 w-5 rounded-xs border cursor-pointer ${
                  selectedColor === c.index ? 'border-ink scale-110' : 'border-black/20'
                }`}
                style={{ backgroundColor: c.hex }}
                aria-label={`Colore ${c.name}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 40x25 C64 Screen canvas */}
      <div className="rounded-xl border border-line bg-surface p-4 overflow-x-auto">
        <div
          className="mx-auto w-fit rounded-lg p-3 select-none"
          style={{ backgroundColor: borderHex }}
        >
          <div
            className="grid"
            style={{
              backgroundColor: bgHex,
              gridTemplateColumns: `repeat(${SCREEN_COLS}, 16px)`,
              gridTemplateRows: `repeat(${SCREEN_ROWS}, 16px)`,
            }}
          >
            {screen.tiles.map((row, r) =>
              row.map((tileIdx, c) => {
                const glyph = chars[tileIdx] ?? chars[0];
                const fgHex = C64_PALETTE[screen.colors[r]?.[c] ?? 1]?.hex ?? '#fff';
                return (
                  <div
                    key={`${r}-${c}`}
                    onMouseDown={() => {
                      draggingRef.current = true;
                      paintCell(r, c);
                    }}
                    onMouseEnter={() => {
                      if (draggingRef.current) paintCell(r, c);
                    }}
                    className={`cursor-crosshair ${showGrid ? 'outline outline-1 outline-white/10 -outline-offset-1' : ''}`}
                  >
                    <GlyphPreview glyph={glyph} fgHex={fgHex} bgHex="transparent" sizePx={16} />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Export panel */}
      <div className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
            {(
              [
                ['python', 'Python TilemapLevelImporter'],
                ['tiled', 'Tiled JSON'],
                ['rle', 'RLE .byte'],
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
        <pre className="studio-scroll max-h-[300px] overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
}
