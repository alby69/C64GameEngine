// Sintetizzatore SID 6581/8580 via Web Audio API
// Mappa forme d'onda e inviluppi ADSR di engine/sid_driver.asm

export type SidWaveform = 'triangle' | 'sawtooth' | 'pulse' | 'noise';
export type SidFilterMode = 'off' | 'lowpass' | 'bandpass' | 'highpass';

export interface SidFilterConfig {
  mode: SidFilterMode;
  cutoff: number;    // 0..2047 ($D415-$D416)
  resonance: number; // 0..15 ($D417 alto nibble)
}

export interface SidVoiceConfig {
  waveform: SidWaveform;
  freqHi: number; // 0-255
  freqLo: number; // 0-255
  ad: number;     // byte AD (alto nibble = Attack 0-15, basso nibble = Decay 0-15)
  sr: number;     // byte SR (alto nibble = Sustain 0-15, basso nibble = Release 0-15)
  filter?: SidFilterConfig;
}

const ATTACK_SECONDS = [
  0.002, 0.008, 0.016, 0.024, 0.038, 0.056, 0.068, 0.08,
  0.1, 0.25, 0.5, 0.8, 1.0, 3.0, 5.0, 8.0,
];

const DECAY_RELEASE_SECONDS = [
  0.006, 0.024, 0.048, 0.072, 0.114, 0.168, 0.204, 0.24,
  0.3, 0.75, 1.5, 2.4, 3.0, 9.0, 15.0, 24.0,
];

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function sidFreqToHz(freqHi: number, freqLo: number): number {
  const reg = ((freqHi & 0xff) << 8) | (freqLo & 0xff);
  // PAL C64: f = reg * 985248 / 16777216
  const hz = (reg * 985248) / 16777216;
  return Math.max(40, Math.min(8000, hz));
}

export function playSidVoice(config: SidVoiceConfig, masterVolume = 15, holdSeconds = 0.25): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const attackIdx = (config.ad >> 4) & 0x0f;
  const decayIdx = config.ad & 0x0f;
  const sustainLevel = ((config.sr >> 4) & 0x0f) / 15;
  const releaseIdx = config.sr & 0x0f;

  const attack = Math.min(1.5, ATTACK_SECONDS[attackIdx]);
  const decay = Math.min(2.0, DECAY_RELEASE_SECONDS[decayIdx]);
  const release = Math.min(2.0, DECAY_RELEASE_SECONDS[releaseIdx]);
  const peak = Math.max(0.02, (Math.min(15, Math.max(0, masterVolume)) / 15) * 0.28);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + attack);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, peak * sustainLevel), now + attack + decay);

  const stopAt = now + attack + decay + holdSeconds;
  gain.gain.setValueAtTime(Math.max(0.0001, peak * sustainLevel), stopAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, stopAt + release);

  let dest: AudioNode = ctx.destination;
  if (config.filter && config.filter.mode !== 'off') {
    const biquad = ctx.createBiquadFilter();
    biquad.type = config.filter.mode;
    const cutoffHz = 80 + (Math.min(2047, Math.max(0, config.filter.cutoff)) / 2047) * 7500;
    biquad.frequency.setValueAtTime(cutoffHz, now);
    biquad.Q.setValueAtTime(0.7 + Math.min(15, Math.max(0, config.filter.resonance)) * 0.85, now);
    biquad.connect(ctx.destination);
    dest = biquad;
  }
  gain.connect(dest);

  const hz = sidFreqToHz(config.freqHi, config.freqLo);

  if (config.waveform === 'noise') {
    const bufferSize = Math.floor(ctx.sampleRate * (attack + decay + holdSeconds + release + 0.1));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      if (i % Math.max(1, Math.floor(ctx.sampleRate / Math.max(200, hz * 2))) === 0) {
        last = Math.random() * 2 - 1;
      }
      data[i] = last;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.connect(gain);
    noise.start(now);
    noise.stop(stopAt + release + 0.05);
    return;
  }

  const osc = ctx.createOscillator();
  osc.type = config.waveform === 'pulse' ? 'square' : config.waveform;
  osc.frequency.setValueAtTime(hz, now);
  osc.connect(gain);
  osc.start(now);
  osc.stop(stopAt + release + 0.05);
}

export type SidPresetKind =
  | 'laser'
  | 'explosion'
  | 'ufo'
  | 'blip'
  | 'thrust'
  | 'hyperspace'
  | 'beat_lo'
  | 'beat_hi';

export function playSidPresetSfx(kind: SidPresetKind, masterVolume = 15): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const peak = (Math.min(15, Math.max(0, masterVolume)) / 15) * 0.28;

  if (kind === 'laser') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sidFreqToHz(0x1e, 0x00), now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.3);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
    return;
  }

  if (kind === 'explosion') {
    playSidVoice(
      { waveform: 'noise', freqHi: 0x08, freqLo: 0x20, ad: 0x0a, sr: 0x04 },
      masterVolume,
      0.32
    );
    return;
  }

  if (kind === 'thrust') {
    playSidVoice(
      { waveform: 'noise', freqHi: 0x06, freqLo: 0x40, ad: 0x04, sr: 0x03 },
      Math.max(4, Math.floor(masterVolume * 0.55)),
      0.06
    );
    return;
  }

  if (kind === 'hyperspace') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    gain.gain.setValueAtTime(peak * 0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
    return;
  }

  if (kind === 'beat_lo' || kind === 'beat_hi') {
    playSidVoice(
      {
        waveform: 'triangle',
        freqHi: kind === 'beat_lo' ? 0x04 : 0x06,
        freqLo: kind === 'beat_lo' ? 0x80 : 0x00,
        ad: 0x04,
        sr: 0x02,
      },
      Math.max(5, Math.floor(masterVolume * 0.7)),
      0.07
    );
    return;
  }

  if (kind === 'ufo') {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(460, now);
    lfo.frequency.setValueAtTime(8, now);
    lfoGain.gain.setValueAtTime(85, now);
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(peak * 0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain).connect(ctx.destination);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.58);
    osc.stop(now + 0.58);
    return;
  }

  playSidVoice(
    { waveform: 'pulse', freqHi: 0x08, freqLo: 0x00, ad: 0x00, sr: 0x08 },
    masterVolume,
    0.08
  );
}

export interface SidSequenceStepPreset {
  noteIdx: number;
  dur: number;
}

export interface SidAudioPreset {
  id: string;
  name: string;
  category: 'sfx' | 'music';
  license: 'CC0' | 'own';
  description: string;
  voice: SidVoiceConfig;
  durationSec: number;
  sequence?: {
    speed: number;
    waveforms: [SidWaveform, SidWaveform, SidWaveform];
    lead: SidSequenceStepPreset[];
    chord: SidSequenceStepPreset[];
    bass: SidSequenceStepPreset[];
  };
}

const NOTE_PREVIEW_MAP: [number, number][] = [
  [0x00, 0x00],
  [0x08, 0x93],
  [0x09, 0xa2],
  [0x0a, 0xd0],
  [0x0b, 0x75],
  [0x0c, 0xda],
  [0x0e, 0x6b],
  [0x10, 0x2c],
  [0x11, 0x25],
  [0x15, 0xa0],
  [0x19, 0xb4],
];

const makeSeq = (leadIds: number[], chordIds: number[], bassIds: number[]) => ({
  lead: leadIds.map((noteIdx) => ({ noteIdx, dur: 1 })),
  chord: chordIds.map((noteIdx) => ({ noteIdx, dur: 1 })),
  bass: bassIds.map((noteIdx) => ({ noteIdx, dur: 1 })),
});

export const SID_AUDIO_CATALOG: SidAudioPreset[] = [
  {
    id: 'sfx_coin_pickup',
    name: 'Coin / Gemma',
    category: 'sfx',
    license: 'CC0',
    description: 'Trillo rapido pulse squillante per raccolta bonus e punti.',
    voice: { waveform: 'pulse', freqHi: 0x19, freqLo: 0xb4, ad: 0x04, sr: 0x84, filter: { mode: 'off', cutoff: 1400, resonance: 2 } },
    durationSec: 0.14,
  },
  {
    id: 'sfx_laser_shot',
    name: 'Laser Pulse',
    category: 'sfx',
    license: 'CC0',
    description: 'Colpo laser arcade a decadimento secco su onda quadra.',
    voice: { waveform: 'pulse', freqHi: 0x24, freqLo: 0x10, ad: 0x06, sr: 0x42, filter: { mode: 'lowpass', cutoff: 1550, resonance: 6 } },
    durationSec: 0.16,
  },
  {
    id: 'sfx_plasma_saw',
    name: 'Plasma Saw',
    category: 'sfx',
    license: 'CC0',
    description: 'Cannone energetico dente di sega con risonanza bandpass.',
    voice: { waveform: 'sawtooth', freqHi: 0x1c, freqLo: 0x80, ad: 0x07, sr: 0x53, filter: { mode: 'bandpass', cutoff: 1100, resonance: 9 } },
    durationSec: 0.22,
  },
  {
    id: 'sfx_deep_boom',
    name: 'Esplosione Profonda',
    category: 'sfx',
    license: 'CC0',
    description: 'Rumore bianco filtrato lowpass per impatto navicella o barili.',
    voice: { waveform: 'noise', freqHi: 0x06, freqLo: 0x10, ad: 0x0b, sr: 0x26, filter: { mode: 'lowpass', cutoff: 680, resonance: 5 } },
    durationSec: 0.38,
  },
  {
    id: 'sfx_crispy_hit',
    name: 'Impatto Scudo',
    category: 'sfx',
    license: 'CC0',
    description: 'Colpo breve rumoroso bandpass per rimbalzo su scudo.',
    voice: { waveform: 'noise', freqHi: 0x12, freqLo: 0x40, ad: 0x04, sr: 0x13, filter: { mode: 'bandpass', cutoff: 1250, resonance: 7 } },
    durationSec: 0.12,
  },
  {
    id: 'sfx_jump_boing',
    name: 'Salto Platformer',
    category: 'sfx',
    license: 'CC0',
    description: 'Nota triangolare brillante per salto stile platform.',
    voice: { waveform: 'triangle', freqHi: 0x15, freqLo: 0xa0, ad: 0x05, sr: 0x62, filter: { mode: 'off', cutoff: 1600, resonance: 0 } },
    durationSec: 0.16,
  },
  {
    id: 'sfx_paddle_ping',
    name: 'Rimbalzo Racchetta',
    category: 'sfx',
    license: 'own',
    description: 'Blip pulito classico stile Pong su onda triangolare.',
    voice: { waveform: 'triangle', freqHi: 0x18, freqLo: 0x00, ad: 0x02, sr: 0x41, filter: { mode: 'off', cutoff: 1800, resonance: 0 } },
    durationSec: 0.08,
  },
  {
    id: 'sfx_wall_pong',
    name: 'Rimbalzo Parete',
    category: 'sfx',
    license: 'own',
    description: 'Tono leggermente più grave per sponda alta o bassa.',
    voice: { waveform: 'triangle', freqHi: 0x0e, freqLo: 0x6b, ad: 0x02, sr: 0x41, filter: { mode: 'off', cutoff: 1800, resonance: 0 } },
    durationSec: 0.08,
  },
  {
    id: 'sfx_powerup_chime',
    name: 'Power-Up Scintilla',
    category: 'sfx',
    license: 'CC0',
    description: 'Suono cristallino highpass per attivazione potenziamento.',
    voice: { waveform: 'pulse', freqHi: 0x22, freqLo: 0x40, ad: 0x17, sr: 0x95, filter: { mode: 'highpass', cutoff: 980, resonance: 8 } },
    durationSec: 0.28,
  },
  {
    id: 'sfx_damage_buzz',
    name: 'Danno / Allarme',
    category: 'sfx',
    license: 'CC0',
    description: 'Basso aspro sawtooth per perdita vita o collisione.',
    voice: { waveform: 'sawtooth', freqHi: 0x06, freqLo: 0x80, ad: 0x06, sr: 0x73, filter: { mode: 'lowpass', cutoff: 820, resonance: 10 } },
    durationSec: 0.24,
  },
  {
    id: 'sfx_engine_hum',
    name: 'Motore F1',
    category: 'sfx',
    license: 'own',
    description: 'Ronzio continuo sawtooth filtrato per auto o astronave.',
    voice: { waveform: 'sawtooth', freqHi: 0x07, freqLo: 0x90, ad: 0x24, sr: 0xa4, filter: { mode: 'lowpass', cutoff: 640, resonance: 4 } },
    durationSec: 0.30,
  },
  {
    id: 'sfx_warp_gate',
    name: 'Teletrasporto Warp',
    category: 'sfx',
    license: 'CC0',
    description: 'Impulso modulato con alta risonanza bandpass.',
    voice: { waveform: 'pulse', freqHi: 0x16, freqLo: 0x30, ad: 0x38, sr: 0x66, filter: { mode: 'bandpass', cutoff: 1320, resonance: 12 } },
    durationSec: 0.32,
  },
  {
    id: 'sfx_snare_retro',
    name: 'Rullante 8-Bit',
    category: 'sfx',
    license: 'CC0',
    description: 'Percussione snare su rumore bianco secco ad attacco zero.',
    voice: { waveform: 'noise', freqHi: 0x20, freqLo: 0x00, ad: 0x03, sr: 0x02, filter: { mode: 'highpass', cutoff: 1200, resonance: 3 } },
    durationSec: 0.09,
  },
  {
    id: 'sfx_kick_punch',
    name: 'Cassa Synth SID',
    category: 'sfx',
    license: 'CC0',
    description: 'Kick compatto triangolare filtrato per ritmo chiptune.',
    voice: { waveform: 'triangle', freqHi: 0x04, freqLo: 0x40, ad: 0x03, sr: 0x01, filter: { mode: 'lowpass', cutoff: 420, resonance: 4 } },
    durationSec: 0.11,
  },
  {
    id: 'sfx_hihat_tick',
    name: 'Charleston Chiuso',
    category: 'sfx',
    license: 'CC0',
    description: 'Rumore ad alta frequenza ultracorto per scan ritmici.',
    voice: { waveform: 'noise', freqHi: 0x48, freqLo: 0x00, ad: 0x01, sr: 0x01, filter: { mode: 'highpass', cutoff: 1750, resonance: 5 } },
    durationSec: 0.05,
  },
  {
    id: 'sfx_menu_select',
    name: 'Conferma Menu',
    category: 'sfx',
    license: 'CC0',
    description: 'Click netto di navigazione menu e conferma opzioni.',
    voice: { waveform: 'pulse', freqHi: 0x14, freqLo: 0x00, ad: 0x02, sr: 0x52, filter: { mode: 'off', cutoff: 1500, resonance: 0 } },
    durationSec: 0.09,
  },
  {
    id: 'mus_space_patrol',
    name: 'Tema Space Patrol',
    category: 'music',
    license: 'own',
    description: 'Loop sparatutto in Do minore con basso pulsante e lead brillante.',
    voice: { waveform: 'pulse', freqHi: 0x11, freqLo: 0x25, ad: 0x05, sr: 0x74, filter: { mode: 'lowpass', cutoff: 1250, resonance: 6 } },
    durationSec: 0.25,
    sequence: {
      speed: 5,
      waveforms: ['pulse', 'triangle', 'sawtooth'],
      ...makeSeq(
        [8, 0, 9, 10, 8, 9, 6, 5, 8, 0, 9, 10, 7, 5, 3, 0],
        [1, 5, 1, 5, 4, 6, 4, 6, 1, 5, 1, 5, 3, 5, 1, 0],
        [1, 1, 8, 1, 4, 4, 6, 4, 1, 1, 8, 1, 5, 3, 1, 0]
      ),
    },
  },
  {
    id: 'mus_cyber_bass',
    name: 'Cyber Bassline',
    category: 'music',
    license: 'CC0',
    description: 'Groove incalzante stile azione notturna con basso arpeggiato.',
    voice: { waveform: 'sawtooth', freqHi: 0x08, freqLo: 0x93, ad: 0x05, sr: 0x84, filter: { mode: 'lowpass', cutoff: 880, resonance: 9 } },
    durationSec: 0.25,
    sequence: {
      speed: 4,
      waveforms: ['sawtooth', 'pulse', 'sawtooth'],
      ...makeSeq(
        [8, 8, 0, 10, 9, 8, 6, 5, 8, 8, 0, 10, 9, 7, 5, 3],
        [3, 0, 5, 0, 4, 0, 6, 0, 3, 0, 5, 0, 4, 0, 2, 0],
        [1, 8, 1, 8, 2, 6, 2, 6, 3, 5, 3, 5, 1, 5, 1, 3]
      ),
    },
  },
  {
    id: 'mus_castle_march',
    name: 'Marcia del Castello',
    category: 'music',
    license: 'CC0',
    description: 'Tema platform eroico cadenzato in 4/4.',
    voice: { waveform: 'pulse', freqHi: 0x15, freqLo: 0xa0, ad: 0x06, sr: 0x74, filter: { mode: 'off', cutoff: 1600, resonance: 2 } },
    durationSec: 0.25,
    sequence: {
      speed: 6,
      waveforms: ['pulse', 'triangle', 'triangle'],
      ...makeSeq(
        [8, 9, 10, 8, 9, 7, 5, 3, 4, 5, 6, 4, 5, 3, 1, 0],
        [1, 3, 5, 3, 2, 4, 6, 4, 4, 6, 8, 6, 5, 3, 1, 0],
        [1, 0, 5, 0, 2, 0, 5, 0, 4, 0, 6, 0, 5, 0, 1, 0]
      ),
    },
  },
  {
    id: 'mus_sunset_arp',
    name: 'Arpeggio Tramonto',
    category: 'music',
    license: 'CC0',
    description: 'Sequenza melodica morbida da schermata titolo o classifica.',
    voice: { waveform: 'triangle', freqHi: 0x19, freqLo: 0xb4, ad: 0x16, sr: 0x85, filter: { mode: 'lowpass', cutoff: 1080, resonance: 4 } },
    durationSec: 0.25,
    sequence: {
      speed: 6,
      waveforms: ['triangle', 'pulse', 'triangle'],
      ...makeSeq(
        [10, 9, 8, 9, 10, 9, 8, 5, 6, 8, 9, 8, 6, 5, 3, 1],
        [1, 3, 5, 8, 1, 3, 5, 8, 4, 6, 8, 10, 5, 3, 1, 0],
        [1, 1, 1, 1, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 1, 1]
      ),
    },
  },
  {
    id: 'mus_pong_victory',
    name: 'Fanfara Vittoria',
    category: 'music',
    license: 'own',
    description: 'Breve stacchetto festoso per vittoria set o passaggio livello.',
    voice: { waveform: 'pulse', freqHi: 0x15, freqLo: 0xa0, ad: 0x04, sr: 0x84, filter: { mode: 'off', cutoff: 1800, resonance: 0 } },
    durationSec: 0.25,
    sequence: {
      speed: 4,
      waveforms: ['pulse', 'pulse', 'triangle'],
      ...makeSeq(
        [8, 9, 10, 10, 0, 9, 10, 10, 8, 10, 9, 8, 10, 0, 0, 0],
        [1, 3, 5, 5, 0, 4, 5, 5, 3, 5, 4, 3, 5, 0, 0, 0],
        [1, 1, 5, 5, 0, 4, 5, 5, 1, 5, 4, 1, 5, 0, 0, 0]
      ),
    },
  },
  {
    id: 'mus_boss_tension',
    name: 'Tensione Boss',
    category: 'music',
    license: 'CC0',
    description: 'Motivo cromatico teso con filtro risonante per scontro finale.',
    voice: { waveform: 'sawtooth', freqHi: 0x0b, freqLo: 0x75, ad: 0x05, sr: 0x73, filter: { mode: 'bandpass', cutoff: 950, resonance: 11 } },
    durationSec: 0.25,
    sequence: {
      speed: 4,
      waveforms: ['sawtooth', 'sawtooth', 'pulse'],
      ...makeSeq(
        [1, 2, 1, 4, 1, 2, 1, 5, 6, 5, 4, 2, 1, 2, 1, 0],
        [1, 0, 2, 0, 4, 0, 5, 0, 6, 0, 4, 0, 2, 0, 1, 0],
        [1, 1, 2, 2, 1, 1, 4, 4, 5, 5, 4, 4, 2, 2, 1, 1]
      ),
    },
  },
  {
    id: 'mus_dungeon_pulse',
    name: 'Caverne Misteriose',
    category: 'music',
    license: 'own',
    description: 'Atmosfera sotterranea cadenzata ideale per caverne e labirinti.',
    voice: { waveform: 'pulse', freqHi: 0x09, freqLo: 0xa2, ad: 0x26, sr: 0x65, filter: { mode: 'lowpass', cutoff: 760, resonance: 7 } },
    durationSec: 0.25,
    sequence: {
      speed: 8,
      waveforms: ['pulse', 'triangle', 'triangle'],
      ...makeSeq(
        [1, 0, 3, 5, 6, 0, 5, 3, 2, 0, 4, 6, 5, 3, 1, 0],
        [1, 5, 1, 5, 2, 6, 2, 6, 1, 4, 1, 4, 2, 5, 1, 0],
        [1, 0, 1, 0, 2, 0, 2, 0, 4, 0, 4, 0, 5, 0, 1, 0]
      ),
    },
  },
  {
    id: 'mus_menu_chill',
    name: 'Menu Chillwave',
    category: 'music',
    license: 'CC0',
    description: 'Giro armonico pulito per schermate di configurazione e crediti.',
    voice: { waveform: 'triangle', freqHi: 0x11, freqLo: 0x25, ad: 0x15, sr: 0x75, filter: { mode: 'lowpass', cutoff: 1120, resonance: 3 } },
    durationSec: 0.25,
    sequence: {
      speed: 6,
      waveforms: ['triangle', 'triangle', 'pulse'],
      ...makeSeq(
        [8, 0, 9, 0, 10, 0, 8, 0, 6, 0, 8, 0, 5, 0, 3, 0],
        [1, 5, 8, 5, 3, 5, 8, 5, 4, 6, 9, 6, 5, 3, 1, 0],
        [1, 0, 1, 0, 3, 0, 3, 0, 4, 0, 4, 0, 5, 0, 1, 0]
      ),
    },
  },
];

export function playSidAudioPreset(preset: SidAudioPreset, masterVolume = 15): void {
  if (preset.category === 'sfx' || !preset.sequence) {
    playSidVoice(preset.voice, masterVolume, preset.durationSec);
    return;
  }
  // Anteprima veloce di 4 note dalla sequenza musicale
  const previewSteps = preset.sequence.lead.slice(0, 4);
  previewSteps.forEach((step, idx) => {
    const [hi, lo] = NOTE_PREVIEW_MAP[step.noteIdx] ?? NOTE_PREVIEW_MAP[8];
    if (hi === 0 && lo === 0) return;
    setTimeout(() => {
      playSidVoice(
        {
          ...preset.voice,
          waveform: preset.sequence!.waveforms[0],
          freqHi: hi,
          freqLo: lo,
        },
        masterVolume,
        0.16
      );
    }, idx * 140);
  });
}
