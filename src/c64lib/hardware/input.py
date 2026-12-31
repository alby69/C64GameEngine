"""Driver per la lettura del Joystick su Porta 2 via CIA1 ($DC00)."""

from ..core.cpu6502 import CPU6502
from ..core.ir import Condition, ProgramBuilder
from ..core.types import AddressingMode
from .chips import CIA1


class JoystickPort2:
    """Legge le direzioni (SU/GIU/SX/DX) e il pulsante Fire (attivo basso)."""

    def __init__(self, builder: ProgramBuilder) -> None:
        self.builder = builder

    def read_port(self) -> None:
        self.builder.emit(CPU6502.LDA(CIA1.PRA, AddressingMode.ABSOLUTE))

    def _test_mask(self, mask: int) -> Condition:
        self.read_port()
        self.builder.emit(CPU6502.emit("AND", mask, AddressingMode.IMMEDIATE))
        return Condition.EQUAL

    def is_pressed_up(self) -> Condition:
        return self._test_mask(0x01)

    def is_pressed_down(self) -> Condition:
        return self._test_mask(0x02)

    def is_pressed_left(self) -> Condition:
        return self._test_mask(0x04)

    def is_pressed_right(self) -> Condition:
        return self._test_mask(0x08)

    def is_fire_pressed(self) -> Condition:
        return self._test_mask(0x10)
