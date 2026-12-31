"""Factory ed adapter multi-target per 7 formati di esportazione C64."""

from pathlib import Path
from typing import Dict, Tuple

from ..core.assembler import BasicStub, Simple6502Assembler
from ..core.cpu6502 import Instruction
from ..core.ir import DataBytes, Label, ProgramBuilder
from .disk import D64DiskImageExporter


def _basic_stub_directive(directive: str, entry_point: int = 0x080D) -> str:
    stub_bytes = BasicStub.generate_header(entry_point)[2:]
    formatted = ", ".join(f"${b:02x}" for b in stub_bytes)
    return f"{directive} {formatted}"


def _render_elements(
    builder: ProgramBuilder, comment_prefix: str = ";", byte_directive: str = ".byte"
) -> list[str]:
    lines: list[str] = []
    for elem in builder.main_block.elements:
        if isinstance(elem, Label):
            lines.append(f"{elem.name}:")
        elif isinstance(elem, DataBytes):
            lines.append(elem.to_asm(byte_directive))
        elif isinstance(elem, Instruction):
            lines.append(elem.to_asm())
        elif isinstance(elem, str):
            lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
    if builder.subroutines:
        lines.append(f"\n{comment_prefix} --- Subroutines ---")
        for sub in builder.subroutines:
            for elem in sub.elements:
                if isinstance(elem, DataBytes):
                    lines.append(elem.to_asm(byte_directive))
                elif isinstance(elem, (Label, Instruction)):
                    lines.append(elem.to_asm())
                elif isinstance(elem, str):
                    lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
            lines.append("    RTS\n")
    if builder.data_blocks:
        lines.append(f"\n{comment_prefix} --- Data Tables ---")
        for db in builder.data_blocks:
            for elem in db.elements:
                if isinstance(elem, DataBytes):
                    lines.append(elem.to_asm(byte_directive))
                elif isinstance(elem, (Label, Instruction)):
                    lines.append(elem.to_asm())
                elif isinstance(elem, str):
                    lines.append(elem.replace(";", comment_prefix) if comment_prefix != ";" else elem)
    return lines


def _write_text(path: str, content: str) -> str:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8")
    return str(p)


class BaseAssemblerAdapter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def get_target_name(self) -> str:
        raise NotImplementedError

    def export_asm(self, output_filename: str, prg_filename: str = "game.prg") -> str:
        raise NotImplementedError


class InternalAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "Internal"

    def export_asm(self, output_filename: str = "dist/game-internal.asm", prg_filename: str = "game.prg") -> str:
        return _write_text(output_filename, self.builder.to_asm())

    def assemble(self, prg_filename: str = "dist/game.prg") -> Tuple[str, str]:
        return Simple6502Assembler(self.builder).compile_to_prg(prg_filename)


class ACMEExporter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def export_asm(self, output_filename: str = "dist/game-acme.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ACME Cross-Assembler Source ---",
            f'!to "{prg_filename}", cbm',
            f"* = ${self.builder.start_address:04X}",
            "",
            _basic_stub_directive("!byte"),
            "",
            *_render_elements(self.builder, byte_directive="!byte"),
        ]
        return _write_text(output_filename, "\n".join(lines))


class ACMEAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "ACME"

    def export_asm(self, output_filename: str = "dist/game-acme.asm", prg_filename: str = "game.prg") -> str:
        return ACMEExporter(self.builder).export_asm(output_filename, prg_filename)


class KickAssemblerExporter:
    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def export_asm(self, output_filename: str = "dist/game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "// --- Kick Assembler Source ---",
            f'.file [name="{prg_filename}", type="prg", segments="Basic"]',
            ":BasicUpstart(main_start)",
            '* = $080D "Main Program"',
            "main_start:",
            *_render_elements(self.builder, comment_prefix="//"),
        ]
        return _write_text(output_filename, "\n".join(lines))


class KickAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "Kick"

    def export_asm(self, output_filename: str = "dist/game-kickasm.asm", prg_filename: str = "game.prg") -> str:
        return KickAssemblerExporter(self.builder).export_asm(output_filename, prg_filename)


class TMPAssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "TMP"

    def export_asm(self, output_filename: str = "dist/game-tmp.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- Turbo Macro Pro (TMP) Source ---",
            f"= ${self.builder.start_address:04X}",
            _basic_stub_directive(".byte"),
            "",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\n".join(lines))


class CA65AssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "ca65"

    def export_asm(self, output_filename: str = "dist/game-ca65.s", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- ca65 (cc65 Toolchain) Source ---",
            '.setcpu "6502"',
            '.segment "HEADER"',
            "    .byte $01, $08",
            f"    {_basic_stub_directive('.byte')}",
            '.segment "CODE"',
            "",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\n".join(lines))


class CRTCartridgeExporter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "CRT Cartridge"

    def export_asm(self, output_filename: str = "dist/game-crt.asm", prg_filename: str = "game.crt") -> str:
        lines = [
            "; --- C64 CRT Cartridge Source ($8000) ---",
            "* = $8000",
            "cart_start:",
            "    .word cart_init",
            "    .word cart_init",
            "    .byte $C3, $C2, $CD, $38, $30  ; CBM80",
            "cart_init:",
            "    SEI",
            "    JMP main_start",
            "main_start:",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\n".join(lines))

    def export_crt_binary(self, crt_filename: str = "dist/game.crt") -> str:
        raw_code = Simple6502Assembler(self.builder).assemble_bytes(
            entry_point=0x8009, include_stub=False
        )
        rom_data = bytearray(8192)
        rom_data[0:4] = bytes([0x09, 0x80, 0x09, 0x80])
        rom_data[4:9] = b"CBM80"
        copy_len = min(len(raw_code), len(rom_data) - 9)
        rom_data[9 : 9 + copy_len] = raw_code[:copy_len]

        crt_header = bytearray(64)
        crt_header[0:16] = b"C64 CARTRIDGE   "
        crt_header[16:20] = (64).to_bytes(4, "big")
        crt_header[20:22] = (0x0100).to_bytes(2, "big")
        crt_header[32:53] = b"C64LIB CRT Cartridge "

        chip_header = bytearray(16)
        chip_header[0:4] = b"CHIP"
        chip_header[4:8] = (8208).to_bytes(4, "big")
        chip_header[12:14] = (0x8000).to_bytes(2, "big")
        chip_header[14:16] = (8192).to_bytes(2, "big")

        out = Path(crt_filename)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(bytes(crt_header + chip_header + rom_data))
        return str(out)


class D64AssemblerAdapter(BaseAssemblerAdapter):
    def get_target_name(self) -> str:
        return "D64"

    def export_asm(self, output_filename: str = "dist/game-d64.asm", prg_filename: str = "game.prg") -> str:
        lines = [
            "; --- D64 Disk Image Layout Specification ---",
            "; Tracks: 35 | Sectors: 683 | Capacity: 174,848 Bytes",
            f"* = ${self.builder.start_address:04X}",
            *_render_elements(self.builder),
        ]
        return _write_text(output_filename, "\n".join(lines))

    def export_d64(self, d64_filename: str = "dist/game.d64") -> str:
        return D64DiskImageExporter(self.builder).export_d64_image(d64_filename)


class ModularAssemblerEngine:
    """Registra e coordina tutti i 7 adapter target di c64lib."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder
        self.adapters: Dict[str, BaseAssemblerAdapter] = {}
        self.register_adapter("internal", InternalAssemblerAdapter(builder))
        self.register_adapter("acme", ACMEAssemblerAdapter(builder))
        self.register_adapter("kick", KickAssemblerAdapter(builder))
        self.register_adapter("tmp", TMPAssemblerAdapter(builder))
        self.register_adapter("ca65", CA65AssemblerAdapter(builder))
        self.register_adapter("crt", CRTCartridgeExporter(builder))
        self.register_adapter("d64", D64AssemblerAdapter(builder))

    def register_adapter(self, name: str, adapter: BaseAssemblerAdapter) -> None:
        self.adapters[name.lower()] = adapter

    def get_adapter(self, name: str) -> BaseAssemblerAdapter:
        key = name.lower()
        if key not in self.adapters:
            raise KeyError(
                f"Assembler '{name}' non registrato. Disponibili: {list(self.adapters.keys())}"
            )
        return self.adapters[key]

    def export_target(self, name: str, output_asm_file: str, prg_filename: str = "game.prg") -> str:
        return self.get_adapter(name).export_asm(output_asm_file, prg_filename)

    def export_all(
        self,
        base_name: str = "game",
        prg_filename: str = "game.prg",
        output_dir: str = "dist",
    ) -> Dict[str, str]:
        extensions = {
            "internal": ".asm",
            "acme": "-acme.asm",
            "kick": "-kickasm.asm",
            "tmp": "-tmp.asm",
            "ca65": "-ca65.s",
            "crt": "-crt.asm",
            "d64": "-d64.asm",
        }
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        return {
            name: adapter.export_asm(str(out_dir / f"{base_name}{extensions.get(name, f'-{name}.asm')}"), prg_filename)
            for name, adapter in self.adapters.items()
        }
