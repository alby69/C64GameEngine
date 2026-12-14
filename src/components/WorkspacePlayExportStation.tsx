import React, { useRef, useState } from 'react';
import {
  Binary,
  Check,
  Cpu,
  Download,
  FileText,
  HardDrive,
  Share2,
  Upload,
} from 'lucide-react';
import { GameProject } from '../data/c64Catalog';
import { LegoProjectManifest } from '../data/legoRegistry';
import { AssemblyResult, downloadBinaryFile } from '../utils/acmeAssembler';
import { buildDecentralizedGameBundle, parseDecentralizedGameBundle } from '../utils/agentMeshEngine';
import { generateCreditsText } from '../utils/c64AssetIR';
import { downloadTextFile } from '../utils/c64Utils';
import { CharTile } from '../utils/charsetData';
import { buildCrtCartridgeImage } from '../utils/crtBuilder';
import { buildD64DiskImage } from '../utils/d64Builder';
import { ManifestValidationResult } from '../utils/manifestValidator';
import { exportProjectArchiveJson, parseImportedProjectArchive } from '../utils/projectStorage';

interface WorkspacePlayExportStationProps {
  activeProject: GameProject;
  activeCharset?: CharTile[];
  draftManifest: LegoProjectManifest | null;
  manifestValidation: ManifestValidationResult | null;
  assembly: AssemblyResult;
  onImportProject?: (project: GameProject, charset?: CharTile[]) => void;
  onShowBuildTab?: () => void;
  compact?: boolean;
}

export function encodeShareUrlHash(project: GameProject, charset?: CharTile[]): string {
  const archiveJson = exportProjectArchiveJson(project, charset);
  const bytes = new TextEncoder().encode(archiveJson);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const origin = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://c64forge.local/';
  return `${origin}#c64game=${b64}`;
}

export const WorkspacePlayExportStation: React.FC<WorkspacePlayExportStationProps> = ({
  activeProject,
  activeCharset,
  draftManifest,
  manifestValidation,
  assembly,
  onImportProject,
  onShowBuildTab,
  compact = true,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const gameFileSlug = activeProject.slug.replace(/-/g, '_');

  const checkPublicLicenseGate = (targetLabel: string): boolean => {
    if (manifestValidation && !manifestValidation.canExportPublic) {
      setExportError(
        `Export ${targetLabel} bloccato: sono presenti asset con licenza "unknown" o "restricted-terms" non approvata (LIC-001/LIC-002).`
      );
      onShowBuildTab?.();
      return false;
    }
    setExportError(null);
    return true;
  };

  return (
    <div className="p-2.5 rounded bg-[#0d1117] border border-[#242c3d] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white">
            <Binary className="w-3.5 h-3.5 text-[#7ee787] shrink-0" />
            <span>{compact ? 'Compilatore Browser 6502' : 'Export & Distribuzione C64 (PRG · D64 · CRT · Bundle)'}</span>
          </div>
          <div className="text-[11px] font-mono text-[#8b949e] tabular-nums truncate mt-0.5">
            {assembly.ok
              ? `$${assembly.loadAddress.toString(16).toUpperCase().padStart(4, '0')}–$${assembly.endAddress
                  .toString(16)
                  .toUpperCase()
                  .padStart(4, '0')} · ${assembly.sizeBytes} B · ${Object.keys(assembly.symbols).length} simboli`
              : `${assembly.errors.length} errori di compilazione`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!assembly.ok}
            onClick={() => downloadBinaryFile(`${gameFileSlug}.prg`, assembly.prgBytes)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2ea043] hover:bg-[#3fb950] disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            .PRG
          </button>

          <button
            type="button"
            disabled={!assembly.ok}
            onClick={() => {
              const d64 = buildD64DiskImage(activeProject.title, [
                { name: gameFileSlug, prgBytes: assembly.prgBytes },
              ]);
              downloadBinaryFile(`${gameFileSlug}.d64`, d64);
            }}
            title="Esporta immagine disco Commodore 1541 a 35 tracce (.D64)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] disabled:opacity-40 text-xs font-medium text-[#79c0ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <HardDrive className="w-3.5 h-3.5" />
            .D64
          </button>

          <button
            type="button"
            disabled={!assembly.ok}
            onClick={() => {
              try {
                const crt = buildCrtCartridgeImage(activeProject.title, assembly.prgBytes);
                downloadBinaryFile(`${gameFileSlug}.crt`, crt);
                setExportError(null);
              } catch (err) {
                setExportError(err instanceof Error ? err.message : 'Errore export cartuccia .CRT');
              }
            }}
            title="Esporta cartuccia VICE / Kung Fu Flash (.CRT 8KB/16KB Normal)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] disabled:opacity-40 text-xs font-medium text-[#ffa657] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Cpu className="w-3.5 h-3.5" />
            .CRT
          </button>

          {assembly.ok && (
            <button
              type="button"
              onClick={() => downloadTextFile(`${gameFileSlug}.symbols`, assembly.symbolsText)}
              className="px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
            >
              .symbols
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const archiveJson = exportProjectArchiveJson(activeProject, activeCharset);
              downloadTextFile(`${gameFileSlug}.c64proj.json`, archiveJson);
            }}
            title="Esporta archivio completo progetto + charset in JSON"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="w-3 h-3" />
            .c64proj
          </button>

          <button
            type="button"
            onClick={async () => {
              if (!checkPublicLicenseGate('Bundle Nostr/IPFS')) return;
              try {
                const bundle = await buildDecentralizedGameBundle(activeProject, draftManifest, activeCharset);
                downloadTextFile(`${gameFileSlug}.c64ipfs.json`, JSON.stringify(bundle, null, 2));
              } catch (err) {
                setExportError(err instanceof Error ? err.message : 'Errore generazione bundle');
              }
            }}
            title="Esporta pacchetto decentralizzato con SHA-256 CID + evento Nostr NIP-78"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-[11px] font-mono text-[#d2a8ff] hover:text-white whitespace-nowrap shrink-0"
          >
            Nostr/IPFS
          </button>

          <button
            type="button"
            onClick={() => {
              if (!checkPublicLicenseGate('CREDITS.txt')) return;
              const creditsTxt = generateCreditsText(
                activeProject.title,
                draftManifest?.assets ?? [],
                draftManifest?.credits
              );
              downloadTextFile('CREDITS.txt', creditsTxt);
            }}
            title="Genera CREDITS.txt con attribuzioni e controllo licenze"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
          >
            <FileText className="w-3 h-3" />
            CREDITS.txt
          </button>

          <button
            type="button"
            onClick={() => {
              if (!checkPublicLicenseGate('Link Condivisione')) return;
              const url = encodeShareUrlHash(activeProject, activeCharset);
              navigator.clipboard.writeText(url).catch(() => {});
              setShareCopied(true);
              setTimeout(() => setShareCopied(false), 1800);
            }}
            title="Copia link condivisibile con archivio progetto"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#4f6df5] text-[11px] font-mono text-[#7ee787] whitespace-nowrap shrink-0"
          >
            {shareCopied ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
            {shareCopied ? 'Link copiato' : 'Link'}
          </button>

          {onImportProject && (
            <>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    const text = String(reader.result ?? '');
                    if (text.includes('c64-nostr-ipfs-bundle/1')) {
                      const res = await parseDecentralizedGameBundle(text);
                      if (res.ok && res.project) {
                        setExportError(null);
                        onImportProject(res.project, res.charset);
                        return;
                      }
                      setExportError(res.error ?? 'Bundle Nostr/IPFS non valido');
                      return;
                    }
                    const res = parseImportedProjectArchive(text);
                    if (res.ok && res.bundle) {
                      setExportError(null);
                      onImportProject(res.bundle.project, res.bundle.charset);
                    } else {
                      setExportError(res.error ?? 'Errore importazione archivio JSON');
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                title="Importa archivio progetto (.c64proj.json o .c64ipfs.json)"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#2a3347] bg-[#161b26] hover:border-[#445373] text-[11px] font-mono text-[#c9d1d9] hover:text-white whitespace-nowrap shrink-0"
              >
                <Upload className="w-3 h-3" />
                Importa
              </button>
            </>
          )}
        </div>
      </div>

      {exportError && <div className="text-[11px] text-[#f85149]">{exportError}</div>}
    </div>
  );
};
