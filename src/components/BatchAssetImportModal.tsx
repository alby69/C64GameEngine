import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderOpen, Layers, Sparkles, X } from 'lucide-react';
import {
  C64_PALETTES,
  C64AssetMode,
  C64DitherMode,
  C64PaletteId,
  RgbaBuffer,
  SpriteConvertOutput,
  TilesetConvertOutput,
  convertRgbaSetToC64Sprites,
  convertRgbaToC64Tileset,
} from '../utils/c64AssetIR';

export interface BatchPngItem {
  id: string;
  fileName: string;
  rgba: RgbaBuffer;
}

interface BatchAssetImportModalProps {
  items: BatchPngItem[];
  initialTab: 'sprites' | 'tileset';
  initialMode: C64AssetMode;
  onApplySprites?: (results: SpriteConvertOutput[], sharedColors: [number, number]) => void;
  onApplyTileset?: (output: TilesetConvertOutput) => void;
  onClose: () => void;
}

const SpriteMiniPreview: React.FC<{
  result: SpriteConvertOutput;
  palette: C64PaletteId;
}> = ({ result, palette }) => {
  const pal = C64_PALETTES[palette];
  const cols = result.mode === 'multicolor' ? 12 : 24;
  return (
    <div
      className="grid border border-[#242c3d] bg-[#0d1117] rounded overflow-hidden mx-auto"
      style={{
        gridTemplateColumns: `repeat(${cols}, ${result.mode === 'multicolor' ? 6 : 3}px)`,
        width: 72,
        height: 63,
      }}
    >
      {result.pixels.flatMap((row, y) =>
        row.slice(0, cols).map((val, x) => {
          let bg = 'transparent';
          if (val > 0) {
            const cId =
              result.mode === 'multicolor'
                ? val === 1
                  ? result.mcol0
                  : val === 3
                  ? result.mcol1
                  : result.primaryColor
                : result.primaryColor;
            bg = pal[cId]?.hex ?? '#fff';
          }
          return (
            <div
              key={`${y}-${x}`}
              style={{
                width: result.mode === 'multicolor' ? 6 : 3,
                height: 3,
                backgroundColor: bg,
              }}
            />
          );
        })
      )}
    </div>
  );
};

export const BatchAssetImportModal: React.FC<BatchAssetImportModalProps> = ({
  items,
  initialTab,
  initialMode,
  onApplySprites,
  onApplyTileset,
  onClose,
}) => {
  const [tab, setTab] = useState<'sprites' | 'tileset'>(initialTab);
  const [mode, setMode] = useState<C64AssetMode>(initialMode);
  const [palette, setPalette] = useState<C64PaletteId>('studio');
  const [dither, setDither] = useState<C64DitherMode>('none');
  const [deduplicate, setDeduplicate] = useState(true);
  const [detectFlips, setDetectFlips] = useState(false);

  const spriteBatch = useMemo(() => {
    if (tab !== 'sprites' || items.length === 0) return null;
    return convertRgbaSetToC64Sprites(
      items.map((it) => ({ id: it.id, buffer: it.rgba })),
      {
        mode,
        fit: 'contain',
        resample: 'nearest',
        dither,
        palette,
        alphaThreshold: 64,
      }
    );
  }, [tab, items, mode, dither, palette]);

  const tilesetOut = useMemo(() => {
    if (tab !== 'tileset' || items.length === 0) return null;
    const first = items[0];
    return convertRgbaToC64Tileset(first.rgba, {
      id: first.id,
      mode,
      palette,
      deduplicate,
      detectFlips,
      maxChars: 256,
      sourceRef: first.fileName,
    });
  }, [tab, items, mode, palette, deduplicate, detectFlips]);

  const pal = C64_PALETTES[palette];
  const hasChr002 = tilesetOut?.issues.some((i) => i.code === 'CHR-002') ?? false;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importazione Batch Multi-PNG e Tileset C64"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#2a3347] bg-[#161b26] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-[#2a3347] flex items-center justify-between bg-[#111622]">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#79c0ff]" />
              Importazione Batch &amp; Tileset ({items.length} file PNG)
            </h3>
            <p className="text-xs text-[#8b949e] mt-0.5">
              Quantizzazione multi-sprite con MCOL0/MCOL1 condivisi o estrazione tileset deduplicato ≤ 256 char (CHR-002)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#2a3347] text-[#8b949e] hover:text-white"
            aria-label="Chiudi batch import"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347] text-xs">
              {onApplySprites && (
                <button
                  type="button"
                  onClick={() => setTab('sprites')}
                  className={`px-3 py-1.5 rounded font-medium ${
                    tab === 'sprites' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
                  }`}
                >
                  Batch Sprite ({items.length})
                </button>
              )}
              {onApplyTileset && (
                <button
                  type="button"
                  onClick={() => setTab('tileset')}
                  className={`px-3 py-1.5 rounded font-medium ${
                    tab === 'tileset' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
                  }`}
                >
                  Tileset 8×8 / 4×8 (CHR-002)
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as C64AssetMode)}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-white"
              >
                <option value="hires">Hires</option>
                <option value="multicolor">Multicolor</option>
              </select>
              <select
                value={palette}
                onChange={(e) => setPalette(e.target.value as C64PaletteId)}
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-white"
              >
                <option value="studio">Palette Studio</option>
                <option value="pepto">Palette Pepto</option>
                <option value="vice">Palette VICE</option>
              </select>
              {tab === 'sprites' ? (
                <select
                  value={dither}
                  onChange={(e) => setDither(e.target.value as C64DitherMode)}
                  className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-white"
                >
                  <option value="none">Dither: Nessuno</option>
                  <option value="ordered">Dither: Bayer 2×2</option>
                </select>
              ) : (
                <>
                  <label className="inline-flex items-center gap-1.5 text-[#c9d1d9] px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117]">
                    <input
                      type="checkbox"
                      checked={deduplicate}
                      onChange={(e) => setDeduplicate(e.target.checked)}
                    />
                    Deduplica tile
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[#c9d1d9] px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117]">
                    <input
                      type="checkbox"
                      checked={detectFlips}
                      onChange={(e) => setDetectFlips(e.target.checked)}
                    />
                    Specchiature H/V
                  </label>
                </>
              )}
            </div>
          </div>

          {tab === 'sprites' && spriteBatch && (
            <div className="space-y-3">
              {mode === 'multicolor' && (
                <div className="p-2.5 rounded border border-[#2a3347] bg-[#0d1117] flex items-center gap-4 text-xs">
                  <span className="text-[#8b949e]">Colori comuni ottimizzati sull’insieme:</span>
                  <span className="inline-flex items-center gap-1.5 text-white font-mono">
                    <span
                      className="w-3.5 h-3.5 rounded border border-white/20"
                      style={{ backgroundColor: pal[spriteBatch.sharedColors[0]]?.hex }}
                    />
                    MCOL0: {pal[spriteBatch.sharedColors[0]]?.name}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-white font-mono">
                    <span
                      className="w-3.5 h-3.5 rounded border border-white/20"
                      style={{ backgroundColor: pal[spriteBatch.sharedColors[1]]?.hex }}
                    />
                    MCOL1: {pal[spriteBatch.sharedColors[1]]?.name}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 max-h-80 overflow-y-auto pr-1">
                {spriteBatch.results.map((res, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded border border-[#242c3d] bg-[#0d1117] text-center space-y-1.5"
                  >
                    <SpriteMiniPreview result={res} palette={palette} />
                    <div className="text-[11px] font-mono text-white truncate">{res.asset.id}</div>
                    <div className="text-[10px] text-[#8b949e]">
                      err {res.errorPixels}px · {pal[res.primaryColor]?.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'tileset' && tilesetOut && (
            <div className="space-y-3">
              <div className="p-3 rounded border border-[#2a3347] bg-[#0d1117] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#79c0ff]" />
                  <span>
                    Griglia <strong>{tilesetOut.cellCols}×{tilesetOut.cellRows}</strong> ({tilesetOut.totalCells} celle) →{' '}
                    <strong className={hasChr002 ? 'text-[#f85149]' : 'text-[#7ee787]'}>
                      {tilesetOut.uniqueCount}/256 tile unici
                    </strong>
                  </span>
                </div>
                {hasChr002 ? (
                  <span className="inline-flex items-center gap-1 text-[#f85149] font-mono">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    CHR-002: oltre 256 char
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#7ee787] font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Entro 2048 B ($3000)
                  </span>
                )}
              </div>

              {tilesetOut.issues.length > 0 && (
                <div className="p-2.5 rounded border border-[#d29922]/50 bg-[#2a2112] text-xs text-[#f2cc60] space-y-1">
                  {tilesetOut.issues.map((issue, idx) => (
                    <div key={idx}>
                      <span className="font-mono font-semibold mr-1.5">{issue.code}</span>
                      {issue.message}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-2 max-h-64 overflow-y-auto pr-1">
                {tilesetOut.tiles.slice(0, 72).map((t) => (
                  <div
                    key={t.id}
                    className="p-1.5 rounded border border-[#242c3d] bg-[#0d1117] flex flex-col items-center gap-1"
                  >
                    <div
                      className="grid"
                      style={{ gridTemplateColumns: `repeat(${t.pixels[0]?.length || 8}, 3px)` }}
                    >
                      {t.pixels.flatMap((row, y) =>
                        row.map((v, x) => (
                          <div
                            key={`${y}-${x}`}
                            style={{
                              width: 3,
                              height: 3,
                              backgroundColor: v ? pal[t.cellColor]?.hex ?? '#fff' : '#111622',
                            }}
                          />
                        ))
                      )}
                    </div>
                    <span className="text-[9px] font-mono text-[#8b949e]">
                      ${t.id.toString(16).toUpperCase().padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#2a3347] bg-[#111622] flex items-center justify-between gap-3">
          <span className="text-xs text-[#8b949e]">
            Output conforme <code className="text-[#7ee787]">c64asset/1</code>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-[#2a3347] text-xs text-[#c9d1d9] hover:text-white"
            >
              Annulla
            </button>
            {tab === 'sprites' && spriteBatch && onApplySprites && (
              <button
                type="button"
                onClick={() => onApplySprites(spriteBatch.results, spriteBatch.sharedColors)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Importa {spriteBatch.results.length} Sprite nel Progetto
              </button>
            )}
            {tab === 'tileset' && tilesetOut && onApplyTileset && (
              <button
                type="button"
                disabled={hasChr002}
                onClick={() => onApplyTileset(tilesetOut)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-40 text-xs font-semibold text-white"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Importa {tilesetOut.uniqueCount} Tile nel Charset
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
