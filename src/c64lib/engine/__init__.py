"""Layer 4 — Gameplay Engine ad alto livello per Commodore 64."""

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
