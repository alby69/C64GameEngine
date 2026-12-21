#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"$ROOT_DIR/tools/gen_deps.sh"

python3 - "$ROOT_DIR" <<'PY'
import os
import re
import sys

root = sys.argv[1]
engine_dir = os.path.join(root, "engine")
tsv_path = os.path.join(engine_dir, "modules.tsv")
out_path = os.path.join(root, "docs", "api_reference.md")

modules = []
with open(tsv_path, "r", encoding="utf-8") as f:
    for line in f:
        s = line.strip()
        if not s or s.startswith("#"):
            continue
        parts = line.rstrip("\n").split("\t")
        if parts[0] == "module":
            continue
        modules.append({
            "id": parts[0],
            "flag": parts[1],
            "requires": parts[2],
            "zp": parts[3],
            "ram": parts[4],
            "desc": parts[5],
        })

def parse_routines(asm_path):
    if not os.path.exists(asm_path):
        return []
    routines = []
    cur = None
    with open(asm_path, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            m_name = re.match(r"^;;\s*@name\s+(.+)$", line)
            if m_name:
                if cur:
                    routines.append(cur)
                cur = {"name": m_name.group(1).strip(), "in": "—", "out": "—", "clob": "—"}
                continue
            if cur:
                m_in = re.match(r"^;;\s*@in\s+(.+)$", line)
                m_out = re.match(r"^;;\s*@out\s+(.+)$", line)
                m_clob = re.match(r"^;;\s*@clob\s+(.+)$", line)
                if m_in:
                    cur["in"] = m_in.group(1).strip()
                elif m_out:
                    cur["out"] = m_out.group(1).strip()
                elif m_clob:
                    cur["clob"] = m_clob.group(1).strip()
                elif not line.startswith(";;"):
                    routines.append(cur)
                    cur = None
        if cur:
            routines.append(cur)
    return routines

def parse_macros(inc_path):
    if not os.path.exists(inc_path):
        return []
    macros = []
    with open(inc_path, "r", encoding="utf-8") as f:
        for raw in f:
            m = re.match(r"^!macro\s+([A-Za-z0-9_]+)\s*(.*?)\s*\{", raw.strip())
            if m:
                macros.append((m.group(1), m.group(2).strip() or "—"))
    return macros

lines = [
    "# API Reference — C64 Game Engine",
    "",
    "> **Documento auto-generato da `tools/gen_docs.sh`** a partire da `engine/modules.tsv`, `engine/c64hw.inc`, `engine/macros.inc` e dagli header `;; @name / @in / @out / @clob` in `engine/*.asm`.",
    "",
    "```asm",
    "; Includere la libreria (una sola volta, all'inizio del file principale)",
    "!src \"engine.asm\"",
    "```",
    "",
    "---",
    "",
    "## Convenzioni ABI e Zero Page (v3)",
    "",
    "| Convenzione | Regola |",
    "|---|---|",
    "| Puntatori 16 bit su Zero Page | `ZP_PTR` (`$0F-$10`), `ZP_PTR2` (`$11-$12`, sorgente/argomento), `ZP_PTR3` (`$13-$14`, destinazione). Zero `ZP_SRC`/`ZP_DST`. |",
    "| Passaggio indirizzo 16 bit nei registri (ABI nuova) | `A` = byte basso (`<addr`), `X` = byte alto (`>addr`). Le routine storiche (`text_print`, `mus_init`, ecc.) mantengono la loro firma documentata per compatibilità binaria. |",
    "| Alias uniformi sprite (`spr_*`) | `spr_init`, `spr_alloc`, `spr_free`, `spr_move`, `spr_set_msb`, `spr_get_x`, `spr_enable`, `spr_disable`, `spr_hide_all`, `spr_set_color`, `spr_set_frame`, `spr_set_mcolor`, `spr_set_mcol_palette` puntano a zero byte di overhead alle rispettive `sprite_*`. |",
    "| Macro condivise (`engine/macros.inc`) | `+set_ptr addr, ZP_PTR2`, `+frame_loop label, update_fn, draw_fn`, `+set_raster_hook handler`. |",
    "| Arbitro IRQ raster (`engine/irq.asm`) | `ENGINE_USE_IRQ = 1` unifica `$0314/$0315` (`$03A8-$03AB`) tra `sprite_mux` e `raster_lanes`. |",
    "| Budget memoria Engine | Zero Page `$02-$1F` (`30 B`), RAM assoluta `$0300-$03AB`. I giochi usano liberamente `$20-$7F`. |",
    "",
    "---",
    "",
    "## c64hw.inc — Costanti hardware",
    "",
    "| Simbolo | Valore | Descrizione |",
    "|---|---|---|",
    "| `VIC_SPR0_X` … `VIC_SPR7_Y` | `$D000`–`$D00F` | Coordinate degli 8 sprite hardware |",
    "| `VIC_SPR_X_MSB` | `$D010` | 9° bit delle coordinate X |",
    "| `VIC_RASTER` | `$D012` | Linea di raster corrente |",
    "| `VIC_SPR_ENA` | `$D015` | Abilitazione degli sprite |",
    "| `VIC_SPR_COLL_S` / `_B` | `$D01E` / `$D01F` | Collisioni hardware |",
    "| `VIC_BORDER_COL`, `VIC_BG_COL0..3` | `$D020`–`$D024` | Colori bordo e sfondo |",
    "| `SID_V1_*` … `SID_V3_*` | `$D400`–`$D414` | Registri delle 3 voci SID |",
    "| `SID_VOL_CTRL` | `$D418` | Volume master e routing filtro |",
    "| `CIA1_PORT_A` / `CIA1_PORT_B` | `$DC00` / `$DC01` | Porte joystick e matrice tastiera |",
    "| `JOY_UP/DOWN/LEFT/RIGHT/FIRE` | `$01/$02/$04/$08/$10` | Maschere joystick (logica invertita) |",
    "| `ZP_PTR`, `ZP_PTR2`, `ZP_PTR3` | `$0F`, `$11`, `$13` | Puntatori 16 bit condivisi dell'engine |",
    "| `IRQ_CURRENT_LO` … `IRQ_NEXT_LINE` | `$03A8`–`$03AB` | Variabili arbitro IRQ unificato (`engine/irq.asm`) |",
    "",
]

macros = parse_macros(os.path.join(engine_dir, "macros.inc"))
if macros:
    lines.extend([
        "---",
        "",
        "## macros.inc — Macro condivise",
        "",
        "| Macro | Parametri | Uso |",
        "|---|---|---|",
    ])
    for name, params in macros:
        lines.append(f"| `+{name}` | `{params}` | Espansione inline ACME / assembler browser |")
    lines.append("")

for mod in modules:
    asm_file = f"{mod['id']}.asm"
    routines = parse_routines(os.path.join(engine_dir, asm_file))
    if not routines:
        continue
    flag_note = "sempre incluso" if mod["flag"] == "CORE" else f"`!ifdef {mod['flag']}`"
    lines.extend([
        "---",
        "",
        f"## {asm_file} ({flag_note})",
        "",
        f"{mod['desc']} — ZP: {mod['zp']} B · RAM: {mod['ram']} B.",
        "",
        "| Routine | Input (`@in`) | Output (`@out`) | Clobber (`@clob`) |",
        "|---|---|---|---|",
    ])
    for r in routines:
        lines.append(f"| `{r['name']}` | {r['in']} | {r['out']} | {r['clob']} |")
    lines.append("")

with open(out_path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines).rstrip() + "\n")

print(f"Generated {out_path} ({len(lines)} lines)")
PY
