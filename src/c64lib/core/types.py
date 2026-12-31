"""Tipi di dato primitivi a 8/16 bit e modalità di indirizzamento MOS 6502."""

from enum import Enum, auto


class Byte:
    """Rappresenta un valore a 8 bit (0-255 / $00-$FF)."""

    def __init__(self, value: int) -> None:
        if not (0 <= value <= 255):
            raise ValueError(f"Valore fuori dal range Byte (0-255): {value}")
        self.value = value

    def bit_set(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value | (1 << bit_index))

    def bit_clear(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value & ~(1 << bit_index))

    def bit_toggle(self, bit_index: int) -> "Byte":
        if not (0 <= bit_index <= 7):
            raise ValueError(f"Indice bit non valido (0-7): {bit_index}")
        return Byte(self.value ^ (1 << bit_index))

    def to_hex(self) -> str:
        return f"${self.value:02X}"

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Byte) and self.value == other.value

    def __repr__(self) -> str:
        return f"Byte({self.to_hex()})"


class Word:
    """Rappresenta un indirizzo o valore a 16 bit ($0000-$FFFF) in Little-Endian."""

    def __init__(self, value: int) -> None:
        if not (0 <= value <= 65535):
            raise ValueError(f"Valore fuori dal range Word (0-65535): {value}")
        self.value = value

    @property
    def lsb(self) -> Byte:
        return Byte(self.value & 0xFF)

    @property
    def msb(self) -> Byte:
        return Byte((self.value >> 8) & 0xFF)

    def to_bytes_le(self) -> bytes:
        return bytes([self.lsb.value, self.msb.value])

    def to_hex(self) -> str:
        return f"${self.value:04X}"

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Word) and self.value == other.value

    def __repr__(self) -> str:
        return f"Word({self.to_hex()})"


class AddressingMode(Enum):
    """Le 12 modalità di indirizzamento ufficiali del processore MOS 6502."""

    IMPLIED = auto()
    ACCUMULATOR = auto()
    IMMEDIATE = auto()
    ZERO_PAGE = auto()
    ZERO_PAGE_X = auto()
    ZERO_PAGE_Y = auto()
    ABSOLUTE = auto()
    ABSOLUTE_X = auto()
    ABSOLUTE_Y = auto()
    INDIRECT = auto()
    INDIRECT_X = auto()
    INDIRECT_Y = auto()
