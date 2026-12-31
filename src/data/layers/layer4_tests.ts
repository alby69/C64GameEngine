import { RepoFile } from '../repoTypes';

export const LAYER4_AND_EXAMPLES_FILES: RepoFile[] = [
  // ================= PACKAGE ROOT =================
  {
    path: 'src/c64lib/__init__.py',
    language: 'python',
    group: 'layer0',
    layer: 0,
    description: 'Re-export unificato dei 5 layer architetturali di c64lib.',
    content: `"""c64lib — Libreria Python modulare a 5 layer per giochi Commodore 64 (MOS 6502)."""

from .core import (
    AddressingMode,
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    BasicStub,
    BranchHelper,
    Byte,
    CPU6502,
    CPU6502CycleProfiler,
    CodeBlock,
    Condition,
    DataBytes,
    GameAPI,
    IfBlock,
    Instruction,
    Label,
    Mini6502Emulator,
    ProgramBuilder,
    Simple6502Assembler,
    Word,
    parse_basic_sys_entry,
)
from .hardware import CIA1, CIA2, JoystickPort2, Kernal, MemoryMap, SID, SystemVectors, VIC2, ZeroPageAllocator
from .subsystems import (
    ColorRAMAnimationManager,
    DoubleBufferManager,
    MIDIFileConverter,
    MIDINoteTable,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SIDVoice,
    SmoothFineScrollingManager,
    Waveform,
)
from .storage import (
    ACMEAssemblerAdapter,
    ACMEExporter,
    BaseAssemblerAdapter,
    C64_PALETTE,
    CA65AssemblerAdapter,
    CRTCartridgeExporter,
    CharsetAssetImporter,
    D64AssemblerAdapter,
    D64DiskImageExporter,
    FastloaderManager,
    HighScoreSaveManager,
    InternalAssemblerAdapter,
    KickAssemblerAdapter,
    KickAssemblerExporter,
    ModularAssemblerEngine,
    MultiLevelMapStreamer,
    RLEDecompressor6502,
    RLERunLengthEncoder,
    SpriteAssetImporter,
    TMPAssemblerAdapter,
    TiledLargeMapChunker,
    TiledMapConverter,
    TileType,
    TilemapLevelImporter,
    rgb_to_c64_color,
)
from .engine import (
    AIState,
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    EnemyAIManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreTable,
    ItemPickupEngine,
    ItemType,
    LivesManager,
    Sprite,
    SpriteDataImporter,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TileCollisionDetector,
    VirtualSprite,
)

__version__ = "0.4.0"

__all__ = [
    "__version__",
    # Layer 0
    "Byte", "Word", "AddressingMode", "Instruction", "CPU6502",
    "Label", "DataBytes", "CodeBlock", "ProgramBuilder", "Condition", "BranchHelper", "IfBlock",
    "BasicStub", "Simple6502Assembler",
    "AssemblyAutoFormatter", "AssemblyLinterOptimizer", "CPU6502CycleProfiler",
    "Mini6502Emulator", "GameAPI", "parse_basic_sys_entry",
    # Layer 1
    "MemoryMap", "ZeroPageAllocator", "SystemVectors", "Kernal", "VIC2", "SID", "CIA1", "CIA2", "JoystickPort2",
    # Layer 2
    "DoubleBufferManager", "SmoothFineScrollingManager", "ColorRAMAnimationManager",
    "Waveform", "SIDMaster", "SIDVoice", "SFXEnvelopeEngine",
    "MIDINoteTable", "MIDIFileConverter", "SIDChiptuneTracker",
    "RasterInterruptManager", "RasterCycleProfiler",
    # Layer 3
    "RLERunLengthEncoder", "RLEDecompressor6502",
    "TileType", "TiledMapConverter", "TiledLargeMapChunker", "MultiLevelMapStreamer",
    "FastloaderManager", "D64DiskImageExporter", "HighScoreSaveManager",
    "C64_PALETTE", "rgb_to_c64_color", "SpriteAssetImporter", "CharsetAssetImporter", "TilemapLevelImporter",
    "BaseAssemblerAdapter", "InternalAssemblerAdapter",
    "ACMEExporter", "ACMEAssemblerAdapter", "KickAssemblerExporter", "KickAssemblerAdapter",
    "TMPAssemblerAdapter", "CA65AssemblerAdapter", "CRTCartridgeExporter", "D64AssemblerAdapter",
    "ModularAssemblerEngine",
    # Layer 4
    "GameStateManager", "BoundedScoreManager", "LivesManager",
    "Sprite", "SpriteDataImporter", "VirtualSprite", "SpriteMultiplexerManager",
    "TileCollisionDetector", "SpriteToTileCollisionMatrix",
    "AIState", "EnemyAIManager", "BulletPoolManager", "ItemType", "ItemPickupEngine",
    "HighScoreTable", "HighScoreNameEntryScreen", "C64Game",
]
`,
  },

  // ================= LAYER 4: GAMEPLAY ENGINE =================
  {
    path: 'src/c64lib/engine/__init__.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'Esportazioni pubbliche Layer 4: stati, sprite multiplexer, collisioni, IA, pool e C64Game.',
    content: `"""Layer 4 — Gameplay Engine ad alto livello per Commodore 64."""

from .state import BoundedScoreManager, GameStateManager, LivesManager
from .sprites import Sprite, SpriteDataImporter, SpriteMultiplexerManager, VirtualSprite
from .physics import SpriteToTileCollisionMatrix, TileCollisionDetector
from .entities import AIState, BulletPoolManager, EnemyAIManager, ItemPickupEngine, ItemType
from .highscore import HighScoreNameEntryScreen, HighScoreTable
from .game import C64Game

__all__ = [
    "GameStateManager",
    "BoundedScoreManager",
    "LivesManager",
    "Sprite",
    "SpriteDataImporter",
    "VirtualSprite",
    "SpriteMultiplexerManager",
    "TileCollisionDetector",
    "SpriteToTileCollisionMatrix",
    "AIState",
    "EnemyAIManager",
    "BulletPoolManager",
    "ItemType",
    "ItemPickupEngine",
    "HighScoreTable",
    "HighScoreNameEntryScreen",
    "C64Game",
]
`,
  },
  {
    path: 'src/c64lib/engine/state.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'GameStateManager (TITLE/PLAYING/GAMEOVER/NAME_ENTRY), BoundedScoreManager BCD e LivesManager.',
    content: `"""Gestione stati di gioco, punteggio BCD e vite residue."""

from ..core.cpu6502 import CPU6502
from ..core.ir import Condition, ProgramBuilder
from ..core.types import AddressingMode, Word


class GameStateManager:
    STATE_TITLE = 0
    STATE_PLAYING = 1
    STATE_GAMEOVER = 2
    STATE_NAME_ENTRY = 3

    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, state_zp_addr: int = 0xFE) -> None:
        self.builder = builder
        self.state_addr = Word(state_zp_addr)

    def set_state(self, state_val: int) -> None:
        self.builder.emit(CPU6502.LDA(state_val))
        self.builder.emit(CPU6502.STA(self.state_addr, AddressingMode.ZERO_PAGE))

    def check_state(self, expected_state: int) -> Condition:
        self.builder.emit(CPU6502.LDA(self.state_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", expected_state, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def draw_text(self, text: str, screen_offset: int, color: int = 1) -> None:
        for i, char in enumerate(text.upper()):
            ascii_val = ord(char)
            if 65 <= ascii_val <= 90:
                code = ascii_val - 64
            elif 48 <= ascii_val <= 57 or ascii_val in (32, 45):
                code = ascii_val
            else:
                code = 32
            self.builder.emit(CPU6502.LDA(code))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))


class BoundedScoreManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, score_zp_addr: int = 0xFB) -> None:
        self.builder = builder
        self.score_addr = Word(score_zp_addr)

    def init_score(self, screen_offset: int = 34, color: int = 1) -> None:
        self.builder.add_comment("--- Inizializzazione Punteggio BCD ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))
        for i in range(6):
            self.builder.emit(CPU6502.LDA(0x30))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))

    def add_score_bcd(self, bcd_value: int, screen_offset: int = 34) -> None:
        self.builder.add_comment(f"--- Aggiunta Punteggio BCD: +{bcd_value:02X} ---")
        self.builder.emit(CPU6502.SED())
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.ADC(bcd_value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.CLD())
        self.builder.emit(CPU6502.LDA(self.score_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + 5), AddressingMode.ABSOLUTE))


class LivesManager:
    DEFAULT_SCREEN_RAM = 0x0400
    COLOR_RAM_BASE = 0xD800

    def __init__(self, builder: ProgramBuilder, lives_zp_addr: int = 0xFC) -> None:
        self.builder = builder
        self.lives_addr = Word(lives_zp_addr)

    def init_lives(self, initial_lives: int = 3, screen_offset: int = 0, color: int = 7) -> None:
        self.builder.add_comment(f"--- Inizializzazione Vite ({initial_lives}) ---")
        self.builder.emit(CPU6502.LDA(initial_lives))
        self.builder.emit(CPU6502.STA(self.lives_addr, AddressingMode.ZERO_PAGE))
        for i in range(initial_lives):
            self.builder.emit(CPU6502.LDA(0x53))
            self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(color))
            self.builder.emit(CPU6502.STA(Word(self.COLOR_RAM_BASE + screen_offset + i), AddressingMode.ABSOLUTE))

    def decrement_lives(self, screen_offset: int = 0) -> Condition:
        self.builder.add_comment("--- Decremento Vita su Impatto ---")
        self.builder.emit(CPU6502.emit("DEC", self.lives_addr.value, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDX(self.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x20))
        self.builder.emit(CPU6502.STA(Word(self.DEFAULT_SCREEN_RAM + screen_offset), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(self.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", 0x00, AddressingMode.IMMEDIATE))
        return Condition.EQUAL
`,
  },
  {
    path: 'src/c64lib/engine/sprites.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'Sprite hardware, SpriteDataImporter e SpriteMultiplexerManager fino a 24 sprite virtuali.',
    content: `"""Gestione sprite hardware VIC-II e multiplexer raster IRQ per 24+ sprite virtuali."""

from typing import List

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.chips import VIC2
from ..hardware.memory import MemoryMap


class Sprite:
    def __init__(self, builder: ProgramBuilder, index: int) -> None:
        if not (0 <= index <= 7):
            raise ValueError(f"Indice sprite hardware non valido (0-7): {index}")
        self.builder = builder
        self.index = index
        self.mask = 1 << index
        self.x_reg = getattr(VIC2, f"SP{index}X")
        self.y_reg = getattr(VIC2, f"SP{index}Y")
        self.color_reg = getattr(VIC2, f"SP{index}COL")

    def enable(self) -> None:
        self.builder.emit(CPU6502.LDA(VIC2.SPENA, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("ORA", self.mask, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))

    def set_position(self, x: int, y: int) -> None:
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

    def set_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(self.color_reg, AddressingMode.ABSOLUTE))


class SpriteDataImporter:
    SPRITE_POINTERS_BASE = Word(0x0400 + 0x03F8)

    @classmethod
    def set_sprite_pointer(cls, builder: ProgramBuilder, sprite_index: int, block_index: int) -> None:
        pointer_addr = Word(cls.SPRITE_POINTERS_BASE.value + sprite_index)
        builder.emit(CPU6502.LDA(block_index & 0xFF))
        builder.emit(CPU6502.STA(pointer_addr, AddressingMode.ABSOLUTE))


class VirtualSprite:
    def __init__(
        self, sprite_id: int, x: int = 160, y: int = 100, pointer: int = 13, color: int = 1
    ) -> None:
        self.sprite_id = sprite_id
        self.x = x
        self.y = y
        self.pointer = pointer
        self.color = color


class SpriteMultiplexerManager:
    VIRTUAL_SPRITE_TABLE_Y = 0xC100
    VIRTUAL_SPRITE_TABLE_X = 0xC120
    VIRTUAL_SPRITE_TABLE_PTR = 0xC140
    VIRTUAL_SPRITE_TABLE_COL = 0xC160
    VIRTUAL_SPRITE_TABLE_MSB = 0xC1A0

    def __init__(self, builder: ProgramBuilder, max_sprites: int = 24) -> None:
        self.builder = builder
        self.max_sprites = max_sprites
        self.virtual_sprites: List[VirtualSprite] = [
            VirtualSprite(
                i,
                x=40 + (i % 8) * 35,
                y=40 + (i // 8) * 45,
                pointer=13 + (i % 3),
                color=1 + (i % 7),
            )
            for i in range(max_sprites)
        ]

    def init_multiplexer(self) -> None:
        self.builder.add_comment(f"--- Inizializzazione Sprite Multiplexer ({self.max_sprites} Virtual Sprites + MSB) ---")
        for i, vs in enumerate(self.virtual_sprites):
            self.builder.emit(CPU6502.LDA(vs.y & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_Y + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.x & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_X + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(0x01 if vs.x > 255 else 0x00))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_MSB + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.pointer & 0xFF))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + i), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(vs.color & 0x0F))
            self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_TABLE_COL + i), AddressingMode.ABSOLUTE))

    def _emit_swap_table(self, table_base: int) -> None:
        self.builder.emit(CPU6502.LDA(Word(table_base), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_SWAP, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(Word(table_base + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(table_base), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(MemoryMap.USER_ZP_TMP_SWAP, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.STA(Word(table_base + 1), AddressingMode.ABSOLUTE_X))

    def emit_sort_routine(self) -> None:
        self.builder.add_comment("--- Routine 6502 Sprite Y-Sorting (Y, X, MSB, PTR, COL) ---")
        lbl_sort = self.builder.generate_label("lbl_mplex_sort_loop")
        lbl_skip = self.builder.generate_label("lbl_mplex_no_swap")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(lbl_sort)
        self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", Word(self.VIRTUAL_SPRITE_TABLE_Y + 1), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BCC", lbl_skip.name, AddressingMode.ABSOLUTE))

        for table in (
            self.VIRTUAL_SPRITE_TABLE_Y,
            self.VIRTUAL_SPRITE_TABLE_X,
            self.VIRTUAL_SPRITE_TABLE_MSB,
            self.VIRTUAL_SPRITE_TABLE_PTR,
            self.VIRTUAL_SPRITE_TABLE_COL,
        ):
            self._emit_swap_table(table)

        self.builder.add_label(lbl_skip)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_sprites - 1, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", lbl_sort.name, AddressingMode.ABSOLUTE))

    def emit_raster_split_irq(self, irq_line: int = 120) -> None:
        self.builder.add_comment(f"--- Raster IRQ Multiplexer Split at Line {irq_line} (+$D010 MSB) ---")
        self.builder.emit(CPU6502.LDA(0xFF))
        self.builder.emit(CPU6502.STA(VIC2.SPENA, AddressingMode.ABSOLUTE))
        for hw_idx in range(8):
            v_idx = 8 + hw_idx
            mask = 1 << hw_idx
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_Y + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0Y.value + hw_idx * 2), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_X + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0X.value + hw_idx * 2), AddressingMode.ABSOLUTE))

            lbl_clr = self.builder.generate_label(f"lbl_mplex_msb_clr_{hw_idx}")
            lbl_done = self.builder.generate_label(f"lbl_mplex_msb_ok_{hw_idx}")
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_MSB + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("BEQ", lbl_clr.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("ORA", mask, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.JMP(lbl_done.name))
            self.builder.add_label(lbl_clr)
            self.builder.emit(CPU6502.LDA(VIC2.MSB_X, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("AND", (~mask) & 0xFF, AddressingMode.IMMEDIATE))
            self.builder.add_label(lbl_done)
            self.builder.emit(CPU6502.STA(VIC2.MSB_X, AddressingMode.ABSOLUTE))

            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_PTR + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(0x07F8 + hw_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(Word(self.VIRTUAL_SPRITE_TABLE_COL + v_idx), AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.STA(Word(VIC2.SP0COL.value + hw_idx), AddressingMode.ABSOLUTE))
`,
  },
  {
    path: 'src/c64lib/engine/physics.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'TileCollisionDetector e SpriteToTileCollisionMatrix con calcolo 2D esatto (row * 40 + col).',
    content: `"""Rilevamento collisioni 2D su mattonelle Screen RAM ($0400) via row * 40 + col."""

from typing import Tuple

from ..core.cpu6502 import CPU6502
from ..core.ir import Label, ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap
from .sprites import SpriteMultiplexerManager


def _emit_screen_ptr_calc(
    builder: ProgramBuilder, col_zp: Word, row_zp: Word, screen_base: Word
) -> None:
    """Calcola screen_base + row * 40 + col (via (row * 5) * 8) e legge la tile in A."""
    ptr_lo = MemoryMap.USER_ZP_TMP_COL_LO
    ptr_hi = MemoryMap.USER_ZP_TMP_COL_HI

    # Clamp row <= 24: row * 5 <= 120 (sta in 8 bit), poi shift << 3 in 16 bit -> row * 40
    builder.emit(CPU6502.LDA(row_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    builder.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.ADC(row_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(0x00))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    for _ in range(3):
        builder.emit(CPU6502.emit("ASL", ptr_lo.value, AddressingMode.ZERO_PAGE))
        builder.emit(CPU6502.emit("ROL", ptr_hi.value, AddressingMode.ZERO_PAGE))

    # Somma colonna
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.LDA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(col_zp, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(ptr_hi, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(0x00, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    # Somma base Screen RAM (16-bit)
    builder.emit(CPU6502.CLC())
    builder.emit(CPU6502.LDA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(screen_base.lsb.value, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_lo, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.LDA(ptr_hi, AddressingMode.ZERO_PAGE))
    builder.emit(CPU6502.ADC(screen_base.msb.value, AddressingMode.IMMEDIATE))
    builder.emit(CPU6502.STA(ptr_hi, AddressingMode.ZERO_PAGE))

    # Lettura indiretta della cella (row, col)
    builder.emit(CPU6502.LDY(0x00))
    builder.emit(CPU6502.LDA(ptr_lo.value, AddressingMode.INDIRECT_Y))


class TileCollisionDetector:
    def __init__(self, builder: ProgramBuilder, screen_ram_base: int = 0x0400) -> None:
        self.builder = builder
        self.screen_base = Word(screen_ram_base)

    def check_player_tile_collision(
        self, player_x_reg: Word, player_y_reg: Word
    ) -> Tuple[Label, Label, Label]:
        self.builder.add_comment("--- Tile-based 2D Collision Detection (row * 40 + col) ---")
        self.builder.emit(CPU6502.LDA(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_X, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDA(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(50, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_Y, AddressingMode.ZERO_PAGE))

        _emit_screen_ptr_calc(
            self.builder,
            MemoryMap.USER_ZP_TMP_COL_X,
            MemoryMap.USER_ZP_TMP_COL_Y,
            self.screen_base,
        )

        lbl_solid = self.builder.generate_label("lbl_tile_solid")
        lbl_water = self.builder.generate_label("lbl_tile_water")
        lbl_trap = self.builder.generate_label("lbl_tile_trap")

        for val, lbl in ((0x01, lbl_solid), (0x02, lbl_water), (0x03, lbl_trap)):
            self.builder.emit(CPU6502.emit("CMP", val, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BEQ", lbl.name, AddressingMode.ABSOLUTE))

        return lbl_solid, lbl_water, lbl_trap


class SpriteToTileCollisionMatrix:
    def __init__(
        self,
        builder: ProgramBuilder,
        multiplexer: SpriteMultiplexerManager,
        screen_ram_base: int = 0x0400,
    ) -> None:
        self.builder = builder
        self.multiplexer = multiplexer
        self.screen_base = Word(screen_ram_base)

    def emit_matrix_collision_check(self) -> None:
        self.builder.add_comment("--- Sprite-to-Tile 2D Collision Matrix (24 Enemies vs row*40+col) ---")
        loop_lbl = self.builder.generate_label("lbl_mplex_tile_col_loop")
        end_lbl = self.builder.generate_label("lbl_mplex_tile_col_end")
        solid_lbl = self.builder.generate_label("lbl_mplex_tile_solid")
        cont_lbl = self.builder.generate_label("lbl_mplex_tile_cont")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)

        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(24, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_X, AddressingMode.ZERO_PAGE))

        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(50, AddressingMode.IMMEDIATE))
        for _ in range(3):
            self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_COL_Y, AddressingMode.ZERO_PAGE))

        _emit_screen_ptr_calc(
            self.builder,
            MemoryMap.USER_ZP_TMP_COL_X,
            MemoryMap.USER_ZP_TMP_COL_Y,
            self.screen_base,
        )

        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", solid_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(end_lbl.name))

        self.builder.add_label(solid_lbl)
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(end_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", cont_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_lbl.name))
        self.builder.add_label(cont_lbl)
`,
  },
  {
    path: 'src/c64lib/engine/entities.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'EnemyAIManager (Manhattan X+Y), BulletPoolManager (con collisione nemici) e ItemPickupEngine (HEALTH/GEM).',
    content: `"""Intelligenza artificiale nemici, pool proiettili ($C200) e oggetti collezionabili ($C300)."""

from enum import IntEnum
from typing import Any, Optional

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap
from .sprites import SpriteMultiplexerManager
from .state import BoundedScoreManager, LivesManager


class AIState(IntEnum):
    PATROL = 0
    CHASE = 1
    ATTACK = 2


class EnemyAIManager:
    VIRTUAL_SPRITE_STATE_TABLE = 0xC180

    def __init__(
        self,
        builder: ProgramBuilder,
        multiplexer: SpriteMultiplexerManager,
        chase_threshold: int = 40,
    ) -> None:
        self.builder = builder
        self.multiplexer = multiplexer
        self.chase_threshold = chase_threshold

    def emit_ai_update_routine(self, player_x_reg: Word, player_y_reg: Word) -> None:
        self.builder.add_comment("--- Enemy AI & Behavior States Update (Manhattan |dx|+|dy|) ---")
        loop_label = self.builder.generate_label("lbl_ai_loop")
        chase_label = self.builder.generate_label("lbl_ai_chase")
        patrol_label = self.builder.generate_label("lbl_ai_patrol")
        end_ai_label = self.builder.generate_label("lbl_ai_end")
        cont_ai_label = self.builder.generate_label("lbl_ai_done")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_label)

        # |dx| -> USER_ZP_TMP_AI
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_x = self.builder.generate_label("lbl_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_x.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_x)
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_AI, AddressingMode.ZERO_PAGE))

        # |dy| + |dx| (distanza Manhattan con controllo overflow -> PATROL)
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_y = self.builder.generate_label("lbl_neg_y")
        self.builder.emit(CPU6502.emit("BCC", neg_y.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_y)

        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(MemoryMap.USER_ZP_TMP_AI, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BCS", patrol_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", self.chase_threshold, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", patrol_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(chase_label.name))

        # PATROL
        self.builder.add_label(patrol_label)
        self.builder.emit(CPU6502.LDA(AIState.PATROL.value))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.JMP(end_ai_label.name))

        # CHASE (su X e Y)
        self.builder.add_label(chase_label)
        self.builder.emit(CPU6502.LDA(AIState.CHASE.value))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        for table, player_reg, tag in (
            (SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X, player_x_reg, "x"),
            (SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y, player_y_reg, "y"),
        ):
            self.builder.emit(CPU6502.LDA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.emit("CMP", player_reg, AddressingMode.ABSOLUTE))
            chase_dec = self.builder.generate_label(f"lbl_chase_dec_{tag}")
            skip_inc = self.builder.generate_label(f"lbl_skip_chase_{tag}")
            self.builder.emit(CPU6502.emit("BCS", chase_dec.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.STA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.JMP(skip_inc.name))

            self.builder.add_label(chase_dec)
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.STA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.add_label(skip_inc)

        self.builder.add_label(end_ai_label)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", cont_ai_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_label.name))
        self.builder.add_label(cont_ai_label)


class BulletPoolManager:
    BULLET_ACTIVE_TABLE = 0xC200
    BULLET_X_TABLE = 0xC210
    BULLET_Y_TABLE = 0xC220
    BULLET_DIR_TABLE = 0xC230

    def __init__(self, builder: ProgramBuilder, max_bullets: int = 16) -> None:
        self.builder = builder
        self.max_bullets = max_bullets

    def init_bullet_pool(self) -> None:
        self.builder.add_comment("--- Inizializzazione Bullet Pool ($C200) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_bullets")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def spawn_bullet(self, x_pos_addr: Word, y_pos_addr: Word, is_enemy: bool = False) -> None:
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
        self.builder.emit(CPU6502.JMP(end_lbl.name))

        self.builder.add_label(found_lbl)
        self.builder.emit(CPU6502.LDA(2 if is_enemy else 1))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(x_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_X_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(y_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.add_label(end_lbl)

    def update_bullets(self) -> None:
        self.builder.add_comment("--- Update Bullet Pool (50Hz) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_update_bullets_loop")
        next_lbl = self.builder.generate_label("lbl_next_bullet")
        chk_enemy_lbl = self.builder.generate_label("lbl_chk_enemy_b")
        despawn_lbl = self.builder.generate_label("lbl_despawn_bullet")

        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", next_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", chk_enemy_lbl.name, AddressingMode.ABSOLUTE))

        # Player bullet UP
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x04, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 50, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCC", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        # Enemy bullet DOWN
        self.builder.add_label(chk_enemy_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x03, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 240, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        self.builder.add_label(despawn_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def check_bullet_enemy_collisions(
        self,
        multiplexer: SpriteMultiplexerManager,
        score_mgr: BoundedScoreManager,
        sfx_engine: Optional[Any] = None,
    ) -> None:
        """Verifica collisioni tra proiettili giocatore (X) e nemici multiplexer (Y)."""
        self.builder.add_comment("--- Bullet-to-Enemy Collision Check (Score BCD + SFX) ---")
        b_loop = self.builder.generate_label("lbl_bcol_bullet_loop")
        e_loop = self.builder.generate_label("lbl_bcol_enemy_loop")
        next_e = self.builder.generate_label("lbl_bcol_next_enemy")
        next_b = self.builder.generate_label("lbl_bcol_next_bullet")
        done_lbl = self.builder.generate_label("lbl_bcol_done")
        hit_ok = self.builder.generate_label("lbl_bcol_hit")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(b_loop)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        skip_b = self.builder.generate_label("lbl_bcol_skip_b")
        self.builder.emit(CPU6502.emit("BEQ", skip_b.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_b.name))
        self.builder.add_label(skip_b)

        self.builder.emit(CPU6502.LDY(0x00))
        self.builder.add_label(e_loop)

        # |ex - bx| < 12
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(Word(self.BULLET_X_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_bx = self.builder.generate_label("lbl_bcol_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_bx.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_bx)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_e.name, AddressingMode.ABSOLUTE))

        # |ey - by| < 12
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_by = self.builder.generate_label("lbl_bcol_neg_y")
        self.builder.emit(CPU6502.emit("BCC", neg_by.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_by)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCC", hit_ok.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_e.name))

        # Impatto confermato: rimuovi proiettile e nemico, +25 BCD, SFX esplosione
        self.builder.add_label(hit_ok)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_Y))
        score_mgr.add_score_bcd(bcd_value=0x25, screen_offset=34)
        if sfx_engine is not None:
            sfx_engine.trigger_explosion_sfx()
        self.builder.emit(CPU6502.JMP(next_b.name))

        self.builder.add_label(next_e)
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPY", multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        e_cont = self.builder.generate_label("lbl_bcol_e_cont")
        self.builder.emit(CPU6502.emit("BEQ", e_cont.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(e_loop.name))
        self.builder.add_label(e_cont)

        self.builder.add_label(next_b)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", done_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(b_loop.name))
        self.builder.add_label(done_lbl)


class ItemType(IntEnum):
    EMPTY = 0
    GEM = 1
    AMMO = 2
    HEALTH = 3


class ItemPickupEngine:
    ITEM_ACTIVE_TABLE = 0xC300
    ITEM_X_TABLE = 0xC310
    ITEM_Y_TABLE = 0xC320
    ITEM_TYPE_TABLE = 0xC330

    def __init__(self, builder: ProgramBuilder, max_items: int = 16) -> None:
        self.builder = builder
        self.max_items = max_items

    def init_item_pool(self) -> None:
        self.builder.add_comment("--- Inizializzazione Item Pickup Pool ($C300) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_items")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def check_player_item_pickups(
        self,
        player_x_reg: Word,
        player_y_reg: Word,
        score_mgr: BoundedScoreManager,
        lives_mgr: LivesManager,
    ) -> None:
        self.builder.add_comment("--- Check Pickup Objects (GEM -> Score, HEALTH -> +1 Vita) ---")
        loop_lbl = self.builder.generate_label("lbl_item_check_loop")
        next_lbl = self.builder.generate_label("lbl_item_next")
        health_lbl = self.builder.generate_label("lbl_item_health")
        done_lbl = self.builder.generate_label("lbl_item_done")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        active_ok = self.builder.generate_label("lbl_item_active")
        self.builder.emit(CPU6502.emit("BNE", active_ok.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))
        self.builder.add_label(active_ok)

        for table, player_reg, tag in (
            (self.ITEM_X_TABLE, player_x_reg, "x"),
            (self.ITEM_Y_TABLE, player_y_reg, "y"),
        ):
            neg_lbl = self.builder.generate_label(f"lbl_item_neg_{tag}")
            in_range = self.builder.generate_label(f"lbl_item_ok_{tag}")
            self.builder.emit(CPU6502.LDA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(player_reg, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BCC", neg_lbl.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.add_label(neg_lbl)
            self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BCC", in_range.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.JMP(next_lbl.name))
            self.builder.add_label(in_range)

        # Disattiva oggetto raccolto e gestisci tipo
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(Word(self.ITEM_TYPE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", ItemType.HEALTH.value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", health_lbl.name, AddressingMode.ABSOLUTE))

        score_mgr.add_score_bcd(bcd_value=0x50, screen_offset=34)
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        # Ripristino vita (max 5) e aggiornamento icona su Screen RAM
        self.builder.add_label(health_lbl)
        self.builder.emit(CPU6502.LDA(lives_mgr.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", 0x05, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("TAY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(0x53))
        self.builder.emit(CPU6502.STA(Word(lives_mgr.DEFAULT_SCREEN_RAM), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.LDA(0x07))
        self.builder.emit(CPU6502.STA(Word(lives_mgr.COLOR_RAM_BASE), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.emit("INC", lives_mgr.lives_addr.value, AddressingMode.ZERO_PAGE))

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", done_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_lbl.name))
        self.builder.add_label(done_lbl)
`,
  },
  {
    path: 'src/c64lib/engine/highscore.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'HighScoreTable (ScreenCode/BCD) e HighScoreNameEntryScreen con controlli UP/DOWN/LEFT/RIGHT/FIRE.',
    content: `"""Classifica Top 5 High Score (ScreenCode + BCD) e inserimento iniziali A-Z via Joystick Port 2."""

from typing import Any, Optional

from ..core.cpu6502 import CPU6502
from ..core.ir import IfBlock, ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.input import JoystickPort2
from .state import GameStateManager


class HighScoreTable:
    HIGHSCORE_RAM_BASE = 0xC400
    ENTRY_STRIDE = 8
    MAX_ENTRIES = 5

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def _emit_store_char(self, addr: int, color: int) -> None:
        self.builder.emit(CPU6502.STA(Word(0x0400 + addr), AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.LDA(color))
        self.builder.emit(CPU6502.STA(Word(0xD800 + addr), AddressingMode.ABSOLUTE))

    def render_table(self, screen_offset: int = 40 * 16 + 8, color: int = 3) -> None:
        self.builder.add_comment("--- Render High Score Table (ScreenCode + BCD 6 cifre) ---")
        for row in range(self.MAX_ENTRIES):
            src_base = self.HIGHSCORE_RAM_BASE + row * self.ENTRY_STRIDE
            dst_base = screen_offset + row * 40

            # 3 iniziali ASCII -> ScreenCode (A-Z: $41-$5A -> $01-$1A)
            for col in range(3):
                lbl_keep = self.builder.generate_label(f"lbl_hs_chr_{row}_{col}")
                self.builder.emit(CPU6502.LDA(Word(src_base + col), AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("CMP", 0x41, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("BCC", lbl_keep.name, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("CMP", 0x5B, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("BCS", lbl_keep.name, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.SEC())
                self.builder.emit(CPU6502.SBC(0x40, AddressingMode.IMMEDIATE))
                self.builder.add_label(lbl_keep)
                self._emit_store_char(dst_base + col, color)

            # Spazio separatore
            self.builder.emit(CPU6502.LDA(0x20))
            self._emit_store_char(dst_base + 3, color)

            # 3 byte BCD -> 6 cifre decimali ($30-$39)
            for b_idx in range(3):
                score_addr = Word(src_base + 3 + b_idx)
                col_base = dst_base + 4 + b_idx * 2
                # Nibble alto
                self.builder.emit(CPU6502.LDA(score_addr, AddressingMode.ABSOLUTE))
                for _ in range(4):
                    self.builder.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
                self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
                self._emit_store_char(col_base, color)
                # Nibble basso
                self.builder.emit(CPU6502.LDA(score_addr, AddressingMode.ABSOLUTE))
                self.builder.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
                self.builder.emit(CPU6502.emit("ORA", 0x30, AddressingMode.IMMEDIATE))
                self._emit_store_char(col_base + 1, color)


class HighScoreNameEntryScreen:
    ENTRY_RAM_ADDR = 0xC440

    def __init__(
        self, builder: ProgramBuilder, joy2: JoystickPort2, active_slot_zp: int = 0xF3
    ) -> None:
        self.builder = builder
        self.joy2 = joy2
        self.active_slot_zp = Word(active_slot_zp)

    def init_entry_screen(self, screen_ram: int = 0x0400) -> None:
        self.builder.add_comment("--- Inizializzazione Schermata High Score Name Entry ---")
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.LDA(0x01))
        for offset in range(3):
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR + offset), AddressingMode.ABSOLUTE))

    def update_entry_controls(
        self, state_mgr: GameStateManager, save_mgr: Optional[Any] = None
    ) -> None:
        self.builder.add_comment("--- Controlli Joystick Name Entry (LEFT/RIGHT Slot 0..2, UP/DOWN A-Z, FIRE) ---")

        # Selezione slot attivo 0..2
        with IfBlock(self.builder, self.joy2.is_pressed_left()):
            self.builder.emit(CPU6502.LDA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.emit("CMP", 0x00, AddressingMode.IMMEDIATE))
            skip_left = self.builder.generate_label("lbl_skip_slot_left")
            self.builder.emit(CPU6502.emit("BEQ", skip_left.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("DEC", self.active_slot_zp.value, AddressingMode.ZERO_PAGE))
            self.builder.add_label(skip_left)

        with IfBlock(self.builder, self.joy2.is_pressed_right()):
            self.builder.emit(CPU6502.LDA(self.active_slot_zp, AddressingMode.ZERO_PAGE))
            self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
            skip_right = self.builder.generate_label("lbl_skip_slot_right")
            self.builder.emit(CPU6502.emit("BCS", skip_right.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("INC", self.active_slot_zp.value, AddressingMode.ZERO_PAGE))
            self.builder.add_label(skip_right)

        self.builder.emit(CPU6502.LDX(self.active_slot_zp, AddressingMode.ZERO_PAGE))

        with IfBlock(self.builder, self.joy2.is_pressed_up()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 27, AddressingMode.IMMEDIATE))
            skip_up = self.builder.generate_label("lbl_skip_wrap_up")
            self.builder.emit(CPU6502.emit("BCC", skip_up.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(0x01))
            self.builder.add_label(skip_up)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_pressed_down()):
            self.builder.emit(CPU6502.LDA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("CMP", 0, AddressingMode.IMMEDIATE))
            skip_dn = self.builder.generate_label("lbl_skip_wrap_dn")
            self.builder.emit(CPU6502.emit("BNE", skip_dn.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.LDA(26))
            self.builder.add_label(skip_dn)
            self.builder.emit(CPU6502.STA(Word(self.ENTRY_RAM_ADDR), AddressingMode.ABSOLUTE_X))

        with IfBlock(self.builder, self.joy2.is_fire_pressed()):
            self.builder.add_comment("--- Confirmation & Floppy Save Trigger ---")
            if save_mgr:
                save_mgr.save_high_scores("HIGHSCORE.DAT")
            state_mgr.set_state(GameStateManager.STATE_TITLE)
`,
  },
  {
    path: 'src/c64lib/engine/game.py',
    language: 'python',
    group: 'layer4',
    layer: 4,
    description: 'Wrapper C64Game con context manager main_loop(), colori bordo/sfondo e controllo interrupt.',
    content: `"""Classe principale ad alto livello C64Game."""

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode
from ..hardware.chips import VIC2


class C64Game:
    def __init__(self, name: str = "C64Game", start_address: int = 0x0801) -> None:
        self.name = name
        self.builder = ProgramBuilder(start_address=start_address)

    def disable_interrupts(self) -> None:
        self.builder.emit(CPU6502.SEI())

    def enable_interrupts(self) -> None:
        self.builder.emit(CPU6502.CLI())

    @property
    def border_color(self):
        return None

    @border_color.setter
    def border_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

    @property
    def background_color(self):
        return None

    @background_color.setter
    def background_color(self, color_code: int) -> None:
        self.builder.emit(CPU6502.LDA(color_code & 0x0F))
        self.builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))

    def main_loop(self):
        game_inst = self

        class _MainLoopContext:
            def __init__(self) -> None:
                self.loop_label = game_inst.builder.generate_label("game_loop")

            def __enter__(self):
                game_inst.builder.add_label(self.loop_label)
                return self

            def __exit__(self, exc_type, exc_val, exc_tb) -> None:
                game_inst.builder.emit(CPU6502.JMP(self.loop_label.name))

        return _MainLoopContext()
`,
  },

  // ================= EXAMPLES =================
  {
    path: 'examples/01_hello_border.py',
    language: 'python',
    group: 'examples',
    description: 'Esempio minimale Layer 0 + Layer 1: imposta colori VIC-II e compila in dist/hello.prg.',
    content: `"""Esempio Layer 0-1: cambio colore bordo/sfondo e compilazione PRG."""

from c64lib import CPU6502, ProgramBuilder, Simple6502Assembler, VIC2
from c64lib.core.types import AddressingMode


def build() -> None:
    builder = ProgramBuilder(start_address=0x0801)
    builder.emit(CPU6502.SEI())
    builder.emit(CPU6502.LDA(0x00))
    builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
    builder.emit(CPU6502.LDA(0x06))
    builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))
    loop = builder.generate_label("halt")
    builder.add_label(loop)
    builder.emit(CPU6502.JMP(loop.name))

    asm_path, prg_path = Simple6502Assembler(builder).compile_to_prg("dist/hello.prg")
    print(f"Generati: {asm_path} e {prg_path}")


if __name__ == "__main__":
    build()
`,
  },
  {
    path: 'examples/02_raster_audio.py',
    language: 'python',
    group: 'examples',
    layer: 2,
    description: 'Esempio Layer 2: Raster IRQ sincronizzato a 50Hz con tracker SID voci 2 e 3.',
    content: `"""Esempio Layer 2: Raster Interrupt + Chiptune Tracker SID."""

from c64lib import (
    C64Game,
    RasterInterruptManager,
    SIDChiptuneTracker,
    SIDMaster,
    Simple6502Assembler,
)


def build() -> None:
    game = C64Game("RasterAudioDemo")
    sid = SIDMaster(game.builder)
    sid.set_volume(15)

    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")
    tracker.load_track(3, "C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    with game.main_loop():
        pass

    _, prg_path = Simple6502Assembler(game.builder).compile_to_prg("dist/raster_audio.prg")
    print(f"Generato: {prg_path}")


if __name__ == "__main__":
    build()
`,
  },
  {
    path: 'examples/03_rle_d64_export.py',
    language: 'python',
    group: 'examples',
    layer: 3,
    description: 'Esempio Layer 3: chunking mappa Tiled 128x128, compressione RLE ed export .d64.',
    content: `"""Esempio Layer 3: Tiled 128x128 -> RLE -> Immagine Floppy .d64."""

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
`,
  },
  {
    path: 'examples/04_full_game_v32.py',
    language: 'python',
    group: 'examples',
    layer: 4,
    description: 'Demo completa integrata (refactoring pulito di main_game_v32.py senza path hardcoded).',
    content: `"""Demo completa c64lib v32 su tutti i 5 layer architetturali."""

from pathlib import Path

from c64lib import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    CPU6502,
    CPU6502CycleProfiler,
    CRTCartridgeExporter,
    D64DiskImageExporter,
    DoubleBufferManager,
    EnemyAIManager,
    FastloaderManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreSaveManager,
    HighScoreTable,
    IfBlock,
    ItemPickupEngine,
    JoystickPort2,
    LivesManager,
    ModularAssemblerEngine,
    RLERunLengthEncoder,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    Simple6502Assembler,
    SmoothFineScrollingManager,
    Sprite,
    SpriteDataImporter,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TiledLargeMapChunker,
    ColorRAMAnimationManager,
    VIC2,
)
from c64lib.core.types import AddressingMode
from c64lib.core.ir import Condition


def build_v32_modular_demo(output_dir: str = "dist") -> None:
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    game = C64Game("HighScoreNameEntryDemo")
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 0

    state_mgr = GameStateManager(game.builder, state_zp_addr=0xFE)
    state_mgr.set_state(GameStateManager.STATE_TITLE)
    state_mgr.draw_text("PRESS FIRE TO START", screen_offset=40 * 10 + 10, color=7)
    state_mgr.draw_text("TOP 5 HIGH SCORES", screen_offset=40 * 14 + 11, color=3)

    score_mgr = BoundedScoreManager(game.builder, score_zp_addr=0xFB)
    lives_mgr = LivesManager(game.builder, lives_zp_addr=0xFC)

    fastloader = FastloaderManager(game.builder)
    save_mgr = HighScoreSaveManager(game.builder, fastloader)
    save_mgr.load_high_scores("HIGHSCORE.DAT")

    highscore_table = HighScoreTable(game.builder)
    highscore_table.render_table(screen_offset=40 * 16 + 8, color=3)

    joy2 = JoystickPort2(game.builder)
    name_entry = HighScoreNameEntryScreen(game.builder, joy2, active_slot_zp=0xF3)
    name_entry.init_entry_screen(screen_ram=0x0400)

    sid = SIDMaster(game.builder)
    sid.set_volume(15)
    sfx_engine = SFXEnvelopeEngine(game.builder)

    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8 B-4:4 G-4:4 E-4:8")
    tracker.load_track(3, "C-2:8 G-2:8 C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    double_buffer = DoubleBufferManager(game.builder, active_buffer_zp=0xF7)
    double_buffer.init_double_buffer(default_charset_nibble=0x04)
    scroller = SmoothFineScrollingManager(game.builder, y_zp_addr=0xF8, x_zp_addr=0xF9)
    color_anim = ColorRAMAnimationManager(game.builder, color_cycle_zp_addr=0xF6)
    color_anim.init_color_anim()

    multiplexer = SpriteMultiplexerManager(game.builder, max_sprites=24)
    multiplexer.emit_sort_routine()
    enemy_ai = EnemyAIManager(game.builder, multiplexer, chase_threshold=40)
    bullet_pool = BulletPoolManager(game.builder, max_bullets=16)
    bullet_pool.init_bullet_pool()
    matrix_col = SpriteToTileCollisionMatrix(game.builder, multiplexer)
    item_engine = ItemPickupEngine(game.builder, max_items=16)
    item_engine.init_item_pool()

    SpriteDataImporter.set_sprite_pointer(game.builder, sprite_index=0, block_index=13)
    player = Sprite(game.builder, index=0)
    player.enable()
    player.set_color(1)
    player.set_position(x=160, y=100)

    with game.main_loop():
        RasterCycleProfiler.emit_profile_start(game.builder, color_code=5)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_TITLE)):
            with IfBlock(game.builder, joy2.is_fire_pressed()):
                state_mgr.draw_text("                   ", screen_offset=40 * 10 + 10, color=0)
                score_mgr.init_score(screen_offset=34, color=1)
                lives_mgr.init_lives(initial_lives=3, screen_offset=0, color=7)
                player.set_position(x=160, y=100)
                state_mgr.set_state(GameStateManager.STATE_PLAYING)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_PLAYING)):
            color_anim.update_palette_cycle()
            bullet_pool.update_bullets()
            bullet_pool.check_bullet_enemy_collisions(multiplexer, score_mgr, sfx_engine)
            enemy_ai.emit_ai_update_routine(player.x_reg, player.y_reg)
            matrix_col.emit_matrix_collision_check()
            item_engine.check_player_item_pickups(player.x_reg, player.y_reg, score_mgr, lives_mgr)

            with IfBlock(game.builder, joy2.is_pressed_up()):
                scroller.scroll_up()
            with IfBlock(game.builder, joy2.is_pressed_down()):
                scroller.scroll_down()
            with IfBlock(game.builder, joy2.is_pressed_left()):
                game.builder.emit(CPU6502.emit("DEC", player.x_reg, AddressingMode.ABSOLUTE))
                scroller.scroll_left()
            with IfBlock(game.builder, joy2.is_pressed_right()):
                game.builder.emit(CPU6502.emit("INC", player.x_reg, AddressingMode.ABSOLUTE))
                scroller.scroll_right()
            scroller.update_vic_registers()

            with IfBlock(game.builder, joy2.is_fire_pressed()):
                sfx_engine.trigger_laser_sfx()
                score_mgr.add_score_bcd(bcd_value=0x10, screen_offset=34)
                bullet_pool.spawn_bullet(player.x_reg, player.y_reg, is_enemy=False)

            game.builder.emit(CPU6502.LDA(VIC2.SPSPLCL, AddressingMode.ABSOLUTE))
            game.builder.emit(CPU6502.emit("AND", 0x01, AddressingMode.IMMEDIATE))
            with IfBlock(game.builder, Condition.NOT_EQUAL):
                game.border_color = 2
                sfx_engine.trigger_explosion_sfx()
                player.set_position(x=100, y=100)
                with IfBlock(game.builder, lives_mgr.decrement_lives(screen_offset=0)):
                    state_mgr.draw_text("NEW HIGH SCORE! ENTER NAME", screen_offset=40 * 12 + 6, color=7)
                    state_mgr.set_state(GameStateManager.STATE_NAME_ENTRY)

        with IfBlock(game.builder, state_mgr.check_state(GameStateManager.STATE_NAME_ENTRY)):
            name_entry.update_entry_controls(state_mgr, save_mgr)

        RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

    profile = CPU6502CycleProfiler.profile_program(game.builder)
    print(CPU6502CycleProfiler.format_profile_report(program_profile=profile))

    _, prg_file = Simple6502Assembler(game.builder).compile_to_prg(out / "game-v32.prg")
    ModularAssemblerEngine(game.builder).export_all(base_name="game-v32", prg_filename="game-v32.prg", output_dir=str(out))
    crt_file = CRTCartridgeExporter(game.builder).export_crt_binary(str(out / "game-v32.crt"))

    chunker = TiledLargeMapChunker(32, 32)
    chunks, index_bytes = chunker.chunk_large_tiled_json(chunker.generate_sample_128x128_json())
    d64_files = {
        "README.SEQ": b"HIGH SCORE NAME ENTRY DEMO V32",
        "HIGHSCORE.DAT": HighScoreSaveManager.generate_default_highscore_file(),
        "INDEX.DAT": index_bytes,
    }
    for fname, raw in chunks.items():
        d64_files[fname.replace(".BIN", ".RLE")] = RLERunLengthEncoder.compress(raw)

    d64_file = D64DiskImageExporter(game.builder).export_d64_image(
        str(out / "game-v32.d64"),
        disk_name="NAME ENTRY D64",
        disk_id="32",
        config_files=d64_files,
    )
    print(f"Build completata: {prg_file}, {crt_file}, {d64_file}")


if __name__ == "__main__":
    build_v32_modular_demo()
`,
  },

  // ================= TESTS BY LAYER =================
  {
    path: 'tests/test_layer0_core.py',
    language: 'python',
    group: 'tests',
    description: 'Unit test Layer 0: Byte/Word, 151 opcode, relative branch, linter e profiler.',
    content: `import pytest

from c64lib.core import (
    AddressingMode,
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    BasicStub,
    Byte,
    CPU6502,
    CPU6502CycleProfiler,
    ProgramBuilder,
    Simple6502Assembler,
    Word,
)


def test_byte_operations_and_bounds():
    b = Byte(0x00).bit_set(0).bit_set(3)
    assert b.value == 0x09
    assert b.bit_clear(0).value == 0x08
    assert b.bit_toggle(3).value == 0x01
    assert b.bit_clear(0).bit_toggle(3).value == 0x00
    assert b.to_hex() == "$09"
    with pytest.raises(ValueError):
        Byte(256)


def test_word_little_endian():
    w = Word(0xD020)
    assert w.lsb.value == 0x20
    assert w.msb.value == 0xD0
    assert w.to_bytes_le() == b"\\x20\\xd0"


def test_opcode_table_has_151_legal_opcodes():
    assert len(Simple6502Assembler.OPCODE_MAP) == 151


def test_basic_stub_header():
    stub = BasicStub.generate_header(2061)
    assert stub[:2] == b"\\x01\\x08"
    assert len(stub) == 14
    assert 0x0801 + (len(stub) - 2) == 2061
    assert 0x9E in stub
    assert b"2061" in stub
    assert bytes([0x9E, 0x20]) not in stub
    with pytest.raises(ValueError):
        BasicStub.generate_header(2062)


def test_branch_and_indirect_y_encoding():
    builder = ProgramBuilder()
    lbl = builder.generate_label("loop")
    builder.add_label(lbl)
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.INDIRECT_Y))
    builder.emit(CPU6502.emit("BPL", lbl.name, AddressingMode.ABSOLUTE))
    raw = Simple6502Assembler(builder).assemble_bytes(include_stub=False)
    assert raw == bytes([0xB1, 0xFB, 0x10, 0xFC])


def test_linter_and_formatter_and_profiler():
    lines = [
        "    LDA #$01",
        "    LDA #$02",
        "    STA $D020",
        "    LDA $D020",
        "    CLC",
        "    CLC",
        "    ADC #$00",
        "    AND #$FF",
        "    RTS",
        "    LDA #$09",
        "next_lbl:",
        "    LDA #$05",
    ]
    opt, stats = AssemblyLinterOptimizer.analyze_and_optimize(lines)
    assert stats["redundant_loads"] == 1
    assert stats["store_to_load"] == 1
    assert stats["redundant_flags"] == 1
    assert stats["noop_math"] == 2
    assert stats["unreachable_code"] == 1
    assert stats["total_eliminated"] == 6
    assert any("next_lbl:" in ln for ln in opt)

    formatted = AssemblyAutoFormatter.format_source("main:\\n    LDA #$00")
    assert formatted.startswith("main:")

    builder = ProgramBuilder()
    builder.emit(CPU6502.LDA(0x00))                                   # imm = 2
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.ZERO_PAGE))   # zp = 3
    builder.emit(CPU6502.LDA(Word(0xD020), AddressingMode.ABSOLUTE))  # abs = 4
    builder.emit(CPU6502.LDA(Word(0xFB), AddressingMode.INDIRECT_Y))  # ind,Y = 5
    builder.emit(CPU6502.STA(Word(0xD020), AddressingMode.ABSOLUTE))  # abs = 4
    builder.emit(CPU6502.emit("INC", Word(0xF8), AddressingMode.ZERO_PAGE))   # zp = 5
    builder.emit(CPU6502.emit("INC", Word(0xD000), AddressingMode.ABSOLUTE))  # abs = 6
    profile = CPU6502CycleProfiler.profile_program(builder)
    assert profile["total_cycles"] == 2 + 3 + 4 + 5 + 4 + 5 + 6


def test_data_bytes_assembly_and_labels():
    builder = ProgramBuilder()
    builder.create_data_block("notes", [0x10, 0x20, 0x30])
    builder.emit(CPU6502.LDX(0x00))
    builder.emit(CPU6502.LDA("notes", AddressingMode.ABSOLUTE_X))
    raw = Simple6502Assembler(builder).assemble_bytes(include_stub=False)
    assert raw.endswith(bytes([0x10, 0x20, 0x30]))
    assert ".byte $10, $20, $30" in builder.to_asm()
`,
  },
  {
    path: 'tests/test_layer1_hardware.py',
    language: 'python',
    group: 'tests',
    description: 'Unit test Layer 1: registri VIC-II/SID/CIA1/CIA2 e JoystickPort2.',
    content: `import pytest

from c64lib.core import ProgramBuilder
from c64lib.hardware import CIA1, CIA2, JoystickPort2, MemoryMap, SID, VIC2, ZeroPageAllocator


def test_hardware_register_addresses():
    assert VIC2.BORDERCOLOR.value == 0xD020
    assert VIC2.BGCOLOR0.value == 0xD021
    assert SID.SIGVOL.value == 0xD418
    assert CIA1.PRA.value == 0xDC00
    assert CIA2.PRA.value == 0xDD00
    assert MemoryMap.FREE_RAM_START.value == 0xC000
    assert MemoryMap.SCREEN_RAM_B.value == 0x2000


def test_zero_page_constants_have_no_overlap():
    zp_addrs = [
        value.value
        for name, value in vars(MemoryMap).items()
        if name.startswith("USER_ZP_")
    ]
    assert len(zp_addrs) == len(set(zp_addrs))


def test_zero_page_allocator():
    alloc = ZeroPageAllocator(start=0xA5, end=0xA6)
    a1 = alloc.alloc("player_x")
    a2 = alloc.alloc("player_y")
    assert a1.value == 0xA5
    assert a2.value == 0xA6
    assert alloc.alloc("player_x").value == 0xA5
    with pytest.raises(MemoryError):
        alloc.alloc("overflow")


def test_joystick_port2_emits_dc00_read():
    builder = ProgramBuilder()
    joy = JoystickPort2(builder)
    joy.is_fire_pressed()
    asm = builder.to_asm()
    assert "LDA $DC00" in asm
    assert "AND #$10" in asm
`,
  },
  {
    path: 'tests/test_layer2_subsystems.py',
    language: 'python',
    group: 'tests',
    description: 'Unit test Layer 2: Double Buffer, Fine Scroll, SID/SFX/MIDI, Raster Profiler e IRQ.',
    content: `from c64lib.core import ProgramBuilder
from c64lib.subsystems import (
    ColorRAMAnimationManager,
    DoubleBufferManager,
    MIDIFileConverter,
    MIDINoteTable,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SIDVoice,
    SmoothFineScrollingManager,
    Waveform,
)


def test_double_buffer_and_fine_scroll():
    builder = ProgramBuilder()
    db = DoubleBufferManager(builder)
    assert db.SCREEN_B == 0x2000
    assert db.SCREEN_B != 0x0800
    db.init_double_buffer(default_charset_nibble=0x04)
    db.swap_buffers(default_charset_nibble=0x04)
    sc = SmoothFineScrollingManager(builder)
    sc.init_scrolling()
    sc.scroll_right()
    sc.scroll_left()
    sc.scroll_down()
    sc.scroll_up()
    sc.update_vic_registers()
    asm = builder.to_asm()
    assert "$D018" in asm
    assert "LDA #$84" in asm
    assert "$D011" in asm
    assert "$D016" in asm


def test_color_ram_animation():
    builder = ProgramBuilder()
    ca = ColorRAMAnimationManager(builder)
    ca.init_color_anim()
    ca.update_palette_cycle()
    ca.apply_biome_color_ram(0x05)
    assert "$D800" in builder.to_asm()


def test_sid_voices_sfx_and_raster_profiler():
    builder = ProgramBuilder()
    sid = SIDMaster(builder)
    sid.set_volume(15)
    v1 = SIDVoice(builder, 1)
    v1.set_adsr(0, 9, 0, 4)
    v1.play_note(0x1C32, Waveform.PULSE)

    sfx = SFXEnvelopeEngine(builder)
    sfx.trigger_laser_sfx()
    sfx.trigger_explosion_sfx()

    RasterCycleProfiler.emit_profile_start(builder, color_code=2)
    RasterCycleProfiler.emit_profile_end(builder, reset_color=0)
    asm = builder.to_asm()
    assert "$D418" in asm
    assert "$D404" in asm
    assert "$D020" in asm


def test_midi_note_table_converter_and_tracker(tmp_path):
    freq_a4 = MIDINoteTable.note_to_sid_freq("A-4")
    assert 7300 < freq_a4 < 7500
    assert MIDINoteTable.note_to_sid_freq("REST") == 0

    events = MIDIFileConverter.parse_midi_file(str(tmp_path / "missing.mid"))
    assert isinstance(events, list)

    builder = ProgramBuilder()
    irq = RasterInterruptManager(builder)
    tracker = SIDChiptuneTracker(builder, irq)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4")
    tracker.load_track(3, "C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)
    asm = builder.to_asm()
    assert "sid_polyphonic_tracker_isr" in asm
    assert "sid_v2_freq_lo:" in asm
    assert "LDA sid_v2_freq_lo,X" in asm
    assert "LDA sid_v3_freq_hi,X" in asm
    assert len(builder.data_blocks) == 4
    assert len(builder.data_blocks[0].elements[1].data) == 6
    tracker_midi = SIDChiptuneTracker(ProgramBuilder(), RasterInterruptManager(ProgramBuilder()))
    tracker_midi.load_midi_track(2, str(tmp_path / "missing.mid"))
`,
  },
  {
    path: 'tests/test_layer3_storage.py',
    language: 'python',
    group: 'tests',
    description: 'Unit test Layer 3: RLE, Tiled, Fastloader, HighScore, PNG/JSON assets, TilemapLevelImporter, CRT e D64.',
    content: `import json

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
`,
  },
  {
    path: 'tests/test_layer4_engine.py',
    language: 'python',
    group: 'tests',
    description: 'Unit test Layer 4: HighScore, Multiplexer 5 tabelle, collisioni 2D, AI Manhattan e Bullet-Enemy.',
    content: `from c64lib.core import Simple6502Assembler
from c64lib.engine import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    EnemyAIManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreTable,
    ItemPickupEngine,
    LivesManager,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TileCollisionDetector,
)
from c64lib.hardware import JoystickPort2, VIC2
from c64lib.subsystems import SFXEnvelopeEngine


def test_name_entry_initialization_and_controls():
    game = C64Game("TestNameEntry")
    joy2 = JoystickPort2(game.builder)
    state_mgr = GameStateManager(game.builder)
    entry = HighScoreNameEntryScreen(game.builder, joy2)
    entry.init_entry_screen()
    entry.update_entry_controls(state_mgr)
    asm = game.builder.to_asm()
    assert "STA $C440" in asm
    assert "CMP #$1B" in asm
    assert "DEC $F3" in asm
    assert "INC $F3" in asm


def test_multiplexer_ai_bullet_collision_and_pickups():
    game = C64Game("TestEngine")
    score_mgr = BoundedScoreManager(game.builder)
    lives_mgr = LivesManager(game.builder)
    sfx = SFXEnvelopeEngine(game.builder)
    mplex = SpriteMultiplexerManager(game.builder, max_sprites=24)
    mplex.init_multiplexer()
    mplex.emit_sort_routine()
    mplex.emit_raster_split_irq()
    ai = EnemyAIManager(game.builder, mplex)
    ai.emit_ai_update_routine(VIC2.SP0X, VIC2.SP0Y)
    pool = BulletPoolManager(game.builder)
    pool.init_bullet_pool()
    pool.update_bullets()
    pool.check_bullet_enemy_collisions(mplex, score_mgr, sfx)
    tile_det = TileCollisionDetector(game.builder)
    for lbl in tile_det.check_player_tile_collision(VIC2.SP0X, VIC2.SP0Y):
        game.builder.add_label(lbl)
    matrix = SpriteToTileCollisionMatrix(game.builder, mplex)
    matrix.emit_matrix_collision_check()
    items = ItemPickupEngine(game.builder)
    items.check_player_item_pickups(VIC2.SP0X, VIC2.SP0Y, score_mgr, lives_mgr)
    hs = HighScoreTable(game.builder)
    hs.render_table()

    asm = game.builder.to_asm()
    assert "lbl_mplex_sort_loop" in asm
    assert "$C1A0" in asm
    assert "$D010" in asm
    assert "lbl_ai_loop" in asm
    assert "lbl_neg_y" in asm
    assert "lbl_bcol_hit" in asm
    assert "LDA ($A1),Y" in asm
    assert "lbl_item_health" in asm
    assert "INC $FC" in asm
    assert "ORA #$30" in asm
    # Verifica compilabilità 6502 completa (nessun branch fuori portata)
    assert len(Simple6502Assembler(game.builder).assemble_bytes()) > 100


def test_state_score_lives_and_hardware_sprite():
    from c64lib.engine import Sprite, SpriteDataImporter

    game = C64Game("TestState")
    game.disable_interrupts()
    state = GameStateManager(game.builder)
    state.set_state(GameStateManager.STATE_TITLE)
    state.draw_text("READY", screen_offset=0, color=1)
    score = BoundedScoreManager(game.builder)
    score.init_score()
    score.add_score_bcd(0x10)
    lives = LivesManager(game.builder)
    lives.init_lives(3)
    lives.decrement_lives()
    sp = Sprite(game.builder, 0)
    sp.enable()
    sp.set_position(300, 120)
    sp.set_color(3)
    SpriteDataImporter.set_sprite_pointer(game.builder, 0, 13)
    asm = game.builder.to_asm()
    assert "$D015" in asm
    assert "$D010" in asm
    assert "$07F8" in asm
`,
  },
  {
    path: 'tests/test_e2e_6502.py',
    language: 'python',
    group: 'tests',
    description: 'Test E2E con Mini6502Emulator: carica ed esegue realmente file .prg compilati.',
    content: `from c64lib.core import AddressingMode, CPU6502, Condition, IfBlock, Mini6502Emulator, ProgramBuilder, Simple6502Assembler
from c64lib.engine import BoundedScoreManager, C64Game, GameStateManager, Sprite
from c64lib.hardware import VIC2


def test_e2e_hello_border_and_background_prg():
    game = C64Game("E2EHello")
    game.disable_interrupts()
    game.border_color = 0
    game.background_color = 6
    with game.main_loop():
        pass

    prg = Simple6502Assembler(game.builder).assemble_bytes()
    emu = Mini6502Emulator()
    entry_pc = emu.load_prg(prg)
    assert entry_pc == 2061

    emu.run(max_instructions=200)
    assert emu.halted and emu.halt_reason == "SELF_LOOP"
    vic = emu.get_vic_state()
    assert vic["border"] == 0
    assert vic["background"] == 6


def test_e2e_screen_text_score_bcd_and_sprite_msb():
    game = C64Game("E2EGameplay")
    state = GameStateManager(game.builder)
    state.set_state(GameStateManager.STATE_PLAYING)
    state.draw_text("HELLO C64", screen_offset=0, color=1)

    score = BoundedScoreManager(game.builder)
    score.init_score()
    score.add_score_bcd(0x25)
    score.add_score_bcd(0x18)  # BCD: 25 + 18 = 43 (0x43)

    sp = Sprite(game.builder, 0)
    sp.enable()
    sp.set_position(300, 120)  # X > 255 -> X=44, MSB bit0=1
    sp.set_color(7)
    game.builder.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(game.builder).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=500)

    assert emu.halt_reason == "BRK"
    assert emu.read_screen_text(row=0, cols=9) == "HELLO C64"
    assert emu.ram[0x00FE] == GameStateManager.STATE_PLAYING
    assert emu.ram[0x00FB] == 0x43
    assert emu.ram[VIC2.SP0X.value] == 300 & 0xFF
    assert emu.ram[VIC2.SP0Y.value] == 120
    assert emu.ram[VIC2.MSB_X.value] & 0x01 == 1
    assert emu.ram[VIC2.SPENA.value] & 0x01 == 1


def test_e2e_if_block_and_subroutine_jsr_rts():
    b = ProgramBuilder()
    sub = b.create_subroutine("add_ten")
    sub.add(CPU6502.CLC())
    sub.add(CPU6502.ADC(10, AddressingMode.IMMEDIATE))

    b.emit(CPU6502.LDA(5))
    b.emit(CPU6502.JSR(sub.elements[0].name))
    b.emit(CPU6502.emit("CMP", 15, AddressingMode.IMMEDIATE))
    with IfBlock(b, Condition.EQUAL) as br:
        b.emit(CPU6502.LDA(0xAA))
        br.Else()
        b.emit(CPU6502.LDA(0x55))
    b.emit(CPU6502.STA(0x00C0, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(b).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=200)
    assert emu.ram[0x00C0] == 0xAA
    assert emu.instructions_executed > 5


def test_e2e_emulator_alu_shifts_and_stack():
    b = ProgramBuilder()
    b.emit(CPU6502.LDA(0x12))
    b.emit(CPU6502.emit("PHA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.LDX(0x03))
    b.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("TXA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("ASL", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("LSR", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ROL", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ROR", mode=AddressingMode.ACCUMULATOR))
    b.emit(CPU6502.emit("ORA", 0x08, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("AND", 0x0F, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("EOR", 0x04, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.STA(0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("INC", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("DEC", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("BIT", 0x00C1, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("PLA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.SEC())
    b.emit(CPU6502.SBC(0x02, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.STA(0x00C2, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.LDY(0x05))
    b.emit(CPU6502.emit("DEY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("DEX", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CPX", 0x03, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("CPY", 0x05, AddressingMode.IMMEDIATE))
    b.emit(CPU6502.emit("STY", 0x00C3, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("STX", 0x00C4, AddressingMode.ZERO_PAGE))
    b.emit(CPU6502.emit("TAY", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("TYA", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("PHP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("PLP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("NOP", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CLD", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("CLI", mode=AddressingMode.IMPLIED))
    b.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

    prg = Simple6502Assembler(b).assemble_bytes()
    emu = Mini6502Emulator()
    emu.load_prg(prg)
    emu.run(max_instructions=200)
    assert emu.ram[0x00C1] == 0x08  # ((4 << 1) >> 1 = 4) | 8 = 12 & 15 = 12 ^ 4 = 8
    assert emu.ram[0x00C2] == 0x10
    assert emu.ram[0x00C3] == 0x05
    assert emu.ram[0x00C4] == 0x03
    emu.reset()
    assert emu.instructions_executed == 0
`,
  },
];

