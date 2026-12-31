from c64lib.core import ProgramBuilder
from c64lib.subsystems import (
    ColorRAMAnimationManager,
    DoubleBufferManager,
    MIDIFileConverter,
    MIDINoteTable,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SIDVoice,
    SmoothFineScrollingManager,
    Waveform,
)


def test_double_buffer_and_fine_scroll():
    builder = ProgramBuilder()
    db = DoubleBufferManager(builder)
    assert db.SCREEN_B == 0x2000
    assert db.SCREEN_B != 0x0800
    db.init_double_buffer(default_charset_nibble=0x04)
    db.swap_buffers(default_charset_nibble=0x04)
    sc = SmoothFineScrollingManager(builder)
    sc.init_scrolling()
    sc.scroll_right()
    sc.scroll_left()
    sc.scroll_down()
    sc.scroll_up()
    sc.update_vic_registers()
    asm = builder.to_asm()
    assert "$D018" in asm
    assert "LDA #$84" in asm
    assert "$D011" in asm
    assert "$D016" in asm


def test_color_ram_animation():
    builder = ProgramBuilder()
    ca = ColorRAMAnimationManager(builder)
    ca.init_color_anim()
    ca.update_palette_cycle()
    ca.apply_biome_color_ram(0x05)
    assert "$D800" in builder.to_asm()


def test_sid_voices_sfx_and_raster_profiler():
    builder = ProgramBuilder()
    sid = SIDMaster(builder)
    sid.set_volume(15)
    v1 = SIDVoice(builder, 1)
    v1.set_adsr(0, 9, 0, 4)
    v1.play_note(0x1C32, Waveform.PULSE)

    sfx = SFXEnvelopeEngine(builder)
    sfx.trigger_laser_sfx()
    sfx.trigger_explosion_sfx()

    RasterCycleProfiler.emit_profile_start(builder, color_code=2)
    RasterCycleProfiler.emit_profile_end(builder, reset_color=0)
    asm = builder.to_asm()
    assert "$D418" in asm
    assert "$D404" in asm
    assert "$D020" in asm


def test_midi_note_table_converter_and_tracker(tmp_path):
    freq_a4 = MIDINoteTable.note_to_sid_freq("A-4")
    assert 7300 < freq_a4 < 7500
    assert MIDINoteTable.note_to_sid_freq("REST") == 0

    events = MIDIFileConverter.parse_midi_file(str(tmp_path / "missing.mid"))
    assert isinstance(events, list)

    builder = ProgramBuilder()
    irq = RasterInterruptManager(builder)
    tracker = SIDChiptuneTracker(builder, irq)
    tracker.load_track(2, "C-4:4 E-4:4 G-4:4")
    tracker.load_track(3, "C-2:8 G-2:8")
    tracker.init_chiptune()
    tracker.create_frame_irq_player(line=242)
    asm = builder.to_asm()
    assert "sid_polyphonic_tracker_isr" in asm
    assert "sid_v2_freq_lo:" in asm
    assert "LDA sid_v2_freq_lo,X" in asm
    assert "LDA sid_v3_freq_hi,X" in asm
    assert len(builder.data_blocks) == 4
    assert len(builder.data_blocks[0].elements[1].data) == 6
    tracker_midi = SIDChiptuneTracker(ProgramBuilder(), RasterInterruptManager(ProgramBuilder()))
    tracker_midi.load_midi_track(2, str(tmp_path / "missing.mid"))
