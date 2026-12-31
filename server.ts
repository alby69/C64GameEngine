import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const C64LIB_SRC = path.resolve(__dirname, 'src');

const MAX_CODE_CHARS = 150_000;
const MAX_EXTRA_FILES = 10;
const MAX_EXTRA_FILE_CHARS = 60_000;
const MAX_ARTIFACT_BYTES = 512 * 1024;
const MAX_ARTIFACTS = 24;
const COMPILE_TIMEOUT_MS = 8_000;

const SAFE_PY_NAME = /^[a-zA-Z0-9_.-]+\.py$/;
const SAFE_EXTRA_NAME = /^[a-zA-Z0-9_.-]+\.(json|py|txt|map|rle)$/i;

type ArtifactKind = 'asm' | 'prg' | 'crt' | 'd64' | 'data';

interface CompiledArtifact {
  name: string;
  relativePath: string;
  kind: ArtifactKind;
  size: number;
  base64: string;
  text?: string;
}

function classifyArtifact(name: string): ArtifactKind | null {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.asm' || ext === '.s') return 'asm';
  if (ext === '.prg') return 'prg';
  if (ext === '.crt') return 'crt';
  if (ext === '.d64') return 'd64';
  if (ext === '.bin' || ext === '.rle' || ext === '.map') return 'data';
  return null;
}

function safeJoinInside(baseDir: string, rawName: string): string | null {
  const base = path.resolve(baseDir);
  const clean = path.basename(rawName);
  if (!clean || clean === '.' || clean === '..') return null;
  const resolved = path.resolve(base, clean);
  if (!resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

function collectArtifacts(tmpDir: string): CompiledArtifact[] {
  const results: CompiledArtifact[] = [];
  const dirsToScan: { dir: string; prefix: string }[] = [
    { dir: path.join(tmpDir, 'dist'), prefix: 'dist/' },
    { dir: tmpDir, prefix: '' },
  ];

  const baseResolved = path.resolve(tmpDir);

  for (const { dir, prefix } of dirsToScan) {
    if (!fs.existsSync(dir)) continue;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (results.length >= MAX_ARTIFACTS) break;
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      const kind = classifyArtifact(entry.name);
      if (!kind) continue;

      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(baseResolved + path.sep)) continue;

      let stat: fs.Stats;
      try {
        stat = fs.lstatSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_ARTIFACT_BYTES) continue;

      const buf = fs.readFileSync(fullPath);
      const item: CompiledArtifact = {
        name: entry.name,
        relativePath: `${prefix}${entry.name}`,
        kind,
        size: buf.length,
        base64: buf.toString('base64'),
      };
      if (kind === 'asm') {
        item.text = buf.toString('utf8');
      }
      results.push(item);
    }
  }

  const order: Record<ArtifactKind, number> = { prg: 0, asm: 1, crt: 2, d64: 3, data: 4 };
  results.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  return results;
}

function getSafeEnv(tmpDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
    PYTHONPATH: C64LIB_SRC,
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONUNBUFFERED: '1',
    HOME: tmpDir,
  };
}

function runPython(
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    execFile(
      'python3',
      args,
      {
        cwd,
        env: getSafeEnv(cwd),
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (!err) {
          resolve({ exitCode: 0, stdout: String(stdout), stderr: String(stderr), timedOut: false });
          return;
        }
        const killed = (err as NodeJS.ErrnoException & { killed?: boolean }).killed === true;
        const rawCode = (err as { code?: number | string }).code;
        const exitCode = typeof rawCode === 'number' ? rawCode : -1;
        resolve({
          exitCode,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? err.message),
          timedOut: killed,
        });
      }
    );
  });
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '250kb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'c64health-'));
    try {
      const result = await runPython(
        ['-c', 'import sys, c64lib; print(f"{sys.version.split()[0]}|{c64lib.__version__}")'],
        tmpDir,
        3000
      );
      if (result.exitCode !== 0) {
        res.status(503).json({
          ok: false,
          pythonAvailable: false,
          error: result.stderr.trim() || 'Python 3 o c64lib non disponibili sul server.',
        });
        return;
      }
      const [pythonVersion = '', libVersion = ''] = result.stdout.trim().split('|');
      res.json({
        ok: true,
        pythonAvailable: true,
        pythonVersion,
        c64libVersion: libVersion,
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  app.post('/api/compile', async (req: Request, res: Response) => {
    const body = req.body as {
      code?: unknown;
      filename?: unknown;
      extraFiles?: unknown;
    };

    if (typeof body?.code !== 'string' || body.code.trim().length === 0) {
      res.status(400).json({ ok: false, error: 'Inserisci codice Python da compilare.' });
      return;
    }
    if (body.code.length > MAX_CODE_CHARS) {
      res.status(400).json({ ok: false, error: `Codice troppo lungo (massimo ${MAX_CODE_CHARS} caratteri).` });
      return;
    }

    const rawFilename = typeof body.filename === 'string' && body.filename.trim() ? body.filename : 'main.py';
    const baseName = path.basename(rawFilename);
    const filename = SAFE_PY_NAME.test(baseName) ? baseName : 'main.py';

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'c64ide-'));
    const start = Date.now();
    try {
      fs.mkdirSync(path.join(tmpDir, 'dist'), { recursive: true });

      const scriptPath = safeJoinInside(tmpDir, filename);
      if (!scriptPath) {
        res.status(400).json({ ok: false, error: 'Nome file non valido.' });
        return;
      }
      fs.writeFileSync(scriptPath, body.code, 'utf8');

      if (Array.isArray(body.extraFiles)) {
        const extras = body.extraFiles.slice(0, MAX_EXTRA_FILES);
        for (const f of extras) {
          if (!f || typeof f !== 'object') continue;
          const name = (f as { name?: unknown }).name;
          const content = (f as { content?: unknown }).content;
          if (typeof name !== 'string' || typeof content !== 'string') continue;
          if (content.length > MAX_EXTRA_FILE_CHARS) continue;
          const cleanExtra = path.basename(name);
          if (!SAFE_EXTRA_NAME.test(cleanExtra)) continue;
          const targetPath = safeJoinInside(tmpDir, cleanExtra);
          if (!targetPath || targetPath === scriptPath) continue;
          fs.writeFileSync(targetPath, content, 'utf8');
        }
      }

      const result = await runPython([scriptPath], tmpDir, COMPILE_TIMEOUT_MS);
      const durationMs = Date.now() - start;
      const artifacts = collectArtifacts(tmpDir);

      res.json({
        ok: result.exitCode === 0 && !result.timedOut,
        filename,
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        durationMs,
        stdout: result.stdout,
        stderr: result.timedOut
          ? `${result.stderr}\n[timeout] Esecuzione interrotta oltre ${COMPILE_TIMEOUT_MS / 1000}s.`
          : result.stderr,
        artifacts,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore interno di compilazione.';
      res.status(500).json({ ok: false, error: msg });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`c64lib Studio server attivo su http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Errore avvio server:', err);
  process.exit(1);
});
