export interface C64Color {
  id: number;
  name: string;
  constant: string;
  hex: string;
}

export const C64_PALETTE: C64Color[] = [
  { id: 0, name: 'Nero', constant: 'COLOR_BLACK', hex: '#000000' },
  { id: 1, name: 'Bianco', constant: 'COLOR_WHITE', hex: '#FFFFFF' },
  { id: 2, name: 'Rosso', constant: 'COLOR_RED', hex: '#883932' },
  { id: 3, name: 'Ciano', constant: 'COLOR_CYAN', hex: '#67B6BD' },
  { id: 4, name: 'Viola', constant: 'COLOR_PURPLE', hex: '#8B3F96' },
  { id: 5, name: 'Verde', constant: 'COLOR_GREEN', hex: '#55A049' },
  { id: 6, name: 'Blu', constant: 'COLOR_BLUE', hex: '#40318D' },
  { id: 7, name: 'Giallo', constant: 'COLOR_YELLOW', hex: '#BFCE72' },
  { id: 8, name: 'Arancione', constant: 'COLOR_ORANGE', hex: '#8B5429' },
  { id: 9, name: 'Marrone', constant: 'COLOR_BROWN', hex: '#574200' },
  { id: 10, name: 'Rosso Chiaro', constant: 'COLOR_LIGHTRED', hex: '#B86962' },
  { id: 11, name: 'Grigio Scuro', constant: 'COLOR_DARKGREY', hex: '#505050' },
  { id: 12, name: 'Grigio', constant: 'COLOR_GREY', hex: '#787878' },
  { id: 13, name: 'Verde Chiaro', constant: 'COLOR_LIGHTGREEN', hex: '#94E089' },
  { id: 14, name: 'Blu Chiaro', constant: 'COLOR_LIGHTBLUE', hex: '#7869C4' },
  { id: 15, name: 'Grigio Chiaro', constant: 'COLOR_LIGHTGREY', hex: '#9F9F9F' },
];

export interface VirtualFile {
  id: string;
  path: string;
  name: string;
  folder: 'engine' | 'game' | 'docs';
  readOnly?: boolean;
  content: string;
}

export interface GameProject {
  id: string;
  slug: string;
  prefix: string;
  title: string;
  description: string;
  borderColor: number;
  bgColor: number;
  textColor: number;
  usesSprites: boolean;
  usesSid: boolean;
  usesInput: boolean;
  titleLine1: string;
  titleLine2: string;
  isBuiltIn?: boolean;
  files: VirtualFile[];
}
