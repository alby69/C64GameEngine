// Web Worker ES Module per eseguire c64lib (Python 3) interamente nel browser via Pyodide WASM.
// Protocollo messaggi:
//   IN:  { id, type: 'compile', pyodideUrl?, c64libFiles, filename, code, extraFiles? }
//   OUT: { id, type: 'status', phase: 'loading-pyodide' | 'mounting-lib' | 'running' }
//        { id, type: 'result', result: { ok, filename, exitCode, durationMs, stdout, stderr, artifacts, engine: 'pyodide', runtimeVersion } }

const DEFAULT_PYODIDE_INDEX = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';
const ARTIFACT_EXT_MAP = {
  '.asm': 'asm',
  '.s': 'asm',
  '.prg': 'prg',
  '.crt': 'crt',
  '.d64': 'd64',
  '.bin': 'data',
  '.rle': 'data',
  '.map': 'data',
};

let pyodidePromise = null;
let mountedLibSignature = '';

function uint8ToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function classifyArtifact(name) {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = name.slice(dot).toLowerCase();
  return ARTIFACT_EXT_MAP[ext] ?? null;
}

function ensureDir(FS, dirPath) {
  const parts = dirPath.split('/').filter(Boolean);
  let cur = '';
  for (const part of parts) {
    cur += '/' + part;
    try {
      const st = FS.analyzePath(cur);
      if (!st.exists) FS.mkdir(cur);
    } catch {
      try {
        FS.mkdir(cur);
      } catch {
        // Ignora se gia esistente
      }
    }
  }
}

function removeRecursive(FS, targetPath) {
  let info;
  try {
    info = FS.analyzePath(targetPath);
  } catch {
    return;
  }
  if (!info.exists) return;
  if (FS.isDir(info.object.mode)) {
    for (const entry of FS.readdir(targetPath)) {
      if (entry === '.' || entry === '..') continue;
      removeRecursive(FS, `${targetPath}/${entry}`);
    }
    try {
      FS.rmdir(targetPath);
    } catch {
      // Directory root protetta
    }
  } else {
    try {
      FS.unlink(targetPath);
    } catch {
      // Ignora errori unlink
    }
  }
}

async function loadPyodideInstance(indexUrl, id) {
  if (!pyodidePromise) {
    postMessage({ id, type: 'status', phase: 'loading-pyodide' });
    const base = indexUrl.endsWith('/') ? indexUrl : `${indexUrl}/`;
    pyodidePromise = import(`${base}pyodide.mjs`).then((mod) =>
      mod.loadPyodide({ indexURL: base })
    );
  }
  return pyodidePromise;
}

function mountC64Lib(pyodide, c64libFiles, id) {
  const keys = Object.keys(c64libFiles).sort();
  const sig = `${keys.length}:${keys[0] ?? ''}:${keys[keys.length - 1] ?? ''}`;
  if (sig === mountedLibSignature) return;

  postMessage({ id, type: 'status', phase: 'mounting-lib' });
  const { FS } = pyodide;
  removeRecursive(FS, '/work/src');
  ensureDir(FS, '/work/src');

  for (const relPath of keys) {
    const cleanRel = relPath.replace(/^\/+/, '');
    const fullPath = `/work/src/${cleanRel}`;
    const lastSlash = fullPath.lastIndexOf('/');
    if (lastSlash > 0) {
      ensureDir(FS, fullPath.slice(0, lastSlash));
    }
    FS.writeFile(fullPath, c64libFiles[relPath], { encoding: 'utf8' });
  }
  mountedLibSignature = sig;
}

function collectArtifacts(FS, workDir) {
  const results = [];
  const locations = [
    { dir: `${workDir}/dist`, prefix: 'dist/' },
    { dir: workDir, prefix: '' },
  ];

  for (const { dir, prefix } of locations) {
    let entries = [];
    try {
      entries = FS.readdir(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (name === '.' || name === '..') continue;
      const fullPath = `${dir}/${name}`;
      let info;
      try {
        info = FS.analyzePath(fullPath);
      } catch {
        continue;
      }
      if (!info.exists || FS.isDir(info.object.mode)) continue;
      const kind = classifyArtifact(name);
      if (!kind) continue;

      const bytes = FS.readFile(fullPath, { encoding: 'binary' });
      const item = {
        name,
        relativePath: `${prefix}${name}`,
        kind,
        size: bytes.length,
        base64: uint8ToBase64(bytes),
      };
      if (kind === 'asm') {
        item.text = new TextDecoder('utf-8').decode(bytes);
      }
      results.push(item);
    }
  }

  const order = { prg: 0, asm: 1, crt: 2, d64: 3, data: 4 };
  results.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  return results;
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'compile') return;

  const { id, pyodideUrl = DEFAULT_PYODIDE_INDEX, c64libFiles = {}, filename = 'main.py', code = '', extraFiles = [] } = msg;
  const start = performance.now();
  const stdoutChunks = [];
  const stderrChunks = [];

  try {
    const pyodide = await loadPyodideInstance(pyodideUrl, id);
    mountC64Lib(pyodide, c64libFiles, id);

    const { FS } = pyodide;
    const workDir = '/work/run';
    removeRecursive(FS, workDir);
    ensureDir(FS, `${workDir}/dist`);

    const safeScriptName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_') || 'main.py';
    const scriptPath = `${workDir}/${safeScriptName.endsWith('.py') ? safeScriptName : `${safeScriptName}.py`}`;
    FS.writeFile(scriptPath, code, { encoding: 'utf8' });

    if (Array.isArray(extraFiles)) {
      for (const extra of extraFiles) {
        if (!extra?.name || typeof extra.content !== 'string') continue;
        const safeName = extra.name.replace(/[^a-zA-Z0-9_.-]/g, '_');
        FS.writeFile(`${workDir}/${safeName}`, extra.content, { encoding: 'utf8' });
      }
    }

    pyodide.setStdout({
      batched: (line) => stdoutChunks.push(line),
    });
    pyodide.setStderr({
      batched: (line) => stderrChunks.push(line),
    });

    postMessage({ id, type: 'status', phase: 'running' });

    let exitCode = 0;
    try {
      await pyodide.runPythonAsync(`
import os, sys, runpy
if "/work/src" not in sys.path:
    sys.path.insert(0, "/work/src")
os.chdir("${workDir}")
try:
    runpy.run_path("${scriptPath}", run_name="__main__")
except SystemExit as _e:
    code = _e.code if isinstance(_e.code, int) else (0 if _e.code is None else 1)
    if code != 0:
        raise
`);
    } catch (pyErr) {
      exitCode = 1;
      stderrChunks.push(pyErr instanceof Error ? pyErr.message : String(pyErr));
    }

    const artifacts = collectArtifacts(FS, workDir);
    const durationMs = Math.round(performance.now() - start);
    const pyVer = pyodide.version ? `Pyodide ${pyodide.version}` : 'Pyodide WASM';

    postMessage({
      id,
      type: 'result',
      result: {
        ok: exitCode === 0,
        filename: safeScriptName,
        exitCode,
        durationMs,
        stdout: stdoutChunks.join('\n'),
        stderr: stderrChunks.join('\n'),
        artifacts,
        engine: 'pyodide',
        runtimeVersion: `${pyVer} · c64lib in-browser`,
      },
    });
  } catch (fatalErr) {
    const durationMs = Math.round(performance.now() - start);
    postMessage({
      id,
      type: 'result',
      result: {
        ok: false,
        filename,
        exitCode: -1,
        durationMs,
        stdout: stdoutChunks.join('\n'),
        stderr:
          fatalErr instanceof Error
            ? `Errore worker Pyodide: ${fatalErr.message}`
            : 'Errore sconosciuto worker Pyodide.',
        artifacts: [],
        engine: 'pyodide',
      },
    });
  }
};
