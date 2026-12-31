# Lezione 4 — Asset, livelli, floppy e cartucce (Layer 3)

**Obiettivo:** importare grafica e mappe create fuori da Python, comprimerle per farle stare nella preziosa RAM del C64 e impacchettare il gioco in un floppy `.d64` o una cartuccia ROM `.crt`.

## 1. Importare sprite 24×21 e charset 8×8 da PNG o JSON

Sul C64 ogni sprite hardware è una griglia di **24×21 pixel** salvata in **64 byte** (63 byte di grafica + 1 byte di allineamento), mentre ogni carattere di un font è una griglia **8×8** salvata in **8 byte**.

`c64lib` include importatori **in Python puro** (non serve installare Pillow): accettano file **JSON** (ottimi per disegnare in ASCII art o da tool web) oppure **PNG 8-bit non-interlacciati**, sia in modalità *hi-res* che *multicolor*:

```python
from c64lib.storage import CharsetAssetImporter, SpriteAssetImporter

# Esempio 1: navicella 24x21 da JSON ASCII ('#' = pixel acceso, '.' = spento)
nave_json = {
    "multicolor": False,
    "pixels": [
        "...........##...........",
        "..........####..........",
        ".........######.........",
        "........###..###........",
    ] + ["........########........"] * 17,
}
sprite_bytes = SpriteAssetImporter.from_json(nave_json)  # esattamente 64 byte!

# Esempio 2: importazione diretta da file PNG
# sprite_bytes = SpriteAssetImporter.from_png("assets/nave.png", multicolor=False)
# charset_bytes = CharsetAssetImporter.from_png("assets/font.png", multicolor=False)

# Inserisce la grafica direttamente dentro il programma compilato
SpriteAssetImporter.emit_sprite_data_block(builder, "spr_nave", sprite_bytes)
```

Per convertire colori RGB qualsiasi nei 16 colori ufficiali del C64 sono disponibili anche `C64_PALETTE` e `rgb_to_c64_color(r, g, b)`. Nel browser, **SpritePad** e **CharPad** offrono inoltre il pulsante **Importa PNG** (`pngToC64.ts`) con quantizzazione automatica sulla palette VIC-II Pepto ([Guida 09](09-studio-ide-e-github.md)).

## 2. Risparmiare spazio con la compressione RLE

Una schermata intera pesa **1.000 byte**; 10 livelli occupano già un sesto dell'intera RAM! Con la compressione **RLE** (marcatore `$FE`), lunghe sequenze di tile uguali (cielo, pareti, spazio vuoto) si riducono drasticamente:

```python
from c64lib.storage import RLERunLengthEncoder

livello_raw = bytes([0x20] * 600 + [0x01] * 400)
livello_rle = RLERunLengthEncoder.compress(livello_raw)
print(RLERunLengthEncoder.get_compression_stats(livello_raw, livello_rle))

# Verifica di ritorno esatto byte per byte
assert RLERunLengthEncoder.decompress(livello_rle, expected_length=1000) == livello_raw
```

## 3. Caricare livelli `.MAP` e `.RLE` in Screen RAM (`TilemapLevelImporter`)

`TilemapLevelImporter` unisce `FastloaderManager` e `RLEDecompressor6502` in due righe di codice: riconosce automaticamente dall'estensione se il livello è grezzo (`.MAP`) oppure compresso (`.RLE`):

```python
from c64lib.storage import FastloaderManager, TilemapLevelImporter

fastloader = FastloaderManager(builder)
fastloader.install_fastloader()

level_imp = TilemapLevelImporter(builder, fastloader, screen_ram_base=0x0400)
level_imp.emit_level_load_routine("LEVEL1.RLE")  # carica in $C500 e decomprime in $0400
level_imp.emit_fill_color_ram(color=5)           # colora il livello in verde
```

Per leggere da Python un file livello sul disco puoi usare `TilemapLevelImporter.load_level_bytes("livello1.rle")`, che restituisce sempre **1.000 byte** pronti per la Screen RAM.

## 4. Mappe giganti da Tiled (128×128 in chunk da 1 KB)

Se vuoi creare un mondo enorme con l'editor gratuito **Tiled**, `TiledLargeMapChunker` lo taglia in 16 settori da 32×32 (`MAP_C0_0.BIN` … `MAP_C3_3.BIN`) più un file `INDEX.DAT`:

```python
from c64lib.storage import TiledLargeMapChunker

chunker = TiledLargeMapChunker(chunk_width=32, chunk_height=32)
chunks, index_dat = chunker.chunk_large_tiled_json(chunker.generate_sample_128x128_json())
print(f"Generati {len(chunks)} chunk, indice di {len(index_dat)} byte")
```

> **Consiglio:** esegui `examples/03_rle_d64_export.py` per vedere un'intera mappa 128×128 compressa (risparmio ~58%) e salvata su un vero disco floppy `.d64`.

## 5. Esportare in 7 formati (inclusi Floppy `.d64` e Cartuccia `.crt`)

Con un'unica chiamata a `ModularAssemblerEngine.export_all()`, `c64lib` genera contemporaneamente:
- **`internal`**: file `.asm` nativo e binario `.prg`.
- **`acme`**, **`kick`**, **`tmp`**, **`ca65`**: sorgenti pronti per i cross-assembler più famosi della scena C64.
- **`crt`**: cartuccia ROM da 8 KB già rilocata all'indirizzo **`$8009`** con firma `CBM80`.
- **`d64`**: immagine floppy Commodore 1541 da **174.848 byte** (35 tracce, BAM e directory concatenata multi-settore fino a 144 file!).

```python
from c64lib.storage import ModularAssemblerEngine

engine = ModularAssemblerEngine(builder)
outputs = engine.export_all(base_name="star_runner", prg_filename="star_runner.prg", output_dir="dist")
print(outputs)
```

## Punto di controllo

Sai preparare grafica PNG/JSON, comprimere mappe, caricarle da disco e distribuire il gioco su floppy o cartuccia. È arrivato il momento più divertente: **assemblare il gioco completo!**

-> Prosegui con la [Lezione 5 — Il gioco completo: Star Runner 64](05-layer4-gameplay-engine.md).
