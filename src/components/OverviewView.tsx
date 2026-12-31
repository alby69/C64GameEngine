import { ArrowRight, BookOpen, Check, Code2, Copy, Download, FolderDown, FolderUp, Monitor, Terminal } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { ARCHITECTURE_LAYERS, RepoFile, RepoFileGroup } from '../data/repoFiles';
import type { StudioTab } from '../lib/toolRegistry';

export type { StudioTab };

interface OverviewViewProps {
  files: RepoFile[];
  onNavigate: (tab: StudioTab) => void;
  onSelectDoc: (docPath: string) => void;
  onFilterRepoGroup: (group: 'all' | RepoFileGroup) => void;
  onExportZip: () => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (rawJson: string) => void;
}

export function OverviewView({
  files,
  onNavigate,
  onSelectDoc,
  onFilterRepoGroup,
  onExportZip,
  onExportProjectJson,
  onImportProjectJson,
}: OverviewViewProps) {
  const [copiedGit, setCopiedGit] = useState(false);
  const archiveInputRef = useRef<HTMLInputElement | null>(null);

  const pythonModules = files.filter((f) => f.path.startsWith('src/c64lib/') && f.path.endsWith('.py'));
  const docCount = files.filter((f) => f.language === 'markdown').length;
  const totalLines = files.reduce((acc, f) => acc + f.content.split('\n').length, 0);

  const gitCommands = `git clone https://github.com/alby69/C64GameEngine.git
cd C64GameEngine
# Estrai qui i file aggiornati di c64lib-github-repo.zip, poi:
git add .
git commit -m "feat: C64GameEngine + c64lib Studio unificato"
git push origin main`;

  const handleCopyGit = async () => {
    await navigator.clipboard.writeText(gitCommands);
    setCopiedGit(true);
    setTimeout(() => setCopiedGit(false), 1800);
  };

  const handlePickArchive = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onImportProjectJson(text);
  };

  return (
    <div className="space-y-8">
      {/* Hero header */}
      <section className="flex flex-col gap-6 border-b border-line pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-medium text-ink-muted">
            C64GameEngine · c64lib v0.4.0 · Studio IDE v0.8.0 · Target MOS 6502
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Ambiente unificato C64GameEngine &amp; c64lib
          </h1>
          <p className="text-[15px] leading-relaxed text-ink-muted">
            Compila Python o Assembly 6502 ACME in{' '}
            <code className="font-mono text-[13px] text-ink">.prg</code>,{' '}
            <code className="font-mono text-[13px] text-ink">.crt</code> e{' '}
            <code className="font-mono text-[13px] text-ink">.d64</code> (sia con server locale che
            offline nel browser via Pyodide WASM). Integra{' '}
            <span className="font-medium text-ink">Monitor 6502</span>,{' '}
            <span className="font-medium text-ink">SID Studio</span>,{' '}
            <span className="font-medium text-ink">SpritePad/CharPad PNG</span> e{' '}
            <span className="font-medium text-ink">Screen &amp; Map</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={archiveInputRef}
            type="file"
            accept=".json,.c64studio.json"
            onChange={handlePickArchive}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => onNavigate('ide')}
            className="inline-flex items-center gap-2 rounded-lg bg-cobalt px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="h-4 w-4" />
            Apri IDE Python
          </button>
          <button
            type="button"
            onClick={() => onNavigate('monitor')}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <Monitor className="h-4 w-4" />
            Monitor 6502
          </button>
          <button
            type="button"
            onClick={onExportProjectJson}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderDown className="h-4 w-4" />
            Salva .c64studio.json
          </button>
          <button
            type="button"
            onClick={() => archiveInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderUp className="h-4 w-4" />
            Importa Progetto
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectDoc('README.md');
              onNavigate('docs');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-4 w-4" />
            Tutorial
          </button>
          <button
            type="button"
            onClick={onExportZip}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            ZIP GitHub
          </button>
        </div>
      </section>

      {/* Studio quick launch */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('monitor')}
          className="rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-cobalt cursor-pointer"
        >
          <p className="text-xs font-medium text-ink-muted">Merge Fase B · Runtime Reale</p>
          <p className="mt-1.5 text-base font-semibold text-ink">Monitor 6502 VIC-II</p>
          <p className="mt-1 text-xs text-ink-muted">
            Esecuzione CPU 6502 reale su 8 giochi ACME e sui PRG dell&apos;IDE.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('sprite')}
          className="rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-cobalt cursor-pointer"
        >
          <p className="text-xs font-medium text-ink-muted">Fase 6 · v0.6.0</p>
          <p className="mt-1.5 text-base font-semibold text-ink">SpritePad</p>
          <p className="mt-1 text-xs text-ink-muted">
            Banco sprite Hi-Res 24×21 e Multicolor 12×21 da 64 byte.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('char')}
          className="rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-cobalt cursor-pointer"
        >
          <p className="text-xs font-medium text-ink-muted">Fase 6 · v0.6.0</p>
          <p className="mt-1.5 text-base font-semibold text-ink">CharPad</p>
          <p className="mt-1 text-xs text-ink-muted">
            16 glifi 8×8 condivisi con export per CharsetAssetImporter.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('screen')}
          className="rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-cobalt cursor-pointer"
        >
          <p className="text-xs font-medium text-ink-muted">Fase 6 · v0.6.0</p>
          <p className="mt-1.5 text-base font-semibold text-ink">Screen &amp; Map</p>
          <p className="mt-1 text-xs text-ink-muted">
            Livelli 40×25 con compressione RLE $FE e export Tiled JSON.
          </p>
        </button>
      </section>

      {/* Structural summary row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Opcode MOS 6502</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">151</p>
          <p className="mt-1 text-xs text-ink-muted">56 mnemoniche legali</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Test suite &amp; coverage</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">32 + 16</p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">test Python/E2E + TS/parità (89.2% cov)</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Moduli Python</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {pythonModules.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Suddivisi su 5 layer</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Repository &amp; docs</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {docCount} doc
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {files.length} file · {totalLines} righe
          </p>
        </div>
      </section>

      {/* 5-Layer Architecture table + Git instructions */}
      <div className="grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">Architettura incrementale a 5 layer</h2>
            <button
              type="button"
              onClick={() => {
                onSelectDoc('ROADMAP.md');
                onNavigate('docs');
              }}
              className="text-xs font-medium text-cobalt hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Vedi ROADMAP
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas text-xs font-medium text-ink-muted">
                  <th className="px-5 py-3">Layer / Package</th>
                  <th className="px-5 py-3">Ambito operativo</th>
                  <th className="px-5 py-3 text-right">Baseline cov.</th>
                  <th className="px-5 py-3 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ARCHITECTURE_LAYERS.map((layer) => (
                  <tr key={layer.id} className="transition-colors hover:bg-canvas">
                    <td className="px-5 py-3.5 align-top whitespace-nowrap">
                      <p className="font-semibold text-ink text-xs">{layer.title}</p>
                      <p className="font-mono text-[11px] text-cobalt mt-0.5">{layer.packageName}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs leading-relaxed text-ink-muted">
                      {layer.scope}
                    </td>
                    <td className="px-5 py-3.5 text-right align-top whitespace-nowrap">
                      <p className="font-mono text-xs font-medium text-ink tabular-nums">
                        {layer.baselineCoverage}
                      </p>
                      <p className="font-mono text-[10px] text-ink-muted tabular-nums">
                        {layer.baselineLines}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right align-top whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onFilterRepoGroup(layer.group);
                            onNavigate('repo');
                          }}
                          className="text-xs font-medium text-cobalt hover:underline cursor-pointer"
                        >
                          Codice
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDoc(layer.docPath);
                            onNavigate('docs');
                          }}
                          className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Tutorial
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-canvas px-5 py-3 text-xs text-ink-muted">
            Copertura baseline iniziale in tabella; suite unificata attuale con <span className="font-mono text-ink">32</span> test Python (cov. <span className="font-mono text-ink">89.2%+</span>) e <span className="font-mono text-ink">16</span> test TypeScript/parità con <code className="font-mono text-ink">Mini6502Emulator</code>.
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-semibold text-ink">
                <Terminal className="h-4 w-4 text-ink-muted" />
                <h2>Pubblica su GitHub</h2>
              </div>
              <button
                type="button"
                onClick={handleCopyGit}
                className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface-muted cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedGit ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedGit ? 'Copiato' : 'Copia'}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              Lo ZIP include <code className="font-mono text-ink">README.md</code>,{' '}
              <code className="font-mono text-ink">ROADMAP.md</code>, corso didattico in{' '}
              <code className="font-mono text-ink">docs/</code>, Docker multi-stage e package
              Python <code className="font-mono text-ink">c64lib</code>.
            </p>
            <pre className="studio-scroll overflow-x-auto rounded-lg bg-code-bg p-4 font-mono text-xs leading-relaxed text-code-ink">
              <code>{gitCommands}</code>
            </pre>
          </div>

          <div className="border-t border-line pt-4 space-y-1.5 text-xs text-ink-muted">
            <p className="font-medium text-ink mb-2">Stato unificazione C64GameEngine (Completato)</p>
            <p>· Fase A: Engine 21 moduli ACME, 8 giochi, GameAPI</p>
            <p>· Fase B: Assembler browser + Monitor 6502 VIC-II reale</p>
            <p>· Fase C: SID Studio 3 voci &amp; Visual Blocks</p>
            <p>· Fase D: Compilatore ibrido Pyodide WASM + Server</p>
            <p>· Fase E: Archivio .c64studio.json, Import PNG &amp; CI unificata</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('sid')}
                className="flex items-center justify-between rounded-md bg-surface-muted px-3 py-2 text-left font-medium text-ink hover:bg-line/70 cursor-pointer"
              >
                <span>SID Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('blockly')}
                className="flex items-center justify-between rounded-md bg-surface-muted px-3 py-2 text-left font-medium text-ink hover:bg-line/70 cursor-pointer"
              >
                <span>Visual Blocks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
