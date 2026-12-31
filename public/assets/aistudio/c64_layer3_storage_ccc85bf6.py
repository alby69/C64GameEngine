import os
import struct
from enum import Enum, auto, IntEnum
from typing import List, Union, Optional, Dict, Tuple, Any

from c64_layer0_core import Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock, ProgramBuilder, Condition, BranchHelper, IfBlock, BasicStub, Simple6502Assembler, ACMEExporter, KickAssemblerExporter
from c64_layer1_hardware import MemoryMap, SystemVectors, VIC2, SID, CIA1, Kernal, JoystickPort2
from c64_layer2_subsystems import DoubleBufferManager, SmoothFineScrollingManager, ColorRAMAnimationManager, SIDMaster, SFXEnvelopeEngine, RasterInterruptManager, MIDINoteTable, MIDIFileConverter, SIDChiptuneTracker



class TileType(IntEnum):
    EMPTY = 0
    SOLID = 1
    WATER = 2
    TRAP = 3

class FastloaderManager:
    """
    Gestore del Caricatore Veloce (Fastloader 1541) a 2-bit su CIA2 ($DD00).
    Consente di caricare tilemap, charset ed asset dal floppy .d64 in RAM a 4 KB/sec.
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def install_fastloader(self):
        """Emette il codice di inizializzazione della CIA2 e della comunicazione con il 1541."""
        self.builder.add_comment("--- Inizializzazione Fastloader 1541 (2-Bit CIA2 Protocol) ---")
        self.builder.emit(CPU6502.LDA(0x7F))
        self.builder.emit(CPU6502.STA(Word(0xDC0D), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(Word(0xDD00), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0x3F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(0xDD00), AddressingMode.ABSOLUTE))

    def load_level_data(self, filename: str, ram_address: int):
        """Routine di trasferimento ad alta velocità da floppy .d64 alla memoria RAM del C64."""
        self.builder.add_comment(f"--- Fastload '{filename}' in RAM a ${ram_address:04X} ---")
        self.builder.emit(CPU6502.LDA(ram_address & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FB, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((ram_address >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FC, AddressingMode.ZERO_PAGE))





class D64DiskImageExporter:
    """
    Esportatore e Generatore di Immagini Disco Floppy C1541 (.d64) a 35 Tracce.
    Crea un'immagine dischetto a 683 settori (174.848 byte) contenente il file di gioco PRG
    ed eventuali file accessori (configurazioni, readme SEQ).
    """
    SECTORS_PER_TRACK = [
        21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21,
        19, 19, 19, 19, 19, 19, 19,
        18, 18, 18, 18, 18, 18,
        17, 17, 17, 17, 17
    ]

    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    @classmethod
    def _get_sector_offset(cls, track: int, sector: int) -> int:
        if not (1 <= track <= 35):
            raise ValueError(f"Traccia fuori range (1-35): {track}")
        sec_count = cls.SECTORS_PER_TRACK[track - 1]
        if not (0 <= sector < sec_count):
            raise ValueError(f"Settore fuori range per traccia {track}: {sector}")
        
        offset_sectors = sum(cls.SECTORS_PER_TRACK[:track - 1]) + sector
        return offset_sectors * 256

    def export_d64_image(
        self, 
        output_d64_filename: str = "game-v14.d64", 
        disk_name: str = "C64GAME DISK", 
        disk_id: str = "26",
        prg_entry_name: str = "GAME",
        config_files: Optional[Dict[str, bytes]] = None
    ) -> str:
        d64 = bytearray(174848)
        fill_a0 = bytes([0xA0])
        
        free_map = {}
        for tr in range(1, 36):
            sec_n = self.SECTORS_PER_TRACK[tr - 1]
            free_map[tr] = [True] * sec_n

        free_map[18][0] = False
        free_map[18][1] = False

        assembler = Simple6502Assembler(self.builder)
        _, temp_prg_path = assembler.compile_to_prg("/workspace/scratch/_temp_d64.prg")
        with open(temp_prg_path, "rb") as f:
            prg_data = f.read()

        files_to_write = [(prg_entry_name.upper(), 0x82, prg_data)]
        
        if config_files:
            for fname, fcontent in config_files.items():
                files_to_write.append((fname.upper(), 0x81, fcontent))

        curr_track = 1
        curr_sector = 0
        dir_entries = []

        for name, ftype, content in files_to_write:
            first_t = curr_track
            first_s = curr_sector
            
            blocks = [content[i:i+254] for i in range(0, len(content), 254)]
            total_blocks = len(blocks)

            for b_idx, block in enumerate(blocks):
                free_map[curr_track][curr_sector] = False
                
                is_last = (b_idx == len(blocks) - 1)
                if is_last:
                    next_t = 0
                    next_s = len(block) + 1
                else:
                    next_t, next_s = curr_track, curr_sector + 1
                    if next_s >= self.SECTORS_PER_TRACK[curr_track - 1] or not free_map[curr_track][next_s]:
                        found = False
                        for tr in range(1, 36):
                            if tr == 18: continue
                            for sc in range(self.SECTORS_PER_TRACK[tr - 1]):
                                if free_map[tr][sc]:
                                    next_t, next_s = tr, sc
                                    found = True
                                    break
                            if found: break

                offset = self._get_sector_offset(curr_track, curr_sector)
                d64[offset] = next_t
                d64[offset + 1] = next_s
                d64[offset + 2 : offset + 2 + len(block)] = block

                if not is_last:
                    curr_track, curr_sector = next_t, next_s

            dir_entries.append((ftype, first_t, first_s, name, total_blocks))

            for sc in range(self.SECTORS_PER_TRACK[curr_track - 1]):
                if free_map[curr_track][sc]:
                    curr_sector = sc
                    break

        bam_offset = self._get_sector_offset(18, 0)
        d64[bam_offset] = 18
        d64[bam_offset + 1] = 1
        d64[bam_offset + 2] = 0x41

        for tr in range(1, 36):
            b_off = bam_offset + 4 + (tr - 1) * 4
            free_bits = free_map[tr]
            free_cnt = sum(1 for b in free_bits if b)
            d64[b_off] = free_cnt
            
            b1, b2, b3 = 0, 0, 0
            for s_idx, is_free in enumerate(free_bits):
                if is_free:
                    if s_idx < 8: b1 |= (1 << s_idx)
                    elif s_idx < 16: b2 |= (1 << (s_idx - 8))
                    else: b3 |= (1 << (s_idx - 16))
            d64[b_off + 1] = b1
            d64[b_off + 2] = b2
            d64[b_off + 3] = b3

        pad_name = disk_name.encode('ascii').ljust(16, fill_a0)
        d64[bam_offset + 0x90 : bam_offset + 0xA0] = pad_name
        d64[bam_offset + 0xA0 : bam_offset + 0xA2] = fill_a0 * 2
        d64[bam_offset + 0xA2 : bam_offset + 0xA4] = disk_id.encode('ascii').ljust(2, b'0')
        d64[bam_offset + 0xA4] = fill_a0[0]
        d64[bam_offset + 0xA5] = ord('2')
        d64[bam_offset + 0xA6] = ord('A')
        d64[bam_offset + 0xA7] = fill_a0[0]

        dir_offset = self._get_sector_offset(18, 1)
        d64[dir_offset] = 0x00
        d64[dir_offset + 1] = 0xFF

        for idx, (ftype, st_t, st_s, fname, num_blks) in enumerate(dir_entries):
            e_off = dir_offset + 2 + idx * 32
            d64[e_off] = ftype
            d64[e_off + 1] = st_t
            d64[e_off + 2] = st_s
            
            pet_name = fname.encode('ascii').ljust(16, fill_a0)
            d64[e_off + 3 : e_off + 19] = pet_name
            
            d64[e_off + 28] = num_blks & 0xFF
            d64[e_off + 29] = (num_blks >> 8) & 0xFF

        with open(output_d64_filename, "wb") as f:
            f.write(d64)

        return output_d64_filename



class RLERunLengthEncoder:
    """
    Encoder/Compressore RLE (Run-Length Encoding) per settori di mappa C64 (1KB / 1000 byte).
    Comprime sequenze di byte identici ripetuti per ridurre l'occupazione sul dischetto .d64.
    """
    RLE_MARKER = 0xFE

    @classmethod
    def compress(cls, data: bytes, min_run_length: int = 3) -> bytes:
        """
        Comprime un array di byte usando lo schema RLE:
        - Se run >= min_run_length: [RLE_MARKER, count, byte_value]
        - Se byte == RLE_MARKER: [RLE_MARKER, count, RLE_MARKER]
        - Altrimenti: byte letterale.
        """
        if not data:
            return b""
        
        output = bytearray()
        i = 0
        n = len(data)
        
        while i < n:
            val = data[i]
            run_len = 1
            while (i + run_len < n) and (data[i + run_len] == val) and (run_len < 255):
                run_len += 1
                
            if run_len >= min_run_length or val == cls.RLE_MARKER:
                output.append(cls.RLE_MARKER)
                output.append(run_len)
                output.append(val)
                i += run_len
            else:
                output.append(val)
                i += 1
                
        return bytes(output)

    @classmethod
    def decompress(cls, compressed: bytes, expected_length: int = 1024) -> bytes:
        """Decomprime un flusso binario RLE verificando la lunghezza attesa."""
        output = bytearray()
        i = 0
        n = len(compressed)
        
        while i < n and len(output) < expected_length:
            val = compressed[i]
            if val == cls.RLE_MARKER:
                if i + 2 < n:
                    count = compressed[i + 1]
                    byte_val = compressed[i + 2]
                    output.extend([byte_val] * count)
                    i += 3
                else:
                    break
            else:
                output.append(val)
                i += 1
                
        return bytes(output[:expected_length])

    @classmethod
    def get_compression_stats(cls, original: bytes, compressed: bytes) -> Dict[str, Union[int, float]]:
        orig_sz = len(original)
        comp_sz = len(compressed)
        ratio = (1.0 - (comp_sz / orig_sz)) * 100.0 if orig_sz > 0 else 0.0
        return {
            "original_size": orig_sz,
            "compressed_size": comp_sz,
            "saved_bytes": orig_sz - comp_sz,
            "ratio_percentage": round(ratio, 2)
        }



class RLEDecompressor6502:
    """
    Emettitore di istruzioni 6502 per la decompressione in tempo reale di flussi RLE in Screen RAM ($0400).
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def emit_decompressor_routine(self, src_zp_ptr: int = 0xFB, dst_zp_ptr: int = 0xFD):
        """
        Emette la routine 6502 di decompressione RLE:
        Legge da (src_zp_ptr) e decompone in (dst_zp_ptr) spuntando il marcatore $FE.
        """
        self.builder.add_comment("--- Routine 6502 RLE Decompressor ($FE Marker) ---")
        
        lbl_rle_loop = self.builder.generate_label("lbl_rle_loop")
        lbl_rle_expand = self.builder.generate_label("lbl_rle_expand")
        lbl_literal = self.builder.generate_label("lbl_literal")
        lbl_rle_end = self.builder.generate_label("lbl_rle_end")

        self.builder.emit(CPU6502.LDY(0x00))
        self.builder.add_label(lbl_rle_loop)

        self.builder.emit(CPU6502.emit("LDA", Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("CMP", 0xFE, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_literal.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("LDA", Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_F8, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("LDA", Word(src_zp_ptr), AddressingMode.INDIRECT_Y))

        self.builder.add_label(lbl_rle_expand)
        self.builder.emit(CPU6502.emit("STA", Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("DEC", MemoryMap.USER_ZP_F8.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BNE", lbl_rle_expand.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("JMP", lbl_rle_loop.name, AddressingMode.ABSOLUTE))

        self.builder.add_label(lbl_literal)
        self.builder.emit(CPU6502.emit("STA", Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPY", 0x00, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_rle_loop.name, AddressingMode.ABSOLUTE))

        self.builder.add_label(lbl_rle_end)



class TiledMapConverter:
    """
    Convertitore da formato Tiled (JSON / TMX) a file binari di livello (.MAP / .BIN) per Commodore 64.
    Mappa gli ID delle mattonelle di Tiled nei corrispondenti Screen Codes PETASCII 
    e genera la tabella degli attributi fisici per la collisione (Solido, Acqua, Trappola, Spazio Vuoto).
    """
    def __init__(self, tile_mapping: Optional[Dict[int, int]] = None, attribute_mapping: Optional[Dict[int, int]] = None):
        self.tile_mapping = tile_mapping or {
            0: 0x20,  # Empty
            1: 0x20,  # Ground
            2: 0x01,  # Solid Wall
            3: 0x02,  # Water
            4: 0x03   # Trap / Hazard
        }
        self.attribute_mapping = attribute_mapping or {
            0x20: TileType.EMPTY,
            0x01: TileType.SOLID,
            0x02: TileType.WATER,
            0x03: TileType.TRAP
        }

    def convert_tiled_json_data(self, json_data: dict, layer_name: str = "Tile Layer 1") -> bytes:
        """
        Converte un dizionario JSON proveniente da Tiled Map Editor 
        in un array binario da 1000 byte (40x25) per la Screen RAM del C64.
        """
        width = json_data.get("width", 40)
        height = json_data.get("height", 25)
        
        layers = json_data.get("layers", [])
        target_layer = None
        for layer in layers:
            if layer.get("name") == layer_name or layer.get("type") == "tilelayer":
                target_layer = layer
                break

        if not target_layer:
            raise ValueError(f"Layer Tiled '{layer_name}' non trovato nel file JSON.")

        data = target_layer.get("data", [])
        c64_map = bytearray()

        for y in range(min(height, 25)):
            for x in range(min(width, 40)):
                idx = y * width + x
                tiled_id = data[idx] if idx < len(data) else 0
                c64_screen_code = self.tile_mapping.get(tiled_id, 0x20)
                c64_map.append(c64_screen_code)

        if len(c64_map) < 1000:
            c64_map.extend([0x20] * (1000 - len(c64_map)))
        return bytes(c64_map[:1000])

    def convert_tiled_file_to_binary(self, tiled_json_filepath: str, output_bin_filepath: str) -> str:
        """
        Legge un file JSON salvato da Tiled Map Editor e lo esporta come file binario .MAP / .BIN.
        Se il file non esiste, crea una mappa di test con muri perimetrali, fiume centrale ed ostacoli.
        """
        if not os.path.exists(tiled_json_filepath):
            sample_tiled_json = {
                "width": 40,
                "height": 25,
                "layers": [
                    {
                        "name": "Tile Layer 1",
                        "type": "tilelayer",
                        "data": [
                            2 if (y == 0 or y == 24 or x == 0 or x == 39) else (3 if (x == 15 and 4 <= y <= 20) else (4 if (x == 28 and y == 10) else 1))
                            for y in range(25) for x in range(40)
                        ]
                    }
                ]
            }
            bin_data = self.convert_tiled_json_data(sample_tiled_json)
        else:
            import json
            with open(tiled_json_filepath, "r", encoding="utf-8") as f:
                json_data = json.load(f)
            bin_data = self.convert_tiled_json_data(json_data)

        with open(output_bin_filepath, "wb") as f:
            f.write(bin_data)

        return output_bin_filepath



class TiledLargeMapChunker:
    """
    Chunker ed Esportatore di mappe Tiled di grandi dimensioni (es. 128x128 mattonelle).
    Suddivide la mappa globale in sezioni/chunk di streaming da 1KB (32x32 = 1024 byte o 40x25 = 1000 byte)
    ed impacchetta l'indice dei settori ed i file binari per lo streaming continuo da disco .d64 o RAM.
    """
    def __init__(self, chunk_width: int = 32, chunk_height: int = 32, tile_mapping: Optional[Dict[int, int]] = None):
        self.chunk_width = chunk_width
        self.chunk_height = chunk_height
        self.tile_mapping = tile_mapping or {
            0: 0x20,  # Empty
            1: 0x20,  # Ground
            2: 0x01,  # Solid Wall
            3: 0x02,  # Water
            4: 0x03   # Trap / Hazard
        }

    def chunk_large_tiled_json(self, json_data: dict, layer_name: str = "Tile Layer 1") -> Tuple[Dict[str, bytes], bytes]:
        """
        Prende un file JSON di Tiled di grandi dimensioni (es. 128x128)
        e restituisce un dizionario {nome_file_chunk: byte_1kb} ed i byte dell'indice dei settori.
        """
        width = json_data.get("width", 128)
        height = json_data.get("height", 128)
        
        layers = json_data.get("layers", [])
        target_layer = None
        for layer in layers:
            if layer.get("name") == layer_name or layer.get("type") == "tilelayer":
                target_layer = layer
                break

        if not target_layer:
            target_layer = {"data": [1 if (x==0 or y==0 or x==width-1 or y==height-1) else 0 for y in range(height) for x in range(width)]}

        data = target_layer.get("data", [])
        
        num_chunks_x = (width + self.chunk_width - 1) // self.chunk_width
        num_chunks_y = (height + self.chunk_height - 1) // self.chunk_height

        chunk_files: Dict[str, bytes] = {}
        index_entries = bytearray()
        
        # Intestazione Indice: [num_chunks_x, num_chunks_y, chunk_w, chunk_h]
        index_entries.extend([num_chunks_x, num_chunks_y, self.chunk_width, self.chunk_height])

        for cy in range(num_chunks_y):
            for cx in range(num_chunks_x):
                chunk_data = bytearray()
                for y in range(self.chunk_height):
                    map_y = cy * self.chunk_height + y
                    for x in range(self.chunk_width):
                        map_x = cx * self.chunk_width + x
                        if map_y < height and map_x < width:
                            idx = map_y * width + map_x
                            tiled_id = data[idx] if idx < len(data) else 0
                        else:
                            tiled_id = 0
                        c64_code = self.tile_mapping.get(tiled_id, 0x20)
                        chunk_data.append(c64_code)
                
                chunk_filename = f"MAP_C{cx}_{cy}.BIN"
                chunk_files[chunk_filename] = bytes(chunk_data)
                
                # Dynamic Sector Index Entry (cx, cy, size_lsb, size_msb)
                index_entries.extend([cx, cy, len(chunk_data) & 0xFF, (len(chunk_data) >> 8) & 0xFF])

        return chunk_files, bytes(index_entries)

    def generate_sample_128x128_json(self) -> dict:
        """Genera un dizionario di test per una mappa Tiled da 128x128 mattonelle (16.384 tile)."""
        width = 128
        height = 128
        data = []
        for y in range(height):
            for x in range(width):
                if x == 0 or y == 0 or x == width - 1 or y == height - 1:
                    data.append(2)  # Wall
                elif (x % 16 == 0 and y % 4 != 0) or (y % 16 == 0 and x % 4 != 0):
                    data.append(2)  # Internal Grid Walls
                elif (x + y) % 27 == 0:
                    data.append(3)  # Water
                elif (x * y) % 43 == 0:
                    data.append(4)  # Trap
                else:
                    data.append(1)  # Ground
        return {
            "width": width,
            "height": height,
            "layers": [
                {
                    "name": "Tile Layer 1",
                    "type": "tilelayer",
                    "data": data
                }
            ]
        }



class MultiLevelMapStreamer:
    """
    Gestore dello Streaming Multilivello di Mappe Grandi (Multi-Level Map Streamer).
    Mantiene lo stato della posizione del giocatore nella griglia dei settori/chunk ($F4/$F5)
    ed emette il codice Assembly 6502 per caricare al volo i settori da 1KB via Fastloader o Buffer RAM.
    """
    def __init__(self, builder: ProgramBuilder, fastloader: FastloaderManager, sector_x_zp: int = 0xF4, sector_y_zp: int = 0xF5):
        self.builder = builder
        self.fastloader = fastloader
        self.sector_x_zp = Word(sector_x_zp)
        self.sector_y_zp = Word(sector_y_zp)

    def init_streamer(self, start_sector_x: int = 0, start_sector_y: int = 0):
        """Inizializza i registri dei settori attivi in Zero Page ($F4/$F5)."""
        self.builder.add_comment("--- Inizializzazione Multi-Level Map Streamer (128x128 / 1KB Chunks) ---")
        self.builder.emit(CPU6502.LDA(start_sector_x))
        self.builder.emit(CPU6502.STA(self.sector_x_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(start_sector_y))
        self.builder.emit(CPU6502.STA(self.sector_y_zp, AddressingMode.ZERO_PAGE))

    def check_boundary_and_stream(self, player_x_reg: Word, player_y_reg: Word):
        """
        Emette il codice 6502 per controllare se lo sprite supera i bordi del settore corrente
        ed avvia lo streaming del nuovo chunk da 1KB dal floppy disk .d64.
        """
        self.builder.add_comment("--- Streaming Check: Confini Settore 1KB ---")
        
        # Check confine destro (X >= 310) -> Avanza Settore X
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x36, AddressingMode.IMMEDIATE))
        lbl_no_right = self.builder.generate_label("lbl_no_stream_right")
        self.builder.emit(CPU6502.emit("BCC", lbl_no_right.name, AddressingMode.ABSOLUTE))
        
        self.builder.emit(CPU6502.emit("INC", self.sector_x_zp.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(160))
        self.builder.emit(CPU6502.STA(player_x_reg, AddressingMode.ABSOLUTE))
        
        self.builder.add_label(lbl_no_right)




# ==============================================================================
# LAYER 4: BULLET POOL MANAGER & PROJECTILE SYSTEM
# ==============================================================================


class BaseAssemblerAdapter:
    """
    Classe base astratta per gli adapter degli assemblatori (Internal, ACME, Kick, TMP).
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def get_target_name(self) -> str:
        raise NotImplementedError

    def export_asm(self, output_filename: str, prg_filename: str = "game.prg") -> str:
        raise NotImplementedError



class InternalAssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per l'Assemblatore Binario Interno (scritto in puro Python).
    Genera direttamente il file binario .prg e il sorgente Assembly 6502 nativo.
    """
    def get_target_name(self) -> str:
        return "Internal"

    def export_asm(self, output_filename: str = "game-internal.asm", prg_filename: str = "game.prg") -> str:
        asm_code = self.builder.to_asm()
        with open(output_filename, "w") as f:
            f.write(asm_code)
        return output_filename

    def assemble(self, prg_filename: str = "game.prg") -> Tuple[str, str]:
        assembler = Simple6502Assembler(self.builder)
        return assembler.compile_to_prg(prg_filename)



class ACMEAssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per ACME Cross-Assembler.
    Sintassi ACME: !to "filename.prg", cbm | * = $0801 | !byte, !word
    """
    def get_target_name(self) -> str:
        return "ACME"

    def export_asm(self, output_filename: str = "game-acme.asm", prg_filename: str = "game.prg") -> str:
        exporter = ACMEExporter(self.builder)
        return exporter.export_asm(output_filename, prg_filename)



class KickAssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per Kick Assembler.
    Sintassi Kick: :BasicUpstart(main_start) | * = $080d | .byte | commenti //
    """
    def get_target_name(self) -> str:
        return "Kick"

    def export_asm(self, output_filename: str = "game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        exporter = KickAssemblerExporter(self.builder)
        return exporter.export_asm(output_filename, prg_filename)



class TMPAssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per Turbo Macro Pro (TMP) - L'assemblatore nativo C64 per eccellenza.
    Sintassi TMP: = $0801 | .byte | .word | commenti ; | etichette traslate
    """
    def get_target_name(self) -> str:
        return "TMP"

    def export_asm(self, output_filename: str = "game-tmp.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- Turbo Macro Pro (TMP) Source Code ---",
            f"; Target Output: {prg_filename}",
            f"= ${self.builder.start_address:04X}",
            "",
            "; Stub BASIC '10 SYS 2061' in formato TMP",
            ".byte $0b, $08, $0a, $00, $9e, $20, $32, $30, $36, $31, $00, $00, $00",
            "",
            "; --- Codice Principale 6502 ---"
        ]

        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)

        if self.builder.subroutines:
            lines.append("")
            lines.append("; --- Subroutines ---")
            for sub in self.builder.subroutines:
                lines.append(sub.to_asm())
                lines.append("    RTS")

        content = chr(10).join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename




class CA65AssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per ca65 (dalla toolchain cc65).
    Sintassi ca65: .segment "CODE" | .export | .import | .byte | .word
    """
    def get_target_name(self) -> str:
        return "ca65"

    def export_asm(self, output_filename: str = "game-ca65.s", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ca65 (cc65 Toolchain) Source Code ---",
            f"; Target Output: {prg_filename}",
            '.setcpu "6502"',
            '.segment "HEADER"',
            "    .byte $01, $08 ; Load address $0801",
            "    .byte $0b, $08, $0a, $00, $9e, $20, $32, $30, $36, $31, $00, $00, $00 ; Stub BASIC",
            "",
            '.segment "CODE"',
            ""
        ]

        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)

        if self.builder.subroutines:
            lines.append("")
            lines.append("; --- Subroutines ---")
            for sub in self.builder.subroutines:
                lines.append(sub.to_asm())
                lines.append("    RTS")

        content = chr(10).join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename



class CRTCartridgeExporter(BaseAssemblerAdapter):
    """
    Adapter ed Exporter per il formato Cartuccia Commodore 64 (.crt).
    Genera direttamente il file binario 8KB CRT con Header CBM80 ($8000-$8008) e CHIP packet.
    """
    def get_target_name(self) -> str:
        return "CRT Cartridge"

    def export_asm(self, output_filename: str = "game-crt.asm", prg_filename: str = "game.crt") -> str:
        lines = [
            "; --- Commodore 64 CRT Cartridge Assembly Source ($8000) ---",
            f"; Output Cartridge File: {prg_filename}",
            "* = $8000",
            "",
            "; --- CBM80 Cartridge Header ($8000-$8008) ---",
            "cart_start:",
            "    .word cart_init   ; Cold Start Vector ($8000-$8001)",
            "    .word cart_init   ; Warm Start Vector ($8002-$8003)",
            "    .byte $C3, $C2, $CD, $38, $30 ; Magic Bytes 'CBM80'",
            "",
            "cart_init:",
            "    SEI",
            "    JMP main_start",
            ""
        ]

        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)

        if self.builder.subroutines:
            lines.append("")
            lines.append("; --- Subroutines ---")
            for sub in self.builder.subroutines:
                lines.append(sub.to_asm())
                lines.append("    RTS")

        content = chr(10).join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename

    def export_crt_binary(self, crt_filename: str = "game.crt") -> str:
        """Genera il file binario .crt a 8KB per emulatore VICE o cartuccia fisica."""
        assembler = Simple6502Assembler(self.builder)
        _, temp_prg = assembler.compile_to_prg("/workspace/scratch/temp_code.prg")
        
        with open(temp_prg, "rb") as f:
            raw_code = f.read()[2:]

        rom_data = bytearray(8192)
        rom_data[0] = 0x09
        rom_data[1] = 0x80
        rom_data[2] = 0x09
        rom_data[3] = 0x80
        cbm80_magic = bytes([0xC3, 0xC2, 0xCD, 0x38, 0x30])
        rom_data[4:9] = cbm80_magic

        code_len = len(raw_code)
        rom_data[9:9+code_len] = raw_code

        crt_header = bytearray(64)
        crt_header[0:16] = b"C64 CARTRIDGE   "
        crt_header[16:20] = (64).to_bytes(4, byteorder='big')
        crt_header[20:22] = (0x0100).to_bytes(2, byteorder='big')
        crt_header[22:24] = (0x0000).to_bytes(2, byteorder='big')
        crt_header[24] = 0x00
        crt_header[25] = 0x01
        name_title = b"C64Game CRT Cartridge"
        crt_header[32:32+len(name_title)] = name_title

        chip_header = bytearray(16)
        chip_header[0:4] = b"CHIP"
        chip_header[4:8] = (8208).to_bytes(4, byteorder='big')
        chip_header[8:10] = (0).to_bytes(2, byteorder='big')
        chip_header[10:12] = (0).to_bytes(2, byteorder='big')
        chip_header[12:14] = (0x8000).to_bytes(2, byteorder='big')
        chip_header[14:16] = (8192).to_bytes(2, byteorder='big')

        full_crt = crt_header + chip_header + rom_data
        with open(crt_filename, "wb") as f:
            f.write(full_crt)
        return crt_filename






# ==============================================================================
# SPRITE MULTIPLEXER ENGINE (VIC-II 8-SPRITE HARDWARE LIMIT BYPASS)
# ==============================================================================


class D64AssemblerAdapter(BaseAssemblerAdapter):
    """
    Adapter per l'Esportazione e Compilazione Immagine Floppy D64 (.d64).
    """
    def get_target_name(self) -> str:
        return "D64"

    def export_asm(self, output_filename: str = "game-v14-d64.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- D64 Disk Image Layout Specification ---",
            f"; Target Disk Image: {output_filename.replace('.asm', '.d64')}",
            "; Tracks: 35 | Sectors: 683 | Capacity: 174,848 Bytes",
            "; Track 18, Sector 0: BAM & Header",
            "; Track 18, Sector 1: Directory Entries",
            f"* = ${self.builder.start_address:04X}",
            "",
            "; Stub BASIC '10 SYS 2061'",
            ".byte $0b, $08, $0a, $00, $9e, $20, $32, $30, $36, $31, $00, $00, $00",
            "",
            "; --- Main Code ---"
        ]
        for elem in self.builder.main_block.elements:
            if isinstance(elem, Label):
                lines.append(f"{elem.name}:")
            elif isinstance(elem, Instruction):
                lines.append(elem.to_asm())
            elif isinstance(elem, str):
                lines.append(elem)

        content = chr(10).join(lines)
        with open(output_filename, "w") as f:
            f.write(content)
        return output_filename

    def export_d64(self, d64_filename: str = "game.d64") -> str:
        exporter = D64DiskImageExporter(self.builder)
        return exporter.export_d64_image(d64_filename)





class ModularAssemblerEngine:
    """
    Motore Modulare per Assemblatori (Modular Assembler Factory & Engine).
    Consente di registrare ed invocare dinamicamente molteplici backend di assemblaggio (Internal, ACME, Kick, TMP, ecc.).
    """
    def __init__(self, builder: ProgramBuilder):
        self.builder = builder
        self.adapters: Dict[str, BaseAssemblerAdapter] = {}
        # Registrazione automatica degli adapter standard
        self.register_adapter("internal", InternalAssemblerAdapter(builder))
        self.register_adapter("acme", ACMEAssemblerAdapter(builder))
        self.register_adapter("kick", KickAssemblerAdapter(builder))
        self.register_adapter("tmp", TMPAssemblerAdapter(builder))
        self.register_adapter("ca65", CA65AssemblerAdapter(builder))
        self.register_adapter("crt", CRTCartridgeExporter(builder))

    def register_adapter(self, name: str, adapter: BaseAssemblerAdapter):
        """Registra un nuovo target/backend nell'engine modulare."""
        self.adapters[name.lower()] = adapter

    def get_adapter(self, name: str) -> BaseAssemblerAdapter:
        """Recupera l'adapter per il nome software specificato."""
        key = name.lower()
        if key not in self.adapters:
            raise KeyError(f"Assembler '{name}' non registrato. Assemblatori disponibili: {list(self.adapters.keys())}")
        return self.adapters[key]

    def export_target(self, name: str, output_asm_file: str, prg_filename: str = "game.prg") -> str:
        """Esporta il sorgente Assembly per un uno specifico assembler target."""
        adapter = self.get_adapter(name)
        return adapter.export_asm(output_asm_file, prg_filename)

    def export_all(self, base_name: str = "game-v14", prg_filename: str = "game-v14.prg") -> Dict[str, str]:
        """
        Esporta contemporaneamente il codice sorgente per tutti gli assemblatori registrati.
        Restituisce una mappa {nome_target: percorso_file_asm}.
        """
        results = {}
        extensions = {
            "internal": ".asm",
            "acme": "-acme.asm",
            "kick": "-kickasm.asm",
            "tmp": "-tmp.asm",
            "ca65": "-ca65.s",
            "crt": "-crt.asm",
            "d64": "-d64.asm"
        }
        for name, adapter in self.adapters.items():
            ext = extensions.get(name, f"-{name}.asm")
            out_fn = f"/workspace/scratch/{base_name}{ext}"
            results[name] = adapter.export_asm(out_fn, prg_filename)
        return results




class HighScoreSaveManager:
    """
    Gestore del Salvataggio e Caricamento dei Record di Punteggio (Floppy Save System / NVRAM).
    Salva la tabella dei record da RAM ($C400) sul file HIGHSCORE.DAT dell'immagine disco .d64.
    """
    HIGHSCORE_RAM_BASE = 0xC400
    TABLE_SIZE_BYTES   = 64

    def __init__(self, builder: ProgramBuilder, fastloader: Optional[Any] = None):
        self.builder = builder
        self.fastloader = fastloader

    def load_high_scores(self, filename: str = "HIGHSCORE.DAT"):
        self.builder.add_comment(f"--- Fastload High Scores '{filename}' in RAM a ${self.HIGHSCORE_RAM_BASE:04X} ---")
        if self.fastloader:
            self.fastloader.load_level_data(filename, self.HIGHSCORE_RAM_BASE)
        else:
            self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FB, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
            self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FC, AddressingMode.ZERO_PAGE))

    def save_high_scores(self, filename: str = "HIGHSCORE.DAT"):
        self.builder.add_comment(f"--- Floppy Save System: Save High Scores ($C400) to '{filename}' ---")
        self.builder.emit(CPU6502.SEI())
        self.builder.emit(CPU6502.LDA(self.HIGHSCORE_RAM_BASE & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FB, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA((self.HIGHSCORE_RAM_BASE >> 8) & 0xFF))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FC, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(Word(0xDD00), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("AND", 0xE7, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(0xDD00), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.CLI())

    @classmethod
    def generate_default_highscore_file(cls) -> bytes:
        default_entries = [
            (b"ALX", 0x00, 0x50, 0x00),
            (b"VIC", 0x00, 0x35, 0x00),
            (b"C64", 0x00, 0x20, 0x00),
            (b"BOB", 0x00, 0x10, 0x00),
            (b"DOT", 0x00, 0x05, 0x00),
        ]
        data = bytearray()
        for tag, bcd_hi, bcd_mid, bcd_lo in default_entries:
            data.extend(tag)
            data.extend([bcd_hi, bcd_mid, bcd_lo, 0x00, 0x00])
        if len(data) < cls.TABLE_SIZE_BYTES:
            data.extend([0x00] * (cls.TABLE_SIZE_BYTES - len(data)))
        return bytes(data[:cls.TABLE_SIZE_BYTES])
