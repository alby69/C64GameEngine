export type SidWaveform = 'triangle' | 'sawtooth' | 'pulse' | 'noise';

export interface SidAdsr {
  attack: number; // 0..15
  decay: number; // 0..15
  sustain: number; // 0..15
  release: number; // 0..15
}

export interface SidVoiceTrack {
  id: 1 | 2 | 3;
  name: string;
  waveform: SidWaveform;
  adsr: SidAdsr;
  muted: boolean;
  steps: string[]; // Es. 'C-4', 'E-4', '---'
}

export interface SidSongProject {
  id: string;
  title: string;
  bpm: number; // 60..180
  palSpeed: number; // Frame PAL per step (es. 6 = ~8.3 step/s a 50Hz)
  stepCount: 16 | 32;
  masterVolume: number; // 0..15
  voices: [SidVoiceTrack, SidVoiceTrack, SidVoiceTrack];
}

export type SidSfxPresetId =
  | 'laser'
  | 'explosion'
  | 'ufo'
  | 'blip'
  | 'thrust'
  | 'hyperspace'
  | 'beat_lo'
  | 'beat_hi';

export interface SidSfxPresetMeta {
  id: SidSfxPresetId;
  label: string;
  acmeConst: string;
  description: string;
}

export const PAL_CLOCK = 985248;

export const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'] as const;

export const WAVEFORM_META: Record<
  SidWaveform,
  { label: string; pythonEnum: string; acmeConst: string; hexByte: number }
> = {
  triangle: { label: 'Triangolo', pythonEnum: 'Waveform.TRIANGLE', acmeConst: 'SID_WAVE_TRI', hexByte: 0x10 },
  sawtooth: { label: 'Dente sega', pythonEnum: 'Waveform.SAWTOOTH', acmeConst: 'SID_WAVE_SAW', hexByte: 0x20 },
  pulse: { label: 'Onda quadra', pythonEnum: 'Waveform.PULSE', acmeConst: 'SID_WAVE_PULSE', hexByte: 0x40 },
  noise: { label: 'Rumore bianco', pythonEnum: 'Waveform.NOISE', acmeConst: 'SID_WAVE_NOISE', hexByte: 0x80 },
};

// Tempi reali dal datasheet MOS 6581/8580 (in millisecondi)
export const ATTACK_MS = [2, 8, 16, 24, 38, 56, 68, 80, 100, 250, 500, 800, 1000, 3000, 5000, 8000];
export const DECAY_RELEASE_MS = [6, 24, 48, 72, 114, 168, 204, 240, 300, 750, 1500, 2400, 3000, 9000, 15000, 24000];

export const SID_SFX_PRESETS: SidSfxPresetMeta[] = [
  { id: 'laser', label: 'Laser', acmeConst: 'SID_SFX_LASER', description: 'Sweep triangolare discendente (Voce 1)' },
  { id: 'explosion', label: 'Esplosione', acmeConst: 'SID_SFX_EXPLOSION', description: 'Rumore bianco lungo (Voce 3)' },
  { id: 'ufo', label: 'UFO', acmeConst: 'SID_SFX_UFO', description: 'Onda quadra modulata' },
  { id: 'blip', label: 'Blip UI', acmeConst: 'SID_SFX_BLIP', description: 'Beep breve di conferma' },
  { id: 'thrust', label: 'Spinta', acmeConst: 'SID_SFX_THRUST', description: 'Impulso noise per razzo' },
  { id: 'hyperspace', label: 'Iperspazio', acmeConst: 'SID_SFX_HYPERSPACE', description: 'Sweep acuto triangolare' },
  { id: 'beat_lo', label: 'Beat Grave', acmeConst: 'SID_SFX_BEAT_LO', description: 'Battito basso arcade' },
  { id: 'beat_hi', label: 'Beat Acuto', acmeConst: 'SID_SFX_BEAT_HI', description: 'Battito alto arcade' },
];

export const TRACKER_NOTE_CHOICES: string[] = [
  '---',
  'C-2', 'D-2', 'E-2', 'F-2', 'G-2', 'A-2', 'B-2',
  'C-3', 'C#3', 'D-3', 'D#3', 'E-3', 'F-3', 'F#3', 'G-3', 'G#3', 'A-3', 'A#3', 'B-3',
  'C-4', 'C#4', 'D-4', 'D#4', 'E-4', 'F-4', 'F#4', 'G-4', 'G#4', 'A-4', 'A#4', 'B-4',
  'C-5', 'D-5', 'E-5', 'G-5',
];

export function isRestNote(note: string): boolean {
  const norm = note.trim().toUpperCase();
  return !norm || norm === '---' || norm === '...' || norm === 'REST' || norm === 'PAUSE';
}

export function noteNameToMidi(note: string): number | null {
  if (isRestNote(note)) return null;
  let clean = note.trim().toUpperCase();
  if (clean.includes(':')) clean = clean.split(':')[0];
  let notePart = '';
  let octaveStr = '';
  if (clean.length === 3) {
    notePart = clean.slice(0, 2);
    octaveStr = clean.slice(2);
  } else if (clean.length === 2) {
    notePart = clean[0] + '-';
    octaveStr = clean[1];
  } else {
    return null;
  }
  const idx = NOTE_NAMES.indexOf(notePart as (typeof NOTE_NAMES)[number]);
  const octave = parseInt(octaveStr, 10);
  if (idx < 0 || Number.isNaN(octave)) return null;
  return (octave + 1) * 12 + idx;
}

export function midiToHz(midi: number): number {
  return 440.0 * Math.pow(2.0, (midi - 69) / 12.0);
}

export function hzToSidWord(freqHz: number): number {
  if (freqHz <= 0) return 0;
  const word = Math.round((freqHz * 16777216.0) / PAL_CLOCK);
  return Math.max(0, Math.min(65535, word));
}

export function sidWordToHz(word: number): number {
  return (word * PAL_CLOCK) / 16777216.0;
}

/** Calcola la parola frequenza SID PAL a 16 bit identica a c64lib.subsystems.audio.MIDINoteTable. */
export function noteToSidWord(note: string): number {
  const midi = noteNameToMidi(note);
  if (midi === null) return 0;
  return hzToSidWord(midiToHz(midi));
}

export function formatSidTrackString(steps: string[], stepCount: number): string {
  return steps
    .slice(0, stepCount)
    .map((s) => (isRestNote(s) ? '---' : s))
    .join(' ');
}

export const SID_SONG_PRESETS: SidSongProject[] = [
  {
    id: 'space-theme',
    title: 'Orbita 64 (Tema Spaziale)',
    bpm: 124,
    palSpeed: 6,
    stepCount: 16,
    masterVolume: 13,
    voices: [
      {
        id: 1,
        name: 'Lead Pulse',
        waveform: 'pulse',
        adsr: { attack: 0, decay: 6, sustain: 7, release: 4 },
        muted: false,
        steps: [
          'E-4', '---', 'G-4', '---', 'B-4', '---', 'A-4', 'G-4',
          'F#4', '---', 'A-4', '---', 'G-4', 'E-4', 'D-4', '---',
          'E-4', '---', 'G-4', '---', 'B-4', '---', 'C-5', 'B-4',
          'A-4', 'G-4', 'F#4', 'D-4', 'E-4', '---', '---', '---',
        ],
      },
      {
        id: 2,
        name: 'Basso Saw',
        waveform: 'sawtooth',
        adsr: { attack: 0, decay: 4, sustain: 9, release: 3 },
        muted: false,
        steps: [
          'E-2', 'E-2', 'E-3', 'E-2', 'E-2', 'E-2', 'E-3', 'E-2',
          'D-2', 'D-2', 'D-3', 'D-2', 'C-2', 'C-2', 'B-2', 'B-2',
          'E-2', 'E-2', 'E-3', 'E-2', 'E-2', 'E-2', 'E-3', 'E-2',
          'C-2', 'C-2', 'D-2', 'D-2', 'E-2', '---', 'E-2', '---',
        ],
      },
      {
        id: 3,
        name: 'Arp & Ritmo',
        waveform: 'triangle',
        adsr: { attack: 0, decay: 3, sustain: 2, release: 2 },
        muted: false,
        steps: [
          'E-3', 'B-3', 'E-4', 'B-3', 'E-3', 'B-3', 'E-4', 'B-3',
          'D-3', 'A-3', 'D-4', 'A-3', 'C-3', 'G-3', 'B-3', 'D-4',
          'E-3', 'B-3', 'E-4', 'B-3', 'E-3', 'B-3', 'G-4', 'E-4',
          'C-3', 'G-3', 'D-3', 'A-3', 'E-3', 'B-3', 'E-4', '---',
        ],
      },
    ],
  },
  {
    id: 'racing-turbo',
    title: 'Monza Turbo (Corsa)',
    bpm: 138,
    palSpeed: 5,
    stepCount: 16,
    masterVolume: 13,
    voices: [
      {
        id: 1,
        name: 'Melodia Turbo',
        waveform: 'pulse',
        adsr: { attack: 0, decay: 5, sustain: 6, release: 3 },
        muted: false,
        steps: [
          'A-4', '---', 'C-5', '---', 'E-5', '---', 'D-5', 'C-5',
          'G-4', '---', 'B-4', '---', 'D-5', '---', 'C-5', 'B-4',
          'A-4', '---', 'C-5', '---', 'E-5', '---', 'G-5', 'E-5',
          'D-5', 'C-5', 'B-4', 'G-4', 'A-4', '---', '---', '---',
        ],
      },
      {
        id: 2,
        name: 'Basso Ottava',
        waveform: 'sawtooth',
        adsr: { attack: 0, decay: 3, sustain: 8, release: 2 },
        muted: false,
        steps: [
          'A-2', 'A-3', 'A-2', 'A-3', 'A-2', 'A-3', 'G-2', 'G-3',
          'G-2', 'G-3', 'G-2', 'G-3', 'F-2', 'F-3', 'E-2', 'E-3',
          'A-2', 'A-3', 'A-2', 'A-3', 'C-3', 'C-4', 'G-2', 'G-3',
          'F-2', 'F-3', 'G-2', 'G-3', 'A-2', 'A-3', 'A-2', '---',
        ],
      },
      {
        id: 3,
        name: 'Hi-Hat / Rullante',
        waveform: 'noise',
        adsr: { attack: 0, decay: 2, sustain: 0, release: 1 },
        muted: false,
        steps: [
          '---', 'C-4', 'E-4', 'C-4', '---', 'C-4', 'E-4', 'C-4',
          '---', 'C-4', 'E-4', 'C-4', '---', 'C-4', 'G-4', 'C-4',
          '---', 'C-4', 'E-4', 'C-4', '---', 'C-4', 'E-4', 'C-4',
          '---', 'C-4', 'E-4', 'G-4', 'E-4', '---', 'C-4', '---',
        ],
      },
    ],
  },
];

/**
 * Motore di sintesi Web Audio API che emula forme d'onda e inviluppi ADSR del chip SID 6581/8580.
 */
export class SidAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeNodes: Set<AudioNode> = new Set();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      // LFSR-inspired stepped noise per timbro 8-bit vicino al SID
      let reg = 0x7ffff8;
      for (let i = 0; i < len; i++) {
        if (i % 4 === 0) {
          const bit = ((reg >> 22) ^ (reg >> 17)) & 1;
          reg = ((reg << 1) | bit) & 0x7fffff;
        }
        data[i] = (((reg >> 12) & 0xff) / 127.5) - 1.0;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public stopAll(): void {
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignora nodi gia fermati
      }
    });
    this.activeNodes.clear();
  }

  public playNote(
    note: string,
    waveform: SidWaveform,
    adsr: SidAdsr,
    stepDurationSec: number,
    masterVolume: number
  ): void {
    const sidWord = noteToSidWord(note);
    if (sidWord === 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const freqHz = Math.max(24, Math.min(8000, sidWordToHz(sidWord)));
    const now = ctx.currentTime;
    const vol = Math.max(0, Math.min(1, (masterVolume / 15) * 0.22));
    if (vol <= 0.001) return;

    const attackSec = (ATTACK_MS[adsr.attack & 0x0f] ?? 8) / 1000;
    const decaySec = Math.min(1.5, (DECAY_RELEASE_MS[adsr.decay & 0x0f] ?? 114) / 1000);
    const sustainLevel = Math.max(0.02, ((adsr.sustain & 0x0f) / 15) * vol);
    const releaseSec = Math.min(1.2, (DECAY_RELEASE_MS[adsr.release & 0x0f] ?? 114) / 1000);

    const gateOff = now + Math.max(0.05, stepDurationSec * 0.9);
    const endTime = gateOff + releaseSec + 0.02;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.max(0.003, attackSec));
    gain.gain.linearRampToValueAtTime(
      sustainLevel,
      Math.max(now + attackSec + 0.004, Math.min(gateOff, now + attackSec + decaySec))
    );
    gain.gain.setValueAtTime(sustainLevel, gateOff);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);
    gain.connect(ctx.destination);

    if (waveform === 'noise' && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = Math.max(0.15, Math.min(3.5, freqHz / 440));
      src.connect(gain);
      src.start(now);
      src.stop(endTime);
      this.activeNodes.add(src);
      src.onended = () => {
        this.activeNodes.delete(src);
        gain.disconnect();
      };
    } else {
      const osc = ctx.createOscillator();
      osc.type = waveform === 'pulse' ? 'square' : waveform === 'noise' ? 'sawtooth' : waveform;
      osc.frequency.setValueAtTime(freqHz, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(endTime);
      this.activeNodes.add(osc);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        gain.disconnect();
      };
    }
  }

  public previewSfx(preset: SidSfxPresetId, masterVolume = 13): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.04, Math.min(1, (masterVolume / 15) * 0.25));
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (preset === 'explosion' || preset === 'thrust') {
      if (!this.noiseBuffer) return;
      const dur = preset === 'explosion' ? 0.55 : 0.22;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.setValueAtTime(preset === 'explosion' ? 0.42 : 0.78, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(gain);
      src.start(now);
      src.stop(now + dur + 0.02);
      return;
    }

    const osc = ctx.createOscillator();
    osc.connect(gain);
    let dur = 0.25;

    if (preset === 'laser') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.32);
      dur = 0.34;
    } else if (preset === 'ufo') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(920, now + 0.14);
      osc.frequency.linearRampToValueAtTime(520, now + 0.28);
      dur = 0.3;
    } else if (preset === 'hyperspace') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(1680, now + 0.28);
      dur = 0.3;
    } else if (preset === 'beat_lo') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      dur = 0.14;
    } else if (preset === 'beat_hi') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      dur = 0.14;
    } else {
      // blip
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      dur = 0.11;
    }

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}

/**
 * Genera uno script Python c64lib completo e compilabile via IDE Python -> PRG.
 */
export function generatePythonSidScript(song: SidSongProject): string {
  const [v1, v2, v3] = song.voices;
  const v2Track = formatSidTrackString(v2.steps, song.stepCount);
  const v3Track = formatSidTrackString(v3.steps, song.stepCount);
  const firstV1Freq = noteToSidWord(v1.steps.find((s) => !isRestNote(s)) ?? 'C-4');

  return `"""${song.title} — Generato con SID Studio (C64GameEngine)."""

from c64lib import (
    C64Game,
    RasterInterruptManager,
    SIDChiptuneTracker,
    SIDMaster,
    SIDVoice,
    Simple6502Assembler,
    Waveform,
)

game = C64Game("SIDStudioTrack")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

# Volume master SID ($D418) e voce 1 di riferimento
sid_master = SIDMaster(game.builder)
sid_master.set_volume(${song.masterVolume & 0x0f})

v1 = SIDVoice(game.builder, voice_num=1)
v1.set_adsr(attack=${v1.adsr.attack}, decay=${v1.adsr.decay}, sustain=${v1.adsr.sustain}, release=${v1.adsr.release})
v1.play_note(0x${firstV1Freq.toString(16).toUpperCase().padStart(4, '0')}, ${WAVEFORM_META[v1.waveform].pythonEnum})

# Tracker polifonico IRQ 50 Hz su voci 2 e 3
irq_mgr = RasterInterruptManager(game.builder)
tracker = SIDChiptuneTracker(game.builder, irq_mgr)
tracker.load_track(2, "${v2Track}")
tracker.load_track(3, "${v3Track}")
tracker.init_chiptune()
tracker.v2.set_adsr(attack=${v2.adsr.attack}, decay=${v2.adsr.decay}, sustain=${v2.adsr.sustain}, release=${v2.adsr.release})
tracker.v3.set_adsr(attack=${v3.adsr.attack}, decay=${v3.adsr.decay}, sustain=${v3.adsr.sustain}, release=${v3.adsr.release})
tracker.create_frame_irq_player(line=242)

game.enable_interrupts()
with game.main_loop():
    pass

asm = Simple6502Assembler(game.builder)
asm.compile_to_prg("dist/sid_chiptune.prg")
with open("dist/sid_chiptune.asm", "w", encoding="utf-8") as f:
    f.write(game.builder.to_asm())
print("PRG SID generato con successo.")
`;
}

/**
 * Converte la traccia selezionata nel formato triplette compatibile con engine/music_player.asm:
 * !byte freq_hi, freq_lo, durata_step   ($FF = loop all'inizio)
 */
export function generateAcmeMusicAsm(song: SidSongProject, voiceIdx: 0 | 1 | 2 = 1): string {
  const voice = song.voices[voiceIdx];
  const steps = voice.steps.slice(0, song.stepCount);
  const lines: string[] = [
    `; =============================================================================`,
    `; ${song.title} — Esportazione per engine/music_player.asm (Voce ${voice.id}: ${voice.name})`,
    `; =============================================================================`,
    `ENGINE_USE_MUSIC = 1`,
    ``,
    `sid_song_speed = ${Math.max(1, song.palSpeed)}`,
    `sid_song_ad    = $${(((voice.adsr.attack & 0x0f) << 4) | (voice.adsr.decay & 0x0f)).toString(16).toUpperCase().padStart(2, '0')}`,
    `sid_song_sr    = $${(((voice.adsr.sustain & 0x0f) << 4) | (voice.adsr.release & 0x0f)).toString(16).toUpperCase().padStart(2, '0')}`,
    ``,
    `sid_song_track:`,
  ];

  // Raggruppa gli step consecutivi con la stessa nota/pausa in una singola tripletta RLE musicale
  let i = 0;
  while (i < steps.length) {
    const cur = steps[i];
    const word = noteToSidWord(cur);
    let dur = 1;
    while (i + dur < steps.length && noteToSidWord(steps[i + dur]) === word && dur < 16) {
      dur++;
    }
    const hi = ((word >> 8) & 0xff).toString(16).toUpperCase().padStart(2, '0');
    const lo = (word & 0xff).toString(16).toUpperCase().padStart(2, '0');
    const label = word === 0 ? 'PAUSA' : cur;
    lines.push(`    !byte $${hi}, $${lo}, ${dur}    ; ${label}`);
    i += dur;
  }

  lines.push(`    !byte $00, $00, $FF    ; Loop dall'inizio della traccia`);
  return lines.join('\n') + '\n';
}
