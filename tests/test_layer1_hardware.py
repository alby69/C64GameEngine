import pytest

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
