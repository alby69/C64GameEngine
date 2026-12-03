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
