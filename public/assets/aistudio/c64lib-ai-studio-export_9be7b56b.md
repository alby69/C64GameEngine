# Documentazione Integrata Architettura c64lib per Google AI Studio

Documento sintetico ed omnicomprensivo dell'architettura **`c64lib`** per Commodore 64, progettato per l'esportazione ed ingestione diretta in **Google AI Studio**. Il testo consolida la totalità delle note e dei moduli del framework in un singolo riferimento tecnico a 5 Layer.

---

## 1. Visione Architetturale e Modello a 5 Layer

La libreria `c64lib` astrae l'hardware del Commodore 64 a 8 bit (microprocessore MOS 6502/6510, chip grafico VIC-II, sintetizzatore audio SID e controller I/O CIA1/CIA2) attraverso un DSL in Python che genera codice Assembly 6502 ottimizzato e compilabile verso molteplici target.

### Tabella dei Layer dell'Architettura

| Layer | Nome Layer | Responsabilità Principali | Componenti Chiave |
| :--- | :--- | :--- | :--- |
| **Layer 0** | **Core & CPU 6502** | Astrazione tipi di dato, emettitore 151 opcode, AST IR, linter, auto-formatter e profiler statico. | `Byte`, `Word`, `CPU6502`, `ProgramBuilder`, `AssemblyAutoFormatter`, `AssemblyLinterOptimizer`, `CPU6502CycleProfiler` |
| **Layer 1** | **Hardware & Driver** | Mappatura registri di memoria, chip dedicati, vettori Kernal/BASIC, stub di avvio e driver di input. | `MemoryMap`, `VIC2`, `SID`, `CIA1`, `CIA2`, `Kernal`, `JoystickPort2`, `BasicStub` |
| **Layer 2** | **Subsystems** | Gestione della grafica avanzata, sintesi sonora SID, tracker musicale polifonico ed interrupt hardware. | `DoubleBufferManager`, `SmoothFineScrollingManager`, `ColorRAMAnimationManager`, `SIDChiptuneTracker`, `RasterInterruptManager`, `RasterCycleProfiler` |
| **Layer 3** | **Storage & Toolchain** | Fastloader 1541, esportazione immagini disco `.d64` e cartucce `.crt`, compressione RLE, chunking Tiled 128×128, savegame e 7 adapter assemblatore. | `FastloaderManager`, `D64DiskImageExporter`, `RLERunLengthEncoder`, `TiledLargeMapChunker`, `HighScoreSaveManager`, `ModularAssemblerEngine` |
| **Layer 4** | **Gameplay Engine** | Framework di gioco ad alto livello, collisioni basate su mattonelle, multiplexer 24 sprite, IA nemici, pool di proiettili, oggetti collezionabili e name entry screen. | `GameStateManager`, `TileCollisionDetector`, `SpriteMultiplexerManager`, `EnemyAIManager`, `BulletPoolManager`, `ItemPickupEngine`, `HighScoreNameEntryScreen`, `C64Game` |

---

## 2. Layer 0: Core & Set Istruzioni 6502 (`c64_layer0_core.py`)

### 2.1 Tipi di Dato Primitive & Addressing Modes
* **`Byte(value)`**: Gestisce valori a 8 bit ($00–$FF / 0–255) con validazione di intervallo ed operazioni bitwise native (`bit_set`, `bit_clear`, `bit_toggle`).
* **`Word(value)`**: Gestisce indirizzi a 16 bit ($0000–$FFFF) convertendo automaticamente in formato Little-Endian (`lsb` a byte basso e `msb` a byte alto).
* **`AddressingMode`**: Enumerazione delle 12 modalità di indirizzamento della CPU 6502 (*Implied, Accumulator, Immediate, Zero Page, Zero Page X/Y, Absolute, Absolute X/Y, Indirect, Indirect X/Y*).

### 2.2 Emettitore Opcode 6502 & Assembly IR
* **`CPU6502` / `Instruction`**: Emettitore di istruzioni con copertura del **100% dei 151 opcode legali ufficiali** del MOS 6502 (`LDA`, `STA`, `LDX`, `STX`, `LDY`, `STY`, `JSR`, `RTS`, `SEI`, `CLI`, `ADC`, `SBC`, `INC`, `DEC`, `CMP`, `BIT`, `ASL`, `LSR`, `ROL`, `ROR`, e rami condizionali `BCC`, `BCS`, `BEQ`, `BNE`, `BPL`, `BMI`, `BVC`, `BVS`).
* **`CodeBlock` & `ProgramBuilder`**: AST in memoria per la costruzione di blocchi di codice, label simboliche e subroutine.

### 2.3 Toolchain Interna: Formatter, Linter e Profiler
* **`AssemblyAutoFormatter`**: Allinea il codice sorgente assembly formattando le etichette a colonna 0, le mnemoniche a colonna 12, gli operandi a colonna 20 ed i commenti a colonna 44.
* **`AssemblyLinterOptimizer`**: Ottimizzatore peephole che rileva e rimuove istruzioni ridondanti (caricamenti doppi consecutivi, store-to-load non necessari, flag duplicati e codice non raggiungibile).
* **`CPU6502CycleProfiler`**: Calcola la durata teorica in cicli CPU, il tempo in microsecondi su PAL C64 (0.985 MHz), le righe raster consumate ed la percentuale del budget di frame a 50Hz (19.656 cicli/frame).

---

## 3. Layer 1: Mappatura Hardware & Driver (`c64_layer1_hardware.py`)

### 3.1 Mappatura Memoria e Chip Hardware
* **`MemoryMap`**: Indirizzi di Zero Page ($0000–$00FF), registri di controllo 6510 ($0000/$0001), RAM utente ($0801 caricamento BASIC) e RAM libera ($C000–$CFFF).
* **`VIC2`**: Mappatura del chip grafico VIC-II ($D000–$D02E).
  * Coordinate Sprite X/Y: `$D000`–`$D00F`
  * Registro MSB Coordinata X: `$D010`
  * Control Register 1 (`$D011`): Y-Scroll (bit 0–2), Screen Enable (bit 4), 24/25 Row Select (bit 3).
  * Control Register 2 (`$D016`): X-Scroll (bit 0–2), Multicolor Select (bit 4), 38/40 Col Select (bit 3).
  * Raster Line Counter: `$D012`
  * Pointer dati Sprite: `$07F8`–`$07FF` in Screen RAM.
  * Colori Bordo e Sfondo: `$D020` e `$D021`.
* **`SID`**: Mappatura sintetizzatore sonoro MOS 6581/8580 ($D400–$D41C).
  * Voci 1, 2, 3: Frequenza LSB/MSB, Pulse Width LSB/MSB, Control Register, ADSR.
  * Volume Master e Filtri: `$D418`.
* **`CIA1` & `CIA2`**: Registri I/O `$DC00` (Joystick Porta 2 / Matrix Keyboard) e `$DD00` (Bus seriale IEC Floppy 1541 e selezione bank VIC-II).

### 3.2 Driver Input & Stub BASIC
* **`JoystickPort2`**: Routine per la lettura dello stato direzionale (Alto, Basso, Sinistra, Destra) e del pulsante Fire dal registro `$DC00`.
* **`BasicStub`**: Generatore automatico della riga di caricamento BASIC `10 SYS 2061` ($0801).

---

## 4. Layer 2: Subsystem Manager (`c64_layer2_subsystems.py`)

### 4.1 Subsystem Grafici VIC-II
* **`DoubleBufferManager`**: Gestisce il double buffering alternando la Screen RAM tra `$0400` ed `$0800` via registro `$D018` per prevenire il flickering.
* **`SmoothFineScrollingManager`**: Scorrimento fluido a 8 direzioni agendo sui bit 0–2 dei registri `$D011` e `$D016`.
* **`ColorRAMAnimationManager`**: Palette cycling ed animazione cromatiche a 50Hz sulla Color RAM ($D800–$DBE7).

### 4.2 Subsystem Audio & Tracker Musicale
* **`SIDMaster` & `SFXEnvelopeEngine`**: Generatore di inviluppi sonori programmabili per effetti di sparo, esplosione e ricompense.
* **`SIDChiptuneTracker` & `MIDIFileConverter`**: Driver di riproduzione chiptune polifonico a 3 voci sincronizzato a 50Hz con supporto all'importazione MIDI.

### 4.3 Interrupt Engine & Profilazione Visiva
* **`RasterInterruptManager`**: Reindirizzamento del vettore IRQ ($0314/$0315) alla riga raster desiderata ($D012).
* **`RasterCycleProfiler`**: Profilazione visiva a raggio catodico tramite variazione dinamica del colore del bordo ($D020).

---

## 5. Layer 3: Storage, Transfer & Toolchain (`c64_layer3_storage.py`)

### 5.1 Floppy Transfer & Disk Image Exporter
* **`FastloaderManager`**: Protocollo di caricamento veloce a 2-bit su CIA2 ($DD00) con trasferimenti fino a 4 KB/sec.
* **`D64DiskImageExporter`**: Generatore di file `.d64` da 174.848 byte (35 tracce C1541) con gestione BAM e Directory per file PRG e SEQ.
* **`HighScoreSaveManager`**: Gestore della persistenza che carica e salva la tabella dei punteggi da RAM ($C400) sul file `HIGHSCORE.DAT` del floppy.

### 5.2 Compressione & Level Streaming
* **`RLERunLengthEncoder` & `RLEDecompressor6502`**: Algoritmo RLE con marcatore `$FE` (risparmio medio **58.75%** di memoria) e routine 6502 di decompressione in tempo reale.
* **`TiledMapConverter` & `TiledLargeMapChunker`**: Conversione di mappe Tiled (JSON/TMX) in matrici C64 e suddivisione di mappe 128×128 in 16 settori/chunk da 1KB.
* **`MultiLevelMapStreamer`**: Caricamento dinamico dei settori dal floppy al superamento dei confini di mappa.

### 5.3 Motore Assembler Modulare (`ModularAssemblerEngine`)
Factory/Adapter pattern per l'esportazione simultanea verso 7 target:
1. `InternalAssemblerAdapter`: Assemblatore nativo Python (.prg).
2. `ACMEAssemblerAdapter`: ACME Cross-Assembler (.asm).
3. `KickAssemblerAdapter`: Kick Assembler (.asm).
4. `TMPAssemblerAdapter`: Turbo Macro Pro (.asm).
5. `CA65AssemblerAdapter`: Toolchain cc65/ca65 (.s).
6. `CRTCartridgeExporter`: Cartuccia ROM binaria 8KB (.crt).
7. `D64AssemblerAdapter`: Immagine disco floppy (.d64).

---

## 6. Layer 4: Gameplay Framework & High-Level Engine (`c64_layer4_engine.py`)

### 6.1 Logic & State Management
* **`GameStateManager`**: Macchina a stati di gioco (`TITLE`, `PLAYING`, `GAMEOVER`, `NAME_ENTRY`).
* **`BoundedScoreManager`**: Punteggio retrogame in notazione BCD (Binary Coded Decimal) con aggiornamento grafico a schermo.
* **`LivesManager`**: Gestore delle vite residue del giocatore.

### 6.2 Collisioni, Multiplexer ed IA Nemici
* **`TileCollisionDetector` & `TileType`**: Rilevamento collisione giocatore-mappa su mattonelle (`EMPTY`, `SOLID`, `WATER`, `TRAP`).
* **`SpriteMultiplexerManager` & `VirtualSprite`**: Multiplexer hardware su Raster IRQ per la gestione di **24 o più nemici virtuali**.
* **`SpriteToTileCollisionMatrix`**: Matrice di collisione 6502 tra i 24 nemici multiplexati e le mattonelle della mappa.
* **`EnemyAIManager` & `AIState`**: Macchina a stati comportamentale dei nemici (`PATROL`, `CHASE`, `ATTACK`) con calcolo della distanza Manhattana dal giocatore.

### 6.3 Armi, Collezionabili e Name Entry Screen
* **`BulletPoolManager`**: Pool di 16 proiettili dinamici in RAM ($C200–$C23F) per il giocatore ed i nemici in stato `ATTACK`.
* **`ItemPickupEngine` & `ItemType`**: Pool di 16 collezionabili ($C300–$C33F) per raccogliere gemme, munizioni e vite extra.
* **`HighScoreTable` & `HighScoreNameEntryScreen`**: Gestione classifica Top 5 e schermata grafica interattiva via Joystick per l'inserimento delle iniziali (A–Z) con salvataggio automatico su floppy `.d64`.
* **`C64Game`**: Class wrapper principale del framework per la gestione dell'inizializzazione, del loop a 50Hz e dei subsystem.

---

## 7. Pipeline CI e Test Unitari (`test_c64lib_ci-v10.py`)

La suite di Continuous Integration verifica l'integrità dei byte binari generati da tutti i 5 layer con **33 Test Unitari automatizzati** (100% di successo):
* Test operazionali su `Byte`/`Word` ed opcode 6502.
* Test di conformità per gli header di cartuccia `.crt` ed immagini disco `.d64`.
* Test del compressore/decompressore RLE.
* Test di integrità dello Sprite Multiplexer, del Bullet Pool, dell'IA e della schermata Name Entry.

---

## 8. Esempio Completo di Utilizzo in Python (`main_game_v32.py`)

```python
import os
from c64_layer0_core import ProgramBuilder, Simple6502Assembler, CPU6502CycleProfiler
from c64_layer1_hardware import VIC2, SID, JoystickPort2
from c64_layer2_subsystems import SIDMaster, SFXEnvelopeEngine, RasterInterruptManager, SIDChiptuneTracker
from c64_layer3_storage import FastloaderManager, D64DiskImageExporter, RLERunLengthEncoder, TiledLargeMapChunker, HighScoreSaveManager, ModularAssemblerEngine, CRTCartridgeExporter
from c64_layer4_engine import C64Game, GameStateManager, BoundedScoreManager, LivesManager, Sprite, SpriteDataImporter, SpriteMultiplexerManager, EnemyAIManager, BulletPoolManager, ItemPickupEngine, HighScoreTable, HighScoreNameEntryScreen

def build_v32_game():
    game = C64Game("C64CompleteDemo", start_address=0x0801)
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 0

    state_mgr = GameStateManager(game.builder, state_zp_addr=0xFE)
    state_mgr.set_state(GameStateManager.STATE_TITLE)

    score_mgr = BoundedScoreManager(game.builder, score_zp_addr=0xFB)
    lives_mgr = LivesManager(game.builder, lives_zp_addr=0xFC)

    sid = SIDMaster(game.builder)
    sid.set_volume(15)
    sfx_engine = SFXEnvelopeEngine(game.builder)

    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    fastloader = FastloaderManager(game.builder)
    fastloader.install_fastloader()

    mplex = SpriteMultiplexerManager(game.builder, max_sprites=24)
    mplex.init_multiplexer()

    ai_mgr = EnemyAIManager(game.builder, mplex, chase_threshold=40)
    bullet_pool = BulletPoolManager(game.builder, max_bullets=16)
    bullet_pool.init_bullet_pool()

    item_engine = ItemPickupEngine(game.builder, max_items=16)
    item_engine.init_item_pool()

    hs_save_mgr = HighScoreSaveManager(game.builder, fastloader)
    hs_table = HighScoreTable(game.builder, hs_save_mgr)
    joy2 = JoystickPort2(game.builder)
    name_entry = HighScoreNameEntryScreen(game.builder, joy2)

    with game.main_loop():
        # Logica principale di aggiornamento a 50Hz...
        bullet_pool.update_bullets()
        ai_mgr.emit_ai_update_routine(player_x_reg=VIC2.SP0X, player_y_reg=VIC2.SP0Y)
        item_engine.check_player_item_pickups(player_x_reg=VIC2.SP0X, player_y_reg=VIC2.SP0Y, score_mgr=score_mgr, lives_mgr=lives_mgr)

    # Profilazione Cicli CPU 6502
    profile = CPU6502CycleProfiler.profile_program(game.builder)
    print(CPU6502CycleProfiler.format_profile_report(profile))

    # Esportazione Modulare Multi-Target
    assembler = Simple6502Assembler(game.builder)
    assembler.compile_to_prg("game-v32.prg")

    modular_engine = ModularAssemblerEngine(game.builder)
    modular_engine.export_all(base_name="game-v32", prg_filename="game-v32.prg")

if __name__ == "__main__":
    build_v32_game()
```
