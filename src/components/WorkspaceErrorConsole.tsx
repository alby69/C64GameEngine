import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { AssemblyError, AssemblyResult } from '../utils/acmeAssembler';
import { translateAcmeError } from '../utils/acmeErrorTranslator';
import { DiagnosticItem } from '../utils/c64Utils';
import { ManifestValidationResult } from '../utils/manifestValidator';

interface WorkspaceErrorConsoleProps {
  assembly: AssemblyResult;
  manifestValidation: ManifestValidationResult | null;
  diagnostics: DiagnosticItem[];
  title?: string;
  emptyLabel?: string;
}

export const WorkspaceErrorConsole: React.FC<WorkspaceErrorConsoleProps> = ({
  assembly,
  manifestValidation,
  diagnostics,
  title = 'Console Errori ACME & Manifest',
  emptyLabel = 'Compilazione pulita e vincoli C64 soddisfatti.',
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [aiErrExplanations, setAiErrExplanations] = useState<
    Record<
      number,
      {
        loading?: boolean;
        error?: string;
        explanation?: string;
        fixHint?: string;
        manifestField?: string;
        correctedCodeSnippet?: string;
      }
    >
  >({});

  const manifestIssues = manifestValidation?.issues ?? [];
  const asmErrors = assembly.ok ? [] : assembly.errors;
  const totalIssues = manifestIssues.length + asmErrors.length + diagnostics.length;
  const hasErrors = !assembly.ok || (manifestValidation ? !manifestValidation.valid : false) || diagnostics.some((d) => d.severity === 'error');

  return (
    <div className="border-t border-[#2a3347] bg-[#0b0f17] flex flex-col">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#131924] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className={`w-3.5 h-3.5 shrink-0 ${hasErrors ? 'text-[#f85149]' : 'text-[#7ee787]'}`} />
          <span className="font-semibold text-[#e6edf3] truncate">{title}</span>
          {hasErrors ? (
            <span className="px-1.5 py-0.5 rounded bg-[#f85149]/15 text-[#f85149] font-mono text-[10px]">
              {asmErrors.length + (manifestValidation?.errors.length ?? 0)} errori
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-[#2ea043]/15 text-[#7ee787] font-mono text-[10px]">
              {assembly.ok ? `${assembly.sizeBytes} B OK` : 'OK'}
            </span>
          )}
          {totalIssues > 0 && (
            <span className="text-[11px] font-mono text-[#8b949e]">({totalIssues} note)</span>
          )}
        </div>
        <span className="text-[#8b949e] shrink-0">
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {!collapsed && (
        <div className="px-3 pb-2.5 max-h-44 overflow-y-auto space-y-1.5 text-xs border-t border-[#1d2433] pt-2">
          {totalIssues === 0 && (
            <div className="flex items-center gap-2 text-[#7ee787] text-[11px] font-mono py-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{emptyLabel}</span>
            </div>
          )}

          {manifestIssues.map((issue, idx) => (
            <div
              key={`val-${idx}`}
              className="p-2 rounded bg-[#111622] border border-[#242c3d] flex items-start gap-2"
            >
              {issue.severity === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-[#f85149] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-[#d29922] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 text-[11px]">
                <span className="font-mono text-[#79c0ff] mr-2">{issue.code}</span>
                {issue.field && (
                  <span className="font-mono text-[#ffa657] mr-2">[{issue.field}]</span>
                )}
                <span className="text-[#c9d1d9]">{issue.message}</span>
              </div>
            </div>
          ))}

          {asmErrors.slice(0, 6).map((err: AssemblyError, idx: number) => {
            const human = translateAcmeError(err);
            const aiExp = aiErrExplanations[idx];
            return (
              <div
                key={`asm-err-${idx}`}
                className="p-2 rounded bg-[#111622] border border-[#f85149]/50 flex items-start gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 text-[#f85149] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1 flex-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[#ffa657]">
                      {err.file}:{err.line}
                    </span>
                    <button
                      type="button"
                      disabled={aiExp?.loading}
                      onClick={async () => {
                        setAiErrExplanations((prev) => ({ ...prev, [idx]: { loading: true } }));
                        try {
                          const res = await fetch('/api/ai/explain-error', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              errorMessage: `${err.file}:${err.line}: ${err.message}`,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data?.error || 'Errore AI');
                          setAiErrExplanations((prev) => ({
                            ...prev,
                            [idx]: {
                              explanation: data.explanation,
                              fixHint: data.fixHint,
                              manifestField: data.manifestField,
                              correctedCodeSnippet: data.correctedCodeSnippet,
                            },
                          }));
                        } catch (e: unknown) {
                          setAiErrExplanations((prev) => ({
                            ...prev,
                            [idx]: { error: e instanceof Error ? e.message : 'Errore AI' },
                          }));
                        }
                      }}
                      className="text-[10px] text-[#79c0ff] hover:text-white underline shrink-0"
                    >
                      {aiExp?.loading ? 'Analisi...' : 'Spiega con AI'}
                    </button>
                  </div>
                  <div className="text-white font-medium">{human.summary}</div>
                  <div className="text-[#8b949e]">{human.hint}</div>
                  <div className="font-mono text-[10px] text-[#6e7681]">{err.message}</div>
                  {aiExp?.explanation && (
                    <div className="mt-1 p-1.5 rounded bg-[#161b26] border border-[#2a3347] text-[11px] text-[#c9d1d9] space-y-1">
                      <div>{aiExp.explanation}</div>
                      {aiExp.manifestField && (
                        <div className="font-mono text-[10px] text-[#ffa657]">
                          Campo manifest: {aiExp.manifestField}
                        </div>
                      )}
                      {aiExp.fixHint && (
                        <div className="text-[#7ee787]">Suggerimento: {aiExp.fixHint}</div>
                      )}
                      {aiExp.correctedCodeSnippet && (
                        <pre className="p-1 rounded bg-[#0d1117] font-mono text-[10px] text-[#79c0ff] overflow-x-auto">
                          {aiExp.correctedCodeSnippet}
                        </pre>
                      )}
                    </div>
                  )}
                  {aiExp?.error && <div className="text-[10px] text-[#f85149]">{aiExp.error}</div>}
                </div>
              </div>
            );
          })}

          {diagnostics.map((d, idx) => (
            <div
              key={`diag-${idx}`}
              className="p-2 rounded bg-[#111622] border border-[#242c3d] flex items-start gap-2"
            >
              {d.severity === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-[#f85149] shrink-0 mt-0.5" />
              ) : d.severity === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[#d29922] shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#7ee787] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 text-[11px]">
                <span className="font-mono text-[#8b949e] mr-2">
                  {d.file}
                  {d.line ? `:${d.line}` : ''}
                </span>
                <span className="text-[#c9d1d9]">{d.message}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
