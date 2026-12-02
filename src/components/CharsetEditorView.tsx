import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  Plus,
  Save,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import { CharTile, charGridToAcmeBytes } from '../utils/charsetData';
import { downloadTextFile } from '../utils/c64Utils';

interface CharsetEditorViewProps {
  charset: CharTile[];
  onUpdateChar: (id: number, pixels: number[][], label?: string) => void;
  onAddChar: (tile: CharTile) => void;
  activeProject: GameProject;
  onSaveFileToProject: (projectId: string, filename: string, content: string) => void;
}

const CHAR_STAMPS: Record<string, string[]> = {
  Mattoni: ['########', '##....##', '##....##', '########', '....##..', '....##..', '########', '..##....'],
  Scacchiera: ['##..##..', '##..##..', '..##..##', '..##..##', '##..##..', '##..##..', '..##..##', '..##..##'],
  Chiave: ['..####..', '.##..##.', '..####..', '...##...', '...####.', '...##...', '...####.', '........'],
  Vuoto: ['........', '........', '........', '........', '........', '........', '........', '........'],
};

export const CharsetEditorView: React.FC<CharsetEditorViewProps> = ({
  charset,
  onUpdateChar,
  onAddChar,
  activeProject,
  onSaveFileToProject,
}) => {
  const [selectedId, setSelectedId] = useState<number>(0x60);
  const [filterCat, setFilterCat] = useState<'tutti' | CharTile['category']>('grafica');
  const [fgColor, setFgColor] = useState(3);
  const [bgColor, setBgColor] = useState(0);
  const [mirrorX, setMirrorX] = useState(false);
  const [isDrawing, setIsDrawing] = useState<0 | 1 | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const selectedChar = charset.find((c) => c.id === selectedId) ?? charset[0];
  const visibleChars = useMemo(
    () => (filterCat === 'tutti' ? charset : charset.filter((c) => c.category === filterCat)),
    [charset, filterCat]
  );

  const fgHex = C64_PALETTE[fgColor]?.hex ?? '#67B6BD';
  const bgHex = C64_PALETTE[bgColor]?.hex ?? '#000000';

  const togglePixel = (r: number, c: number, forceVal?: 0 | 1) => {
    if (!selectedChar) return;
    const next = selectedChar.pixels.map((row, ri) => {
      if (ri !== r) return row;
      const val = forceVal ?? (row[c] ? 0 : 1);
      return row.map((v, ci) => {
        if (ci === c) return val;
        if (mirrorX && ci === 7 - c) return val;
        return v;
      });
    });
    onUpdateChar(selectedChar.id, next);
  };

  const shiftPixels = (dx: number, dy: number) => {
    if (!selectedChar) return;
    const next = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (__, c) => {
        const sr = r - dy;
        const sc = c - dx;
        return sr >= 0 && sr < 8 && sc >= 0 && sc < 8 ? selectedChar.pixels[sr][sc] : 0;
      })
    );
    onUpdateChar(selectedChar.id, next);
  };

  const applyStamp = (name: string) => {
    if (!selectedChar) return;
    const rows = CHAR_STAMPS[name];
    if (!rows) return;
    const next = rows.map((line) => Array.from({ length: 8 }, (_, i) => (line[i] === '#' ? 1 : 0)));
    onUpdateChar(selectedChar.id, next);
  };

  const handleAddCustomChar = () => {
    const maxId = charset.reduce((acc, c) => Math.max(acc, c.id), 0x6f);
    const nextId = Math.min(255, maxId + 1);
    const newTile: CharTile = {
      id: nextId,
      label: `Tile $${nextId.toString(16).toUpperCase()}`,
      category: 'grafica',
      pixels: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0)),
    };
    onAddChar(newTile);
    setFilterCat('grafica');
    setSelectedId(nextId);
  };

  const customGraphics = charset.filter((c) => c.category === 'grafica');
  const charsetAsm = useMemo(() => {
    const header = `; =============================================================================
; ${activeProject.title.toUpperCase()} - ${activeProject.prefix}_charset.asm
; =============================================================================
; Set di caratteri 8x8 ridefiniti (UDG) per il VIC-II a $3000.
; Per attivarlo dopo vic_init:
;   lda #$1C               ; Screen RAM a $0400, Charset a $3000
;   sta VIC_MEM_SETUP
; =============================================================================
* = $3000 + ($60 * 8)

${activeProject.prefix}_custom_tiles:
`;
    const body = customGraphics.map(charGridToAcmeBytes).join('\n');
    return `${header}${body}\n`;
  }, [activeProject.prefix, activeProject.title, customGraphics]);

  const handleCopy = () => {
    navigator.clipboard.writeText(charsetAsm).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveToProject = () => {
    onSaveFileToProject(activeProject.id, `${activeProject.prefix}_charset.asm`, charsetAsm);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Editor di Caratteri 8×8 (Charset / UDG)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Ridefinisci caratteri e tile grafici per <code className="text-[#ffa657]">{activeProject.title}</code>. Ogni modifica aggiorna in tempo reale anche l’Editor di Schermi e le Mappe dei Livelli.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddCustomChar}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#79c0ff] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuovo Carattere
          </button>
          <button
            type="button"
            onClick={handleSaveToProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Salvato nel Progetto' : 'Salva Charset nel Progetto'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Character Browser */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
            {(
              [
                { id: 'grafica', label: 'Tile ($60+)' },
                { id: 'testo', label: 'Lettere' },
                { id: 'numeri', label: 'Numeri' },
                { id: 'tutti', label: 'Tutti' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.id)}
                className={`flex-1 py-1 rounded text-xs font-medium transition-colors ${
                  filterCat === cat.id ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
            {visibleChars.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => setSelectedId(tile.id)}
                title={`${tile.label} ($${tile.id.toString(16).toUpperCase().padStart(2, '0')})`}
                className={`p-2 rounded border flex flex-col items-center gap-1 transition-colors ${
                  selectedChar?.id === tile.id
                    ? 'border-[#4f6df5] bg-[#1f293d]'
                    : 'border-[#242c3d] bg-[#0d1117] hover:border-[#445373]'
                }`}
              >
                <div className="grid" style={{ gridTemplateColumns: 'repeat(8, 3px)' }}>
                  {tile.pixels.flatMap((row, r) =>
                    row.map((v, c) => (
                      <div
                        key={`${r}-${c}`}
                        style={{
                          width: 3,
                          height: 3,
                          backgroundColor: v ? fgHex : 'transparent',
                        }}
                      />
                    ))
                  )}
                </div>
                <span className="text-[10px] font-mono text-[#8b949e] tabular-nums">
                  ${tile.id.toString(16).toUpperCase().padStart(2, '0')}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-[#2a3347] pt-3 space-y-2">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Colore Carattere: <span className="text-white">{C64_PALETTE[fgColor]?.name}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFgColor(c.id)}
                  className={`h-5 rounded border ${
                    fgColor === c.id ? 'border-white scale-110 ring-1 ring-white' : 'border-[#2a3347]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-[#2a3347] pt-3 space-y-2">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Sfondo: <span className="text-white">{C64_PALETTE[bgColor]?.name}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBgColor(c.id)}
                  className={`h-5 rounded border ${
                    bgColor === c.id ? 'border-white scale-110 ring-1 ring-white' : 'border-[#2a3347]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </aside>

        {/* Center: 8x8 Pixel Editor + 3x3 Seamless Tiling Preview */}
        <section
          className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 flex flex-col gap-4"
          onMouseUp={() => setIsDrawing(null)}
          onMouseLeave={() => setIsDrawing(null)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={selectedChar?.label ?? ''}
              onChange={(e) => selectedChar && onUpdateChar(selectedChar.id, selectedChar.pixels, e.target.value)}
              aria-label="Nome carattere"
              className="w-36 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-white"
            />
            <span className="text-xs font-mono text-[#d2a8ff]">
              Codice ${selectedChar?.id.toString(16).toUpperCase().padStart(2, '0')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMirrorX((v) => !v)}
              className={`px-2 py-1 rounded border text-xs ${
                mirrorX ? 'border-[#4f6df5] bg-[#1f293d] text-white' : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e]'
              }`}
            >
              Simmetria X
            </button>
            <button
              type="button"
              onClick={() =>
                selectedChar &&
                onUpdateChar(
                  selectedChar.id,
                  selectedChar.pixels.map((r) => [...r].reverse())
                )
              }
              title="Specchia orizzontalmente"
              className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                selectedChar && onUpdateChar(selectedChar.id, [...selectedChar.pixels].reverse())
              }
              title="Specchia verticalmente"
              className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
            >
              <FlipVertical className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                selectedChar &&
                onUpdateChar(
                  selectedChar.id,
                  selectedChar.pixels.map((r) => r.map((v) => (v ? 0 : 1)))
                )
              }
              className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
            >
              Inverti
            </button>
            <button
              type="button"
              onClick={() => applyStamp('Vuoto')}
              title="Pulisci"
              className="p-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9] hover:text-white"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 8x8 Grid */}
          <div className="mx-auto p-3 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
            <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))' }}>
              {selectedChar?.pixels.map((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`${r}-${c}`}
                    onMouseDown={() => {
                      const nextVal: 0 | 1 = val ? 0 : 1;
                      setIsDrawing(nextVal);
                      togglePixel(r, c, nextVal);
                    }}
                    onMouseEnter={() => {
                      if (isDrawing !== null) togglePixel(r, c, isDrawing);
                    }}
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-sm cursor-crosshair"
                    style={{ backgroundColor: val ? fgHex : 'rgba(255,255,255,0.05)' }}
                  />
                ))
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#8b949e]">
            <span>Sposta 8×8:</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => shiftPixels(-1, 0)} className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9]">
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => shiftPixels(0, -1)} className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9]">
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => shiftPixels(0, 1)} className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9]">
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => shiftPixels(1, 0)} className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#c9d1d9]">
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3x3 Tiling Preview & Quick Stamps */}
          <div className="flex items-center justify-between pt-3 border-t border-[#2a3347]">
            <div className="space-y-1">
              <div className="text-xs text-[#8b949e]">Ripetizione 3×3 (Tiling)</div>
              <div className="flex flex-wrap gap-1">
                {['Mattoni', 'Scacchiera', 'Chiave'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => applyStamp(s)}
                    className="px-2 py-0.5 rounded border border-[#2a3347] bg-[#0d1117] text-[11px] text-[#c9d1d9] hover:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 16px)' }}>
                {Array.from({ length: 9 }).map((_, tileIdx) => (
                  <div key={tileIdx} className="grid" style={{ gridTemplateColumns: 'repeat(8, 2px)' }}>
                    {selectedChar?.pixels.flatMap((row, r) =>
                      row.map((v, c) => (
                        <div
                          key={`${tileIdx}-${r}-${c}`}
                          style={{ width: 2, height: 2, backgroundColor: v ? fgHex : 'transparent' }}
                        />
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right: ACME Output */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              Tabella ACME ({activeProject.prefix}_charset.asm)
            </span>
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
                onClick={() => downloadTextFile(`${activeProject.prefix}_charset.asm`, charsetAsm)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                .asm
              </button>
            </div>
          </div>
          <pre className="flex-1 p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-[480px]">
            {charsetAsm}
          </pre>
        </aside>
      </div>
    </div>
  );
};
