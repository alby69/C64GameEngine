"""Protocollo Fastloader 1541, esportatore immagini disco .d64 e salvataggio High Score."""

from pathlib import Path
from typing import Any, Dict, Optional

from ..core.assembler import Simple6502Assembler
from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import CIA1, CIA2
from ..hardware.memory import MemoryMap


class FastloaderManager:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def install_fastloader(self) -> None:
        self.builder.add_comment("--- Inizializzazione Fastloader 1541 (CIA2 2-Bit) ---")
        self.builder.emit(CPU6502.LDA(0x7F))
        self.builder.emit(CPU6502.STA(CIA1.ICR, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0x3F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(CIA2.PRA, AddressingMode.ABSOLUTE))

    def load_level_data(self, filename: str, ram_address: int) -> None:
        self.builder.add_comment(f"--- Fastload '{filename}' in RAM a ${ram_address:04X} ---")
        self.builder.emit(CPU6502.LDA(ram_address & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((ram_address >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))


class D64DiskImageExporter:
    """Generatore di immagini disco floppy Commodore 1541 (.d64, 35 tracce, 174.848 byte)."""

    SECTORS_PER_TRACK = [
        21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21,
        19, 19, 19, 19, 19, 19, 19,
        18, 18, 18, 18, 18, 18,
        17, 17, 17, 17, 17,
    ]
    IMAGE_SIZE = 174848

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    @classmethod
    def _get_sector_offset(cls, track: int, sector: int) -> int:
        if not (1 <= track <= 35):
            raise ValueError(f"Traccia fuori range (1-35): {track}")
        sec_count = cls.SECTORS_PER_TRACK[track - 1]
        if not (0 <= sector < sec_count):
            raise ValueError(f"Settore fuori range per traccia {track}: {sector}")
        return (sum(cls.SECTORS_PER_TRACK[: track - 1]) + sector) * 256

    @classmethod
    def _find_next_free_data_sector(cls, free_map: Dict[int, list[bool]]) -> tuple[int, int]:
        for tr in range(1, 36):
            if tr == 18:
                continue
            for sc in range(cls.SECTORS_PER_TRACK[tr - 1]):
                if free_map[tr][sc]:
                    return tr, sc
        raise RuntimeError("Immagine D64 piena: nessun settore libero disponibile.")

    @classmethod
    def read_directory(cls, d64_bytes: bytes) -> list[Dict[str, Any]]:
        """Legge l'intera catena directory partendo da traccia 18, settore 1."""
        entries: list[Dict[str, Any]] = []
        visited: set[tuple[int, int]] = set()
        curr_t, curr_s = 18, 1
        while curr_t != 0 and (curr_t, curr_s) not in visited:
            visited.add((curr_t, curr_s))
            off = cls._get_sector_offset(curr_t, curr_s)
            next_t, next_s = d64_bytes[off], d64_bytes[off + 1]
            for idx in range(8):
                e_off = off + 2 + idx * 32
                ftype = d64_bytes[e_off]
                if ftype == 0x00:
                    continue
                raw_name = d64_bytes[e_off + 3 : e_off + 19]
                name = bytes(b for b in raw_name if b != 0xA0).decode("ascii", errors="ignore")
                blocks = d64_bytes[e_off + 28] | (d64_bytes[e_off + 29] << 8)
                entries.append(
                    {
                        "type": ftype,
                        "track": d64_bytes[e_off + 1],
                        "sector": d64_bytes[e_off + 2],
                        "name": name,
                        "blocks": blocks,
                    }
                )
            curr_t, curr_s = next_t, next_s
        return entries

    def export_d64_image(
        self,
        output_d64_filename: str = "dist/game.d64",
        disk_name: str = "C64LIB DISK",
        disk_id: str = "26",
        prg_entry_name: str = "GAME",
        config_files: Optional[Dict[str, bytes]] = None,
    ) -> str:
        d64 = bytearray(self.IMAGE_SIZE)
        fill_a0 = bytes([0xA0])

        free_map = {tr: [True] * self.SECTORS_PER_TRACK[tr - 1] for tr in range(1, 36)}
        free_map[18][0] = False  # BAM
        free_map[18][1] = False  # Primo settore directory

        prg_data = Simple6502Assembler(self.builder).assemble_bytes()
        files_to_write = [(prg_entry_name.upper(), 0x82, prg_data)]
        if config_files:
            for fname, fcontent in config_files.items():
                files_to_write.append((fname.upper(), 0x81, fcontent))

        dir_entries = []

        for name, ftype, content in files_to_write:
            curr_track, curr_sector = self._find_next_free_data_sector(free_map)
            first_t, first_s = curr_track, curr_sector
            blocks = [content[i : i + 254] for i in range(0, max(1, len(content)), 254)]

            for b_idx, block in enumerate(blocks):
                free_map[curr_track][curr_sector] = False
                is_last = b_idx == len(blocks) - 1
                if is_last:
                    next_t, next_s = 0, len(block) + 1
                else:
                    next_t, next_s = self._find_next_free_data_sector(free_map)
                off = self._get_sector_offset(curr_track, curr_sector)
                d64[off], d64[off + 1] = next_t, next_s
                d64[off + 2 : off + 2 + len(block)] = block
                if not is_last:
                    curr_track, curr_sector = next_t, next_s

            dir_entries.append((ftype, first_t, first_s, name, len(blocks)))

        # Allocazione multi-settore directory su traccia 18 (8 entry per settore)
        dir_chunks = [dir_entries[i : i + 8] for i in range(0, max(1, len(dir_entries)), 8)]
        dir_sectors = [1]
        for _ in range(1, len(dir_chunks)):
            next_dir_sec = next(
                (sc for sc in range(2, self.SECTORS_PER_TRACK[17]) if free_map[18][sc]),
                None,
            )
            if next_dir_sec is None:
                raise RuntimeError("Directory traccia 18 esaurita (max 144 file).")
            free_map[18][next_dir_sec] = False
            dir_sectors.append(next_dir_sec)

        # BAM su traccia 18, settore 0 (aggiornato dopo aver riservato tutti i settori directory)
        bam_off = self._get_sector_offset(18, 0)
        d64[bam_off], d64[bam_off + 1], d64[bam_off + 2] = 18, 1, 0x41
        for tr in range(1, 36):
            b_off = bam_off + 4 + (tr - 1) * 4
            free_bits = free_map[tr]
            d64[b_off] = sum(1 for b in free_bits if b)
            b1 = b2 = b3 = 0
            for s_idx, is_free in enumerate(free_bits):
                if is_free:
                    if s_idx < 8: b1 |= 1 << s_idx
                    elif s_idx < 16: b2 |= 1 << (s_idx - 8)
                    else: b3 |= 1 << (s_idx - 16)
            d64[b_off + 1], d64[b_off + 2], d64[b_off + 3] = b1, b2, b3

        d64[bam_off + 0x90 : bam_off + 0xA0] = disk_name.encode("ascii")[:16].ljust(16, fill_a0)
        d64[bam_off + 0xA0 : bam_off + 0xA2] = fill_a0 * 2
        d64[bam_off + 0xA2 : bam_off + 0xA4] = disk_id.encode("ascii")[:2].ljust(2, b"0")
        d64[bam_off + 0xA4] = 0xA0
        d64[bam_off + 0xA5], d64[bam_off + 0xA6], d64[bam_off + 0xA7] = ord("2"), ord("A"), 0xA0

        # Catena directory concatenata su traccia 18 (nessun troncamento a 8 file)
        for chunk_idx, chunk in enumerate(dir_chunks):
            dir_sec = dir_sectors[chunk_idx]
            dir_off = self._get_sector_offset(18, dir_sec)
            if chunk_idx + 1 < len(dir_sectors):
                d64[dir_off], d64[dir_off + 1] = 18, dir_sectors[chunk_idx + 1]
            else:
                d64[dir_off], d64[dir_off + 1] = 0x00, 0xFF
            for idx, (ftype, st_t, st_s, fname, num_blks) in enumerate(chunk):
                e_off = dir_off + 2 + idx * 32
                d64[e_off], d64[e_off + 1], d64[e_off + 2] = ftype, st_t, st_s
                d64[e_off + 3 : e_off + 19] = fname.encode("ascii")[:16].ljust(16, fill_a0)
                d64[e_off + 28], d64[e_off + 29] = num_blks & 0xFF, (num_blks >> 8) & 0xFF

        out_path = Path(output_d64_filename)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(d64))
        return str(out_path)


class HighScoreSaveManager:
    HIGHSCORE_RAM_BASE = 0xC400
    TABLE_SIZE_BYTES = 64

    def __init__(self, builder: ProgramBuilder, fastloader: Optional[Any] = None) -> None:
        self.builder = builder
        self.fastloader = fastloader

    def load_high_scores(self, filename: str = "HIGHSCORE.DAT") -> None:
        self.builder.add_comment(f"--- Fastload High Scores '{filename}' a ${self.HIGHSCORE_RAM_BASE:04X} ---")
        if self.fastloader:
            self.fastloader.load_level_data(filename, self.HIGHSCORE_RAM_BASE)
        else:
            self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))

    def save_high_scores(self, filename: str = "HIGHSCORE.DAT") -> None:
        self.builder.add_comment(f"--- Save High Scores (${self.HIGHSCORE_RAM_BASE:04X}) -> '{filename}' ---")
        self.builder.emit(CPU6502.SEI())
        self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_LO, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_DISK_HI, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0xE7, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(CIA2.PRA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.CLI())

    @classmethod
    def generate_default_highscore_file(cls) -> bytes:
        defaults = [
            (b"ALX", 0x00, 0x50, 0x00),
            (b"VIC", 0x00, 0x35, 0x00),
            (b"C64", 0x00, 0x20, 0x00),
            (b"BOB", 0x00, 0x10, 0x00),
            (b"DOT", 0x00, 0x05, 0x00),
        ]
        data = bytearray()
        for tag, hi, mid, lo in defaults:
            data.extend(tag)
            data.extend([hi, mid, lo, 0x00, 0x00])
        if len(data) < cls.TABLE_SIZE_BYTES:
            data.extend([0x00] * (cls.TABLE_SIZE_BYTES - len(data)))
        return bytes(data[: cls.TABLE_SIZE_BYTES])
