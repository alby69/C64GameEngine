"""Esempio Layer 3: Tiled 128x128 -> RLE -> Immagine Floppy .d64."""

from c64lib import (
    C64Game,
    D64DiskImageExporter,
    HighScoreSaveManager,
    RLERunLengthEncoder,
    TiledLargeMapChunker,
)


def build() -> None:
    game = C64Game("DiskMapDemo")
    game.border_color = 0
    game.background_color = 6
    with game.main_loop():
        pass

    chunker = TiledLargeMapChunker(chunk_width=32, chunk_height=32)
    sample_json = chunker.generate_sample_128x128_json()
    chunks, index_bytes = chunker.chunk_large_tiled_json(sample_json)

    d64_files = {
        "INDEX.DAT": index_bytes,
        "HIGHSCORE.DAT": HighScoreSaveManager.generate_default_highscore_file(),
    }
    raw_total = comp_total = 0
    for fname, raw in chunks.items():
        compressed = RLERunLengthEncoder.compress(raw)
        d64_files[fname.replace(".BIN", ".RLE")] = compressed
        raw_total += len(raw)
        comp_total += len(compressed)

    ratio = (1.0 - comp_total / raw_total) * 100.0
    print(f"RLE: {raw_total} -> {comp_total} byte (risparmio {ratio:.2f}%)")

    d64_path = D64DiskImageExporter(game.builder).export_d64_image(
        "dist/map_demo.d64", disk_name="C64LIB DEMO", config_files=d64_files
    )
    print(f"Immagine floppy creata: {d64_path}")


if __name__ == "__main__":
    build()
