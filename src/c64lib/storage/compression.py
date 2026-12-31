"""Compressione RLE (Run-Length Encoding) per chunk mappa e asset C64."""

from typing import Dict, Union

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap


class RLERunLengthEncoder:
    """Codifica sequenze ripetute con formato [0xFE, count, value]."""

    RLE_MARKER = 0xFE

    @classmethod
    def compress(cls, data: bytes, min_run_length: int = 3) -> bytes:
        if not data:
            return b""
        output = bytearray()
        i = 0
        n = len(data)
        while i < n:
            val = data[i]
            run_len = 1
            while i + run_len < n and data[i + run_len] == val and run_len < 255:
                run_len += 1
            if run_len >= min_run_length or val == cls.RLE_MARKER:
                output.extend([cls.RLE_MARKER, run_len, val])
                i += run_len
            else:
                output.append(val)
                i += 1
        return bytes(output)

    @classmethod
    def decompress(cls, compressed: bytes, expected_length: int = 1024) -> bytes:
        output = bytearray()
        i = 0
        n = len(compressed)
        while i < n and len(output) < expected_length:
            val = compressed[i]
            if val == cls.RLE_MARKER:
                if i + 2 >= n:
                    break
                count, byte_val = compressed[i + 1], compressed[i + 2]
                output.extend([byte_val] * count)
                i += 3
            else:
                output.append(val)
                i += 1
        return bytes(output[:expected_length])

    @classmethod
    def get_compression_stats(
        cls, original: bytes, compressed: bytes
    ) -> Dict[str, Union[int, float]]:
        orig_sz = len(original)
        comp_sz = len(compressed)
        ratio = (1.0 - (comp_sz / orig_sz)) * 100.0 if orig_sz > 0 else 0.0
        return {
            "original_size": orig_sz,
            "compressed_size": comp_sz,
            "saved_bytes": orig_sz - comp_sz,
            "ratio_percentage": round(ratio, 2),
        }


class RLEDecompressor6502:
    """Emette una routine MOS 6502 per decomprimere flussi RLE con marcatore $FE."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def emit_decompressor_routine(self, src_zp_ptr: int = 0xFB, dst_zp_ptr: int = 0xFD) -> None:
        self.builder.add_comment("--- Routine 6502 RLE Decompressor ($FE Marker) ---")
        lbl_loop = self.builder.generate_label("lbl_rle_loop")
        lbl_expand = self.builder.generate_label("lbl_rle_expand")
        lbl_literal = self.builder.generate_label("lbl_rle_literal")
        lbl_end = self.builder.generate_label("lbl_rle_end")

        self.builder.emit(CPU6502.LDY(0x00))
        self.builder.add_label(lbl_loop)
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("CMP", 0xFE, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_literal.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_RLE, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(Word(src_zp_ptr), AddressingMode.INDIRECT_Y))

        self.builder.add_label(lbl_expand)
        self.builder.emit(CPU6502.STA(Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("DEC", MemoryMap.USER_ZP_TMP_RLE.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BNE", lbl_expand.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.JMP(lbl_loop.name))

        self.builder.add_label(lbl_literal)
        self.builder.emit(CPU6502.STA(Word(dst_zp_ptr), AddressingMode.INDIRECT_Y))
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPY", 0x00, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_loop.name, AddressingMode.ABSOLUTE))
        self.builder.add_label(lbl_end)
