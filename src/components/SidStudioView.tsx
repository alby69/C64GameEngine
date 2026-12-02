import React, { useMemo, useState } from 'react';
import { Check, Copy, Play, Volume2 } from 'lucide-react';
import { playSidPresetSfx, playSidVoice, sidFreqToHz, SidWaveform } from '../utils/sidAudio';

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
  const [copied, setCopied] = useState(false);

  const adByte = ((attack & 0x0f) << 4) | (decay & 0x0f);
  const srByte = ((sustain & 0x0f) << 4) | (release & 0x0f);
  const hz = useMemo(() => sidFreqToHz(freqHi, freqLo), [freqHi, freqLo]);

  const waveConstant =
    waveform === 'triangle'
      ? 'SID_WAVE_TRI'
      : waveform === 'sawtooth'
      ? 'SID_WAVE_SAW'
      : waveform === 'pulse'
      ? 'SID_WAVE_PULSE'
      : 'SID_WAVE_NOISE';

  const generatedAsm = `; Generato da SID Studio — compatibile con engine/sid_driver.asm
    lda #${volume}
    jsr sid_set_volume

    lda #$0${voice}                 ; Voce ${voice} (0-2)
    ldx #${waveConstant}
    jsr sid_set_wave

    lda #$0${voice}
    ldx #$${adByte.toString(16).toUpperCase().padStart(2, '0')}                ; AD: Attack=${attack}, Decay=${decay}
    ldy #$${srByte.toString(16).toUpperCase().padStart(2, '0')}                ; SR: Sustain=${sustain}, Release=${release}
    jsr sid_set_adsr

    lda #$0${voice}
    ldx #$${freqLo.toString(16).toUpperCase().padStart(2, '0')}                ; Frequenza byte basso
    ldy #$${freqHi.toString(16).toUpperCase().padStart(2, '0')}                ; Frequenza byte alto (~${Math.round(hz)} Hz)
    jsr sid_play_note`;

  const handlePlayCustom = () => {
    playSidVoice(
      { waveform, freqHi, freqLo, ad: adByte, sr: srByte },
      volume,
      0.28
    );
  };

  // Coordinates for ADSR envelope SVG
  const ax = 12 + (attack / 15) * 70;
  const dx = ax + (decay / 15) * 75;
  const sy = 90 - (sustain / 15) * 72;
  const rx = dx + 60 + (release / 15) * 75;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            SID Audio Studio (MOS 6581 / 8580)
          </h2>
          <p className="text-sm text-[#8b949e] mt-1">
            Sperimenta in tempo reale le 3 voci, le forme d’onda e gli inviluppi ADSR esposti da{' '}
            <code className="text-[#7ee787]">engine/sid_driver.asm</code>.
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
        {/* Controls */}
        <section className="lg:col-span-7 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-6">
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
              <div className="flex justify-between font-mono">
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
              <div className="flex justify-between font-mono">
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
              <div className="flex justify-between font-mono">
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

          {/* ADSR Sliders + Envelope Graph */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#2a3347] items-center">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Attack', val: attack, set: setAttack },
                { label: 'Decay', val: decay, set: setDecay },
                { label: 'Sustain', val: sustain, set: setSustain },
                { label: 'Release', val: release, set: setRelease },
              ].map((p) => (
                <label key={p.label} className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono">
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

          {/* Preset SFX of sid_driver.asm */}
          <div className="pt-2 border-t border-[#2a3347] space-y-2">
            <div className="text-xs font-medium text-[#c9d1d9]">
              Effetti Predefiniti di <code className="text-[#7ee787]">sid_play_sfx</code>:
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'laser', label: 'SID_SFX_LASER' },
                  { id: 'explosion', label: 'SID_SFX_EXPLOSION' },
                  { id: 'ufo', label: 'SID_SFX_UFO' },
                  { id: 'blip', label: 'SID_SFX_BLIP' },
                ] as const
              ).map((sfx) => (
                <button
                  key={sfx.id}
                  type="button"
                  onClick={() => playSidPresetSfx(sfx.id, volume)}
                  className="p-2.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-mono text-[#79c0ff] flex items-center justify-between transition-colors"
                >
                  <span className="truncate">{sfx.label}</span>
                  <Volume2 className="w-3.5 h-3.5 shrink-0 ml-1" />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Generated Assembly */}
        <aside className="lg:col-span-5 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Codice Assembly Generato</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(generatedAsm).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#7ee787]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <pre className="flex-1 p-4 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-xs leading-6 text-[#c9d1d9] overflow-auto">
            {generatedAsm}
          </pre>
        </aside>
      </div>
    </div>
  );
};
