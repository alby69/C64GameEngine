#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TSV="$ROOT_DIR/engine/modules.tsv"
DEPS_INC="$ROOT_DIR/engine/engine_deps.inc"
TS_OUT="$ROOT_DIR/src/data/engineModules.ts"
DOC_OUT="$ROOT_DIR/docs/modules.md"

if [[ ! -f "$TSV" ]]; then
  echo "ERROR: missing $TSV" >&2
  exit 1
fi

awk -F'\t' -v deps_out="$DEPS_INC" -v ts_out="$TS_OUT" -v doc_out="$DOC_OUT" '
BEGIN {
  count = 0
}
/^#/ || /^[[:space:]]*$/ { next }
$1 == "module" { next }
{
  count++
  mod[count]  = $1
  flag[count] = $2
  req[count]  = $3
  zp[count]   = $4
  ram[count]  = $5
  desc[count] = $6
}
END {
  # 1. engine/engine_deps.inc
  print "; =============================================================================" > deps_out
  print "; C64 GAME ENGINE - engine_deps.inc (AUTO-GENERATO da tools/gen_deps.sh)" > deps_out
  print "; Fonte unica: engine/modules.tsv - NON modificare manualmente." > deps_out
  print "; =============================================================================" > deps_out
  print "" > deps_out
  for (i = 1; i <= count; i++) {
    if (flag[i] == "CORE" || req[i] == "-") continue
    n = split(req[i], rlist, ",")
    print "!ifdef " flag[i] " {" > deps_out
    for (j = 1; j <= n; j++) {
      r = rlist[j]
      gsub(/^[[:space:]]+|[[:space:]]+$/, "", r)
      if (r == "" || r == "-") continue
      print "    !ifndef " r " {" > deps_out
      print "        !error \"engine_deps: " flag[i] " richiede " r "\"" > deps_out
      print "    }" > deps_out
    }
    print "}" > deps_out
    print "" > deps_out
  }
  close(deps_out)

  # 2. src/data/engineModules.ts
  print "// AUTO-GENERATO da tools/gen_deps.sh — fonte unica: engine/modules.tsv" > ts_out
  print "// Non modificare manualmente; esegui ./tools/gen_deps.sh dopo ogni modifica." > ts_out
  print "" > ts_out
  print "export interface EngineModuleSpec {" > ts_out
  print "  id: string;" > ts_out
  print "  fileName: string;" > ts_out
  print "  flag: string;" > ts_out
  print "  isCore: boolean;" > ts_out
  print "  requiresFlags: string[];" > ts_out
  print "  zpBytes: number;" > ts_out
  print "  ramBytes: number;" > ts_out
  print "  description: string;" > ts_out
  print "}" > ts_out
  print "" > ts_out
  print "export const ENGINE_MODULES: EngineModuleSpec[] = [" > ts_out
  for (i = 1; i <= count; i++) {
    ext = (mod[i] == "macros" || mod[i] == "engine_api" || mod[i] == "c64assert") ? ".inc" : ".asm"
    is_core = (flag[i] == "CORE") ? "true" : "false"
    req_js = ""
    if (req[i] != "-") {
      n = split(req[i], rlist, ",")
      for (j = 1; j <= n; j++) {
        r = rlist[j]
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", r)
        if (r != "") {
          if (req_js != "") req_js = req_js ", "
          req_js = req_js "\x27" r "\x27"
        }
      }
    }
    d = desc[i]
    gsub(/\\/, "\\\\", d)
    gsub(/\x27/, "\\\x27", d)
    print "  {" > ts_out
    print "    id: \x27" mod[i] "\x27," > ts_out
    print "    fileName: \x27" mod[i] ext "\x27," > ts_out
    print "    flag: \x27" flag[i] "\x27," > ts_out
    print "    isCore: " is_core "," > ts_out
    print "    requiresFlags: [" req_js "]," > ts_out
    print "    zpBytes: " zp[i] "," > ts_out
    print "    ramBytes: " ram[i] "," > ts_out
    print "    description: \x27" d "\x27," > ts_out
    print "  }," > ts_out
  }
  print "];" > ts_out
  print "" > ts_out
  print "export const ENGINE_MODULES_BY_FLAG: Record<string, EngineModuleSpec> = Object.fromEntries(" > ts_out
  print "  ENGINE_MODULES.filter((m) => !m.isCore).map((m) => [m.flag, m])" > ts_out
  print ");" > ts_out
  print "" > ts_out
  print "export function validateEngineModuleFlags(enabledFlags: Iterable<string>): string[] {" > ts_out
  print "  const enabled = new Set(enabledFlags);" > ts_out
  print "  const errors: string[] = [];" > ts_out
  print "  for (const mod of ENGINE_MODULES) {" > ts_out
  print "    if (mod.isCore || !enabled.has(mod.flag)) continue;" > ts_out
  print "    for (const reqFlag of mod.requiresFlags) {" > ts_out
  print "      if (!enabled.has(reqFlag)) {" > ts_out
  print "        errors.push(`${mod.flag} richiede ${reqFlag}`);" > ts_out
  print "      }" > ts_out
  print "    }" > ts_out
  print "  }" > ts_out
  print "  return errors;" > ts_out
  print "}" > ts_out
  close(ts_out)

  # 3. docs/modules.md
  print "# Catalogo Moduli Engine" > doc_out
  print "" > doc_out
  print "> Documento auto-generato da `tools/gen_deps.sh` a partire da `engine/modules.tsv`." > doc_out
  print "" > doc_out
  print "| Modulo | Flag opt-in | Dipendenze | ZP (B) | RAM (B) | Descrizione |" > doc_out
  print "|---|---|---|---:|---:|---|" > doc_out
  for (i = 1; i <= count; i++) {
    f = (flag[i] == "CORE") ? "*(sempre incluso)*" : "`" flag[i] "`"
    r = (req[i] == "-") ? "—" : "`" req[i] "`"
    print "| `" mod[i] "` | " f " | " r " | " zp[i] " | " ram[i] " | " desc[i] " |" > doc_out
  }
  close(doc_out)
}
' "$TSV"

echo "Generated engine_deps.inc, src/data/engineModules.ts, docs/modules.md from engine/modules.tsv"
