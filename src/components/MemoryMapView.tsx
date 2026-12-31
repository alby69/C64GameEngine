import { useMemo, useState } from 'react';
import { C64_MEMORY_MAP, formatHex16, MemoryRegion } from '../data/c64Palette';

type CategoryFilter = 'all' | MemoryRegion['category'];

const BANK_MODES = [
  {
    value: '$37',
    label: '$37 — Standard (BASIC + KERNAL + I/O)',
    note: 'Configurazione all’accensione. ~38 KB di RAM contigua per programmi.',
  },
  {
    value: '$35',
    label: '$35 — Giochi (Solo I/O attivo)',
    note: 'Disattiva BASIC e KERNAL ROM mantenendo accessibili VIC-II, SID e CIA. Ideale per giochi in c64lib.',
  },
  {
    value: '$30',
    label: '$30 — Tutta RAM (64 KB completi)',
    note: 'Nasconde anche I/O e ROM. Utile solo per copiare dati sotto la ROM disabilitando prima gli IRQ.',
  },
];

const CATEGORY_COLORS: Record<MemoryRegion['category'], string> = {
  ram: 'bg-cobalt/85',
  video: 'bg-emerald-700',
  io: 'bg-amber-600',
  rom: 'bg-slate-600',
};

export function MemoryMapView() {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [bankMode, setBankMode] = useState(BANK_MODES[1].value);
  const [selectedId, setSelectedId] = useState<string>('vic2');

  const regions = useMemo(
    () => (filter === 'all' ? C64_MEMORY_MAP : C64_MEMORY_MAP.filter((r) => r.category === filter)),
    [filter]
  );

  const selected = C64_MEMORY_MAP.find((r) => r.id === selectedId) ?? C64_MEMORY_MAP[0];
  const activeBank = BANK_MODES.find((b) => b.value === bankMode) ?? BANK_MODES[1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Mappa memoria Commodore 64
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Riferimento interattivo dello spazio di indirizzamento 16-bit (<code className="font-mono text-xs text-ink">$0000–$FFFF</code>) e dei registri hardware usati in <code className="font-mono text-xs text-ink">c64lib.memory</code>.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1 shrink-0">
          {(
            [
              { id: 'all', label: 'Tutta' },
              { id: 'ram', label: 'RAM' },
              { id: 'video', label: 'Video' },
              { id: 'io', label: 'I/O' },
              { id: 'rom', label: 'ROM' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === item.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bank switching selector */}
      <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            Configurazione banking CPU ($0001)
          </span>
          <code className="font-mono text-xs text-cobalt">
            asm.lda_imm(0x{bankMode.slice(1)}).sta_abs(MemoryMap.CPU_PORT)
          </code>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {BANK_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => setBankMode(mode.value)}
              className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                bankMode === mode.value
                  ? 'border-cobalt bg-cobalt-soft text-cobalt'
                  : 'border-line bg-canvas text-ink hover:bg-surface-muted'
              }`}
            >
              <p className="font-mono text-xs font-semibold">{mode.label}</p>
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">{activeBank.note}</p>
      </div>

      {/* Visual address bar */}
      <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
        <div className="flex items-center justify-between text-xs text-ink-muted font-mono tabular-nums">
          <span>$0000</span>
          <span>$4000</span>
          <span>$8000</span>
          <span>$C000</span>
          <span>$FFFF</span>
        </div>
        <div className="flex h-10 w-full overflow-hidden rounded-lg border border-line bg-surface-muted gap-px">
          {C64_MEMORY_MAP.map((region) => {
            const size = region.end - region.start + 1;
            const widthPct = Math.max(2.5, (size / 65536) * 100);
            const isSelected = selected.id === region.id;
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => setSelectedId(region.id)}
                title={`${region.label} (${formatHex16(region.start)}–${formatHex16(region.end)})`}
                style={{ width: `${widthPct}%` }}
                className={`h-full transition-opacity cursor-pointer ${CATEGORY_COLORS[region.category]} ${
                  isSelected ? 'ring-2 ring-inset ring-white opacity-100' : 'opacity-75 hover:opacity-100'
                }`}
              />
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-cobalt/85" /> RAM
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" /> Video RAM
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" /> Chip I/O
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-600" /> ROM / Vettori
          </span>
        </div>
      </div>

      {/* List + Inspector */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 rounded-xl border border-line bg-surface divide-y divide-line overflow-hidden">
          {regions.map((region) => {
            const isSelected = selected.id === region.id;
            const sizeBytes = region.end - region.start + 1;
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => setSelectedId(region.id)}
                className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-cobalt-soft' : 'hover:bg-canvas'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-medium ${isSelected ? 'text-cobalt' : 'text-ink'}`}>
                    {region.label}
                  </span>
                  <span className="font-mono text-xs text-ink-muted tabular-nums shrink-0">
                    {formatHex16(region.start)}–{formatHex16(region.end)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted font-mono tabular-nums">
                  {sizeBytes >= 1024 ? `${(sizeBytes / 1024).toFixed(sizeBytes % 1024 === 0 ? 0 : 1)} KB` : `${sizeBytes} byte`} · {region.pythonConst}
                </p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-line bg-surface p-6 space-y-5">
          <div className="border-b border-line pb-4">
            <p className="font-mono text-xs text-cobalt tabular-nums">
              {formatHex16(selected.start)}–{formatHex16(selected.end)} · MemoryMap.{selected.pythonConst}
            </p>
            <h2 className="mt-1 text-xl font-semibold text-ink">{selected.label}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{selected.summary}</p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Registri principali</h3>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-canvas text-ink-muted">
                    <th className="px-3.5 py-2.5 font-medium">Indirizzo</th>
                    <th className="px-3.5 py-2.5 font-medium">Costante</th>
                    <th className="px-3.5 py-2.5 font-medium">Funzione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {selected.keyRegisters.map((reg) => (
                    <tr key={reg.address}>
                      <td className="px-3.5 py-2.5 font-mono text-cobalt whitespace-nowrap tabular-nums">
                        {reg.address}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-medium text-ink whitespace-nowrap">
                        {reg.symbol}
                      </td>
                      <td className="px-3.5 py-2.5 text-ink-muted">{reg.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
