import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Code2,
  Copy,
  FlipHorizontal,
  FlipVertical,
  ImageUp,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { C64_PALETTE } from '../data/c64Palette';
import { decodeImageFileToRgba, rgbaToSpriteAsset } from '../lib/pngToC64';
import {
  SPRITE_H,
  SPRITE_MC_W,
  SPRITE_W,
  SpriteAsset,
  formatSpriteBytes,
  formatSpriteJson,
  formatSpritePython,
} from '../lib/assetTypes';

interface SpriteEditorViewProps {
  sprites: SpriteAsset[];
  onChangeSprites: (next: SpriteAsset[]) => void;
  onSaveToRepo: (pythonCode: string, spriteName: string) => void;
  onOpenInIde: (path: string, code: string) => void;
}

export function SpriteEditorView({
  sprites,
  onChangeSprites,
  onSaveToRepo,
  onOpenInIde,
}: SpriteEditorViewProps) {
  const [selectedId, setSelectedId] = useState<string>(sprites[0]?.id ?? '');
  const [paintIndex, setPaintIndex] = useState<number>(1);
  const [outputMode, setOutputMode] = useState<'python' | 'json' | 'asm'>('python');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pngError, setPngError] = useState<string | null>(null);
  const paintingRef = useRef<number | null>(null);
  const pngInputRef = useRef<HTMLInputElement | null>(null);

  const sprite = sprites.find((s) => s.id === selectedId) ?? sprites[0];
  if (!sprite) return null;

  const width = sprite.multicolor ? SPRITE_MC_W : SPRITE_W;

  const updateCurrent = (updater: (s: SpriteAsset) => SpriteAsset) => {
    onChangeSprites(sprites.map((s) => (s.id === sprite.id ? updater(s) : s)));
  };

  const setPixel = (y: number, x: number, val: number) => {
    updateCurrent((s) => ({
      ...s,
      pixels: s.pixels.map((row, ry) =>
        ry === y ? row.map((cell, rx) => (rx === x ? val : cell)) : row
      ),
    }));
  };

  const handlePointerDown = (y: number, x: number) => {
    const cur = sprite.pixels[y]?.[x] ?? 0;
    const nextVal = sprite.multicolor ? (cur === paintIndex ? 0 : paintIndex) : cur ? 0 : 1;
    paintingRef.current = nextVal;
    setPixel(y, x, nextVal);
  };

  const handlePointerEnter = (y: number, x: number) => {
    if (paintingRef.current !== null) {
      setPixel(y, x, paintingRef.current);
    }
  };

  const stopPainting = () => {
    paintingRef.current = null;
  };

  const toggleMulticolor = (mc: boolean) => {
    if (mc === sprite.multicolor) return;
    updateCurrent((s) => {
      if (mc) {
        const pixels = Array.from({ length: SPRITE_H }, (_, y) =>
          Array.from({ length: SPRITE_MC_W }, (_, x) => (s.pixels[y]?.[x * 2] ? 1 : 0))
        );
        return { ...s, multicolor: true, pixels };
      }
      const pixels = Array.from({ length: SPRITE_H }, (_, y) =>
        Array.from({ length: SPRITE_W }, (_, x) => ((s.pixels[y]?.[Math.floor(x / 2)] ?? 0) > 0 ? 1 : 0))
      );
      return { ...s, multicolor: false, pixels };
    });
    if (!mc) setPaintIndex(1);
  };

  const flipHorizontal = () => {
    updateCurrent((s) => ({
      ...s,
      pixels: s.pixels.map((r) => [...r].reverse()),
    }));
  };

  const flipVertical = () => {
    updateCurrent((s) => ({
      ...s,
      pixels: [...s.pixels].reverse(),
    }));
  };

  const shiftPixels = (dy: number, dx: number) => {
    updateCurrent((s) => {
      const h = SPRITE_H;
      const w = s.multicolor ? SPRITE_MC_W : SPRITE_W;
      const next = Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) => {
          const sy = (y - dy + h) % h;
          const sx = (x - dx + w) % w;
          return s.pixels[sy]?.[sx] ?? 0;
        })
      );
      return { ...s, pixels: next };
    });
  };

  const clearSprite = () => {
    updateCurrent((s) => ({
      ...s,
      pixels: Array.from({ length: SPRITE_H }, () => Array(width).fill(0)),
    }));
  };

  const addSprite = () => {
    const id = `spr-${Date.now()}`;
    const next: SpriteAsset = {
      id,
      name: `sprite_${sprites.length}`,
      multicolor: false,
      pixels: Array.from({ length: SPRITE_H }, () => Array(SPRITE_W).fill(0)),
      spriteColor: 1,
      mcColor1: 3,
      mcColor2: 2,
      bgColor: 6,
    };
    onChangeSprites([...sprites, next]);
    setSelectedId(id);
  };

  const deleteSprite = () => {
    if (sprites.length <= 1) return;
    const remaining = sprites.filter((s) => s.id !== sprite.id);
    onChangeSprites(remaining);
    setSelectedId(remaining[0].id);
  };

  const colorHexForValue = (val: number): string => {
    if (val === 0) return 'transparent';
    if (!sprite.multicolor) return C64_PALETTE[sprite.spriteColor]?.hex ?? '#EDF171';
    if (val === 1) return C64_PALETTE[sprite.mcColor1]?.hex ?? '#FFFFFF';
    if (val === 2) return C64_PALETTE[sprite.spriteColor]?.hex ?? '#75CEC8';
    return C64_PALETTE[sprite.mcColor2]?.hex ?? '#813338';
  };

  const bgHex = C64_PALETTE[sprite.bgColor]?.hex ?? '#2E2C9B';

  const { pythonCode, jsonCode, asmCode, activePixels } = useMemo(() => {
    const count = sprite.pixels.reduce((acc, r) => acc + r.filter((v) => v > 0).length, 0);
    const bytes = formatSpriteBytes(sprite);
    const asmLines = [`${(sprite.name || 'sprite_0').replace(/[^a-zA-Z0-9_]/g, '_')}:`];
    for (let y = 0; y < SPRITE_H; y++) {
      const row = bytes.slice(y * 3, y * 3 + 3).map((b) => '$' + b.toString(16).toUpperCase().padStart(2, '0'));
      asmLines.push(`    .byte ${row.join(', ')}`);
    }
    asmLines.push(`    .byte $00  ; padding allineamento 64 byte`);

    return {
      pythonCode: formatSpritePython(sprite),
      jsonCode: formatSpriteJson(sprite),
      asmCode: asmLines.join('\n'),
      activePixels: count,
    };
  }, [sprite]);

  const activeCode =
    outputMode === 'python' ? pythonCode : outputMode === 'json' ? jsonCode : asmCode;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSave = () => {
    onSaveToRepo(pythonCode, sprite.name);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleSendToIde = () => {
    const safe = (sprite.name || 'sprite_0').replace(/[^a-zA-Z0-9_]/g, '_');
    onOpenInIde(`examples/${safe}.py`, pythonCode);
  };

  const handleImportPng = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPngError(null);
    try {
      const { rgba, width, height } = await decodeImageFileToRgba(file);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'sprite_png';
      const imported = rgbaToSpriteAsset(rgba, width, height, {
        name: baseName,
        multicolor: sprite.multicolor,
      });
      onChangeSprites([...sprites, imported]);
      setSelectedId(imported.id);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'Errore importazione PNG.');
    }
  };

  return (
    <div className="space-y-6" onMouseUp={stopPainting} onMouseLeave={stopPainting}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">SpritePad</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Editor sprite C64 (Hi-Res 24×21 e Multicolor 12×21, 64 byte) con import PNG e export diretto per{' '}
            <code className="font-mono text-xs text-ink">SpriteAssetImporter</code>.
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
            onClick={handleSendToIde}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-4 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Apri nell&apos;IDE
          </button>
        </div>
      </div>

      {/* Multi-sprite bank strip */}
      <div className="rounded-xl border border-line bg-surface p-3 flex items-center gap-2 overflow-x-auto">
        {sprites.map((sp) => {
          const isSel = sp.id === sprite.id;
          const spW = sp.multicolor ? SPRITE_MC_W : SPRITE_W;
          const spBg = C64_PALETTE[sp.bgColor]?.hex ?? '#000';
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => setSelectedId(sp.id)}
              className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer shrink-0 ${
                isSel
                  ? 'border-cobalt bg-cobalt-soft'
                  : 'border-line bg-canvas hover:bg-surface-muted'
              }`}
            >
              <div
                className="grid rounded-sm p-0.5 border border-line/60"
                style={{
                  backgroundColor: spBg,
                  gridTemplateColumns: `repeat(${spW}, ${sp.multicolor ? 2 : 1}px)`,
                  gridTemplateRows: `repeat(${SPRITE_H}, 1px)`,
                }}
              >
                {sp.pixels.map((row, y) =>
                  row.slice(0, spW).map((v, x) => {
                    let color = 'transparent';
                    if (v > 0) {
                      if (!sp.multicolor) color = C64_PALETTE[sp.spriteColor]?.hex ?? '#fff';
                      else if (v === 1) color = C64_PALETTE[sp.mcColor1]?.hex ?? '#fff';
                      else if (v === 2) color = C64_PALETTE[sp.spriteColor]?.hex ?? '#75CEC8';
                      else color = C64_PALETTE[sp.mcColor2]?.hex ?? '#813338';
                    }
                    return <span key={`${y}-${x}`} style={{ backgroundColor: color }} />;
                  })
                )}
              </div>
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-ink truncate">{sp.name}</p>
                <p className="text-[10px] text-ink-muted">
                  {sp.multicolor ? 'MC 12×21' : 'Hi-Res 24×21'}
                </p>
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={addSprite}
          className="inline-flex h-12 items-center gap-1 rounded-lg border border-dashed border-line px-3 text-xs font-medium text-ink-muted hover:border-cobalt hover:text-cobalt cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuovo
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Canvas */}
        <div className="lg:col-span-7 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => toggleMulticolor(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  !sprite.multicolor ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                }`}
              >
                Hi-Res 24×21
              </button>
              <button
                type="button"
                onClick={() => toggleMulticolor(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  sprite.multicolor ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                }`}
              >
                Multicolor 12×21
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={flipHorizontal}
                title="Specchia orizzontale"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <FlipHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={flipVertical}
                title="Specchia verticale"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <FlipVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(0, -1)}
                title="Sposta a sinistra"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(0, 1)}
                title="Sposta a destra"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(-1, 0)}
                title="Sposta in alto"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(1, 0)}
                title="Sposta in basso"
                className="rounded-md border border-line p-1.5 text-ink hover:bg-surface-muted cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={clearSprite}
                title="Pulisci sprite"
                className="rounded-md border border-line p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {sprite.multicolor && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-muted font-medium">Pennello:</span>
              {[
                { idx: 0, label: '0 Sfondo', color: bgHex },
                { idx: 1, label: '1 MC1', color: C64_PALETTE[sprite.mcColor1]?.hex ?? '#fff' },
                { idx: 2, label: '2 Sprite', color: C64_PALETTE[sprite.spriteColor]?.hex ?? '#75CEC8' },
                { idx: 3, label: '3 MC2', color: C64_PALETTE[sprite.mcColor2]?.hex ?? '#813338' },
              ].map((sw) => (
                <button
                  key={sw.idx}
                  type="button"
                  onClick={() => setPaintIndex(sw.idx)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                    paintIndex === sw.idx
                      ? 'border-cobalt bg-cobalt-soft font-medium text-ink'
                      : 'border-line bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-xs border border-black/20"
                    style={{ backgroundColor: sw.color }}
                  />
                  {sw.label}
                </button>
              ))}
            </div>
          )}

          {/* Interactive grid */}
          <div
            className="select-none rounded-lg border border-line p-2 overflow-x-auto"
            style={{ backgroundColor: bgHex }}
          >
            <div
              className="mx-auto grid gap-px"
              style={{
                gridTemplateColumns: `repeat(${width}, minmax(${sprite.multicolor ? '22px' : '12px'}, 1fr))`,
                maxWidth: '520px',
              }}
            >
              {sprite.pixels.map((row, y) =>
                row.slice(0, width).map((val, x) => (
                  <div
                    key={`${y}-${x}`}
                    onMouseDown={() => handlePointerDown(y, x)}
                    onMouseEnter={() => handlePointerEnter(y, x)}
                    className={`${sprite.multicolor ? 'aspect-[2/1]' : 'aspect-square'} cursor-crosshair`}
                    style={{
                      backgroundColor: val > 0 ? colorHexForValue(val) : 'rgba(255,255,255,0.08)',
                    }}
                  />
                ))
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-ink-muted">Nome</span>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={sprite.name}
                  onChange={(e) => updateCurrent((s) => ({ ...s, name: e.target.value }))}
                  className="w-full min-w-0 rounded-lg border border-line bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
                />
                {sprites.length > 1 && (
                  <button
                    type="button"
                    onClick={deleteSprite}
                    title="Elimina frame"
                    className="rounded-lg border border-line px-2 text-ink-muted hover:bg-surface-muted hover:text-red-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-ink-muted">Colore sprite</span>
              <select
                value={sprite.spriteColor}
                onChange={(e) => updateCurrent((s) => ({ ...s, spriteColor: Number(e.target.value) }))}
                className="w-full rounded-lg border border-line bg-canvas px-2 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-ink-muted">
                {sprite.multicolor ? 'MC1 (Bit 01)' : 'Sfondo'}
              </span>
              <select
                value={sprite.multicolor ? sprite.mcColor1 : sprite.bgColor}
                onChange={(e) =>
                  updateCurrent((s) =>
                    s.multicolor
                      ? { ...s, mcColor1: Number(e.target.value) }
                      : { ...s, bgColor: Number(e.target.value) }
                  )
                }
                className="w-full rounded-lg border border-line bg-canvas px-2 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.index} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            {sprite.multicolor ? (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-ink-muted">MC2 (Bit 11)</span>
                <select
                  value={sprite.mcColor2}
                  onChange={(e) => updateCurrent((s) => ({ ...s, mcColor2: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-line bg-canvas px-2 py-1.5 text-xs text-ink focus:border-cobalt focus:outline-none"
                >
                  {C64_PALETTE.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.index} — {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="flex items-end pb-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                {activePixels} px · 64 byte
              </div>
            )}
          </div>
        </div>

        {/* Preview + Export */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-ink-muted">Anteprima proporzioni reali</p>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {activePixels} px · 64 byte
              </span>
            </div>
            <div className="flex items-center gap-5">
              {[1, 2].map((scale) => (
                <div
                  key={scale}
                  className="flex h-20 w-24 items-center justify-center rounded-lg border border-line"
                  style={{ backgroundColor: bgHex }}
                >
                  <div
                    className="grid"
                    style={{
                      gridTemplateColumns: `repeat(${width}, ${(sprite.multicolor ? 2 : 1) * scale}px)`,
                      gridTemplateRows: `repeat(${SPRITE_H}, ${scale}px)`,
                    }}
                  >
                    {sprite.pixels.map((r, y) =>
                      r.slice(0, width).map((val, x) => (
                        <span
                          key={`${y}-${x}`}
                          style={{ backgroundColor: colorHexForValue(val) }}
                        />
                      ))
                    )}
                  </div>
                </div>
              ))}
              <div className="text-xs text-ink-muted space-y-1 font-mono tabular-nums">
                <p>Scala 1× / 2×</p>
                <p>24 × 21 px eq.</p>
                <p>3 byte / riga</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface overflow-hidden">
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
            <pre className="studio-scroll max-h-[380px] overflow-auto bg-code-bg p-4 font-mono text-[11px] leading-5 text-code-ink">
              <code>{activeCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
