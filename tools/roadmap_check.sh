#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROADMAP_FILE="$ROOT_DIR/ROADMAP.md"

if [[ ! -f "$ROADMAP_FILE" ]]; then
  echo "ERROR: ROADMAP.md not found at $ROADMAP_FILE" >&2
  exit 1
fi

python3 - "$ROOT_DIR" "$ROADMAP_FILE" <<'PYEOF'
import os
import re
import sys

root_dir, roadmap_path = sys.argv[1], sys.argv[2]
with open(roadmap_path, encoding="utf-8") as f:
    lines = f.read().splitlines()

checked = 0
errors = []

for line_no, raw in enumerate(lines, 1):
    line = raw.strip()
    if not re.match(r"^\|\s*R\d+\.\d+\s*\|", line):
        continue
    cells = [c.strip() for c in line.strip("|").split("|")]
    if len(cells) < 5:
        errors.append(f"L{line_no} ({cells[0] if cells else '?'}): expected >= 5 columns, got {len(cells)}")
        continue

    item_id = cells[0]
    acceptance = cells[4]
    evidence = cells[5] if len(cells) >= 6 else ""

    is_done = bool(re.search(r"\(Completato\b", acceptance, re.I) or re.search(r"\(Completato\b", cells[1], re.I))
    if is_done:
        checked += 1
        if not evidence or evidence in ("-", "—", "TBD"):
            errors.append(f"L{line_no} ({item_id}): marked Completato but Evidenza column is empty")
            continue

        # Verify concrete backticked file/directory tokens that look like repo paths
        for token in re.findall(r"`([^`]+)`", evidence):
            t = token.strip()
            if not t or " " in t or "*" in t or "<" in t or t.startswith("http") or t.startswith("npm ") or t.startswith("make "):
                continue
            # Only verify path-like tokens with '/' or known top-level files
            if "/" in t or t.endswith((".md", ".ts", ".json", ".yml", ".tsv", ".sh", ".inc", ".asm", ".py")):
                candidate = t.rstrip("/")
                full = os.path.join(root_dir, candidate)
                if not os.path.exists(full):
                    errors.append(f"L{line_no} ({item_id}): referenced evidence path '{t}' does not exist")

if checked == 0:
    errors.append("No completed R* rows found in ROADMAP.md")

if errors:
    print("ROADMAP verification FAILED:", file=sys.stderr)
    for err in errors:
        print(f"  - {err}", file=sys.stderr)
    sys.exit(1)

print(f"ROADMAP check OK: {checked} completed items verified with concrete evidence.")
PYEOF
