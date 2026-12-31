import JSZip from 'jszip';
import { INITIAL_NOTEBOOK_URL, RepoFile } from '../data/repoFiles';

export interface NotebookSection {
  id: string;
  heading: string;
  body: string;
}

export function parseNotebookNotes(raw: string): NotebookSection[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const blocks = trimmed.split(/\n(?=#+ |\d+\.\s+[A-ZÀ-Ú]|---)/g);
  return blocks
    .map((block, index) => {
      const lines = block.trim().split('\n');
      const firstLine = lines[0]?.replace(/^#+\s*/, '').replace(/^---+/, '').trim();
      const hasHeading = lines.length > 1 || block.trim().startsWith('#');
      const heading = hasHeading && firstLine ? firstLine : `Sezione ${index + 1}`;
      const body = hasHeading ? lines.slice(1).join('\n').trim() : block.trim();
      return {
        id: `nb-${index}-${heading.slice(0, 16).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        heading,
        body: body || firstLine || '',
      };
    })
    .filter((s) => s.heading || s.body);
}

export async function exportRepositoryZip(options: {
  files: RepoFile[];
  notebookNotes: string;
  spritePythonCode?: string;
  prgBytes?: Uint8Array;
}): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('c64lib');
  if (!root) return;

  for (const file of options.files) {
    root.file(file.path, file.content);
  }

  const notesContent = options.notebookNotes.trim()
    ? `# Note dal Notebook di progetto\n\nOrigine: ${INITIAL_NOTEBOOK_URL}\n\n---\n\n${options.notebookNotes.trim()}\n`
    : `# Note dal Notebook di progetto\n\nOrigine: ${INITIAL_NOTEBOOK_URL}\n\nIncolla qui i contenuti esportati da Gemini Notebook per versionarli insieme al codice di \`c64lib\`.\n`;
  root.file('NOTEBOOK_NOTES.md', notesContent);

  if (options.spritePythonCode) {
    root.file('examples/custom_sprite.py', options.spritePythonCode);
  }

  if (options.prgBytes) {
    root.file('dist/demo_build.prg', options.prgBytes);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'c64lib-github-repo.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
