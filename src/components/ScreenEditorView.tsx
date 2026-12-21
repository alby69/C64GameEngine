import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BoxSelect,
  Check,
  Copy,
  Download,
  Eraser,
  Grid,
  PaintBucket,
  Pencil,
  Save,
  Type,
  Upload,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import { CharTile, drawCharTileToCanvas } from '../utils/charsetData';
import { FROG_GLYPH_BYTES, buildFrogTitleGrid, drawMulticolorCharCell } from '../utils/frogPresets';
import { buildF1TitleGrid } from '../utils/f1Presets';
import { buildDkStage1VisualGrid, buildDkTitleGrid } from '../utils/dkPresets';
import { downloadTextFile } from '../utils/c64Utils';
import { downloadBinaryFile } from '../utils/acmeAssembler';
import {
  C64Asset,
  exportC64ScreenToRawBinary,
  importRawScreenBinary,
} from '../utils/c64AssetIR';

interface ScreenEditorViewProps {
  charset: CharTile[];
  activeProject: GameProject;
  onSaveFileToProject: (projectId: string, filename: string, content: string) => void;
}

const COLS = 40;
const ROWS = 25;

type ScreenTool = 'brush' | 'text' | 'box' | 'fill' | 'eraser';

interface ScreenCell {
  charId: number;
  color: number;
}

function createBlankScreen(defaultColor = 1): ScreenCell[][] {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => ({ charId: 0x20, color: defaultColor }))
  );
}

function writeStringToScreen(
  grid: ScreenCell[][],
  row: number,
  col: number,
  text: string,
  color: number,
  charset: CharTile[]
) {
  for (let i = 0; i < text.length; i++) {
    const c = col + i;
    if (c < 0 || c >= COLS || row < 0 || row >= ROWS) continue;
    const ch = text[i].toUpperCase();
    const match = charset.find((t) => t.char === ch);
    grid[row][c] = { charId: match ? match.id : 0x20, color };
  }
}

function createProjectTitlePreset(charset: CharTile[], project: GameProject): ScreenCell[][] {
  const g = createBlankScreen(project.textColor || 1);
  // Cornice esterna
  for (let c = 1; c < COLS - 1; c++) {
    g[1][c] = { charId: 0x68, color: 14 };
    g[23][c] = { charId: 0x68, color: 14 };
  }
  for (let r = 2; r < 23; r++) {
    g[r][1] = { charId: 0x69, color: 14 };
    g[r][COLS - 2] = { charId: 0x69, color: 14 };
  }
  g[1][1] = { charId: 0x6a, color: 14 };
  g[1][COLS - 2] = { charId: 0x6b, color: 14 };
  g[23][1] = { charId: 0x6c, color: 14 };
  g[23][COLS - 2] = { charId: 0x6d, color: 14 };

  const line1 = (project.titleLine1 || project.title).toUpperCase().slice(0, 34);
  const line2 = (project.titleLine2 || 'PREMI FIRE PER INIZIARE').toUpperCase().slice(0, 34);
  writeStringToScreen(g, 6, Math.max(2, Math.floor((COLS - line1.length) / 2)), line1, 3, charset);
  writeStringToScreen(g, 9, Math.max(2, Math.floor((COLS - project.title.length) / 2)), project.title.toUpperCase(), 7, charset);
  g[12][17] = { charId: 0x67, color: 7 };
  g[12][19] = { charId: 0x66, color: 2 };
  g[12][21] = { charId: 0x64, color: 3 };
  writeStringToScreen(g, 16, Math.max(2, Math.floor((COLS - line2.length) / 2)), line2, 13, charset);
  writeStringToScreen(g, 20, 12, 'HI-SCORE 00500', 1, charset);
  return g;
}

interface ProjectScreenState {
  screen: ScreenCell[][];
  borderColor: number;
  bgColor: number;
}

function buildInitialScreenForProject(project: GameProject, charset: CharTile[]): ProjectScreenState {
  if (project.slug === 'f1') {
    return { screen: buildF1TitleGrid(), borderColor: 0, bgColor: 0 };
  }
  if (project.slug === 'frog') {
    return { screen: buildFrogTitleGrid(), borderColor: 0, bgColor: 0 };
  }
  if (project.slug === 'donkey-kong') {
    return { screen: buildDkTitleGrid(), borderColor: 0, bgColor: 0 };
  }
  return {
    screen: createProjectTitlePreset(charset, project),
    borderColor: project.borderColor ?? 6,
    bgColor: project.bgColor ?? 0,
  };
}

export const ScreenEditorView: React.FC<ScreenEditorViewProps> = ({
  charset,
  activeProject,
  onSaveFileToProject,
}) => {
  const [screensByProject, setScreensByProject] = useState<Record<string, ProjectScreenState>>(() => ({
    [activeProject.id]: buildInitialScreenForProject(activeProject, charset),
  }));
  const [tool, setTool] = useState<ScreenTool>('brush');
  const [selectedCharId, setSelectedCharId] = useState<number>(0x60);
  const [fgColor, setFgColor] = useState<number>(3);
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<{ r: number; c: number }>({ r: 10, c: 10 });
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const [boxStart, setBoxStart] = useState<{ r: number; c: number } | null>(null);
  const [isPainting, setIsPainting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [ioMessage, setIoMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setScreensByProject((prev) => {
      if (prev[activeProject.id]) return prev;
      return {
        ...prev,
        [activeProject.id]: buildInitialScreenForProject(activeProject, charset),
      };
    });
    setBoxStart(null);
  }, [activeProject.id]);

  const currentProjectScreen =
    screensByProject[activeProject.id] ?? buildInitialScreenForProject(activeProject, charset);
  const screen = currentProjectScreen.screen;
  const borderColor = currentProjectScreen.borderColor;
  const bgColor = currentProjectScreen.bgColor;

  const setScreen = (updater: ScreenCell[][] | ((prev: ScreenCell[][]) => ScreenCell[][])) => {
    setScreensByProject((prev) => {
      const cur = prev[activeProject.id] ?? buildInitialScreenForProject(activeProject, charset);
      const nextScreen = typeof updater === 'function' ? updater(cur.screen) : updater;
      return {
        ...prev,
        [activeProject.id]: { ...cur, screen: nextScreen },
      };
    });
  };

  const setBorderColor = (val: number) => {
    setScreensByProject((prev) => {
      const cur = prev[activeProject.id] ?? buildInitialScreenForProject(activeProject, charset);
      return { ...prev, [activeProject.id]: { ...cur, borderColor: val } };
    });
  };

  const setBgColor = (val: number) => {
    setScreensByProject((prev) => {
      const cur = prev[activeProject.id] ?? buildInitialScreenForProject(activeProject, charset);
      return { ...prev, [activeProject.id]: { ...cur, bgColor: val } };
    });
  };

  const charMap = useMemo(() => {
    const map = new Map<number, CharTile>();
    for (const c of charset) map.set(c.id, c);
    return map;
  }, [charset]);

  const applyToolAt = (r: number, c: number) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    setCursor({ r, c });

    if (tool === 'brush') {
      setScreen((prev) =>
        prev.map((row, ri) =>
          ri !== r ? row : row.map((cell, ci) => (ci !== c ? cell : { charId: selectedCharId, color: fgColor }))
        )
      );
      return;
    }

    if (tool === 'eraser') {
      setScreen((prev) =>
        prev.map((row, ri) =>
          ri !== r ? row : row.map((cell, ci) => (ci !== c ? cell : { charId: 0x20, color: fgColor }))
        )
      );
      return;
    }

    if (tool === 'fill') {
      setScreen((prev) => {
        const target = prev[r][c];
        if (target.charId === selectedCharId && target.color === fgColor) return prev;
        const copy = prev.map((row) => row.map((cell) => ({ ...cell })));
        const stack: [number, number][] = [[r, c]];
        while (stack.length > 0) {
          const [cr, cc] = stack.pop()!;
          if (cr < 0 || cr >= ROWS || cc < 0 || cc >= COLS) continue;
          const cur = copy[cr][cc];
          if (cur.charId !== target.charId || cur.color !== target.color) continue;
          copy[cr][cc] = { charId: selectedCharId, color: fgColor };
          stack.push([cr - 1, cc], [cr + 1, cc], [cr, cc - 1], [cr, cc + 1]);
        }
        return copy;
      });
      return;
    }

    if (tool === 'box') {
      if (!boxStart) {
        setBoxStart({ r, c });
      } else {
        const r0 = Math.min(boxStart.r, r);
        const r1 = Math.max(boxStart.r, r);
        const c0 = Math.min(boxStart.c, c);
        const c1 = Math.max(boxStart.c, c);
        setScreen((prev) => {
          const copy = prev.map((row) => row.map((cell) => ({ ...cell })));
          for (let cc = c0; cc <= c1; cc++) {
            copy[r0][cc] = { charId: 0x68, color: fgColor };
            copy[r1][cc] = { charId: 0x68, color: fgColor };
          }
          for (let rr = r0; rr <= r1; rr++) {
            copy[rr][c0] = { charId: 0x69, color: fgColor };
            copy[rr][c1] = { charId: 0x69, color: fgColor };
          }
          copy[r0][c0] = { charId: 0x6a, color: fgColor };
          copy[r0][c1] = { charId: 0x6b, color: fgColor };
          copy[r1][c0] = { charId: 0x6c, color: fgColor };
          copy[r1][c1] = { charId: 0x6d, color: fgColor };
          return copy;
        });
        setBoxStart(null);
      }
    }
  };

  // Keyboard typing when in 'text' mode
  useEffect(() => {
    if (tool !== 'text') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((p) => ({ ...p, c: Math.min(COLS - 1, p.c + 1) }));
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursor((p) => ({ ...p, c: Math.max(0, p.c - 1) }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((p) => ({ ...p, r: Math.max(0, p.r - 1) }));
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((p) => ({ ...p, r: Math.min(ROWS - 1, p.r + 1) }));
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        const prevC = Math.max(0, cursor.c - 1);
        setScreen((prev) =>
          prev.map((row, ri) =>
            ri !== cursor.r ? row : row.map((cell, ci) => (ci !== prevC ? cell : { charId: 0x20, color: fgColor }))
          )
        );
        setCursor((p) => ({ ...p, c: prevC }));
        return;
      }
      if (e.key.length === 1) {
        const ch = e.key.toUpperCase();
        const match = charset.find((t) => t.char === ch);
        if (match) {
          e.preventDefault();
          setScreen((prev) =>
            prev.map((row, ri) =>
              ri !== cursor.r ? row : row.map((cell, ci) => (ci !== cursor.c ? cell : { charId: match.id, color: fgColor }))
            )
          );
          setCursor((p) => {
            const nextC = p.c + 1;
            return nextC >= COLS ? { r: Math.min(ROWS - 1, p.r + 1), c: 0 } : { r: p.r, c: nextC };
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tool, cursor, fgColor, charset]);

  // Draw 640x400 canvas (16x16 per 8x8 C64 char)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bgHex = C64_PALETTE[bgColor]?.hex ?? '#000000';
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 640, 400);

    const isFrogMulticolor = activeProject.slug === 'frog';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = screen[r][c];
        const tile = charMap.get(cell.charId);
        const frogBytes = isFrogMulticolor ? FROG_GLYPH_BYTES[cell.charId] : undefined;
        if (isFrogMulticolor && (cell.color & 8) !== 0 && (frogBytes || tile)) {
          const bytes =
            frogBytes ??
            tile!.pixels.map((row) => row.reduce((acc, bit, idx) => acc | (bit << (7 - idx)), 0));
          drawMulticolorCharCell(
            ctx,
            bytes,
            c * 16,
            r * 16,
            cell.color,
            bgHex,
            C64_PALETTE[6].hex,
            C64_PALETTE[9].hex,
            2
          );
        } else if (frogBytes && !tile) {
          drawMulticolorCharCell(
            ctx,
            frogBytes,
            c * 16,
            r * 16,
            cell.color & 7,
            bgHex,
            C64_PALETTE[6].hex,
            C64_PALETTE[9].hex,
            2
          );
        } else {
          const fgHex = C64_PALETTE[cell.color & 15]?.hex ?? '#FFFFFF';
          drawCharTileToCanvas(ctx, tile, c * 16, r * 16, fgHex, 2);
        }
      }
    }

    if (showGrid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(c * 16 + 0.5, 0);
        ctx.lineTo(c * 16 + 0.5, 400);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * 16 + 0.5);
        ctx.lineTo(640, r * 16 + 0.5);
        ctx.stroke();
      }
    }

    // Active cursor / box anchor
    if (tool === 'text' || boxStart) {
      const target = boxStart ?? cursor;
      ctx.strokeStyle = '#4f6df5';
      ctx.lineWidth = 2;
      ctx.strokeRect(target.c * 16 + 1, target.r * 16 + 1, 14, 14);
    }
  }, [screen, charMap, bgColor, showGrid, cursor, tool, boxStart, activeProject.slug]);

  const getCellFromMouse = (e: React.MouseEvent<HTMLCanvasElement>): { r: number; c: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 640;
    const y = ((e.clientY - rect.top) / rect.height) * 400;
    return {
      c: Math.max(0, Math.min(COLS - 1, Math.floor(x / 16))),
      r: Math.max(0, Math.min(ROWS - 1, Math.floor(y / 16))),
    };
  };

  const screenAsm = useMemo(() => {
    const p = activeProject.prefix;
    const borderConst = C64_PALETTE[borderColor]?.constant ?? 'COLOR_BLUE';
    const bgConst = C64_PALETTE[bgColor]?.constant ?? 'COLOR_BLACK';

    const charRows = screen.map(
      (row) => `    !byte ${row.map((cell) => `$${cell.charId.toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}`
    );
    const colorRows = screen.map(
      (row) => `    !byte ${row.map((cell) => `$${cell.color.toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}`
    );

    return `; =============================================================================
; ${activeProject.title.toUpperCase()} - ${p}_screen.asm
; =============================================================================
; Schermata 40x25 generata da Screen Editor (Screen RAM $0400 + Color RAM $D800)
; Richiede: ENGINE_USE_TILEMAP = 1 prima di !src "engine.asm"
; =============================================================================

${p}_draw_screen:
    lda #${borderConst}
    jsr vic_set_border
    lda #${bgConst}
    jsr vic_set_bg
    lda #<${p}_screen_chars
    sta ZP_PTR2
    lda #>${p}_screen_chars
    sta ZP_PTR2 + 1
    lda #<${p}_screen_colors
    sta ZP_PTR3
    lda #>${p}_screen_colors
    sta ZP_PTR3 + 1
    jsr tilemap_draw_screen
    rts

${p}_screen_chars:
${charRows.join('\n')}

${p}_screen_colors:
${colorRows.join('\n')}
`;
  }, [screen, activeProject.prefix, activeProject.title, borderColor, bgColor]);

  const handleSave = () => {
    onSaveFileToProject(activeProject.id, `${activeProject.prefix}_screen.asm`, screenAsm);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleExportScreenIR = () => {
    const ir: C64Asset = {
      schema: 'c64asset/1',
      id: `${activeProject.prefix}_screen`,
      kind: 'screen',
      mode: 'hires',
      size: { w: COLS, h: ROWS },
      colors: { palette: 'studio', own: borderColor },
      screenMap: screen.map((row) => row.map((c) => c.charId & 0xff)),
      colorMap: screen.map((row) => row.map((c) => c.color & 0x0f)),
      provenance: {
        source: { type: 'library', ref: 'ScreenEditorView', retrievedOn: new Date().toISOString().slice(0, 10) },
        author: activeProject.title,
        license: { id: 'own', class: 'own', attributionRequired: false },
        hash: `screen:${activeProject.slug}:${COLS}x${ROWS}`,
        importer: { name: 'ScreenEditorView', version: '1.0' },
      },
      constraints: { status: 'ok', issues: [] },
    };
    downloadTextFile(`${activeProject.prefix}_screen.c64asset.json`, JSON.stringify(ir, null, 2));
    setIoMessage('Esportato IR c64asset/1.');
  };

  const handleImportScreenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      let asset: C64Asset;
      if (/\.json$/i.test(file.name)) {
        asset = JSON.parse(await file.text()) as C64Asset;
      } else {
        const bytes = new Uint8Array(await file.arrayBuffer());
        asset = importRawScreenBinary(bytes, file.name.replace(/\.[^.]+$/, ''));
      }
      if (!asset.screenMap || asset.screenMap.length === 0) {
        setIoMessage('Il file non contiene dati schermo validi.');
        return;
      }
      const nextGrid = createBlankScreen(fgColor);
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = asset.screenMap[r]?.[c];
          const col = asset.colorMap?.[r]?.[c] ?? fgColor;
          if (ch !== undefined) {
            nextGrid[r][c] = { charId: ch & 0xff, color: col & 0x0f };
          }
        }
      }
      setScreen(nextGrid);
      setIoMessage(`Importato ${file.name} nello schermo 40×25.`);
    } catch (err) {
      setIoMessage(err instanceof Error ? err.message : 'Errore durante importazione schermo.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Editor di Schermi 40×25 (Screen RAM & Color RAM)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Componi schermate titolo, HUD o interfacce complete a 40×25 caratteri e genera la subroutine <code className="text-[#7ee787]">{activeProject.prefix}_draw_screen</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeProject.slug === 'f1' && (
            <button
              type="button"
              onClick={() => {
                setScreen(buildF1TitleGrid());
                setBorderColor(0);
                setBgColor(0);
              }}
              className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#ffa657] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
            >
              Titolo F1 2026
            </button>
          )}
          {activeProject.slug === 'frog' && (
            <button
              type="button"
              onClick={() => {
                setScreen(buildFrogTitleGrid());
                setBorderColor(0);
                setBgColor(0);
              }}
              className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
            >
              Titolo Frog
            </button>
          )}
          {activeProject.slug === 'donkey-kong' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setScreen(buildDkTitleGrid());
                  setBorderColor(0);
                  setBgColor(0);
                }}
                className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#ffa657] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
              >
                Titolo Donkey Kong
              </button>
              <button
                type="button"
                onClick={() => {
                  setScreen(buildDkStage1VisualGrid());
                  setBorderColor(0);
                  setBgColor(0);
                }}
                className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#7ee787] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
              >
                Stage 1 25m (40×25)
              </button>
            </>
          )}
          {activeProject.slug !== 'f1' && activeProject.slug !== 'frog' && activeProject.slug !== 'donkey-kong' && (
            <button
              type="button"
              onClick={() => {
                setScreen(createProjectTitlePreset(charset, activeProject));
                setBorderColor(activeProject.borderColor ?? 6);
                setBgColor(activeProject.bgColor ?? 0);
              }}
              className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
            >
              Titolo {activeProject.title}
            </button>
          )}
          <button
            type="button"
            onClick={() => setScreen(createBlankScreen(fgColor))}
            className="px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            Pulisci Schermo
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(screenAsm).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiato' : 'Copia ASM'}
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,.c64asset.json,.bin,.scr"
            onChange={handleImportScreenFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Upload className="w-3.5 h-3.5" />
            Importa IR/Bin
          </button>
          <button
            type="button"
            onClick={() => downloadBinaryFile(`${activeProject.prefix}_screen.bin`, exportC64ScreenToRawBinary(screen))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            2000B .bin
          </button>
          <button
            type="button"
            onClick={handleExportScreenIR}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            IR
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(`${activeProject.prefix}_screen.asm`, screenAsm)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a3347] bg-[#161b26] text-xs font-medium text-[#c9d1d9] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            .asm
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Salvato' : 'Salva nel Progetto'}
          </button>
        </div>
      </div>
      {ioMessage && (
        <div className="px-3.5 py-2 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#79c0ff]">
          {ioMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tools & Palette */}
        <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 space-y-4">
          <div>
            <div className="text-xs font-semibold text-[#8b949e] mb-2">Strumenti</div>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'brush', label: 'Pennello', icon: Pencil },
                  { id: 'text', label: 'Testo', icon: Type },
                  { id: 'box', label: 'Cornice', icon: BoxSelect },
                  { id: 'fill', label: 'Riempi', icon: PaintBucket },
                  { id: 'eraser', label: 'Gomma', icon: Eraser },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTool(t.id);
                      setBoxStart(null);
                    }}
                    className={`py-2 px-1 rounded border text-[11px] font-medium flex flex-col items-center gap-1 transition-colors ${
                      tool === t.id
                        ? 'bg-[#232d42] border-[#4f6df5] text-white'
                        : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
            {tool === 'text' && (
              <p className="text-[11px] text-[#79c0ff] mt-2">
                Clicca una cella sulla griglia e digita direttamente dalla tastiera (A–Z, 0–9, frecce).
              </p>
            )}
            {tool === 'box' && (
              <p className="text-[11px] text-[#79c0ff] mt-2">
                {boxStart
                  ? `Angolo iniziale (${boxStart.r},${boxStart.c}): clicca l'angolo opposto.`
                  : 'Clicca due angoli sulla griglia per tracciare una cornice HUD.'}
              </p>
            )}
          </div>

          {/* Colors */}
          <div className="grid grid-cols-2 gap-3 border-t border-[#2a3347] pt-3">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#c9d1d9]">Colore Testo/Tile</div>
              <div className="grid grid-cols-8 gap-1">
                {C64_PALETTE.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFgColor(c.id)}
                    className={`h-4 rounded-sm border ${fgColor === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#c9d1d9]">Sfondo ($D021)</div>
              <div className="grid grid-cols-8 gap-1">
                {C64_PALETTE.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setBgColor(c.id)}
                    className={`h-4 rounded-sm border ${bgColor === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Bordo ($D020): <span className="text-white">{C64_PALETTE[borderColor]?.name}</span>
            </div>
            <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBorderColor(c.id)}
                  className={`h-4 rounded-sm border ${borderColor === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'}`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          {/* Character palette */}
          <div className="border-t border-[#2a3347] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#8b949e]">
              Caratteri & Tile disponibili ({charset.length})
            </div>
            <div className="grid grid-cols-6 gap-1.5 max-h-52 overflow-y-auto pr-1">
              {charset.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => {
                    setSelectedCharId(tile.id);
                    if (tool === 'eraser' || tool === 'text') setTool('brush');
                  }}
                  title={`${tile.label} ($${tile.id.toString(16).toUpperCase().padStart(2, '0')})`}
                  className={`p-1.5 rounded border flex items-center justify-center ${
                    selectedCharId === tile.id
                      ? 'border-[#4f6df5] bg-[#1f293d]'
                      : 'border-[#242c3d] bg-[#0d1117] hover:border-[#445373]'
                  }`}
                >
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(8, 2px)' }}>
                    {tile.pixels.flatMap((row, r) =>
                      row.map((v, c) => (
                        <div
                          key={`${r}-${c}`}
                          style={{
                            width: 2,
                            height: 2,
                            backgroundColor: v ? C64_PALETTE[fgColor]?.hex ?? '#FFFFFF' : 'transparent',
                          }}
                        />
                      ))
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main 40x25 Canvas */}
        <section
          className="lg:col-span-8 rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col gap-3"
          onMouseUp={() => setIsPainting(false)}
          onMouseLeave={() => {
            setIsPainting(false);
            setHoverCell(null);
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[#8b949e] tabular-nums">
              {hoverCell
                ? `Riga ${hoverCell.r} · Col ${hoverCell.c} · Screen RAM $${(
                    0x0400 +
                    hoverCell.r * 40 +
                    hoverCell.c
                  )
                    .toString(16)
                    .toUpperCase()}`
                : 'Griglia 40×25 (1000 byte: $0400–$07E7)'}
            </span>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs ${
                showGrid
                  ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                  : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              Griglia
            </button>
          </div>

          <div
            className="rounded-lg p-4 flex justify-center border border-[#2a3347]"
            style={{ backgroundColor: C64_PALETTE[borderColor]?.hex ?? '#40318D' }}
          >
            <canvas
              ref={canvasRef}
              width={640}
              height={400}
              onMouseDown={(e) => {
                const cell = getCellFromMouse(e);
                setIsPainting(true);
                applyToolAt(cell.r, cell.c);
              }}
              onMouseMove={(e) => {
                const cell = getCellFromMouse(e);
                setHoverCell(cell);
                if (isPainting && (tool === 'brush' || tool === 'eraser')) {
                  applyToolAt(cell.r, cell.c);
                }
              }}
              className="w-full max-w-[720px] aspect-[16/10] cursor-crosshair rounded-sm"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
