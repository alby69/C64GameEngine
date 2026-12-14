import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Gamepad2,
  HardDrive,
  Play,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { ENGINE_FILES, GameProject } from '../data/c64Catalog';
import { assembleProject, downloadBinaryFile } from '../utils/acmeAssembler';
import { buildDecentralizedGameBundle, parseDecentralizedGameBundle } from '../utils/agentMeshEngine';
import { checkExportLicenses, generateCreditsText } from '../utils/c64AssetIR';
import { downloadTextFile } from '../utils/c64Utils';
import { CharTile } from '../utils/charsetData';
import { buildCrtCartridgeImage } from '../utils/crtBuilder';
import { buildD64DiskImage } from '../utils/d64Builder';
import { parseLegoManifest } from '../utils/legoCodegen';
import { exportProjectArchiveJson, parseImportedProjectArchive } from '../utils/projectStorage';
import { encodeShareUrlHash } from './WorkspacePlayExportStation';

interface GameGalleryViewProps {
  projects: GameProject[];
  activeProjectId: string;
  charsetsByProject: Record<string, CharTile[]>;
  onPlayProject: (projectId: string) => void;
  onImportProject: (project: GameProject, charset?: CharTile[]) => void;
}

export const GameGalleryView: React.FC<GameGalleryViewProps> = ({
  projects,
  activeProjectId,
  charsetsByProject,
  onPlayProject,
  onImportProject,
}) => {
  const [filter, setFilter] = useState<'all' | 'builtin' | 'custom'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharePaste, setSharePaste] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const visibleProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filter === 'builtin') return !!p.isBuiltIn;
      if (filter === 'custom') return !p.isBuiltIn;
      return true;
    });
  }, [projects, filter]);

  const handleImportSharedInput = async () => {
    const raw = sharePaste.trim();
    if (!raw) return;
    try {
      let jsonText = raw;
      if (raw.includes('#c64game=')) {
        const encoded = raw.split('#c64game=')[1].split('&')[0];
        const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonText = new TextDecoder().decode(bytes);
      }

      if (jsonText.includes('c64-nostr-ipfs-bundle/1')) {
        const res = await parseDecentralizedGameBundle(jsonText);
        if (res.ok && res.project) {
          onImportProject(res.project, res.charset);
          setImportStatus({
            ok: true,
            msg: `Ripristinato "${res.project.title}" (CID verified + asset & CREDITS).`,
          });
          setSharePaste('');
          return;
        }
        setImportStatus({ ok: false, msg: res.error ?? 'Bundle Nostr/IPFS non valido.' });
        return;
      }

      const res = parseImportedProjectArchive(jsonText);
      if (res.ok && res.bundle) {
        onImportProject(res.bundle.project, res.bundle.charset);
        setImportStatus({
          ok: true,
          msg: `Ripristinato "${res.bundle.project.title}" con charset (${res.bundle.charset?.length ?? 0} tile) e crediti.`,
        });
        setSharePaste('');
      } else {
        setImportStatus({ ok: false, msg: res.error ?? 'Formato archivio non riconosciuto.' });
      }
    } catch (err) {
      setImportStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Errore decodifica link/archivio condiviso.',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-[#79c0ff]" />
            Galleria Giochi &amp; Condivisione Comunità (R7.2)
          </h3>
          <p className="text-xs text-[#8b949e] mt-0.5">
            Ogni scheda mostra le licenze tracciate degli asset e permette avvio istantaneo, export .PRG / .D64 / .CRT e condivisione link/archivio.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded border border-[#2a3347] bg-[#0d1117]">
          {[
            { id: 'all', label: `Tutti (${projects.length})` },
            { id: 'builtin', label: 'Classici Studio' },
            { id: 'custom', label: 'I miei giochi' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === tab.id ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Import Shared Link or Archive */}
      <div className="p-3 rounded-lg border border-[#2a3347] bg-[#111622] space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={sharePaste}
            onChange={(e) => setSharePaste(e.target.value)}
            placeholder="Incolla un link #c64game=... o un JSON .c64proj.json / .c64ipfs.json condiviso..."
            className="flex-1 px-3 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-[#e6edf3] placeholder-[#6e7681]"
          />
          <button
            type="button"
            onClick={handleImportSharedInput}
            disabled={!sharePaste.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#2ea043] hover:bg-[#3fb950] disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Ripristina Progetto Condiviso
          </button>
        </div>
        {importStatus && (
          <div className={`text-xs ${importStatus.ok ? 'text-[#7ee787]' : 'text-[#f85149]'}`}>
            {importStatus.msg}
          </div>
        )}
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleProjects.map((proj) => {
          const manifest = parseLegoManifest(proj);
          const assets = manifest?.assets ?? [];
          const licCheck = checkExportLicenses(assets);
          const licenseBadges =
            assets.length > 0
              ? Array.from(new Set(assets.map((a) => a.license)))
              : [proj.isBuiltIn ? 'cc0 / studio-builtin' : 'original'];
          const isActive = proj.id === activeProjectId;
          const slug = proj.slug.replace(/-/g, '_');

          return (
            <article
              key={proj.id}
              className={`rounded-lg border p-4 flex flex-col justify-between gap-3 transition-colors ${
                isActive
                  ? 'border-[#4f6df5] bg-[#172033]'
                  : 'border-[#2a3347] bg-[#161b26] hover:border-[#3c4a66]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">{proj.title}</h4>
                    <div className="text-[11px] font-mono text-[#8b949e]">
                      games/{proj.slug} · {proj.isBuiltIn ? 'Built-in' : manifest?.profile?.family ?? 'Custom'}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono ${
                      licCheck.canExportPublic
                        ? 'bg-[#2ea043]/15 text-[#7ee787]'
                        : 'bg-[#f85149]/15 text-[#f85149]'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {licCheck.canExportPublic ? 'Export OK' : 'Solo Locale'}
                  </span>
                </div>

                <p className="text-xs text-[#c9d1d9] line-clamp-2">{proj.description}</p>

                <div className="flex flex-wrap gap-1">
                  {licenseBadges.map((lic) => (
                    <span
                      key={lic}
                      className="px-1.5 py-0.5 rounded border border-[#2a3347] bg-[#0d1117] text-[10px] font-mono text-[#79c0ff]"
                    >
                      {lic}
                    </span>
                  ))}
                  {assets.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded border border-[#2a3347] bg-[#0d1117] text-[10px] font-mono text-[#8b949e]">
                      {assets.length} asset
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#242c3d] flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlayProject(proj.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white"
                >
                  <Play className="w-3 h-3" />
                  {isActive ? 'In Esecuzione' : 'Gioca'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const asm = assembleProject(proj, ENGINE_FILES);
                    if (asm.ok) downloadBinaryFile(`${slug}.prg`, asm.prgBytes);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-mono text-[#7ee787]"
                >
                  <Download className="w-3 h-3" />
                  .PRG
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const asm = assembleProject(proj, ENGINE_FILES);
                    if (asm.ok) {
                      downloadBinaryFile(
                        `${slug}.d64`,
                        buildD64DiskImage(proj.title, [{ name: slug, prgBytes: asm.prgBytes }])
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-mono text-[#79c0ff]"
                >
                  <HardDrive className="w-3 h-3" />
                  .D64
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const asm = assembleProject(proj, ENGINE_FILES);
                    if (asm.ok) {
                      try {
                        downloadBinaryFile(`${slug}.crt`, buildCrtCartridgeImage(proj.title, asm.prgBytes));
                      } catch {
                        // ignore if PRG > 16KB
                      }
                    }
                  }}
                  className="px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-[11px] font-mono text-[#ffa657]"
                >
                  .CRT
                </button>

                <button
                  type="button"
                  disabled={!licCheck.canExportPublic}
                  onClick={async () => {
                    const credits = generateCreditsText(proj.title, assets, manifest?.credits);
                    downloadTextFile(`${slug}_CREDITS.txt`, credits);
                    const bundle = await buildDecentralizedGameBundle(
                      proj,
                      manifest,
                      charsetsByProject[proj.id]
                    );
                    downloadTextFile(`${slug}.c64ipfs.json`, JSON.stringify(bundle, null, 2));
                  }}
                  className="px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] disabled:opacity-40 hover:border-[#4f6df5] text-[11px] font-mono text-[#d2a8ff]"
                >
                  Bundle+Credits
                </button>

                <button
                  type="button"
                  disabled={!licCheck.canExportPublic}
                  onClick={() => {
                    const url = encodeShareUrlHash(proj, charsetsByProject[proj.id]);
                    navigator.clipboard.writeText(url).catch(() => {});
                    setCopiedId(proj.id);
                    setTimeout(() => setCopiedId(null), 1600);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] disabled:opacity-40 hover:border-[#4f6df5] text-[11px] font-mono text-[#c9d1d9]"
                >
                  {copiedId === proj.id ? <Check className="w-3 h-3 text-[#7ee787]" /> : <Share2 className="w-3 h-3" />}
                  {copiedId === proj.id ? 'Copiato' : 'Link'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
