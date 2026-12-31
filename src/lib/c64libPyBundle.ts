// Carica dinamicamente via Vite tutti i 29 moduli Python sotto src/c64lib/
// per montarli direttamente nel filesystem virtuale di Pyodide nel browser.

const rawPyModules = import.meta.glob<string>('../c64lib/**/*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function getC64LibPythonSources(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [vitePath, content] of Object.entries(rawPyModules)) {
    // '../c64lib/core/assembler.py' -> 'c64lib/core/assembler.py'
    const normalized = vitePath.replace(/^\.\.\//, '');
    files[normalized] = content;
  }
  return files;
}
