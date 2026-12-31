"""Astrazione Instruction e factory CPU6502 per MOS 6502."""

from typing import Optional, Union

from .types import AddressingMode, Byte, Word

Operand = Union[Byte, Word, int, str]


class Instruction:
    """Rappresenta una singola istruzione Assembly 6502."""

    def __init__(
        self,
        mnemonic: str,
        operand: Optional[Operand] = None,
        mode: AddressingMode = AddressingMode.IMPLIED,
    ) -> None:
        self.mnemonic = mnemonic.upper()
        self.operand = operand
        self.mode = mode

    def to_asm(self) -> str:
        if self.mode == AddressingMode.ACCUMULATOR:
            return f"    {self.mnemonic} A"
        if self.operand is None or self.mode == AddressingMode.IMPLIED:
            return f"    {self.mnemonic}"

        if isinstance(self.operand, (Byte, Word)):
            val = self.operand.to_hex()
        elif isinstance(self.operand, int):
            is_abs = self.mode in (
                AddressingMode.ABSOLUTE,
                AddressingMode.ABSOLUTE_X,
                AddressingMode.ABSOLUTE_Y,
                AddressingMode.INDIRECT,
            )
            val = f"${self.operand:04X}" if (self.operand > 0xFF or is_abs) else f"${self.operand:02X}"
        else:
            val = str(self.operand)

        formatters = {
            AddressingMode.IMMEDIATE: f"    {self.mnemonic} #{val}",
            AddressingMode.ZERO_PAGE: f"    {self.mnemonic} {val}",
            AddressingMode.ABSOLUTE: f"    {self.mnemonic} {val}",
            AddressingMode.ZERO_PAGE_X: f"    {self.mnemonic} {val},X",
            AddressingMode.ABSOLUTE_X: f"    {self.mnemonic} {val},X",
            AddressingMode.ZERO_PAGE_Y: f"    {self.mnemonic} {val},Y",
            AddressingMode.ABSOLUTE_Y: f"    {self.mnemonic} {val},Y",
            AddressingMode.INDIRECT: f"    {self.mnemonic} ({val})",
            AddressingMode.INDIRECT_X: f"    {self.mnemonic} ({val},X)",
            AddressingMode.INDIRECT_Y: f"    {self.mnemonic} ({val}),Y",
        }
        return formatters.get(self.mode, f"    {self.mnemonic} {val}")

    def __repr__(self) -> str:
        return self.to_asm()


class CPU6502:
    """Factory statica per l'emissione pulita di istruzioni MOS 6502."""

    @staticmethod
    def emit(
        mnemonic: str,
        operand: Optional[Operand] = None,
        mode: AddressingMode = AddressingMode.IMPLIED,
    ) -> Instruction:
        return Instruction(mnemonic, operand, mode)

    @classmethod
    def LDA(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDA", operand, mode)

    @classmethod
    def STA(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STA", operand, mode)

    @classmethod
    def LDX(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDX", operand, mode)

    @classmethod
    def STX(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STX", operand, mode)

    @classmethod
    def LDY(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("LDY", operand, mode)

    @classmethod
    def STY(cls, operand: Operand, mode: AddressingMode = AddressingMode.ABSOLUTE) -> Instruction:
        return cls.emit("STY", operand, mode)

    @classmethod
    def JSR(cls, target: Operand) -> Instruction:
        return cls.emit("JSR", target, AddressingMode.ABSOLUTE)

    @classmethod
    def JMP(cls, target: Operand) -> Instruction:
        return cls.emit("JMP", target, AddressingMode.ABSOLUTE)

    @classmethod
    def RTS(cls) -> Instruction:
        return cls.emit("RTS", mode=AddressingMode.IMPLIED)

    @classmethod
    def RTI(cls) -> Instruction:
        return cls.emit("RTI", mode=AddressingMode.IMPLIED)

    @classmethod
    def SEI(cls) -> Instruction:
        return cls.emit("SEI", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLI(cls) -> Instruction:
        return cls.emit("CLI", mode=AddressingMode.IMPLIED)

    @classmethod
    def SED(cls) -> Instruction:
        return cls.emit("SED", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLD(cls) -> Instruction:
        return cls.emit("CLD", mode=AddressingMode.IMPLIED)

    @classmethod
    def CLC(cls) -> Instruction:
        return cls.emit("CLC", mode=AddressingMode.IMPLIED)

    @classmethod
    def SEC(cls) -> Instruction:
        return cls.emit("SEC", mode=AddressingMode.IMPLIED)

    @classmethod
    def ADC(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("ADC", operand, mode)

    @classmethod
    def SBC(cls, operand: Operand, mode: AddressingMode = AddressingMode.IMMEDIATE) -> Instruction:
        return cls.emit("SBC", operand, mode)
