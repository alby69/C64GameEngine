import React, { useEffect, useMemo, useState } from 'react';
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
  Upload,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import {
  CharTile,
  DK_GLYPH_TILES,
  FROG_GLYPH_TILES,
  charGridToAcmeBytes,
} from '../utils/charsetData';
import { downloadTextFile } from '../utils/c64Utils';
import { downloadBinaryFile } from '../utils/acmeAssembler';
import { convertPngToC64CharTile, decodeImageFileToRgba } from '../utils/pngToC64';
import {
  C64Asset,
  TilesetConvertOutput,
  exportC64CharsetToBinary,
  importRawCharsetBinary,
} from '../utils/c64AssetIR';
import { BatchAssetImportModal, BatchPngItem } from './BatchAssetImportModal';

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
  const [bg1Color, setBg1Color] = useState(11);
  const [bg2Color, setBg2Color] = useState(15);
  const [multicolorMode, setMulticolorMode] = useState(false);
  const [mcBrush, setMcBrush] = useState<0 | 1 | 2 | 3>(3);
  const [mirrorX, setMirrorX] = useState(false);
  const [isDrawing, setIsDrawing] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pngWarning, setPngWarning] = useState<string | null>(null);
  const [pendingTilesetBatch, setPendingTilesetBatch] = useState<BatchPngItem[] | null>(null);

  const handleImportCharPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedChar) return;
    try {
      const res = await convertPngToC64CharTile(file);
      onUpdateChar(selectedChar.id, res.pixels);
      setPngWarning(res.warning);
    } catch {
      setPngWarning('Impossibile leggere il file PNG per il carattere 8x8.');
    }
  };

  const handleOpenTilesetBatchPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rgba = await decodeImageFileToRgba(file);
      const id = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]+/gi, '_').toLowerCase() || 'tileset';
      setPendingTilesetBatch([{ id, fileName: file.name, rgba }]);
    } catch (err) {
      setPngWarning(err instanceof Error ? err.message : 'Impossibile leggere il file PNG del tileset.');
    }
  };

  const handleApplyTilesetOutput = (out: TilesetConvertOutput) => {
    const existingIds = new Set(charset.map((c) => c.id));
    let importedCount = 0;
    for (const tile of out.tiles) {
      const targetId = (0x60 + tile.id) & 0xff;
      const pixels = tile.pixels.map((row) =>
        out.asset.mode === 'multicolor' && row.length === 4
          ? row.flatMap((pair) => [(pair >> 1) & 1, pair & 1])
          : row.slice(0, 8).map((v) => (v ? 1 : 0))
      );
      while (pixels.length < 8) pixels.push(Array(8).fill(0));
      if (existingIds.has(targetId)) {
        onUpdateChar(targetId, pixels);
      } else {
        onAddChar({
          id: targetId,
          label: `Tile $${targetId.toString(16).toUpperCase().padStart(2, '0')}`,
          category: 'grafica',
          pixels,
        });
      }
      importedCount++;
    }
    setPendingTilesetBatch(null);
    setPngWarning(`Importati ${importedCount} tile unici (${out.cellCols}×${out.cellRows} griglia, deduplica attiva).`);
  };

  const applyImportedCharsetAsset = (asset: C64Asset) => {
    if (!asset.tiles || asset.tiles.length === 0) {
      setPngWarning('Nessun tile trovato nel file IR charset.');
      return;
    }
    const existingIds = new Set(charset.map((c) => c.id));
    let importedCount = 0;
    for (const tile of asset.tiles) {
      const id = tile.id & 0xff;
      const pixels = tile.pixels.map((row) =>
        asset.mode === 'multicolor' && row.length === 4
          ? row.flatMap((pair) => [(pair >> 1) & 1, pair & 1])
          : row.slice(0, 8).map((v) => (v ? 1 : 0))
      );
      while (pixels.length < 8) pixels.push(Array(8).fill(0));
      if (existingIds.has(id)) {
        onUpdateChar(id, pixels);
      } else {
        onAddChar({
          id,
          label: `IR $${id.toString(16).toUpperCase().padStart(2, '0')}`,
          category: id >= 0x60 ? 'grafica' : 'testo',
          pixels,
        });
      }
      importedCount++;
    }
    if (asset.mode === 'multicolor') {
      setMulticolorMode(true);
    }
    setPngWarning(`Importati ${importedCount} caratteri da ${asset.id} (${asset.provenance.source.ref}).`);
  };

  const handleImportCharsetIrOrBin = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) {
        const txt = await file.text();
        const parsed = JSON.parse(txt) as C64Asset;
        if (parsed.schema !== 'c64asset/1' || parsed.kind !== 'charset') {
          setPngWarning('Il file JSON non è un asset charset c64asset/1 valido.');
          return;
        }
        applyImportedCharsetAsset(parsed);
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const asset = importRawCharsetBinary(bytes, {
        id: file.name.replace(/\.[^.]+$/, ''),
        mode: multicolorMode ? 'multicolor' : 'hires',
        bgColor,
      });
      applyImportedCharsetAsset(asset);
    } catch (err) {
      setPngWarning(err instanceof Error ? err.message : 'Errore importazione charset IR/.bin.');
    }
  };

  const handleExportCharsetIr = () => {
    const asset: C64Asset = {
      schema: 'c64asset/1',
      id: `${activeProject.prefix}_charset`,
      kind: 'charset',
      mode: multicolorMode ? 'multicolor' : 'hires',
      size: { w: multicolorMode ? 4 : 8, h: 8, frames: charset.length },
      colors: {
        palette: 'studio',
        own: bgColor,
        multicolorShared: multicolorMode ? [bgColor, bg1Color, bg2Color] : undefined,
      },
      tiles: charset.map((t) => ({
        id: t.id,
        pixels: multicolorMode
          ? t.pixels.map((row) =>
              [0, 1, 2, 3].map((mc) => ((row[mc * 2] ? 2 : 0) | (row[mc * 2 + 1] ? 1 : 0)))
            )
          : t.pixels,
        cellColor: fgColor,
      })),
      provenance: {
        source: {
          type: 'library',
          ref: activeProject.slug,
          retrievedOn: new Date().toISOString().slice(0, 10),
        },
        author: 'Utente C64 Studio',
        license: { id: 'own', class: 'own', attributionRequired: false },
        hash: `sha256:charset-${activeProject.prefix}`,
        importer: {
          name: 'CharsetEditorView',
          version: '1.0',
          options: { mode: multicolorMode ? 'multicolor' : 'hires' },
        },
      },
      constraints: { status: 'ok', issues: [] },
    };
    downloadTextFile(`${activeProject.prefix}_charset.c64asset.json`, JSON.stringify(asset, null, 2));
  };

  const handleExportCharsetBin = () => {
    const bin = exportC64CharsetToBinary(charset, multicolorMode ? 'multicolor' : 'hires');
    downloadBinaryFile(`${activeProject.prefix}_charset.bin`, bin);
  };

  useEffect(() => {
    if (activeProject.slug === 'frog') {
      setMulticolorMode(true);
      setBgColor(0);
      setBg1Color(6);
      setBg2Color(9);
      setFgColor(7);
      setFilterCat('grafica');
      setSelectedId(65);
    } else if (activeProject.slug === 'donkey-kong') {
      setMulticolorMode(false);
      setBgColor(0);
      setFgColor(2);
      setFilterCat('grafica');
      setSelectedId(0x60);
    } else {
      setMulticolorMode(false);
      setBgColor(activeProject.bgColor ?? 0);
      setFgColor(3);
      setFilterCat('grafica');
      setSelectedId(0x60);
    }
  }, [activeProject.id, activeProject.slug, activeProject.bgColor]);

  const selectedChar = charset.find((c) => c.id === selectedId) ?? charset[0];
  const visibleChars = useMemo(
    () => (filterCat === 'tutti' ? charset : charset.filter((c) => c.category === filterCat)),
    [charset, filterCat]
  );

  const fgHex = C64_PALETTE[fgColor]?.hex ?? '#67B6BD';
  const bgHex = C64_PALETTE[bgColor]?.hex ?? '#000000';
  const bg1Hex = C64_PALETTE[bg1Color]?.hex ?? '#505050';
  const bg2Hex = C64_PALETTE[bg2Color]?.hex ?? '#9F9F9F';

  const getCharMcColorHex = (pair: number) => {
    if (pair === 1) return bg1Hex;
    if (pair === 2) return bg2Hex;
    if (pair === 3) return fgHex;
    return 'transparent';
  };

  const setMulticolorCharPixel = (r: number, mcCol: number, val: 0 | 1 | 2 | 3) => {
    if (!selectedChar) return;
    const hi = (val >> 1) & 1;
    const lo = val & 1;
    const next = selectedChar.pixels.map((row, ri) => {
      if (ri !== r) return row;
      const copy = [...row];
      copy[mcCol * 2] = hi;
      copy[mcCol * 2 + 1] = lo;
      if (mirrorX) {
        const m = 3 - mcCol;
        copy[m * 2] = hi;
        copy[m * 2 + 1] = lo;
      }
      return copy;
    });
    onUpdateChar(selectedChar.id, next);
  };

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

  const handleLoadFrogTiles = () => {
    const existingIds = new Set(charset.map((c) => c.id));
    for (const tile of FROG_GLYPH_TILES) {
      const pixelsCopy = tile.pixels.map((r) => [...r]);
      if (existingIds.has(tile.id)) {
        onUpdateChar(tile.id, pixelsCopy, tile.label);
      } else {
        onAddChar({ ...tile, pixels: pixelsCopy });
      }
    }
    setMulticolorMode(true);
    setBgColor(0);
    setBg1Color(6);
    setBg2Color(9);
    setFgColor(7);
    setFilterCat('grafica');
    setSelectedId(65);
  };

  const handleLoadDkTiles = () => {
    const existingIds = new Set(charset.map((c) => c.id));
    for (const tile of DK_GLYPH_TILES) {
      const pixelsCopy = tile.pixels.map((r) => [...r]);
      if (existingIds.has(tile.id)) {
        onUpdateChar(tile.id, pixelsCopy, tile.label);
      } else {
        onAddChar({ ...tile, pixels: pixelsCopy });
      }
    }
    setMulticolorMode(false);
    setBgColor(0);
    setFgColor(2);
    setFilterCat('grafica');
    setSelectedId(0x60);
  };

  const customGraphics = charset.filter((c) => c.category === 'grafica');
  const charsetAsm = useMemo(() => {
    const bg1Const = C64_PALETTE[bg1Color]?.constant ?? 'COLOR_DARKGREY';
    const bg2Const = C64_PALETTE[bg2Color]?.constant ?? 'COLOR_LIGHTGREY';
    const header = multicolorMode
      ? `; =============================================================================
; ${activeProject.title.toUpperCase()} - ${activeProject.prefix}_charset.asm
; =============================================================================
; Set di caratteri 4x8 Multicolore (UDG) per il VIC-II a $3000 ($D016 bit 4).
; Bitpair: %00=Sfondo ($D021), %01=BG1 ($D022), %10=BG2 ($D023), %11=Color RAM
; Per attivarlo dopo vic_init:
;   jsr vic_set_charset_3000
;   lda #${bg1Const}
;   ldx #${bg2Const}
;   ldy #$01
;   jsr vic_set_bg_multicolor
; =============================================================================
* = $3000 + ($60 * 8)

${activeProject.prefix}_custom_tiles:
`
      : `; =============================================================================
; ${activeProject.title.toUpperCase()} - ${activeProject.prefix}_charset.asm
; =============================================================================
; Set di caratteri 8x8 ridefiniti (UDG) per il VIC-II a $3000.
; Per attivarlo dopo vic_init:
;   jsr vic_set_charset_3000 ; Screen RAM a $0400, Charset a $3000
; =============================================================================
* = $3000 + ($60 * 8)

${activeProject.prefix}_custom_tiles:
`;
    const body = customGraphics.map(charGridToAcmeBytes).join('\n');
    return `${header}${body}\n`;
  }, [activeProject.prefix, activeProject.title, customGraphics, multicolorMode, bg1Color, bg2Color]);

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
          {activeProject.slug === 'frog' && (
            <button
              type="button"
              onClick={handleLoadFrogTiles}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
            >
              Ripristina Tile Frog
            </button>
          )}
          {activeProject.slug === 'donkey-kong' && (
            <button
              type="button"
              onClick={handleLoadDkTiles}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#ffa657] hover:border-[#4f6df5] transition-colors whitespace-nowrap shrink-0"
            >
              Ripristina Tile Donkey Kong
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Importa PNG (8×8)
            <input
              type="file"
              accept="image/png,image/*"
              onChange={handleImportCharPng}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#79c0ff] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Tileset PNG (Batch)
            <input
              type="file"
              accept="image/png,image/*"
              onChange={handleOpenTilesetBatchPng}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#d2a8ff] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Importa IR/.bin
            <input
              type="file"
              accept=".json,.c64asset.json,.bin,.chr"
              onChange={handleImportCharsetIrOrBin}
              className="hidden"
            />
          </label>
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

      {pngWarning && (
        <div className="p-3 rounded-lg border border-[#d29922]/50 bg-[#2a2112] text-xs text-[#f2cc60] flex items-center justify-between gap-2">
          <span>{pngWarning}</span>
          <button
            type="button"
            onClick={() => setPngWarning(null)}
            className="text-[11px] underline text-white shrink-0"
          >
            Chiudi
          </button>
        </div>
      )}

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
                {multicolorMode ? (
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 6px)' }}>
                    {tile.pixels.flatMap((row, r) =>
                      [0, 1, 2, 3].map((mc) => {
                        const pair = ((row[mc * 2] ? 2 : 0) | (row[mc * 2 + 1] ? 1 : 0)) as 0 | 1 | 2 | 3;
                        return (
                          <div
                            key={`${r}-mc-${mc}`}
                            style={{
                              width: 6,
                              height: 3,
                              backgroundColor: pair ? getCharMcColorHex(pair) : 'transparent',
                            }}
                          />
                        );
                      })
                    )}
                  </div>
                ) : (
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
                )}
                <span className="text-[10px] font-mono text-[#8b949e] tabular-nums">
                  ${tile.id.toString(16).toUpperCase().padStart(2, '0')}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-[#2a3347] pt-3 space-y-2">
            <div className="text-xs font-medium text-[#c9d1d9]">Modalità Caratteri ($D016)</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setMulticolorMode(false)}
                className={`py-1.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 ${
                  !multicolorMode
                    ? 'bg-[#232d42] border-[#4f6df5] text-white'
                    : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                }`}
              >
                Hires 8×8
              </button>
              <button
                type="button"
                onClick={() => setMulticolorMode(true)}
                className={`py-1.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 ${
                  multicolorMode
                    ? 'bg-[#232d42] border-[#4f6df5] text-white'
                    : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                }`}
              >
                Multicolore 4×8
              </button>
            </div>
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

          {multicolorMode && (
            <div className="grid grid-cols-2 gap-3 border-t border-[#2a3347] pt-3">
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#c9d1d9]">BG1 ($D022)</div>
                <div className="grid grid-cols-8 gap-1">
                  {C64_PALETTE.map((c) => (
                    <button
                      key={`cbg1-${c.id}`}
                      type="button"
                      onClick={() => setBg1Color(c.id)}
                      className={`h-4 rounded-sm border ${
                        bg1Color === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#c9d1d9]">BG2 ($D023)</div>
                <div className="grid grid-cols-8 gap-1">
                  {C64_PALETTE.map((c) => (
                    <button
                      key={`cbg2-${c.id}`}
                      type="button"
                      onClick={() => setBg2Color(c.id)}
                      className={`h-4 rounded-sm border ${
                        bg2Color === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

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

          {multicolorMode && (
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 0, code: '%00', label: 'BG0', hex: bgHex },
                  { id: 1, code: '%01', label: 'BG1', hex: bg1Hex },
                  { id: 2, code: '%10', label: 'BG2', hex: bg2Hex },
                  { id: 3, code: '%11', label: 'Char', hex: fgHex },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setMcBrush(b.id)}
                  className={`px-2 py-1.5 rounded border text-xs flex items-center gap-1.5 transition-colors ${
                    mcBrush === b.id
                      ? 'border-[#4f6df5] bg-[#232d42] text-white'
                      : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e] hover:text-white'
                  }`}
                >
                  <span className="w-3 h-3 rounded-sm border border-white/30 shrink-0" style={{ backgroundColor: b.hex }} />
                  <span className="font-mono text-[10px]">{b.code}</span>
                  <span>{b.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* 8x8 Hires OR 4x8 Multicolor Grid */}
          <div className="mx-auto p-3 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
            {multicolorMode ? (
              <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                {selectedChar?.pixels.map((row, r) =>
                  [0, 1, 2, 3].map((mcCol) => {
                    const pair = ((row[mcCol * 2] ? 2 : 0) | (row[mcCol * 2 + 1] ? 1 : 0)) as 0 | 1 | 2 | 3;
                    return (
                      <div
                        key={`cmc-${r}-${mcCol}`}
                        onMouseDown={() => {
                          const target: 0 | 1 | 2 | 3 = pair === mcBrush ? 0 : mcBrush;
                          setIsDrawing(target);
                          setMulticolorCharPixel(r, mcCol, target);
                        }}
                        onMouseEnter={() => {
                          if (isDrawing !== null) setMulticolorCharPixel(r, mcCol, (isDrawing & 3) as 0 | 1 | 2 | 3);
                        }}
                        className="w-14 h-7 sm:w-16 sm:h-8 rounded-sm cursor-crosshair"
                        style={{ backgroundColor: pair ? getCharMcColorHex(pair) : 'rgba(255,255,255,0.05)' }}
                      />
                    );
                  })
                )}
              </div>
            ) : (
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
                        if (isDrawing !== null) togglePixel(r, c, (isDrawing ? 1 : 0) as 0 | 1);
                      }}
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-sm cursor-crosshair"
                      style={{ backgroundColor: val ? fgHex : 'rgba(255,255,255,0.05)' }}
                    />
                  ))
                )}
              </div>
            )}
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
                {Array.from({ length: 9 }).map((_, tileIdx) =>
                  multicolorMode ? (
                    <div key={tileIdx} className="grid" style={{ gridTemplateColumns: 'repeat(4, 4px)' }}>
                      {selectedChar?.pixels.flatMap((row, r) =>
                        [0, 1, 2, 3].map((mc) => {
                          const pair = ((row[mc * 2] ? 2 : 0) | (row[mc * 2 + 1] ? 1 : 0)) as 0 | 1 | 2 | 3;
                          return (
                            <div
                              key={`${tileIdx}-${r}-${mc}`}
                              style={{
                                width: 4,
                                height: 2,
                                backgroundColor: pair ? getCharMcColorHex(pair) : 'transparent',
                              }}
                            />
                          );
                        })
                      )}
                    </div>
                  ) : (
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
                  )
                )}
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                .asm
              </button>
              <button
                type="button"
                onClick={handleExportCharsetBin}
                title="Esporta charset binario 2048B"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#79c0ff] hover:text-white whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                .bin
              </button>
              <button
                type="button"
                onClick={handleExportCharsetIr}
                title="Esporta c64asset/1 JSON"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#d2a8ff] hover:text-white whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                IR
              </button>
            </div>
          </div>
          <pre className="flex-1 p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-[480px]">
            {charsetAsm}
          </pre>
        </aside>
      </div>

      {pendingTilesetBatch && (
        <BatchAssetImportModal
          items={pendingTilesetBatch}
          initialTab="tileset"
          initialMode={multicolorMode ? 'multicolor' : 'hires'}
          onApplyTileset={handleApplyTilesetOutput}
          onClose={() => setPendingTilesetBatch(null)}
        />
      )}
    </div>
  );
};
