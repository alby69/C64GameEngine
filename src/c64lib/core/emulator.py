"""Emulatore MOS 6502 minimale in Python puro per smoke/E2E test sui file .prg compilati."""

import re
from pathlib import Path
from typing import Any, Dict, Optional, Union

FLAG_C = 0x01
FLAG_Z = 0x02
FLAG_I = 0x04
FLAG_D = 0x08
FLAG_B = 0x10
FLAG_U = 0x20
FLAG_V = 0x40
FLAG_N = 0x80


def parse_basic_sys_entry(prg_bytes: bytes) -> int:
    """Rileva dinamicamente l'entry point da uno stub BASIC (es. SYS 2061 -> $080D, SYS 2064 -> $0810)."""
    if len(prg_bytes) < 2:
        raise ValueError("File PRG troppo corto (manca indirizzo di caricamento).")
    load_addr = prg_bytes[0] | (prg_bytes[1] << 8)
    payload = prg_bytes[2:]
    if load_addr == 0x0801 and len(payload) >= 9 and payload[4] == 0x9E:
        raw_digits = payload[5:16].split(b"\x00", 1)[0].decode("ascii", errors="ignore").strip()
        m = re.match(r"(\d+)", raw_digits)
        if m:
            return int(m.group(1)) & 0xFFFF
    return load_addr


class Mini6502Emulator:
    """Esegue realmente byte machine-code MOS 6502 (RAM 64KB, stack, flag, branch, JSR/RTS)."""

    def __init__(self) -> None:
        self.ram = bytearray(65536)
        self.a = 0
        self.x = 0
        self.y = 0
        self.sp = 0xFD
        self.pc = 0x080D
        self.p = FLAG_U
        self.cycles = 0
        self.instructions_executed = 0
        self.halted = False
        self.halt_reason = ""

    def reset(self) -> None:
        self.ram[:] = b"\x00" * 65536
        self.a = 0
        self.x = 0
        self.y = 0
        self.sp = 0xFD
        self.pc = 0x080D
        self.p = FLAG_U
        self.cycles = 0
        self.instructions_executed = 0
        self.halted = False
        self.halt_reason = ""

    def load_prg(self, prg_bytes: bytes, entry_pc: Optional[int] = None) -> int:
        """Carica un file .prg (2 byte load address LE + payload) e rileva automaticamente SYS <addr>."""
        if len(prg_bytes) < 2:
            raise ValueError("File PRG troppo corto (manca indirizzo di caricamento).")
        load_addr = prg_bytes[0] | (prg_bytes[1] << 8)
        payload = prg_bytes[2:]
        end_addr = load_addr + len(payload)
        if end_addr > 65536:
            raise ValueError(f"Payload PRG supera 64KB: ${end_addr:04X}")
        self.ram[load_addr:end_addr] = payload

        if entry_pc is not None:
            self.pc = entry_pc & 0xFFFF
        else:
            self.pc = parse_basic_sys_entry(prg_bytes)
        self.halted = False
        self.halt_reason = ""
        return self.pc

    def _get_flag(self, mask: int) -> int:
        return 1 if (self.p & mask) else 0

    def _set_flag(self, mask: int, cond: bool) -> None:
        if cond:
            self.p |= mask
        else:
            self.p &= (~mask) & 0xFF

    def _update_zn(self, val: int) -> int:
        val &= 0xFF
        self._set_flag(FLAG_Z, val == 0)
        self._set_flag(FLAG_N, bool(val & 0x80))
        return val

    def _push(self, val: int) -> None:
        self.ram[0x0100 + self.sp] = val & 0xFF
        self.sp = (self.sp - 1) & 0xFF

    def _pull(self) -> int:
        self.sp = (self.sp + 1) & 0xFF
        return self.ram[0x0100 + self.sp]

    def _fetch8(self) -> int:
        val = self.ram[self.pc]
        self.pc = (self.pc + 1) & 0xFFFF
        return val

    def _fetch16(self) -> int:
        lo = self._fetch8()
        hi = self._fetch8()
        return lo | (hi << 8)

    def _read16(self, addr: int) -> int:
        return self.ram[addr & 0xFFFF] | (self.ram[(addr + 1) & 0xFFFF] << 8)

    def _addr_zp(self) -> int:
        return self._fetch8()

    def _addr_zpx(self) -> int:
        return (self._fetch8() + self.x) & 0xFF

    def _addr_zpy(self) -> int:
        return (self._fetch8() + self.y) & 0xFF

    def _addr_abs(self) -> int:
        return self._fetch16()

    def _addr_absx(self) -> int:
        return (self._fetch16() + self.x) & 0xFFFF

    def _addr_absy(self) -> int:
        return (self._fetch16() + self.y) & 0xFFFF

    def _addr_indx(self) -> int:
        zp = (self._fetch8() + self.x) & 0xFF
        return self.ram[zp] | (self.ram[(zp + 1) & 0xFF] << 8)

    def _addr_indy(self) -> int:
        zp = self._fetch8()
        base = self.ram[zp] | (self.ram[(zp + 1) & 0xFF] << 8)
        return (base + self.y) & 0xFFFF

    def _adc(self, val: int) -> None:
        c = self._get_flag(FLAG_C)
        res = self.a + val + c
        self._set_flag(FLAG_V, bool(~(self.a ^ val) & (self.a ^ res) & 0x80))
        if self._get_flag(FLAG_D):
            lo = (self.a & 0x0F) + (val & 0x0F) + c
            hi = (self.a >> 4) + (val >> 4)
            if lo > 9:
                lo -= 10
                hi += 1
            self._set_flag(FLAG_C, hi > 9)
            if hi > 9:
                hi -= 10
            self.a = self._update_zn(((hi & 0x0F) << 4) | (lo & 0x0F))
        else:
            self._set_flag(FLAG_C, res > 0xFF)
            self.a = self._update_zn(res)

    def _sbc(self, val: int) -> None:
        c = self._get_flag(FLAG_C)
        borrow = 1 - c
        if self._get_flag(FLAG_D):
            lo = (self.a & 0x0F) - (val & 0x0F) - borrow
            hi = (self.a >> 4) - (val >> 4)
            if lo < 0:
                lo += 10
                hi -= 1
            self._set_flag(FLAG_C, hi >= 0)
            if hi < 0:
                hi += 10
            res_bin = self.a - val - borrow
            self._set_flag(FLAG_V, bool((self.a ^ val) & (self.a ^ res_bin) & 0x80))
            self.a = self._update_zn(((hi & 0x0F) << 4) | (lo & 0x0F))
        else:
            res = self.a - val - borrow
            self._set_flag(FLAG_C, res >= 0)
            self._set_flag(FLAG_V, bool((self.a ^ val) & (self.a ^ res) & 0x80))
            self.a = self._update_zn(res)

    def _cmp(self, reg: int, val: int) -> None:
        self._set_flag(FLAG_C, reg >= val)
        self._update_zn((reg - val) & 0xFF)

    def _branch(self, cond: bool) -> None:
        off = self._fetch8()
        if off & 0x80:
            off -= 256
        if cond:
            self.pc = (self.pc + off) & 0xFFFF
            self.cycles += 1

    def _asl_val(self, val: int) -> int:
        self._set_flag(FLAG_C, bool(val & 0x80))
        return self._update_zn((val << 1) & 0xFF)

    def _lsr_val(self, val: int) -> int:
        self._set_flag(FLAG_C, bool(val & 0x01))
        return self._update_zn(val >> 1)

    def _rol_val(self, val: int) -> int:
        c = self._get_flag(FLAG_C)
        self._set_flag(FLAG_C, bool(val & 0x80))
        return self._update_zn(((val << 1) | c) & 0xFF)

    def _ror_val(self, val: int) -> int:
        c = self._get_flag(FLAG_C) << 7
        self._set_flag(FLAG_C, bool(val & 0x01))
        return self._update_zn((val >> 1) | c)

    def step(self, stop_on_loop: bool = True) -> bool:
        """Esegue una singola istruzione 6502. Restituisce False se arrestato."""
        if self.halted:
            return False
        pc_before = self.pc
        op = self._fetch8()
        self.cycles += 2

        # Stop / Implied / Flags
        if op == 0x00:  # BRK
            self.halted = True
            self.halt_reason = "BRK"
            return False
        elif op == 0xEA:  # NOP
            pass
        elif op == 0x18: self._set_flag(FLAG_C, False)
        elif op == 0x38: self._set_flag(FLAG_C, True)
        elif op == 0x58: self._set_flag(FLAG_I, False)
        elif op == 0x78: self._set_flag(FLAG_I, True)
        elif op == 0xB8: self._set_flag(FLAG_V, False)
        elif op == 0xD8: self._set_flag(FLAG_D, False)
        elif op == 0xF8: self._set_flag(FLAG_D, True)
        # Transfers
        elif op == 0xAA: self.x = self._update_zn(self.a)
        elif op == 0xA8: self.y = self._update_zn(self.a)
        elif op == 0x8A: self.a = self._update_zn(self.x)
        elif op == 0x98: self.a = self._update_zn(self.y)
        elif op == 0xBA: self.x = self._update_zn(self.sp)
        elif op == 0x9A: self.sp = self.x
        # Stack
        elif op == 0x48: self._push(self.a)
        elif op == 0x68: self.a = self._update_zn(self._pull())
        elif op == 0x08: self._push(self.p | FLAG_B | FLAG_U)
        elif op == 0x28: self.p = (self._pull() & (~FLAG_B)) | FLAG_U
        # Inc/Dec registers
        elif op == 0xE8: self.x = self._update_zn(self.x + 1)
        elif op == 0xC8: self.y = self._update_zn(self.y + 1)
        elif op == 0xCA: self.x = self._update_zn(self.x - 1)
        elif op == 0x88: self.y = self._update_zn(self.y - 1)
        # Jumps / Subroutines
        elif op == 0x4C:  # JMP abs
            target = self._fetch16()
            if stop_on_loop and target == pc_before:
                self.pc = target
                self.halted = True
                self.halt_reason = "SELF_LOOP"
                return False
            self.pc = target
        elif op == 0x6C:  # JMP (ind)
            ptr = self._fetch16()
            lo = self.ram[ptr]
            hi = self.ram[(ptr & 0xFF00) | ((ptr + 1) & 0xFF)]
            self.pc = lo | (hi << 8)
        elif op == 0x20:  # JSR abs
            target = self._fetch16()
            ret = (self.pc - 1) & 0xFFFF
            self._push((ret >> 8) & 0xFF)
            self._push(ret & 0xFF)
            self.pc = target
            self.cycles += 4
        elif op == 0x60:  # RTS
            lo = self._pull()
            hi = self._pull()
            self.pc = ((lo | (hi << 8)) + 1) & 0xFFFF
            self.cycles += 4
        elif op == 0x40:  # RTI
            self.p = (self._pull() & (~FLAG_B)) | FLAG_U
            lo = self._pull()
            hi = self._pull()
            self.pc = lo | (hi << 8)
            self.cycles += 4
        # Branches
        elif op == 0x90: self._branch(not self._get_flag(FLAG_C))
        elif op == 0xB0: self._branch(bool(self._get_flag(FLAG_C)))
        elif op == 0xF0: self._branch(bool(self._get_flag(FLAG_Z)))
        elif op == 0xD0: self._branch(not self._get_flag(FLAG_Z))
        elif op == 0x30: self._branch(bool(self._get_flag(FLAG_N)))
        elif op == 0x10: self._branch(not self._get_flag(FLAG_N))
        elif op == 0x50: self._branch(not self._get_flag(FLAG_V))
        elif op == 0x70: self._branch(bool(self._get_flag(FLAG_V)))
        # Loads
        elif op == 0xA9: self.a = self._update_zn(self._fetch8())
        elif op == 0xA5: self.a = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB5: self.a = self._update_zn(self.ram[self._addr_zpx()])
        elif op == 0xAD: self.a = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBD: self.a = self._update_zn(self.ram[self._addr_absx()])
        elif op == 0xB9: self.a = self._update_zn(self.ram[self._addr_absy()])
        elif op == 0xA1: self.a = self._update_zn(self.ram[self._addr_indx()])
        elif op == 0xB1: self.a = self._update_zn(self.ram[self._addr_indy()])
        elif op == 0xA2: self.x = self._update_zn(self._fetch8())
        elif op == 0xA6: self.x = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB6: self.x = self._update_zn(self.ram[self._addr_zpy()])
        elif op == 0xAE: self.x = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBE: self.x = self._update_zn(self.ram[self._addr_absy()])
        elif op == 0xA0: self.y = self._update_zn(self._fetch8())
        elif op == 0xA4: self.y = self._update_zn(self.ram[self._addr_zp()])
        elif op == 0xB4: self.y = self._update_zn(self.ram[self._addr_zpx()])
        elif op == 0xAC: self.y = self._update_zn(self.ram[self._addr_abs()])
        elif op == 0xBC: self.y = self._update_zn(self.ram[self._addr_absx()])
        # Stores
        elif op == 0x85: self.ram[self._addr_zp()] = self.a
        elif op == 0x95: self.ram[self._addr_zpx()] = self.a
        elif op == 0x8D: self.ram[self._addr_abs()] = self.a
        elif op == 0x9D: self.ram[self._addr_absx()] = self.a
        elif op == 0x99: self.ram[self._addr_absy()] = self.a
        elif op == 0x81: self.ram[self._addr_indx()] = self.a
        elif op == 0x91: self.ram[self._addr_indy()] = self.a
        elif op == 0x86: self.ram[self._addr_zp()] = self.x
        elif op == 0x96: self.ram[self._addr_zpy()] = self.x
        elif op == 0x8E: self.ram[self._addr_abs()] = self.x
        elif op == 0x84: self.ram[self._addr_zp()] = self.y
        elif op == 0x94: self.ram[self._addr_zpx()] = self.y
        elif op == 0x8C: self.ram[self._addr_abs()] = self.y
        # ALU: ORA, AND, EOR, ADC, SBC
        elif op == 0x09: self.a = self._update_zn(self.a | self._fetch8())
        elif op == 0x05: self.a = self._update_zn(self.a | self.ram[self._addr_zp()])
        elif op == 0x15: self.a = self._update_zn(self.a | self.ram[self._addr_zpx()])
        elif op == 0x0D: self.a = self._update_zn(self.a | self.ram[self._addr_abs()])
        elif op == 0x1D: self.a = self._update_zn(self.a | self.ram[self._addr_absx()])
        elif op == 0x19: self.a = self._update_zn(self.a | self.ram[self._addr_absy()])
        elif op == 0x29: self.a = self._update_zn(self.a & self._fetch8())
        elif op == 0x25: self.a = self._update_zn(self.a & self.ram[self._addr_zp()])
        elif op == 0x35: self.a = self._update_zn(self.a & self.ram[self._addr_zpx()])
        elif op == 0x2D: self.a = self._update_zn(self.a & self.ram[self._addr_abs()])
        elif op == 0x3D: self.a = self._update_zn(self.a & self.ram[self._addr_absx()])
        elif op == 0x39: self.a = self._update_zn(self.a & self.ram[self._addr_absy()])
        elif op == 0x49: self.a = self._update_zn(self.a ^ self._fetch8())
        elif op == 0x45: self.a = self._update_zn(self.a ^ self.ram[self._addr_zp()])
        elif op == 0x4D: self.a = self._update_zn(self.a ^ self.ram[self._addr_abs()])
        elif op == 0x69: self._adc(self._fetch8())
        elif op == 0x65: self._adc(self.ram[self._addr_zp()])
        elif op == 0x75: self._adc(self.ram[self._addr_zpx()])
        elif op == 0x6D: self._adc(self.ram[self._addr_abs()])
        elif op == 0x7D: self._adc(self.ram[self._addr_absx()])
        elif op == 0x79: self._adc(self.ram[self._addr_absy()])
        elif op == 0xE9: self._sbc(self._fetch8())
        elif op == 0xE5: self._sbc(self.ram[self._addr_zp()])
        elif op == 0xF5: self._sbc(self.ram[self._addr_zpx()])
        elif op == 0xED: self._sbc(self.ram[self._addr_abs()])
        elif op == 0xFD: self._sbc(self.ram[self._addr_absx()])
        elif op == 0xF9: self._sbc(self.ram[self._addr_absy()])
        # Compare & BIT
        elif op == 0xC9: self._cmp(self.a, self._fetch8())
        elif op == 0xC5: self._cmp(self.a, self.ram[self._addr_zp()])
        elif op == 0xCD: self._cmp(self.a, self.ram[self._addr_abs()])
        elif op == 0xDD: self._cmp(self.a, self.ram[self._addr_absx()])
        elif op == 0xD9: self._cmp(self.a, self.ram[self._addr_absy()])
        elif op == 0xE0: self._cmp(self.x, self._fetch8())
        elif op == 0xE4: self._cmp(self.x, self.ram[self._addr_zp()])
        elif op == 0xEC: self._cmp(self.x, self.ram[self._addr_abs()])
        elif op == 0xC0: self._cmp(self.y, self._fetch8())
        elif op == 0xC4: self._cmp(self.y, self.ram[self._addr_zp()])
        elif op == 0xCC: self._cmp(self.y, self.ram[self._addr_abs()])
        elif op == 0x24:
            v = self.ram[self._addr_zp()]
            self._set_flag(FLAG_Z, (self.a & v) == 0)
            self._set_flag(FLAG_N, bool(v & 0x80))
            self._set_flag(FLAG_V, bool(v & 0x40))
        elif op == 0x2C:
            v = self.ram[self._addr_abs()]
            self._set_flag(FLAG_Z, (self.a & v) == 0)
            self._set_flag(FLAG_N, bool(v & 0x80))
            self._set_flag(FLAG_V, bool(v & 0x40))
        # Shifts / Rotates
        elif op == 0x0A: self.a = self._asl_val(self.a)
        elif op == 0x06:
            addr = self._addr_zp(); self.ram[addr] = self._asl_val(self.ram[addr])
        elif op == 0x0E:
            addr = self._addr_abs(); self.ram[addr] = self._asl_val(self.ram[addr])
        elif op == 0x4A: self.a = self._lsr_val(self.a)
        elif op == 0x46:
            addr = self._addr_zp(); self.ram[addr] = self._lsr_val(self.ram[addr])
        elif op == 0x4E:
            addr = self._addr_abs(); self.ram[addr] = self._lsr_val(self.ram[addr])
        elif op == 0x2A: self.a = self._rol_val(self.a)
        elif op == 0x26:
            addr = self._addr_zp(); self.ram[addr] = self._rol_val(self.ram[addr])
        elif op == 0x2E:
            addr = self._addr_abs(); self.ram[addr] = self._rol_val(self.ram[addr])
        elif op == 0x6A: self.a = self._ror_val(self.a)
        elif op == 0x66:
            addr = self._addr_zp(); self.ram[addr] = self._ror_val(self.ram[addr])
        elif op == 0x6E:
            addr = self._addr_abs(); self.ram[addr] = self._ror_val(self.ram[addr])
        # INC / DEC memory
        elif op == 0xE6:
            addr = self._addr_zp(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xF6:
            addr = self._addr_zpx(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xEE:
            addr = self._addr_abs(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xFE:
            addr = self._addr_absx(); self.ram[addr] = self._update_zn(self.ram[addr] + 1)
        elif op == 0xC6:
            addr = self._addr_zp(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xD6:
            addr = self._addr_zpx(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xCE:
            addr = self._addr_abs(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        elif op == 0xDE:
            addr = self._addr_absx(); self.ram[addr] = self._update_zn(self.ram[addr] - 1)
        else:
            raise NotImplementedError(f"Opcode non supportato da Mini6502Emulator: ${op:02X} a PC=${pc_before:04X}")

        self.instructions_executed += 1
        return True

    def run(self, max_instructions: int = 5000, stop_on_loop: bool = True) -> int:
        """Esegue fino a BRK, loop infinito JMP * o limite istruzioni."""
        count = 0
        while count < max_instructions and not self.halted:
            if not self.step(stop_on_loop=stop_on_loop):
                break
            count += 1
        if not self.halted and count >= max_instructions:
            self.halt_reason = "MAX_INSTRUCTIONS"
        return count

    def get_vic_state(self) -> Dict[str, int]:
        return {
            "border": self.ram[0xD020],
            "background": self.ram[0xD021],
            "d011": self.ram[0xD011],
            "d012": self.ram[0xD012],
            "d016": self.ram[0xD016],
            "d018": self.ram[0xD018],
            "spena": self.ram[0xD015],
        }

    def read_screen_text(self, row: int = 0, cols: int = 40, base: int = 0x0400) -> str:
        """Decodifica ScreenCode C64 in testo ASCII leggibile."""
        start = base + row * 40
        out = []
        for b in self.ram[start : start + cols]:
            if 1 <= b <= 26:
                out.append(chr(b + 64))
            elif 32 <= b <= 63:
                out.append(chr(b))
            else:
                out.append(" ")
        return "".join(out)


class GameAPI:
    """API unificata di test comportamentali (merge da C64GameEngine c64/test_api.py).

    Avvolge Mini6502Emulator offrendo primitive ad alto livello coerenti per
    test di regressione e parità tra Python e TypeScript.
    """

    PAL_CYCLES_PER_FRAME = 19_656

    def __init__(self, emulator: Optional[Mini6502Emulator] = None) -> None:
        self.emulator = emulator or Mini6502Emulator()
        self.frame_count = 0

    @classmethod
    def from_prg(cls, prg_path: Union[str, Path], entry_pc: Optional[int] = None) -> "GameAPI":
        """Crea una sessione GameAPI caricando un file .prg da disco."""
        data = Path(prg_path).read_bytes()
        return cls.from_bytes(data, entry_pc=entry_pc)

    @classmethod
    def from_bytes(cls, prg_bytes: bytes, entry_pc: Optional[int] = None) -> "GameAPI":
        """Crea una sessione GameAPI caricando un payload .prg in memoria."""
        emu = Mini6502Emulator()
        emu.load_prg(prg_bytes, entry_pc=entry_pc)
        return cls(emu)

    def peek(self, addr: int) -> int:
        return self.emulator.ram[addr & 0xFFFF]

    def poke(self, addr: int, value: int) -> None:
        self.emulator.ram[addr & 0xFFFF] = value & 0xFF

    def read_word(self, addr: int) -> int:
        lo = self.peek(addr)
        hi = self.peek((addr + 1) & 0xFFFF)
        return lo | (hi << 8)

    def hold_joystick(self, mask: int, port: int = 2) -> None:
        """Imposta i bit attivi-bassi di CIA1 ($DC00 porta 2, $DC01 porta 1).

        Esempio mask: 0x01 up, 0x02 down, 0x04 left, 0x08 right, 0x10 fire.
        """
        reg = 0xDC00 if port == 2 else 0xDC01
        self.poke(reg, (~mask) & 0xFF)

    def release_joystick(self, port: int = 2) -> None:
        reg = 0xDC00 if port == 2 else 0xDC01
        self.poke(reg, 0xFF)

    def sprite_pos(self, index: int) -> Dict[str, Any]:
        """Restituisce posizione (con MSB $D010), abilitazione e colore dello sprite."""
        idx = index & 0x07
        x_lo = self.peek(0xD000 + idx * 2)
        y = self.peek(0xD001 + idx * 2)
        msb = 1 if (self.peek(0xD010) & (1 << idx)) else 0
        enabled = bool(self.peek(0xD015) & (1 << idx))
        color = self.peek(0xD027 + idx) & 0x0F
        return {"x": x_lo | (msb << 8), "y": y, "enabled": enabled, "color": color}

    def run(self, max_instructions: int = 5000, stop_on_loop: bool = True) -> Dict[str, Any]:
        """Esegue il programma e restituisce uno snapshot completo dei registri e cicli."""
        executed = self.emulator.run(max_instructions=max_instructions, stop_on_loop=stop_on_loop)
        self.frame_count += 1
        return {
            "executed": executed,
            "pc": self.emulator.pc,
            "a": self.emulator.a,
            "x": self.emulator.x,
            "y": self.emulator.y,
            "sp": self.emulator.sp,
            "cycles": self.emulator.cycles,
            "halted": self.emulator.halted,
            "halt_reason": self.emulator.halt_reason,
        }

    def screen_text(self, row: int = 0, cols: int = 40, base: int = 0x0400) -> str:
        return self.emulator.read_screen_text(row=row, cols=cols, base=base)

    def budget(self) -> Dict[str, Any]:
        """Restituisce il budget cicli PAL stimato sul totale eseguito."""
        cycles = self.emulator.cycles
        pct = round((cycles / self.PAL_CYCLES_PER_FRAME) * 100.0, 2)
        return {
            "cycles": cycles,
            "pal_frame_budget": self.PAL_CYCLES_PER_FRAME,
            "frame_percent": pct,
            "active_sprites": bin(self.peek(0xD015)).count("1"),
            "pc": self.emulator.pc,
        }

