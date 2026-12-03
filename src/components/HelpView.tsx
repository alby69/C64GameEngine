import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  Gamepad2,
  HelpCircle,
  Layers,
  Search,
  Terminal,
} from 'lucide-react';

interface HelpViewProps {
  onOpenGameInWorkspace: (projectId: string) => void;
  onOpenTab: (tab: 'workspace' | 'wizard' | 'editor' | 'sid' | 'roadmap') => void;
}

type HelpTopicId = 'overview' | 'controls' | 'acme' | 'multiplexer' | 'build' | 'faq';

interface HelpTopic {
  id: HelpTopicId;
  title: string;
  subtitle: string;
  keywords: string;
}

const TOPICS: HelpTopic[] = [
  {
    id: 'overview',
    title: 'Guida Rapida Studio',
    subtitle: 'Come usare Workspace, Editor, SID e Wizard',
    keywords: 'studio workspace editor wizard audio sid',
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
    title: 'Compilazione .PRG, VICE & Test',
    subtitle: 'Compilatore browser, Make multi-gioco e c64test.py',
    keywords: 'make test-all acme docker vice x64sc prg c64test python symbols frog',
  },
  {
    id: 'faq',
    title: 'Risoluzione Problemi',
    subtitle: 'Errori comuni di assemblaggio, input e video',
    keywords: 'faq bug errore maiuscole screen ram label duplicata focus',
  },
];

export const HelpView: React.FC<HelpViewProps> = ({ onOpenGameInWorkspace, onOpenTab }) => {
  const [activeTopic, setActiveTopic] = useState<HelpTopicId>('overview');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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
    : filteredTopics[0]?.id ?? 'overview';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            Guida Operativa C64 Game Engine Studio
          </h2>
          <p className="text-sm text-[#8b949e] mt-1 max-w-3xl">
            Manuale completo su comandi di gioco, architettura Assembly ACME, Sprite Multiplexer a interrupt raster e
            pipeline di compilazione per VICE e Commodore 64 reale.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca argomento (es. !scr, mux, acme)..."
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
              Vedi Roadmap e Proposte
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-6">
          {selectedTopic === 'overview' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-lg font-semibold text-white">
                <BookOpen className="w-5 h-5 text-[#79c0ff]" />
                Architettura dello Studio di Sviluppo
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                <strong>C64 Game Engine Studio</strong> unisce una libreria Assembly 6502 modulare (
                <code className="text-[#7ee787]">engine/</code>), i giochi completi (
                <code className="text-[#ffa657]">games/</code>) e gli strumenti visuali di editing in un solo
                ambiente sincronizzato direttamente coi file reali del repository.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">1. Workspace, Compilatore .PRG &amp; Debugger 6502</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Modifica i sorgenti <code className="text-[#ffa657]">.asm</code>, compila in tempo reale nel browser
                    con download diretto di <code className="text-[#7ee787]">.PRG</code> /{' '}
                    <code className="text-[#d2a8ff]">.symbols</code> e ispeziona registri CPU e dump Zero Page nella
                    scheda <em>Debugger 6502</em> mentre giochi sul Monitor VIC-II.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">2. Suite Editor Hires &amp; Multicolore (Preset Frog inclusi)</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Disegna Caratteri 8×8 / 4×8 (<code className="text-[#d2a8ff]">$3000</code>, preset{' '}
                    <em>Carica Tile Frog</em>), Schermi 40×25 (<code className="text-[#d2a8ff]">$0400</code> con{' '}
                    <code className="text-[#7ee787]">tilemap.asm</code>, preset <em>Titolo Frog</em>), Mappe Livelli (
                    <em>Corsie Frog 40×9</em>) e Sprite 24×21 / 12×21 (<code className="text-[#d2a8ff]">$2000</code>).
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">3. Audio SID Studio &amp; Sequenziatore 50 Hz</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Sintetizzatore per le 3 voci MOS 6581/8580, anteprima degli 8 preset{' '}
                    <code className="text-[#7ee787]">SID_SFX_*</code> e sequenziatore a 16 step per Voce 2 con
                    esportazione tabelle per <code className="text-[#7ee787]">music_player.asm</code>.
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1.5">
                  <div className="font-semibold text-white">4. Wizard &amp; 13 Moduli Engine</div>
                  <p className="text-[#8b949e] leading-relaxed">
                    Genera in 4 passaggi un nuovo progetto <code className="text-[#ffa657]">games/&lt;slug&gt;/</code>{' '}
                    con moduli opzionali (<code className="text-[#7ee787]">sprite_mux</code>,{' '}
                    <code className="text-[#7ee787]">raster_lanes</code>,{' '}
                    <code className="text-[#7ee787]">tilemap</code>, <code className="text-[#7ee787]">collision</code>,{' '}
                    <code className="text-[#7ee787]">music_player</code>) e scrolling hardware VIC-II.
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
                  <code className="text-[#7ee787]">.si_loop</code>). L'analizzatore statico nel Workspace segnala subito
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
                Compilazione ACME, Docker ed Esecuzione in VICE
              </div>

              <div className="space-y-3">
                {[
                  {
                    key: 'make-frog',
                    label: 'Compila Frog con Make',
                    cmd: 'make game GAME=frog',
                  },
                  {
                    key: 'make-ast',
                    label: 'Compila Asteroidi con Make',
                    cmd: 'make game GAME=asteroids',
                  },
                  {
                    key: 'acme-frog',
                    label: 'Comando ACME diretto (Frog)',
                    cmd: 'acme -f cbm -o games/frog/frog.prg -I engine -I games/frog games/frog/frog_main.asm',
                  },
                  {
                    key: 'vice-ast',
                    label: 'Avvia su emulatore VICE',
                    cmd: 'x64sc games/frog/frog.prg',
                  },
                  {
                    key: 'test-si',
                    label: 'Esegui test automatici 6502 (Space Invaders)',
                    cmd: 'make test',
                  },
                  {
                    key: 'test-all',
                    label: 'Compila e testa tutti i giochi (Space Invaders, Asteroidi, Frog, Hello)',
                    cmd: 'make test-all',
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
                    scheda <em>Verifica ACME</em> del Workspace.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    Sullo schermo C64 vedo cuori/quadrati al posto delle lettere
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Hai scritto una stringa <code className="text-[#ff7b72]">!scr "TESTO"</code> in maiuscolo.
                    Convertila in minuscolo (<code className="text-[#7ee787]">!scr "testo", 0</code>): sul C64 apparira
                    in caratteri maiuscoli puliti.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    Gli sprite di Asteroidi superano $2800: dove metto il codice di gioco?
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    I 44 sprite di Asteroidi occupano <code className="text-[#d2a8ff]">$2000–$2AFF</code>. Per questo
                    il modulo principale colloca l'entry point a <code className="text-[#7ee787]">* = $3000</code>,
                    subito dopo <code className="text-[#ffa657]">!src "ast_sprites.asm"</code>.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-[#242c3d] bg-[#0d1117] space-y-1">
                  <div className="font-semibold text-white">
                    Come porto uno sprite disegnato nell'Editor dentro al gioco?
                  </div>
                  <p className="text-[#c9d1d9] leading-relaxed">
                    Apri <strong>Editor → Sprite (24×21)</strong>, seleziona il blocco o creane uno nuovo e premi{' '}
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
