import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Plus, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import catalogJson from '../../assets/catalog.json';
import { AssetLicense, LegoManifestAsset } from '../data/legoRegistry';
import { AssetCatalogFile, C64AssetKind, C64AssetMode, CatalogEntry } from '../utils/c64AssetIR';

interface AssetBrowserModalProps {
  existingAssetIds: string[];
  onInsertAsset: (asset: LegoManifestAsset) => void;
  onClose: () => void;
}

function mapCatalogLicenseToManifest(entry: CatalogEntry): AssetLicense {
  const lic = entry.license.id.toLowerCase();
  if (lic === 'cc0') return 'cc0';
  if (lic.startsWith('cc-by-sa')) return 'cc-by-sa';
  if (lic.startsWith('cc-by')) return 'cc-by';
  if (lic === 'public-domain') return 'public-domain';
  if (lic === 'own') return 'original';
  return 'unknown';
}

export const AssetBrowserModal: React.FC<AssetBrowserModalProps> = ({
  existingAssetIds,
  onInsertAsset,
  onClose,
}) => {
  const catalog = catalogJson as AssetCatalogFile;
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'tutti' | C64AssetKind>('tutti');
  const [modeFilter, setModeFilter] = useState<'tutti' | C64AssetMode>('tutti');
  const [licenseFilter, setLicenseFilter] = useState<'tutti' | 'free-reuse' | 'attribution' | 'own'>('tutti');
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutError, setScoutError] = useState<string | null>(null);
  const [scoutReasons, setScoutReasons] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = catalog.assets.filter((item) => {
      if (kindFilter !== 'tutti' && item.kind !== kindFilter) return false;
      if (modeFilter !== 'tutti' && item.mode !== modeFilter) return false;
      if (licenseFilter !== 'tutti' && item.license.class !== licenseFilter) return false;
      if (q) {
        const hay = `${item.id} ${item.title} ${item.author} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      const aRec = scoutReasons[a.id] ? 1 : 0;
      const bRec = scoutReasons[b.id] ? 1 : 0;
      return bRec - aRec;
    });
  }, [catalog.assets, query, kindFilter, modeFilter, licenseFilter, scoutReasons]);

  const handleInsert = (entry: CatalogEntry) => {
    const kind: LegoManifestAsset['kind'] =
      entry.kind === 'charset'
        ? 'charset'
        : entry.kind === 'tilemap' || entry.kind === 'screen'
        ? 'tilemap'
        : 'sprite';

    onInsertAsset({
      id: entry.id,
      kind,
      title: entry.title,
      source: entry.sourceUrl,
      author: entry.author,
      license: mapCatalogLicenseToManifest(entry),
      url: entry.sourceUrl.startsWith('http') ? entry.sourceUrl : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Catalogo Asset C64 verificati"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#2a3347] bg-[#161b26] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-[#2a3347] bg-[#111622] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#7ee787]" />
              Asset Browser C64 (Catalogo Curato)
            </h3>
            <p className="text-xs text-[#8b949e] mt-0.5">
              Asset tracciati da <code className="text-[#79c0ff]">assets/catalog.json</code> con licenza verificata (aggiornato al {catalog.updatedOn}).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#2a3347] text-[#8b949e] hover:text-white"
            aria-label="Chiudi Asset Browser"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="p-4 border-b border-[#2a3347] flex flex-wrap items-center gap-2.5 bg-[#0d1117]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca per titolo, tag o autore..."
              className="w-full pl-8 pr-3 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-white placeholder-[#6e7681]"
            />
          </div>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
            aria-label="Filtra per tipo asset"
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#c9d1d9]"
          >
            <option value="tutti">Tipo: Tutti</option>
            <option value="sprite">Sprite</option>
            <option value="charset">Charset / Tile</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
            aria-label="Filtra per modalità colore"
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#c9d1d9]"
          >
            <option value="tutti">Colore: Tutti</option>
            <option value="hires">Hires</option>
            <option value="multicolor">Multicolor</option>
          </select>

          <select
            value={licenseFilter}
            onChange={(e) => setLicenseFilter(e.target.value as typeof licenseFilter)}
            aria-label="Filtra per licenza"
            className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] text-xs text-[#c9d1d9]"
          >
            <option value="tutti">Licenza: Tutte</option>
            <option value="free-reuse">Free-reuse (CC0)</option>
            <option value="attribution">Attribution (CC-BY)</option>
            <option value="own">Proprio</option>
          </select>

          <button
            type="button"
            disabled={scoutLoading}
            onClick={async () => {
              setScoutLoading(true);
              setScoutError(null);
              try {
                const res = await fetch('/api/ai/asset-scout', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    query: query.trim() || 'gioco arcade C64',
                    family: kindFilter !== 'tutti' ? kindFilter : 'arcade',
                  }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data?.error || 'Errore Asset Scout');
                const nextMap: Record<string, string> = {};
                for (const s of data.suggestions || []) {
                  nextMap[s.id] = s.reason;
                }
                setScoutReasons(nextMap);
              } catch (err: any) {
                setScoutError(err?.message || 'Errore Asset Scout AI');
              } finally {
                setScoutLoading(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] disabled:opacity-50 text-xs font-medium text-white shrink-0"
          >
            {scoutLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Suggerisci con Asset Scout
          </button>
        </div>

        {scoutError && (
          <div className="mx-5 mt-3 p-2.5 rounded border border-[#f85149]/50 bg-[#0d1117] text-xs text-[#f85149]">
            {scoutError}
          </div>
        )}

        {/* Asset Cards */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => {
            const alreadyInManifest = existingAssetIds.includes(item.id);
            const scoutReason = scoutReasons[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-3 bg-[#0d1117] ${
                  scoutReason ? 'border-[#4f6df5]' : 'border-[#2a3347]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{item.title}</span>
                    <span className="px-2 py-0.5 rounded bg-[#161b26] border border-[#2ea043]/50 text-[11px] font-mono text-[#7ee787]">
                      {item.license.id}
                    </span>
                  </div>
                  {scoutReason && (
                    <div className="p-2 rounded bg-[#161b26] border border-[#4f6df5]/40 text-[11px] text-[#79c0ff]">
                      Asset Scout: {scoutReason}
                    </div>
                  )}
                  <div className="text-xs text-[#8b949e]">
                    {item.kind} · {item.mode} · {item.size.w}×{item.size.h}
                    {item.size.frames ? ` (${item.size.frames} frame)` : ''} · {item.author}
                  </div>
                  <div className="text-[11px] font-mono text-[#79c0ff] truncate flex items-center gap-1">
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {item.sourceUrl}
                  </div>
                  <div className="text-[11px] text-[#6e7681]">
                    Tag: {item.tags.join(', ')}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#1e2636]">
                  <span className="text-[10.5px] font-mono text-[#6e7681]">
                    {item.hash.slice(0, 18)}…
                  </span>
                  <button
                    type="button"
                    disabled={alreadyInManifest}
                    onClick={() => handleInsert(item)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium ${
                      alreadyInManifest
                        ? 'bg-[#161b26] text-[#7ee787] border border-[#2a3347] cursor-default'
                        : 'bg-[#4f6df5] hover:bg-[#627df8] text-white'
                    }`}
                  >
                    {alreadyInManifest ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Nel Manifest
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Inserisci nel Manifest
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-10 text-center text-xs text-[#8b949e]">
              Nessun asset nel catalogo corrisponde ai filtri selezionati.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
