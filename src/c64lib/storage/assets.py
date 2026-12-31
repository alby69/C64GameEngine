"""Importatori asset C64 (sprite 24x21, charset 8x8 da PNG/JSON) e TilemapLevelImporter (.MAP/.RLE)."""

import json
import struct
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple, Union

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from .compression import RLEDecompressor6502, RLERunLengthEncoder
from .disk import FastloaderManager

# Palette VIC-II standard (Pepto)
C64_PALETTE: List[Tuple[int, int, int]] = [
    (0, 0, 0),        # 0 Nero
    (255, 255, 255),  # 1 Bianco
    (104, 55, 43),    # 2 Rosso
    (112, 164, 178),  # 3 Ciano
    (111, 61, 134),   # 4 Viola
    (88, 141, 67),    # 5 Verde
    (53, 40, 121),    # 6 Blu
    (184, 199, 111),  # 7 Giallo
    (111, 79, 37),    # 8 Arancione
    (67, 57, 0),      # 9 Marrone
    (154, 103, 89),   # 10 Rosso chiaro
    (68, 68, 68),     # 11 Grigio scuro
    (108, 108, 108),  # 12 Grigio medio
    (154, 210, 132),  # 13 Verde chiaro
    (108, 94, 181),   # 14 Blu chiaro
    (149, 149, 149),  # 15 Grigio chiaro
]


def rgb_to_c64_color(r: int, g: int, b: int) -> int:
    """Restituisce l'indice colore VIC-II (0..15) più vicino per distanza euclidea RGB."""
    best_idx = 0
    best_dist = 10**9
    for idx, (pr, pg, pb) in enumerate(C64_PALETTE):
        d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
        if d < best_dist:
            best_dist = d
            best_idx = idx
    return best_idx


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def _read_png_rgba(source: Union[str, Path, bytes]) -> Tuple[int, int, List[List[Tuple[int, int, int, int]]]]:
    """Decodificatore PNG 8-bit non-interlacciato in Python puro (stdlib struct + zlib)."""
    raw = source if isinstance(source, (bytes, bytearray)) else Path(source).read_bytes()
    if raw[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("File non valido: firma PNG mancante.")

    pos = 8
    width = height = bit_depth = color_type = interlace = 0
    palette: List[Tuple[int, int, int]] = []
    trns: bytes = b""
    idat = bytearray()

    while pos < len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        chunk_type = raw[pos + 4 : pos + 8]
        data = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if chunk_type == b"IHDR":
            width, height, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(">IIBBBBB", data)
        elif chunk_type == b"PLTE":
            palette = [(data[i], data[i + 1], data[i + 2]) for i in range(0, len(data), 3)]
        elif chunk_type == b"tRNS":
            trns = data
        elif chunk_type == b"IDAT":
            idat.extend(data)
        elif chunk_type == b"IEND":
            break

    if bit_depth != 8 or interlace != 0:
        raise ValueError("Sono supportati solo PNG 8-bit non-interlacciati.")
    bpp_map = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    if color_type not in bpp_map:
        raise ValueError(f"Tipo colore PNG non supportato: {color_type}")
    bpp = bpp_map[color_type]
    stride = width * bpp

    inflated = zlib.decompress(bytes(idat))
    prev = bytearray(stride)
    rows: List[List[Tuple[int, int, int, int]]] = []
    idx = 0
    for _y in range(height):
        ftype = inflated[idx]
        idx += 1
        scan = bytearray(inflated[idx : idx + stride])
        idx += stride
        if ftype == 1:  # Sub
            for i in range(bpp, stride):
                scan[i] = (scan[i] + scan[i - bpp]) & 0xFF
        elif ftype == 2:  # Up
            for i in range(stride):
                scan[i] = (scan[i] + prev[i]) & 0xFF
        elif ftype == 3:  # Average
            for i in range(stride):
                left = scan[i - bpp] if i >= bpp else 0
                scan[i] = (scan[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:  # Paeth
            for i in range(stride):
                left = scan[i - bpp] if i >= bpp else 0
                up = prev[i]
                ul = prev[i - bpp] if i >= bpp else 0
                scan[i] = (scan[i] + _paeth(left, up, ul)) & 0xFF
        elif ftype != 0:
            raise ValueError(f"Filtro scanline PNG non valido: {ftype}")
        prev = scan

        row_px: List[Tuple[int, int, int, int]] = []
        for x in range(width):
            p = x * bpp
            if color_type == 0:
                g = scan[p]; row_px.append((g, g, g, 255))
            elif color_type == 2:
                row_px.append((scan[p], scan[p + 1], scan[p + 2], 255))
            elif color_type == 3:
                pi = scan[p]
                r, g, b = palette[pi]
                a = trns[pi] if pi < len(trns) else 255
                row_px.append((r, g, b, a))
            elif color_type == 4:
                g = scan[p]; row_px.append((g, g, g, scan[p + 1]))
            else:
                row_px.append((scan[p], scan[p + 1], scan[p + 2], scan[p + 3]))
        rows.append(row_px)
    return width, height, rows


def _encode_png_rgba(rows: Sequence[Sequence[Tuple[int, int, int, int]]]) -> bytes:
    """Helper interno per generare PNG RGBA minimi (utile anche per test e fixture)."""
    height = len(rows)
    width = len(rows[0]) if height else 0
    raw = bytearray()
    for row in rows:
        raw.append(0)  # Filter: None
        for r, g, b, a in row:
            raw.extend([r & 0xFF, g & 0xFF, b & 0xFF, a & 0xFF])

    def _chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", zlib.compress(bytes(raw)))
        + _chunk(b"IEND", b"")
    )


def _normalize_grid(raw_pixels: Sequence, width: int, height: int) -> List[List[int]]:
    """Converte lista di stringhe ASCII, matrice 2D o array piatto in griglia height x width."""
    if not raw_pixels:
        return [[0] * width for _ in range(height)]
    if isinstance(raw_pixels[0], str):
        if len(raw_pixels) != height:
            raise ValueError(f"Altezza griglia attesa {height}, trovata {len(raw_pixels)}.")
        char_map = {".": 0, " ": 0, "0": 0, "#": 1, "1": 1, "2": 2, "3": 3}
        grid = []
        for row_s in raw_pixels:
            if len(row_s) != width:
                raise ValueError(f"Larghezza riga attesa {width}, trovata {len(row_s)}.")
            grid.append([char_map.get(ch, 1) for ch in row_s])
        return grid
    if isinstance(raw_pixels[0], (list, tuple)):
        if len(raw_pixels) != height or any(len(r) != width for r in raw_pixels):
            raise ValueError(f"Dimensione griglia non valida: attesa {width}x{height}.")
        return [[int(v) for v in r] for r in raw_pixels]
    if len(raw_pixels) != width * height:
        raise ValueError(f"Numero pixel atteso {width * height}, trovato {len(raw_pixels)}.")
    return [[int(raw_pixels[y * width + x]) for x in range(width)] for y in range(height)]


class SpriteAssetImporter:
    """Converte sprite 24x21 da JSON o PNG in blocchi C64 allineati a 64 byte (hi-res e multicolor)."""

    WIDTH = 24
    HEIGHT = 21
    SPRITE_SIZE_BYTES = 64

    @classmethod
    def encode_sprite_pixels(cls, grid: Sequence[Sequence[int]], multicolor: bool = False) -> bytes:
        out = bytearray()
        if multicolor:
            for y in range(cls.HEIGHT):
                row = grid[y]
                # Supporta sia 12 pixel doppi (valori 0..3) sia 24 pixel campionati a passo 2
                if len(row) == 24:
                    mc_row = [row[x] & 0x03 for x in range(0, 24, 2)]
                elif len(row) == 12:
                    mc_row = [row[x] & 0x03 for x in range(12)]
                else:
                    raise ValueError(f"Larghezza sprite multicolor non valida: {len(row)} (attesi 12 o 24).")
                for b_idx in range(3):
                    byte = 0
                    for k in range(4):
                        byte = (byte << 2) | (mc_row[b_idx * 4 + k] & 0x03)
                    out.append(byte)
        else:
            for y in range(cls.HEIGHT):
                row = grid[y]
                if len(row) != cls.WIDTH:
                    raise ValueError(f"Larghezza sprite hi-res non valida: {len(row)} (attesi 24).")
                for b_idx in range(3):
                    byte = 0
                    for k in range(8):
                        byte = (byte << 1) | (1 if row[b_idx * 8 + k] else 0)
                    out.append(byte)
        out.append(0x00)  # Padding 64° byte per allineamento VIC-II
        return bytes(out)

    @classmethod
    def from_json(
        cls,
        source: Union[str, Path, Dict],
        multicolor: Optional[bool] = None,
    ) -> bytes:
        if isinstance(source, dict):
            data = source
        elif isinstance(source, Path) or (isinstance(source, str) and Path(source).exists()):
            data = json.loads(Path(source).read_text(encoding="utf-8"))
        else:
            data = json.loads(source)

        is_mc = bool(data.get("multicolor", False)) if multicolor is None else multicolor
        expected_w = data.get("width", 12 if (is_mc and isinstance(data.get("pixels", [[]])[0], str) and len(data["pixels"][0]) == 12) else cls.WIDTH)
        grid = _normalize_grid(data.get("pixels", []), expected_w, cls.HEIGHT)
        return cls.encode_sprite_pixels(grid, multicolor=is_mc)

    @classmethod
    def from_png(
        cls,
        source: Union[str, Path, bytes],
        multicolor: bool = False,
        threshold: int = 128,
        bg_color: Tuple[int, int, int] = (0, 0, 0),
    ) -> bytes:
        width, height, rows = _read_png_rgba(source)
        if width != cls.WIDTH or height != cls.HEIGHT:
            raise ValueError(f"Dimensione PNG sprite non valida: {width}x{height} (atteso 24x21).")

        if multicolor:
            palette_seen: Dict[Tuple[int, int, int], int] = {bg_color: 0}
            grid: List[List[int]] = []
            for y in range(cls.HEIGHT):
                row_vals = []
                for x in range(0, cls.WIDTH, 2):
                    r, g, b, a = rows[y][x]
                    if a < 128 or (r, g, b) == bg_color:
                        row_vals.append(0)
                    else:
                        rgb = (r, g, b)
                        if rgb not in palette_seen:
                            palette_seen[rgb] = min(3, len(palette_seen))
                        row_vals.append(palette_seen[rgb])
                grid.append(row_vals)
            return cls.encode_sprite_pixels(grid, multicolor=True)

        grid = []
        for y in range(cls.HEIGHT):
            row_vals = []
            for x in range(cls.WIDTH):
                r, g, b, a = rows[y][x]
                lum = (r * 299 + g * 587 + b * 114) // 1000
                row_vals.append(1 if (a >= 128 and lum >= threshold) else 0)
            grid.append(row_vals)
        return cls.encode_sprite_pixels(grid, multicolor=False)

    @classmethod
    def emit_sprite_data_block(cls, builder: ProgramBuilder, name: str, sprite_bytes: bytes):
        if len(sprite_bytes) != cls.SPRITE_SIZE_BYTES:
            raise ValueError(f"Uno sprite C64 deve essere lungo 64 byte (trovati {len(sprite_bytes)}).")
        return builder.create_data_block(name, sprite_bytes)


class CharsetAssetImporter:
    """Converte glifi 8x8 o griglie PNG/JSON in charset C64 (8 byte per carattere)."""

    @classmethod
    def _encode_glyph(cls, glyph: Sequence[Sequence[int]], multicolor: bool = False) -> bytes:
        out = bytearray()
        for y in range(8):
            row = glyph[y]
            if multicolor:
                vals = [row[x] & 0x03 for x in range(0, 8, 2)] if len(row) == 8 else [row[x] & 0x03 for x in range(4)]
                out.append((vals[0] << 6) | (vals[1] << 4) | (vals[2] << 2) | vals[3])
            else:
                b = 0
                for x in range(8):
                    b = (b << 1) | (1 if row[x] else 0)
                out.append(b)
        return bytes(out)

    @classmethod
    def from_json(cls, source: Union[str, Path, Dict], multicolor: Optional[bool] = None) -> bytes:
        if isinstance(source, dict):
            data = source
        elif isinstance(source, Path) or (isinstance(source, str) and Path(source).exists()):
            data = json.loads(Path(source).read_text(encoding="utf-8"))
        else:
            data = json.loads(source)

        is_mc = bool(data.get("multicolor", False)) if multicolor is None else multicolor
        chars = data.get("chars")
        if chars is None:
            chars = [data.get("pixels", [])]
        out = bytearray()
        for glyph_raw in chars:
            w = 4 if (is_mc and glyph_raw and isinstance(glyph_raw[0], str) and len(glyph_raw[0]) == 4) else 8
            grid = _normalize_grid(glyph_raw, w, 8)
            out.extend(cls._encode_glyph(grid, multicolor=is_mc))
        return bytes(out)

    @classmethod
    def from_png(
        cls,
        source: Union[str, Path, bytes],
        multicolor: bool = False,
        threshold: int = 128,
        bg_color: Tuple[int, int, int] = (0, 0, 0),
    ) -> bytes:
        width, height, rows = _read_png_rgba(source)
        if width % 8 != 0 or height % 8 != 0:
            raise ValueError(f"Dimensioni PNG charset non multiple di 8: {width}x{height}.")
        out = bytearray()
        for cy in range(0, height, 8):
            for cx in range(0, width, 8):
                if multicolor:
                    palette_seen: Dict[Tuple[int, int, int], int] = {bg_color: 0}
                    glyph: List[List[int]] = []
                    for y in range(8):
                        r_vals = []
                        for x in range(0, 8, 2):
                            r, g, b, a = rows[cy + y][cx + x]
                            if a < 128 or (r, g, b) == bg_color:
                                r_vals.append(0)
                            else:
                                rgb = (r, g, b)
                                if rgb not in palette_seen:
                                    palette_seen[rgb] = min(3, len(palette_seen))
                                r_vals.append(palette_seen[rgb])
                        glyph.append(r_vals)
                else:
                    glyph = []
                    for y in range(8):
                        r_vals = []
                        for x in range(8):
                            r, g, b, a = rows[cy + y][cx + x]
                            lum = (r * 299 + g * 587 + b * 114) // 1000
                            r_vals.append(1 if (a >= 128 and lum >= threshold) else 0)
                        glyph.append(r_vals)
                out.extend(cls._encode_glyph(glyph, multicolor=multicolor))
        return bytes(out)

    @classmethod
    def emit_charset_data_block(cls, builder: ProgramBuilder, name: str, charset_bytes: bytes):
        if len(charset_bytes) % 8 != 0:
            raise ValueError("I dati charset C64 devono avere lunghezza multipla di 8 byte.")
        return builder.create_data_block(name, charset_bytes)


class TilemapLevelImporter:
    """Importa livelli .MAP / .RLE in Screen RAM ($0400) integrato con FastloaderManager e RLE."""

    SCREEN_SIZE = 1000

    def __init__(
        self,
        builder: Optional[ProgramBuilder] = None,
        fastloader: Optional[FastloaderManager] = None,
        screen_ram_base: int = 0x0400,
    ) -> None:
        self.builder = builder
        self.fastloader = fastloader
        self.screen_ram_base = Word(screen_ram_base)

    @classmethod
    def load_level_bytes(
        cls,
        source: Union[str, Path, bytes],
        is_rle: Optional[bool] = None,
    ) -> bytes:
        if isinstance(source, (bytes, bytearray)):
            raw = bytes(source)
            detect_rle = bool(is_rle)
        else:
            p = Path(source)
            raw = p.read_bytes()
            detect_rle = (p.suffix.upper() == ".RLE") if is_rle is None else bool(is_rle)

        data = RLERunLengthEncoder.decompress(raw) if detect_rle else raw
        if len(data) < cls.SCREEN_SIZE:
            data = data + (b"\x20" * (cls.SCREEN_SIZE - len(data)))
        return data[: cls.SCREEN_SIZE]

    def emit_level_load_routine(
        self,
        filename: str,
        is_rle: Optional[bool] = None,
        rle_staging_ram: int = 0xC500,
    ) -> None:
        if self.builder is None:
            raise ValueError("ProgramBuilder non configurato su TilemapLevelImporter.")
        use_rle = filename.upper().endswith(".RLE") if is_rle is None else bool(is_rle)
        fl = self.fastloader or FastloaderManager(self.builder)

        if use_rle:
            self.builder.add_comment(f"--- TilemapLevelImporter: Fastload RLE '{filename}' -> ${rle_staging_ram:04X} -> ${self.screen_ram_base.value:04X} ---")
            fl.load_level_data(filename, rle_staging_ram)
            decomp = RLEDecompressor6502(self.builder)
            decomp.emit_decompressor_routine(rle_staging_ram, self.screen_ram_base.value)
        else:
            self.builder.add_comment(f"--- TilemapLevelImporter: Fastload RAW '{filename}' -> ${self.screen_ram_base.value:04X} ---")
            fl.load_level_data(filename, self.screen_ram_base.value)

    def emit_fill_color_ram(self, color: int = 1, color_ram_base: int = 0xD800) -> None:
        if self.builder is None:
            raise ValueError("ProgramBuilder non configurato su TilemapLevelImporter.")
        lbl_loop = self.builder.generate_label("lbl_lvl_col_fill")
        self.builder.emit(CPU6502.LDA(color & 0x0F))
        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(lbl_loop)
        for page_off in (0x0000, 0x0100, 0x0200, 0x02E8):
            self.builder.emit(CPU6502.STA(Word(color_ram_base + page_off), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("BNE", lbl_loop.name, AddressingMode.ABSOLUTE))
