export interface D64InputFile {
  name: string;
  prgBytes: Uint8Array;
}

const SECTORS_PER_TRACK: number[] = [
  0,
  21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, // 1-17
  19, 19, 19, 19, 19, 19, 19, // 18-24
  18, 18, 18, 18, 18, 18, // 25-30
  17, 17, 17, 17, 17, // 31-35
];

const TOTAL_SECTORS = 683;
const SECTOR_SIZE = 256;

function getTrackSectorOffset(track: number, sector: number): number {
  let sectorIndex = 0;
  for (let t = 1; t < track; t++) {
    sectorIndex += SECTORS_PER_TRACK[t];
  }
  return (sectorIndex + sector) * SECTOR_SIZE;
}

function toPetsciiBytes(text: string, maxLen: number): number[] {
  const upper = text.toUpperCase().slice(0, maxLen);
  const out: number[] = [];
  for (let i = 0; i < maxLen; i++) {
    if (i < upper.length) {
      const ch = upper.charCodeAt(i);
      out.push(ch >= 32 && ch <= 95 ? ch : 0x20);
    } else {
      out.push(0xa0);
    }
  }
  return out;
}

/**
 * Genera un'immagine disco Commodore 1541 (.D64) standard a 35 tracce (174.848 byte).
 * Popola BAM su Traccia 18 Settore 0, directory DOS 2A su Traccia 18 Settore 1+
 * e catena di settori PRG con interleave standard.
 */
export function buildD64DiskImage(diskName: string, files: D64InputFile[]): Uint8Array {
  const image = new Uint8Array(TOTAL_SECTORS * SECTOR_SIZE);
  const freeBitmap: boolean[][] = [[]];

  for (let t = 1; t <= 35; t++) {
    freeBitmap[t] = Array.from({ length: SECTORS_PER_TRACK[t] }, () => true);
  }

  // Riserva Traccia 18 Settore 0 (BAM) e Settore 1 (prima directory)
  freeBitmap[18][0] = false;
  freeBitmap[18][1] = false;

  const allocSector = (preferredTrack: number, preferredSector: number): { track: number; sector: number } => {
    const tryTrack = (t: number, startSec: number): { track: number; sector: number } | null => {
      if (t === 18 || t < 1 || t > 35) return null;
      const count = SECTORS_PER_TRACK[t];
      for (let off = 0; off < count; off++) {
        const s = (startSec + off) % count;
        if (freeBitmap[t][s]) {
          freeBitmap[t][s] = false;
          return { track: t, sector: s };
        }
      }
      return null;
    };

    const direct = tryTrack(preferredTrack, preferredSector);
    if (direct) return direct;

    for (let t = 1; t <= 35; t++) {
      const found = tryTrack(t, 0);
      if (found) return found;
    }
    throw new Error('Spazio esaurito su disco D64 (max 664 settori liberi)');
  };

  interface DirRecord {
    name: string;
    firstTrack: number;
    firstSector: number;
    sectorCount: number;
  }
  const dirRecords: DirRecord[] = [];

  for (const file of files) {
    const payload = file.prgBytes.length > 0 ? file.prgBytes : new Uint8Array([0x01, 0x08]);
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < payload.length; i += 254) {
      chunks.push(payload.slice(i, i + 254));
    }

    const allocated: { track: number; sector: number }[] = [];
    let curT = 17;
    let curS = 0;
    for (let i = 0; i < chunks.length; i++) {
      const loc = allocSector(curT, curS);
      allocated.push(loc);
      curT = loc.track;
      curS = (loc.sector + 10) % SECTORS_PER_TRACK[curT];
    }

    for (let i = 0; i < chunks.length; i++) {
      const loc = allocated[i];
      const offset = getTrackSectorOffset(loc.track, loc.sector);
      const chunk = chunks[i];
      if (i + 1 < chunks.length) {
        const nextLoc = allocated[i + 1];
        image[offset] = nextLoc.track;
        image[offset + 1] = nextLoc.sector;
      } else {
        image[offset] = 0x00;
        image[offset + 1] = Math.min(255, 1 + chunk.length);
      }
      image.set(chunk, offset + 2);
    }

    dirRecords.push({
      name: file.name,
      firstTrack: allocated[0].track,
      firstSector: allocated[0].sector,
      sectorCount: chunks.length,
    });
  }

  // Scrivi blocchi directory su Traccia 18 (8 voci da 32 byte per settore)
  const dirSectorsCount = Math.max(1, Math.ceil(dirRecords.length / 8));
  const dirSectors: number[] = [1];
  for (let i = 1; i < dirSectorsCount && i < 18; i++) {
    const sec = 1 + i * 3 <= 18 ? 1 + i * 3 : i + 1;
    freeBitmap[18][sec] = false;
    dirSectors.push(sec);
  }

  for (let ds = 0; ds < dirSectors.length; ds++) {
    const sec = dirSectors[ds];
    const secOffset = getTrackSectorOffset(18, sec);
    if (ds + 1 < dirSectors.length) {
      image[secOffset] = 18;
      image[secOffset + 1] = dirSectors[ds + 1];
    } else {
      image[secOffset] = 0x00;
      image[secOffset + 1] = 0xff;
    }

    for (let slot = 0; slot < 8; slot++) {
      const recIdx = ds * 8 + slot;
      if (recIdx >= dirRecords.length) break;
      const rec = dirRecords[recIdx];
      const entryOff = secOffset + slot * 32;
      image[entryOff + 2] = 0x82; // PRG chiuso
      image[entryOff + 3] = rec.firstTrack;
      image[entryOff + 4] = rec.firstSector;
      const nameBytes = toPetsciiBytes(rec.name, 16);
      for (let k = 0; k < 16; k++) {
        image[entryOff + 5 + k] = nameBytes[k];
      }
      image[entryOff + 30] = rec.sectorCount & 0xff;
      image[entryOff + 31] = (rec.sectorCount >> 8) & 0xff;
    }
  }

  // Scrivi BAM su Traccia 18 Settore 0
  const bamOffset = getTrackSectorOffset(18, 0);
  image[bamOffset + 0] = 18;
  image[bamOffset + 1] = 1;
  image[bamOffset + 2] = 0x41; // DOS 'A'
  image[bamOffset + 3] = 0x00;

  for (let t = 1; t <= 35; t++) {
    let freeCount = 0;
    let mask = 0;
    for (let s = 0; s < SECTORS_PER_TRACK[t]; s++) {
      if (freeBitmap[t][s]) {
        freeCount++;
        mask |= 1 << s;
      }
    }
    const off = bamOffset + 4 + (t - 1) * 4;
    image[off + 0] = freeCount;
    image[off + 1] = mask & 0xff;
    image[off + 2] = (mask >> 8) & 0xff;
    image[off + 3] = (mask >> 16) & 0xff;
  }

  const labelBytes = toPetsciiBytes(diskName, 16);
  for (let k = 0; k < 16; k++) {
    image[bamOffset + 0x90 + k] = labelBytes[k];
  }
  image[bamOffset + 0xa0] = 0xa0;
  image[bamOffset + 0xa1] = 0xa0;
  image[bamOffset + 0xa2] = 0x36; // '6'
  image[bamOffset + 0xa3] = 0x34; // '4'
  image[bamOffset + 0xa4] = 0xa0;
  image[bamOffset + 0xa5] = 0x32; // '2'
  image[bamOffset + 0xa6] = 0x41; // 'A'
  image[bamOffset + 0xa7] = 0xa0;
  image[bamOffset + 0xa8] = 0xa0;
  image[bamOffset + 0xa9] = 0xa0;
  image[bamOffset + 0xaa] = 0xa0;

  return image;
}
