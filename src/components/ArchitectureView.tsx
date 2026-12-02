import React, { useState } from 'react';
import { ENGINE_API, MEMORY_MAP, REFACTORING_MAPPING } from '../data/c64Catalog';

interface ArchitectureViewProps {
  onOpenWizard: () => void;
}

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({ onOpenWizard }) => {
  const [section, setSection] = useState<'roadmap' | 'api' | 'memory'>('roadmap');

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            Architettura Unica ed Espandibile
          </h2>
          <p className="text-sm text-[#8b949e] mt-1 max-w-3xl">
            Analisi del refactoring da <code className="text-[#d2a8ff]">alby69/c64-space-invaders</code> e piano
            tecnico per mantenere un solo repository modulare, testabile ed estendibile nel tempo.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161b26] border border-[#2a3347]">
          <button
            type="button"
            onClick={() => setSection('roadmap')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'roadmap' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Analisi e Piano Unico
          </button>
          <button
            type="button"
            onClick={() => setSection('api')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'api' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            API Engine ({ENGINE_API.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('memory')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'memory' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Mappa Memoria
          </button>
        </div>
      </div>

      {section === 'roadmap' && (
        <div className="space-y-8">
          {/* Why it looks like c64-space-invaders */}
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  01. Perché assomiglia a c64-space-invaders
                </h3>
                <p className="text-sm text-[#8b949e] mt-1">
                  <code className="text-[#7ee787]">C64GameEngine</code> nasce proprio dal refactoring di{' '}
                  <code className="text-[#d2a8ff]">alby69/c64-space-invaders</code>: i driver generici sono stati
                  estratti in <code className="text-[#7ee787]">engine/</code> mentre il gioco è diventato una
                  cartuccia indipendente dentro <code className="text-[#ffa657]">games/space-invaders/</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWizard}
                className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Apri Wizard Migrazione
              </button>
            </div>

            <div className="overflow-x-auto pt-2">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#2a3347] text-[#8b949e]">
                  <tr>
                    <th className="py-2 pr-4">File Originale</th>
                    <th className="py-2 pr-4">Destinazione Monorepo</th>
                    <th className="py-2">Separazione Applicata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242c3d]">
                  {REFACTORING_MAPPING.map((row) => (
                    <tr key={row.original} className="hover:bg-[#1c2333]">
                      <td className="py-2.5 pr-4 font-mono text-[#ff7b72] whitespace-nowrap">{row.original}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#7ee787] whitespace-nowrap">{row.target}</td>
                      <td className="py-2.5 text-[#c9d1d9]">{row.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Concrete improvements for a single expandable engine */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">
                02. Come consolidare in un Unico Repository
              </h3>
              <ul className="space-y-2.5 text-xs text-[#c9d1d9] leading-relaxed">
                <li>
                  <strong className="text-white">Un solo monorepo sorgente:</strong> archivia{' '}
                  <code className="text-[#d2a8ff]">c64-space-invaders</code> (o puntalo qui) e mantieni tutti i giochi
                  come cartelle <code className="text-[#ffa657]">games/&lt;slug&gt;/</code> compilabili con{' '}
                  <code className="text-[#7ee787]">make game GAME=&lt;slug&gt;</code>.
                </li>
                <li>
                  <strong className="text-white">Inclusione condizionale (!ifdef):</strong> in{' '}
                  <code className="text-[#7ee787]">engine/engine.asm</code> abilita i futuri driver opzionali solo se
                  dichiarati in <code className="text-[#ffa657]">&lt;game&gt;_config.inc</code>, così i giochi piccoli
                  non sprecano RAM.
                </li>
                <li>
                  <strong className="text-white">Rimozione indirizzi fissi (* = $1800):</strong> lascia che il codice
                  del gioco segua naturalmente quello dell’engine senza buchi o sovrascritture silenziose quando la
                  libreria cresce.
                </li>
                <li>
                  <strong className="text-white">Test per ogni gioco in tools/:</strong> trasforma{' '}
                  <code className="text-[#79c0ff]">tools/c64test.py</code> in un runner guidato da manifest JSON per
                  verificare automaticamente ogni nuovo gioco aggiunto in <code className="text-[#ffa657]">games/</code>.
                </li>
              </ul>
            </div>

            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">
                03. Roadmap Tecnica dei Moduli Futuri
              </h3>
              <ul className="space-y-2.5 text-xs text-[#c9d1d9] leading-relaxed">
                <li>
                  <strong className="text-[#7ee787]">Fix immediato in sid_driver.asm:</strong> in{' '}
                  <code className="text-[#79c0ff]">sid_play_sfx</code> sostituire{' '}
                  <code className="text-[#ff7b72]">cmp #SID_SFX_BLIP / bcc</code> con{' '}
                  <code className="text-[#7ee787]">cmp #4 / bcc</code> e usare <code className="text-[#7ee787]">ldx</code>{' '}
                  al posto di <code className="text-[#ff7b72]">ldy</code> nelle chiamate interne a{' '}
                  <code className="text-[#79c0ff]">sid_set_wave</code>.
                </li>
                <li>
                  <strong className="text-[#79c0ff]">engine/collision.asm:</strong> bounding-box AABB 8/16 bit e
                  lettura sicura di <code className="text-[#d2a8ff]">VIC_SPR_COLL_S</code> ($D01E).
                </li>
                <li>
                  <strong className="text-[#79c0ff]">engine/tilemap.asm:</strong> rendering mappe 40×25, charset
                  custom a <code className="text-[#d2a8ff]">$3000</code> e scrolling hardware tramite{' '}
                  <code className="text-[#d2a8ff]">$D016</code>.
                </li>
                <li>
                  <strong className="text-[#79c0ff]">engine/irq_mux.asm:</strong> interrupt raster split per HUD fisso +
                  playfield scorrevole + musica SID costante a 50 Hz.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {section === 'api' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[#2a3347] bg-[#111622] text-[#8b949e]">
                <tr>
                  <th className="py-3 px-4">Modulo</th>
                  <th className="py-3 px-4">Routine Esportata</th>
                  <th className="py-3 px-4">Parametri</th>
                  <th className="py-3 px-4">Comportamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c3d]">
                {ENGINE_API.map((item) => (
                  <tr key={item.name} className="hover:bg-[#1c2333]">
                    <td className="py-2.5 px-4 font-mono text-[#7ee787] whitespace-nowrap">{item.module}</td>
                    <td className="py-2.5 px-4 font-mono text-[#79c0ff] whitespace-nowrap">{item.name}</td>
                    <td className="py-2.5 px-4 font-mono text-[#d2a8ff]">{item.params}</td>
                    <td className="py-2.5 px-4 text-[#c9d1d9]">{item.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'memory' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[#2a3347] bg-[#111622] text-[#8b949e]">
                <tr>
                  <th className="py-3 px-4">Intervallo</th>
                  <th className="py-3 px-4">Proprietario</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">Dettagli Tecnici</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c3d]">
                {MEMORY_MAP.map((m) => (
                  <tr key={m.range} className="hover:bg-[#1c2333]">
                    <td className="py-2.5 px-4 font-mono text-[#d2a8ff] whitespace-nowrap tabular-nums">
                      {m.range}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-medium whitespace-nowrap ${
                        m.owner === 'Engine'
                          ? 'text-[#7ee787]'
                          : m.owner === 'Gioco'
                          ? 'text-[#ffa657]'
                          : 'text-[#79c0ff]'
                      }`}
                    >
                      {m.owner}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-white whitespace-nowrap">{m.purpose}</td>
                    <td className="py-2.5 px-4 text-[#c9d1d9]">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
