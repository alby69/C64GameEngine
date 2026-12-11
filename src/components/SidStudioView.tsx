import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Music, Play, Sliders, Square, Volume2 } from 'lucide-react';
import {
  playSidAudioPreset,
  playSidPresetSfx,
  playSidVoice,
  SID_AUDIO_CATALOG,
  sidFreqToHz,
  SidAudioPreset,
  SidFilterConfig,
  SidFilterMode,
  SidPresetKind,
  SidWaveform,
} from '../utils/sidAudio';

interface SeqNoteOption {
  label: string;
  hi: number;
  lo: number;
}

const NOTE_PALETTE: SeqNoteOption[] = [
  { label: 'Pausa', hi: 0x00, lo: 0x00 },
  { label: 'C-3', hi: 0x08, lo: 0x93 },
  { label: 'D-3', hi: 0x09, lo: 0xa2 },
  { label: 'E-3', hi: 0x0a, lo: 0xd0 },
  { label: 'F-3', hi: 0x0b, lo: 0x75 },
  { label: 'G-3', hi: 0x0c, lo: 0xda },
  { label: 'A-3', hi: 0x0e, lo: 0x6b },
  { label: 'B-3', hi: 0x10, lo: 0x2c },
  { label: 'C-4', hi: 0x11, lo: 0x25 },
  { label: 'E-4', hi: 0x15, lo: 0xa0 },
  { label: 'G-4', hi: 0x19, lo: 0xb4 },
];

interface SeqStep {
  noteIdx: number;
  dur: number;
}

const DEFAULT_TRACK_LEAD: SeqStep[] = [
  { noteIdx: 8, dur: 1 },
  { noteIdx: 9, dur: 1 },
  { noteIdx: 10, dur: 1 },
  { noteIdx: 9, dur: 1 },
  { noteIdx: 8, dur: 1 },
  { noteIdx: 6, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 3, dur: 1 },
  { noteIdx: 8, dur: 1 },
  { noteIdx: 9, dur: 1 },
  { noteIdx: 10, dur: 1 },
  { noteIdx: 8, dur: 1 },
  { noteIdx: 7, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 3, dur: 1 },
  { noteIdx: 0, dur: 1 },
];

const DEFAULT_TRACK_CHORD: SeqStep[] = [
  { noteIdx: 5, dur: 2 },
  { noteIdx: 0, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 6, dur: 2 },
  { noteIdx: 0, dur: 1 },
  { noteIdx: 6, dur: 1 },
  { noteIdx: 5, dur: 2 },
  { noteIdx: 0, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 4, dur: 2 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 0, dur: 1 },
  { noteIdx: 3, dur: 2 },
  { noteIdx: 0, dur: 2 },
  { noteIdx: 0, dur: 1 },
  { noteIdx: 0, dur: 1 },
];

const DEFAULT_TRACK_BASS: SeqStep[] = [
  { noteIdx: 1, dur: 1 },
  { noteIdx: 3, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 1, dur: 1 },
  { noteIdx: 4, dur: 1 },
  { noteIdx: 6, dur: 1 },
  { noteIdx: 4, dur: 1 },
  { noteIdx: 2, dur: 1 },
  { noteIdx: 1, dur: 1 },
  { noteIdx: 3, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 1, dur: 1 },
  { noteIdx: 5, dur: 1 },
  { noteIdx: 3, dur: 1 },
  { noteIdx: 1, dur: 1 },
  { noteIdx: 0, dur: 1 },
];

const SFX_LIST: { id: SidPresetKind; label: string }[] = [
  { id: 'laser', label: 'SID_SFX_LASER' },
  { id: 'explosion', label: 'SID_SFX_EXPLOSION' },
  { id: 'ufo', label: 'SID_SFX_UFO' },
  { id: 'blip', label: 'SID_SFX_BLIP' },
  { id: 'thrust', label: 'SID_SFX_THRUST' },
  { id: 'hyperspace', label: 'SID_SFX_HYPERSPACE' },
  { id: 'beat_lo', label: 'SID_SFX_BEAT_LO' },
  { id: 'beat_hi', label: 'SID_SFX_BEAT_HI' },
];

export const SidStudioView: React.FC = () => {
  const [voice, setVoice] = useState(0);
  const [waveform, setWaveform] = useState<SidWaveform>('sawtooth');
  const [freqHi, setFreqHi] = useState(0x18);
  const [freqLo, setFreqLo] = useState(0x40);
  const [attack, setAttack] = useState(0);
  const [decay, setDecay] = useState(6);
  const [sustain, setSustain] = useState(8);
  const [release, setRelease] = useState(4);
  const [volume, setVolume] = useState(15);

  // Filtro Risonante SID ($D415-$D418)
  const [filterMode, setFilterMode] = useState<SidFilterMode>('lowpass');
  const [filterCutoff, setFilterCutoff] = useState(920);
  const [filterRes, setFilterRes] = useState(6);
  const [filterRouting, setFilterRouting] = useState<number>(0x07); // Voci 0, 1, 2

  // Sequencer Multi-Traccia 3 Voci
  const [tracks, setTracks] = useState<[SeqStep[], SeqStep[], SeqStep[]]>([
    DEFAULT_TRACK_LEAD,
    DEFAULT_TRACK_CHORD,
    DEFAULT_TRACK_BASS,
  ]);
  const [activeTrackIdx, setActiveTrackIdx] = useState<0 | 1 | 2>(0);
  const [trackWaveforms, setTrackWaveforms] = useState<[SidWaveform, SidWaveform, SidWaveform]>([
    'pulse',
    'triangle',
    'sawtooth',
  ]);
  const [seqSpeed, setSeqSpeed] = useState(6);
  const [seqPlaying, setSeqPlaying] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const [asmTab, setAsmTab] = useState<'voice' | 'music1' | 'music3'>('music3');
  const [copied, setCopied] = useState(false);
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'sfx' | 'music'>('all');
  const [loadedPresetName, setLoadedPresetName] = useState<string | null>(null);

  const seqTimerRef = useRef<number | null>(null);

  const filteredAudioCatalog = useMemo(
    () =>
      catalogFilter === 'all'
        ? SID_AUDIO_CATALOG
        : SID_AUDIO_CATALOG.filter((p) => p.category === catalogFilter),
    [catalogFilter]
  );

  const handleApplyCatalogPreset = (preset: SidAudioPreset) => {
    setWaveform(preset.voice.waveform);
    setFreqHi(preset.voice.freqHi);
    setFreqLo(preset.voice.freqLo);
    setAttack((preset.voice.ad >> 4) & 0x0f);
    setDecay(preset.voice.ad & 0x0f);
    setSustain((preset.voice.sr >> 4) & 0x0f);
    setRelease(preset.voice.sr & 0x0f);
    if (preset.voice.filter) {
      setFilterMode(preset.voice.filter.mode);
      setFilterCutoff(preset.voice.filter.cutoff);
      setFilterRes(preset.voice.filter.resonance);
    }
    if (preset.category === 'music' && preset.sequence) {
      setTracks([
        preset.sequence.lead.map((s) => ({ ...s })),
        preset.sequence.chord.map((s) => ({ ...s })),
        preset.sequence.bass.map((s) => ({ ...s })),
      ]);
      setTrackWaveforms([...preset.sequence.waveforms]);
      setSeqSpeed(preset.sequence.speed);
      setAsmTab('music3');
    } else {
      setAsmTab('voice');
    }
    setLoadedPresetName(preset.name);
    playSidAudioPreset(preset, volume);
  };

  const adByte = ((attack & 0x0f) << 4) | (decay & 0x0f);
  const srByte = ((sustain & 0x0f) << 4) | (release & 0x0f);
  const hz = useMemo(() => sidFreqToHz(freqHi, freqLo), [freqHi, freqLo]);

  const filterCfg: SidFilterConfig = useMemo(
    () => ({ mode: filterMode, cutoff: filterCutoff, resonance: filterRes }),
    [filterMode, filterCutoff, filterRes]
  );

  const filterModeBits =
    filterMode === 'lowpass' ? 0x10 : filterMode === 'bandpass' ? 0x20 : filterMode === 'highpass' ? 0x40 : 0x00;
  const sidModeVol = filterModeBits | (volume & 0x0f);
  const sidResFilt = ((filterRes & 0x0f) << 4) | (filterMode === 'off' ? 0x00 : filterRouting & 0x07);

  const waveConstant =
    waveform === 'triangle'
      ? 'SID_WAVE_TRI'
      : waveform === 'sawtooth'
      ? 'SID_WAVE_SAW'
      : waveform === 'pulse'
      ? 'SID_WAVE_PULSE'
      : 'SID_WAVE_NOISE';

  const generatedVoiceAsm = useMemo(() => {
    const hex2 = (n: number) => `$${(n & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
    return `; Generato da SID Studio — sid_driver.asm + filtro $D415-$D418
    lda #${volume}
    jsr sid_set_volume

    lda #${hex2(sidModeVol)}               ; Filtro (${filterMode.toUpperCase()}) + Volume (${volume})
    ldx #${hex2(filterCutoff >> 3)}               ; Cutoff $D416 (${filterCutoff}/2047)
    ldy #${hex2(sidResFilt)}               ; Risonanza (${filterRes}) + Mask voci
    jsr sid_set_filter

    lda #$0${voice}                 ; Voce ${voice} (0-2)
    ldx #${waveConstant}
    jsr sid_set_wave

    lda #$0${voice}
    ldx #${hex2(adByte)}               ; AD: Attack=${attack}, Decay=${decay}
    ldy #${hex2(srByte)}               ; SR: Sustain=${sustain}, Release=${release}
    jsr sid_set_adsr

    lda #$0${voice}
    ldx #${hex2(freqLo)}               ; Frequenza Lo
    ldy #${hex2(freqHi)}               ; Frequenza Hi (~${Math.round(hz)} Hz)
    jsr sid_play_note`;
  }, [
    volume,
    sidModeVol,
    filterMode,
    filterCutoff,
    sidResFilt,
    filterRes,
    voice,
    waveConstant,
    adByte,
    attack,
    decay,
    srByte,
    sustain,
    release,
    freqLo,
    freqHi,
    hz,
  ]);

  const generatedMusic1Asm = useMemo(() => {
    const hex2 = (n: number) => `$${n.toString(16).toUpperCase().padStart(2, '0')}`;
    const rows = tracks[2].map((s, idx) => {
      const note = NOTE_PALETTE[s.noteIdx] ?? NOTE_PALETTE[0];
      return `    !byte ${hex2(note.hi)}, ${hex2(note.lo)}, ${hex2(s.dur)}   ; Step ${(idx + 1)
        .toString()
        .padStart(2, '0')}: ${note.label}`;
    });
    return `; =============================================================================
; TRACCIA SINGOLA 50 Hz — Compatibile con mus_init / mus_tick (Voce 2)
; Richiede: ENGINE_USE_MUSIC = 1 prima di !src "engine.asm"
; =============================================================================

    lda #${seqSpeed}
    ldx #<my_music_track
    ldy #>my_music_track
    jsr mus_init
    jsr mus_start
    ; ... nel main loop: jsr mus_tick

my_music_track:
${rows.join('\n')}
    !byte $00, $00, $FF      ; Loop infinito`;
  }, [tracks, seqSpeed]);

  const generatedMusic3Asm = useMemo(() => {
    const hex2 = (n: number) => `$${(n & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
    const formatTrack = (name: string, steps: SeqStep[]) => {
      const rows = steps.map((s, idx) => {
        const note = NOTE_PALETTE[s.noteIdx] ?? NOTE_PALETTE[0];
        return `    !byte ${hex2(note.hi)}, ${hex2(note.lo)}, ${hex2(s.dur)}   ; S${(idx + 1)
          .toString()
          .padStart(2, '0')} ${note.label}`;
      });
      return `${name}:\n${rows.join('\n')}\n    !byte $00, $00, $FF`;
    };
    return `; =============================================================================
; SEQUENCER POLIFONICO 3 VOCI + FILTRO — Compatibile con music_player.asm
; Richiede: ENGINE_USE_MUSIC = 1 prima di !src "engine.asm"
; =============================================================================

    lda #${hex2(sidModeVol)}               ; Filtro ${filterMode.toUpperCase()} + Vol ${volume}
    ldx #${hex2(filterCutoff >> 3)}               ; Cutoff $D416
    ldy #${hex2(sidResFilt)}               ; Risonanza ${filterRes} + Voci filtrati
    jsr sid_set_filter

    lda #${seqSpeed}                 ; Velocita' (${seqSpeed} frame PAL per step)
    jsr mus3_init
    lda #$00
    ldx #<trk_lead
    ldy #>trk_lead
    jsr mus3_set_voice
    lda #$01
    ldx #<trk_chord
    ldy #>trk_chord
    jsr mus3_set_voice
    lda #$02
    ldx #<trk_bass
    ldy #>trk_bass
    jsr mus3_set_voice
    jsr mus3_start
    ; ... nel loop 50Hz: jsr mus3_tick

${formatTrack('trk_lead', tracks[0])}

${formatTrack('trk_chord', tracks[1])}

${formatTrack('trk_bass', tracks[2])}`;
  }, [tracks, seqSpeed, sidModeVol, filterMode, volume, filterCutoff, sidResFilt, filterRes]);

  const activeAsm =
    asmTab === 'voice' ? generatedVoiceAsm : asmTab === 'music1' ? generatedMusic1Asm : generatedMusic3Asm;

  const handlePlayCustom = () => {
    playSidVoice(
      { waveform, freqHi, freqLo, ad: adByte, sr: srByte, filter: filterCfg },
      volume,
      0.28
    );
  };

  useEffect(() => {
    if (!seqPlaying) {
      if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);
      setActiveStepIdx(-1);
      return;
    }

    let stepIdx = 0;
    let cancelled = false;

    const tickNext = () => {
      if (cancelled) return;
      setActiveStepIdx(stepIdx);
      const stepMs = Math.max(85, seqSpeed * 20);

      for (let v = 0; v < 3; v++) {
        const step = tracks[v][stepIdx];
        const note = NOTE_PALETTE[step.noteIdx] ?? NOTE_PALETTE[0];
        if (note.hi > 0 || note.lo > 0) {
          const routed = ((filterRouting >> v) & 1) === 1;
          playSidVoice(
            {
              waveform: trackWaveforms[v],
              freqHi: note.hi,
              freqLo: note.lo,
              ad: v === 2 ? 0x05 : 0x16,
              sr: v === 2 ? 0x84 : 0x64,
              filter: routed ? filterCfg : undefined,
            },
            Math.max(4, Math.floor(volume * (v === 0 ? 0.65 : 0.48))),
            Math.max(0.05, (step.dur * stepMs) / 1000 - 0.03)
          );
        }
      }

      stepIdx = (stepIdx + 1) % 16;
      seqTimerRef.current = window.setTimeout(tickNext, stepMs);
    };

    tickNext();
    return () => {
      cancelled = true;
      if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);
    };
  }, [seqPlaying, tracks, trackWaveforms, seqSpeed, volume, filterCfg, filterRouting]);

  const ax = 12 + (attack / 15) * 70;
  const dx = ax + (decay / 15) * 75;
  const sy = 90 - (sustain / 15) * 72;
  const rx = dx + 60 + (release / 15) * 75;
  const activeTrackSteps = tracks[activeTrackIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            SID Audio Studio 3 Voci &amp; Filtro (MOS 6581 / 8580)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Sintetizza 3 tracce simultanee, modella il filtro risonante{' '}
            <code className="text-[#7ee787]">$D415–$D418</code> ed esporta pattern per{' '}
            <code className="text-[#d2a8ff]">mus3_tick</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePlayCustom}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          Suona Nota (~{Math.round(hz)} Hz)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#c9d1d9]">Voce SID (0–2)</div>
                <div className="flex gap-2">
                  {[0, 1, 2].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVoice(v)}
                      className={`flex-1 py-2 rounded border text-xs font-mono ${
                        voice === v
                          ? 'bg-[#232d42] border-[#4f6df5] text-white'
                          : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                      }`}
                    >
                      Voce {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#c9d1d9]">Forma d’onda</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'triangle', label: 'Triangolare' },
                      { id: 'sawtooth', label: 'Dente di sega' },
                      { id: 'pulse', label: 'Onda quadra' },
                      { id: 'noise', label: 'Rumore bianco' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWaveform(w.id)}
                      className={`py-1.5 px-2 rounded border text-xs ${
                        waveform === w.id
                          ? 'bg-[#232d42] border-[#4f6df5] text-white'
                          : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Frequency & Volume */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#2a3347]">
              <label className="space-y-1.5 text-xs">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-[#c9d1d9]">FREQ_HI</span>
                  <span className="text-[#79c0ff]">${freqHi.toString(16).toUpperCase().padStart(2, '0')}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={120}
                  value={freqHi}
                  onChange={(e) => setFreqHi(Number(e.target.value))}
                  className="w-full accent-[#4f6df5]"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-[#c9d1d9]">FREQ_LO</span>
                  <span className="text-[#79c0ff]">${freqLo.toString(16).toUpperCase().padStart(2, '0')}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={freqLo}
                  onChange={(e) => setFreqLo(Number(e.target.value))}
                  className="w-full accent-[#4f6df5]"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-[#c9d1d9]">VOLUME ($D418)</span>
                  <span className="text-[#7ee787]">{volume}/15</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full accent-[#4f6df5]"
                />
              </label>
            </div>

            {/* SID Filter $D415-$D418 */}
            <div className="pt-3 border-t border-[#2a3347] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#c9d1d9]">
                  <Sliders className="w-3.5 h-3.5 text-[#7ee787]" />
                  Filtro Multimodo SID ($D415–$D418)
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'off', label: 'Off' },
                      { id: 'lowpass', label: 'LP' },
                      { id: 'bandpass', label: 'BP' },
                      { id: 'highpass', label: 'HP' },
                    ] as const
                  ).map((fm) => (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => setFilterMode(fm.id)}
                      className={`px-2 py-1 rounded border text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                        filterMode === fm.id
                          ? 'bg-[#232d42] border-[#4f6df5] text-white'
                          : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                      }`}
                    >
                      {fm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <label className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-[#8b949e]">Cutoff ($D416)</span>
                    <span className="text-[#79c0ff]">{filterCutoff}</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={2047}
                    value={filterCutoff}
                    onChange={(e) => setFilterCutoff(Number(e.target.value))}
                    className="w-full accent-[#4f6df5]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-[#8b949e]">Risonanza ($D417)</span>
                    <span className="text-[#d2a8ff]">{filterRes}/15</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={filterRes}
                    onChange={(e) => setFilterRes(Number(e.target.value))}
                    className="w-full accent-[#4f6df5]"
                  />
                </label>
                <div className="flex items-center gap-1.5 pt-3 sm:pt-4">
                  {[0, 1, 2].map((v) => {
                    const active = ((filterRouting >> v) & 1) === 1;
                    return (
                      <button
                        key={`flt-v${v}`}
                        type="button"
                        onClick={() => setFilterRouting((prev) => prev ^ (1 << v))}
                        className={`flex-1 py-1 rounded border text-[11px] font-mono transition-colors ${
                          active
                            ? 'bg-[#1b2e26] border-[#2ea043] text-[#7ee787]'
                            : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e]'
                        }`}
                      >
                        Flt V{v}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ADSR */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#2a3347] items-center">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Attack', val: attack, set: setAttack },
                  { label: 'Decay', val: decay, set: setDecay },
                  { label: 'Sustain', val: sustain, set: setSustain },
                  { label: 'Release', val: release, set: setRelease },
                ].map((p) => (
                  <label key={p.label} className="space-y-1 text-xs">
                    <div className="flex justify-between font-mono tabular-nums">
                      <span className="text-[#c9d1d9]">{p.label}</span>
                      <span className="text-[#d2a8ff]">{p.val}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={15}
                      value={p.val}
                      onChange={(e) => p.set(Number(e.target.value))}
                      className="w-full accent-[#4f6df5]"
                    />
                  </label>
                ))}
              </div>

              <div className="p-3 rounded-lg bg-[#0d1117] border border-[#242c3d]">
                <div className="text-[11px] font-mono text-[#8b949e] mb-1">Curva Inviluppo ADSR</div>
                <svg viewBox="0 0 320 100" className="w-full h-24">
                  <polyline
                    fill="none"
                    stroke="#4f6df5"
                    strokeWidth="2.5"
                    points={`12,90 ${ax},18 ${dx},${sy} ${dx + 60},${sy} ${rx},90`}
                  />
                  <line x1="12" y1="90" x2="308" y2="90" stroke="#2a3347" strokeWidth="1" />
                </svg>
              </div>
            </div>

            {/* 8 Preset SFX */}
            <div className="pt-2 border-t border-[#2a3347] space-y-2">
              <div className="text-xs font-medium text-[#c9d1d9]">
                Tutti gli 8 Effetti Predefiniti di <code className="text-[#7ee787]">sid_play_sfx</code>:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SFX_LIST.map((sfx) => (
                  <button
                    key={sfx.id}
                    type="button"
                    onClick={() => playSidPresetSfx(sfx.id, volume)}
                    className="p-2 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-mono text-[#79c0ff] flex items-center justify-between transition-colors"
                  >
                    <span className="truncate">{sfx.label}</span>
                    <Volume2 className="w-3.5 h-3.5 shrink-0 ml-1" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sequencer Multi-Traccia 3 Voci */}
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-[#d2a8ff]" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Sequencer Polifonico 3 Voci × 16 Step (50 Hz)
                  </h3>
                  <p className="text-[11px] text-[#8b949e]">
                    Componi Lead, Arpeggio e Basso su tre canali indipendenti con filtro SID.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[#c9d1d9]">
                  <span>Tempo:</span>
                  <select
                    value={seqSpeed}
                    onChange={(e) => setSeqSpeed(Number(e.target.value))}
                    className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-white"
                  >
                    {[3, 4, 5, 6, 8, 10, 12].map((s) => (
                      <option key={s} value={s}>
                        {s} frm
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setAsmTab('music3');
                    setSeqPlaying((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    seqPlaying
                      ? 'bg-[#da3633] hover:bg-[#f85149] text-white'
                      : 'bg-[#2ea043] hover:bg-[#3fb950] text-white'
                  }`}
                >
                  {seqPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {seqPlaying ? 'Stop 3 Voci' : 'Play 3 Voci'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
                {(
                  [
                    { id: 0, label: 'Traccia 0 · Lead' },
                    { id: 1, label: 'Traccia 1 · Accordi' },
                    { id: 2, label: 'Traccia 2 · Basso' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTrackIdx(t.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                      activeTrackIdx === t.id ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-[#c9d1d9]">
                <span>Onda Traccia:</span>
                <select
                  value={trackWaveforms[activeTrackIdx]}
                  onChange={(e) => {
                    const wf = e.target.value as SidWaveform;
                    setTrackWaveforms((prev) => {
                      const copy: [SidWaveform, SidWaveform, SidWaveform] = [...prev];
                      copy[activeTrackIdx] = wf;
                      return copy;
                    });
                  }}
                  className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-white"
                >
                  <option value="pulse">Pulse</option>
                  <option value="sawtooth">Saw</option>
                  <option value="triangle">Triangle</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {activeTrackSteps.map((st, idx) => {
                const isActive = activeStepIdx === idx;
                return (
                  <div
                    key={idx}
                    className={`p-2 rounded border transition-colors ${
                      isActive
                        ? 'border-[#7ee787] bg-[#1b2e26]'
                        : 'border-[#242c3d] bg-[#0d1117]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#8b949e] mb-1 tabular-nums">
                      <span>S{(idx + 1).toString().padStart(2, '0')}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setTracks((prev) => {
                            const copy: [SeqStep[], SeqStep[], SeqStep[]] = [
                              [...prev[0]],
                              [...prev[1]],
                              [...prev[2]],
                            ];
                            copy[activeTrackIdx] = copy[activeTrackIdx].map((item, i) =>
                              i !== idx ? item : { ...item, dur: item.dur === 1 ? 2 : item.dur === 2 ? 4 : 1 }
                            );
                            return copy;
                          })
                        }
                        className="text-[#d2a8ff] hover:text-white"
                        title="Cambia durata step"
                      >
                        ×{st.dur}
                      </button>
                    </div>
                    <select
                      value={st.noteIdx}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setTracks((prev) => {
                          const copy: [SeqStep[], SeqStep[], SeqStep[]] = [
                            [...prev[0]],
                            [...prev[1]],
                            [...prev[2]],
                          ];
                          copy[activeTrackIdx] = copy[activeTrackIdx].map((item, i) =>
                            i !== idx ? item : { ...item, noteIdx: val }
                          );
                          return copy;
                        });
                      }}
                      className="w-full px-1 py-1 rounded border border-[#2a3347] bg-[#161b26] text-[11px] font-mono text-white"
                    >
                      {NOTE_PALETTE.map((n, ni) => (
                        <option key={n.label} value={ni}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Catalogo Preset Audio CC0 / Originali (R3.8) */}
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Catalogo Preset Audio SID ({SID_AUDIO_CATALOG.length} CC0 / Originali)
                </h3>
                <p className="text-[11px] text-[#8b949e]">
                  Ascolta l’anteprima o carica subito il preset nella voce attiva o nel sequencer a 3 tracce.
                  {loadedPresetName && (
                    <span className="ml-2 text-[#7ee787]">Caricato: {loadedPresetName}</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
                {(
                  [
                    { id: 'all', label: `Tutti (${SID_AUDIO_CATALOG.length})` },
                    { id: 'sfx', label: 'SFX (16)' },
                    { id: 'music', label: 'Sequenze (8)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCatalogFilter(f.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                      catalogFilter === f.id ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
              {filteredAudioCatalog.map((preset) => (
                <div
                  key={preset.id}
                  className="p-3 rounded-lg border border-[#242c3d] bg-[#0d1117] flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{preset.name}</span>
                      <span className="text-[10px] font-mono text-[#7ee787] shrink-0">
                        {preset.category === 'music' ? 'MUS' : 'SFX'} · {preset.license}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8b949e] mt-1 leading-relaxed">{preset.description}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => playSidAudioPreset(preset, volume)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-[11px] text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3 h-3 text-[#79c0ff]" />
                      Ascolta
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyCatalogPreset(preset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-[11px] text-[#d2a8ff] hover:text-white whitespace-nowrap shrink-0"
                    >
                      {preset.category === 'music' ? 'Carica in Sequencer' : 'Carica in Voce'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Generated Assembly */}
        <aside className="lg:col-span-5 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded bg-[#0d1117] border border-[#2a3347]">
              <button
                type="button"
                onClick={() => setAsmTab('music3')}
                className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                  asmTab === 'music3' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                }`}
              >
                3 Voci + Filtro
              </button>
              <button
                type="button"
                onClick={() => setAsmTab('music1')}
                className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                  asmTab === 'music1' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                }`}
              >
                1 Voce (V2)
              </button>
              <button
                type="button"
                onClick={() => setAsmTab('voice')}
                className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                  asmTab === 'voice' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
                }`}
              >
                Nota + Filtro
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(activeAsm).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <pre className="flex-1 p-4 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-xs leading-6 text-[#c9d1d9] overflow-auto max-h-[600px]">
            {activeAsm}
          </pre>
        </aside>
      </div>
    </div>
  );
};
