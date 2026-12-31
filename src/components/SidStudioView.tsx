import { Check, Code2, Copy, Download, Play, Save, Square, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ATTACK_MS,
  DECAY_RELEASE_MS,
  SID_SFX_PRESETS,
  SID_SONG_PRESETS,
  SidAdsr,
  SidAudioEngine,
  SidSongProject,
  SidVoiceTrack,
  SidWaveform,
  TRACKER_NOTE_CHOICES,
  WAVEFORM_META,
  generateAcmeMusicAsm,
  generatePythonSidScript,
  isRestNote,
  noteToSidWord,
} from '../utils/sidAudio';

interface SidStudioViewProps {
  onOpenInIde: (path: string, code: string) => void;
  onSaveToRepo: (code: string, name: string) => void;
}

function clonePreset(preset: SidSongProject): SidSongProject {
  return {
    ...preset,
    voices: [
      { ...preset.voices[0], adsr: { ...preset.voices[0].adsr }, steps: [...preset.voices[0].steps] },
      { ...preset.voices[1], adsr: { ...preset.voices[1].adsr }, steps: [...preset.voices[1].steps] },
      { ...preset.voices[2], adsr: { ...preset.voices[2].adsr }, steps: [...preset.voices[2].steps] },
    ],
  };
}

export function SidStudioView({ onOpenInIde, onSaveToRepo }: SidStudioViewProps) {
  const [song, setSong] = useState<SidSongProject>(() => clonePreset(SID_SONG_PRESETS[0]));
  const [activeVoiceIdx, setActiveVoiceIdx] = useState<0 | 1 | 2>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playheadStep, setPlayheadStep] = useState<number | null>(null);
  const [exportMode, setExportMode] = useState<'python' | 'acme'>('python');
  const [copied, setCopied] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const engineRef = useRef<SidAudioEngine>(new SidAudioEngine());
  const songRef = useRef<SidSongProject>(song);
  songRef.current = song;

  useEffect(() => {
    const engine = engineRef.current;
    return () => {
      engine.stopAll();
    };
  }, []);

  // Sequencer timer basato sui tick PAL (palSpeed / 50 Hz -> ms per step)
  useEffect(() => {
    if (!playing) {
      setPlayheadStep(null);
      return;
    }

    let step = 0;
    const playTick = () => {
      const cur = songRef.current;
      const stepDurSec = Math.max(0.08, (cur.palSpeed / 50) * 1.1);
      cur.voices.forEach((voice) => {
        if (voice.muted) return;
        const note = voice.steps[step] ?? '---';
        if (!isRestNote(note)) {
          engineRef.current.playNote(note, voice.waveform, voice.adsr, stepDurSec, cur.masterVolume);
        }
      });
      setPlayheadStep(step);
      step = (step + 1) % cur.stepCount;
    };

    playTick();
    const intervalMs = Math.max(90, Math.round((song.palSpeed / 50) * 1000));
    const id = window.setInterval(playTick, intervalMs);
    return () => {
      window.clearInterval(id);
      engineRef.current.stopAll();
    };
  }, [playing, song.palSpeed, song.stepCount]);

  const activeVoice = song.voices[activeVoiceIdx];

  const updateVoice = (idx: 0 | 1 | 2, updater: (v: SidVoiceTrack) => SidVoiceTrack) => {
    setSong((prev) => {
      const nextVoices: [SidVoiceTrack, SidVoiceTrack, SidVoiceTrack] = [
        prev.voices[0],
        prev.voices[1],
        prev.voices[2],
      ];
      nextVoices[idx] = updater(prev.voices[idx]);
      return { ...prev, voices: nextVoices };
    });
  };

  const setStepNote = (voiceIdx: 0 | 1 | 2, stepIdx: number, note: string) => {
    updateVoice(voiceIdx, (v) => {
      const steps = [...v.steps];
      steps[stepIdx] = note;
      return { ...v, steps };
    });
    setActiveVoiceIdx(voiceIdx);
    setSelectedStep(stepIdx);
    if (!isRestNote(note)) {
      const v = song.voices[voiceIdx];
      engineRef.current.playNote(note, v.waveform, v.adsr, 0.22, song.masterVolume);
    }
  };

  const generatedPython = useMemo(() => generatePythonSidScript(song), [song]);
  const generatedAcme = useMemo(
    () => generateAcmeMusicAsm(song, activeVoiceIdx),
    [song, activeVoiceIdx]
  );
  const displayedCode = exportMode === 'python' ? generatedPython : generatedAcme;

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(displayedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadCode = () => {
    const ext = exportMode === 'python' ? 'py' : 'asm';
    const blob = new Blob([displayedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sid_chiptune.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearVoice = (idx: 0 | 1 | 2) => {
    updateVoice(idx, (v) => ({ ...v, steps: v.steps.map(() => '---') }));
  };

  const currentCellNote = activeVoice.steps[selectedStep] ?? '---';
  const currentCellWord = noteToSidWord(currentCellNote);

  return (
    <div className="space-y-4">
      {/* Toolbar superiore */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink">
              SID Studio 6581 / 8580
            </h1>
            <span className="text-xs text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-ink truncate tabular-nums">
              {song.title} · {song.stepCount} step · PAL Speed {song.palSpeed}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Tracker polifonico a 3 voci con anteprima WebAudio, inviluppi ADSR ed export diretto verso{' '}
            <code className="font-mono text-ink">SIDChiptuneTracker</code> e{' '}
            <code className="font-mono text-ink">music_player.asm</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Scegli preset brano SID"
            value={song.id}
            onChange={(e) => {
              const p = SID_SONG_PRESETS.find((s) => s.id === e.target.value);
              if (p) {
                setPlaying(false);
                setSong(clonePreset(p));
              }
            }}
            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink focus:border-cobalt focus:outline-none cursor-pointer"
          >
            {SID_SONG_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                Preset: {p.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0 ${
              playing ? 'bg-red-600 hover:bg-red-700' : 'bg-cobalt hover:bg-cobalt-hover'
            }`}
          >
            {playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Ferma' : 'Riproduci'}
          </button>

          <button
            type="button"
            onClick={() => {
              onSaveToRepo(generatedPython, 'sid_chiptune');
              setSavedNotice(true);
              setTimeout(() => setSavedNotice(false), 1600);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Salvato' : 'Salva .py'}
          </button>

          <button
            type="button"
            onClick={() => onOpenInIde('examples/sid_chiptune.py', generatedPython)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt px-3.5 py-2 text-xs font-medium text-white hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Apri nell&apos;IDE Python
          </button>
        </div>
      </div>

      {/* Controlli tempo, lunghezza e SFX arcade */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-xl border border-line bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Parametri Sequencer &amp; Master</h2>
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-0.5 text-xs">
              {([16, 32] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    setSong((prev) => ({ ...prev, stepCount: cnt }));
                    if (selectedStep >= cnt) setSelectedStep(0);
                  }}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium cursor-pointer ${
                    song.stepCount === cnt ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                  }`}
                >
                  {cnt} Step
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="flex items-center justify-between text-ink-muted">
                <span>Velocità PAL (frame/step)</span>
                <span className="font-mono font-medium text-ink tabular-nums">{song.palSpeed}</span>
              </span>
              <input
                type="range"
                min={3}
                max={14}
                value={song.palSpeed}
                onChange={(e) => setSong((p) => ({ ...p, palSpeed: Number(e.target.value) }))}
                className="w-full accent-cobalt"
              />
            </label>

            <label className="space-y-1">
              <span className="flex items-center justify-between text-ink-muted">
                <span>Volume Master ($D418)</span>
                <span className="font-mono font-medium text-ink tabular-nums">{song.masterVolume}/15</span>
              </span>
              <input
                type="range"
                min={0}
                max={15}
                value={song.masterVolume}
                onChange={(e) => setSong((p) => ({ ...p, masterVolume: Number(e.target.value) }))}
                className="w-full accent-cobalt"
              />
            </label>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-line bg-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Banco Effetti Hardware (sid_driver.asm)</h2>
            <span className="font-mono text-[11px] text-ink-muted">8 preset SFX PAL</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SID_SFX_PRESETS.map((sfx) => (
              <button
                key={sfx.id}
                type="button"
                title={`${sfx.acmeConst} — ${sfx.description}`}
                onClick={() => engineRef.current.previewSfx(sfx.id, song.masterVolume)}
                className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink hover:border-cobalt hover:bg-cobalt-soft/50 cursor-pointer"
              >
                <span className="truncate">{sfx.label}</span>
                <Volume2 className="h-3.5 w-3.5 text-cobalt shrink-0" />
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Griglia Pattern 3 voci + Pannello Voce/ADSR */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch">
        {/* Pattern Matrix + Nota Picker */}
        <section className="lg:col-span-8 flex flex-col rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Pattern Tracker 3 Voci</h2>
              <p className="text-[11px] text-ink-muted font-mono tabular-nums">
                Cella attiva: Voce {activeVoice.id} · Step {String(selectedStep).padStart(2, '0')} ·{' '}
                {currentCellNote} ({currentCellWord === 0 ? '$0000' : `$${currentCellWord.toString(16).toUpperCase().padStart(4, '0')}`})
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleClearVoice(activeVoiceIdx)}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Svuota Voce {activeVoice.id}
            </button>
          </div>

          <div className="studio-scroll overflow-x-auto bg-code-bg p-3">
            <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="text-slate-400 border-b border-white/10">
                  <th className="py-1.5 pr-2 text-left w-24">Voce</th>
                  {Array.from({ length: song.stepCount }, (_, idx) => (
                    <th
                      key={idx}
                      className={`px-1 py-1.5 text-center ${
                        playheadStep === idx
                          ? 'text-emerald-300 font-bold'
                          : idx % 4 === 0
                            ? 'text-slate-200'
                            : 'text-slate-500'
                      }`}
                    >
                      {String(idx).padStart(2, '0')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {song.voices.map((voice, vIdx) => {
                  const idx = vIdx as 0 | 1 | 2;
                  return (
                    <tr key={voice.id} className={voice.muted ? 'opacity-45' : undefined}>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateVoice(idx, (v) => ({ ...v, muted: !v.muted }))}
                            title={voice.muted ? 'Riattiva voce' : 'Silenzia voce'}
                            className="rounded p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
                          >
                            {voice.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveVoiceIdx(idx)}
                            className={`text-left font-sans text-xs font-medium cursor-pointer ${
                              activeVoiceIdx === idx ? 'text-white underline' : 'text-slate-300'
                            }`}
                          >
                            V{voice.id} {voice.name.split(' ')[0]}
                          </button>
                        </div>
                      </td>
                      {Array.from({ length: song.stepCount }, (_, sIdx) => {
                        const note = voice.steps[sIdx] ?? '---';
                        const isSelected = activeVoiceIdx === idx && selectedStep === sIdx;
                        const isPlayhead = playheadStep === sIdx;
                        const isRest = isRestNote(note);
                        return (
                          <td key={sIdx} className="p-0.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveVoiceIdx(idx);
                                setSelectedStep(sIdx);
                                if (!isRest) {
                                  engineRef.current.playNote(
                                    note,
                                    voice.waveform,
                                    voice.adsr,
                                    0.18,
                                    song.masterVolume
                                  );
                                }
                              }}
                              className={`w-10 rounded px-1 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-cobalt text-white font-semibold'
                                  : isPlayhead
                                    ? 'bg-emerald-700/60 text-emerald-100'
                                    : isRest
                                      ? 'bg-white/5 text-slate-500 hover:bg-white/10'
                                      : 'bg-white/10 text-slate-100 hover:bg-white/20'
                              }`}
                            >
                              {note}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tastiera rapida per scrivere note nello step selezionato */}
          <div className="border-t border-line bg-canvas p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink">
                Inserisci nota in V{activeVoice.id} · Step {String(selectedStep).padStart(2, '0')}
              </span>
              <span className="text-[11px] text-ink-muted">
                Clicca una nota per scriverla e ascoltarla subito
              </span>
            </div>
            <div className="flex flex-wrap gap-1 font-mono">
              {TRACKER_NOTE_CHOICES.map((note) => {
                const active = currentCellNote === note;
                const isSharp = note.includes('#');
                return (
                  <button
                    key={note}
                    type="button"
                    onClick={() => {
                      setStepNote(activeVoiceIdx, selectedStep, note);
                      setSelectedStep((s) => (s + 1) % song.stepCount);
                    }}
                    className={`rounded px-2 py-1 text-[11px] border cursor-pointer transition-colors ${
                      active
                        ? 'border-cobalt bg-cobalt text-white font-semibold'
                        : isSharp
                          ? 'border-slate-700 bg-code-bg text-code-ink hover:border-cobalt'
                          : 'border-line bg-surface text-ink hover:border-cobalt'
                    }`}
                  >
                    {note}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pannello ADSR + Forma d'onda + Output Codice */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">
                Sintesi Voce {activeVoice.id}: {activeVoice.name}
              </h2>
              <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-0.5">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveVoiceIdx(idx)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-medium cursor-pointer ${
                      activeVoiceIdx === idx ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                    }`}
                  >
                    V{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(WAVEFORM_META) as SidWaveform[]).map((wf) => (
                <button
                  key={wf}
                  type="button"
                  onClick={() => updateVoice(activeVoiceIdx, (v) => ({ ...v, waveform: wf }))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    activeVoice.waveform === wf
                      ? 'border-cobalt bg-cobalt-soft text-cobalt'
                      : 'border-line bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {WAVEFORM_META[wf].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              {(
                [
                  ['attack', 'Attack', `${ATTACK_MS[activeVoice.adsr.attack]} ms`],
                  ['decay', 'Decay', `${DECAY_RELEASE_MS[activeVoice.adsr.decay]} ms`],
                  ['sustain', 'Sustain', `${Math.round((activeVoice.adsr.sustain / 15) * 100)}%`],
                  ['release', 'Release', `${DECAY_RELEASE_MS[activeVoice.adsr.release]} ms`],
                ] as [keyof SidAdsr, string, string][]
              ).map(([field, label, unit]) => (
                <label key={field} className="space-y-1">
                  <span className="flex items-center justify-between text-ink-muted tabular-nums">
                    <span>{label}</span>
                    <span className="font-mono text-ink">
                      {activeVoice.adsr[field]} · {unit}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={activeVoice.adsr[field]}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateVoice(activeVoiceIdx, (v) => ({
                        ...v,
                        adsr: { ...v.adsr, [field]: val },
                      }));
                    }}
                    className="w-full accent-cobalt"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex-1 flex flex-col rounded-xl border border-line bg-surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setExportMode('python')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    exportMode === 'python' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                  }`}
                >
                  Python c64lib
                </button>
                <button
                  type="button"
                  onClick={() => setExportMode('acme')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    exportMode === 'acme' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted'
                  }`}
                >
                  ACME Triplette
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copiato' : 'Copia'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCode}
                  className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                </button>
              </div>
            </div>
            <pre className="studio-scroll flex-1 max-h-64 overflow-auto bg-code-bg p-3 font-mono text-[11px] leading-5 text-code-ink">
              <code>{displayedCode}</code>
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
