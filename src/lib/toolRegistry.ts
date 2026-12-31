import {
  Blocks,
  BookOpen,
  Code2,
  Cpu,
  FileText,
  FolderGit2,
  Grid2x2,
  LayoutDashboard,
  LayoutGrid,
  MemoryStick,
  Monitor,
  Music,
  SquareCode,
  type LucideIcon,
} from 'lucide-react';

export type StudioTab =
  | 'overview'
  | 'ide'
  | 'monitor'
  | 'blockly'
  | 'sprite'
  | 'char'
  | 'screen'
  | 'sid'
  | 'repo'
  | 'builder'
  | 'memory'
  | 'docs'
  | 'notebook';

export type ToolCategory = 'sviluppo' | 'assets' | 'strumenti';

export interface StudioToolMeta {
  id: StudioTab;
  label: string;
  shortLabel: string;
  category: ToolCategory;
  icon: LucideIcon;
  description: string;
  phase: string;
}

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  sviluppo: 'Sviluppo',
  assets: 'Asset Studio',
  strumenti: 'Strumenti & Docs',
};

const CORE_STUDIO_TOOLS: StudioToolMeta[] = [
  {
    id: 'overview',
    label: 'Panoramica',
    shortLabel: 'Home',
    category: 'sviluppo',
    icon: LayoutDashboard,
    description: 'Architettura a 5 layer, stato suite e accesso rapido.',
    phase: 'v0.7.0',
  },
  {
    id: 'ide',
    label: 'IDE Python',
    shortLabel: 'IDE',
    category: 'sviluppo',
    icon: Code2,
    description: 'Editor Python → Assembly 6502 → PRG / CRT / D64.',
    phase: 'v0.5.0',
  },
  {
    id: 'monitor',
    label: 'Monitor 6502',
    shortLabel: 'Monitor',
    category: 'sviluppo',
    icon: Monitor,
    description: 'Emulatore reale 6502 + VIC-II per gli 8 giochi ACME e i PRG dell’IDE.',
    phase: 'Fase B',
  },
  {
    id: 'blockly',
    label: 'Visual Blocks',
    shortLabel: 'Blocks',
    category: 'sviluppo',
    icon: Blocks,
    description: 'Composizione visuale a blocchi con export Python c64lib e ACME engine.',
    phase: 'Fase C',
  },
  {
    id: 'repo',
    label: 'Repository',
    shortLabel: 'Repo',
    category: 'sviluppo',
    icon: FolderGit2,
    description: 'Esploratore e modifica di tutti i sorgenti GitHub.',
    phase: 'v0.2.0',
  },
  {
    id: 'sprite',
    label: 'SpritePad',
    shortLabel: 'Sprite',
    category: 'assets',
    icon: Grid2x2,
    description: 'Editor sprite 24×21 Hi-Res e 12×21 Multicolor.',
    phase: 'v0.6.0',
  },
  {
    id: 'char',
    label: 'CharPad',
    shortLabel: 'Char',
    category: 'assets',
    icon: SquareCode,
    description: 'Editor charset 8×8 con banco da 16 glifi condivisi.',
    phase: 'v0.6.0',
  },
  {
    id: 'screen',
    label: 'Screen & Map',
    shortLabel: 'Mappa',
    category: 'assets',
    icon: LayoutGrid,
    description: 'Editor schermate 40×25 con export RLE e Tiled JSON.',
    phase: 'v0.6.0',
  },
  {
    id: 'sid',
    label: 'SID Studio',
    shortLabel: 'SID',
    category: 'assets',
    icon: Music,
    description: 'Tracker chiptune a 3 voci 6581/8580, ADSR ed effetti SFX PAL.',
    phase: 'Fase C',
  },
  {
    id: 'builder',
    label: 'Builder PRG rapido',
    shortLabel: 'PRG',
    category: 'strumenti',
    icon: Cpu,
    description: 'Assembler 6502 interattivo lato browser.',
    phase: 'v0.2.0',
  },
  {
    id: 'memory',
    label: 'Mappa memoria',
    shortLabel: 'RAM',
    category: 'strumenti',
    icon: MemoryStick,
    description: 'Regioni $0000–$FFFF e registri VIC-II / SID / CIA.',
    phase: 'v0.2.0',
  },
  {
    id: 'docs',
    label: 'Docs & Tutorial',
    shortLabel: 'Docs',
    category: 'strumenti',
    icon: FileText,
    description: 'Corso guidato passo-passo da Zero a Star Runner 64.',
    phase: 'v0.4.0',
  },
  {
    id: 'notebook',
    label: 'Note Notebook',
    shortLabel: 'Note',
    category: 'strumenti',
    icon: BookOpen,
    description: 'Appunti di progetto convertibili in moduli Layer 4.',
    phase: 'v0.2.0',
  },
];

const customTools: StudioToolMeta[] = [];

/** Consente di registrare estensioni modulari future (es. SID Studio, Debugger 6502). */
export function registerStudioTool(tool: StudioToolMeta): void {
  if (!customTools.some((t) => t.id === tool.id)) {
    customTools.push(tool);
  }
}

export function getStudioTools(): StudioToolMeta[] {
  return [...CORE_STUDIO_TOOLS, ...customTools];
}

export function getStudioToolTitle(id: StudioTab): string {
  return getStudioTools().find((t) => t.id === id)?.label ?? 'c64lib Studio';
}

export const TOOL_CATEGORIES: ToolCategory[] = ['sviluppo', 'assets', 'strumenti'];
