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
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import {
  createEmptySpriteGrid,
  downloadTextFile,
  parseSpritesFromAsm,
  spriteGridToAcmeAsm,
  spriteGridToAcmeMulticolorAsm,
} from '../utils/c64Utils';
import { downloadBinaryFile } from '../utils/acmeAssembler';
import {
  C64Asset,
  RgbaBuffer,
  SpriteConvertOutput,
  exportC64SpriteToBinary,
  exportC64SpriteToSpritemateJson,
} from '../utils/c64AssetIR';
import { decodeImageFileToRgba, importSpritemateFile } from '../utils/pngToC64';
import { AssetImportModal } from './AssetImportModal';
import { BatchAssetImportModal, BatchPngItem } from './BatchAssetImportModal';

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
  Rana: [
    '.....####....####.......',
    '....######..######......',
    '.....####....####.......',
    '......##########........',
    '....##############......',
    '..###.##########.###....',
    '..#....########....#....',
    '......##########........',
    '....####......####......',
    '..###............###....',
    '..#................#....',
  ],
  Barile: [
    '.......########.........',
    '.....############.......',
    '....##############......',
    '...###..######..###.....',
    '...###..######..###.....',
    '...################.....',
    '...###..######..###.....',
    '....##############......',
    '.....############.......',
    '.......########.........',
  ],
  Eroe: [
    '........######..........',
    '.......#########........',
    '.......###.##...........',
    '......##########........',
    '.....############.......',
    '....##############......',
    '.......########.........',
    '......##########........',
    '......###....###........',
    '.....####....####.......',
  ],
  Monoposto: [
    '..........####..........',
    '.........######.........',
    '....################....',
    '....################....',
    '.........######.........',
    '........########........',
    '.......##########.......',
    '......############......',
    '..####################..',
    '..####################..',
    '.......##########.......',
  ],
};

function getStampKeysForProject(slug: string): string[] {
  if (slug === 'donkey-kong') return ['Eroe', 'Barile', 'Cuore'];
  if (slug === 'frog') return ['Rana', 'Cuore'];
  if (slug === 'f1') return ['Monoposto', 'Cuore'];
  if (slug === 'space-invaders' || slug === 'asteroids') return ['Navicella', 'Asteroide', 'Cuore'];
  return ['Eroe', 'Navicella', 'Cuore'];
}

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
    activeProject.files.find((f) => f.name.includes('sprites'))?.content ?? '';

  const parsedSprites = useMemo(() => parseSpritesFromAsm(spriteSource), [spriteSource]);
  const availableStamps = useMemo(() => getStampKeysForProject(activeProject.slug), [activeProject.slug]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [label, setLabel] = useState(parsedSprites[0]?.label ?? `${activeProject.prefix}_sprite_new`);
  const [pixels, setPixels] = useState<number[][]>(
    () => parsedSprites[0]?.pixels ?? createEmptySpriteGrid()
  );
  const [colorId, setColorId] = useState<number>(parsedSprites[0]?.defaultColor ?? 13);
  const [mcol0Id, setMcol0Id] = useState<number>(15); // $D025 Grigio chiaro
  const [mcol1Id, setMcol1Id] = useState<number>(2); // $D026 Rosso
  const [multicolorMode, setMulticolorMode] = useState(false);
  const [mcBrush, setMcBrush] = useState<0 | 1 | 2 | 3>(2);
  const [bgColorId, setBgColorId] = useState<number>(0);
  const [isDrawing, setIsDrawing] = useState<number | null>(null);
  const [mirrorX, setMirrorX] = useState(false);
  const [animSecondIdx, setAnimSecondIdx] = useState<number>(-1);
  const [animTick, setAnimTick] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pngWarning, setPngWarning] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{ fileName: string; rgba: RgbaBuffer } | null>(null);
  const [batchImportItems, setBatchImportItems] = useState<BatchPngItem[] | null>(null);

  const [aiSpritePrompt, setAiSpritePrompt] = useState('');
  const [aiSpriteLoading, setAiSpriteLoading] = useState(false);
  const [aiSpriteError, setAiSpriteError] = useState<string | null>(null);

  const applyImportedSpriteGrid = (
    sprMode: 'hires' | 'multicolor',
    sprPixels: number[][],
    own: number,
    mc0: number,
    mc1: number
  ) => {
    if (sprMode === 'multicolor') {
      const expanded = sprPixels.map((row) => {
        const outRow: number[] = [];
        for (const bp of row) {
          outRow.push((bp >> 1) & 1, bp & 1);
        }
        return outRow;
      });
      setMulticolorMode(true);
      setPixels(expanded);
      setMcol0Id(mc0);
      setMcol1Id(mc1);
    } else {
      setMulticolorMode(false);
      setPixels(sprPixels);
    }
    setColorId(own);
  };

  const handleImportPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => /\.(png|webp|bmp|gif|jpe?g)$/i.test(f.name) || f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) return;
    try {
      if (files.length === 1) {
        const rgba = await decodeImageFileToRgba(files[0]);
        setPendingImport({ fileName: files[0].name, rgba });
      } else {
        const decoded: BatchPngItem[] = [];
        for (const f of files.slice(0, 24)) {
          const rgba = await decodeImageFileToRgba(f);
          const id = `${activeProject.prefix}_${f.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]+/gi, '_').toLowerCase()}`.slice(0, 30);
          decoded.push({ id, fileName: f.name, rgba });
        }
        setBatchImportItems(decoded);
      }
    } catch (err) {
      setPngWarning(err instanceof Error ? err.message : 'Impossibile decodificare i file PNG selezionati.');
    }
  };

  const handleApplyPngModal = (res: SpriteConvertOutput) => {
    applyImportedSpriteGrid(res.mode, res.pixels, res.primaryColor, res.mcol0, res.mcol1);
    setPngWarning(res.warning);
    setPendingImport(null);
  };

  const handleApplyBatchSprites = (results: SpriteConvertOutput[], sharedColors: [number, number]) => {
    if (results.length === 0) return;
    const baseOffset = parsedSprites.length;
    results.forEach((res, idx) => {
      const asm =
        res.mode === 'multicolor'
          ? spriteGridToAcmeMulticolorAsm(res.asset.id, res.pixels, baseOffset + idx)
          : spriteGridToAcmeAsm(res.asset.id, res.pixels, baseOffset + idx);
      onSaveSpriteToProject(activeProject.id, res.asset.id, asm);
    });
    const first = results[0];
    setLabel(first.asset.id);
    applyImportedSpriteGrid(first.mode, first.pixels, first.primaryColor, sharedColors[0], sharedColors[1]);
    setPngWarning(`Importati ${results.length} sprite batch nel progetto (MCOL0=${sharedColors[0]}, MCOL1=${sharedColors[1]}).`);
    setBatchImportItems(null);
  };

  const handleImportSpritemate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const assets = await importSpritemateFile(file);
      const first = assets[0];
      if (!first || !first.frames?.[0]) {
        setPngWarning('Nessuno sprite valido trovato nel file .spm.');
        return;
      }
      setLabel(`${activeProject.prefix}_${first.id}`.slice(0, 32));
      applyImportedSpriteGrid(
        first.mode,
        first.frames[0].rows,
        first.colors.own,
        first.colors.shared?.[0] ?? 15,
        first.colors.shared?.[1] ?? 2
      );
      setPngWarning(
        assets.length > 1
          ? `Importato "${first.id}" da Spritemate (${assets.length} sprite trovati nel file .spm).`
          : null
      );
    } catch (err) {
      setPngWarning(err instanceof Error ? err.message : 'Impossibile leggere il file .spm.');
    }
  };

  useEffect(() => {
    const first = parsedSprites[0];
    setSelectedIdx(0);
    setAnimSecondIdx(-1);
    setLabel(first?.label ?? `${activeProject.prefix}_sprite_new`);
    setPixels(first ? first.pixels.map((row) => [...row]) : createEmptySpriteGrid());
    setColorId(first?.defaultColor ?? 13);
  }, [activeProject.id]);

  useEffect(() => {
    if (animSecondIdx < 0) return;
    const id = setInterval(() => setAnimTick((t) => !t), 280);
    return () => clearInterval(id);
  }, [animSecondIdx]);

  // Griglia 12x21 derivata o indipendente dai bitpair della griglia 24x21
  const mcPixels = useMemo(() => {
    return pixels.map((row) => {
      const mcRow: number[] = [];
      for (let c = 0; c < 12; c++) {
        const bHi = row[c * 2] ? 2 : 0;
        const bLo = row[c * 2 + 1] ? 1 : 0;
        mcRow.push(bHi | bLo);
      }
      return mcRow;
    });
  }, [pixels]);

  const setMulticolorPixel = (r: number, mcCol: number, val: 0 | 1 | 2 | 3) => {
    const hi = (val >> 1) & 1;
    const lo = val & 1;
    setPixels((prev) =>
      prev.map((row, ri) => {
        if (ri !== r) return row;
        const copy = [...row];
        copy[mcCol * 2] = hi;
        copy[mcCol * 2 + 1] = lo;
        if (mirrorX) {
          const m = 11 - mcCol;
          copy[m * 2] = hi;
          copy[m * 2 + 1] = lo;
        }
        return copy;
      })
    );
  };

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
    const stepX = multicolorMode ? dx * 2 : dx;
    setPixels((prev) => {
      const next = createEmptySpriteGrid();
      for (let r = 0; r < 21; r++) {
        for (let c = 0; c < 24; c++) {
          const sr = r - dy;
          const sc = c - stepX;
          if (sr >= 0 && sr < 21 && sc >= 0 && sc < 24) {
            next[r][c] = prev[sr][sc];
          }
        }
      }
      return next;
    });
  };

  const flipHorizontal = () => {
    if (!multicolorMode) {
      setPixels((prev) => prev.map((row) => [...row].reverse()));
      return;
    }
    setPixels((prev) =>
      prev.map((row) => {
        const out = Array(24).fill(0);
        for (let mc = 0; mc < 12; mc++) {
          const target = 11 - mc;
          out[target * 2] = row[mc * 2];
          out[target * 2 + 1] = row[mc * 2 + 1];
        }
        return out;
      })
    );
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
  const mcol0Const = C64_PALETTE[mcol0Id]?.constant ?? 'COLOR_LIGHTGREY';
  const mcol1Const = C64_PALETTE[mcol1Id]?.constant ?? 'COLOR_RED';

  const generatedAsm = useMemo(
    () =>
      multicolorMode
        ? spriteGridToAcmeMulticolorAsm(label || 'sprite_custom', mcPixels, blockOffset)
        : spriteGridToAcmeAsm(label || 'sprite_custom', pixels, blockOffset),
    [label, pixels, mcPixels, multicolorMode, blockOffset]
  );

  const usageSnippet = multicolorMode
    ? `; Mostra "${label}" multicolore 12x21 (${blockHex}) con sprite_mgr.asm
    jsr sprite_alloc         ; A = slot libero (0-7)
    sta MY_SPR_SLOT
    ldx #${blockHex}
    jsr sprite_set_frame
    lda #${mcol0Const}       ; $D025 comune 0
    ldx #${mcol1Const}       ; $D026 comune 1
    jsr sprite_set_mcol_palette
    lda MY_SPR_SLOT
    ldx #$01                 ; Attiva bit $D01C
    jsr sprite_set_mcolor
    lda MY_SPR_SLOT
    ldx #${colorConst}       ; $D027 individuale
    jsr sprite_set_color
    lda MY_SPR_SLOT
    ldx #160
    ldy #140
    jsr sprite_move
    lda MY_SPR_SLOT
    jsr sprite_enable`
    : `; Mostra "${label}" (blocco ${blockHex} = ${addrHex} / 64) con sprite_mgr.asm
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
  const mcol0Hex = C64_PALETTE[mcol0Id]?.hex ?? '#9F9F9F';
  const mcol1Hex = C64_PALETTE[mcol1Id]?.hex ?? '#883932';
  const bgHex = C64_PALETTE[bgColorId]?.hex ?? '#000000';

  const getMcColorHex = (pairVal: number) => {
    if (pairVal === 1) return mcol0Hex;
    if (pairVal === 2) return spriteHex;
    if (pairVal === 3) return mcol1Hex;
    return 'transparent';
  };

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
            {multicolorMode ? 'Sprite Studio 12×21 (VIC-II Multicolore $D01C)' : 'Sprite Studio 24×21 (VIC-II Hires)'}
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
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Importa PNG (1 o Batch)
            <input
              type="file"
              accept="image/png,image/*"
              multiple
              onChange={handleImportPng}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#79c0ff] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Cartella PNG
            <input
              type="file"
              accept="image/png,image/*"
              multiple
              {...({ webkitdirectory: '' } as any)}
              onChange={handleImportPng}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#d2a8ff] hover:border-[#4f6df5] cursor-pointer transition-colors whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Importa .SPM
            <input
              type="file"
              accept=".spm,application/json"
              onChange={handleImportSpritemate}
              className="hidden"
            />
          </label>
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
              {availableStamps.map((name) => (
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

          {/* Generazione Sprite AI (R4.7) */}
          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#79c0ff] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Genera Sprite con AI (24×21)
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={aiSpritePrompt}
                onChange={(e) => setAiSpritePrompt(e.target.value)}
                placeholder="Es. navicella aliena con ali"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              />
              <button
                type="button"
                disabled={aiSpriteLoading || !aiSpritePrompt.trim()}
                onClick={async () => {
                  setAiSpriteLoading(true);
                  setAiSpriteError(null);
                  try {
                    const res = await fetch('/api/ai/generate-sprite', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        description: aiSpritePrompt.trim(),
                        mode: multicolorMode ? 'multicolor' : 'hires',
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data?.error || 'Errore generazione sprite');
                    setLabel(`${activeProject.prefix}_${data.label}`.slice(0, 32));
                    applyImportedSpriteGrid(data.mode, data.rows, data.color, mcol0Id, mcol1Id);
                  } catch (err: any) {
                    setAiSpriteError(err?.message || 'Errore AI sprite');
                  } finally {
                    setAiSpriteLoading(false);
                  }
                }}
                className="px-2.5 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-50 text-xs font-medium text-white shrink-0 inline-flex items-center gap-1"
              >
                {aiSpriteLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Crea'}
              </button>
            </div>
            {aiSpriteError && <div className="text-[11px] text-[#f85149]">{aiSpriteError}</div>}
          </div>

          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#c9d1d9]">Modalità VIC-II ($D01C)</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setMulticolorMode(false)}
                className={`py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !multicolorMode
                    ? 'bg-[#232d42] border-[#4f6df5] text-white'
                    : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                }`}
              >
                Hires 24×21
              </button>
              <button
                type="button"
                onClick={() => setMulticolorMode(true)}
                className={`py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  multicolorMode
                    ? 'bg-[#232d42] border-[#4f6df5] text-white'
                    : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                }`}
              >
                Multicolore 12×21
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#2a3347] pt-4">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Colore Sprite ($D027): <span className="text-white">{C64_PALETTE[colorId]?.name}</span>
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

          {multicolorMode && (
            <div className="space-y-3 border-t border-[#2a3347] pt-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#c9d1d9]">
                  Comune 0 ($D025): <span className="text-white">{C64_PALETTE[mcol0Id]?.name}</span>
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {C64_PALETTE.map((c) => (
                    <button
                      key={`mc0-${c.id}`}
                      type="button"
                      onClick={() => setMcol0Id(c.id)}
                      className={`h-4 rounded-sm border ${
                        mcol0Id === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#c9d1d9]">
                  Comune 1 ($D026): <span className="text-white">{C64_PALETTE[mcol1Id]?.name}</span>
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {C64_PALETTE.map((c) => (
                    <button
                      key={`mc1-${c.id}`}
                      type="button"
                      onClick={() => setMcol1Id(c.id)}
                      className={`h-4 rounded-sm border ${
                        mcol1Id === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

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

          {/* Pennello bitpair in modalità multicolore */}
          {multicolorMode && (
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 0, code: '%00', label: 'Trasp', hex: bgHex },
                  { id: 1, code: '%01', label: 'MCOL0', hex: mcol0Hex },
                  { id: 2, code: '%10', label: 'Sprite', hex: spriteHex },
                  { id: 3, code: '%11', label: 'MCOL1', hex: mcol1Hex },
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
                  <span
                    className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
                    style={{ backgroundColor: b.hex }}
                  />
                  <span className="font-mono text-[10px]">{b.code}</span>
                  <span className="truncate">{b.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* 24x21 Hires OR 12x21 Multicolor Grid */}
          <div
            className="select-none rounded border border-[#2a3347] p-2 mx-auto"
            style={{ backgroundColor: bgHex }}
          >
            {multicolorMode ? (
              <div
                className="grid gap-[1px]"
                style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }}
              >
                {mcPixels.map((row, r) =>
                  row.map((val, c) => (
                    <div
                      key={`mc-${r}-${c}`}
                      onMouseDown={() => {
                        const target: 0 | 1 | 2 | 3 = val === mcBrush ? 0 : mcBrush;
                        setIsDrawing(target);
                        setMulticolorPixel(r, c, target);
                      }}
                      onMouseEnter={() => {
                        if (isDrawing !== null) {
                          setMulticolorPixel(r, c, (isDrawing & 3) as 0 | 1 | 2 | 3);
                        }
                      }}
                      className={`w-7 h-3.5 sm:w-8 sm:h-4 cursor-crosshair ${
                        c === 3 || c === 7
                          ? 'border-r border-[#ffffff]/25'
                          : mirrorX && c === 5
                          ? 'border-r border-[#4f6df5]/70'
                          : ''
                      }`}
                      style={{
                        backgroundColor: val !== 0 ? getMcColorHex(val) : 'rgba(255,255,255,0.03)',
                      }}
                    />
                  ))
                )}
              </div>
            ) : (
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
                          togglePixel(r, c, (isDrawing ? 1 : 0) as 0 | 1);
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
            )}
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
              {multicolorMode ? (
                <>
                  <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
                    <div className="grid" style={{ gridTemplateColumns: 'repeat(12, 2px)' }}>
                      {mcPixels.flatMap((row, r) =>
                        row.map((v, c) => (
                          <div
                            key={`mc1-${r}-${c}`}
                            style={{ width: 2, height: 1, backgroundColor: getMcColorHex(v) }}
                          />
                        ))
                      )}
                    </div>
                  </div>
                  <div className="p-2 rounded border border-[#2a3347]" style={{ backgroundColor: bgHex }}>
                    <div className="grid" style={{ gridTemplateColumns: 'repeat(12, 4px)' }}>
                      {mcPixels.flatMap((row, r) =>
                        row.map((v, c) => (
                          <div
                            key={`mc2-${r}-${c}`}
                            style={{ width: 4, height: 2, backgroundColor: getMcColorHex(v) }}
                          />
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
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
                </>
              )}
            </div>
          </div>
        </section>

        {/* ACME Output */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#e6edf3]">
              Output ACME ({blockHex} · 64 byte)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(generatedAsm, 'asm')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                {copied === 'asm' ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied === 'asm' ? 'Copiato' : 'Copia'}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`${label || 'sprite'}.asm`, generatedAsm)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                .asm
              </button>
              <button
                type="button"
                onClick={() => {
                  const ir: C64Asset = {
                    schema: 'c64asset/1',
                    id: label || 'sprite_custom',
                    kind: 'sprite',
                    mode: multicolorMode ? 'multicolor' : 'hires',
                    size: { w: multicolorMode ? 12 : 24, h: 21, frames: 1 },
                    colors: {
                      palette: 'studio',
                      own: colorId,
                      shared: multicolorMode ? [mcol0Id, mcol1Id] : undefined,
                    },
                    frames: [{ rows: multicolorMode ? mcPixels : pixels }],
                    provenance: {
                      source: { type: 'upload', ref: `${activeProject.slug}:${label}`, retrievedOn: new Date().toISOString().slice(0, 10) },
                      author: 'Utente Studio',
                      license: { id: 'own', class: 'own', attributionRequired: false },
                      hash: `sha256:${(label || 'sprite').padEnd(16, '0').slice(0, 16)}`,
                      importer: { name: 'sprite-studio', version: '1.0.0' },
                    },
                    constraints: { status: 'ok', issues: [] },
                  };
                  downloadBinaryFile(`${label || 'sprite'}.bin`, exportC64SpriteToBinary(ir));
                }}
                title="Esporta sprite binario 64 byte (GFX-EXP-02)"
                className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-[#79c0ff] hover:text-white"
              >
                .bin
              </button>
              <button
                type="button"
                onClick={() => {
                  const ir: C64Asset = {
                    schema: 'c64asset/1',
                    id: label || 'sprite_custom',
                    kind: 'sprite',
                    mode: multicolorMode ? 'multicolor' : 'hires',
                    size: { w: multicolorMode ? 12 : 24, h: 21, frames: 1 },
                    colors: {
                      palette: 'studio',
                      own: colorId,
                      shared: multicolorMode ? [mcol0Id, mcol1Id] : undefined,
                    },
                    frames: [{ rows: multicolorMode ? mcPixels : pixels }],
                    provenance: {
                      source: { type: 'upload', ref: `${activeProject.slug}:${label}`, retrievedOn: new Date().toISOString().slice(0, 10) },
                      author: 'Utente Studio',
                      license: { id: 'own', class: 'own', attributionRequired: false },
                      hash: `sha256:${(label || 'sprite').padEnd(16, '0').slice(0, 16)}`,
                      importer: { name: 'sprite-studio', version: '1.0.0' },
                    },
                    constraints: { status: 'ok', issues: [] },
                  };
                  downloadTextFile(`${label || 'sprite'}.spm`, exportC64SpriteToSpritemateJson([ir]));
                }}
                title="Esporta formato Spritemate .spm (GFX-EXP-06)"
                className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-[#d2a8ff] hover:text-white"
              >
                .spm
              </button>
              <button
                type="button"
                onClick={() => {
                  const ir: C64Asset = {
                    schema: 'c64asset/1',
                    id: label || 'sprite_custom',
                    kind: 'sprite',
                    mode: multicolorMode ? 'multicolor' : 'hires',
                    size: { w: multicolorMode ? 12 : 24, h: 21, frames: 1 },
                    colors: {
                      palette: 'studio',
                      own: colorId,
                      shared: multicolorMode ? [mcol0Id, mcol1Id] : undefined,
                    },
                    frames: [{ rows: multicolorMode ? mcPixels : pixels }],
                    provenance: {
                      source: { type: 'upload', ref: `${activeProject.slug}:${label}`, retrievedOn: new Date().toISOString().slice(0, 10) },
                      author: 'Utente Studio',
                      license: { id: 'own', class: 'own', attributionRequired: false },
                      hash: `sha256:${(label || 'sprite').padEnd(16, '0').slice(0, 16)}`,
                      importer: { name: 'sprite-studio', version: '1.0.0' },
                    },
                    constraints: { status: 'ok', issues: [] },
                  };
                  downloadTextFile(`${label || 'sprite'}.c64asset.json`, JSON.stringify(ir, null, 2));
                }}
                title="Esporta IR JSON c64asset/1 (GFX-EXP-03)"
                className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-[#7ee787] hover:text-white"
              >
                IR
              </button>
            </div>
          </div>
          <pre className="flex-1 p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] leading-5 text-[#c9d1d9] overflow-auto max-h-[480px]">
            {generatedAsm}
          </pre>
        </aside>
      </div>

      {pendingImport && (
        <AssetImportModal
          fileName={pendingImport.fileName}
          rgba={pendingImport.rgba}
          initialMode={multicolorMode ? 'multicolor' : 'hires'}
          onApply={handleApplyPngModal}
          onClose={() => setPendingImport(null)}
        />
      )}

      {batchImportItems && (
        <BatchAssetImportModal
          items={batchImportItems}
          initialTab="sprites"
          initialMode={multicolorMode ? 'multicolor' : 'hires'}
          onApplySprites={handleApplyBatchSprites}
          onClose={() => setBatchImportItems(null)}
        />
      )}
    </div>
  );
};
