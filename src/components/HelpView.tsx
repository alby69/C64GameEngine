import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Code2,
  Copy,
  Gamepad2,
  HelpCircle,
  Layers,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { GENRE_PROFILES } from '../data/legoGenreProfiles';
import { ENGINE_VERSION, SUPPORTED_MANIFEST_SCHEMA_VERSION } from '../utils/manifestValidator';

interface HelpViewProps {
  onOpenGameInWorkspace: (projectId: string) => void;
  onOpenTab: (tab: 'workspace' | 'wizard' | 'editor' | 'play' | 'roadmap') => void;
}

type HelpTopicId = 'tutorial10' | 'overview' | 'controls' | 'acme' | 'multiplexer' | 'build' | 'faq';

interface HelpTopic {
  id: HelpTopicId;
  title: string;
  subtitle: string;
  keywords: string;
}

const TOPICS: HelpTopic[] = [
  {
    id: 'tutorial10',
    title: 'Tutorial: Primo Gioco in 10 Minuti',
    subtitle: 'Percorso guidato passo-passo (R7.3) + 13 famiglie di gioco',
    keywords: 'tutorial 10 minuti primo gioco guida step wizard prompt crea rifinisci gioca esporta famiglie',
  },
  {
    id: 'overview',
    title: 'Guida Rapida Studio',
    subtitle: 'Come usare Crea, Rifinisci (Editor + SID), Gioca/Esporta e Wizard',
    keywords: 'studio crea rifinisci editor wizard audio sid gioca esporta',
  },
  {
    id: 'controls',
    title: 'Comandi Giochi',
    subtitle: 'Tasti e joystick per Asteroidi, Frog e Space Invaders',
    keywords: 'comandi tastiera joystick asteroidi frog space invaders fuoco o p q h wasd pausa',
  },
  {
    id: 'acme',
    title: 'Regole ACME & Zero Page',
    subtitle: 'Sintassi 6502, label locali, !scr e API engine',
    keywords: 'acme zero page !scr label locali $02 $1f $20 $7f vic sid cia raster_lanes',
  },
  {
    id: 'multiplexer',
    title: 'Multiplexer 24 Sprite',
    subtitle: 'Come funziona sprite_mux.asm e RAM $C000',
    keywords: 'multiplexer sprite mux irq raster $c000 24 virtuali',
  },
  {
    id: 'build',
    title: 'Compilazione .PRG, .CRT, VICE & Test',
    subtitle: 'Compilatore browser, CLI c64forge, Make multi-gioco e c64test.py',
    keywords: 'make test-all acme docker vice x64sc prg crt c64test python symbols frog c64forge',
  },
  {
    id: 'faq',
    title: 'Risoluzione Problemi',
    subtitle: 'Errori comuni di assemblaggio, licenze e video',
    keywords: 'faq bug errore maiuscole screen ram label duplicata focus licenze credits',
  },
];

const TUTORIAL_STEPS: {
  time: string;
  title: string;
  titleEn: string;
  detail: string;
  ctaLabel: string;
  targetTab: 'wizard' | 'workspace' | 'editor' | 'play';
}[] = [
  {
    time: 'Min 0–2',
    title: '1. Scegli un Modello o Descrivilo a Parole',
    titleEn: 'Pick a Template or Describe with Words',
    detail:
      'Apri Nuovo Gioco (Wizard v2): scegli "Descrivilo a parole", "Parti da un modello" tra le 13 famiglie oppure "Modalità esperta". Bastano titolo, famiglia e un paio di regole per generare un manifest JSON v2 valido.',
    ctaLabel: 'Apri Nuovo Gioco',
    targetTab: 'wizard',
  },
  {
    time: 'Min 2–4',
    title: '2. Modifica Scena & Regole nello spazio Crea',
    titleEn: 'Edit Scene & Rules in Create',
    detail:
      'Nel Workspace a 3 colonne, sposta i blocchi LEGO sul canvas 320×200 (sinistra), controlla gli errori in tempo reale nella Console Errori ACME & Manifest (centro) e usa Chat AI o AgentMesh Multi-Agente (destra) con diff approvabili e Annulla/Ripristina.',
    ctaLabel: 'Vai a Crea',
    targetTab: 'workspace',
  },
  {
    time: 'Min 4–6',
    title: '3. Rifinisci Grafica, Tileset & Audio SID',
    titleEn: 'Refine Sprites, Tilesets & SID Audio',
    detail:
      'Passa a Rifinisci per disegnare o importare PNG in batch negli editor Sprite (24×21), Caratteri (8×8 con deduplica), Schermi (40×25), Mappe Livelli e sintetizzare effetti o brani 3-voci nello Studio Audio SID.',
    ctaLabel: 'Vai a Rifinisci',
    targetTab: 'editor',
  },
  {
    time: 'Min 6–8',
    title: '4. Verifica CPU 6502, Hitbox e Licenze Asset',
    titleEn: 'Verify 6502 CPU, Hitboxes & Licenses',
    detail:
      'Attiva la modalità 6502 Reale nel Monitor VIC-II, controlla i registri hardware e verifica nel pannello Build/Manifest che tutti gli asset abbiano una licenza pubblica valida (CC0, CC-BY o own) per sbloccare la pubblicazione.',
    ctaLabel: 'Controlla in Crea',
    targetTab: 'workspace',
  },
  {
    time: 'Min 8–10',
    title: '5. Gioca, Esporta (.PRG / .D64 / .CRT) & Condividi',
    titleEn: 'Play, Export (.PRG / .D64 / .CRT) & Share',
    detail:
      'Apri Gioca / Esporta: gioca a schermo esteso, scarica il file .PRG o disco .D64 per VICE/SD2IEC, la cartuccia .CRT per Kung Fu Flash, genera CREDITS.txt o copia il link #c64game= da condividere nella Galleria.',
    ctaLabel: 'Vai a Gioca / Esporta',
    targetTab: 'play',
  },
];

export const HelpView: React.FC<HelpViewProps> = ({ onOpenGameInWorkspace, onOpenTab }) => {
  const [activeTopic, setActiveTopic] = useState<HelpTopicId>('tutorial10');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const genreProfilesList = useMemo(() => Object.values(GENRE_PROFILES), []);

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOPICS;
    return TOPICS.filter((t) =>
      `${t.title} ${t.subtitle} ${t.keywords}`.toLowerCase().includes(q)
    );
  }, [query]);

  const copyCommand = (text: string, key: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const selectedTopic = filteredTopics.some((t) => t.id === activeTopic)
    ? activeTopic
    : filteredTopics[0]?.id ?? 'tutorial10';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            Guida Operativa &amp; Tutorial C64 Game Engine Studio
          </h2>
          <p className="text-sm text-[#8b949e] mt-1 max-w-3xl">
            Percorso rapido in 10 minuti, catalogo delle 13 famiglie di gioco, architettura Assembly ACME e pipeline di export <code className="text-[#7ee787]">.PRG / .D64 / .CRT</code> (Engine v{ENGINE_VERSION} · Schema v{SUPPORTED_MANIFEST_SCHEMA_VERSION}).
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca argomento (es. tutorial, !scr, crt)..."
            aria-label="Cerca nella guida"
            className="w-full pl-9 pr-3 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#4f6df5]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Topic Index */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-2">
          {filteredTopics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => setActiveTopic(topic.id)}
              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                selectedTopic === topic.id
                  ? 'border-[#4f6df5] bg-[#1b2438] text-white'
                  : 'border-[#2a3347] bg-[#161b26] text-[#c9d1d9] hover:border-[#3c4a66]'
              }`}
            >
              <div className="text-xs font-semibold">{topic.title}</div>
              <div className="text-[11px] text-[#8b949e] mt-0.5">{topic.subtitle}</div>
            </button>
          ))}

          <div className="pt-3 border-t border-[#2a3347] space-y-2">
            <div className="text-[11px] font-semibold text-[#8b949e] px-1">Collegamenti Rapidi</div>
            <button
              type="button"
              onClick={() => onOpenTab('wizard')}
              className="w-full text-left px-3 py-2 rounded border border-[#2a3347] bg-[#111622] hover:border-[#4f6df5] text-xs text-white font-medium transition-colors flex items-center justify-between"
            >
              <span>Wizard Nuovo Gioco</span>
              <Sparkles className="w-3.5 h-3.5 text-[#79c0ff]" />
            </button>
            <button
              type="button"
              onClick={() => onOpenGameInWorkspace('frog')}
              className="w-full text-left px-3 py-2 rounded border border-[#2a3347] bg-[#111622] hover:border-[#4f6df5] text-xs text-[#7ee787] transition-colors"
            >
              Prova Frog nel Monitor
            </button>
            <button
              type="button"
              onClick={() => onOpenGameInWorkspace('asteroids')}
              className="w-full text-left px-3 py-2 rounded border border-[#2a3347] bg-[#111622] hover:border-[#4f6df5] text-xs text-[#ffa657] transition-colors"
            >
              Prova Asteroidi nel Monitor
            </button>
            <button
              type="button"
              onClick={() => onOpenGameInWorkspace('space-invaders')}
              className="w-full text-left px-3 py-2 rounded border border-[#2a3347] bg-[#111622] hover:border-[#4f6df5] text-xs text-[#79c0ff] transition-colors"
            >
              Prova Space Invaders nel Monitor
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('roadmap')}
              className="w-full text-left px-3 py-2 rounded border border-[#2a3347] bg-[#111622] hover:border-[#4f6df5] text-xs text-[#d2a8ff] transition-colors"
            >
              Vedi Roadmap e Architettura
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-6">
          {selectedTopic === 'tutorial10' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-lg font-semibold text-white">
                    <Clock className="w-5 h-5 text-[#7ee787]" />
                    Il Tuo Primo Gioco C64 in 10 Minuti (Tutorial Guidato)
                  </div>
                  <p className="text-xs text-[#8b949e] mt-1">
                    Workflow completo in 5 tappe — disponibile anche in versione estesa in{' '}
                    <code className="text-[#79c0ff]">docs/TUTORIAL_10_MINUTI.md</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTab('wizard')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  Inizia ora dal Wizard
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3">
                {TUTORIAL_STEPS.map((step) => (
                  <div
                    key={step.time}
                    className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#1b2438] border border-[#4f6df5]/40 font-mono text-[11px] font-semibold text-[#79c0ff]">
                          {step.time}
                        </span>
                        <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                        <span className="text-[11px] text-[#8b949e]">({step.titleEn})</span>
                      </div>
                      <p className="text-xs text-[#c9d1d9] leading-relaxed">{step.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTab(step.targetTab)}
                      className="px-3 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-xs font-medium text-[#7ee787] whitespace-nowrap shrink-0"
                    >
                      {step.ctaLabel}
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-2 border-t border-[#242c3d]">
                <h3 className="text-sm font-semibold text-white">
                  Le {genreProfilesList.length} Famiglie di Gioco Supportate (Manifest v2 + Template)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {genreProfilesList.map((profile) => (
                    <div
                      key={profile.family}
                      className="p-3 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{profile.title}</span>
                        <span className="font-mono text-[10px] text-[#79c0ff]">{profile.family}</span>
                      </div>
                      <p className="text-[11px] text-[#8b949e] leading-snug">{profile.summary}</p>
                      <div className="text-[10px] font-mono text-[#7ee787]">
                        Scroll: {profile.defaultScroll} · Colore: {profile.defaultColorMode}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'overview' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <BookOpen className="w-5 h-5 text-[#79c0ff]" />
                Architettura a 3 Spazi dello Studio di Sviluppo
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                <strong>C64 Game Engine Studio</strong> organizza l'intero ciclo di sviluppo in tre spazi essenziali (
                <strong>Crea</strong>, <strong>Rifinisci</strong>, <strong>Gioca / Esporta</strong>) sincronizzati con la libreria Assembly 6502 (
                <code className="text-[#7ee787]">engine/</code>) e i progetti <code className="text-[#ffa657]">games/</code>.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">1. Crea (3 Colonne + AgentMesh + Console)</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Alterna <em>Builder Lego</em> e <em>Codice ASM</em>: trascina entità sulla scena 320×200 (snap 8×8), usa Chat AI o AgentMesh Multi-Agente e verifica gli errori nella <em>Console Errori ACME &amp; Manifest</em> con il Monitor <code className="text-[#7ee787]">6502 Reale</code>.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">2. Rifinisci (Editor Grafici, Batch PNG &amp; Audio SID)</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Disegna o importa da <strong>PNG singolo o batch cartella</strong> Caratteri 8×8 (<code className="text-[#d2a8ff]">$3000</code>), Sprite 24×21 / 12×21 (<code className="text-[#d2a8ff]">$2000</code>), Schermi 40×25, Mappe Livelli RLE e suoni nel sintetizzatore SID a 3 voci.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">3. Gioca / Esporta (Galleria, .CRT &amp; Condivisione)</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Esegui i giochi a schermo intero, esporta <code className="text-[#7ee787]">.PRG</code>, dischi{' '}
                    <code className="text-[#79c0ff]">.D64</code>, cartucce <code className="text-[#ffa657]">.CRT</code>, bundle Nostr/IPFS o link condivisibili con controllo automatico di licenza (<code className="text-[#d2a8ff]">CREDITS.txt</code>).
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">4. Nuovo Gioco (Wizard v2 &amp; 13 Famiglie)</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Crea progetti da prompt naturale o template per tutte le 13 famiglie di gioco (<code className="text-[#ffa657]">Schema v{SUPPORTED_MANIFEST_SCHEMA_VERSION}</code>) in modalità Semplice o Esperta.
                  </p>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'controls' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <Gamepad2 className="w-5 h-5 text-[#7ee787]" />
                Comandi di Gioco (Tastiera &amp; Joystick)
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                Tutti i giochi supportano sia i tasti fisici della tastiera che i pulsanti virtuali sotto il monitor
                VIC-II. Su emulatore VICE, assicurati di cliccare dentro la finestra per dare focus alla tastiera.
              </p>

              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#ffa657] mb-2">Asteroidi (games/asteroids/)</h3>
                  <table className="w-full text-xs text-left border border-[#242c3d] rounded overflow-hidden">
                    <thead className="bg-[#0d1117] text-[#8b949e]">
                      <tr>
                        <th className="py-2 px-3">Tasto Web / C64</th>
                        <th className="py-2 px-3">Joystick (Porta 1/2)</th>
                        <th className="py-2 px-3">Azione</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242c3d]">
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">O / A / Freccia Sinistra</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_LEFT</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Ruota la nave in senso antiorario (32 angoli)</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">P / D / Freccia Destra</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_RIGHT</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Ruota la nave in senso orario</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">Q / W / Freccia Su</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_UP</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Accende il motore con inerzia e attrito</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">Spazio</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_FIRE</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Avvia la partita / Spara (max 4 colpi attivi)</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">H / S / Freccia Giu</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_DOWN</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Salto iperspaziale (attenzione: 1/8 di guasto!)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#7ee787] mb-2">Frog (games/frog/)</h3>
                  <table className="w-full text-xs text-left border border-[#242c3d] rounded overflow-hidden">
                    <thead className="bg-[#0d1117] text-[#8b949e]">
                      <tr>
                        <th className="py-2 px-3">Tasto Web / C64</th>
                        <th className="py-2 px-3">Joystick (Porta 1/2)</th>
                        <th className="py-2 px-3">Azione</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242c3d]">
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">W / S / A / D o Frecce</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_UP / DOWN / LEFT / RIGHT</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Salta nelle 4 direzioni tra corsie, tronchi e tane</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">Spazio</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_FIRE</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Avvia partita dal titolo o salta schermata Game Over</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">P (o pulsante Pausa)</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">—</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Mette in pausa o riprende la partita e l&apos;audio</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#79c0ff] mb-2">Space Invaders (games/space-invaders/)</h3>
                  <table className="w-full text-xs text-left border border-[#242c3d] rounded overflow-hidden">
                    <thead className="bg-[#0d1117] text-[#8b949e]">
                      <tr>
                        <th className="py-2 px-3">Tasto</th>
                        <th className="py-2 px-3">Joystick</th>
                        <th className="py-2 px-3">Azione</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242c3d]">
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">A / D oppure Frecce</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_LEFT / RIGHT</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Muove il cannone laser sopra i bunker</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-mono text-white">Spazio</td>
                        <td className="py-2 px-3 font-mono text-[#79c0ff]">JOY_FIRE</td>
                        <td className="py-2 px-3 text-[#c9d1d9]">Inizia partita / Spara laser singolo</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {selectedTopic === 'acme' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <Code2 className="w-5 h-5 text-[#ffa657]" />
                Regole d'Oro Assembly ACME e Separazione Hardware
              </div>
              <ul className="space-y-3 text-xs text-[#c9d1d9] leading-relaxed">
                <li className="p-3 rounded border border-[#242c3d] bg-[#0d1117]">
                  <strong className="text-white">1. Zero scritture hardware nei file del gioco:</strong>{' '}
                  Non scrivere mai direttamente in <code className="text-[#ff7b72]">$D000-$D02E</code> (VIC-II),{' '}
                  <code className="text-[#ff7b72]">$D400-$D41C</code> (SID) o{' '}
                  <code className="text-[#ff7b72]">$DC00-$DC0F</code> (CIA). Usa sempre le subroutine dell'engine (
                  <code className="text-[#7ee787]">vic_set_bg</code>, <code className="text-[#7ee787]">sid_play_sfx</code>,{' '}
                  <code className="text-[#7ee787]">mux_add_sprite</code>).
                </li>
                <li className="p-3 rounded border border-[#242c3d] bg-[#0d1117]">
                  <strong className="text-white">2. Zero Page separata ($02–$1F vs $20–$7F):</strong>{' '}
                  L'engine usa esclusivamente <code className="text-[#d2a8ff]">$02–$1F</code>. Tutte le variabili veloci
                  del tuo gioco devono stare tra <code className="text-[#7ee787]">$20</code> e{' '}
                  <code className="text-[#7ee787]">$7F</code> ed essere dichiarate in{' '}
                  <code className="text-[#ffa657]">&lt;game&gt;_config.inc</code> prima del codice che le usa.
                </li>
                <li className="p-3 rounded border border-[#242c3d] bg-[#0d1117]">
                  <strong className="text-white">3. Label locali (.nome) globalmente univoche:</strong>{' '}
                  In ACME le label con il punto iniziale sono visibili in tutta la zona corrente: anteponi sempre il
                  prefisso del gioco (es. <code className="text-[#7ee787]">.ast_loop</code> o{' '}
                  <code className="text-[#7ee787]">.si_loop</code>). La Console Errori in Crea segnala subito
                  eventuali duplicati.
                </li>
                <li className="p-3 rounded border border-[#242c3d] bg-[#0d1117]">
                  <strong className="text-white">4. Stringhe !scr sempre in minuscolo:</strong>{' '}
                  Con la tabella caratteri standard PETSCII del C64, scrivere{' '}
                  <code className="text-[#7ee787]">!scr "asteroidi", 0</code> in minuscolo genera i codici schermo
                  maiuscoli leggibili; le maiuscole nel sorgente producono invece simboli grafici PETSCII.
                </li>
              </ul>
            </div>
          )}

          {selectedTopic === 'multiplexer' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <Layers className="w-5 h-5 text-[#d2a8ff]" />
                Raster Sprite Multiplexer (24 Sprite Virtuali)
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                Il VIC-II del Commodore 64 possiede solo <strong>8 sprite hardware</strong>. Per giochi come{' '}
                <code className="text-[#ffa657]">Asteroidi</code> (12 asteroidi + nave + UFO + 6 proiettili + esplosioni),{' '}
                <code className="text-[#7ee787]">engine/sprite_mux.asm</code> aggancia un interrupt raster su{' '}
                <code className="text-[#d2a8ff]">$0314/$0315</code> e riutilizza gli 8 slot man mano che il pennello
                elettronico completa ogni sprite.
              </p>

              <pre className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] font-mono text-xs text-[#7ee787] overflow-x-auto leading-relaxed">
{`; 1. Abilita il modulo prima di includere engine.asm
ENGINE_USE_SPRITE_MUX = 1
!src "engine.asm"

; 2. Inizializzazione (una sola volta all'avvio)
    jsr mux_init

; 3. Ogni frame: accoda fino a 24 sprite virtuali e pubblica atomicamente
    jsr mux_begin_frame
    lda #AST_BLOCK_SHIP_BASE
    ldy #COLOR_WHITE
    jsr mux_add_sprite      ; legge ZP_TMP_X, ZP_TMP_HI, ZP_TMP_Y
    jsr mux_publish         ; ordina per Y in $C000-$C10D`}
              </pre>

              <p className="text-[11px] text-[#8b949e] leading-relaxed">
                Nota tecnica: quando usi <code className="text-[#79c0ff]">sprite_mux.asm</code> non chiamare{' '}
                <code className="text-[#ff7b72]">sprite_init</code> (che condivide gli indirizzi{' '}
                <code className="text-[#d2a8ff]">$030E-$0315</code>); tutte le sprite sono gestite tramite la coda in
                RAM libera <code className="text-[#d2a8ff]">$C000-$C10D</code>.
              </p>
            </div>
          )}

          {selectedTopic === 'build' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <Terminal className="w-5 h-5 text-[#79c0ff]" />
                Compilazione ACME, CLI c64forge, Cartucce .CRT &amp; VICE
              </div>

              <div className="space-y-3">
                {[
                  {
                    key: 'cli-crt',
                    label: 'Esporta cartuccia .CRT (8KB / 16KB VICE & Kung Fu Flash) da CLI',
                    cmd: 'npm run c64forge -- export-crt games/space-invaders -o space_invaders.crt',
                  },
                  {
                    key: 'make-frog',
                    label: 'Compila Frog con Make',
                    cmd: 'make game GAME=frog',
                  },
                  {
                    key: 'acme-frog',
                    label: 'Comando ACME diretto (Frog)',
                    cmd: 'acme -f cbm -o games/frog/frog.prg -I engine -I games/frog games/frog/frog_main.asm',
                  },
                  {
                    key: 'vice-ast',
                    label: 'Avvia su emulatore VICE (.PRG o .CRT)',
                    cmd: 'x64sc -cartcrt frog.crt  # oppure: x64sc games/frog/frog.prg',
                  },
                  {
                    key: 'test-all',
                    label: 'Compila e testa tutti i 7 giochi + test unitari Vitest',
                    cmd: 'make test-all && npm test',
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="p-3 rounded-lg border border-[#242c3d] bg-[#0d1117] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#8b949e]">{item.label}</div>
                      <pre className="font-mono text-xs text-[#7ee787] mt-1 overflow-x-auto">{item.cmd}</pre>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCommand(item.cmd, item.key)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#e6edf3] hover:border-[#4f6df5] whitespace-nowrap shrink-0"
                    >
                      {copiedKey === item.key ? (
                        <Check className="w-3.5 h-3.5 text-[#7ee787]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === item.key ? 'Copiato' : 'Copia'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedTopic === 'faq' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <HelpCircle className="w-5 h-5 text-[#d29922]" />
                Domande Frequenti e Risoluzione Problemi
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#d29922]" />
                    ACME segnala "Symbol already defined" su .loop
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Due moduli inclusi condividono la stessa label locale. Rinominala usando il prefisso del file o del
                    gioco (es. <code className="text-[#7ee787]">.ast_wait_loop</code>) oppure verifica l'elenco nella
                    Console Errori di <em>Crea</em>.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    L'export pubblico (Link, Bundle Nostr/IPFS, CREDITS) è bloccato con LIC-001
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Almeno un asset nel manifest ha licenza <code className="text-[#ff7b72]">unknown</code>. Sostituiscilo dall'<em>Asset Browser</em> (CC0 / CC-BY) oppure imposta esplicitamente la sua provenienza prima dell'export pubblico.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    Sullo schermo C64 vedo cuori/quadrati al posto delle lettere
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Hai scritto una stringa <code className="text-[#ff7b72]">!scr "TESTO"</code> in maiuscolo.
                    Convertila in minuscolo (<code className="text-[#7ee787]">!scr "testo", 0</code>): sul C64 apparirà
                    in caratteri maiuscoli puliti.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    Come porto uno sprite disegnato in Rifinisci dentro al gioco?
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Apri <strong>Rifinisci → Sprite (24×21)</strong>, importa un PNG (singolo o batch) o disegna il blocco e premi{' '}
                    <em>Salva nel progetto</em>: lo studio aggiorna automaticamente{' '}
                    <code className="text-[#ffa657]">&lt;prefix&gt;_sprites.asm</code> e il Monitor VIC-II si ricarica
                    all'istante.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
