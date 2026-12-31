"""Conversione mappe Tiled JSON, chunking 128x128 e streaming settori 1KB."""

import json
import os
from enum import IntEnum
from pathlib import Path
from typing import Dict, Optional, Tuple

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word


class TileType(IntEnum):
    """Singola fonte di verità per i tipi fisici di mattonella."""

    EMPTY = 0
    SOLID = 1
    WATER = 2
    TRAP = 3


class TiledMapConverter:
    def __init__(
        self,
        tile_mapping: Optional[Dict[int, int]] = None,
        attribute_mapping: Optional[Dict[int, int]] = None,
    ) -> None:
        self.tile_mapping = tile_mapping or {0: 0x20, 1: 0x20, 2: 0x01, 3: 0x02, 4: 0x03}
        self.attribute_mapping = attribute_mapping or {
            0x20: TileType.EMPTY,
            0x01: TileType.SOLID,
            0x02: TileType.WATER,
            0x03: TileType.TRAP,
        }

    def convert_tiled_json_data(self, json_data: dict, layer_name: str = "Tile Layer 1") -> bytes:
        width = json_data.get("width", 40)
        height = json_data.get("height", 25)
        target_layer = next(
            (
                lyr
                for lyr in json_data.get("layers", [])
                if lyr.get("name") == layer_name or lyr.get("type") == "tilelayer"
            ),
            None,
        )
        if not target_layer:
            raise ValueError(f"Layer Tiled '{layer_name}' non trovato.")

        data = target_layer.get("data", [])
        c64_map = bytearray()
        for y in range(min(height, 25)):
            for x in range(min(width, 40)):
                idx = y * width + x
                tiled_id = data[idx] if idx < len(data) else 0
                c64_map.append(self.tile_mapping.get(tiled_id, 0x20))
        if len(c64_map) < 1000:
            c64_map.extend([0x20] * (1000 - len(c64_map)))
        return bytes(c64_map[:1000])

    def convert_tiled_file_to_binary(self, tiled_json_filepath: str, output_bin_filepath: str) -> str:
        if os.path.exists(tiled_json_filepath):
            with open(tiled_json_filepath, "r", encoding="utf-8") as f:
                json_data = json.load(f)
        else:
            json_data = {
                "width": 40,
                "height": 25,
                "layers": [
                    {
                        "name": "Tile Layer 1",
                        "type": "tilelayer",
                        "data": [
                            2 if (y in (0, 24) or x in (0, 39))
                            else (3 if (x == 15 and 4 <= y <= 20) else (4 if (x == 28 and y == 10) else 1))
                            for y in range(25)
                            for x in range(40)
                        ],
                    }
                ],
            }
        bin_data = self.convert_tiled_json_data(json_data)
        out = Path(output_bin_filepath)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(bin_data)
        return str(out)


class TiledLargeMapChunker:
    """Partiziona mappe 128x128 in chunk binari da 1KB pronti per streaming."""

    def __init__(
        self,
        chunk_width: int = 32,
        chunk_height: int = 32,
        tile_mapping: Optional[Dict[int, int]] = None,
    ) -> None:
        self.chunk_width = chunk_width
        self.chunk_height = chunk_height
        self.tile_mapping = tile_mapping or {0: 0x20, 1: 0x20, 2: 0x01, 3: 0x02, 4: 0x03}

    def chunk_large_tiled_json(
        self, json_data: dict, layer_name: str = "Tile Layer 1"
    ) -> Tuple[Dict[str, bytes], bytes]:
        width = json_data.get("width", 128)
        height = json_data.get("height", 128)
        target_layer = next(
            (
                lyr
                for lyr in json_data.get("layers", [])
                if lyr.get("name") == layer_name or lyr.get("type") == "tilelayer"
            ),
            None,
        ) or {
            "data": [
                1 if (x in (0, width - 1) or y in (0, height - 1)) else 0
                for y in range(height)
                for x in range(width)
            ]
        }

        data = target_layer.get("data", [])
        chunks_x = (width + self.chunk_width - 1) // self.chunk_width
        chunks_y = (height + self.chunk_height - 1) // self.chunk_height

        chunk_files: Dict[str, bytes] = {}
        index_entries = bytearray([chunks_x, chunks_y, self.chunk_width, self.chunk_height])

        for cy in range(chunks_y):
            for cx in range(chunks_x):
                chunk = bytearray()
                for y in range(self.chunk_height):
                    my = cy * self.chunk_height + y
                    for x in range(self.chunk_width):
                        mx = cx * self.chunk_width + x
                        idx = my * width + mx
                        tiled_id = data[idx] if (my < height and mx < width and idx < len(data)) else 0
                        chunk.append(self.tile_mapping.get(tiled_id, 0x20))
                chunk_files[f"MAP_C{cx}_{cy}.BIN"] = bytes(chunk)
                index_entries.extend([cx, cy, len(chunk) & 0xFF, (len(chunk) >> 8) & 0xFF])

        return chunk_files, bytes(index_entries)

    def generate_sample_128x128_json(self) -> dict:
        w, h = 128, 128
        data = [
            2 if (x in (0, w - 1) or y in (0, h - 1) or (x % 16 == 0 and y % 4 != 0) or (y % 16 == 0 and x % 4 != 0))
            else (3 if (x + y) % 27 == 0 else (4 if (x * y) % 43 == 0 else 1))
            for y in range(h)
            for x in range(w)
        ]
        return {"width": w, "height": h, "layers": [{"name": "Tile Layer 1", "type": "tilelayer", "data": data}]}


class MultiLevelMapStreamer:
    def __init__(
        self,
        builder: ProgramBuilder,
        fastloader,
        sector_x_zp: int = 0xF4,
        sector_y_zp: int = 0xF5,
    ) -> None:
        self.builder = builder
        self.fastloader = fastloader
        self.sector_x_zp = Word(sector_x_zp)
        self.sector_y_zp = Word(sector_y_zp)

    def init_streamer(self, start_sector_x: int = 0, start_sector_y: int = 0) -> None:
        self.builder.add_comment("--- Inizializzazione Multi-Level Map Streamer ---")
        self.builder.emit(CPU6502.LDA(start_sector_x))
        self.builder.emit(CPU6502.STA(self.sector_x_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(start_sector_y))
        self.builder.emit(CPU6502.STA(self.sector_y_zp, AddressingMode.ZERO_PAGE))

    def check_boundary_and_stream(self, player_x_reg: Word, player_y_reg: Word) -> None:
        self.builder.add_comment("--- Streaming Check: Confini Settore 1KB ---")
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x36, AddressingMode.IMMEDIATE))
        lbl_no_right = self.builder.generate_label("lbl_no_stream_right")
        self.builder.emit(CPU6502.emit("BCC", lbl_no_right.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INC", self.sector_x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(160))
        self.builder.emit(CPU6502.STA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.add_label(lbl_no_right)
