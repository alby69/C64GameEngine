import React, { useMemo, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { GameProject } from '../data/c64Catalog';
import { BUILTIN_RESERVED_PREFIXES } from '../data/legoRegistry';
import { downloadTextFile } from '../utils/c64Utils';
import { WizardNewGameV2 } from './WizardNewGameV2';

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

      {/* WIZARD 1: CREA NUOVO GIOCO (v2 a 6 passi) */}
      {wizardMode === 'new-game' && (
        <WizardNewGameV2 onCreateProject={onCreateProject} usedPrefixes={usedPrefixes} />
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
