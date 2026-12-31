"""Esempio Layer 2: Raster Interrupt + Chiptune Tracker SID."""

from c64lib import (
    C64Game,
    RasterInterruptManager,
    SIDChiptuneTracker,
    SIDMaster,
    Simple6502Assembler,
)


def build() -> None:
    game = C64Game("RasterAudioDemo")
    sid = SIDMaster(game.builder)
    sid.set_volume(15)

    irq_mgr = RasterInterruptManager(game.builder)
    tracker = SIDChiptuneTracker(game.builder, irq_mgr)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")
    tracker.load_track(3, "C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)

    with game.main_loop():
        pass

    _, prg_path = Simple6502Assembler(game.builder).compile_to_prg("dist/raster_audio.prg")
    print(f"Generato: {prg_path}")


if __name__ == "__main__":
    build()
