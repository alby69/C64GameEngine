import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Eraser, FlipHorizontal, FlipVertical, RotateCcw, Save } from 'lucide-react';
import { C64_PALETTE, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import {
  createEmptySpriteGrid,
  downloadTextFile,
  parseSpritesFromAsm,
  spriteGridToAcmeAsm,
} from '../utils/c64Utils';

interface SpriteStudioViewProps {
  activeProject: GameProject;
  onSaveSpriteToProject: (projectId: string, label: string, asmBlock: string) => void;
}

export const SpriteStudioView: React.FC<SpriteStudioViewProps> = ({
  activeProject,
  onSaveSpriteToProject,
}) => {
  const spriteSource =
    activeProject.files.find((f) => f.name.includes('sprites'))?.content ?? SI_SPRITES_RAW;

  const parsedSprites = useMemo(() => parseSpritesFromAsm(spriteSource), [spriteSource]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [label, setLabel] = useState(parsedSprites[0]?.label ?? 'sprite_player');
  const [pixels, setPixels] = useState<number[][]>(
    () => parsedSprites[0]?.pixels ?? createEmptySpriteGrid()
  );
  const [colorId, setColorId] = useState<number>(parsedSprites[0]?.defaultColor ?? 13);
  const [bgColorId, setBgColorId] = useState<number>(0);
  const [isDrawing, setIsDrawing] = useState<0 | 1 | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const loadPreset = (idx: number) => {
    const sp = parsedSprites[idx];
    if (!sp) return;
    setSelectedIdx(idx);
    setLabel(sp.label);
    setPixels(sp.pixels.map((row) => [...row]));
    setColorId(sp.defaultColor);
  };

  const togglePixel = (r: number, c: number, forceVal?: 0 | 1) => {
    setPixels((prev) =>
      prev.map((row, ri) =>
        ri !== r ? row : row.map((v, ci) => (ci !== c ? v : forceVal ?? (v ? 0 : 1)))
      )
    );
  };

  const flipHorizontal = () => {
    setPixels((prev) => prev.map((row) => [...row].reverse()));
  };

  const flipVertical = () => {
    setPixels((prev) => [...prev].reverse());
  };

  const invertPixels = () => {
    setPixels((prev) => prev.map((row) => row.map((v) => (v ? 0 : 1))));
  };

  const generatedAsm = useMemo(
    () => spriteGridToAcmeAsm(label || 'sprite_custom', pixels, selectedIdx),
    [label, pixels, selectedIdx]
  );

  const spriteHex = C64_PALETTE[colorId]?.hex ?? '#94E089';
  const bgHex = C64_PALETTE[bgColorId]?.hex ?? '#000000';

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedAsm).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveToProject = () => {
    onSaveSpriteToProject(activeProject.id, label, generatedAsm);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Sprite Studio 24×21 (VIC-II Hires)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Modifica gli sprite reali di <code className="text-[#ffa657]">{activeProject.title}</code> o disegna nuovi
            blocchi da 64 byte pronti per <code className="text-[#7ee787]">sprite_set_frame</code>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveToProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Salvato nel progetto' : 'Salva nel Progetto'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preset & Palette column */}
        <aside className="lg:col-span-3 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-5">
          <div>
            <div className="text-xs font-semibold text-[#8b949e] mb-2">
              Sprite caricati ({parsedSprites.length})
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {parsedSprites.map((sp, idx) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => loadPreset(idx)}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono flex items-center justify-between transition-colors ${
                    selectedIdx === idx
                      ? 'bg-[#232d42] text-white'
                      : 'text-[#8b949e] hover:text-white hover:bg-[#1c2333]'
                  }`}
                >
                  <span className="truncate">{sp.label}</span>
                  <span className="text-[11px] text-[#d2a8ff]">{sp.blockHex}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Colore Sprite: <span className="text-white">{C64_PALETTE[colorId]?.name}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColorId(c.id)}
                  title={c.constant}
                  className={`h-6 rounded border ${
                    colorId === c.id ? 'border-white scale-110 ring-1 ring-white' : 'border-[#2a3347]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Sfondo Anteprima: <span className="text-white">{C64_PALETTE[bgColorId]?.name}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBgColorId(c.id)}
                  title={c.constant}
                  className={`h-6 rounded border ${
                    bgColorId === c.id ? 'border-white scale-110 ring-1 ring-white' : 'border-[#2a3347]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </aside>

        {/* Pixel Grid Editor */}
        <section
          className="lg:col-span-5 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 flex flex-col gap-4"
          onMouseUp={() => setIsDrawing(null)}
          onMouseLeave={() => setIsDrawing(null)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              aria-label="Nome label sprite"
              className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-xs text-[#ffa657] focus:outline-none focus:border-[#4f6df5]"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={flipHorizontal}
                title="Specchia orizzontalmente"
                className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={flipVertical}
                title="Specchia verticalmente"
                className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <FlipVertical className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={invertPixels}
                title="Inverti pixel"
                className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                Inverti
              </button>
              <button
                type="button"
                onClick={() => setPixels(createEmptySpriteGrid())}
                title="Pulisci griglia"
                className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <Eraser className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => loadPreset(selectedIdx)}
                title="Ripristina sprite"
                className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 24x21 Grid */}
          <div
            className="select-none rounded border border-[#2a3347] p-2 mx-auto"
            style={{ backgroundColor: bgHex }}
          >
            <div
              className="grid gap-[1px]"
              style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
            >
              {pixels.map((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`${r}-${c}`}
                    onMouseDown={() => {
                      const nextVal: 0 | 1 = val ? 0 : 1;
                      setIsDrawing(nextVal);
                      togglePixel(r, c, nextVal);
                    }}
                    onMouseEnter={() => {
                      if (isDrawing !== null) {
                        togglePixel(r, c, isDrawing);
                      }
                    }}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 cursor-crosshair ${
                      c === 7 || c === 15 ? 'border-r border-[#ffffff]/15' : ''
                    }`}
                    style={{
                      backgroundColor: val ? spriteHex : 'rgba(255,255,255,0.03)',
                    }}
                  />
                ))
              )}
            </div>
          </div>

          {/* 1x & 2x Preview */}
          <div className="flex items-center justify-between pt-2 border-t border-[#2a3347]">
            <span className="text-xs text-[#8b949e]">Anteprima reale (1x e 2x):</span>
            <div className="flex items-center gap-4">
              <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(24, 1px)' }}>
                  {pixels.flatMap((row, r) =>
                    row.map((v, c) => (
                      <div
                        key={`p1-${r}-${c}`}
                        style={{ width: 1, height: 1, backgroundColor: v ? spriteHex : 'transparent' }}
                      />
                    ))
                  )}
                </div>
              </div>
              <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(24, 2px)' }}>
                  {pixels.flatMap((row, r) =>
                    row.map((v, c) => (
                      <div
                        key={`p2-${r}-${c}`}
                        style={{ width: 2, height: 2, backgroundColor: v ? spriteHex : 'transparent' }}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ACME Output */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#e6edf3]">Output ACME (64 byte)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiato' : 'Copia'}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`${label || 'sprite'}.asm`, generatedAsm)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                .asm
              </button>
            </div>
          </div>
          <pre className="flex-1 p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-[460px]">
            {generatedAsm}
          </pre>
        </aside>
      </div>
    </div>
  );
};
