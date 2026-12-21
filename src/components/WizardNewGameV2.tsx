import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  HelpCircle,
  Layers,
  Loader2,
  Play,
  Plus,
  Redo2,
  Sliders,
  Sparkles,
  Undo2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { C64_PALETTE, ENGINE_FILES, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import {
  BUILTIN_RESERVED_PREFIXES,
  buildManifestForFamily,
  CLASSIC_MANIFEST_PRESETS,
  deriveUniquePrefix,
  GameFamilyId,
  GENRE_PROFILES,
  LEGO_TEMPLATES,
  LegoProjectManifest,
  migrateManifestV1ToV2,
  promptToLegoManifest,
} from '../data/legoRegistry';
import { downloadTextFile, parseSpritesFromAsm } from '../utils/c64Utils';
import { generateProjectFromManifest } from '../utils/legoCodegen';
import { validateManifest } from '../utils/manifestValidator';
import { playSidPresetSfx, SidPresetKind } from '../utils/sidAudio';
import { useStudioExperienceMode } from '../utils/studioPrefs';

interface WizardNewGameV2Props {
  onCreateProject: (project: GameProject) => void;
  usedPrefixes?: string[];
}

type EntryPath = 'prompt' | 'template' | 'steps';

const STEPS_META = [
  { n: 1, title: 'Identità', desc: 'Titolo, cartella e descrizione' },
  { n: 2, title: 'Tipo e Profilo', desc: 'Famiglia di gioco, assi e vite' },
  { n: 3, title: 'Regole', desc: 'Azioni su fuoco, urti e bonus' },
  { n: 4, title: 'Entità e Fisica', desc: 'Velocità, controlli e parametri del genere' },
  { n: 5, title: 'Grafica e Colori', desc: 'Tavolozza, sprite e schermata titolo' },
  { n: 6, title: 'Audio e Uscita', desc: 'Effetti SID, controllo e avvio' },
] as const;

const STEP_WHY: Record<number, { simple: string; expert: string }> = {
  1: {
    simple:
      'Il titolo identifica il tuo gioco nello Studio. Se il nome cambia, cartella e prefisso si aggiornano automaticamente senza rischi di conflitto.',
    expert:
      'Ogni gioco ha una cartella games/<slug>/ e un prefisso simboli ACME univoco (2–5 caratteri) per evitare collisioni di label tra moduli.',
  },
  2: {
    simple:
      'Scegliere la famiglia imposta automaticamente i controlli adatti, le collisioni e quante vite o punti servono per vincere.',
    expert:
      'GENRE_PROFILES determina i driver engine_*, lo scorrimento VIC-II, la modalità colore (hires/multicolor) e le variabili in Zero Page $20-$7F.',
  },
  3: {
    simple:
      'Le regole collegano ciò che accade su schermo (spari, urti, oggetti raccolti) al punteggio e agli effetti sonori senza scrivere codice.',
    expert:
      'Ogni regola viene tradotta dal codegen deterministico in subroutine 6502 isolate con chiamata a coll_check_aabb, sid_play e HUD BCD.',
  },
  4: {
    simple:
      'Qui bilanci il ritmo di gioco: quanto veloce si muove il personaggio, quanto salta in alto o quanti nemici appaiono.',
    expert:
      'I parametri scrivono le costanti *_SPEED / *_JUMP in <prefix>_config.inc e configurano le coordinate sprite iniziali nel range visibile 24..320 / 50..229.',
  },
  5: {
    simple:
      'Puoi scegliere colori leggibili per sfondo, cornice e protagonista, con un’anteprima immediata della schermata iniziale.',
    expert:
      'Seleziona gli indici palette C64 (0–15) per $D020 (bordo), $D021 (sfondo), Color RAM e blocco sprite $80+ ($2000).',
  },
  6: {
    simple:
      'Scegli l’effetto sonoro principale, controlla che il progetto non abbia errori e aprilo subito nell’emulatore.',
    expert:
      'Il validatore controlla budget Zero Page (max 96B), slot VIC-II (≤8 senza mux), segmenti ACME e licenze prima di generare il binario.',
  },
};

export const WizardNewGameV2: React.FC<WizardNewGameV2Props> = ({
  onCreateProject,
  usedPrefixes = BUILTIN_RESERVED_PREFIXES,
}) => {
  const [uxMode, setUxMode] = useStudioExperienceMode();
  const isExpert = uxMode === 'expert';

  const [entryPath, setEntryPath] = useState<EntryPath>('steps');
  const [step, setStep] = useState<number>(1);
  const [showWhy, setShowWhy] = useState<boolean>(false);
  const [promptText, setPromptText] = useState<string>(
    'Un gioco sparatutto veloce stile galassia con navicella ciano e ondate nemiche'
  );
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [clarifyQuestions, setClarifyQuestions] = useState<
    { id: string; question: string; options: string[] }[]
  >([]);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});

  const parsedDefaults = useMemo(() => parseSpritesFromAsm(SI_SPRITES_RAW), []);
  const [selectedSpriteIdx, setSelectedSpriteIdx] = useState<number>(0);
  const [customSpritePixels, setCustomSpritePixels] = useState<number[][] | undefined>(
    () => parsedDefaults[0]?.pixels
  );

  const initialManifest = useMemo(() => buildManifestForFamily('shooter', usedPrefixes), [usedPrefixes]);
  const [manifest, setManifest] = useState<LegoProjectManifest>(initialManifest);
  const [history, setHistory] = useState<LegoProjectManifest[]>([initialManifest]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);

  const updateManifest = (updater: LegoProjectManifest | ((prev: LegoProjectManifest) => LegoProjectManifest)) => {
    setManifest((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const newHistory = history.slice(0, historyIdx + 1);
      newHistory.push(next);
      setHistory(newHistory);
      setHistoryIdx(newHistory.length - 1);
      return next;
    });
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      const prevIdx = historyIdx - 1;
      setHistoryIdx(prevIdx);
      setManifest(history[prevIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      setManifest(history[nextIdx]);
    }
  };

  const [previewFileIdx, setPreviewFileIdx] = useState<number>(0);

  const family: GameFamilyId = manifest.profile?.family ?? 'shooter';
  const profileSpec = GENRE_PROFILES[family];

  const generatedPreview = useMemo(
    () => generateProjectFromManifest(manifest, undefined, customSpritePixels),
    [manifest, customSpritePixels]
  );

  const validation = useMemo(
    () => validateManifest(manifest, generatedPreview, ENGINE_FILES),
    [manifest, generatedPreview]
  );

  const playerComp =
    manifest.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer') ??
    manifest.components[0];
  const enemyOrBallComp = manifest.components.find(
    (c) =>
      c.type === 'SwarmSpawner' ||
      c.type === 'TrafficPool' ||
      c.type === 'CpuPaddle' ||
      c.type === 'BallEntity'
  );
  const emitterComp = manifest.components.find((c) => c.type === 'ProjectileEmitter');

  const handleFamilyChange = (nextFamily: GameFamilyId) => {
    const next = buildManifestForFamily(nextFamily, usedPrefixes);
    next.projectName = manifest.projectName;
    next.slug = manifest.slug;
    next.prefix = deriveUniquePrefix(manifest.slug, usedPrefixes);
    next.description = manifest.description;
    updateManifest(next);
  };

  const updatePlayerParam = (key: 'speed' | 'jumpImpulse' | 'inputMapping' | 'movementAxis', value: string | number) => {
    if (!playerComp) return;
    updateManifest((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === playerComp.id ? { ...c, params: { ...c.params, [key]: value } } : c
      ),
    }));
  };

  const updateEnemyParam = (key: 'speed' | 'count' | 'frequency', value: number) => {
    if (!enemyOrBallComp) return;
    updateManifest((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === enemyOrBallComp.id ? { ...c, params: { ...c.params, [key]: value } } : c
      ),
    }));
  };

  const currentSfxKind: SidPresetKind =
    (emitterComp?.params.sfxKind as SidPresetKind) ||
    (manifest.audio?.[0]?.preset as SidPresetKind) ||
    'laser';

  const setMainSfxKind = (kind: 'laser' | 'explosion' | 'ufo' | 'blip') => {
    updateManifest((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.type === 'ProjectileEmitter' ? { ...c, params: { ...c.params, sfxKind: kind } } : c
      ),
      rules: prev.rules.map((r) => ({
        ...r,
        actions: r.actions.map((a) => (a.type === 'play_sfx' ? { ...a, sfxKind: kind } : a)),
      })),
      audio: [{ id: 'main_sfx', name: `SFX ${kind.toUpperCase()}`, kind: 'sfx', preset: kind, trigger: 'on_fire' }],
    }));
  };

  return (
    <div className="space-y-6">
      {/* Barra modalità ingresso (R2.1) + Toggle Semplice/Esperta (R2.7) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-lg border border-[#2a3347] bg-[#161b26]">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Modalità di creazione gioco">
          <button
            type="button"
            onClick={() => setEntryPath('prompt')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              entryPath === 'prompt'
                ? 'bg-[#4f6df5] text-white'
                : 'bg-[#0d1117] text-[#8b949e] hover:text-white border border-[#2a3347]'
            }`}
          >
            Descrivilo a parole
          </button>
          <button
            type="button"
            onClick={() => setEntryPath('template')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              entryPath === 'template'
                ? 'bg-[#4f6df5] text-white'
                : 'bg-[#0d1117] text-[#8b949e] hover:text-white border border-[#2a3347]'
            }`}
          >
            Parti da un modello
          </button>
          <button
            type="button"
            onClick={() => setEntryPath('steps')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              entryPath === 'steps'
                ? 'bg-[#4f6df5] text-white'
                : 'bg-[#0d1117] text-[#8b949e] hover:text-white border border-[#2a3347]'
            }`}
          >
            Percorso guidato (6 passi)
          </button>
        </div>

        {/* Toggle Semplice / Esperta (R2.7) */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#8b949e] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5" />
            Livello dettagli:
          </span>
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0d1117] border border-[#2a3347]">
            <button
              type="button"
              onClick={() => setUxMode('simple')}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                !isExpert ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              Semplice
            </button>
            <button
              type="button"
              onClick={() => setUxMode('expert')}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
                isExpert ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              Esperta
            </button>
          </div>
        </div>
      </div>

      {/* VIA 1: Descrivilo a parole */}
      {entryPath === 'prompt' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-white">Descrivi il tuo gioco a parole</h3>
            <p className="text-sm text-[#8b949e] mt-1">
              Scrivi genere, colori, velocità o meccaniche principali: puoi creare subito il gioco oppure rifinirlo nei 6 passi.
            </p>
          </div>

          <textarea
            rows={3}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Es. 'Un ping pong veloce blu contro il computer', 'rana con 3 corsie veloci' oppure 'platformer con eroe rosso'"
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#2a3347] bg-[#0d1117] text-sm text-white focus:outline-none focus:border-[#4f6df5]"
          />

          {clarifyQuestions.length > 0 && (
            <div className="p-4 rounded-lg border border-[#4f6df5]/50 bg-[#0d1117] space-y-3">
              <div className="text-xs font-semibold text-[#79c0ff]">
                Domande rapide di chiarimento (opzionali)
              </div>
              {clarifyQuestions.map((q) => (
                <div key={q.id} className="space-y-1.5">
                  <div className="text-xs text-white font-medium">{q.question}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {q.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setClarifyAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`px-2.5 py-1 rounded text-xs border ${
                          clarifyAnswers[q.id] === opt
                            ? 'bg-[#4f6df5] border-[#4f6df5] text-white'
                            : 'bg-[#161b26] border-[#2a3347] text-[#c9d1d9] hover:border-[#4f6df5]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {aiError && (
            <div className="p-3 rounded-lg border border-[#f85149]/50 bg-[#0d1117] text-xs text-[#f85149]">
              {aiError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={aiLoading || !promptText.trim()}
              onClick={async () => {
                setAiLoading(true);
                setAiError(null);
                try {
                  const enrichedPrompt = [
                    promptText.trim(),
                    ...Object.entries(clarifyAnswers).map(([k, v]) => `${k}: ${v}`),
                  ].join(' · ');
                  const res = await fetch('/api/ai/brief-to-manifest', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt: enrichedPrompt }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    throw new Error(data?.error || `Errore HTTP ${res.status}`);
                  }
                  const normalized = migrateManifestV1ToV2(data.manifest);
                  normalized.prefix = deriveUniquePrefix(normalized.slug, usedPrefixes);
                  setManifest(normalized);
                  setEntryPath('steps');
                  setStep(2);
                } catch (err: any) {
                  setAiError(err?.message || 'Errore nella chiamata AI.');
                } finally {
                  setAiLoading(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {aiLoading ? 'Generazione AI...' : 'Genera con AI nei 6 passi'}
            </button>
            <button
              type="button"
              disabled={aiLoading || !promptText.trim()}
              onClick={async () => {
                setAiLoading(true);
                setAiError(null);
                try {
                  const res = await fetch('/api/ai/clarify-brief', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt: promptText }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data?.error || 'Errore chiarimento AI');
                  setClarifyQuestions(data.questions || []);
                  if ((data.questions || []).length === 0) {
                    setAiError('Il prompt è già chiaro! Premi "Genera con AI nei 6 passi".');
                  }
                } catch (err: any) {
                  setAiError(err?.message || 'Errore chiarimento AI.');
                } finally {
                  setAiLoading(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2a3347] bg-[#0d1117] hover:border-[#79c0ff] text-xs font-medium text-[#79c0ff] whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Chiarisci prima (max 3 domande)
            </button>
            <button
              type="button"
              onClick={() => {
                setAiError(null);
                const next = promptToLegoManifest(promptText, usedPrefixes);
                setManifest(next);
                setEntryPath('steps');
                setStep(2);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              Parser offline → 6 passi
            </button>
            <button
              type="button"
              onClick={() => {
                setAiError(null);
                const next = promptToLegoManifest(promptText, usedPrefixes);
                onCreateProject(generateProjectFromManifest(next));
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2a3347] bg-[#0d1117] hover:border-[#2ea043] text-xs font-medium text-[#7ee787] whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Crea subito (offline)
            </button>
          </div>
        </div>
      )}

      {/* VIA 2: Parti da un modello (inclusi R1.7 classic manifest presets) */}
      {entryPath === 'template' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-white">Modelli Lego Pronti</h3>
              <p className="text-sm text-[#8b949e] mt-1">
                Scegli un punto di partenza verificato dal registro dei profili di gioco o uno dei manifest classici.
              </p>
            </div>
            <Layers className="w-5 h-5 text-[#4f6df5] shrink-0" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LEGO_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-lg border border-[#2a3347] bg-[#0d1117] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="text-sm font-semibold text-white">{tpl.title}</div>
                  <p className="text-xs text-[#8b949e] leading-relaxed">{tpl.description}</p>
                  {isExpert && (
                    <div className="text-[11px] font-mono text-[#79c0ff] pt-1">
                      {tpl.engineModules.slice(0, 3).join(' · ')}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-[#1e2636]">
                  <button
                    type="button"
                    onClick={() => {
                      const cloned = JSON.parse(JSON.stringify(tpl.defaultManifest)) as LegoProjectManifest;
                      cloned.prefix = deriveUniquePrefix(cloned.slug, usedPrefixes);
                      setManifest(cloned);
                      setEntryPath('steps');
                      setStep(1);
                    }}
                    className="px-3 py-1.5 rounded border border-[#2a3347] hover:border-[#4f6df5] text-xs font-medium text-[#c9d1d9] whitespace-nowrap shrink-0"
                  >
                    Personalizza
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateProject(generateProjectFromManifest(tpl.defaultManifest))}
                    className="ml-auto px-3 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    Usa Modello
                  </button>
                </div>
              </div>
            ))}

            {/* R1.7 & R6.1 Manifest Classici delle 5 famiglie dimostrate */}
            {Object.entries(CLASSIC_MANIFEST_PRESETS).map(
              ([key, preset]) => (
                <div
                  key={key}
                  className="p-4 rounded-lg border border-[#2a3347] bg-[#0d1117] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-white">{preset.projectName}</div>
                    <p className="text-xs text-[#8b949e] leading-relaxed">{preset.description}</p>
                    <div className="text-[11px] text-[#7ee787]">
                      Preset classico · {preset.components.length} componenti · {preset.rules.length} regole
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#1e2636]">
                    <button
                      type="button"
                      onClick={() => {
                        const cloned = JSON.parse(JSON.stringify(preset)) as LegoProjectManifest;
                        cloned.prefix = deriveUniquePrefix(cloned.slug, usedPrefixes);
                        setManifest(cloned);
                        setEntryPath('steps');
                        setStep(1);
                      }}
                      className="px-3 py-1.5 rounded border border-[#2a3347] hover:border-[#4f6df5] text-xs font-medium text-[#c9d1d9] whitespace-nowrap shrink-0"
                    >
                      Personalizza
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cloned = JSON.parse(JSON.stringify(preset)) as LegoProjectManifest;
                        cloned.prefix = deriveUniquePrefix(cloned.slug, usedPrefixes);
                        onCreateProject(generateProjectFromManifest(cloned));
                      }}
                      className="ml-auto px-3 py-1.5 rounded bg-[#232d42] hover:bg-[#4f6df5] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      Apri Manifest
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* VIA 3: Wizard v2 a 6 passi (R2.2, R2.3, R2.4) */}
      {entryPath === 'steps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar passi */}
          <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-3">
            <div className="text-xs font-semibold text-[#8b949e]">Percorso guidato in 6 passi</div>
            <div className="space-y-2">
              {STEPS_META.map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => setStep(s.n)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    step === s.n
                      ? 'bg-[#1f293d] border-[#4f6df5] text-white'
                      : step > s.n
                      ? 'bg-[#111622] border-[#2a3347] text-[#c9d1d9]'
                      : 'bg-[#111622] border-[#242c3d] text-[#8b949e] hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>
                      0{s.n}. {s.title}
                    </span>
                    {step > s.n && <CheckCircle2 className="w-4 h-4 text-[#7ee787] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#8b949e] mt-1">{s.desc}</p>
                </button>
              ))}
            </div>
          </aside>

          {/* Corpo passo attivo */}
          <section className="lg:col-span-8 rounded-lg border border-[#2a3347] bg-[#161b26] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              {/* Barra progresso & Backtracking / Undo */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#2a3347] text-xs">
                <div className="flex items-center gap-2 text-[#8b949e]">
                  <span className="font-semibold text-[#79c0ff]">Passo {step} di 6</span>
                  <span>({Math.round((step / 6) * 100)}% completato) · {6 - step} passi rimanenti</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyIdx <= 0}
                    title="Annulla ultima modifica (Undo)"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1117] border border-[#2a3347] text-xs text-[#c9d1d9] disabled:opacity-40 hover:border-[#4f6df5]"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Indietro
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyIdx >= history.length - 1}
                    title="Ripristina modifica (Redo)"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d1117] border border-[#2a3347] text-xs text-[#c9d1d9] disabled:opacity-40 hover:border-[#4f6df5]"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                    Avanti
                  </button>
                </div>
              </div>

              {/* Header passo + bottone "Perché?" (R2.4) */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-white">
                    Passo {step} · {STEPS_META[step - 1].title}
                  </h3>
                  <p className="text-sm text-[#8b949e] mt-0.5">{STEPS_META[step - 1].desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWhy((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2a3347] bg-[#0d1117] text-xs font-medium text-[#79c0ff] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Perché?
                </button>
              </div>

              {showWhy && (
                <div className="p-3.5 rounded-lg border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] leading-relaxed">
                  {isExpert ? STEP_WHY[step].expert : STEP_WHY[step].simple}
                </div>
              )}

              {/* PASSO 1: IDENTITÀ (max 4 campi) */}
              {step === 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Nome del Gioco</span>
                    <input
                      type="text"
                      value={manifest.projectName}
                      onChange={(e) => {
                        const title = e.target.value;
                        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                        setManifest((prev) => {
                          const nextSlug = slug || prev.slug;
                          return {
                            ...prev,
                            projectName: title,
                            slug: nextSlug,
                            prefix: deriveUniquePrefix(nextSlug, usedPrefixes),
                            screen: {
                              ...prev.screen,
                              titleLine1: title.toUpperCase().slice(0, 32) || prev.screen.titleLine1,
                            },
                          };
                        });
                      }}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white focus:outline-none focus:border-[#4f6df5]"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Identificativo Cartella</span>
                    <input
                      type="text"
                      value={manifest.slug}
                      onChange={(e) => setManifest((prev) => ({ ...prev, slug: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-[#ffa657]"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs md:col-span-2">
                    <span className="font-medium text-[#c9d1d9]">Descrizione breve</span>
                    <input
                      type="text"
                      value={manifest.description}
                      onChange={(e) => setManifest((prev) => ({ ...prev, description: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white"
                    />
                  </label>

                  {isExpert && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Prefisso ACME univoco (2–5 caratteri)</span>
                      <input
                        type="text"
                        maxLength={5}
                        value={manifest.prefix}
                        onChange={(e) => setManifest((prev) => ({ ...prev, prefix: e.target.value }))}
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-[#79c0ff]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* PASSO 2: TIPO & PROFILO (dinamico da GENRE_PROFILES, R2.3) */}
              {step === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(Object.values(GENRE_PROFILES) as typeof GENRE_PROFILES[GameFamilyId][]).map((prof) => (
                      <button
                        key={prof.family}
                        type="button"
                        onClick={() => handleFamilyChange(prof.family)}
                        className={`p-3.5 rounded-lg border text-left transition-colors ${
                          family === prof.family
                            ? 'bg-[#1f293d] border-[#4f6df5] text-white'
                            : 'bg-[#0d1117] border-[#2a3347] text-[#c9d1d9] hover:border-[#445373]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{prof.title}</div>
                        <p className="text-[11px] text-[#8b949e] mt-1 leading-snug">{prof.summary}</p>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#242c3d]">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Asse di Movimento</span>
                      <select
                        value={playerComp?.params.movementAxis ?? profileSpec.movementAxes[0]}
                        onChange={(e) => updatePlayerParam('movementAxis', e.target.value)}
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                      >
                        {profileSpec.movementAxes.map((ax) => (
                          <option key={ax} value={ax}>
                            {ax === 'horizontal' ? 'Orizzontale' : ax === 'vertical' ? 'Verticale' : '4 Direzioni'}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">
                        {family === 'paddle' ? 'Punti Vittoria' : 'Vite Iniziali'}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={9}
                        value={manifest.progression?.lives ?? 3}
                        onChange={(e) => {
                          const lives = Math.max(1, Math.min(9, Number(e.target.value) || 3));
                          setManifest((prev) => ({
                            ...prev,
                            progression: {
                              ...(prev.progression ?? { levels: 1, lives }),
                              lives,
                            },
                            components: prev.components.map((c) =>
                              c.type === 'ScoreHUD' ? { ...c, params: { ...c.params, initialLives: lives } } : c
                            ),
                          }));
                        }}
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white tabular-nums"
                      />
                    </label>

                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Modalità Colore</span>
                      <select
                        value={manifest.profile?.colorMode ?? profileSpec.defaultColorMode}
                        onChange={(e) =>
                          setManifest((prev) => ({
                            ...prev,
                            profile: {
                              ...(prev.profile ?? {
                                family,
                                scroll: profileSpec.defaultScroll,
                                colorMode: profileSpec.defaultColorMode,
                                players: 1,
                              }),
                              colorMode: e.target.value as 'hires' | 'multicolor' | 'mixed',
                            },
                          }))
                        }
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                      >
                        <option value="hires">Alta Definizione (1 colore per sprite)</option>
                        <option value="multicolor">Multicolore (3 colori per sprite)</option>
                        <option value="mixed">Mista (Sprite Hires + Sfondo Multicolore)</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* PASSO 3: REGOLE */}
              {step === 3 && (
                <div className="space-y-3">
                  {manifest.rules.map((rule) => (
                    <label
                      key={rule.id}
                      className="flex items-start justify-between gap-4 p-3.5 rounded-lg border border-[#2a3347] bg-[#0d1117] cursor-pointer"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-medium text-white">{rule.label}</div>
                        <div className="text-xs text-[#8b949e]">
                          Quando: <span className="text-[#c9d1d9]">{rule.trigger.replace(/_/g, ' ')}</span> · Effetto:{' '}
                          <span className="text-[#7ee787]">
                            {rule.actions.map((a) => a.type.replace(/_/g, ' ')).join(', ')}
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) =>
                          setManifest((prev) => ({
                            ...prev,
                            rules: prev.rules.map((r) =>
                              r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                            ),
                          }))
                        }
                        className="w-4 h-4 mt-1 accent-[#4f6df5]"
                      />
                    </label>
                  ))}
                </div>
              )}

              {/* PASSO 4: ENTITÀ E FISICA (campi dinamici per famiglia, R2.3) */}
              {step === 4 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {playerComp && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">
                        Velocità Giocatore ({playerComp.params.speed ?? 3} px/frame)
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        value={playerComp.params.speed ?? 3}
                        onChange={(e) => updatePlayerParam('speed', Number(e.target.value))}
                        className="w-full accent-[#4f6df5]"
                      />
                    </label>
                  )}

                  {playerComp && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Controllo Principale</span>
                      <select
                        value={playerComp.params.inputMapping ?? 'JOY_ANY'}
                        onChange={(e) => updatePlayerParam('inputMapping', e.target.value)}
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                      >
                        <option value="JOY_ANY">Joystick + Tastiera</option>
                        <option value="JOY_2">Joystick Porta 2</option>
                        <option value="JOY_1">Joystick Porta 1</option>
                        <option value="WASD">Solo Tastiera (WASD / Frecce)</option>
                      </select>
                    </label>
                  )}

                  {family === 'platformer' && playerComp && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">
                        Forza del Salto ({playerComp.params.jumpImpulse ?? 4})
                      </span>
                      <input
                        type="range"
                        min={2}
                        max={7}
                        value={playerComp.params.jumpImpulse ?? 4}
                        onChange={(e) => updatePlayerParam('jumpImpulse', Number(e.target.value))}
                        className="w-full accent-[#4f6df5]"
                      />
                    </label>
                  )}

                  {enemyOrBallComp && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">
                        {family === 'paddle'
                          ? `Velocità Palla / CPU (${enemyOrBallComp.params.speed ?? 2})`
                          : `Velocità Nemici / Ostacoli (${enemyOrBallComp.params.speed ?? 2})`}
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        value={enemyOrBallComp.params.speed ?? 2}
                        onChange={(e) => updateEnemyParam('speed', Number(e.target.value))}
                        className="w-full accent-[#4f6df5]"
                      />
                    </label>
                  )}

                  {enemyOrBallComp && family !== 'paddle' && (
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">
                        Quantità Nemici / Ostacoli ({enemyOrBallComp.params.count ?? 1})
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={enemyOrBallComp.params.count ?? 1}
                        onChange={(e) => updateEnemyParam('count', Number(e.target.value))}
                        className="w-full accent-[#4f6df5]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* PASSO 5: GRAFICA E COLORI (no hex in modalità Semplice, R2.2/R2.7) */}
              {step === 5 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {(
                      [
                        {
                          key: 'borderColor',
                          label: isExpert ? 'Bordo ($D020)' : 'Colore Bordo',
                        },
                        {
                          key: 'bgColor',
                          label: isExpert ? 'Sfondo ($D021)' : 'Colore Sfondo',
                        },
                        {
                          key: 'textColor',
                          label: 'Colore Testo',
                        },
                      ] as const
                    ).map((picker) => (
                      <div key={picker.key} className="space-y-2">
                        <div className="text-xs font-medium text-[#c9d1d9]">
                          {picker.label}:{' '}
                          <span className="text-white">{C64_PALETTE[manifest.screen[picker.key]]?.name}</span>
                        </div>
                        <div className="grid grid-cols-8 gap-1.5">
                          {C64_PALETTE.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                setManifest((prev) => ({
                                  ...prev,
                                  screen: { ...prev.screen, [picker.key]: c.id },
                                }))
                              }
                              title={isExpert ? `${c.name} (${c.constant})` : c.name}
                              className={`h-6 rounded border transition-transform ${
                                manifest.screen[picker.key] === c.id
                                  ? 'border-white scale-110 ring-1 ring-white'
                                  : 'border-[#2a3347]'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Titolo Schermata Iniziale</span>
                      <input
                        type="text"
                        maxLength={36}
                        value={manifest.screen.titleLine1}
                        onChange={(e) =>
                          setManifest((prev) => ({
                            ...prev,
                            screen: { ...prev.screen, titleLine1: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white"
                      />
                    </label>
                    <label className="space-y-1.5 text-xs">
                      <span className="font-medium text-[#c9d1d9]">Messaggio Istruzioni</span>
                      <input
                        type="text"
                        maxLength={36}
                        value={manifest.screen.titleLine2}
                        onChange={(e) =>
                          setManifest((prev) => ({
                            ...prev,
                            screen: { ...prev.screen, titleLine2: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#c9d1d9]">Aspetto Sprite Protagonista</div>
                    <div className="flex flex-wrap gap-2">
                      {parsedDefaults.slice(0, 6).map((sp, idx) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setSelectedSpriteIdx(idx);
                            setCustomSpritePixels(sp.pixels);
                            if (playerComp) {
                              setManifest((prev) => ({
                                ...prev,
                                components: prev.components.map((c) =>
                                  c.id === playerComp.id ? { ...c, color: sp.defaultColor } : c
                                ),
                              }));
                            }
                          }}
                          className={`px-3 py-1.5 rounded border text-xs transition-colors ${
                            selectedSpriteIdx === idx
                              ? 'bg-[#232d42] border-[#4f6df5] text-white'
                              : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                          }`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Anteprima schermo */}
                  <div
                    className="p-4 rounded-lg border-8 font-mono text-xs space-y-1.5"
                    style={{
                      borderColor: C64_PALETTE[manifest.screen.borderColor]?.hex,
                      backgroundColor: C64_PALETTE[manifest.screen.bgColor]?.hex,
                      color: C64_PALETTE[manifest.screen.textColor]?.hex,
                    }}
                  >
                    <div className="font-bold">{manifest.screen.titleLine1.toUpperCase()}</div>
                    <div>{manifest.screen.titleLine2.toUpperCase()}</div>
                  </div>
                </div>
              )}

              {/* PASSO 6: AUDIO & USCITA */}
              {step === 6 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#c9d1d9]">
                      Effetto sonoro principale (clicca per ascoltare):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'laser', label: 'Laser' },
                          { id: 'explosion', label: 'Esplosione' },
                          { id: 'ufo', label: 'Sirena' },
                          { id: 'blip', label: 'Rimbalzo / Blip' },
                        ] as const
                      ).map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => {
                            setMainSfxKind(fx.id);
                            playSidPresetSfx(fx.id);
                          }}
                          className={`p-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors ${
                            currentSfxKind === fx.id
                              ? 'bg-[#1f293d] border-[#4f6df5] text-white'
                              : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                          }`}
                        >
                          <span>{fx.label}</span>
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Riepilogo validazione */}
                  <div className="p-3.5 rounded-lg border border-[#2a3347] bg-[#0d1117] text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[#c9d1d9]">
                      Stato progetto:{' '}
                      <strong className={validation.valid ? 'text-[#7ee787]' : 'text-[#ff7b72]'}>
                        {validation.valid ? 'Pronto per giocare' : `${validation.errors.length} errori da correggere`}
                      </strong>
                      {isExpert && (
                        <span className="font-mono text-[#8b949e] ml-2">
                          · ZP {validation.zpUsedBytes}/{validation.zpBudgetBytes}B · Sprite {validation.estimatedSprites}/8
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onCreateProject(generatedPreview)}
                      disabled={!validation.valid}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Crea e Gioca nel Workspace
                    </button>
                  </div>

                  {isExpert && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1 border-b border-[#2a3347] pb-2">
                        {generatedPreview.files.map((f, idx) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPreviewFileIdx(idx)}
                            className={`px-3 py-1.5 rounded text-xs font-mono transition-colors ${
                              previewFileIdx === idx
                                ? 'bg-[#232d42] text-white'
                                : 'text-[#8b949e] hover:text-white'
                            }`}
                          >
                            {f.name}
                          </button>
                        ))}
                        {generatedPreview.files[previewFileIdx] && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                generatedPreview.files[previewFileIdx].name,
                                generatedPreview.files[previewFileIdx].content
                              )
                            }
                            className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#c9d1d9] hover:text-white"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Scarica file
                          </button>
                        )}
                      </div>
                      <pre className="p-3.5 rounded-lg bg-[#0d1117] border border-[#242c3d] font-mono text-xs text-[#c9d1d9] max-h-56 overflow-auto">
                        {generatedPreview.files[previewFileIdx]?.content}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer navigazione 6 passi */}
            <div className="flex items-center justify-between pt-4 border-t border-[#2a3347]">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#2a3347] bg-[#111622] text-xs font-medium text-[#c9d1d9] disabled:opacity-40 hover:border-[#445373] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Indietro
              </button>
              <span className="text-xs text-[#8b949e] tabular-nums">Passo {step} di 6</span>
              {step < 6 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(6, s + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors"
                >
                  Avanti
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onCreateProject(generatedPreview)}
                  disabled={!validation.valid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2ea043] hover:bg-[#3fb950] disabled:opacity-40 text-xs font-semibold text-white transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Apri nel Workspace
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
