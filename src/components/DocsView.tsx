import { BookOpen, Check, Copy, FileText, Pencil } from 'lucide-react';
import { ReactNode, useMemo, useState } from 'react';
import { RepoFile } from '../data/repoFiles';

interface DocsViewProps {
  files: RepoFile[];
  selectedDocPath: string;
  onSelectDocPath: (path: string) => void;
  onEditInRepo: (path: string) => void;
}

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded-sm bg-surface-muted px-1.5 py-0.5 font-mono text-[12px] text-cobalt"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <span key={idx} className="font-medium text-cobalt underline decoration-cobalt/40 underline-offset-2">
          {linkMatch[1]}
        </span>
      );
    }
    return <span key={idx}>{tok}</span>;
  });
}

function MarkdownDocument({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const lines = content.split('\n');
    const result: ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        result.push(
          <div key={`code-${i}`} className="my-4 overflow-hidden rounded-lg border border-code-line bg-code-bg">
            {lang && (
              <div className="border-b border-code-line px-4 py-1.5 font-mono text-[11px] text-slate-400">
                {lang}
              </div>
            )}
            <pre className="studio-scroll overflow-x-auto p-4 font-mono text-xs leading-6 text-code-ink">
              <code>{codeLines.join('\n')}</code>
            </pre>
          </div>
        );
        continue;
      }

      // Markdown table
      if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
        const headerCells = line
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean);
        i += 2; // skip header & separator
        const bodyRows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          bodyRows.push(
            lines[i]
              .split('|')
              .map((c) => c.trim())
              .filter(Boolean)
          );
          i++;
        }
        result.push(
          <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  {headerCells.map((h, ci) => (
                    <th key={ci} className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {bodyRows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3.5 py-2.5 text-ink-muted leading-relaxed">
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Headings
      const h1 = line.match(/^# (.+)/);
      if (h1) {
        result.push(
          <h1 key={`h1-${i}`} className="text-2xl font-semibold tracking-tight text-ink mb-3">
            {h1[1]}
          </h1>
        );
        i++;
        continue;
      }
      const h2 = line.match(/^## (.+)/);
      if (h2) {
        result.push(
          <h2 key={`h2-${i}`} className="mt-7 mb-2.5 border-b border-line pb-1.5 text-lg font-semibold text-ink">
            {h2[1]}
          </h2>
        );
        i++;
        continue;
      }
      const h3 = line.match(/^### (.+)/);
      if (h3) {
        result.push(
          <h3 key={`h3-${i}`} className="mt-5 mb-2 text-sm font-semibold text-ink">
            {h3[1]}
          </h3>
        );
        i++;
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('> ')) {
        result.push(
          <div
            key={`bq-${i}`}
            className="my-4 rounded-lg border border-line bg-cobalt-soft/55 px-4 py-3 text-sm leading-relaxed text-ink"
          >
            {renderInline(line.trim().slice(2))}
          </div>
        );
        i++;
        continue;
      }

      // List (unordered or checklist or ordered)
      if (/^(\s*[-*]\s+|\s*\d+\.\s+)/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^(\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i])) {
          items.push(lines[i].replace(/^(\s*[-*]\s+|\s*\d+\.\s+)/, ''));
          i++;
        }
        result.push(
          <ul key={`ul-${i}`} className="my-3 space-y-1.5 text-sm leading-relaxed text-ink-muted list-disc pl-5">
            {items.map((item, idx) => {
              const checked = item.startsWith('[x] ');
              const unchecked = item.startsWith('[ ] ');
              if (checked || unchecked) {
                return (
                  <li key={idx} className="list-none -ml-5 flex items-start gap-2">
                    <span
                      className={`mt-1 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border text-[10px] ${
                        checked
                          ? 'border-cobalt bg-cobalt text-white'
                          : 'border-line bg-surface'
                      }`}
                    >
                      {checked ? '✓' : ''}
                    </span>
                    <span className={checked ? 'text-ink' : 'text-ink-muted'}>
                      {renderInline(item.slice(4))}
                    </span>
                  </li>
                );
              }
              return <li key={idx}>{renderInline(item)}</li>;
            })}
          </ul>
        );
        continue;
      }

      if (!line.trim()) {
        i++;
        continue;
      }

      result.push(
        <p key={`p-${i}`} className="my-2.5 text-sm leading-relaxed text-ink-muted">
          {renderInline(line)}
        </p>
      );
      i++;
    }

    return result;
  }, [content]);

  return <article className="max-w-3xl">{blocks}</article>;
}

export function DocsView({ files, selectedDocPath, onSelectDocPath, onEditInRepo }: DocsViewProps) {
  const [copied, setCopied] = useState(false);

  const docFiles = useMemo(() => {
    const priority = ['README.md', 'ROADMAP.md'];
    return files
      .filter((f) => f.language === 'markdown')
      .sort((a, b) => {
        const ia = priority.indexOf(a.path);
        const ib = priority.indexOf(b.path);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        return a.path.localeCompare(b.path);
      });
  }, [files]);

  const activeDoc = docFiles.find((d) => d.path === selectedDocPath) ?? docFiles[0];

  const handleCopy = async () => {
    if (!activeDoc) return;
    await navigator.clipboard.writeText(activeDoc.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Documentazione e tutorial</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Consulta <code className="font-mono text-xs text-ink">README.md</code>,{' '}
          <code className="font-mono text-xs text-ink">ROADMAP.md</code> e tutte le guide nella
          cartella <code className="font-mono text-xs text-ink">docs/</code> del repository.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <aside className="lg:col-span-4 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="border-b border-line px-4 py-3 flex items-center gap-2 text-xs font-semibold text-ink">
            <BookOpen className="h-4 w-4 text-cobalt" />
            <span>Guide e riferimenti ({docFiles.length})</span>
          </div>
          <div className="divide-y divide-line">
            {docFiles.map((doc) => {
              const active = activeDoc?.path === doc.path;
              return (
                <button
                  key={doc.path}
                  type="button"
                  onClick={() => onSelectDocPath(doc.path)}
                  className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-cobalt-soft' : 'hover:bg-canvas'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileText
                      className={`h-4 w-4 shrink-0 ${active ? 'text-cobalt' : 'text-ink-muted'}`}
                    />
                    <span
                      className={`truncate font-mono text-xs font-medium ${
                        active ? 'text-cobalt' : 'text-ink'
                      }`}
                    >
                      {doc.path}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 pl-6 text-xs text-ink-muted">
                    {doc.description}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="lg:col-span-8 rounded-xl border border-line bg-surface overflow-hidden">
          {activeDoc ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                <span className="font-mono text-xs font-semibold text-ink">{activeDoc.path}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copiato' : 'Copia MD'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditInRepo(activeDoc.path)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line/70 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Modifica sorgente
                  </button>
                </div>
              </div>
              <div className="p-6 sm:p-8">
                <MarkdownDocument content={activeDoc.content} />
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
