import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  checkServerPythonHealth,
  compilePythonHybrid,
  compileWithPyodideWorker,
  type CompileResult,
  type PyodideLoadPhase,
} from '../../src/lib/hybridPythonRunner.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function walkPythonFiles(dir: string, relBase = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (entry.name === '__pycache__') continue;
      out.push(...walkPythonFiles(full, rel));
    } else if (entry.name.endsWith('.py')) {
      out.push(rel);
    }
  }
  return out;
}

test('public/pyodide-worker.mjs esiste ed e JavaScript ES Module valido', () => {
  const workerPath = path.join(ROOT, 'public', 'pyodide-worker.mjs');
  assert.equal(fs.existsSync(workerPath), true, 'Manca public/pyodide-worker.mjs');
  const src = fs.readFileSync(workerPath, 'utf-8');
  assert.ok(src.includes('loadPyodide'), 'Worker deve caricare Pyodide');
  assert.ok(src.includes('c64libFiles'), 'Worker deve montare i file c64lib in MEMFS');
  assert.ok(src.includes('/work/src/${cleanRel}'), 'Worker deve scrivere i file in /work/src/<rel>');
  assert.ok(src.includes('"/work/src"'), 'Worker deve aggiungere /work/src a sys.path');
  // Verifica sintassi JS reale tramite node --check
  execFileSync(process.execPath, ['--check', workerPath], { cwd: ROOT });
});

test('src/c64lib contiene almeno 29 moduli pure-Python di tutti i layer per il bundle browser', () => {
  const pyFiles = walkPythonFiles(path.join(ROOT, 'src', 'c64lib'));
  assert.ok(pyFiles.length >= 29, `Attesi almeno 29 file Python in src/c64lib, trovati ${pyFiles.length}`);
  assert.ok(pyFiles.includes('__init__.py'));
  assert.ok(pyFiles.some((p) => p.startsWith('core/')));
  assert.ok(pyFiles.some((p) => p.startsWith('hardware/')));
  assert.ok(pyFiles.some((p) => p.startsWith('subsystems/')));
  assert.ok(pyFiles.some((p) => p.startsWith('storage/')));
  assert.ok(pyFiles.some((p) => p.startsWith('engine/')));
});

test('checkServerPythonHealth rileva backend online, 503 o errore di rete', async () => {
  const online = await checkServerPythonHealth((async () =>
    new Response(
      JSON.stringify({ ok: true, pythonVersion: '3.12.2', c64libVersion: '0.5.0' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch);
  assert.equal(online.online, true);
  assert.equal(online.pythonVersion, '3.12.2');
  assert.equal(online.c64libVersion, '0.5.0');

  const httpErr = await checkServerPythonHealth((async () =>
    new Response('unavailable', { status: 503 })) as typeof fetch);
  assert.equal(httpErr.online, false);

  const netErr = await checkServerPythonHealth((async () => {
    throw new Error('ECONNREFUSED');
  }) as typeof fetch);
  assert.equal(netErr.online, false);
});

test('compilePythonHybrid gestisce modalita server, auto-fallback e pyodide worker', async () => {
  // 1) Modalita server offline -> messaggio diagnostico italiano chiaro senza crash
  const serverOfflineRes = await compilePythonHybrid({
    mode: 'server',
    filename: 'demo',
    code: 'print(1)',
    serverOnline: false,
    c64libFiles: {},
    fetchImpl: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.equal(serverOfflineRes.ok, false);
  assert.equal(serverOfflineRes.engine, 'server');
  assert.equal(serverOfflineRes.filename, 'demo.py');
  assert.ok(serverOfflineRes.stderr.includes('/api/compile'));

  // 2) Modalita auto con server online -> instrada a /api/compile con engine=server
  let seenEndpoint = '';
  const serverOkRes = await compilePythonHybrid({
    mode: 'auto',
    filename: 'demo.py',
    code: 'print(42)',
    serverOnline: true,
    c64libFiles: {},
    fetchImpl: (async (url) => {
      seenEndpoint = String(url);
      const body: CompileResult = {
        ok: true,
        filename: 'demo.py',
        exitCode: 0,
        durationMs: 12,
        stdout: '42\n',
        stderr: '',
        artifacts: [],
      };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch,
  });
  assert.equal(seenEndpoint, '/api/compile');
  assert.equal(serverOkRes.ok, true);
  assert.equal(serverOkRes.engine, 'server');
  assert.equal(serverOkRes.stdout, '42\n');

  // 3) Mock Worker globale per testare fallback automatico e modalita pyodide forzata
  const prevWorker = globalThis.Worker;
  const postedPayloads: Array<Record<string, unknown>> = [];

  class FakePyodideWorker {
    private listeners = new Map<string, Set<(ev: unknown) => void>>();

    addEventListener(type: string, cb: (ev: unknown) => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(cb);
    }

    removeEventListener(type: string, cb: (ev: unknown) => void) {
      this.listeners.get(type)?.delete(cb);
    }

    postMessage(payload: Record<string, unknown>) {
      postedPayloads.push(payload);
      const id = payload.id as number;
      const emit = (type: string, data: unknown) => {
        for (const cb of this.listeners.get(type) ?? []) {
          cb({ data });
        }
      };
      queueMicrotask(() => {
        emit('message', { id, type: 'status', phase: 'loading-pyodide' });
        emit('message', { id, type: 'status', phase: 'mounting-lib' });
        emit('message', { id, type: 'status', phase: 'running' });
        emit('message', {
          id,
          type: 'result',
          result: {
            ok: true,
            filename: String(payload.filename),
            exitCode: 0,
            durationMs: 35,
            stdout: 'WASM OK\n',
            stderr: '',
            artifacts: [
              {
                name: 'game.prg',
                relativePath: 'dist/game.prg',
                kind: 'prg',
                size: 4,
                base64: 'AQgACA==',
              },
            ],
            runtimeVersion: 'Pyodide 0.27.5 (Python 3.12)',
          },
        });
      });
    }
  }

  try {
    (globalThis as unknown as { Worker: typeof Worker }).Worker = FakePyodideWorker as unknown as typeof Worker;

    // 3a) Auto con fallback quando /api/compile risponde 502
    let fallbackCalled = false;
    const phases: PyodideLoadPhase[] = [];
    const fallbackRes = await compilePythonHybrid({
      mode: 'auto',
      filename: 'fallback_test',
      code: 'print("ok")',
      serverOnline: true,
      c64libFiles: { '__init__.py': '__version__ = "0.5.0"' },
      onPhase: (p) => phases.push(p),
      onServerFallback: () => {
        fallbackCalled = true;
      },
      fetchImpl: (async () => new Response('bad gateway', { status: 502 })) as typeof fetch,
    });

    assert.equal(fallbackCalled, true);
    assert.equal(fallbackRes.ok, true);
    assert.equal(fallbackRes.engine, 'pyodide');
    assert.equal(fallbackRes.filename, 'fallback_test.py');
    assert.deepEqual(phases, ['loading-pyodide', 'mounting-lib', 'running', 'ready']);
    assert.equal(fallbackRes.artifacts.length, 1);

    // 3b) Modalita pyodide esplicita non deve chiamare fetch /api/compile neppure con serverOnline=true
    let fetchCalled = false;
    const directPyodide = await compilePythonHybrid({
      mode: 'pyodide',
      filename: 'offline_game.py',
      code: 'print("browser")',
      serverOnline: true,
      c64libFiles: { '__init__.py': '__version__ = "0.5.0"', 'core/types.py': '# ok' },
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('non deve chiamare server');
      }) as typeof fetch,
    });
    assert.equal(fetchCalled, false);
    assert.equal(directPyodide.ok, true);
    assert.equal(directPyodide.engine, 'pyodide');
    assert.equal(postedPayloads.length, 2);
    assert.deepEqual(Object.keys(postedPayloads[1].c64libFiles as Record<string, string>), [
      '__init__.py',
      'core/types.py',
    ]);
  } finally {
    (globalThis as unknown as { Worker: typeof Worker | undefined }).Worker = prevWorker;
  }

  // compileWithPyodideWorker senza Worker globale deve restituire errore controllato
  if (typeof Worker === 'undefined') {
    const noWorker = await compileWithPyodideWorker({
      filename: 'test.py',
      code: 'print(1)',
      c64libFiles: {},
    });
    assert.equal(noWorker.ok, false);
    assert.equal(noWorker.engine, 'pyodide');
  }
});
