import os
import struct
from enum import Enum, auto, IntEnum
from typing import List, Union, Optional, Dict, Tuple, Any

from c64_layer0_core import Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock, ProgramBuilder, Condition, BranchHelper, IfBlock, BasicStub, Simple6502Assembler, ACMEExporter, KickAssemblerExporter
from c64_layer1_hardware import MemoryMap, SystemVectors, VIC2, SID, CIA1, Kernal, JoystickPort2
from c64_layer2_subsystems import DoubleBufferManager, SmoothFineScrollingManager, ColorRAMAnimationManager, SIDMaster, SFXEnvelopeEngine, RasterInterruptManager, MIDINoteTable, MIDIFileConverter, SIDChiptuneTracker
from c64_layer3_storage import FastloaderManager, D64DiskImageExporter, RLERunLengthEncoder, RLEDecompressor6502, TiledMapConverter, TiledLargeMapChunker, MultiLevelMapStreamer, BaseAssemblerAdapter, InternalAssemblerAdapter, ACMEAssemblerAdapter, KickAssemblerAdapter, TMPAssemblerAdapter, CA65AssemblerAdapter, CRTCartridgeExporter, D64AssemblerAdapter, ModularAssemblerEngine

class GameStateManager:
    STATE_TITLE = 0
    STATE_PLAYING = 1
    STATE_GAMEOVER = 2

    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE     = 0xD800

    def __init__(self, builder: ProgramBuilder, state_zp_addr: int = 0xFE):
        self.builder = builder
        self.state_addr = Word(state_zp_addr)

    def set_state(self, state_val: int):
        self.builder.emit(CPU6502.LDA(state_val))
        self.builder.emit(CPU6502.STA(self.state_addr, AddressingMode.ZERO_PAGE))

    def check_state(self, expected_state: int) -> Condition:
        self.builder.emit(CPU6502.LDA(self.state_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", expected_state, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def draw_text(self, text: str, screen_offset: int, color: int = 1):
        for i, char in enumerate(text.upper()):
            ascii_val = ord(char)
            if 65 <= ascii_val <= 90:
                code = ascii_val - 64
            elif 48 <= ascii_val <= 57:
                code = ascii_val
            elif ascii_val == 32:
                code = 32
            elif ascii_val == 45:
                code = 45
            else:
                code = 32

            scr_pos = Word(self.DEFAULT_SCREEN_RAM + screen_offset + i)
            col_pos = Word(self.COLOR_RAM_BASE + screen_offset + i)
            self.builder.emit(CPU6502.LDA(code))
            self.builder.emit(CPU6502.STA(scr_pos, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(col_pos, AddressingMode.ABSOLUTE))



class BoundedScoreManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE     = 0xD800

    def __init__(self, builder: ProgramBuilder, score_zp_addr: int = 0xFB):
        self.builder = builder
        self.score_addr = Word(score_zp_addr)

    def init_score(self, screen_offset: int = 34, color: int = 1):
        self.builder.add_comment("--- Inizializzazione Punteggio BCD ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))

        for i in range(6):
            scr_pos = Word(self.DEFAULT_SCREEN_RAM + screen_offset + i)
            col_pos = Word(self.COLOR_RAM_BASE + screen_offset + i)
            self.builder.emit(CPU6502.LDA(0x30))
            self.builder.emit(CPU6502.STA(scr_pos, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(col_pos, AddressingMode.ABSOLUTE))

    def add_score_bcd(self, bcd_value: int, screen_offset: int = 34):
        self.builder.add_comment(f"--- Aggiunta Punteggio BCD: +{bcd_value:02X} ---")
        self.builder.emit(CPU6502.SED())
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.ADC(bcd_value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.CLD())

        scr_pos = Word(self.DEFAULT_SCREEN_RAM + screen_offset + 5)
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(scr_pos, AddressingMode.ABSOLUTE))



class LivesManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE     = 0xD800

    def __init__(self, builder: ProgramBuilder, lives_zp_addr: int = 0xFC):
        self.builder = builder
        self.lives_addr = Word(lives_zp_addr)

    def init_lives(self, initial_lives: int = 3, screen_offset: int = 0, color: int = 7):
        self.builder.add_comment(f"--- Inizializzazione Vite ({initial_lives}) ---")
        self.builder.emit(CPU6502.LDA(initial_lives))
        self.builder.emit(CPU6502.STA(self.lives_addr, AddressingMode.ZERO_PAGE))

        for i in range(initial_lives):
            scr_pos = Word(self.DEFAULT_SCREEN_RAM + screen_offset + i)
            col_pos = Word(self.COLOR_RAM_BASE + screen_offset + i)
            self.builder.emit(CPU6502.LDA(0x53))
            self.builder.emit(CPU6502.STA(scr_pos, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(col_pos, AddressingMode.ABSOLUTE))

    def decrement_lives(self, screen_offset: int = 0) -> Condition:
        self.builder.add_comment("--- Decremento Vita su Impatto ---")
        self.builder.emit(CPU6502.emit("DEC", self.lives_addr.value, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDX(self.lives_addr, AddressingMode.ZERO_PAGE))
        scr_pos_base = Word(self.DEFAULT_SCREEN_RAM + screen_offset)
        self.builder.emit(CPU6502.LDA(0x20))
        self.builder.emit(CPU6502.STA(scr_pos_base, AddressingMode.ABSOLUTE_X))

        self.builder.emit(CPU6502.LDA(self.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", 0x00, AddressingMode.IMMEDIATE))
        return Condition.EQUAL



class Sprite:
    def __init__(self, builder: ProgramBuilder, index: int):
        self.builder = builder
        self.index = index
        self.mask = 1 << index
        self.x_reg = getattr(VIC2, f"SP{index}X")
        self.y_reg = getattr(VIC2, f"SP{index}Y")
        self.color_reg = getattr(VIC2, f"SP{index}COL")

    def enable(self):
        self.builder.emit(CPU6502.LDA(VIC2.SPENA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("ORA", self.mask, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))

    def set_position(self, x: int, y: int):
        self.builder.emit(CPU6502.LDA(y & 0xFF))
        self.builder.emit(CPU6502.STA(self.y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(x & 0xFF))
        self.builder.emit(CPU6502.STA(self.x_reg, AddressingMode.ABSOLUTE))

        msb_bit = 1 << self.index
        self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
        if x > 255:
            self.builder.emit(CPU6502.emit("ORA", msb_bit, AddressingMode.IMMEDIATE))
        else:
            self.builder.emit(CPU6502.emit("AND", (~msb_bit) & 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.MSB_X, AddressingMode.ABSOLUTE))

    def set_color(self, color_code: int):
        self.builder.emit(CPU6502.LDA(color_code))
        self.builder.emit(CPU6502.STA(self.color_reg, AddressingMode.ABSOLUTE))



class SpriteDataImporter:
    SPRITE_POINTERS_BASE = Word(0x0400 + 0x03F8)

    @classmethod
    def set_sprite_pointer(cls, builder: ProgramBuilder, sprite_index: int, block_index: int):
        pointer_addr = Word(cls.SPRITE_POINTERS_BASE.value + sprite_index)
        builder.emit(CPU6502.LDA(block_index & 0xFF))
        builder.emit(CPU6502.STA(pointer_addr, AddressingMode.ABSOLUTE))


# ==============================================================================
# LAYER 4: COMPILATORE BINARIO & STUB BASIC AUTOSTART
# ==============================================================================


class TileType(IntEnum):
    EMPTY = 0
    SOLID = 1
    WATER = 2
    TRAP = 3



class TileCollisionDetector:
    """
    Rilevatore di Collisioni basato su Tilemap (Tile-based Collision Detection) per Commodore 64.
    Confronta la posizione X/Y dello Sprite del giocatore con i tipi di mattonella
    caricati in Screen RAM ($0400) o nella tabella attributi Tile.
    """
    def __init__(self, builder: ProgramBuilder, screen_ram_base: int = 0x0400):
        self.builder = builder
        self.screen_base = Word(screen_ram_base)

    def check_player_tile_collision(self, player_x_reg: Word, player_y_reg: Word) -> Tuple[Label, Label, Label]:
        """
        Calcola le coordinate colonna/riga (Col = (X-24)/8, Row = (Y-50)/8),
        legge la mattonella in Screen RAM e restituisce le etichette di salto
        per i vari tipi di terreno (Solid, Water, Trap).
        """
        self.builder.add_comment("--- Tile-based Collision Detection (Player vs Map Tile) ---")
        
        # Calcola colonna (X-24) / 8
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE)) # ZP_FD = Colonna (0-39)

        # Calcola riga (Y-50) / 8
        self.builder.emit(CPU6502.LDA(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(50, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FC, AddressingMode.ZERO_PAGE)) # ZP_FC = Riga (0-24)

        # Carica il carattere presente nella posizione dello schermo
        self.builder.emit(CPU6502.LDX(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.screen_base, AddressingMode.ABSOLUTE_X))

        lbl_solid = self.builder.generate_label("lbl_tile_solid")
        lbl_water = self.builder.generate_label("lbl_tile_water")
        lbl_trap  = self.builder.generate_label("lbl_tile_trap")

        # Confronto Tile Solido (es. #$A0 o #$01)
        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", lbl_solid.name, AddressingMode.ABSOLUTE))

        # Confronto Tile Acqua (es. #$02)
        self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", lbl_water.name, AddressingMode.ABSOLUTE))

        # Confronto Tile Trappola (es. #$03)
        self.builder.emit(CPU6502.emit("CMP", 0x03, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", lbl_trap.name, AddressingMode.ABSOLUTE))

        return lbl_solid, lbl_water, lbl_trap



# ==============================================================================
# LAYER 4 EXT: TILED LARGE MAP CHUNKER & MULTI-LEVEL MAP STREAMER (128x128 / 1KB CHUNKS)
# ==============================================================================



class VirtualSprite:
    """
    Rappresenta uno Sprite Virtuale gestito dal Multiplexer.
    Consente di definire decine di sprite (es. 16, 24, 32 nemici)
    superando il limite di 8 sprite simultanei del chip VIC-II.
    """
    def __init__(self, sprite_id: int, x: int = 160, y: int = 100, pointer: int = 13, color: int = 1):
        self.sprite_id = sprite_id
        self.x = x
        self.y = y
        self.pointer = pointer
        self.color = color



class SpriteMultiplexerManager:
    """
    Gestore dello Sprite Multiplexing (Multiplexer Hardware 6502) per VIC-II.
    Rinnova dinamicamente i registri hardware degli sprite ($D000-$D00F, $07F8-$07FF, $D027-$D02E)
    durante le interruzioni Raster IRQ al passaggio del raggio catodico,
    permettendo di visualizzare fino a 32 o 64 sprite sullo schermo.
    """
    VIRTUAL_SPRITE_TABLE_Y = 0xC100
    VIRTUAL_SPRITE_TABLE_X = 0xC120
    VIRTUAL_SPRITE_TABLE_PTR = 0xC140
    VIRTUAL_SPRITE_TABLE_COL = 0xC160

    def __init__(self, builder: ProgramBuilder, max_sprites: int = 24):
        self.builder = builder
        self.max_sprites = max_sprites
        self.virtual_sprites: List[VirtualSprite] = [
            VirtualSprite(i, x=40 + (i % 8) * 35, y=40 + (i // 8) * 45, pointer=13 + (i % 3), color=1 + (i % 7))
            for i in range(max_sprites)
        ]

    def init_multiplexer(self):
        """Inizializza le tabelle degli sprite virtuali in memoria RAM."""
        self.builder.add_comment("--- Inizializzazione Sprite Multiplexer (Max 24 Virtual Sprites) ---")
        for i, vs in enumerate(self.virtual_sprites):
            # Salva Y
            self.builder.emit(CPU6502.LDA(vs.y & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_Y + i), AddressingMode.ABSOLUTE))
            # Salva X
            self.builder.emit(CPU6502.LDA(vs.x & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_X + i), AddressingMode.ABSOLUTE))
            # Salva Pointer
            self.builder.emit(CPU6502.LDA(vs.pointer & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + i), AddressingMode.ABSOLUTE))
            # Salva Colore
            self.builder.emit(CPU6502.LDA(vs.color & 0x0F))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_COL + i), AddressingMode.ABSOLUTE))

    def emit_sort_routine(self):
        """Emette la routine 6502 di ordinamento (Sort) per Y-Coordinate degli sprite."""
        self.builder.add_comment("--- Routine 6502 Sprite Y-Sorting (Multiplexer Buffer Prep) ---")
        lbl_sort_loop = self.builder.generate_label("lbl_mplex_sort_loop")
        lbl_no_swap = self.builder.generate_label("lbl_mplex_no_swap")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(lbl_sort_loop)

        self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", Word(self.VIRTUAL_SPRITE_TABLE_Y + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BCC", lbl_no_swap.name, AddressingMode.ABSOLUTE))

        # Swap Y usando A e registro temporaneo Zero Page ($F8)
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_F8, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(MemoryMap.USER_ZP_F8, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_Y + 1), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(lbl_no_swap)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_sprites - 1, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_sort_loop.name, AddressingMode.ABSOLUTE))

    def emit_raster_split_irq(self, irq_line: int = 120):
        """Emette l'interruzione Raster IRQ di re-assegnazione dinamica dei registri VIC-II."""
        self.builder.add_comment(f"--- Raster IRQ Multiplexer Split at Line {irq_line} ---")
        # Abilita tutti gli 8 sprite hardware
        self.builder.emit(CPU6502.LDA(0xFF))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))

        # Assegna i registri hardware per il secondo blocco di 8 sprite virtuali
        for hw_idx in range(8):
            v_idx = 8 + hw_idx
            # Posizione Y
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0Y.value + hw_idx * 2), AddressingMode.ABSOLUTE))
            # Posizione X
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_X + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0X.value + hw_idx * 2), AddressingMode.ABSOLUTE))
            # Pointer Sprite
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(0x07F8 + hw_idx), AddressingMode.ABSOLUTE))
            # Colore Sprite
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_COL + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0COL.value + hw_idx), AddressingMode.ABSOLUTE))



class AIState(IntEnum):
    PATROL = 0
    CHASE  = 1
    ATTACK = 2



class EnemyAIManager:
    """
    Gestore dell'Intelligenza Artificiale dei Nemici (Enemy AI & Behavior States) sul Commodore 64.
    Gestisce macchine a stati per nemici multiplexati (PATROL, CHASE, ATTACK)
    calcolando la distanza dal giocatore ed aggiornando le coordinate (X,Y) in 6502.
    """
    VIRTUAL_SPRITE_STATE_TABLE = 0xC180

    def __init__(self, builder: ProgramBuilder, multiplexer: SpriteMultiplexerManager, chase_threshold: int = 40):
        self.builder = builder
        self.multiplexer = multiplexer
        self.chase_threshold = chase_threshold

    def emit_ai_update_routine(self, player_x_reg: Word, player_y_reg: Word):
        """
        Emette la routine 6502 per aggiornare l'IA di tutti i nemici virtuali multiplexati:
        1. Calcola la distanza Manhattana dal Giocatore (|EnemyX - PlayerX| + |EnemyY - PlayerY|).
        2. Transizione di stato: Se Distanza < ChaseThreshold -> CHASE/ATTACK, altrimenti PATROL.
        3. Aggiorna la posizione in base allo stato attivo.
        """
        self.builder.add_comment("--- Enemy AI & Behavior States Update (6502 Engine) ---")
        
        loop_label = self.builder.generate_label("lbl_ai_loop")
        chase_label = self.builder.generate_label("lbl_ai_chase")
        patrol_label = self.builder.generate_label("lbl_ai_patrol")
        end_ai_label = self.builder.generate_label("lbl_ai_end")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_label)

        # Calcola Distanza X: |EnemyX - PlayerX|
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        
        # Se negativo, inverte il segno
        neg_x_label = self.builder.generate_label("lbl_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_x_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_x_label)
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_F8, AddressingMode.ZERO_PAGE))

        # Confronto Soglia Inseguimento
        self.builder.emit(CPU6502.LDA(MemoryMap.USER_ZP_F8, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", self.chase_threshold, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCC", chase_label.name, AddressingMode.ABSOLUTE))

        # --- STATO PATROL (Pattugliamento Orizzontale) ---
        self.builder.add_label(patrol_label)
        self.builder.emit(CPU6502.LDA(AIState.PATROL.value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        
        # Oscillazione X
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("JMP", end_ai_label.name, AddressingMode.ABSOLUTE))

        # --- STATO CHASE / ATTACK (Inseguimento Giocatore) ---
        self.builder.add_label(chase_label)
        self.builder.emit(CPU6502.LDA(AIState.CHASE.value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        
        # Insegue Player X
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", player_x_reg, AddressingMode.ABSOLUTE))
        
        chase_dec_label = self.builder.generate_label("lbl_chase_dec")
        self.builder.emit(CPU6502.emit("BCS", chase_dec_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        skip_chase_inc = self.builder.generate_label("lbl_skip_chase_inc")
        self.builder.emit(CPU6502.emit("JMP", skip_chase_inc.name, AddressingMode.ABSOLUTE))
        
        self.builder.add_label(chase_dec_label)
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        
        self.builder.add_label(skip_chase_inc)

        self.builder.add_label(end_ai_label)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_label.name, AddressingMode.ABSOLUTE))



class BulletPoolManager:
    """
    Gestore del Pool di Proiettili (Bullet Pool Manager) in 6502 Assembly per C64.
    Gestisce un pool di proiettili dinamici (giocatore e nemici) in RAM ($C200-$C23F)
    con avanzamento automatico a 50Hz e rimozione fuori schermo.
    """
    BULLET_ACTIVE_TABLE = 0xC200
    BULLET_X_TABLE      = 0xC210
    BULLET_Y_TABLE      = 0xC220
    BULLET_DIR_TABLE    = 0xC230

    def __init__(self, builder: ProgramBuilder, max_bullets: int = 16):
        self.builder = builder
        self.max_bullets = max_bullets

    def init_bullet_pool(self):
        """Inizializza tutte le slot della pool come disattivate (0)."""
        self.builder.add_comment("--- Inizializzazione Bullet Pool Manager ($C200) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_bullets")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def spawn_bullet(self, x_pos_addr: Word, y_pos_addr: Word, is_enemy: bool = False):
        """Trova la prima slot libera e posiziona un nuovo proiettile."""
        self.builder.add_comment(f"--- Spawn Bullet ({'Enemy' if is_enemy else 'Player'}) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        find_lbl = self.builder.generate_label("lbl_find_free_bullet")
        found_lbl = self.builder.generate_label("lbl_bullet_found")
        end_lbl = self.builder.generate_label("lbl_spawn_end")

        self.builder.add_label(find_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", found_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", find_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("JMP", end_lbl.name, AddressingMode.ABSOLUTE))

        self.builder.add_label(found_lbl)
        bullet_type = 2 if is_enemy else 1
        self.builder.emit(CPU6502.LDA(bullet_type, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.emit(CPU6502.LDA(x_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_X_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.emit(CPU6502.LDA(y_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(end_lbl)

    def update_bullets(self):
        """Avanza le coordinate X/Y di tutti i proiettili attivi e rimuove quelli fuori schermo."""
        self.builder.add_comment("--- Frame Tick Bullet Pool Update (50Hz) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_update_bullets_loop")
        next_lbl = self.builder.generate_label("lbl_next_bullet")

        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", next_lbl.name, AddressingMode.ABSOLUTE))

        # Avanzamento proiettile verticale (verso l'alto per player, verso il basso per nemici)
        chk_enemy_lbl = self.builder.generate_label("lbl_chk_enemy_b")
        do_player_lbl = self.builder.generate_label("lbl_move_player_b")

        self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", chk_enemy_lbl.name, AddressingMode.ABSOLUTE))

        # Move Player Bullet UP (Y - 4)
        self.builder.add_label(do_player_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x04, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        # Boundary check Y < 50
        self.builder.emit(CPU6502.emit("CMP", 50, AddressingMode.IMMEDIATE))
        despawn_lbl = self.builder.generate_label("lbl_despawn_bullet")
        self.builder.emit(CPU6502.emit("BCC", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("JMP", next_lbl.name, AddressingMode.ABSOLUTE))

        # Move Enemy Bullet DOWN (Y + 3)
        self.builder.add_label(chk_enemy_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x03, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        # Boundary check Y > 240
        self.builder.emit(CPU6502.emit("CMP", 240, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("JMP", next_lbl.name, AddressingMode.ABSOLUTE))

        # Despawn Bullet
        self.builder.add_label(despawn_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))



class C64Game:
    def __init__(self, name: str = "C64Game", start_address: int = 0x0801):
        self.name = name
        self.builder = ProgramBuilder(start_address=start_address)

    def disable_interrupts(self):
        self.builder.emit(CPU6502.SEI())

    def enable_interrupts(self):
        self.builder.emit(CPU6502.CLI())

    @property
    def border_color(self): pass
    @border_color.setter
    def border_color(self, color_code: int):
        self.builder.emit(CPU6502.LDA(color_code))
        self.builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

    @property
    def background_color(self): pass
    @background_color.setter
    def background_color(self, color_code: int):
        self.builder.emit(CPU6502.LDA(color_code))
        self.builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))

    def main_loop(self):
        class MainLoopContext:
            def __init__(ctx_self, game_inst):
                ctx_self.game = game_inst
                ctx_self.loop_label = ctx_self.game.builder.generate_label("game_loop")

            def __enter__(ctx_self):
                ctx_self.game.builder.add_label(ctx_self.loop_label)
                return ctx_self

            def __exit__(ctx_self, exc_type, exc_val, exc_tb):
                ctx_self.game.builder.emit(
                    CPU6502.emit("JMP", ctx_self.loop_label.name, AddressingMode.ABSOLUTE)
                )

        return MainLoopContext(self)



class HighScoreNameEntryScreen:
    """
    Schermata Grafica per l'Inserimento delle Iniziali del Giocatore (High-Score Name Entry Screen).
    Gestisce la selezione tramite Joystick Port 2 (UP/DOWN per A-Z, LEFT/RIGHT per posizionamento, FIRE per confermare).
    Inserta il record nella tabella RAM () e salva sul dischetto .d64.
    """
    ENTRY_RAM_ADDR = 0xC440

    def __init__(self, builder: ProgramBuilder, joy2: JoystickPort2, active_slot_zp: int = 0xF3):
        self.builder = builder
        self.joy2 = joy2
        self.active_slot_zp = Word(active_slot_zp)

    def init_entry_screen(self, screen_ram: int = 0x0400):
        self.builder.add_comment("--- Inizializzazione Schermata High Score Name Entry ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x01))
        self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR + 0), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR + 1), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR + 2), AddressingMode.ABSOLUTE))

    def update_entry_controls(self, state_mgr: GameStateManager, save_mgr: Optional[Any] = None):
        self.builder.add_comment("--- Controlli Joystick Name Entry (UP/DOWN A-Z, FIRE Confirm) ---")
        
        self.builder.emit(CPU6502.LDX(self.active_slot_zp, AddressingMode.ZERO_PAGE))

        with IfBlock(self.builder, self.joy2.is_pressed_up()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 27, AddressingMode.IMMEDIATE))
            
            skip_wrap = self.builder.generate_label("lbl_skip_wrap_up")
            self.builder.emit(CPU6502.emit("BCC", skip_wrap.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(0x01))
            self.builder.add_label(skip_wrap)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_pressed_down()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 0, AddressingMode.IMMEDIATE))
            
            skip_wrap_dn = self.builder.generate_label("lbl_skip_wrap_dn")
            self.builder.emit(CPU6502.emit("BNE", skip_wrap_dn.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(26))
            self.builder.add_label(skip_wrap_dn)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_fire_pressed()):
            self.builder.add_comment("--- Confirmation & Floppy Save Trigger ---")
            if save_mgr:
                save_mgr.save_high_scores("HIGHSCORE.DAT")
            state_mgr.set_state(GameStateManager.STATE_TITLE)


class SpriteToTileCollisionMatrix:
    """
    Matrice di Collisione Sprite-to-Tile per Nemici Multiplexati su Commodore 64.
    Calcola in 6502 la posizione Griglia (Col = (X-24)/8) per tutti i 24 nemici,
    verificando la sovrapposizione con le mattonelle della Tilemap ($0400).
    """
    def __init__(self, builder: ProgramBuilder, multiplexer: SpriteMultiplexerManager, screen_ram_base: int = 0x0400):
        self.builder = builder
        self.multiplexer = multiplexer
        self.screen_base = Word(screen_ram_base)

    def emit_matrix_collision_check(self):
        self.builder.add_comment("--- Sprite-to-Tile Collision Matrix (24 Multiplexed Enemies vs Map) ---")
        
        loop_lbl = self.builder.generate_label("lbl_mplex_tile_col_loop")
        end_lbl = self.builder.generate_label("lbl_mplex_tile_col_end")
        solid_lbl = self.builder.generate_label("lbl_mplex_tile_solid")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)

        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDY(MemoryMap.USER_ZP_FD, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(self.screen_base, AddressingMode.ABSOLUTE_Y))

        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", solid_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("JMP", end_lbl.name, AddressingMode.ABSOLUTE))

        self.builder.add_label(solid_lbl)
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(end_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))


class ItemType(IntEnum):
    EMPTY  = 0
    GEM    = 1
    AMMO   = 2
    HEALTH = 3


class ItemPickupEngine:
    ITEM_ACTIVE_TABLE = 0xC300
    ITEM_X_TABLE      = 0xC310
    ITEM_Y_TABLE      = 0xC320
    ITEM_TYPE_TABLE   = 0xC330

    def __init__(self, builder: ProgramBuilder, max_items: int = 16):
        self.builder = builder
        self.max_items = max_items

    def init_item_pool(self):
        self.builder.add_comment("--- Inizializzazione Item Pickup Pool ($C300) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_items")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def check_player_item_pickups(self, player_x_reg: Word, player_y_reg: Word, score_mgr: BoundedScoreManager, lives_mgr: LivesManager):
        self.builder.add_comment("--- Check Pickup Objects (Player vs Items Pool) ---")
        loop_lbl = self.builder.generate_label("lbl_item_check_loop")
        next_lbl = self.builder.generate_label("lbl_item_next")
        pickup_lbl = self.builder.generate_label("lbl_item_pickup")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)

        self.builder.emit(CPU6502.LDA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", next_lbl.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(Word(self.ITEM_X_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_x = self.builder.generate_label("lbl_item_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_x.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_x)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_lbl.name, AddressingMode.ABSOLUTE))

        self.builder.emit(CPU6502.LDA(Word(self.ITEM_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_y = self.builder.generate_label("lbl_item_neg_y")
        self.builder.emit(CPU6502.emit("BCC", neg_y.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_y)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_lbl.name, AddressingMode.ABSOLUTE))

        self.builder.add_label(pickup_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        score_mgr.add_score_bcd(bcd_value=0x50, screen_offset=34)

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))


class HighScoreTable:
    HIGHSCORE_RAM_BASE = 0xC400

    def __init__(self, builder: ProgramBuilder):
        self.builder = builder

    def render_table(self, screen_offset: int = 40 * 16 + 8, color: int = 3):
        self.builder.add_comment("--- Render High Score Table on Screen RAM ($0400) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_render_hs_loop")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.HIGHSCORE_RAM_BASE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(0x0400 + screen_offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(color))
        self.builder.emit(CPU6502.STA(Word(0xD800 + screen_offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", 40, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))
