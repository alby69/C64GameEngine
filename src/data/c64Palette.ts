export interface C64Color {
  index: number;
  name: string;
  constant: string;
  hex: string;
}

/** Authentic Colodore/Pepto Commodore 64 16-color palette */
export const C64_PALETTE: C64Color[] = [
  { index: 0, name: 'Nero', constant: 'BLACK', hex: '#000000' },
  { index: 1, name: 'Bianco', constant: 'WHITE', hex: '#FFFFFF' },
  { index: 2, name: 'Rosso', constant: 'RED', hex: '#813338' },
  { index: 3, name: 'Ciano', constant: 'CYAN', hex: '#75CEC8' },
  { index: 4, name: 'Viola', constant: 'PURPLE', hex: '#8E3C97' },
  { index: 5, name: 'Verde', constant: 'GREEN', hex: '#56AC4D' },
  { index: 6, name: 'Blu', constant: 'BLUE', hex: '#2E2C9B' },
  { index: 7, name: 'Giallo', constant: 'YELLOW', hex: '#EDF171' },
  { index: 8, name: 'Arancione', constant: 'ORANGE', hex: '#8E5029' },
  { index: 9, name: 'Marrone', constant: 'BROWN', hex: '#553800' },
  { index: 10, name: 'Rosso chiaro', constant: 'LIGHT_RED', hex: '#C46C71' },
  { index: 11, name: 'Grigio scuro', constant: 'DARK_GREY', hex: '#4A4A4A' },
  { index: 12, name: 'Grigio medio', constant: 'GREY', hex: '#7B7B7B' },
  { index: 13, name: 'Verde chiaro', constant: 'LIGHT_GREEN', hex: '#A9FF9F' },
  { index: 14, name: 'Azzurro', constant: 'LIGHT_BLUE', hex: '#706DEB' },
  { index: 15, name: 'Grigio chiaro', constant: 'LIGHT_GREY', hex: '#B2B2B2' },
];

export interface MemoryRegion {
  id: string;
  start: number;
  end: number;
  label: string;
  category: 'ram' | 'video' | 'io' | 'rom';
  pythonConst: string;
  summary: string;
  keyRegisters: { address: string; symbol: string; note: string }[];
}

export const C64_MEMORY_MAP: MemoryRegion[] = [
  {
    id: 'zp',
    start: 0x0000,
    end: 0x00ff,
    label: 'Zero Page',
    category: 'ram',
    pythonConst: 'ZP_START',
    summary:
      'Primi 256 byte ad accesso rapido (2-3 cicli). Contiene la porta CPU $00/$01 per il banking di memoria e i puntatori indiretti ($FB-$FE liberi per giochi).',
    keyRegisters: [
      { address: '$0000', symbol: 'CPU_DDR', note: 'Data Direction Register della porta CPU 6510' },
      { address: '$0001', symbol: 'CPU_PORT', note: 'Banking ROM: $35 disattiva BASIC e KERNAL lasciando I/O attivo' },
      { address: '$00FB-$00FE', symbol: 'ZP_FREE', note: 'Quattro byte completamente liberi per puntatori 16-bit del gioco' },
    ],
  },
  {
    id: 'stack',
    start: 0x0100,
    end: 0x01ff,
    label: 'Stack hardware 6502',
    category: 'ram',
    pythonConst: 'STACK_START',
    summary: 'Stack circolare a crescita verso il basso usato da JSR/RTS, PHA/PLA e salvataggio registri negli interrupt IRQ.',
    keyRegisters: [
      { address: '$0100-$01FF', symbol: 'STACK', note: '256 byte dedicati esclusivamente allo stack CPU' },
    ],
  },
  {
    id: 'screen',
    start: 0x0400,
    end: 0x07e7,
    label: 'Screen RAM (Bank 0)',
    category: 'video',
    pythonConst: 'SCREEN_RAM',
    summary: 'Matrice predefinita 40×25 caratteri (1000 byte) per il testo e i tile del gioco. Gli ultimi 8 byte ($07F8-$07FF) contengono i puntatori sprite.',
    keyRegisters: [
      { address: '$0400-$07E7', symbol: 'SCREEN_RAM', note: '1000 celle carattere (40 colonne × 25 righe)' },
      { address: '$07F8-$07FF', symbol: 'SPRITE_PTRS', note: 'Puntatori agli 8 sprite hardware (blocco = indirizzo / 64)' },
    ],
  },
  {
    id: 'basic',
    start: 0x0801,
    end: 0x9fff,
    label: 'RAM programma e dati',
    category: 'ram',
    pythonConst: 'BASIC_START',
    summary: 'Area principale da ~38 KB dove viene caricato il file .prg. Lo stub BASIC "10 SYS 2061" a $0801 avvia direttamente il codice macchina.',
    keyRegisters: [
      { address: '$0801', symbol: 'BASIC_START', note: 'Indirizzo standard di caricamento PRG con stub SYS' },
      { address: '$080D', symbol: 'CODE_START', note: 'Inizio tipico del codice macchina generato da c64lib' },
      { address: '$2000-$3FFF', symbol: 'BITMAP_OR_SPRITES', note: 'Area frequente per sprite, bitmap o musica SID' },
    ],
  },
  {
    id: 'basic_rom',
    start: 0xa000,
    end: 0xbfff,
    label: 'BASIC ROM / RAM nascosta',
    category: 'rom',
    pythonConst: 'BASIC_ROM',
    summary: '8 KB occupati dall’interprete BASIC V2. Scrivendo $35 in $0001 diventano 8 KB di RAM libera per livelli, sprite e tabelle lookup.',
    keyRegisters: [
      { address: '$A000-$BFFF', symbol: 'BASIC_ROM', note: 'Disattivabile via CPU_PORT ($01 = $35) per guadagnare RAM' },
    ],
  },
  {
    id: 'upper_ram',
    start: 0xc000,
    end: 0xcfff,
    label: 'RAM superiore libera',
    category: 'ram',
    pythonConst: 'HIGH_RAM',
    summary: '4 KB completamente liberi e non sovrapposti a ROM. Ottimi per routine di supporto, buffer o musica.',
    keyRegisters: [
      { address: '$C000-$CFFF', symbol: 'HIGH_RAM', note: '4096 byte sempre accessibili anche con BASIC attivo' },
    ],
  },
  {
    id: 'vic2',
    start: 0xd000,
    end: 0xd3ff,
    label: 'VIC-II (Video & Sprite)',
    category: 'io',
    pythonConst: 'VIC2_BASE',
    summary: 'Chip grafico 6567/6569: gestisce 8 sprite hardware, scroll fine X/Y, modi testo/bitmap/multicolor, collisioni e raster interrupt.',
    keyRegisters: [
      { address: '$D000-$D010', symbol: 'SPR_XY / MSB', note: 'Coordinate X/Y dei 8 sprite (MSB in $D010 per X ≥ 256)' },
      { address: '$D011', symbol: 'CTRL1', note: 'Bit 8 raster, modalità bitmap, ECM, righe 24/25, scroll verticale' },
      { address: '$D012', symbol: 'RASTER', note: 'Lettura/confronto della riga di scansione raster corrente' },
      { address: '$D015', symbol: 'SPR_ENABLE', note: 'Bitmask attivazione degli 8 sprite hardware' },
      { address: '$D016', symbol: 'CTRL2', note: 'Scroll orizzontale, multicolor, 38/40 colonne' },
      { address: '$D018', symbol: 'MEM_PTRS', note: 'Posizione di Screen RAM e set caratteri nel banco VIC' },
      { address: '$D019 / $D01A', symbol: 'IRQ_FLAG / MASK', note: 'Flag e maschera di abilitazione degli interrupt raster' },
      { address: '$D020', symbol: 'BORDER_COLOR', note: 'Colore del bordo schermo (0-15)' },
      { address: '$D021', symbol: 'BG_COLOR_0', note: 'Colore di sfondo principale (0-15)' },
    ],
  },
  {
    id: 'sid',
    start: 0xd400,
    end: 0xd7ff,
    label: 'SID (Sintetizzatore Audio)',
    category: 'io',
    pythonConst: 'SID_BASE',
    summary: 'Chip sonoro MOS 6581/8580 a 3 voci indipendenti con inviluppo ADSR, forme d’onda (triangolo, sega, onda quadra, rumore) e filtro multimodale.',
    keyRegisters: [
      { address: '$D400-$D406', symbol: 'VOICE_1', note: 'Frequenza Lo/Hi, Pulse Width, Control/Gate, AD, SR' },
      { address: '$D407-$D40D', symbol: 'VOICE_2', note: 'Secondo canale sintetizzatore con parametri identici' },
      { address: '$D40E-$D414', symbol: 'VOICE_3', note: 'Terzo canale (usabile anche per effetti rumore o modulazione)' },
      { address: '$D415-$D417', symbol: 'FILTER', note: 'Cutoff 11-bit, risonanza e routing delle voci sul filtro' },
      { address: '$D418', symbol: 'VOLUME_MODE', note: 'Volume globale (bit 0-3) e modo filtro LP/BP/HP (bit 4-6)' },
    ],
  },
  {
    id: 'color_ram',
    start: 0xd800,
    end: 0xdbff,
    label: 'Color RAM (4-bit)',
    category: 'video',
    pythonConst: 'COLOR_RAM',
    summary: '1000 nibble (solo i 4 bit bassi sono collegati) che assegnano il colore di primo piano a ogni cella della griglia 40×25.',
    keyRegisters: [
      { address: '$D800-$DBE7', symbol: 'COLOR_RAM', note: 'Indirizzo fisso indipendente dal banco VIC attivo' },
    ],
  },
  {
    id: 'cia',
    start: 0xdc00,
    end: 0xddff,
    label: 'CIA 1 & CIA 2 (Input / Timer / Bank)',
    category: 'io',
    pythonConst: 'CIA1_BASE',
    summary: 'Gestiscono joystick porta 1 e 2, matrice tastiera, timer hardware, interrupt NMI/IRQ e selezione del banco video da 16 KB del VIC-II.',
    keyRegisters: [
      { address: '$DC00', symbol: 'CIA1_PRA', note: 'Joystick Porta 2 (attivo basso) e colonne tastiera' },
      { address: '$DC01', symbol: 'CIA1_PRB', note: 'Joystick Porta 1 (attivo basso) e righe tastiera' },
      { address: '$DC0D', symbol: 'CIA1_ICR', note: 'Controllo interrupt timer CIA1 (scrivere $7F per disabilitare)' },
      { address: '$DD00', symbol: 'CIA2_PRA', note: 'Bit 0-1 selezionano il banco VIC-II (0=$0000, 1=$4000, 2=$8000, 3=$C000)' },
    ],
  },
  {
    id: 'kernal',
    start: 0xe000,
    end: 0xffff,
    label: 'KERNAL ROM / Vettori CPU',
    category: 'rom',
    pythonConst: 'KERNAL_ROM',
    summary: '8 KB di sistema operativo. Con $01 = $35 si può sostituire l’intera ROM con RAM per impostare direttamente i vettori hardware $FFFA-$FFFF.',
    keyRegisters: [
      { address: '$FFFA-$FFFB', symbol: 'VEC_NMI', note: 'Vettore Non-Maskable Interrupt (tasto RESTORE / CIA2)' },
      { address: '$FFFC-$FFFD', symbol: 'VEC_RESET', note: 'Vettore di reset CPU' },
      { address: '$FFFE-$FFFF', symbol: 'VEC_IRQ', note: 'Vettore Interrupt Request hardware (usato per raster IRQ)' },
    ],
  },
];

export function formatHex16(value: number): string {
  return '$' + (value & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

export function formatHex8(value: number): string {
  return '$' + (value & 0xff).toString(16).toUpperCase().padStart(2, '0');
}
