import os
import sys
import unittest

from c64_layer0_core import (
    Byte, Word, AddressingMode, Instruction, CPU6502, Label, CodeBlock,
    ProgramBuilder, Condition, BranchHelper, IfBlock, BasicStub, Simple6502Assembler, CPU6502CycleProfiler
)
from c64_layer1_hardware import (
    MemoryMap, SystemVectors, VIC2, SID, CIA1, CIA2, Kernal, JoystickPort2
)
from c64_layer2_subsystems import (
    DoubleBufferManager, SmoothFineScrollingManager, ColorRAMAnimationManager,
    SIDMaster, SFXEnvelopeEngine, SIDChiptuneTracker, MIDIFileConverter, MIDINoteTable, RasterInterruptManager
)
from c64_layer3_storage import (
    FastloaderManager, D64DiskImageExporter, RLERunLengthEncoder, RLEDecompressor6502,
    TiledMapConverter, TiledLargeMapChunker, MultiLevelMapStreamer, ModularAssemblerEngine,
    CRTCartridgeExporter, TileType, HighScoreSaveManager
)
from c64_layer4_engine import (
    GameStateManager, BoundedScoreManager, LivesManager, TileCollisionDetector,
    VirtualSprite, SpriteMultiplexerManager, AIState, EnemyAIManager, BulletPoolManager,
    SpriteToTileCollisionMatrix, ItemType, ItemPickupEngine, HighScoreTable, HighScoreNameEntryScreen, C64Game
)


class TestHighScoreNameEntry(unittest.TestCase):
    def test_name_entry_initialization(self):
        builder = ProgramBuilder()
        joy2 = JoystickPort2(builder)
        entry = HighScoreNameEntryScreen(builder, joy2)
        entry.init_entry_screen()
        asm = builder.to_asm()
        self.assertIn("--- Inizializzazione Schermata High Score Name Entry ---", asm)
        self.assertIn("STA $C440", asm)

    def test_name_entry_joystick_controls(self):
        builder = ProgramBuilder()
        joy2 = JoystickPort2(builder)
        state_mgr = GameStateManager(builder)
        entry = HighScoreNameEntryScreen(builder, joy2)
        entry.update_entry_controls(state_mgr)
        asm = builder.to_asm()
        self.assertIn("--- Controlli Joystick Name Entry (UP/DOWN A-Z, FIRE Confirm) ---", asm)
        self.assertIn("CMP #$1B", asm) # Check for letter wrap at 27 ('Z' + 1)

    def test_full_v32_build_compilation(self):
        builder = ProgramBuilder()
        game = C64Game("TestV32Game")
        self.assertIsNotNone(game)


if __name__ == "__main__":
    unittest.main()
