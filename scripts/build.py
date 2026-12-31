#!/usr/bin/env python3
"""Pipeline automatizzata di build multi-target per c64lib."""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def run_build(launch_vice: bool = False) -> None:
    print("==================================================")
    print("c64lib Multi-Target Automated Build Pipeline")
    print("==================================================")

    demo_script = ROOT / "examples" / "04_full_game_v32.py"
    if not demo_script.exists():
        print(f"Errore: script non trovato: {demo_script}")
        sys.exit(1)

    res = subprocess.run([sys.executable, str(demo_script)], cwd=str(ROOT))
    if res.returncode != 0:
        sys.exit(res.returncode)

    acme_asm = DIST / "game-v32-acme.asm"
    if shutil.which("acme") and acme_asm.exists():
        print("Cross-compilazione ACME...")
        subprocess.run(["acme", "-f", "cbm", "-o", str(DIST / "game-v32-acme.prg"), str(acme_asm)])

    kick_asm = DIST / "game-v32-kickasm.asm"
    kick_jar = ROOT / "KickAss.jar"
    if kick_jar.exists() and kick_asm.exists():
        print("Cross-compilazione Kick Assembler...")
        subprocess.run(["java", "-jar", str(kick_jar), str(kick_asm)])

    if launch_vice:
        prg_path = DIST / "game-v32.prg"
        if shutil.which("x64sc") and prg_path.exists():
            print("Avvio emulatore VICE (x64sc)...")
            subprocess.Popen(["x64sc", "-autostart", str(prg_path)])
        else:
            print("Avviso: x64sc non trovato nel PATH oppure PRG assente.")

    print("Build terminata con successo.")


if __name__ == "__main__":
    run_build(launch_vice="--run" in sys.argv or "-r" in sys.argv)
