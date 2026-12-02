import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Download,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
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

const STAMP_PATTERNS: Record<string, string[]> = {
  Navicella: [
    '...........##...........',
    '..........####..........',
    '..........####..........',
    '.........######.........',
    '........########........',
    '.......###.##.###.......',
    '......############......',
    '....################....',
    '...###.##########.###...',
    '..##...##########...##..',
    '..#....##..##..##....#..',
  ],
  Asteroide: [
    '.......########.........',
    '.....############.......',
    '....##############......',
    '...#####..#########.....',
    '..######...#########....',
    '..##################....',
    '..###########..#####....',
    '...#########...####.....',
    '....##############......',
    '.....###########........',
    '.......#######..........',
  ],
  Cuore: [
    '.....####....####.......',
    '....######..######......',
    '...################.....',
    '...################.....',
    '...################.....',
    '....##############......',
    '.....############.......',
    '......##########........',
    '.......########.........',
    '........######..........',
    '.........####...........',
  ],
};

function patternToGrid(rows: string[]): number[][] {
  const grid = createEmptySpriteGrid();
  const topOffset = Math.floor((21 - rows.length) / 2);
  rows.forEach((line, r) => {
    const targetRow = topOffset + r;
    if (targetRow >= 0 && targetRow < 21) {
      for (let c = 0; c < Math.min(24, line.length); c++) {
        grid[targetRow][c] = line[c] === '#' ? 1 : 0;
      }
    }
  });
  return grid;
}

export const SpriteStudioView: React.FC<SpriteStudioViewProps> = ({
  activeProject,
  onSaveSpriteToProject,
}) => {
  const spriteSource =
    activeProject.files.find((f) => f.name.includes('sprites'))?.content ?? SI_SPRITES_RAW;

  const parsedSprites = useMemo(() => parseSpritesFromAsm(spriteSource), [spriteSource]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [label, setLabel] = useState(parsedSprites[0]?.label ?? `${activeProject.prefix}_sprite_new`);
  const [pixels, setPixels] = useState<number[][]>(
    () => parsedSprites[0]?.pixels ?? createEmptySpriteGrid()
  );
  const [colorId, setColorId] = useState<number>(parsedSprites[0]?.defaultColor ?? 13);
  const [bgColorId, setBgColorId] = useState<number>(0);
  const [isDrawing, setIsDrawing] = useState<0 | 1 | null>(null);
  const [mirrorX, setMirrorX] = useState(false);
  const [animSecondIdx, setAnimSecondIdx] = useState<number>(-1);
  const [animTick, setAnimTick] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (animSecondIdx < 0) return;
    const id = setInterval(() => setAnimTick((t) => !t), 280);
    return () => clearInterval(id);
  }, [animSecondIdx]);

  const loadPreset = (idx: number) => {
    const sp = parsedSprites[idx];
    if (!sp) return;
    setSelectedIdx(idx);
    setLabel(sp.label);
    setPixels(sp.pixels.map((row) => [...row]));
    setColorId(sp.defaultColor);
  };

  const handleNewSprite = (stampName?: string) => {
    const nextIdx = parsedSprites.length;
    setSelectedIdx(nextIdx);
    setLabel(`${activeProject.prefix}_sprite_${nextIdx + 1}`);
    if (stampName && STAMP_PATTERNS[stampName]) {
      setPixels(patternToGrid(STAMP_PATTERNS[stampName]));
    } else {
      setPixels(createEmptySpriteGrid());
    }
    setColorId(3);
  };

  const togglePixel = (r: number, c: number, forceVal?: 0 | 1) => {
    setPixels((prev) =>
      prev.map((row, ri) => {
        if (ri !== r) return row;
        const nextVal = forceVal ?? (row[c] ? 0 : 1);
        return row.map((v, ci) => {
          if (ci === c) return nextVal;
          if (mirrorX && ci === 23 - c) return nextVal;
          return v;
        });
      })
    );
  };

  const shiftPixels = (dx: number, dy: number) => {
    setPixels((prev) => {
      const next = createEmptySpriteGrid();
      for (let r = 0; r < 21; r++) {
        for (let c = 0; c < 24; c++) {
          const sr = r - dy;
          const sc = c - dx;
          if (sr >= 0 && sr < 21 && sc >= 0 && sc < 24) {
            next[r][c] = prev[sr][sc];
          }
        }
      }
      return next;
    });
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

  const blockOffset = Math.max(0, selectedIdx);
  const blockHex = `$${(0x80 + blockOffset).toString(16).toUpperCase()}`;
  const addrHex = `$${(0x2000 + blockOffset * 64).toString(16).toUpperCase()}`;
  const colorConst = C64_PALETTE[colorId]?.constant ?? 'COLOR_LIGHTGREEN';

  const generatedAsm = useMemo(
    () => spriteGridToAcmeAsm(label || 'sprite_custom', pixels, blockOffset),
    [label, pixels, blockOffset]
  );

  const usageSnippet = `; Mostra "${label}" (blocco ${blockHex} = ${addrHex} / 64) con sprite_mgr.asm
    jsr sprite_alloc         ; A = slot libero (0-7)
    sta MY_SPR_SLOT
    ldx #${blockHex}                 ; Blocco dati di ${label}
    jsr sprite_set_frame
    lda MY_SPR_SLOT
    ldx #${colorConst}
    jsr sprite_set_color
    lda MY_SPR_SLOT
    ldx #160                 ; Coordinata X
    ldy #140                 ; Coordinata Y
    jsr sprite_move
    lda MY_SPR_SLOT
    jsr sprite_enable`;

  const spriteHex = C64_PALETTE[colorId]?.hex ?? '#94E089';
  const bgHex = C64_PALETTE[bgColorId]?.hex ?? '#000000';

  const animPixels =
    animSecondIdx >= 0 && animTick && parsedSprites[animSecondIdx]
      ? parsedSprites[animSecondIdx].pixels
      : pixels;

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const handleSaveToProject = () => {
    onSaveSpriteToProject(activeProject.id, label || 'sprite_custom', generatedAsm);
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
            Disegna nuovi blocchi da 64 byte o modifica gli sprite di{' '}
            <code className="text-[#ffa657]">{activeProject.title}</code>. Blocco corrente:{' '}
            <code className="text-[#d2a8ff]">{blockHex}</code> ({addrHex}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {showGuide ? 'Nascondi Guida' : 'Come Creare Sprite'}
          </button>
          <button
            type="button"
            onClick={() => handleNewSprite()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#79c0ff] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuovo Sprite
          </button>
          <button
            type="button"
            onClick={handleSaveToProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Salvato nel Progetto' : 'Salva nel Progetto'}
          </button>
        </div>
      </div>

      {/* Step-by-step Sprite Guide */}
      {showGuide && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-2.5 text-xs text-[#c9d1d9] leading-relaxed">
            <h3 className="text-sm font-semibold text-white">
              Guida rapida: come funziona uno Sprite su C64 Game Engine
            </h3>
            <p>
              <strong className="text-white">1. Dimensione fissa 24×21 pixel (64 byte):</strong> ogni riga usa 3 byte (24 bit), per 21 righe = 63 byte più 1 byte di padding (<code className="text-[#d2a8ff]">!byte $00</code>).
            </p>
            <p>
              <strong className="text-white">2. Indirizzo e Blocco ($2000 → $80):</strong> i dati grafici stanno a <code className="text-[#d2a8ff]">* = $2000</code> nel file <code className="text-[#ffa657]">*_sprites.asm</code>. Il numero di blocco per il VIC-II è sempre <code className="text-[#7ee787]">indirizzo / 64</code>: il 1° sprite è <code className="text-[#d2a8ff]">$80</code>, il 2° <code className="text-[#d2a8ff]">$81</code>, il 12° <code className="text-[#d2a8ff]">$8B</code>.
            </p>
            <p>
              <strong className="text-white">3. Flusso di creazione:</strong> clicca <strong>Nuovo Sprite</strong> (o parti da un modello rapido), disegna con la <strong>Simmetria X</strong>, poi premi <strong>Salva nel Progetto</strong> per aggiungerlo al tuo <code className="text-[#ffa657]">*_sprites.asm</code> e copia il codice Assembly qui accanto.
            </p>
          </div>

          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#7ee787]">
                Codice pronto per usare "{label}" ({blockHex})
              </span>
              <button
                type="button"
                onClick={() => handleCopy(usageSnippet, 'usage')}
                className="inline-flex items-center gap-1 text-xs text-[#79c0ff] hover:text-white"
              >
                {copied === 'usage' ? <Check className="w-3 h-3 text-[#7ee787]" /> : <Copy className="w-3 h-3" />}
                {copied === 'usage' ? 'Copiato' : 'Copia Routine'}
              </button>
            </div>
            <pre className="p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-x-auto">
              {usageSnippet}
            </pre>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preset, Quick Stamps & Palette */}
        <aside className="lg:col-span-3 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-5">
          <div>
            <div className="text-xs font-semibold text-[#8b949e] mb-2">
              Sprite nel progetto ({parsedSprites.length})
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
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

          {/* Quick Starter Stamps */}
          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#c9d1d9]">Modelli rapidi per nuovo sprite</div>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(STAMP_PATTERNS).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleNewSprite(name)}
                  className="px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:border-[#4f6df5] hover:text-white transition-colors"
                >
                  + {name}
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

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMirrorX((v) => !v)}
                className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                  mirrorX
                    ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                    : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e] hover:text-white'
                }`}
              >
                Simmetria X
              </button>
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

          {/* 4-way Shift bar */}
          <div className="flex items-center justify-between text-xs text-[#8b949e]">
            <span>Sposta pixel (centratura):</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftPixels(-1, 0)}
                title="Sposta a sinistra"
                className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(0, -1)}
                title="Sposta in alto"
                className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(0, 1)}
                title="Sposta in basso"
                className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftPixels(1, 0)}
                title="Sposta a destra"
                className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
              >
                <ArrowRight className="w-3.5 h-3.5" />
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
                      c === 7 || c === 15
                        ? 'border-r border-[#ffffff]/20'
                        : mirrorX && c === 11
                        ? 'border-r border-[#4f6df5]/60'
                        : ''
                    }`}
                    style={{
                      backgroundColor: val ? spriteHex : 'rgba(255,255,255,0.03)',
                    }}
                  />
                ))
              )}
            </div>
          </div>

          {/* 1x, 2x & A/B Animation Preview */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2a3347]">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#8b949e]">Animazione A/B:</span>
              <select
                value={animSecondIdx}
                onChange={(e) => setAnimSecondIdx(Number(e.target.value))}
                className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-[#c9d1d9]"
              >
                <option value={-1}>Statico</option>
                {parsedSprites.map((sp, i) => (
                  <option key={sp.id} value={i}>
                    {sp.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(24, 1px)' }}>
                  {animPixels.flatMap((row, r) =>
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
                  {animPixels.flatMap((row, r) =>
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
            <span className="text-xs font-semibold text-[#e6edf3]">
              Output ACME ({blockHex} · 64 byte)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(generatedAsm, 'asm')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                {copied === 'asm' ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied === 'asm' ? 'Copiato' : 'Copia'}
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
          <pre className="flex-1 p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-[480px]">
            {generatedAsm}
          </pre>
        </aside>
      </div>
    </div>
  );
};
