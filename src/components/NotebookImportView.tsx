import { ExternalLink, FilePlus2, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { INITIAL_NOTEBOOK_URL } from '../data/repoFiles';
import { parseNotebookNotes } from '../lib/zipExport';

interface NotebookImportViewProps {
  notes: string;
  onChangeNotes: (value: string) => void;
  onCreateModuleFromSection: (heading: string, body: string) => void;
}

const SAMPLE_OUTLINE = `# Architettura Core c64lib
Definire un assembler Python 2-pass per MOS 6502 con supporto a etichette, branch relativi e generazione PRG con stub BASIC 10 SYS 2061.

# Gestione Sprite e Collisioni
Supportare fino a 8 sprite hardware 24x21, modalità multicolor e controllo bitmask collisione su $D01E e $D01F.

# Audio SID 6581 / 8580
Implementare inviluppo ADSR, tre voci indipendenti, tabelle note PAL/NTSC ed effetti sonori predefiniti per giochi arcade.`;

export function NotebookImportView({
  notes,
  onChangeNotes,
  onCreateModuleFromSection,
}: NotebookImportViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const sections = useMemo(() => parseNotebookNotes(notes), [notes]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onChangeNotes(notes.trim() ? `${notes.trim()}\n\n${text}` : text);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Note dal Gemini Notebook
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Il tuo Notebook è protetto dall&apos;accesso privato al tuo account Google. Incolla qui o
            carica i file <code className="font-mono text-xs text-ink">.md</code> / <code className="font-mono text-xs text-ink">.txt</code> esportati per trasformare ogni sezione in moduli Python di{' '}
            <code className="font-mono text-xs text-ink">c64lib</code>.
          </p>
        </div>

        <a
          href={INITIAL_NOTEBOOK_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted whitespace-nowrap shrink-0"
        >
          Apri il Notebook
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      {/* 3-step instructions */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="text-xs font-medium text-cobalt">Passaggio 1</p>
          <p className="text-sm font-semibold text-ink">Apri le tue fonti</p>
          <p className="text-xs leading-relaxed text-ink-muted">
            Entra nel Notebook collegato e seleziona le note, specifiche API o riassunti creati.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="text-xs font-medium text-cobalt">Passaggio 2</p>
          <p className="text-sm font-semibold text-ink">Copia o importa qui</p>
          <p className="text-xs leading-relaxed text-ink-muted">
            Incolla il testo Markdown nell&apos;editor qui sotto oppure carica uno o più file di testo.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="text-xs font-medium text-cobalt">Passaggio 3</p>
          <p className="text-sm font-semibold text-ink">Genera moduli ed esporta</p>
          <p className="text-xs leading-relaxed text-ink-muted">
            Converti le sezioni in file <code className="font-mono">.py</code> e includi tutto in{' '}
            <code className="font-mono">NOTEBOOK_NOTES.md</code> nello ZIP GitHub.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Editor */}
        <div className="lg:col-span-7 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <span className="text-sm font-semibold text-ink">NOTEBOOK_NOTES.md</span>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.txt,.markdown"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Carica .md / .txt
              </button>
              {!notes.trim() && (
                <button
                  type="button"
                  onClick={() => onChangeNotes(SAMPLE_OUTLINE)}
                  className="rounded-md bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line/70 cursor-pointer whitespace-nowrap"
                >
                  Inserisci bozza di esempio
                </button>
              )}
              {notes.trim() && (
                <button
                  type="button"
                  onClick={() => onChangeNotes('')}
                  className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-red-600 cursor-pointer"
                  title="Svuota note"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Svuota
                </button>
              )}
            </div>
          </div>
          <textarea
            value={notes}
            onChange={(e) => onChangeNotes(e.target.value)}
            placeholder="Incolla qui i contenuti del tuo Notebook in formato Markdown (# Titolo sezione ...) oppure testo semplice..."
            className="studio-scroll min-h-[420px] w-full resize-y bg-canvas p-4 font-mono text-xs leading-6 text-ink focus:outline-none"
          />
        </div>

        {/* Parsed sections */}
        <div className="lg:col-span-5 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="border-b border-line px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Sezioni riconosciute</span>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {sections.length}
            </span>
          </div>

          <div className="studio-scroll max-h-[420px] overflow-y-auto divide-y divide-line">
            {sections.length === 0 ? (
              <div className="p-6 text-sm text-ink-muted leading-relaxed">
                Non appena incolli o carichi le note dal tuo Notebook, le sezioni principali
                compariranno qui pronte per generare nuovi moduli Python dentro{' '}
                <code className="font-mono text-xs text-ink">src/c64lib/</code>.
              </div>
            ) : (
              sections.map((section) => (
                <div key={section.id} className="p-4 space-y-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{section.heading}</h3>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink-muted">
                      {section.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateModuleFromSection(section.heading, section.body);
                      setCreatedId(section.id);
                      setTimeout(() => setCreatedId(null), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-line/70 cursor-pointer"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-cobalt" />
                    {createdId === section.id
                      ? 'Modulo creato nel repository'
                      : 'Crea stub Python in c64lib/'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
