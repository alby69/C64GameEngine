import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleDot,
  Cpu,
  Layers,
  Search,
  Wrench,
} from 'lucide-react';
import roadmapMarkdown from '../../ROADMAP.md?raw';
import { ENGINE_API, MEMORY_MAP, REFACTORING_MAPPING } from '../data/c64Catalog';
import {
  ENGINE_VERSION,
  MIN_SUPPORTED_ENGINE_VERSION,
  SUPPORTED_MANIFEST_SCHEMA_VERSION,
} from '../utils/manifestValidator';

interface RoadmapViewProps {
  onOpenWizard: () => void;
  onOpenGameInWorkspace: (projectId: string) => void;
  onOpenTab: (tab: 'workspace' | 'editor' | 'play' | 'help') => void;
}

interface ParsedRoadmapEntry {
  id: string;
  phase: string;
  phaseIndex: number;
  title: string;
  priority: 'Alta' | 'Media' | 'Bassa';
  effort: string;
  acceptance: string;
  evidence: string;
  status: 'Completato' | 'Pianificato';
}

interface VerifiedAreaRow {
  area: string;
  state: string;
  evidence: string;
}

function cleanMdText(raw: string): string {
  return raw
    .replace(/\*\*\(Completato[^)]*\)\*\*/gi, '')
    .replace(/\(Completato[^)]*\)/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function parseRoadmapMarkdown(md: string): {
  verifiedAreas: VerifiedAreaRow[];
  entries: ParsedRoadmapEntry[];
  phases: string[];
} {
  const lines = md.split(/\r?\n/);
  const verifiedAreas: VerifiedAreaRow[] = [];
  const entries: ParsedRoadmapEntry[] = [];
  const phases: string[] = [];

  let currentSection = '';
  let currentPhase = '';
  let phaseIndex = -1;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ')) {
      currentSection = trimmed.slice(3).trim();
      const phaseMatch = currentSection.match(/^Fase\s+(\d+)\s+[—-]\s+(.+)$/i);
      if (phaseMatch) {
        phaseIndex = parseInt(phaseMatch[1], 10);
        currentPhase = `Fase ${phaseMatch[1]} · ${phaseMatch[2].replace(/\*[^*]+\*/g, '').trim()}`;
        if (!phases.includes(currentPhase)) phases.push(currentPhase);
      } else {
        currentPhase = '';
      }
      continue;
    }

    if (!trimmed.startsWith('|') || /^\|\s*[-:]+/.test(trimmed)) {
      continue;
    }

    const cells = trimmed
      .slice(1, trimmed.endsWith('|') ? -1 : undefined)
      .split('|')
      .map((c) => c.trim());

    if (currentSection.startsWith('1. Stato attuale') && cells.length >= 3 && cells[0] !== 'Area') {
      verifiedAreas.push({
        area: cleanMdText(cells[0]),
        state: cleanMdText(cells[1]),
        evidence: cleanMdText(cells[2]),
      });
      continue;
    }

    if (currentPhase && cells.length >= 4 && /^R\d+\.\d+$/.test(cells[0])) {
      const id = cells[0];
      const title = cleanMdText(cells[1]);
      const priRaw = cells[2];
      const priority: ParsedRoadmapEntry['priority'] = priRaw.includes('🔴')
        ? 'Alta'
        : priRaw.includes('🟡')
        ? 'Media'
        : 'Bassa';
      const effort = cleanMdText(cells[3]);
      const rawAcceptance = cells[4] ?? '';
      const rawEvidence = cells[5] ?? '';
      const isDone = /\(Completato\b/i.test(rawAcceptance) || /\(Completato\b/i.test(cells[1]);
      entries.push({
        id,
        phase: currentPhase,
        phaseIndex,
        title,
        priority,
        effort,
        acceptance: cleanMdText(rawAcceptance) || `${title} (${effort})`,
        evidence: cleanMdText(rawEvidence),
        status: isDone ? 'Completato' : 'Pianificato',
      });
    }
  }

  return { verifiedAreas, entries, phases };
}

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  onOpenWizard,
  onOpenTab,
}) => {
  const [section, setSection] = useState<'roadmap' | 'architecture' | 'api' | 'memory'>('roadmap');
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<string>('Tutte');
  const [statusFilter, setStatusFilter] = useState<'Tutti' | 'Completato' | 'Pianificato'>('Tutti');

  const parsed = useMemo(() => parseRoadmapMarkdown(roadmapMarkdown), []);

  const completedCount = useMemo(
    () => parsed.entries.filter((i) => i.status === 'Completato').length,
    [parsed.entries]
  );
  const plannedCount = parsed.entries.length - completedCount;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parsed.entries.filter((item) => {
      if (phaseFilter !== 'Tutte' && item.phase !== phaseFilter) return false;
      if (statusFilter !== 'Tutti' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.id} ${item.title} ${item.acceptance} ${item.phase}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [parsed.entries, search, phaseFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header + Sub-navigation */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
              Roadmap Tecnica e Architettura
            </h2>
            <span className="px-2 py-0.5 rounded border border-[#2a3347] bg-[#161b26] font-mono text-[11px] text-[#79c0ff]">
              Engine v{ENGINE_VERSION} · Schema v{SUPPORTED_MANIFEST_SCHEMA_VERSION} (min v{MIN_SUPPORTED_ENGINE_VERSION})
            </span>
          </div>
          <p className="text-sm text-[#8b949e] mt-1 max-w-3xl">
            Letta direttamente da <code className="text-[#7ee787]">ROADMAP.md</code> come unica fonte di verità: stato reale verificato e fasi evolutive del motore <code className="text-[#ffa657]">C64GameEngine</code>.{' '}
            <button
              type="button"
              onClick={() => onOpenTab('help')}
              className="text-[#79c0ff] hover:underline font-medium"
            >
              Apri Tutorial 10 min →
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#161b26] border border-[#2a3347]">
          <button
            type="button"
            onClick={() => setSection('roadmap')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'roadmap' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Roadmap ({completedCount} / {parsed.entries.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('architecture')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'architecture' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Monorepo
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
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Voci Completate</div>
              <div className="text-2xl font-bold text-[#7ee787] mt-1 tabular-nums">{completedCount}</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Sincronizzate da ROADMAP.md</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Voci Pianificate</div>
              <div className="text-2xl font-bold text-[#79c0ff] mt-1 tabular-nums">{plannedCount}</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Distribuite su {parsed.phases.length} fasi</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">File Engine</div>
              <div className="text-2xl font-bold text-white mt-1 tabular-nums">17</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Driver modulari + ABI + assert</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Giochi &amp; Test Suite</div>
              <div className="text-2xl font-bold text-[#ffa657] mt-1 tabular-nums">7</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Coperti in c64test.py e Vitest</div>
            </div>
          </div>

          {/* Verified State Table from ROADMAP.md */}
          {parsed.verifiedAreas.length > 0 && (
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#2a3347] bg-[#111622] text-xs font-semibold text-white">
                Stato Verificato del Repository
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#2a3347] text-[#8b949e]">
                    <tr>
                      <th className="py-2 px-4">Area</th>
                      <th className="py-2 px-4">Stato</th>
                      <th className="py-2 px-4">Evidenza</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242c3d]">
                    {parsed.verifiedAreas.map((row) => (
                      <tr key={row.area} className="hover:bg-[#1c2333]">
                        <td className="py-2 px-4 font-medium text-white whitespace-nowrap">{row.area}</td>
                        <td className="py-2 px-4 text-[#c9d1d9]">{row.state}</td>
                        <td className="py-2 px-4 font-mono text-[#79c0ff] whitespace-nowrap">{row.evidence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-lg border border-[#2a3347] bg-[#161b26]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca per ID (es. R1.3), titolo o criterio..."
                aria-label="Cerca nella roadmap"
                className="w-full pl-9 pr-3 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#4f6df5]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                aria-label="Filtra per stato"
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] focus:outline-none focus:border-[#4f6df5]"
              >
                <option value="Tutti">Stato: Tutti ({parsed.entries.length})</option>
                <option value="Completato">Completati ({completedCount})</option>
                <option value="Pianificato">Pianificati ({plannedCount})</option>
              </select>

              <select
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value)}
                aria-label="Filtra per fase"
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] focus:outline-none focus:border-[#4f6df5]"
              >
                <option value="Tutte">Fase: Tutte</option>
                {parsed.phases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Roadmap Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-8 text-center text-sm text-[#8b949e]">
              Nessuna voce trovata per i filtri selezionati.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => {
                const isDone = item.status === 'Completato';
                return (
                  <article
                    key={item.id}
                    className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4 flex flex-col justify-between gap-3 hover:border-[#3c4a66] transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            isDone ? 'text-[#7ee787]' : 'text-[#79c0ff]'
                          }`}
                        >
                          {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : <CircleDot className="w-3.5 h-3.5" />}
                          {item.id} · {item.status}
                        </span>
                        <span className="text-[#8b949e]">
                          Priorità {item.priority} · Sforzo {item.effort}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="text-xs text-[#c9d1d9] leading-relaxed">{item.acceptance}</p>
                    </div>

                    <div className="pt-2.5 border-t border-[#242c3d] flex flex-col gap-1 text-[11px] font-mono text-[#8b949e]">
                      <span>{item.phase}</span>
                      {item.evidence && (
                        <span className="text-[#79c0ff] truncate" title={item.evidence}>
                          Evidenza: {item.evidence}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'architecture' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white">Separazione Monorepo: Engine vs Giochi</h3>
                <p className="text-sm text-[#8b949e] mt-1">
                  I driver hardware restano confinati in <code className="text-[#7ee787]">engine/</code> mentre ogni
                  gioco vive isolato in <code className="text-[#ffa657]">games/&lt;slug&gt;/</code> e interagisce solo
                  tramite API e costanti simboliche.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWizard}
                className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Apri Wizard Nuovo Gioco
              </button>
            </div>

            <div className="overflow-x-auto pt-2">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#2a3347] text-[#8b949e]">
                  <tr>
                    <th className="py-2 pr-4">Modulo Originale</th>
                    <th className="py-2 pr-4">Destinazione Monorepo</th>
                    <th className="py-2">Architettura Applicata</th>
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="w-4 h-4 text-[#7ee787]" />
                Inclusione condizionale !ifdef
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                Moduli avanzati come <code className="text-[#79c0ff]">sprite_mux.asm</code> si attivano solo se il
                gioco dichiara <code className="text-[#d2a8ff]">ENGINE_USE_SPRITE_MUX = 1</code>, lasciando leggeri i
                giochi base.
              </p>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="w-4 h-4 text-[#ffa657]" />
                Spazio esteso oltre $2FFF
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                I dati sprite risiedono a <code className="text-[#d2a8ff]">$2000-$2AFF</code> (blocco $80+); giochi
                corposi come <code className="text-[#ffa657]">asteroids</code> collocano la logica a{' '}
                <code className="text-[#d2a8ff]">$3000</code> evitando collisioni.
              </p>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Wrench className="w-4 h-4 text-[#79c0ff]" />
                Single Source of Truth (?raw)
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                La web app carica direttamente i veri file <code className="text-[#7ee787]">engine/*.asm</code>,{' '}
                <code className="text-[#ffa657]">games/*/*.asm</code> e <code className="text-[#7ee787]">ROADMAP.md</code>.
              </p>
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
