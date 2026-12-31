export type ArtifactKind = 'asm' | 'prg' | 'crt' | 'd64' | 'data';

export type PythonExecutionMode = 'auto' | 'server' | 'pyodide';

export type ActivePythonEngine = 'server' | 'pyodide';

export type PyodideLoadPhase = 'idle' | 'loading-pyodide' | 'mounting-lib' | 'running' | 'ready';

export interface CompiledArtifact {
  name: string;
  relativePath: string;
  kind: ArtifactKind;
  size: number;
  base64: string;
  text?: string;
}

export interface CompileResult {
  ok: boolean;
  filename: string;
  exitCode: number;
  timedOut?: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  artifacts: CompiledArtifact[];
  error?: string;
  engine?: ActivePythonEngine;
  runtimeVersion?: string;
}

export interface ServerHealthStatus {
  online: boolean;
  pythonVersion?: string;
  c64libVersion?: string;
}

let workerSingleton: Worker | null = null;
let requestSeq = 1;

export async function checkServerPythonHealth(
  fetchImpl: typeof fetch = fetch
): Promise<ServerHealthStatus> {
  try {
    const res = await fetchImpl('/api/health');
    if (!res.ok) return { online: false };
    const data = (await res.json()) as {
      ok?: boolean;
      pythonVersion?: string;
      c64libVersion?: string;
    };
    if (!data.ok) return { online: false };
    return {
      online: true,
      pythonVersion: data.pythonVersion,
      c64libVersion: data.c64libVersion,
    };
  } catch {
    return { online: false };
  }
}

export async function compileWithServer(params: {
  filename: string;
  code: string;
  fetchImpl?: typeof fetch;
}): Promise<CompileResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn('/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: params.filename,
      code: params.code,
    }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as CompileResult;
  return { ...data, engine: 'server' };
}

function resolveDefaultWorkerUrl(): string {
  const metaEnv = (import.meta as { env?: { BASE_URL?: string } }).env;
  const base = metaEnv?.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}pyodide-worker.mjs`;
}

function getPyodideWorker(workerUrl = resolveDefaultWorkerUrl()): Worker {
  if (!workerSingleton) {
    workerSingleton = new Worker(workerUrl, { type: 'module' });
  }
  return workerSingleton;
}

export async function compileWithPyodideWorker(params: {
  filename: string;
  code: string;
  c64libFiles: Record<string, string>;
  onPhase?: (phase: PyodideLoadPhase) => void;
  workerUrl?: string;
}): Promise<CompileResult> {
  if (typeof Worker === 'undefined') {
    return {
      ok: false,
      filename: params.filename,
      exitCode: -1,
      durationMs: 0,
      stdout: '',
      stderr: 'Web Worker non disponibile in questo ambiente.',
      artifacts: [],
      engine: 'pyodide',
    };
  }

  const worker = getPyodideWorker(params.workerUrl);
  const id = requestSeq++;

  return new Promise<CompileResult>((resolve) => {
    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data as {
        id?: number;
        type?: string;
        phase?: PyodideLoadPhase;
        result?: CompileResult;
      };
      if (!msg || msg.id !== id) return;
      if (msg.type === 'status' && msg.phase) {
        params.onPhase?.(msg.phase);
        return;
      }
      if (msg.type === 'result' && msg.result) {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        params.onPhase?.('ready');
        resolve({ ...msg.result, engine: 'pyodide' });
      }
    };

    const onError = (err: ErrorEvent) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      params.onPhase?.('idle');
      resolve({
        ok: false,
        filename: params.filename,
        exitCode: -1,
        durationMs: 0,
        stdout: '',
        stderr: `Errore Web Worker Pyodide: ${err.message || 'caricamento fallito'}`,
        artifacts: [],
        engine: 'pyodide',
      });
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({
      id,
      type: 'compile',
      c64libFiles: params.c64libFiles,
      filename: params.filename,
      code: params.code,
    });
  });
}

/**
 * Orchestratore ibrido (ADR 0001):
 * - 'server': forza /api/compile (Python 3 nativo / Docker)
 * - 'pyodide': forza esecuzione client-side WASM (zero backend)
 * - 'auto': usa /api/compile se disponibile, con fallback automatico verso Pyodide WASM in build statiche
 */
export async function compilePythonHybrid(params: {
  mode: PythonExecutionMode;
  filename: string;
  code: string;
  serverOnline: boolean;
  c64libFiles: Record<string, string>;
  onPhase?: (phase: PyodideLoadPhase) => void;
  onServerFallback?: () => void;
  fetchImpl?: typeof fetch;
}): Promise<CompileResult> {
  const cleanName = params.filename.endsWith('.py') ? params.filename : `${params.filename}.py`;

  if (params.mode === 'server') {
    try {
      return await compileWithServer({
        filename: cleanName,
        code: params.code,
        fetchImpl: params.fetchImpl,
      });
    } catch {
      return {
        ok: false,
        filename: cleanName,
        exitCode: -1,
        durationMs: 0,
        stdout: '',
        stderr:
          'Endpoint /api/compile non raggiungibile in modalita Server. Passa a "Auto (Ibrido)" o "Pyodide Browser".',
        artifacts: [],
        engine: 'server',
      };
    }
  }

  if (params.mode === 'auto' && params.serverOnline) {
    try {
      return await compileWithServer({
        filename: cleanName,
        code: params.code,
        fetchImpl: params.fetchImpl,
      });
    } catch {
      params.onServerFallback?.();
    }
  }

  return compileWithPyodideWorker({
    filename: cleanName,
    code: params.code,
    c64libFiles: params.c64libFiles,
    onPhase: params.onPhase,
  });
}
