import json

from c64lib.core import ProgramBuilder, Word
from c64lib.engine import C64Game
from c64lib.storage import (
    C64_PALETTE,
    CRTCartridgeExporter,
    CharsetAssetImporter,
    D64DiskImageExporter,
    FastloaderManager,
    HighScoreSaveManager,
    ModularAssemblerEngine,
    MultiLevelMapStreamer,
    RLEDecompressor6502,
    RLERunLengthEncoder,
    SpriteAssetImporter,
    TiledLargeMapChunker,
    TiledMapConverter,
    TilemapLevelImporter,
    rgb_to_c64_color,
)
from c64lib.storage.assets import _encode_png_rgba


def test_rle_roundtrip_compression_and_decompressor():
    raw = bytes([0x20] * 100 + [0x01, 0x02, 0x03] + [0xFE] * 4)
    compressed = RLERunLengthEncoder.compress(raw)
    assert len(compressed) < len(raw)
    stats = RLERunLengthEncoder.get_compression_stats(raw, compressed)
    assert stats["saved_bytes"] > 0
    assert RLERunLengthEncoder.decompress(compressed, expected_length=len(raw)) == raw

    builder = ProgramBuilder()
    decomp = RLEDecompressor6502(builder)
    decomp.emit_decompressor_routine(0xC500, 0x0400)
    assert "$FE" in builder.to_asm()


def test_tiled_converter_chunker_and_streamer(tmp_path):
    conv = TiledMapConverter()
    out_map = conv.convert_tiled_file_to_binary(str(tmp_path / "missing.json"), str(tmp_path / "lvl1.map"))
    raw_map = open(out_map, "rb").read()
    assert len(raw_map) == 1000

    chunker = TiledLargeMapChunker(32, 32)
    chunks, index_bytes = chunker.chunk_large_tiled_json(chunker.generate_sample_128x128_json())
    assert len(chunks) == 16
    assert index_bytes[0] == 4 and index_bytes[1] == 4

    builder = ProgramBuilder()
    fl = FastloaderManager(builder)
    fl.install_fastloader()
    fl.load_level_data("LVL1.MAP", 0x0400)
    streamer = MultiLevelMapStreamer(builder, fl)
    streamer.init_streamer(0, 0)
    streamer.check_boundary_and_stream(Word(0xD000), Word(0xD001))
    hs_mgr = HighScoreSaveManager(builder, fl)
    hs_mgr.load_high_scores()
    hs_mgr.save_high_scores()
    assert len(HighScoreSaveManager.generate_default_highscore_file()) == 64


def test_sprite_and_charset_asset_importers_json_and_png(tmp_path):
    assert len(C64_PALETTE) == 16
    assert rgb_to_c64_color(0, 0, 0) == 0
    assert rgb_to_c64_color(255, 255, 255) == 1

    # Sprite hi-res da JSON ASCII
    spr_rows = ["#" * 8 + "." * 16] * 21
    spr_json = tmp_path / "ship.json"
    spr_json.write_text(json.dumps({"pixels": spr_rows, "multicolor": False}), encoding="utf-8")
    spr_bytes = SpriteAssetImporter.from_json(spr_json)
    assert len(spr_bytes) == 64
    assert spr_bytes[0] == 0xFF and spr_bytes[1] == 0x00 and spr_bytes[63] == 0x00

    # Sprite multicolor da JSON 12 pixel doppi
    mc_rows = ["012301230123"] * 21
    mc_bytes = SpriteAssetImporter.from_json({"pixels": mc_rows, "multicolor": True})
    assert len(mc_bytes) == 64
    assert mc_bytes[0] == 0b00_01_10_11

    # Sprite hi-res & multicolor da PNG RGBA puro Python
    png_rows = [[(255, 255, 255, 255) if x < 8 else (0, 0, 0, 255) for x in range(24)] for _ in range(21)]
    png_bytes = _encode_png_rgba(png_rows)
    png_path = tmp_path / "ship.png"
    png_path.write_bytes(png_bytes)
    assert SpriteAssetImporter.from_png(png_path, multicolor=False) == spr_bytes
    assert len(SpriteAssetImporter.from_png(png_path, multicolor=True)) == 64

    # Charset 8x8 da JSON e PNG
    ch_json = {"pixels": ["########", "#......#", "#..##..#", "#..##..#", "#......#", "#.####.#", "#......#", "########"]}
    ch_bytes = CharsetAssetImporter.from_json(ch_json)
    assert len(ch_bytes) == 8 and ch_bytes[0] == 0xFF and ch_bytes[1] == 0x81

    ch_png = _encode_png_rgba([[(255, 255, 255, 255) if (x == 0 or x == 7) else (0, 0, 0, 255) for x in range(16)] for _ in range(8)])
    ch_png_bytes = CharsetAssetImporter.from_png(ch_png)
    assert len(ch_png_bytes) == 16  # 2 glifi 8x8

    builder = ProgramBuilder()
    SpriteAssetImporter.emit_sprite_data_block(builder, "spr_ship", spr_bytes)
    CharsetAssetImporter.emit_charset_data_block(builder, "chr_font", ch_bytes)
    asm = builder.to_asm()
    assert "spr_ship:" in asm and "chr_font:" in asm


def test_tilemap_level_importer_map_and_rle(tmp_path):
    raw_map = bytes([0x20] * 500 + [0x01] * 500)
    map_path = tmp_path / "level1.map"
    map_path.write_bytes(raw_map)
    assert TilemapLevelImporter.load_level_bytes(map_path) == raw_map

    rle_path = tmp_path / "level1.rle"
    rle_path.write_bytes(RLERunLengthEncoder.compress(raw_map))
    assert TilemapLevelImporter.load_level_bytes(rle_path) == raw_map

    builder = ProgramBuilder()
    imp = TilemapLevelImporter(builder, FastloaderManager(builder), screen_ram_base=0x0400)
    imp.emit_level_load_routine("LEVEL1.MAP")
    imp.emit_level_load_routine("LEVEL2.RLE")
    imp.emit_fill_color_ram(color=5)
    asm = builder.to_asm()
    assert "LEVEL1.MAP" in asm and "LEVEL2.RLE" in asm
    assert "$D800" in asm and "$FE" in asm


def test_all_seven_adapters_registered(tmp_path):
    game = C64Game("TestTargets")
    game.border_color = 0
    engine = ModularAssemblerEngine(game.builder)
    assert len(engine.adapters) == 7
    outputs = engine.export_all(base_name="unit", output_dir=str(tmp_path))
    assert set(outputs.keys()) == {"internal", "acme", "kick", "tmp", "ca65", "crt", "d64"}


def test_crt_and_d64_binary_sizes(tmp_path):
    game = C64Game("TestBins")
    game.border_color = 6
    with game.main_loop():
        pass
    crt = CRTCartridgeExporter(game.builder).export_crt_binary(str(tmp_path / "test.crt"))
    d64 = D64DiskImageExporter(game.builder).export_d64_image(
        str(tmp_path / "test.d64"),
        config_files={f"CHUNK_{i:02d}.DAT": bytes([i]) * 64 for i in range(19)},
    )
    with open(crt, "rb") as f:
        data = f.read()
    assert data[:16] == b"C64 CARTRIDGE   "
    assert len(data) == 64 + 16 + 8192
    # Verifica rilocazione JMP del main_loop dentro l'area ROM $8009-$9FFF
    rom = data[80:]
    assert rom[4:9] == b"CBM80"
    jmp_idx = rom.index(0x4C, 9)
    jmp_target = rom[jmp_idx + 1] | (rom[jmp_idx + 2] << 8)
    assert 0x8009 <= jmp_target <= 0x9FFF

    with open(d64, "rb") as f:
        d64_bytes = f.read()
    assert len(d64_bytes) == D64DiskImageExporter.IMAGE_SIZE
    entries = D64DiskImageExporter.read_directory(d64_bytes)
    assert len(entries) == 20
    assert entries[0]["name"] == "GAME"
    assert entries[-1]["name"] == "CHUNK_18.DAT"
