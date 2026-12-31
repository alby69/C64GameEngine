"""Test Fase A merge C64GameEngine: GameAPI, parser stub SYS, engine/ e games/."""

import json
from pathlib import Path

from c64lib import (
    C64Game,
    GameAPI,
    Simple6502Assembler,
    Sprite,
    parse_basic_sys_entry,
)

ROOT = Path(__file__).resolve().parents[1]


def _make_basic_stub_prg(sys_addr: int, payload: bytes = b"\x00") -> bytes:
    """Costruisce un PRG minimo con stub BASIC '10 SYS <sys_addr>'."""
    digits = str(sys_addr).encode("ascii")
    line = b"\x0B\x08\x0A\x00\x9E" + digits + b"\x00\x00\x00"
    return bytes([0x01, 0x08]) + line + payload


def test_parse_basic_sys_entry_supports_2061_and_2064():
    assert parse_basic_sys_entry(_make_basic_stub_prg(2061)) == 0x080D
    assert parse_basic_sys_entry(_make_basic_stub_prg(2064)) == 0x0810
    # Payload senza stub BASIC: usa load address diretto
    raw_cart = bytes([0x09, 0x80, 0xEA, 0x00])
    assert parse_basic_sys_entry(raw_cart) == 0x8009


def test_game_api_executes_prg_and_inspects_sprite_and_budget(tmp_path):
    game = C64Game("GameAPITest")
    game.disable_interrupts()
    game.border_color = 2
    game.background_color = 6

    spr = Sprite(game.builder, index=0)
    spr.enable()
    spr.set_color(7)
    spr.set_position(x=300, y=140)

    with game.main_loop():
        pass

    prg_path = tmp_path / "game_api_test.prg"
    Simple6502Assembler(game.builder).compile_to_prg(prg_path)

    api = GameAPI.from_prg(prg_path)
    api.hold_joystick(0x10 | 0x08)  # fire + right
    assert api.peek(0xDC00) == (~0x18 & 0xFF)
    api.release_joystick()
    assert api.peek(0xDC00) == 0xFF

    snap = api.run(max_instructions=200)
    assert snap["halted"] is True
    assert snap["halt_reason"] == "SELF_LOOP"
    assert api.peek(0xD020) == 2
    assert api.peek(0xD021) == 6

    pos = api.sprite_pos(0)
    assert pos["enabled"] is True
    assert pos["x"] == 300
    assert pos["y"] == 140
    assert pos["color"] == 7

    budget = api.budget()
    assert budget["cycles"] > 0
    assert budget["active_sprites"] == 1
    assert budget["pal_frame_budget"] == 19_656


def test_engine_modules_tsv_all_present_and_irq_implemented():
    tsv = ROOT / "engine" / "modules.tsv"
    assert tsv.is_file()

    module_count = 0
    for line in tsv.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith("module\t"):
            continue
        mod_name = s.split("\t", 1)[0]
        ext = ".inc" if mod_name in {"macros", "engine_api", "c64assert"} else ".asm"
        mod_file = ROOT / "engine" / f"{mod_name}{ext}"
        assert mod_file.is_file(), f"Modulo mancante: {mod_file}"
        assert mod_file.stat().st_size > 0, f"Modulo vuoto: {mod_file}"
        module_count += 1

    assert module_count >= 20

    irq_text = (ROOT / "engine" / "irq.asm").read_text(encoding="utf-8")
    for label in ("irq_init:", "irq_register:", "irq_clear:", "irq_restore:", "irq_handler:"):
        assert label in irq_text

    engine_asm = (ROOT / "engine" / "engine.asm").read_text(encoding="utf-8")
    assert "ENGINE_USE_IRQ" in engine_asm

    hw_inc = (ROOT / "engine" / "c64hw.inc").read_text(encoding="utf-8")
    assert "IRQ_CB_LO" in hw_inc and "IRQ_OLD_HI" in hw_inc


def test_all_eight_imported_games_have_valid_project_json():
    expected = {
        "asteroids",
        "caverne",
        "donkey-kong",
        "f1",
        "frog",
        "hello",
        "pipe-mania",
        "space-invaders",
    }
    games_dir = ROOT / "games"
    found = {p.name for p in games_dir.iterdir() if p.is_dir()}
    assert expected.issubset(found)

    for game_name in sorted(expected):
        proj_file = games_dir / game_name / "project.json"
        assert proj_file.is_file(), f"Manca {proj_file}"
        data = json.loads(proj_file.read_text(encoding="utf-8"))
        assert "projectName" in data
        asm_files = list((games_dir / game_name).glob("*.asm"))
        assert asm_files, f"Nessun sorgente .asm in games/{game_name}"
