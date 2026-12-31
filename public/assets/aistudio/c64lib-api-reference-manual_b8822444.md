# Manuale di Riferimento Tecnico API: Libreria c64lib per Commodore 64

Il presente documento costituisce il manuale di riferimento tecnico completo della libreria **c64lib**, un'infrastruttura modulare scritta in Python per la modellazione, la profilazione e la compilazione di software ed architetture videoludiche per il microcomputer Commodore 64.

La libreria astrae l'hardware del microprocessore MOS 6502 e dei chip grafici, audio ed I/O dedicati (VIC-II, SID, CIA1, CIA2) attraverso una struttura stratificata a **5 Layer sequenziali**, fornendo primitive a basso livello per la manipolazione binaria ed astrazioni ad alto livello per la gestione del gameplay.

---

## 1. Architettura Generale della Libreria

La libreria segue un modello gerarchico rigido a 5 livelli, in cui ciascuno strato riutilizza ed estende le primitive fornite dai moduli dei livelli sottostanti:

| Layer Architetturale | Modulo Python | Ambito Operativo Principale |
| :--- | :--- | :--- |
| **Layer 0: Core** | `c64_layer0_core.py` | Tipi binari, opcode 6502, AST IR, Assembler interno, Linter & Profiler |
| **Layer 1: Hardware** | `c64_layer1_hardware.py` | Mappatura registri VIC-II, SID, CIA1/2, Kernal, Stub BASIC e Driver Joystick |
| **Layer 2: Subsystems** | `c64_layer2_subsystems.py` | Double Buffering, Fine Scroll, Palette Cycling, SID Chiptune Tracker, Raster IRQ |
| **Layer 3: Storage** | `c64_layer3_storage.py` | Fastloader 1541, esportazione .D64/.CRT, RLE, Tiled 128x128, 7x Assembler Adapters |
| **Layer 4: Engine** | `c64_layer4_engine.py` | Framework C64Game, Sprite Multiplexer (24 nemici), Matrix Collision, IA, Bullet Pool, HighScore |

---

## 2. Layer 0: Core & Set Istruzioni 6502 (`c64_layer0_core`)

Il Layer 0 fornisce l'infrastruttura per la manipolazione di byte ed indirizzi a 16 bit, l'involucro per gli opcode del microprocessore MOS 6502 e l'albero sintattico astratto (AST) per la generazione Intermediate Representation (IR).

### 2.1 Tipi di Dato Base
Le primitive numeriche garantiscono il rispetto del range esadecimale e la rappresentazione in memoria.

#### Class `Byte`
Rappresenta un valore a 8 bit compreso tra `$00` ed `$FF` (0–255).
- `__init__(self, value: int)`: Inizializza il byte sollevando `ValueError` se il valore non rientra nel range 0–255.
- `bit_set(self, bit_index: int) -> Byte`: Restituisce un nuovo oggetto `Byte` con il bit specificato impostato a 1.
- `bit_clear(self, bit_index: int) -> Byte`: Restituisce un nuovo oggetto `Byte` con il bit specificato azzerato a 0.
- `bit_toggle(self, bit_index: int) -> Byte`: Inverte il bit specificato.
- `to_hex(self) -> str`: Restituisce la rappresentazione esadecimale con prefisso `$` (es. `$0F`).

#### Class `Word`
Rappresenta un valore o un indirizzo a 16 bit compreso tra `$0000` ed `$FFFF` (0–65535) ordinato in formato **Little-Endian**.
- `__init__(self, value: int)`: Inizializza l'indirizzo a 16 bit.
- `lsb(self) -> Byte`: Restituisce il byte meno significativo (Least Significant Byte).
- `msb(self) -> Byte`: Restituisce il byte più significativo (Most Significant Byte).
- `to_hex(self) -> str`: Restituisce la stringa esadecimale a 4 cifre (es. `$C000`).

### 2.2 Modalità di Indirizzamento & Istruzioni CPU
#### Enum `AddressingMode`
Enumera le 12 modalità di indirizzamento supportate dal 6502: `IMPLIED`, `ACCUMULATOR`, `IMMEDIATE`, `ZERO_PAGE`, `ZERO_PAGE_X`, `ZERO_PAGE_Y`, `ABSOLUTE`, `ABSOLUTE_X`, `ABSOLUTE_Y`, `INDIRECT`, `INDIRECT_X`, `INDIRECT_Y`.

#### Class `Instruction`
Rappresenta una singola istruzione Assembly 6502.
- `__init__(self, mnemonic: str, operand: Optional[Union[Byte, Word, int, str]] = None, mode: AddressingMode = AddressingMode.IMPLIED)`
- `to_asm(self) -> str`: Restituisce la riga formattata in Assembly (es. `LDA #$00`).

#### Class `CPU6502`
Fabbrica statica per l'emissione di istruzioni assembly. Include i metodi helper per i principali opcode legali:
- `emit(mnemonic, operand=None, mode=AddressingMode.IMPLIED) -> Instruction`
- `LDA(operand, mode=AddressingMode.IMMEDIATE)`, `STA(operand, mode=AddressingMode.ABSOLUTE)`
- `LDX(operand, mode=AddressingMode.IMMEDIATE)`, `STX(operand, mode=AddressingMode.ABSOLUTE)`
- `LDY(operand, mode=AddressingMode.IMMEDIATE)`, `STY(operand, mode=AddressingMode.ABSOLUTE)`
- `JSR(target)`, `RTS()`, `SEI()`, `CLI()`, `SED()`, `CLD()`, `CLC()`, `SEC()`
- `ADC(operand, mode=AddressingMode.IMMEDIATE)`, `SBC(operand, mode=AddressingMode.IMMEDIATE)`

### 2.3 Intermediate Representation (IR) & Control Flow
#### Class `Label`
Rappresenta un'etichetta simbolica nel sorgente.
- `__init__(self, name: str)`
- `to_asm(self) -> str`: Restituisce `name:`.

#### Class `CodeBlock`
Contenitore sequenziale di istruzioni, etichette e commenti.
- `add(element: Union[Instruction, Label, str])`
- `add_comment(text: str)`
- `to_asm() -> str`

#### Class `ProgramBuilder`
Costruttore principale dell'AST dell'applicazione.
- `__init__(self, start_address: int = 0x0801)`
- `generate_label(prefix: str = "lbl") -> Label`: Genera un'etichetta simbolica univoca.
- `emit(instruction: Instruction)`: Aggiunge un'istruzione al blocco corrente.
- `add_label(label: Label)`: Aggiunge un'etichetta al blocco corrente.
- `create_subroutine(name: str) -> CodeBlock`: Crea un blocco subroutine isolato con `RTS` finale.
- `to_asm() -> str`: Concatena l'intero programma in una stringa sorgente.

#### Classes `Condition`, `BranchHelper` & `IfBlock`
Forniscono costrutti di controllo strutturato ad alto livello (`IfBlock` gestisce i salti condizionali ed i blocchi `Else`).
- `Condition`: `EQUAL`, `NOT_EQUAL`, `CARRY_SET`, `CARRY_CLEAR`.
- `IfBlock(builder: ProgramBuilder, condition: Condition)`: Context manager Python (`with IfBlock(...)`) per la generazione automatica di rami condizionali 6502.

### 2.4 Assembler & Tooling integrato
#### Class `BasicStub`
- `generate_header(entry_point: int = 2061) -> bytes`: Genera la riga BASIC tokenizzata `10 SYS 2061` ($0801) preceduta dal caricamento Little-Endian `$01 $08`.

#### Class `Simple6502Assembler`
Compilatore interno a due passate scritto in Python puro.
- `compile_to_prg(output_filename: str) -> Tuple[str, str]`: Risolve i simboli e produce l'eseguibile binario `.prg`.

#### Class `AssemblyAutoFormatter`
Motore di formattazione ed incolonnamento visuale.
- `format_source(asm_text: str) -> str`: Allinea etichette a colonna 0, mnemoniche a colonna 12, operandi a colonna 20 e commenti a colonna 44.

#### Class `AssemblyLinterOptimizer`
Analizzatore statico ed ottimizzatore peephole a 5 regole.
- `analyze_and_optimize(asm_lines: List[str], optimize: bool = True) -> Tuple[List[str], Dict[str, Any]]`: Rileva ed elimina caricamenti consecutivi ridondanti, store-to-load duplicati, flag ripetuti e codice non raggiungibile.

#### Class `CPU6502CycleProfiler`
Profilatore statico dei tempi di esecuzione per architetture PAL (0.985248 MHz).
- `profile_program(builder: ProgramBuilder) -> Dict[str, Any]`: Calcola cicli totali, microsecondi, millisecondi, linee raster consumate e percentuale di occupazione del frame a 50Hz (19.656 cicli).

---

## 3. Layer 1: Mappatura Hardware & Driver di Sistema (`c64_layer1_hardware`)

Il Layer 1 mappa la memoria di sistema e fornisce l'interfaccia ad alto livello per la lettura delle periferiche I/O.

### 3.1 Mappatura Memoria & Registri
- `MemoryMap`: Definisce le locazioni Zero Page ($0000–$00FF) utilizzate dal framework ed il punto d'inizio della RAM libera (`FREE_RAM_START = $C000`).
- `SystemVectors`: Mappa i vettori IRQ del Kernal (`IRQ_VECTOR_LO = $0314`, `IRQ_VECTOR_HI = $0315`, `DEFAULT_KERNAL_IRQ = $EA31`).
- `VIC2`: Mappa tutti i registri del chip grafico ($D000–$D02E), inclusi Sprite Positions, MSB X ($D010), Control Registers ($D011, $D016), Interrupt Status/Mask ($D019/$D01A) e Colori Sfondo/Bordo ($D020/$D021).
- `SID`: Mappa le frequenze, inviluppi ADSR e registri di controllo per le 3 voci hardware audio ($D400–$D418).
- `CIA1` & `CIA2`: Mappano le porte Data I/O ($DC00 ed $DD00) per tastiera, joystick e bus seriale IEC/Floppy.
- `Kernal`: Contiene le routine d'ingresso Kernal (`CHROUT = $FFD2`, `GETIN = $FFE4`).

### 3.2 Driver Input
#### Class `JoystickPort2`
Driver per la lettura dello stato del Joystick collegato alla Porta 2 via CIA1 Data Port A ($DC00).
- `is_pressed_up() -> Condition`
- `is_pressed_down() -> Condition`
- `is_pressed_left() -> Condition`
- `is_pressed_right() -> Condition`
- `is_fire_pressed() -> Condition`

---

## 4. Layer 2: Subsystem Video, Audio & IRQ (`c64_layer2_subsystems`)

### 4.1 Subsystem Video
#### Class `DoubleBufferManager`
Gestisce l'alternanza tra i due buffer di Screen RAM ($0400 ed $0800) tramite il registro VIC-II `$D018`.
- `init_double_buffer(default_charset_nibble: int = 0x04)`
- `swap_buffers(default_charset_nibble: int = 0x04)`

#### Class `SmoothFineScrollingManager`
Gestisce lo scorrimento fluido sub-pixel a 8 direzioni agendo sui registri `$D011` (Y-Scroll) e `$D016` (X-Scroll).
- `scroll_up()`, `scroll_down()`, `scroll_left()`, `scroll_right()`
- `update_vic_registers()`: Applica ad ogni frame i bit di fine scroll ai registri hardware.

#### Class `ColorRAMAnimationManager`
Effettua il Palette Cycling e lo scrubbing cromatico della Color RAM ($D800–$DBE7) a 50Hz.
- `update_palette_cycle()`
- `apply_biome_color_ram(biome_color_code: int)`

### 4.2 Subsystem Audio & Tracker
#### Classes `SIDVoice`, `SIDMaster` & `SFXEnvelopeEngine`
Sintesi sonora e gestione macro SFX per spari ed esplosioni su Voce 1 SID.

#### Class `SIDChiptuneTracker`
Driver di riproduzione musicale polifonico a 3 voci sincronizzato a 50Hz con supporto all'importazione di file MIDI via `MIDIFileConverter`.
- `load_track(voice_num: int, track_str: str, default_duration: int)`
- `create_frame_irq_player(line: int = 242)`

### 4.3 Subsystem Interrupt Hardware
#### Class `RasterInterruptManager`
Reindirizza i vettori IRQ ($0314/$0315) alla riga raster programmata ($D012).
- `setup_raster_irq(line: int, handler_block: CodeBlock)`

#### Class `RasterCycleProfiler`
Profiler visivo hardware che modifica il colore del bordo `$D020` per mostrare l'impatto sul raggio catodico.
- `emit_profile_start(color_code: int)`
- `emit_profile_end(reset_color: int = 0)`

---

## 5. Layer 3: Storage, Transfer & Toolchain Modulare (`c64_layer3_storage`)

### 5.1 Storage & Floppy 1541
#### Class `FastloaderManager`
Inizializza il protocollo di comunicazione a 2-bit su CIA2 ($DD00) raggiungendo velocità fino a 4 KB/sec dal disco 1541.
- `install_fastloader()`
- `load_level_data(filename: str, ram_address: int)`

#### Class `D64DiskImageExporter`
Genera file immagine disco Floppy C1541 da 174.848 byte (35 tracce, 683 settori) completi di BAM e Directory.
- `export_d64_image(output_d64_filename, disk_name, disk_id, prg_entry_name, config_files)`

#### Class `HighScoreSaveManager`
Gestisce la persistenza del file `HIGHSCORE.DAT` da e verso la RAM ($C400) sul disco floppy `.d64`.
- `load_high_scores(filename: str)`
- `save_high_scores(filename: str)`
- `generate_default_highscore_file() -> bytes`

### 5.2 Compressione & Level Processing
#### Class `RLERunLengthEncoder` & `RLEDecompressor6502`
Compressore RLE con marcatore `$FE` (riduzione del 58.75% di spazio) e decompressore 6502 in tempo reale.
- `compress(data: bytes, min_run_length: int = 3) -> bytes`
- `get_compression_stats(original: bytes, compressed: bytes) -> Dict[str, Union[int, float]]`

#### Classes `TiledMapConverter` & `TiledLargeMapChunker`
Converte mappe Tiled (JSON/TMX) in file binari C64 e gestisce il partizionamento di mappe giganti 128×128 in 16 settori da 1KB.

### 5.3 Toolchain & Adapters
#### Class `ModularAssemblerEngine`
Motore Factory/Adapter per l'esportazione simultanea verso 7 target: `Internal`, `ACME`, `Kick`, `TMP`, `ca65`, `CRT` (ROM Cartridge 8KB) e `D64`.

---

## 6. Layer 4: Gameplay Framework & High-Level Engine (`c64_layer4_engine`)

### 6.1 State Management & Engine Base
#### Class `C64Game`
Wrapper principale dell'applicazione.
- `main_loop()`: Context manager Python per la gestione del ciclo di gioco continuo a 50Hz.

#### Classes `GameStateManager`, `BoundedScoreManager` & `LivesManager`
Gestione degli stati di gioco (`TITLE`, `PLAYING`, `GAMEOVER`, `NAME_ENTRY`), punteggio BCD e scorta di vite.

### 6.2 Collisioni, Entità & Sprite Multiplexing
#### Class `TileCollisionDetector` & `SpriteToTileCollisionMatrix`
Rilevamento delle collisioni basato su mattonelle (EMPTY, SOLID, WATER, TRAP) per il giocatore e per i 24 nemici multiplexati.

#### Class `SpriteMultiplexerManager` & `VirtualSprite`
Gestisce **24 sprite virtuali nemici** ri-assegnando dinamicamente gli 8 registri hardware VIC-II tramite ordinamento in Y e split IRQ.

### 6.3 IA, Armi, Collezionabili & High-Score
#### Class `EnemyAIManager` & `AIState`
Macchina a stati dei nemici (`PATROL`, `CHASE`, `ATTACK`) basata sul calcolo in 6502 della distanza Manhattana dal giocatore.

#### Class `BulletPoolManager`
Gestore della pool dinamica di 16 proiettili in RAM ($C200) per spari giocatore e nemici.

#### Class `ItemPickupEngine` & `ItemType`
Gestore di 16 collezionabili in RAM ($C300) per gemme (punti BCD), munizioni e vite extra.

#### Class `HighScoreNameEntryScreen`
Schermata di inserimento delle 3 iniziali via Joystick Porta 2 con salvataggio automatico su floppy.

---

## 7. Esempio Integrato di Build (Main Script `main_game_v32.py`)

Il seguente esempio dimostra l'assemblaggio completo di tutti i 5 Layer per la generazione degli eseguibili e dei dischetti `.d64`:

```python
from c64_layer0_core import ProgramBuilder, Simple6502Assembler, AssemblyAutoFormatter, AssemblyLinterOptimizer, CPU6502CycleProfiler
from c64_layer1_hardware import MemoryMap, JoystickPort2
from c64_layer2_subsystems import DoubleBufferManager, SmoothFineScrollingManager, ColorRAMAnimationManager, SIDChiptuneTracker, RasterInterruptManager, RasterCycleProfiler
from c64_layer3_storage import FastloaderManager, TiledLargeMapChunker, RLERunLengthEncoder, D64DiskImageExporter, HighScoreSaveManager, ModularAssemblerEngine
from c64_layer4_engine import C64Game, GameStateManager, BoundedScoreManager, LivesManager, Sprite, SpriteMultiplexerManager, EnemyAIManager, BulletPoolManager, ItemPickupEngine, HighScoreNameEntryScreen

# 1. Inizializzazione Engine di Gioco
game = C64Game("C64CompleteDemo", start_address=0x0801)
game.disable_interrupts()

# 2. Setup Subsystems & Storage
fastloader = FastloaderManager(game.builder)
fastloader.install_fastloader()

save_mgr = HighScoreSaveManager(game.builder, fastloader)
save_mgr.load_high_scores("HIGHSCORE.DAT")

multiplexer = SpriteMultiplexerManager(game.builder, max_sprites=24)
multiplexer.init_multiplexer()

bullet_pool = BulletPoolManager(game.builder, max_bullets=16)
bullet_pool.init_bullet_pool()

item_engine = ItemPickupEngine(game.builder, max_items=16)
item_engine.init_item_pool()

# 3. Main Loop
with game.main_loop():
    multiplexer.emit_sort_routine()
    bullet_pool.update_bullets()

# 4. Profilazione, Compilazione & Esportazione Modulare
profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

modular_engine = ModularAssemblerEngine(game.builder)
exported_files = modular_engine.export_all(base_name="game-v32", prg_filename="game-v32.prg")
```
