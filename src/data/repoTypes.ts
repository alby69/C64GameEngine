export type RepoFileGroup =
  | 'root'
  | 'layer0'
  | 'layer1'
  | 'layer2'
  | 'layer3'
  | 'layer4'
  | 'docs'
  | 'examples'
  | 'scripts'
  | 'tests'
  | 'github';

export interface RepoFile {
  path: string;
  language: 'python' | 'toml' | 'markdown' | 'yaml' | 'text';
  group: RepoFileGroup;
  layer?: 0 | 1 | 2 | 3 | 4;
  description: string;
  content: string;
}

export interface LayerMeta {
  id: 0 | 1 | 2 | 3 | 4;
  group: RepoFileGroup;
  title: string;
  packageName: string;
  scope: string;
  docPath: string;
  baselineCoverage: string;
  baselineLines: string;
}

export const ARCHITECTURE_LAYERS: LayerMeta[] = [
  {
    id: 0,
    group: 'layer0',
    title: 'Layer 0 · Core & MOS 6502',
    packageName: 'c64lib.core',
    scope: 'Byte/Word, 12 AddressingMode, 151 opcode legali, AST IR, IfBlock, Assembler 2-pass, Formatter, Linter, Profiler.',
    docPath: 'docs/01-layer0-core-6502.md',
    baselineCoverage: '61.12%',
    baselineLines: '371 / 607',
  },
  {
    id: 1,
    group: 'layer1',
    title: 'Layer 1 · Hardware & Driver',
    packageName: 'c64lib.hardware',
    scope: 'MemoryMap Zero Page, SystemVectors, VIC2 ($D000), SID ($D400), CIA1/CIA2 ($DC00/$DD00), Kernal e JoystickPort2.',
    docPath: 'docs/02-layer1-hardware-driver.md',
    baselineCoverage: '93.88%',
    baselineLines: '92 / 98',
  },
  {
    id: 2,
    group: 'layer2',
    title: 'Layer 2 · Subsystems',
    packageName: 'c64lib.subsystems',
    scope: 'Double Buffer ($D018), Fine Scroll ($D011/$D016), Palette Cycling, SID/SFX/MIDI Tracker e Raster IRQ.',
    docPath: 'docs/03-layer2-subsystems-video-audio.md',
    baselineCoverage: '22.15%',
    baselineLines: '72 / 325',
  },
  {
    id: 3,
    group: 'layer3',
    title: 'Layer 3 · Storage & Toolchain',
    packageName: 'c64lib.storage',
    scope: 'Fastloader 1541, immagini disco .D64 (35 tracce), cartucce .CRT, RLE $FE, Tiled 128×128 e 7 adapter assembler.',
    docPath: 'docs/04-layer3-storage-toolchain.md',
    baselineCoverage: '15.43%',
    baselineLines: '110 / 713',
  },
  {
    id: 4,
    group: 'layer4',
    title: 'Layer 4 · Gameplay Engine',
    packageName: 'c64lib.engine',
    scope: 'C64Game, stati gioco, punteggio BCD, vite, Multiplexer 24 sprite, IA nemici, bullet/item pool e Name Entry.',
    docPath: 'docs/05-layer4-gameplay-engine.md',
    baselineCoverage: '27.74%',
    baselineLines: '162 / 584',
  },
];
