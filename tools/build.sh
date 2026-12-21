#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

CMD="${1:-all}"

case "$CMD" in
  build)
    echo "=== Building C64 games with ACME ==="
    make test-all
    ;;
  dev)
    echo "=== Starting Vite dev server ==="
    npm run dev
    ;;
  docs)
    echo "=== Regenerating engine docs & dependency inc ==="
    ./tools/gen_docs.sh
    ;;
  check-roadmap)
    echo "=== Checking ROADMAP.md completed items ==="
    ./tools/roadmap_check.sh
    ;;
  check-generated)
    echo "=== Verifying generated files (engine_deps.inc, engineModules.ts, api_reference.md) ==="
    ./tools/gen_docs.sh
    git diff --exit-code engine/engine_deps.inc src/data/engineModules.ts docs/api_reference.md docs/modules.md || {
      echo "ERROR: Generated files are out of sync with engine/modules.tsv. Run ./tools/gen_docs.sh" >&2
      exit 1
    }
    echo "Generated files check OK."
    ;;
  test)
    echo "=== Running Vitest test suite ==="
    npm test
    ;;
  parity)
    echo "=== Verifying ACME browser assembler binary parity (R0.5) ==="
    npx tsx scripts/verify_acme_parity.ts
    ;;
  clean)
    make clean
    ;;
  *)
    echo "Usage: ./tools/build.sh [build|dev|docs|check-roadmap|check-generated|test|parity|clean]" >&2
    exit 1
    ;;
esac
