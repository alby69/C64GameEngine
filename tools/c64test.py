#!/usr/bin/env python3
"""
Minimal C64 emulator used to smoke-test the C64 Game Engine + Space Invaders
build. It implements the 6502 instruction set, a 64 KB RAM, the VIC-II raster
register and the CIA 1 joystick/keyboard ports.

The test drives the game through its public behaviour:
  1. the title screen is rendered in screen RAM
  2. pressing FIRE starts a new game
  3. the swarm moves, the HUD shows the score and the lives
  4. the program never crashes (no illegal opcode, no runaway loop)
"""
import argparse
import sys
from typing import Optional, Tuple

MASK = 0xFFFF


class C64:
    def __init__(self, prg_path):
        self.mem = bytearray(0x10000)
        # Fake ROM area: the game never executes ROM, but writes/reads there
        # would otherwise look like open bus.
        for i in range(0xA000, 0x10000):
            self.mem[i] = 0xFF
        with open(prg_path, "rb") as fh:
            data = fh.read()
        load = data[0] | (data[1] << 8)
        for i, b in enumerate(data[2:]):
            self.mem[load + i] = b
        self.load_addr = load
        self.pc = 0
        self.a = self.x = self.y = 0
        self.sp = 0xFD
        self.c = self.z = self.i = self.d = self.v = self.n = 0
        self.raster = 0
        self.cycles = 0
        self.illegal = None
        self.joystick = 0xFF
        self.joystick1 = 0xFF           # joystick collegato in porta 1
        self.kbd_key: Optional[Tuple[int, int]] = None  # (riga, colonna) del tasto premuto
        self.kbd_row_mask = 0xFF     # ultima riga pilotata sulla porta A

    # ---------------- memory ----------------
    def read(self, addr):
        addr &= MASK
        if addr == 0xD012:               # VIC raster: il pennello avanza a ogni lettura
            self.raster = (self.raster + 1) & 0xFF
            return self.raster
        if addr == 0xDC00:               # porta A: righe tastiera / joystick 2
            # la direzione dei pin decide cosa si leggge:
            # in ingresso (DDR = 1) si legge il joystick, in uscita l'ultimo
            # valore scritto. CRA bit 2 forza l'uscita.
            ddr = self.mem[0xDC02]
            if (self.mem[0xDC0E] & 0x04) or not (ddr & 0x01):
                return self.mem[0xDC00]
            return self.joystick
        if addr == 0xDC01:               # porta B: colonne tastiera / joystick 1
            ddr = self.mem[0xDC03]
            if (self.mem[0xDC0F] & 0x04) or not (ddr & 0x01):
                return self.mem[0xDC01]
            val = 0xFF
            if self.kbd_key is not None:
                row, col = self.kbd_key
                # la riga selezionata e' quella con il bit a 0
                if not (self.kbd_row_mask & (1 << row)):
                    val &= ~(1 << col) & 0xFF
            # i pin del joystick 1 condividono le linee delle colonne
            return val & self.joystick1
        return self.mem[addr]

    def write(self, addr, val):
        addr &= MASK
        if addr == 0xDC00:               # la porta A guida le righe della tastiera
            self.kbd_row_mask = val
        self.mem[addr] = val & 0xFF

    # ---------------- helpers ----------------
    def getflags(self):
        return (self.n << 7) | (self.v << 6) | 0x20 | (self.d << 3) | \
               (self.i << 2) | (self.z << 1) | self.c

    def setflags(self, p):
        self.n = (p >> 7) & 1
        self.v = (p >> 6) & 1
        self.d = (p >> 3) & 1
        self.i = (p >> 2) & 1
        self.z = (p >> 1) & 1
        self.c = p & 1

    def setnz(self, v):
        v &= 0xFF
        self.z = 1 if v == 0 else 0
        self.n = (v >> 7) & 1
        return v

    def push(self, val):
        self.mem[0x100 + self.sp] = val & 0xFF
        self.sp = (self.sp - 1) & 0xFF

    def pop(self):
        self.sp = (self.sp + 1) & 0xFF
        return self.mem[0x100 + self.sp]

    # ---------------- cpu ----------------
    def maybe_fire_raster_irq(self):
        if (self.cycles % 63) == 0:
            self.raster = (self.raster + 1) & 0xFF
        if self.i == 0 and (self.mem[0xD01A] & 0x01) and (self.mem[0x0314] or self.mem[0x0315]):
            if self.raster == self.mem[0xD012]:
                self.mem[0xD019] |= 0x01
                self.push(self.pc >> 8)
                self.push(self.pc & 0xFF)
                self.push(self.getflags())
                self.i = 1
                self.pc = self.mem[0x0314] | (self.mem[0x0315] << 8)

    def step(self):
        self.maybe_fire_raster_irq()
        op = self.mem[self.pc]
        self.pc = (self.pc + 1) & MASK
        self.cycles += 1

        # addressing helpers
        def imm():
            v = self.mem[self.pc]
            self.pc = (self.pc + 1) & MASK
            return v

        def zp():
            v = self.mem[self.pc]
            self.pc = (self.pc + 1) & MASK
            return v

        def zpx():
            return (zp() + self.x) & 0xFF

        def zpy():
            return (zp() + self.y) & 0xFF

        def absa():
            lo = imm()
            hi = imm()
            return lo | (hi << 8)

        def absx():
            base = absa()
            return (base + self.x) & MASK

        def absy():
            base = absa()
            return (base + self.y) & MASK

        def indx():
            z = (zp() + self.x) & 0xFF
            return self.mem[z] | (self.mem[(z + 1) & 0xFF] << 8)

        def indy():
            z = zp()
            base = self.mem[z] | (self.mem[(z + 1) & 0xFF] << 8)
            return (base + self.y) & MASK

        def cmp_(reg, val):
            t = (reg - val) & 0x1FF
            self.c = 1 if reg >= val else 0
            self.z = 1 if (reg - val) & 0xFF == 0 else 0
            self.n = ((reg - val) & 0x80) >> 7

        if op == 0xEA:
            pass
        elif op == 0x78:
            self.i = 1
        elif op == 0x58:
            self.i = 0
        elif op == 0xD8:
            self.d = 0
        elif op == 0xF8:
            self.d = 1
        elif op == 0x18:
            self.c = 0
        elif op == 0x38:
            self.c = 1
        elif op == 0xB8:
            self.c = 0
        elif op == 0xD8:
            self.d = 0
        elif op == 0xA9:
            self.a = self.setnz(imm())
        elif op == 0xA5:
            self.a = self.setnz(self.read(zp()))
        elif op == 0xB5:
            self.a = self.setnz(self.read(zpx()))
        elif op == 0xAD:
            self.a = self.setnz(self.read(absa()))
        elif op == 0xBD:
            self.a = self.setnz(self.read(absx()))
        elif op == 0xB9:
            self.a = self.setnz(self.read(absy()))
        elif op == 0xA1:
            self.a = self.setnz(self.read(indx()))
        elif op == 0xB1:
            self.a = self.setnz(self.read(indy()))
        elif op == 0xA2:
            self.x = self.setnz(imm())
        elif op == 0xA6:
            self.x = self.setnz(self.read(zp()))
        elif op == 0xB6:
            self.x = self.setnz(self.read(zpy()))
        elif op == 0xAE:
            self.x = self.setnz(self.read(absa()))
        elif op == 0xBE:
            self.x = self.setnz(self.read(absy()))
        elif op == 0xA0:
            self.y = self.setnz(imm())
        elif op == 0xA4:
            self.y = self.setnz(self.read(zp()))
        elif op == 0xB4:
            self.y = self.setnz(self.read(zpx()))
        elif op == 0xAC:
            self.y = self.setnz(self.read(absa()))
        elif op == 0xBC:
            self.y = self.setnz(self.read(absx()))
        elif op == 0x85:
            self.write(zp(), self.a)
        elif op == 0x95:
            self.write(zpx(), self.a)
        elif op == 0x8D:
            self.write(absa(), self.a)
        elif op == 0x9D:
            self.write(absx(), self.a)
        elif op == 0x99:
            self.write(absy(), self.a)
        elif op == 0x81:
            self.write(indx(), self.a)
        elif op == 0x91:
            self.write(indy(), self.a)
        elif op == 0x86:
            self.write(zp(), self.x)
        elif op == 0x96:
            self.write(zpy(), self.x)
        elif op == 0x8E:
            self.write(absa(), self.x)
        elif op == 0x84:
            self.write(zp(), self.y)
        elif op == 0x94:
            self.write(zpx(), self.y)
        elif op == 0x8C:
            self.write(absa(), self.y)
        elif op in (0x69, 0x65, 0x75, 0x6D, 0x7D, 0x79, 0x61, 0x71):
            val = {
                0x69: imm, 0x65: lambda: self.read(zp()),
                0x75: lambda: self.read(zpx()), 0x6D: lambda: self.read(absa()),
                0x7D: lambda: self.read(absx()), 0x79: lambda: self.read(absy()),
                0x61: lambda: self.read(indx()), 0x71: lambda: self.read(indy()),
            }[op]()
            t = self.a + val + self.c
            self.v = (~(self.a ^ val) & (self.a ^ t) & 0x80) >> 7
            self.c = 1 if t > 0xFF else 0
            self.a = self.setnz(t)
        elif op in (0xE9, 0xE5, 0xF5, 0xED, 0xFD, 0xF9, 0xE1, 0xF1):
            val = {
                0xE9: imm, 0xE5: lambda: self.read(zp()),
                0xF5: lambda: self.read(zpx()), 0xED: lambda: self.read(absa()),
                0xFD: lambda: self.read(absx()), 0xF9: lambda: self.read(absy()),
                0xE1: lambda: self.read(indx()), 0xF1: lambda: self.read(indy()),
            }[op]()
            t = self.a - val - (1 - self.c)
            self.v = ((self.a ^ val) & (self.a ^ t) & 0x80) >> 7
            self.c = 1 if t >= 0 else 0
            self.a = self.setnz(t & 0xFF)
        elif op == 0x29:
            self.a = self.setnz(self.a & imm())
        elif op == 0x25:
            self.a = self.setnz(self.a & self.read(zp()))
        elif op == 0x35:
            self.a = self.setnz(self.a & self.read(zpx()))
        elif op == 0x2D:
            self.a = self.setnz(self.a & self.read(absa()))
        elif op == 0x3D:
            self.a = self.setnz(self.a & self.read(absx()))
        elif op == 0x39:
            self.a = self.setnz(self.a & self.read(absy()))
        elif op == 0x31:
            self.a = self.setnz(self.a & self.read(indy()))
        elif op == 0x09:
            self.a = self.setnz(self.a | imm())
        elif op == 0x05:
            self.a = self.setnz(self.a | self.read(zp()))
        elif op == 0x15:
            self.a = self.setnz(self.a | self.read(zpx()))
        elif op == 0x0D:
            self.a = self.setnz(self.a | self.read(absa()))
        elif op == 0x1D:
            self.a = self.setnz(self.a | self.read(absx()))
        elif op == 0x19:
            self.a = self.setnz(self.a | self.read(absy()))
        elif op == 0x11:
            self.a = self.setnz(self.a | self.read(indy()))
        elif op == 0x49:
            self.a = self.setnz(self.a ^ imm())
        elif op == 0x45:
            self.a = self.setnz(self.a ^ self.read(zp()))
        elif op == 0x55:
            self.a = self.setnz(self.a ^ self.read(zpx()))
        elif op == 0x4D:
            self.a = self.setnz(self.a ^ self.read(absa()))
        elif op == 0x5D:
            self.a = self.setnz(self.a ^ self.read(absx()))
        elif op == 0x59:
            self.a = self.setnz(self.a ^ self.read(absy()))
        elif op == 0x51:
            self.a = self.setnz(self.a ^ self.read(indy()))
        elif op == 0xC9:
            cmp_(self.a, imm())
        elif op == 0xC5:
            cmp_(self.a, self.read(zp()))
        elif op == 0xD5:
            cmp_(self.a, self.read(zpx()))
        elif op == 0xCD:
            cmp_(self.a, self.read(absa()))
        elif op == 0xDD:
            cmp_(self.a, self.read(absx()))
        elif op == 0xD9:
            cmp_(self.a, self.read(absy()))
        elif op == 0xD1:
            cmp_(self.a, self.read(indy()))
        elif op == 0xE0:
            cmp_(self.x, imm())
        elif op == 0xE4:
            cmp_(self.x, self.read(zp()))
        elif op == 0xEC:
            cmp_(self.x, self.read(absa()))
        elif op == 0xC0:
            cmp_(self.y, imm())
        elif op == 0xC4:
            cmp_(self.y, self.read(zp()))
        elif op == 0xCC:
            cmp_(self.y, self.read(absa()))
        elif op == 0x4A:
            self.c = self.a & 1
            self.a = self.setnz(self.a >> 1)
        elif op == 0x0A:
            self.c = (self.a >> 7) & 1
            self.a = self.setnz((self.a << 1) & 0xFF)
        elif op == 0x2A:
            carry = self.c
            self.c = (self.a >> 7) & 1
            self.a = self.setnz(((self.a << 1) | carry) & 0xFF)
        elif op == 0x6A:
            carry = self.c
            self.c = self.a & 1
            self.a = self.setnz((self.a >> 1) | (carry << 7))
        elif op == 0x48:
            self.push(self.a)
        elif op == 0x08:
            self.push(self.getflags() | 0x10)
        elif op == 0x68:
            self.a = self.setnz(self.pop())
        elif op == 0x28:
            self.setflags(self.pop())
        elif op == 0xDA:
            if self.i == 0:
                self.push(self.pc >> 8)
                self.push(self.pc & 0xFF)
                self.pc = self.mem[0xFFFE] | (self.mem[0xFFFF] << 8)
            else:
                self.illegal = "PHP/PLP"
        elif op == 0xFA:
            if self.i == 0:
                self.pc = self.pop() | (self.pop() << 8)
            else:
                self.illegal = "PLP"
        elif op == 0x20:
            lo = imm()
            hi = imm()
            ret = (hi << 8) | lo
            # Il 6502 spinge l'indirizzo dell'ultimo byte della JSR: l'RTS
            # aggiunge 1 per tornare all'istruzione successiva.
            self.push((self.pc - 1) >> 8)
            self.push((self.pc - 1) & 0xFF)
            self.pc = ret
        elif op == 0x60:
            lo = self.pop()
            hi = self.pop()
            self.pc = ((lo | (hi << 8)) + 1) & MASK
        elif op == 0x40:
            self.setflags(self.pop())
            lo = self.pop()
            hi = self.pop()
            self.pc = lo | (hi << 8)
        elif op == 0x00:
            self.illegal = "BRK"
        elif op == 0x4C:
            self.pc = absa()
        elif op == 0x6C:
            ptr = absa()
            lo = self.mem[ptr]
            hi = self.mem[(ptr & 0xFF00) | ((ptr + 1) & 0xFF)]
            self.pc = lo | (hi << 8)
        elif op == 0x20 + 0:
            pass
        elif op in (0x10, 0x30, 0x50, 0x70, 0x90, 0xB0, 0xD0, 0xF0):
            off = imm()
            if off > 127:
                off -= 256
            take = {
                0x10: self.n == 0,      # BPL
                0x30: self.n == 1,      # BMI
                0x50: self.v == 0,      # BVC
                0x70: self.v == 1,      # BVS
                0x90: self.c == 0,      # BCC
                0xB0: self.c == 1,      # BCS
                0xD0: self.z == 0,      # BNE
                0xF0: self.z == 1,      # BEQ
            }[op]
            if take:
                self.pc = (self.pc + off) & MASK
        elif op == 0x24:
            self.z = 1 if (self.a & self.read(zp())) == 0 else 0
        elif op == 0x2C:
            self.z = 1 if (self.a & self.read(absa())) == 0 else 0
        elif op == 0xE6:
            addr = zp()
            v = (self.read(addr) + 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xF6:
            addr = zpx()
            v = (self.read(addr) + 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xEE:
            addr = absa()
            v = (self.read(addr) + 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xFE:
            addr = absx()
            v = (self.read(addr) + 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xC6:
            addr = zp()
            v = (self.read(addr) - 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xD6:
            addr = zpx()
            v = (self.read(addr) - 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xCE:
            addr = absa()
            v = (self.read(addr) - 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op == 0xDE:
            addr = absx()
            v = (self.read(addr) - 1) & 0xFF
            self.write(addr, v)
            self.setnz(v)
        elif op in (0x06, 0x16, 0x0E, 0x1E):      # ASL
            addr = {0x06: lambda: zp(), 0x16: lambda: zpx(),
                    0x0E: lambda: absa(), 0x1E: lambda: absx()}[op]()
            v = self.read(addr)
            self.c = (v >> 7) & 1
            v = self.setnz((v << 1) & 0xFF)
            self.write(addr, v)
        elif op in (0x46, 0x56, 0x4E, 0x5E):      # LSR
            addr = {0x46: lambda: zp(), 0x56: lambda: zpx(),
                    0x4E: lambda: absa(), 0x5E: lambda: absx()}[op]()
            v = self.read(addr)
            self.c = v & 1
            v = self.setnz(v >> 1)
            self.write(addr, v)
        elif op in (0x26, 0x36, 0x2E, 0x3E):      # ROL
            addr = {0x26: lambda: zp(), 0x36: lambda: zpx(),
                    0x2E: lambda: absa(), 0x3E: lambda: absx()}[op]()
            v = self.read(addr)
            carry = self.c
            self.c = (v >> 7) & 1
            v = self.setnz(((v << 1) | carry) & 0xFF)
            self.write(addr, v)
        elif op in (0x66, 0x76, 0x6E, 0x7E):      # ROR
            addr = {0x66: lambda: zp(), 0x76: lambda: zpx(),
                    0x6E: lambda: absa(), 0x7E: lambda: absx()}[op]()
            v = self.read(addr)
            carry = self.c
            self.c = v & 1
            v = self.setnz((v >> 1) | (carry << 7))
            self.write(addr, v)
        elif op == 0xCA:
            self.x = self.setnz(self.x - 1)
        elif op == 0xE8:
            self.x = self.setnz(self.x + 1)
        elif op == 0x88:
            self.y = self.setnz(self.y - 1)
        elif op == 0xC8:
            self.y = self.setnz(self.y + 1)
        elif op == 0xAA:
            self.x = self.setnz(self.a)
        elif op == 0xA8:
            self.y = self.setnz(self.a)
        elif op == 0x8A:
            self.a = self.setnz(self.x)
        elif op == 0x98:
            self.a = self.setnz(self.y)
        elif op == 0xBA:
            self.x = self.setnz(self.sp)
        elif op == 0x9A:
            self.sp = self.x
        elif op in (0x0F, 0x2F, 0x4F, 0x6F, 0xAF, 0xCF, 0xEF):
            base = {
                0x0F: 0x00, 0x2F: 0x20, 0x4F: 0x40, 0x6F: 0x60,
                0xAF: 0x20, 0xCF: 0x40, 0xEF: 0x60}[op]
            if op == 0x0F:
                addr = absa()
                v = self.read(addr)
                v ^= ((1 << base) - 1) & 0xFF
                self.write(addr, v)
                self.setnz(v)
            elif op == 0x2F:
                addr = absa()
                v = self.read(addr) & ~(((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
            elif op == 0x4F:
                addr = absa()
                v = self.read(addr) | (((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
            elif op == 0x6F:
                addr = absx()
                v = self.read(addr) ^ (((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
            elif op == 0xAF:
                addr = absx()
                v = self.read(addr) & ~(((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
            elif op == 0xCF:
                addr = absx()
                v = self.read(addr) | (((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
            elif op == 0xEF:
                addr = absy()
                v = self.read(addr) ^ (((1 << base) - 1) & 0xFF)
                self.write(addr, v)
                self.setnz(v)
        else:
            self.illegal = "opcode $%02X at $%04X" % (op, (self.pc - 1) & MASK)
            raise RuntimeError(self.illegal)


def screen_text(mem, row, col, length):
    """Reads a screen-code string from screen RAM."""
    out = []
    for i in range(length):
        code = mem[0x0400 + row * 40 + col + i]
        out.append(code)
    return out


def decode_screen(codes):
    # PETSCII screen code -> ASCII (tabella standard del C64)
    table = {}
    for i in range(26):
        table[0x01 + i] = chr(ord('A') + i)
    table[0x00] = '@'
    table[0x20] = ' '
    for i in range(10):
        table[0x30 + i] = chr(ord('0') + i)
    table[0x3A] = ':'
    table[0x2D] = '-'
    table[0x2C] = ','
    table[0x2E] = '.'
    return ''.join(table.get(c, '?') for c in codes)


def run_frames(c64, loop_pc, n, joystick=0xFF, key=None):
    c64.joystick = joystick
    c64.kbd_key = key
    for _ in range(n):
        steps = 0
        while True:
            c64.step()
            steps += 1
            if c64.pc == loop_pc:
                break
            if steps > 2_000_000:
                print("FAIL: frame did not complete (runaway loop)")
                return False
    return True


def test_space_invaders(c64, symbols):
    loop_pc = symbols.get('si_main_loop')
    if loop_pc is None:
        print("FAIL: si_main_loop symbol not found")
        return 1

    print("== 1. titolo ==")
    if not run_frames(c64, loop_pc, 3):
        return 1
    title = decode_screen(screen_text(c64.mem, 5, 0, 27))
    press = decode_screen(screen_text(c64.mem, 12, 0, 31))
    print("   riga 5 :", title)
    print("   riga 12:", press)
    ok_title = "SPACE INVADERS" in title and "PRESS FIRE" in press

    print("== 2. avvio partita (FIRE premuto) ==")
    if not run_frames(c64, loop_pc, 3, joystick=0xCF):
        return 1
    state = c64.mem[0x20]
    print("   stato di gioco:", state, "(1 = in gioco)")
    ok_start = state == 1

    print("== 2b. avvio partita con la BARRA SPAZIATRICE ==")
    c64.mem[0x20] = 0
    if not run_frames(c64, loop_pc, 3, key=(4, 2)):
        return 1
    state_kbd = c64.mem[0x20]
    print("   stato di gioco:", state_kbd, "(1 = in gioco)")
    ok_start_kbd = state_kbd == 1

    print("== 2c. avvio partita con il joystick in PORTA 1 ==")
    c64.mem[0x20] = 0
    c64.joystick1 = 0xCF
    if not run_frames(c64, loop_pc, 3):
        return 1
    state_joy1 = c64.mem[0x20]
    c64.joystick1 = 0xFF
    print("   stato di gioco:", state_joy1, "(1 = in gioco)")
    ok_start_joy1 = state_joy1 == 1

    print("== 2d. movimento con la tastiera (tasto A) ==")
    x0 = c64.mem[0x22]
    if not run_frames(c64, loop_pc, 10, key=(2, 0)):
        return 1
    x1 = c64.mem[0x22]
    print("   X del cannone: %d -> %d" % (x0, x1))
    ok_keys = x1 < x0

    print("== 2e. nessun falso comando quando si usa la tastiera ==")
    x0 = c64.mem[0x22]
    c64.joystick1 = 0xDF
    if not run_frames(c64, loop_pc, 10, key=(2, 2)):
        return 1
    c64.joystick1 = 0xFF
    x1 = c64.mem[0x22]
    print("   X del cannone: %d -> %d (il tasto D muove a destra)" % (x0, x1))
    ok_no_cross = x1 > x0

    print("== 2f. movimento col joystick collegato in PORTA 1 ==")
    x0 = c64.mem[0x22]
    c64.joystick1 = 0xDB
    if not run_frames(c64, loop_pc, 10):
        return 1
    c64.joystick1 = 0xFF
    x1 = c64.mem[0x22]
    key = c64.mem[0x0320]
    print("   X del cannone: %d -> %d, tasto rilevato: $%02X" % (x0, x1, key))
    ok_joy1_move = x1 < x0 and key == 0

    print("== 3. HUD ==")
    score = decode_screen(screen_text(c64.mem, 1, 2, 4))
    lives = decode_screen(screen_text(c64.mem, 24, 9, 1))
    print("   punteggio:", score, " vite:", lives)
    ok_hud = score == "0000" and lives == "3"

    print("== 4. movimento dello sciame ==")
    swarm_x = c64.mem[0x2B]
    if not run_frames(c64, loop_pc, 120):
        return 1
    swarm_x2 = c64.mem[0x2B]
    print("   X sciame: %d -> %d" % (swarm_x, swarm_x2))
    ok_move = swarm_x2 != swarm_x

    print("== 5. sparo e collisione ==")
    if not run_frames(c64, loop_pc, 2, joystick=0xCF):
        return 1
    bullet_on = c64.mem[0x25]
    print("   proiettile attivo:", bullet_on)
    ok_shoot = bullet_on == 1

    print("== 6. collisione e punteggio ==")
    score_before = c64.mem[0x33] | (c64.mem[0x34] << 8)
    for _ in range(4):
        c64.mem[0x22] = (c64.mem[0x2B] + 8) & 0xFF
        run_frames(c64, loop_pc, 2, joystick=0xCF)
        run_frames(c64, loop_pc, 30, joystick=0xFF)
    score_after = c64.mem[0x33] | (c64.mem[0x34] << 8)
    print("   punteggio BCD: %02X%02X -> %02X%02X" % (
        score_before >> 8, score_before & 0xFF,
        score_after >> 8, score_after & 0xFF))
    ok_score = score_after != score_before

    print("== 7. 600 frame di gioco ==")
    if not run_frames(c64, loop_pc, 600):
        return 1
    print("   punteggio:", decode_screen(screen_text(c64.mem, 1, 2, 4)))
    print("   vite:", decode_screen(screen_text(c64.mem, 24, 9, 1)))
    print("   stato:", c64.mem[0x20])

    print("== 8. nessun opcode illegale ==")
    print("   istruzioni eseguite:", c64.cycles)

    ok = (ok_title and ok_start and ok_start_kbd and ok_start_joy1 and ok_keys
          and ok_no_cross and ok_joy1_move and ok_hud and ok_move and ok_shoot
          and ok_score)
    print()
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_asteroids(c64, symbols):
    loop_pc = symbols.get('ast_main_loop')
    if loop_pc is None:
        print("FAIL: ast_main_loop symbol not found")
        return 1

    print("== 1. titolo Asteroidi ==")
    if not run_frames(c64, loop_pc, 3):
        return 1
    screen_dump = "".join(decode_screen(screen_text(c64.mem, r, 0, 40)) for r in range(25))
    ok_title = "ASTEROID" in screen_dump
    print("   titolo rilevato:", ok_title)

    print("== 2. avvio partita con FIRE ==")
    if not run_frames(c64, loop_pc, 4, joystick=0xEF):
        return 1
    state = c64.mem[symbols.get('AST_STATE', 0x20)]
    print("   AST_STATE:", state, "(1 = in gioco)")
    ok_start = state == 1

    print("== 3. rotazione, spinta e multiplexer $C108 ==")
    ang_before = c64.mem[symbols.get('AST_SANG', 0x22)]
    if not run_frames(c64, loop_pc, 15, joystick=0xF7):  # RIGHT
        return 1
    ang_after = c64.mem[symbols.get('AST_SANG', 0x22)]
    vcount = c64.mem[symbols.get('MUX_VCOUNT', 0xC108)]
    print("   angolo nave: %d -> %d, sprite mux attivi: %d" % (ang_before, ang_after, vcount))
    ok_rot = ang_before != ang_after and vcount >= 1

    print("== 4. 120 frame e nessun opcode illegale ==")
    if not run_frames(c64, loop_pc, 120):
        return 1
    print("   istruzioni eseguite:", c64.cycles)

    ok = ok_title and ok_start and ok_rot
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_frog(c64, symbols):
    loop_pc = symbols.get('frog_main_loop')
    if loop_pc is None:
        print("FAIL: frog_main_loop symbol not found")
        return 1

    print("== 1. titolo Frog (tilemap_draw_screen) ==")
    if not run_frames(c64, loop_pc, 3):
        return 1
    row4 = decode_screen(screen_text(c64.mem, 4, 0, 40))
    row23 = decode_screen(screen_text(c64.mem, 23, 0, 40))
    print("   riga 4 :", row4.strip())
    print("   riga 23:", row23.strip())
    ok_title = ("F R O G" in row4) and ("PREMI FUOCO" in row23)

    print("== 2. avvio partita con FIRE ==")
    if not run_frames(c64, loop_pc, 2, joystick=0xEF):
        return 1
    state = c64.mem[symbols.get('FROG_STATE', 0x20)]
    print("   FROG_STATE:", state, "(1 = in gioco)")
    ok_start = state == 1

    print("== 3. raster_lanes IRQ e attesa cooldown ==")
    frm_before = c64.mem[symbols.get('RASTER_FRM', 0x0367)]
    if not run_frames(c64, loop_pc, 12, joystick=0xFF):
        return 1
    frm_after = c64.mem[symbols.get('RASTER_FRM', 0x0367)]
    print("   RASTER_FRM: %d -> %d" % (frm_before, frm_after))
    ok_raster = frm_after != frm_before

    print("== 4. salto su (JOY_UP) e punteggio BCD ==")
    fu_before = c64.mem[symbols.get('FROG_FU', 0x25)]
    score_before = c64.mem[symbols.get('FROG_SCORE_0', 0x3E)]
    if not run_frames(c64, loop_pc, 6, joystick=0xFE):
        return 1
    if not run_frames(c64, loop_pc, 6, joystick=0xFF):
        return 1
    fu_after = c64.mem[symbols.get('FROG_FU', 0x25)]
    score_after = c64.mem[symbols.get('FROG_SCORE_0', 0x3E)]
    print("   riga FROG_FU: %d -> %d, FROG_SCORE_0: $%02X -> $%02X" % (
        fu_before, fu_after, score_before, score_after))
    ok_hop = (fu_before == 11) and (fu_after == 10) and (score_after == 0x10)

    print("== 5. 120 frame e nessun opcode illegale ==")
    if not run_frames(c64, loop_pc, 120):
        return 1
    print("   istruzioni eseguite:", c64.cycles)

    ok = ok_title and ok_start and ok_raster and ok_hop
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_donkey_kong(c64, symbols):
    loop_pc = symbols.get('dk_main_loop')
    if loop_pc is None:
        print("FAIL: dk_main_loop symbol not found")
        return 1

    print("== 1. titolo Donkey Kong (25m) ==")
    if not run_frames(c64, loop_pc, 4):
        return 1
    screen_dump = "".join(decode_screen(screen_text(c64.mem, r, 0, 40)) for r in range(25))
    ok_title = "DONKEY KONG" in screen_dump and c64.mem[symbols.get('MUX_VCOUNT', 0xC108)] >= 4
    print("   titolo rilevato:", ok_title)

    print("== 2. avvio partita con FIRE ==")
    if not run_frames(c64, loop_pc, 1, joystick=0xEF):
        return 1
    if not run_frames(c64, loop_pc, 1, joystick=0xFF):
        return 1
    state = c64.mem[symbols.get('DK_STATE', 0x20)]
    px0 = c64.mem[symbols.get('PPLY_X_LO', 0x0391)]
    py0 = c64.mem[symbols.get('PPLY_Y', 0x0393)]
    print("   DK_STATE:", state, "spawn:", px0, py0)
    ok_start = state == 1 and px0 == 72 and py0 == 205

    print("== 3. camminata destra (JOY_RIGHT) ==")
    if not run_frames(c64, loop_pc, 15, joystick=0xF7):
        return 1
    px1 = c64.mem[symbols.get('PPLY_X_LO', 0x0391)]
    print("   PPLY_X_LO: %d -> %d" % (px0, px1))
    ok_walk = px1 > px0

    print("== 4. salto parabolico (JOY_FIRE) ==")
    if not run_frames(c64, loop_pc, 4, joystick=0xEF):
        return 1
    pstate_jmp = c64.mem[symbols.get('PPLY_STATE', 0x0390)]
    py_jmp = c64.mem[symbols.get('PPLY_Y', 0x0393)]
    print("   PPLY_STATE:", pstate_jmp, "PPLY_Y:", py_jmp)
    ok_jump = pstate_jmp == 3 and py_jmp < py0

    print("== 5. blocco scala rotta vs scala normale ==")
    # Attende atterraggio poi verifica attributo mappa rotta ($03) a (row=20, col=8) e normale ($02) a (row=20, col=32)
    if not run_frames(c64, loop_pc, 35, joystick=0xFF):
        return 1
    attr_ptr = c64.mem[0x0382] | (c64.mem[0x0383] << 8)
    broken_attr = c64.mem[attr_ptr + 20 * 40 + 8] if attr_ptr else 0
    normal_attr = c64.mem[attr_ptr + 20 * 40 + 32] if attr_ptr else 0
    print("   attr rotta:", broken_attr, "attr normale:", normal_attr)
    ok_ladders = broken_attr == 3 and normal_attr == 2

    print("== 6. spawn barili in object_pool + 180 frame ==")
    if not run_frames(c64, loop_pc, 180, joystick=0xFF):
        return 1
    pool_n = c64.mem[symbols.get('POOL_ACTIVE_N', 0x0385)]
    mux_n = c64.mem[symbols.get('MUX_VCOUNT', 0xC108)]
    print("   POOL_ACTIVE_N:", pool_n, "MUX_VCOUNT:", mux_n, "cicli:", c64.cycles)
    ok_pool = pool_n >= 1 and mux_n >= 7

    ok = ok_title and ok_start and ok_walk and ok_jump and ok_ladders and ok_pool
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_f1(c64, symbols):
    loop_pc = symbols.get('f1_main_loop')
    if loop_pc is None:
        print("FAIL: f1_main_loop symbol not found")
        return 1

    print("== 1. titolo Formula 1 ==")
    if not run_frames(c64, loop_pc, 3):
        return 1
    screen_dump = "".join(decode_screen(screen_text(c64.mem, r, 0, 40)) for r in range(25))
    state0 = c64.mem[symbols.get('F1_STATE', 0x20)]
    print("   F1_STATE:", state0, "titolo:", "FORMULA 1" in screen_dump)
    ok_title = state0 == 0 and ("FORMULA 1" in screen_dump)

    print("== 2. menu selezione circuito e scuderia ==")
    if not run_frames(c64, loop_pc, 2, joystick=0xEF):  # FIRE
        return 1
    state1 = c64.mem[symbols.get('F1_STATE', 0x20)]
    if not run_frames(c64, loop_pc, 2, joystick=0xFF):
        return 1
    circ0 = c64.mem[symbols.get('F1_CIRCUIT', 0x25)]
    if not run_frames(c64, loop_pc, 2, joystick=0xFD):  # DOWN -> circuit+1
        return 1
    circ1 = c64.mem[symbols.get('F1_CIRCUIT', 0x25)]
    print("   F1_STATE:", state1, "F1_CIRCUIT:", circ0, "->", circ1)
    ok_menu = state1 == 1 and circ1 != circ0

    print("== 3. avvio gara, sterzo e accelerazione ==")
    if not run_frames(c64, loop_pc, 2, joystick=0xEF):  # FIRE -> race
        return 1
    state2 = c64.mem[symbols.get('F1_STATE', 0x20)]
    px0 = c64.mem[symbols.get('F1_PLAYER_X', 0x2B)]
    if not run_frames(c64, loop_pc, 6, joystick=0xF7):  # RIGHT
        return 1
    px1 = c64.mem[symbols.get('F1_PLAYER_X', 0x2B)]
    spd0 = c64.mem[symbols.get('F1_SPEED', 0x23)]
    if not run_frames(c64, loop_pc, 6, joystick=0xFE):  # UP -> accel
        return 1
    spd1 = c64.mem[symbols.get('F1_SPEED', 0x23)]
    print("   F1_STATE:", state2, "X:", px0, "->", px1, "SPEED:", spd0, "->", spd1)
    ok_race = state2 == 2 and px1 > px0 and spd1 > spd0

    print("== 4. 90 frame di gara senza errori ==")
    if not run_frames(c64, loop_pc, 90):
        return 1
    print("   cicli eseguiti:", c64.cycles)

    ok = ok_title and ok_menu and ok_race
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_caverne(c64, symbols):
    loop_pc = symbols.get('caverne_loop')
    if loop_pc is None:
        print("FAIL: caverne_loop symbol not found")
        return 1

    print("== 1. titolo Caverne Perdute ==")
    if not run_frames(c64, loop_pc, 3):
        return 1
    screen_dump = "".join(decode_screen(screen_text(c64.mem, r, 0, 40)) for r in range(25))
    state0 = c64.mem[symbols.get('CAVERNE_STATE', 0x20)]
    print("   CAVERNE_STATE:", state0, "titolo:", "CAVERNE" in screen_dump)
    ok_title = state0 == 0 and ("CAVERNE" in screen_dump)

    print("== 2. avvio partita con FIRE e HP iniziali ==")
    if not run_frames(c64, loop_pc, 2, joystick=0xEF):  # FIRE
        return 1
    state1 = c64.mem[symbols.get('CAVERNE_STATE', 0x20)]
    hp = c64.mem[symbols.get('CAVERNE_HP', 0x22)]
    print("   CAVERNE_STATE:", state1, "HP:", hp)
    ok_start = state1 == 1 and hp == 5

    print("== 3. movimento 4-direzioni giocatore ==")
    px0 = c64.mem[symbols.get('CAVERNE_PLAYER_X', 0x26)]
    py0 = c64.mem[symbols.get('CAVERNE_PLAYER_Y', 0x28)]
    if not run_frames(c64, loop_pc, 5, joystick=0xF7):  # RIGHT
        return 1
    if not run_frames(c64, loop_pc, 5, joystick=0xFD):  # DOWN
        return 1
    px1 = c64.mem[symbols.get('CAVERNE_PLAYER_X', 0x26)]
    py1 = c64.mem[symbols.get('CAVERNE_PLAYER_Y', 0x28)]
    print("   X:", px0, "->", px1, "Y:", py0, "->", py1)
    ok_move = px1 > px0 and py1 > py0

    print("== 4. 90 frame di esplorazione senza errori ==")
    if not run_frames(c64, loop_pc, 90):
        return 1
    print("   cicli eseguiti:", c64.cycles)

    ok = ok_title and ok_start and ok_move
    print("RISULTATO:", "TUTTI I TEST SUPERATI" if ok else "FALLITO")
    return 0 if ok else 1


def test_hello(c64, symbols):
    loop_pc = symbols.get('hello_loop') or symbols.get('hello_main_loop')
    if loop_pc is None:
        print("FAIL: hello_loop symbol not found")
        return 1
    if not run_frames(c64, loop_pc, 10):
        return 1
    dump = "".join(decode_screen(screen_text(c64.mem, r, 0, 40)) for r in range(25))
    ok = "CIAO" in dump
    print("Hello smoke test:", "OK" if ok else "FAIL", "cycles=", c64.cycles)
    return 0 if ok else 1


def test_generic(c64, symbols):
    loop_sym = next((k for k in symbols if k.endswith('_main_loop') or k.endswith('_loop')), None)
    if loop_sym is None:
        print("FAIL: nessuna label *_main_loop o *_loop trovata nei simboli")
        return 1
    loop_pc = symbols[loop_sym]
    if not run_frames(c64, loop_pc, 30):
        return 1
    print("Generic smoke test (%s): OK (30 frame, %d cicli)" % (loop_sym, c64.cycles))
    return 0


def main():
    parser = argparse.ArgumentParser(description="Smoke test 6502 per giochi C64 Game Engine")
    parser.add_argument("prg", help="Percorso del file .prg compilato")
    parser.add_argument("symbols", nargs="?", default="", help="File dei simboli ACME (-l)")
    parser.add_argument(
        "--game",
        default="auto",
        help="Slug gioco (auto, space-invaders, asteroids, frog, f1, donkey-kong, caverne, hello)",
    )
    args = parser.parse_args()

    c64 = C64(args.prg)
    c64.joystick = 0xFF
    c64.pc = 0x0810

    symbols = {}
    if args.symbols:
        try:
            with open(args.symbols, encoding='utf-8', errors='replace') as fh:
                for line in fh:
                    if '=' not in line:
                        continue
                    name = line.split('=')[0].strip()
                    val = line.split('=')[1].split(';')[0].strip()
                    if name and val.startswith('$'):
                        symbols[name] = int(val[1:], 16)
        except FileNotFoundError:
            pass

    game = args.game
    if game == "auto":
        if "si_main_loop" in symbols:
            game = "space-invaders"
        elif "ast_main_loop" in symbols:
            game = "asteroids"
        elif "frog_main_loop" in symbols:
            game = "frog"
        elif "f1_main_loop" in symbols:
            game = "f1"
        elif "dk_main_loop" in symbols:
            game = "donkey-kong"
        elif "caverne_loop" in symbols:
            game = "caverne"
        elif "hello_loop" in symbols or "hello_main_loop" in symbols:
            game = "hello"
        else:
            game = "generic"

    if game == "space-invaders":
        return test_space_invaders(c64, symbols)
    if game == "asteroids":
        return test_asteroids(c64, symbols)
    if game == "frog":
        return test_frog(c64, symbols)
    if game == "f1":
        return test_f1(c64, symbols)
    if game == "donkey-kong":
        return test_donkey_kong(c64, symbols)
    if game == "caverne":
        return test_caverne(c64, symbols)
    if game == "hello":
        return test_hello(c64, symbols)
    return test_generic(c64, symbols)


if __name__ == "__main__":
    sys.exit(main())
