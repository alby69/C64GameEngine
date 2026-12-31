"""Costanti della mappa memoria Commodore 64, allocatore Zero Page e routine Kernal."""

from typing import Dict

from ..core.types import Word


class ZeroPageAllocator:
    """Allocatore statico che impedisce collisioni tra indirizzi Zero Page dei moduli."""

    def __init__(self, start: int = 0x00A5, end: int = 0x00F2) -> None:
        self._cursor = start
        self._end = end
        self._allocations: Dict[str, Word] = {}

    def alloc(self, name: str) -> Word:
        if name in self._allocations:
            return self._allocations[name]
        if self._cursor > self._end:
            raise MemoryError(f"Zero Page esaurita durante allocazione di '{name}'")
        addr = Word(self._cursor)
        self._allocations[name] = addr
        self._cursor += 1
        return addr

    def snapshot(self) -> Dict[str, Word]:
        return dict(self._allocations)


class MemoryMap:
    D6510 = Word(0x0000)
    R6510 = Word(0x0001)

    # Scratch temporanei dedicati (nessuna sovrapposizione con stato di gioco o IRQ)
    USER_ZP_TMP_SWAP = Word(0x009B)   # Temp swap Y in SpriteMultiplexerManager
    USER_ZP_TMP_AI = Word(0x009C)     # Temp |dx| in EnemyAIManager
    USER_ZP_TMP_COL_X = Word(0x009D)  # Colonna tile temporanea (collisioni)
    USER_ZP_TMP_COL_Y = Word(0x009E)  # Riga tile temporanea (collisioni)
    USER_ZP_TMP_RLE = Word(0x009F)    # Contatore repeat in RLEDecompressor6502
    USER_ZP_TMP_COL_LO = Word(0x00A1) # Puntatore Screen RAM LSB (collisioni 2D)
    USER_ZP_TMP_COL_HI = Word(0x00A2) # Puntatore Screen RAM MSB (collisioni 2D)
    USER_ZP_DISK_LO = Word(0x00A3)    # Puntatore disco LSB (Fastloader / Save)
    USER_ZP_DISK_HI = Word(0x00A4)    # Puntatore disco MSB (Fastloader / Save)

    # Zero Page persistente per i sottosistemi di gioco (tutti indirizzi distinti)
    USER_ZP_F3 = Word(0x00F3)  # Slot attivo Name Entry
    USER_ZP_F4 = Word(0x00F4)  # Settore X Map Streamer
    USER_ZP_F5 = Word(0x00F5)  # Settore Y Map Streamer
    USER_ZP_F6 = Word(0x00F6)  # Ciclo animazione Color RAM
    USER_ZP_F7 = Word(0x00F7)  # Buffer video attivo (Double Buffer)
    USER_ZP_F8 = Word(0x00F8)  # Fine Scroll Y
    USER_ZP_F9 = Word(0x00F9)  # Fine Scroll X
    USER_ZP_FA = Word(0x00FA)  # Step melodia SID (IRQ)
    USER_ZP_FB = Word(0x00FB)  # Punteggio BCD
    USER_ZP_FC = Word(0x00FC)  # Vite residue
    USER_ZP_FD = Word(0x00FD)  # Frame tick contatore IRQ SID
    USER_ZP_FE = Word(0x00FE)  # Game State (0=Title, 1=Playing, 2=GameOver, 3=NameEntry)

    SCREEN_RAM_A = Word(0x0400)
    SCREEN_RAM_B = Word(0x2000)  # Fuori dall'area programma $0801
    COLOR_RAM = Word(0xD800)
    FREE_RAM_START = Word(0xC000)


class SystemVectors:
    IRQ_VECTOR_LO = Word(0x0314)
    IRQ_VECTOR_HI = Word(0x0315)
    DEFAULT_KERNAL_IRQ = Word(0xEA31)


class Kernal:
    CHROUT = Word(0xFFD2)
    GETIN = Word(0xFFE4)
