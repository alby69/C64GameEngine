import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Sparkles, Wand2, X } from 'lucide-react';
import {
  C64_PALETTES,
  C64AssetMode,
  C64DitherMode,
  C64FitMode,
  C64PaletteId,
  C64ResampleMode,
  RgbaBuffer,
  SpriteConvertOutput,
  convertRgbaToC64Sprite,
} from '../utils/c64AssetIR';

interface AssetImportModalProps {
  fileName: string;
  rgba: RgbaBuffer;
  initialMode: C64AssetMode;
  onApply: (result: SpriteConvertOutput) => void;
  onClose: () => void;
}

export const AssetImportModal: React.FC<AssetImportModalProps> = ({
  fileName,
  rgba,
  initialMode,
  onApply,
  onClose,
}) => {
  const [mode, setMode] = useState<C64AssetMode>(initialMode);
  const [fit, setFit] = useState<C64FitMode>(() =>
    (rgba.width === 24 && rgba.height === 21) || (initialMode === 'multicolor' && rgba.width === 12 && rgba.height === 21)
      ? 'pixel-exact'
      : 'contain'
  );
  const [resample, setResample] = useState<C64ResampleMode>('nearest');
  const [dither, setDither] = useState<C64DitherMode>('none');
  const [palette, setPalette] = useState<C64PaletteId>('studio');
  const [alphaThreshold, setAlphaThreshold] = useState<number>(64);
  const [useTransparentKey, setUseTransparentKey] = useState<boolean>(false);
  const [transparentHex, setTransparentHex] = useState<string>('#000000');
  const [showErrorMap, setShowErrorMap] = useState<boolean>(true);

  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const c64CanvasRef = useRef<HTMLCanvasElement | null>(null);

  const conversion = useMemo<SpriteConvertOutput>(() => {
    return convertRgbaToC64Sprite(rgba, {
      id: fileName.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]+/gi, '_').toLowerCase() || 'spr_png',
      mode,
      fit,
      resample,
      dither,
      palette,
      alphaThreshold,
      transparentColorHex: useTransparentKey ? transparentHex : undefined,
      sourceRef: fileName,
    });
  }, [rgba, fileName, mode, fit, resample, dither, palette, alphaThreshold, useTransparentKey, transparentHex]);

  // Renderizza Originale campionata e Anteprima C64 reali affiancate con mappa errori (GFX-CNV-11)
  useEffect(() => {
    const scaleX = conversion.mode === 'multicolor' ? 16 : 8;
    const scaleY = 8;
    const w = conversion.mode === 'multicolor' ? 12 : 24;
    const h = 21;

    const origCanvas = origCanvasRef.current;
    if (origCanvas) {
      const ctx = origCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, origCanvas.width, origCanvas.height);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = conversion.sampledBuffer.data[idx];
            const g = conversion.sampledBuffer.data[idx + 1];
            const b = conversion.sampledBuffer.data[idx + 2];
            const a = conversion.sampledBuffer.data[idx + 3];
            ctx.fillStyle = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
            ctx.fillRect(x * scaleX, y * scaleY, scaleX, scaleY);
          }
        }
      }
    }

    const c64Canvas = c64CanvasRef.current;
    if (c64Canvas) {
      const ctx = c64Canvas.getContext('2d');
      if (ctx) {
        const pal = C64_PALETTES[palette];
        ctx.fillStyle = '#0d1117';
        ctx.fillRect(0, 0, c64Canvas.width, c64Canvas.height);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const val = conversion.pixels[y]?.[x] ?? 0;
            if (val > 0) {
              let cId = conversion.primaryColor;
              if (conversion.mode === 'multicolor') {
                if (val === 1) cId = conversion.mcol0;
                else if (val === 3) cId = conversion.mcol1;
                else cId = conversion.primaryColor;
              }
              ctx.fillStyle = pal[cId]?.hex ?? '#FFFFFF';
              ctx.fillRect(x * scaleX, y * scaleY, scaleX, scaleY);
            } else {
              // Scacchiera trasparenza
              ctx.fillStyle = (x + y) % 2 === 0 ? '#161b26' : '#1d2433';
              ctx.fillRect(x * scaleX, y * scaleY, scaleX, scaleY);
            }
            if (showErrorMap && conversion.errorMask[y]?.[x]) {
              ctx.strokeStyle = 'rgba(248, 81, 73, 0.9)';
              ctx.lineWidth = 1.5;
              ctx.strokeRect(x * scaleX + 1, y * scaleY + 1, scaleX - 2, scaleY - 2);
            }
          }
        }
      }
    }
  }, [conversion, palette, showErrorMap]);

  const handleAutoFix = () => {
    if (conversion.mode === 'hires' && conversion.distinctColors > 1) {
      setMode('multicolor');
      setResample('area-average');
      return;
    }
    if (conversion.errorPixels > 16 && dither === 'none') {
      setDither('ordered');
      setResample('area-average');
      return;
    }
    setFit('contain');
    setPalette('pepto');
  };

  const maxAllowedColors = mode === 'hires' ? 1 : 3;
  const pal = C64_PALETTES[palette];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importazione e quantizzazione PNG su VIC-II"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#2a3347] bg-[#161b26] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-[#2a3347] flex items-center justify-between bg-[#111622]">
          <div>
            <h3 className="text-base font-semibold text-white">
              Importazione Sprite PNG → C64 ({fileName})
            </h3>
            <p className="text-xs text-[#8b949e] mt-0.5">
              Sorgente {rgba.width}×{rgba.height}px · Quantizzazione CIE Lab con nero reale valido ($00)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#2a3347] text-[#8b949e] hover:text-white"
            aria-label="Chiudi finestra importazione"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Visual Side-by-Side Comparison + Error Map */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-[#2a3347] bg-[#0d1117] p-3 space-y-2">
                <div className="text-xs font-medium text-[#8b949e]">
                  Originale campionata ({mode === 'multicolor' ? '12×21' : '24×21'})
                </div>
                <canvas
                  ref={origCanvasRef}
                  width={192}
                  height={168}
                  className="w-full rounded border border-[#242c3d] bg-[#161b26]"
                />
              </div>

              <div className="rounded-lg border border-[#2a3347] bg-[#0d1117] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-[#79c0ff]">
                  <span>Anteprima C64 reale</span>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#f85149] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showErrorMap}
                      onChange={(e) => setShowErrorMap(e.target.checked)}
                      className="rounded border-[#2a3347]"
                    />
                    Mappa errori ({conversion.errorPixels})
                  </label>
                </div>
                <canvas
                  ref={c64CanvasRef}
                  width={192}
                  height={168}
                  className="w-full rounded border border-[#242c3d]"
                />
              </div>
            </div>

            {/* Palette & Shared MCOL summary */}
            <div className="rounded-lg border border-[#2a3347] bg-[#0d1117] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#c9d1d9]">
                  <span
                    className="w-3.5 h-3.5 rounded border border-white/20"
                    style={{ backgroundColor: pal[conversion.primaryColor]?.hex }}
                  />
                  Proprio: <strong className="text-white">{pal[conversion.primaryColor]?.name}</strong>
                </span>
                {mode === 'multicolor' && (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[#c9d1d9]">
                      <span
                        className="w-3.5 h-3.5 rounded border border-white/20"
                        style={{ backgroundColor: pal[conversion.mcol0]?.hex }}
                      />
                      MCOL0: <strong className="text-white">{pal[conversion.mcol0]?.name}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#c9d1d9]">
                      <span
                        className="w-3.5 h-3.5 rounded border border-white/20"
                        style={{ backgroundColor: pal[conversion.mcol1]?.hex }}
                      />
                      MCOL1: <strong className="text-white">{pal[conversion.mcol1]?.name}</strong>
                    </span>
                  </>
                )}
              </div>

              <span
                className={`inline-flex items-center gap-1 font-mono ${
                  conversion.distinctColors <= maxAllowedColors ? 'text-[#7ee787]' : 'text-[#f2cc60]'
                }`}
              >
                {conversion.distinctColors <= maxAllowedColors ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                Colori {conversion.distinctColors}/{maxAllowedColors}
              </span>
            </div>

            {/* Constraint issues & Auto-Fix */}
            {conversion.asset.constraints.issues.length > 0 && (
              <div className="rounded-lg border border-[#d29922]/50 bg-[#2a2112] p-3 space-y-2 text-xs">
                {conversion.asset.constraints.issues.map((issue, idx) => (
                  <div key={idx} className="text-[#f2cc60]">
                    <span className="font-mono font-semibold mr-1.5">{issue.code}</span>
                    {issue.message} <span className="text-[#c9d1d9]">{issue.suggestion}</span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleAutoFix}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-medium text-white"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Correggi automaticamente
                </button>
              </div>
            )}
          </div>

          {/* Right: Conversion Parameters */}
          <div className="lg:col-span-5 space-y-3 text-xs">
            <div>
              <label className="block text-[#8b949e] mb-1">Modalità VIC-II</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('hires')}
                  className={`py-2 rounded border font-medium ${
                    mode === 'hires'
                      ? 'bg-[#232d42] border-[#4f6df5] text-white'
                      : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e]'
                  }`}
                >
                  Hires 24×21 (1 col.)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('multicolor')}
                  className={`py-2 rounded border font-medium ${
                    mode === 'multicolor'
                      ? 'bg-[#232d42] border-[#4f6df5] text-white'
                      : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e]'
                  }`}
                >
                  Multicolor 12×21 (3 col.)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#8b949e] mb-1">Adattamento (Fit)</label>
                <select
                  value={fit}
                  onChange={(e) => setFit(e.target.value as C64FitMode)}
                  className="w-full px-2.5 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-white"
                >
                  <option value="pixel-exact">Pixel-exact</option>
                  <option value="contain">Contain (intero)</option>
                  <option value="cover">Cover (ritaglio)</option>
                  <option value="stretch">Stretch</option>
                </select>
              </div>

              <div>
                <label className="block text-[#8b949e] mb-1">Campionamento</label>
                <select
                  value={resample}
                  onChange={(e) => setResample(e.target.value as C64ResampleMode)}
                  className="w-full px-2.5 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-white"
                >
                  <option value="nearest">Nearest (pixel art)</option>
                  <option value="area-average">Area-average</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#8b949e] mb-1">Palette C64</label>
                <select
                  value={palette}
                  onChange={(e) => setPalette(e.target.value as C64PaletteId)}
                  className="w-full px-2.5 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-white"
                >
                  <option value="studio">Studio Default</option>
                  <option value="pepto">Pepto / Colodore</option>
                  <option value="vice">VICE Reference</option>
                </select>
              </div>

              <div>
                <label className="block text-[#8b949e] mb-1">Dithering</label>
                <select
                  value={dither}
                  onChange={(e) => setDither(e.target.value as C64DitherMode)}
                  className="w-full px-2.5 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-white"
                >
                  <option value="none">Nessuno (default)</option>
                  <option value="ordered">Ordinato 2×2 (Bayer)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[#8b949e] mb-1">
                <span>Soglia alpha trasparenza</span>
                <span className="font-mono text-white">{alphaThreshold}</span>
              </div>
              <input
                type="range"
                min={1}
                max={254}
                value={alphaThreshold}
                onChange={(e) => setAlphaThreshold(Number(e.target.value))}
                className="w-full accent-[#4f6df5]"
              />
            </div>

            <div className="rounded border border-[#2a3347] bg-[#0d1117] p-2.5 space-y-2">
              <label className="flex items-center gap-2 text-[#c9d1d9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useTransparentKey}
                  onChange={(e) => setUseTransparentKey(e.target.checked)}
                />
                <span>Colore trasparente esplicito (immagini senza alpha)</span>
              </label>
              {useTransparentKey && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={transparentHex}
                    onChange={(e) => setTransparentHex(e.target.value)}
                    className="h-7 w-10 rounded border border-[#2a3347] bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-[#8b949e]">{transparentHex}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#2a3347] bg-[#111622] flex items-center justify-between gap-3">
          <span className="text-xs text-[#8b949e]">
            Output conforme <code className="text-[#7ee787]">c64asset/1</code> · {conversion.errorPixels} pixel approssimati
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-[#2a3347] text-xs text-[#c9d1d9] hover:text-white"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => onApply(conversion)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Applica nello Sprite Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
