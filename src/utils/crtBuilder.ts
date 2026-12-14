/**
 * Costruttore immagini cartuccia Commodore 64 standard CCS64 / VICE (.CRT v1.00, 8KB Normal Cartridge).
 * Inserisce un piccolo bootloader 6502 a $8000 ("CBM80" autostart) che copia il payload .PRG in RAM ($0801+)
 * e avvia la routine di ingresso ($0810 o indirizzo rilevato nello stub BASIC SYS).
 */

function writeAsciiPadded(target: Uint8Array, offset: number, text: string, len: number, pad = 0x20): void {
  const clean = text.toUpperCase();
  for (let i = 0; i < len; i++) {
    target[offset + i] = i < clean.length ? clean.charCodeAt(i) & 0x7f : pad;
  }
}

function parseBasicSysEntryAddress(prgBytes: Uint8Array): number {
  if (prgBytes.length < 14) return 0x0810;
  // Cerca il token BASIC SYS ($9E) seguito da cifre ASCII nella prima riga BASIC
  for (let i = 4; i < Math.min(48, prgBytes.length - 4); i++) {
    if (prgBytes[i] === 0x9e) {
      let digits = '';
      for (let j = i + 1; j < Math.min(i + 8, prgBytes.length); j++) {
        const ch = prgBytes[j];
        if (ch >= 0x30 && ch <= 0x39) {
          digits += String.fromCharCode(ch);
        } else if (digits.length > 0) {
          break;
        }
      }
      const parsed = parseInt(digits, 10);
      if (Number.isFinite(parsed) && parsed >= 0x0800 && parsed <= 0xffff) {
        return parsed;
      }
    }
  }
  const loadAddr = prgBytes[0] | (prgBytes[1] << 8);
  return loadAddr === 0x0801 ? 0x0810 : loadAddr;
}

/**
 * Costruisce una cartuccia C64 .CRT (Normal 8KB o 16KB se il PRG supera 7.5 KB) pronta per VICE (`x64sc -cartcrt`) e Kung Fu Flash / EasyFlash / SD2IEC tools.
 */
export function buildCrtCartridgeImage(title: string, prgBytes: Uint8Array): Uint8Array {
  if (prgBytes.length < 3) {
    throw new Error('PRG vuoto o non valido per la generazione .CRT.');
  }

  const loadAddr = prgBytes[0] | (prgBytes[1] << 8);
  const payload = prgBytes.slice(2);
  const entryAddr = parseBasicSysEntryAddress(prgBytes);

  // Dimensione ROM: 8KB ($2000) o 16KB ($4000) con margine per il bootloader 6502
  const romSize = payload.length + 128 <= 8192 ? 8192 : 16384;
  if (payload.length + 128 > 16384) {
    throw new Error(
      `Il file .PRG (${payload.length} B) supera il limite massimo 16KB di una cartuccia Normal .CRT.`
    );
  }

  const rom = new Uint8Array(romSize);
  rom.fill(0xff);

  // Intestazione autostart Commodore 64 a $8000:
  // $8000-$8001: Cold start vector ($800A)
  // $8002-$8003: Warm start vector ($800A)
  // $8004-$8008: "CBM80" ($C3 $C2 $CD $38 $30)
  rom[0] = 0x0a;
  rom[1] = 0x80;
  rom[2] = 0x0a;
  rom[3] = 0x80;
  rom[4] = 0xc3;
  rom[5] = 0xc2;
  rom[6] = 0xcd;
  rom[7] = 0x38;
  rom[8] = 0x30;
  rom[9] = 0x00;

  // Bootloader 6502 a $800A:
  // Copia `payload` da $8080 -> `loadAddr` usando ZP $FB/$FC (src) e $FD/$FE (dst), poi `JMP entryAddr`
  const payloadOffsetInRom = 0x0080;
  const srcStart = 0x8000 + payloadOffsetInRom;
  const pageCount = Math.ceil(payload.length / 256);

  const bootCode: number[] = [
    0x78, // SEI
    0xd8, // CLD
    0xa2, 0xff, // LDX #$FF
    0x9a, // TXS
    0x20, 0x84, 0xfd, // JSR $FD84 (IOINIT)
    0x20, 0x87, 0xfd, // JSR $FD87 (RAMTAS? Actually $FF84 IOINIT, $FF8A RESTOR, $FF81 SCINIT)
  ];
  // Sostituiamo con routine KERNAL sicura e deterministica:
  bootCode.length = 0;
  bootCode.push(
    0x78, // SEI
    0xd8, // CLD
    0xa2, 0xff, // LDX #$FF
    0x9a, // TXS
    0x20, 0x84, 0xff, // JSR $FF84 (IOINIT)
    0x20, 0x87, 0xff, // JSR $FF87 (RAMTAS)
    0x20, 0x8a, 0xff, // JSR $FF8A (RESTOR)
    0x20, 0x81, 0xff, // JSR $FF81 (CINT)
    // Imposta puntatore sorgente ($FB/$FC) = srcStart
    0xa9, srcStart & 0xff,
    0x85, 0xfb,
    0xa9, (srcStart >> 8) & 0xff,
    0x85, 0xfc,
    // Imposta puntatore destinazione ($FD/$FE) = loadAddr
    0xa9, loadAddr & 0xff,
    0x85, 0xfd,
    0xa9, (loadAddr >> 8) & 0xff,
    0x85, 0xfe,
    // Copia `pageCount` pagine da 256 byte
    0xa2, pageCount & 0xff, // LDX #pageCount
    0xa0, 0x00, // LDY #$00
    // loop:
    0xb1, 0xfb, // LDA ($FB),Y
    0x91, 0xfd, // STA ($FD),Y
    0xc8, // INY
    0xd0, 0xf9, // BNE -7
    0xe6, 0xfc, // INC $FC
    0xe6, 0xfe, // INC $FE
    0xca, // DEX
    0xd0, 0xf2, // BNE -14
    0x58, // CLI
    0x4c, entryAddr & 0xff, (entryAddr >> 8) & 0xff // JMP entryAddr
  );

  for (let i = 0; i < bootCode.length; i++) {
    rom[0x000a + i] = bootCode[i];
  }
  rom.set(payload, payloadOffsetInRom);

  // Header CRT (64 byte) + 1 pacchetto CHIP (16 byte header + romSize byte ROM)
  const crt = new Uint8Array(64 + 16 + romSize);
  writeAsciiPadded(crt, 0, 'C64 CARTRIDGE   ', 16, 0x20);
  // Header length: 64 ($00000040 big-endian)
  crt[16] = 0x00;
  crt[17] = 0x00;
  crt[18] = 0x00;
  crt[19] = 0x40;
  // Version v1.00 ($0100)
  crt[20] = 0x01;
  crt[21] = 0x00;
  // Hardware type: 0 = Normal cartridge
  crt[22] = 0x00;
  crt[23] = 0x00;
  // EXROM = 0 (attivo), GAME = 1 (inattivo per 8K; 0 per 16K)
  crt[24] = 0x00;
  crt[25] = romSize === 8192 ? 0x01 : 0x00;
  // Cartridge Name (bytes 32..63)
  writeAsciiPadded(crt, 32, title || 'C64 GAME ENGINE', 32, 0x00);

  // Pacchetto CHIP a offset 64
  const chipOff = 64;
  writeAsciiPadded(crt, chipOff, 'CHIP', 4, 0x20);
  const packetLen = 16 + romSize;
  crt[chipOff + 4] = (packetLen >>> 24) & 0xff;
  crt[chipOff + 5] = (packetLen >>> 16) & 0xff;
  crt[chipOff + 6] = (packetLen >>> 8) & 0xff;
  crt[chipOff + 7] = packetLen & 0xff;
  // Chip type: 0 = ROM
  crt[chipOff + 8] = 0x00;
  crt[chipOff + 9] = 0x00;
  // Bank 0
  crt[chipOff + 10] = 0x00;
  crt[chipOff + 11] = 0x00;
  // Load address $8000 (big-endian)
  crt[chipOff + 12] = 0x80;
  crt[chipOff + 13] = 0x00;
  // ROM image size (big-endian)
  crt[chipOff + 14] = (romSize >> 8) & 0xff;
  crt[chipOff + 15] = romSize & 0xff;

  crt.set(rom, chipOff + 16);
  return crt;
}
