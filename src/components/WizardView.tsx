import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Layers,
  Play,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import { C64_PALETTE, GameProject, SI_SPRITES_RAW } from '../data/c64Catalog';
import {
  BUILTIN_RESERVED_PREFIXES,
  deriveUniquePrefix,
  LEGO_TEMPLATES,
  promptToLegoManifest,
} from '../data/legoRegistry';
import {
  downloadTextFile,
  parseSpritesFromAsm,
  WizardProjectConfig,
} from '../utils/c64Utils';
import {
  generateProjectFromManifest,
  wizardConfigToManifest,
} from '../utils/legoCodegen';
import { playSidPresetSfx } from '../utils/sidAudio';

interface WizardViewProps {
  onCreateProject: (project: GameProject) => void;
  usedPrefixes?: string[];
}

type WizardMode = 'new-game' | 'migrate' | 'extend-engine';

const DEFAULT_SAMPLE_MIGRATION = `; Esempio di codice monolitico da migrare nell'engine
    lda #COLOR_WHITE
.clear_loop:
    sta $0400,x
    inx
    bne .clear_loop
    sta $D020
banner_txt:
    !scr "SCORE 0000", 0`;

export const WizardView: React.FC<WizardViewProps> = ({
  onCreateProject,
  usedPrefixes = BUILTIN_RESERVED_PREFIXES,
}) => {
  const [wizardMode, setWizardMode] = useState<WizardMode>('new-game');

  // --- State Wizard 1: Nuovo Gioco ---
  const parsedDefaults = useMemo(() => parseSpritesFromAsm(SI_SPRITES_RAW), []);
  const [step, setStep] = useState(1);
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(0);
  const [config, setConfig] = useState<WizardProjectConfig>({
    title: 'Star Patrol',
    slug: 'star-patrol',
    prefix: 'sp',
    description: 'Shooter arcade creato con il wizard guidato di C64 Game Engine.',
    borderColor: 6,
    bgColor: 0,
    textColor: 14,
    titleLine1: 'STAR PATROL 64',
    titleLine2: 'PREMI SPAZIO O FIRE PER INIZIARE',
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    playerStartX: 160,
    playerStartY: 185,
    playerColor: 13,
    playerSpeed: 2,
    sfxKind: 'laser',
    spritePixels: parsedDefaults[0]?.pixels ?? [],
  });

  const [promptText, setPromptText] = useState(
    'Un gioco sparatutto veloce stile galassia con navicella verde e ondate nemiche'
  );
  const generatedPreview = useMemo(
    () => generateProjectFromManifest(wizardConfigToManifest(config), undefined, config.spritePixels),
    [config]
  );
  const [previewFileIdx, setPreviewFileIdx] = useState(0);

  // --- State Wizard 2: Migrazione ---
  const [migStep, setMigStep] = useState(1);
  const [migPrefix, setMigPrefix] = useState('my');
  const [migSource, setMigSource] = useState(DEFAULT_SAMPLE_MIGRATION);
  const [migChecklist, setMigChecklist] = useState<Record<string, boolean>>({
    zp: true,
    hw: true,
    scr: false,
    test: false,
  });

  const migratedCode = useMemo(() => {
    const p = migPrefix.toLowerCase().replace(/[^a-z0-9]/g, '') || 'gm';
    return migSource
      .replace(/(^|[^a-zA-Z0-9_])\.([a-zA-Z_][a-zA-Z0-9_]*)/g, (_, pre, lbl) => {
        if (lbl.startsWith(`${p}_`)) return `${pre}.${lbl}`;
        return `${pre}.${p}_${lbl}`;
      })
      .replace(/!scr\s+"([^"]+)"/g, (_, txt: string) => `!scr "${txt.toLowerCase()}"`)
      .replace(/\bsta\s+\$D020\b/gi, 'jsr vic_set_border ; sostituito accesso diretto $D020')
      .replace(/\bsta\s+\$D021\b/gi, 'jsr vic_set_bg     ; sostituito accesso diretto $D021');
  }, [migPrefix, migSource]);

  // --- State Wizard 3: Estendi Engine ---
  const [extStep, setExtStep] = useState(1);
  const [modName, setModName] = useState('tilemap');
  const [modPurpose, setModPurpose] = useState('Gestione mappe di caratteri 40x25 e collisioni con lo sfondo');
  const [modZpBytes, setModZpBytes] = useState(2);

  const generatedModuleAsm = useMemo(() => {
    const clean = modName.toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'custom_mod';
    const upper = clean.toUpperCase();
    return `; =============================================================================
; C64 GAME ENGINE - ${clean}.asm
; =============================================================================
; ${modPurpose}
;
; REGOLE KISS + DRY:
; - Nessun riferimento a giochi specifici (nessun punteggio o logica di livello)
; - Usa solo ZP_TMP..ZP_ARG2 ($02-$1F) oppure alloca variabili in $034C+
; - Prefisso univoco per tutti i label locali: .${clean}_*
; =============================================================================

!src "c64hw.inc"

${upper}_VAR_BASE = $034C   ; Area libera dopo KBD_ROW ($0344-$034B) — ${modZpBytes} byte richiesti

; -----------------------------------------------------------------------------
; ${clean}_init - Inizializza il modulo ${clean}
; -----------------------------------------------------------------------------
${clean}_init:
    lda #$00
    sta ${upper}_VAR_BASE
    rts

; -----------------------------------------------------------------------------
; ${clean}_update - Aggiorna lo stato del modulo una volta per frame
; -----------------------------------------------------------------------------
${clean}_update:
.${clean}_loop:
    ; Implementa qui la primitiva generica
    rts
`;
  }, [modName, modPurpose, modZpBytes]);

  const selectSpriteTemplate = (idx: number) => {
    setSelectedTemplateIdx(idx);
    const tpl = parsedDefaults[idx];
    if (tpl) {
      setConfig((prev) => ({
        ...prev,
        spritePixels: tpl.pixels,
        playerColor: tpl.defaultColor,
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Wizard Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            Wizard Guidati Passo-Passo
          </h2>
          <p className="text-sm text-[#8b949e] mt-1 max-w-2xl">
            Segui la procedura guidata per creare un nuovo gioco, migrare un progetto esistente come{' '}
            <code className="text-[#d2a8ff]">c64-space-invaders</code> o estendere la libreria{' '}
            <code className="text-[#7ee787]">engine/</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#161b26] border border-[#2a3347]">
          <button
            type="button"
            onClick={() => setWizardMode('new-game')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              wizardMode === 'new-game' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            1. Nuovo Gioco
          </button>
          <button
            type="button"
            onClick={() => setWizardMode('migrate')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              wizardMode === 'migrate' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            2. Migra Repo nell'Engine
          </button>
          <button
            type="button"
            onClick={() => setWizardMode('extend-engine')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              wizardMode === 'extend-engine' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            3. Estendi l'Engine
          </button>
        </div>
      </div>

      {/* WIZARD 1: CREA NUOVO GIOCO */}
      {wizardMode === 'new-game' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Stepper column */}
          <aside className="lg:col-span-4 rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-4">
            <div className="text-xs font-semibold text-[#8b949e]">Percorso guidato (5 passi)</div>
            <div className="space-y-2">
              {[
                { n: 1, title: 'Identità e Prefisso ACME', desc: 'Cartella games/<slug>/ e prefisso label univoco' },
                { n: 2, title: 'Schermo VIC-II e Testo', desc: 'Colori bordo/sfondo e stringhe PETSCII' },
                { n: 3, title: 'Sprite e Memoria $2000', desc: 'Slot hardware 0–7 e blocco iniziale $80' },
                { n: 4, title: 'Input CIA 1 e Audio SID', desc: 'Joystick/Tastiera ed effetto sonoro Fuoco' },
                { n: 5, title: 'Genera e Apri nell’IDE', desc: 'Esporta i sorgenti pronti per make game' },
              ].map((s) => (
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

          {/* Step body */}
          <section className="lg:col-span-8 rounded-lg border border-[#2a3347] bg-[#161b26] p-6 flex flex-col justify-between gap-6">
            {step === 1 && (
              <div className="space-y-5">
                {/* Galleria Template Lego & Generatore Prompt-to-Game */}
                <div className="p-4 rounded-lg border border-[#2a3347] bg-[#0d1117] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#4f6df5]" />
                      <span className="text-xs font-semibold text-white">
                        Avvio Rapido Lego: Template Pronti & Prompt-to-Game
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#7ee787]">
                      Genera project.json + ASM
                    </span>
                  </div>

                  {/* Prompt-to-Lego natural language generator */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      placeholder="Descrivi il gioco (es. 'ping pong contro cpu', 'rana 3 corsie veloci' o 'platformer')"
                      className="flex-1 px-3 py-2 rounded border border-[#2a3347] bg-[#161b26] text-xs text-white focus:outline-none focus:border-[#4f6df5]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const manifest = promptToLegoManifest(promptText, usedPrefixes);
                        onCreateProject(generateProjectFromManifest(manifest));
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Genera da Prompt
                    </button>
                  </div>

                  {/* Template Gallery */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {LEGO_TEMPLATES.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3 rounded-lg border border-[#242c3d] bg-[#161b26] flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">{tpl.title}</span>
                            <button
                              type="button"
                              onClick={() => onCreateProject(generateProjectFromManifest(tpl.defaultManifest))}
                              className="px-2.5 py-1 rounded bg-[#232d42] hover:bg-[#4f6df5] text-[11px] font-medium text-white whitespace-nowrap shrink-0 transition-colors"
                            >
                              Usa Template
                            </button>
                          </div>
                          <p className="text-[11px] text-[#8b949e] leading-snug">{tpl.description}</p>
                        </div>
                        <div className="space-y-1 pt-1 border-t border-[#242c3d]">
                          <div className="flex flex-wrap gap-1">
                            {tpl.engineModules.slice(0, 4).map((m) => (
                              <span
                                key={m}
                                className="px-1.5 py-0.5 rounded bg-[#0d1117] border border-[#2a3347] text-[10px] font-mono text-[#79c0ff]"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                          <p className="text-[10.5px] text-[#8b949e] leading-snug">{tpl.knowledgeSummary}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white">Passo 1 · Identità e Convenzione del Monorepo</h3>
                  <p className="text-sm text-[#8b949e] mt-1">
                    Ogni gioco vive nella sua cartella <code className="text-[#ffa657]">games/&lt;nome&gt;/</code> e
                    usa un prefisso breve (es. <code className="text-[#79c0ff]">sp_</code>) su tutti i label locali,
                    così l’assembler ACME non genera conflitti tra moduli inclusi.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Titolo del Gioco</span>
                    <input
                      type="text"
                      value={config.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                        setConfig((prev) => {
                          const nextSlug = slug || prev.slug;
                          return {
                            ...prev,
                            title,
                            slug: nextSlug,
                            prefix: deriveUniquePrefix(nextSlug, usedPrefixes),
                          };
                        });
                      }}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white focus:outline-none focus:border-[#4f6df5]"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Cartella (games/...)</span>
                    <input
                      type="text"
                      value={config.slug}
                      onChange={(e) => setConfig((prev) => ({ ...prev, slug: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-[#ffa657] focus:outline-none focus:border-[#4f6df5]"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Prefisso Simboli e Label (2–5 caratteri)</span>
                    <input
                      type="text"
                      maxLength={5}
                      value={config.prefix}
                      onChange={(e) => setConfig((prev) => ({ ...prev, prefix: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-[#79c0ff] focus:outline-none focus:border-[#4f6df5]"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Descrizione breve</span>
                    <input
                      type="text"
                      value={config.description}
                      onChange={(e) => setConfig((prev) => ({ ...prev, description: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white focus:outline-none focus:border-[#4f6df5]"
                    />
                  </label>
                </div>

                <div className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] text-xs space-y-1">
                  <div className="font-medium text-[#c9d1d9]">Struttura che verrà generata:</div>
                  <div className="font-mono text-[#8b949e]">
                    games/{config.slug || 'nuovo-gioco'}/{config.prefix || 'gm'}_config.inc ·{' '}
                    {config.prefix || 'gm'}_main.asm
                    {config.usesSprites ? ` · ${config.prefix || 'gm'}_sprites.asm` : ''}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-semibold text-white">Passo 2 · Configura VIC-II e Schermata Titolo</h3>
                  <p className="text-sm text-[#8b949e] mt-1">
                    Il driver <code className="text-[#7ee787]">vic_driver.asm</code> espone{' '}
                    <code className="text-[#79c0ff]">vic_set_border</code> e{' '}
                    <code className="text-[#79c0ff]">vic_set_bg</code>. Le stringhe{' '}
                    <code className="text-[#ff7b72]">!scr</code> vengono convertite automaticamente in minuscolo perché
                    ACME mappa le minuscole sui codici schermo maiuscoli del C64.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { key: 'borderColor' as const, label: 'Colore Bordo ($D020)' },
                    { key: 'bgColor' as const, label: 'Colore Sfondo ($D021)' },
                    { key: 'textColor' as const, label: 'Colore Testo' },
                  ].map((picker) => (
                    <div key={picker.key} className="space-y-2">
                      <div className="text-xs font-medium text-[#c9d1d9]">
                        {picker.label}: <span className="text-white">{C64_PALETTE[config[picker.key]]?.name}</span>
                      </div>
                      <div className="grid grid-cols-8 gap-1.5">
                        {C64_PALETTE.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, [picker.key]: c.id }))}
                            title={`${c.name} (${c.constant})`}
                            className={`h-6 rounded border transition-transform ${
                              config[picker.key] === c.id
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
                    <span className="font-medium text-[#c9d1d9]">Riga 1 (Titolo)</span>
                    <input
                      type="text"
                      maxLength={36}
                      value={config.titleLine1}
                      onChange={(e) => setConfig((prev) => ({ ...prev, titleLine1: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[#c9d1d9]">Riga 2 (Istruzioni)</span>
                    <input
                      type="text"
                      maxLength={36}
                      value={config.titleLine2}
                      onChange={(e) => setConfig((prev) => ({ ...prev, titleLine2: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm font-mono text-white"
                    />
                  </label>
                </div>

                {/* Live mini screen preview */}
                <div
                  className="p-4 rounded-lg border-8 font-mono text-xs space-y-2"
                  style={{
                    borderColor: C64_PALETTE[config.borderColor]?.hex,
                    backgroundColor: C64_PALETTE[config.bgColor]?.hex,
                    color: C64_PALETTE[config.textColor]?.hex,
                  }}
                >
                  <div className="font-bold">{config.titleLine1.toUpperCase()}</div>
                  <div>{config.titleLine2.toUpperCase()}</div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-semibold text-white">Passo 3 · Gestione Sprite ($2000 / sprite_mgr.asm)</h3>
                  <p className="text-sm text-[#8b949e] mt-1">
                    Lo Sprite Manager alloca dinamicamente gli 8 slot VIC-II (<code className="text-[#79c0ff]">sprite_alloc</code>)
                    e carica i blocchi grafici 24×21 posizionati a partire da <code className="text-[#d2a8ff]">$2000</code> (blocco{' '}
                    <code className="text-[#d2a8ff]">$80</code>).
                  </p>
                </div>

                <label className="flex items-center gap-3 p-3 rounded-lg bg-[#0d1117] border border-[#242c3d] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.usesSprites}
                    onChange={(e) => setConfig((prev) => ({ ...prev, usesSprites: e.target.checked }))}
                    className="w-4 h-4 accent-[#4f6df5]"
                  />
                  <span className="text-sm text-white font-medium">
                    Abilita Sprite Giocatore (genera <code className="font-mono text-[#ffa657]">{config.prefix}_sprites.asm</code>)
                  </span>
                </label>

                {config.usesSprites && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-medium text-[#c9d1d9] mb-2">
                        Scegli uno sprite iniziale (da si_sprites.asm)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {parsedDefaults.slice(0, 7).map((sp, idx) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => selectSpriteTemplate(idx)}
                            className={`px-3 py-1.5 rounded border text-xs font-mono transition-colors ${
                              selectedTemplateIdx === idx
                                ? 'bg-[#232d42] border-[#4f6df5] text-white'
                                : 'bg-[#0d1117] border-[#2a3347] text-[#8b949e] hover:text-white'
                            }`}
                          >
                            {sp.label} ({sp.blockHex})
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <label className="space-y-1.5 text-xs">
                        <span className="font-medium text-[#c9d1d9]">Posizione X iniziale (24–230)</span>
                        <input
                          type="number"
                          min={24}
                          max={230}
                          value={config.playerStartX}
                          onChange={(e) => setConfig((prev) => ({ ...prev, playerStartX: Number(e.target.value) || 160 }))}
                          className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-sm text-white tabular-nums"
                        />
                      </label>
                      <label className="space-y-1.5 text-xs">
                        <span className="font-medium text-[#c9d1d9]">Posizione Y iniziale (50–229)</span>
                        <input
                          type="number"
                          min={50}
                          max={229}
                          value={config.playerStartY}
                          onChange={(e) => setConfig((prev) => ({ ...prev, playerStartY: Number(e.target.value) || 185 }))}
                          className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-sm text-white tabular-nums"
                        />
                      </label>
                      <label className="space-y-1.5 text-xs">
                        <span className="font-medium text-[#c9d1d9]">Velocità (px / frame)</span>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          value={config.playerSpeed}
                          onChange={(e) => setConfig((prev) => ({ ...prev, playerSpeed: Number(e.target.value) || 2 }))}
                          className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-sm text-white tabular-nums"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-semibold text-white">Passo 4 · Input CIA 1 ed Effetti Audio SID</h3>
                  <p className="text-sm text-[#8b949e] mt-1">
                    <code className="text-[#7ee787]">input.asm</code> interroga sia Porta 1 che Porta 2 con{' '}
                    <code className="text-[#79c0ff]">input_read_joy_any</code> ed evita interferenze con la tastiera.{' '}
                    <code className="text-[#7ee787]">sid_driver.asm</code> gestisce inviluppi ed effetti a ogni frame tramite{' '}
                    <code className="text-[#79c0ff]">sid_tick</code>.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="flex items-center gap-3 p-3 rounded-lg bg-[#0d1117] border border-[#242c3d] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.usesInput}
                      onChange={(e) => setConfig((prev) => ({ ...prev, usesInput: e.target.checked }))}
                      className="w-4 h-4 accent-[#4f6df5]"
                    />
                    <span className="text-sm text-white">Abilita Joystick + Tastiera (CIA 1)</span>
                  </label>
                  <label className="flex items-center gap-3 p-3 rounded-lg bg-[#0d1117] border border-[#242c3d] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.usesSid}
                      onChange={(e) => setConfig((prev) => ({ ...prev, usesSid: e.target.checked }))}
                      className="w-4 h-4 accent-[#4f6df5]"
                    />
                    <span className="text-sm text-white">Abilita Sintetizzatore Audio SID</span>
                  </label>
                </div>

                {config.usesSid && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#c9d1d9]">
                      Effetto sonoro sul tasto Fuoco (clicca per ascoltare):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'laser', label: 'Laser (Sweep)' },
                          { id: 'explosion', label: 'Esplosione (Noise)' },
                          { id: 'ufo', label: 'Sirena UFO' },
                          { id: 'blip', label: 'Blip Menu' },
                        ] as const
                      ).map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => {
                            setConfig((prev) => ({ ...prev, sfxKind: fx.id }));
                            playSidPresetSfx(fx.id);
                          }}
                          className={`p-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors ${
                            config.sfxKind === fx.id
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
                )}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold text-white">Passo 5 · Sorgenti Generati e Avvio nell’IDE</h3>
                    <p className="text-xs text-[#8b949e] mt-0.5">
                      Pronti per essere aperti subito nel Workspace o copiati nella cartella{' '}
                      <code className="text-[#ffa657]">games/{config.slug}/</code>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateProject(generatedPreview)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Crea e Apri nel Workspace
                  </button>
                </div>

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

                <pre className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] font-mono text-xs text-[#c9d1d9] max-h-72 overflow-auto">
                  {generatedPreview.files[previewFileIdx]?.content}
                </pre>
              </div>
            )}

            {/* Wizard Navigation Footer */}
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
              <span className="text-xs text-[#8b949e] tabular-nums">Passo {step} di 5</span>
              {step < 5 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(5, s + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors"
                >
                  Avanti
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onCreateProject(generatedPreview)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2ea043] hover:bg-[#3fb950] text-xs font-semibold text-white transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Apri nel Workspace
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* WIZARD 2: MIGRA UN PROGETTO ESISTENTE (es. c64-space-invaders) */}
      {wizardMode === 'migrate' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2a3347] pb-4">
            <div>
              <h3 className="text-lg font-semibold text-white">
                Wizard di Migrazione · Da Codice Monolitico (es. c64-space-invaders) a C64GameEngine
              </h3>
              <p className="text-xs text-[#8b949e] mt-1">
                Converti automaticamente i vecchi sorgenti separando hardware, label locali e codici PETSCII.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#0d1117] p-1 rounded border border-[#2a3347]">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMigStep(n)}
                  className={`px-3 py-1 rounded text-xs font-medium ${
                    migStep === n ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
                  }`}
                >
                  Passo {n}
                </button>
              ))}
            </div>
          </div>

          {migStep === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] space-y-2">
                <div className="font-semibold text-[#ffa657]">1. Separa Costanti Hardware e Variabili</div>
                <p className="text-xs text-[#8b949e] leading-relaxed">
                  Nei progetti originali tutto finiva in <code className="text-[#c9d1d9]">constants.inc</code>. Con il
                  motore unico, <code className="text-[#7ee787]">engine/c64hw.inc</code> contiene esclusivamente gli
                  indirizzi VIC-II/SID/CIA e viene incluso una sola volta da <code className="text-[#7ee787]">engine.asm</code>.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] space-y-2">
                <div className="font-semibold text-[#79c0ff]">2. Rispetta la Partizione Zero Page</div>
                <p className="text-xs text-[#8b949e] leading-relaxed">
                  L’engine riserva <code className="text-[#d2a8ff]">$02–$1F</code>. Sposta tutte le variabili veloci
                  del gioco (vite, coordinate, stato, punteggio) nell’intervallo <code className="text-[#7ee787]">$20–$7F</code>{' '}
                  dentro <code className="text-[#ffa657]">&lt;prefisso&gt;_config.inc</code>.
                </p>
              </div>
            </div>
          )}

          {migStep === 2 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#2a3347] text-[#8b949e]">
                  <tr>
                    <th className="py-2 pr-4">Codice Monolitico Originale</th>
                    <th className="py-2 pr-4">Chiamata API C64GameEngine</th>
                    <th className="py-2">Vantaggio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242c3d] font-mono">
                  <tr>
                    <td className="py-2.5 pr-4 text-[#ff7b72]">sta $D020 / sta $D021</td>
                    <td className="py-2.5 pr-4 text-[#7ee787]">jsr vic_set_border / vic_set_bg</td>
                    <td className="py-2.5 font-sans text-[#c9d1d9]">Nessuna dipendenza diretta dai registri VIC-II</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[#ff7b72]">lda $DC00 / and #$10</td>
                    <td className="py-2.5 pr-4 text-[#7ee787]">jsr input_read_joy_any + input_is_pressed</td>
                    <td className="py-2.5 font-sans text-[#c9d1d9]">Supporta Porta 1 + Porta 2 ed evita crosstalk tastiera</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[#ff7b72]">calcolo riga*40 a 8-bit su $0400</td>
                    <td className="py-2.5 pr-4 text-[#7ee787]">jsr text_gotoxy + jsr text_print</td>
                    <td className="py-2.5 font-sans text-[#c9d1d9]">Calcolo indirizzo a 16 bit senza overflow oltre la riga 7</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-[#ff7b72]">!scr "SCORE"</td>
                    <td className="py-2.5 pr-4 text-[#7ee787]">!scr "score", 0</td>
                    <td className="py-2.5 font-sans text-[#c9d1d9]">ACME converte le minuscole nei codici schermo corretti</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {migStep === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#8b949e]">
                  Incolla un blocco Assembly originale: rinomina i label locali <code className="text-white">.nome</code> con il
                  prefisso univoco e normalizza <code className="text-white">!scr</code> e registri VIC.
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[#c9d1d9]">Prefisso gioco:</span>
                  <input
                    type="text"
                    maxLength={5}
                    value={migPrefix}
                    onChange={(e) => setMigPrefix(e.target.value)}
                    className="w-20 px-2.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-[#79c0ff]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#ffa657]">Codice Originale</div>
                  <textarea
                    value={migSource}
                    onChange={(e) => setMigSource(e.target.value)}
                    spellCheck={false}
                    className="w-full h-56 p-3 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-xs text-[#c9d1d9] focus:outline-none focus:border-[#4f6df5]"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#7ee787]">Output Compatibile con C64GameEngine</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(migratedCode)}
                      className="inline-flex items-center gap-1 text-xs text-[#79c0ff] hover:text-white"
                    >
                      <Copy className="w-3 h-3" /> Copia
                    </button>
                  </div>
                  <pre className="w-full h-56 p-3 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-xs text-[#7ee787] overflow-auto">
                    {migratedCode}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {migStep === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { id: 'zp', label: 'Zero page spostata in $20–$7F dentro <prefix>_config.inc' },
                  { id: 'hw', label: 'Rimossi gli accessi diretti $D0xx / $D4xx / $DCxx nel codice gioco' },
                  { id: 'scr', label: 'Stringhe !scr convertite in minuscolo e terminate con , 0' },
                  { id: 'test', label: 'Verifica eseguita con make game GAME=<slug> e make test' },
                ].map((item) => (
                  <label
                    key={item.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-[#0d1117] border border-[#242c3d] cursor-pointer text-xs text-[#e6edf3]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(migChecklist[item.id])}
                      onChange={(e) => setMigChecklist((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                      className="w-4 h-4 accent-[#4f6df5]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              <pre className="p-3 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-xs text-[#79c0ff]">
                {`# Compila e testa il gioco migrato dentro Docker (nessun ACME locale richiesto)\nGAME=<slug> make docker-build\nmake docker-test`}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* WIZARD 3: ESTENDI L'ENGINE */}
      {wizardMode === 'extend-engine' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2a3347] pb-4">
            <div>
              <h3 className="text-lg font-semibold text-white">
                Wizard Espansione Engine · Crea un Nuovo Driver Riutilizzabile
              </h3>
              <p className="text-xs text-[#8b949e] mt-1">
                Progetta nuovi moduli per <code className="text-[#7ee787]">engine/</code> (es. Tilemap, IRQ Multiplexer, Collisioni AABB) senza rompere i giochi esistenti.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#0d1117] p-1 rounded border border-[#2a3347]">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setExtStep(n)}
                  className={`px-3 py-1 rounded text-xs font-medium ${
                    extStep === n ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
                  }`}
                >
                  Passo {n}
                </button>
              ))}
            </div>
          </div>

          {extStep === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-[#c9d1d9]">Nome Modulo (engine/&lt;nome&gt;.asm)</span>
                <input
                  type="text"
                  value={modName}
                  onChange={(e) => setModName(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-sm text-[#7ee787]"
                />
              </label>
              <label className="space-y-1.5 text-xs md:col-span-2">
                <span className="font-medium text-[#c9d1d9]">Responsabilità Unica (principio KISS)</span>
                <input
                  type="text"
                  value={modPurpose}
                  onChange={(e) => setModPurpose(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] text-sm text-white"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-[#c9d1d9]">Byte richiesti in RAM ($034C+)</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={modZpBytes}
                  onChange={(e) => setModZpBytes(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded border border-[#2a3347] bg-[#0d1117] font-mono text-sm text-white tabular-nums"
                />
              </label>
            </div>
          )}

          {extStep === 2 && (
            <div className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] text-xs space-y-2 text-[#c9d1d9]">
              <div className="font-semibold text-white">Pattern consigliato per mantenere l’engine leggero (!ifdef ACME)</div>
              <p className="text-[#8b949e]">
                Quando aggiungi driver opzionali (come il multiplexer sprite o il tilemap engine), racchiudi l’inclusione in{' '}
                <code className="text-[#7ee787]">engine/engine.asm</code> con flag opzionali:
              </p>
              <pre className="p-3 rounded bg-[#161b26] border border-[#2a3347] font-mono text-[#79c0ff]">
                {`; In games/<gioco>/<p>_config.inc:\nENGINE_USE_${modName.toUpperCase()} = 1\n\n; In engine/engine.asm:\n!ifdef ENGINE_USE_${modName.toUpperCase()} {\n    !src "${modName}.asm"\n}`}
              </pre>
            </div>
          )}

          {extStep === 3 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#7ee787]">engine/{modName}.asm</span>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${modName}.asm`, generatedModuleAsm)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white hover:border-[#445373]"
                >
                  <Download className="w-3.5 h-3.5" /> Scarica {modName}.asm
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-[#0d1117] border border-[#242c3d] font-mono text-xs text-[#c9d1d9] overflow-auto max-h-72">
                {generatedModuleAsm}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
