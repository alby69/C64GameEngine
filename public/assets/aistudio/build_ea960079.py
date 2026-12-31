#!/usr/bin/env python3
"""
Automated Build & Execution Script for Commodore 64 Pipeline
"""
import sys
import os
import subprocess

def run_build():
    print("==================================================")
    print("🕹️  C64 Multi-Target Automated Build Pipeline")
    print("==================================================")

    framework_script = "c64_framework-v9.py"
    if not os.path.exists(framework_script):
        print(f"❌ Errore: {framework_script} non trovato!")
        sys.exit(1)

    # 1. Esegui il framework Python
    print(f"⚙️  Avvio della build tramite {framework_script}...")
    res = subprocess.run([sys.executable, framework_script])
    if res.returncode != 0:
        print("❌ Errore durante l'esecuzione del framework Python.")
        sys.exit(res.returncode)

    # 2. Controlla disponibilità ACME
    acme_installed = subprocess.run(["which", "acme"], capture_output=True).returncode == 0
    if acme_installed:
        print("🔨 Esecuzione cross-compilazione ACME...")
        subprocess.run(["acme", "-f", "cbm", "-o", "game-v9-acme.prg", "game-v9-acme.asm"])
        print("✅ Binario ACME generato: game-v9-acme.prg")

    # 3. Controlla disponibilità Kick Assembler
    kick_installed = os.path.exists("KickAss.jar")
    if kick_installed:
        print("🔨 Esecuzione cross-compilazione Kick Assembler...")
        subprocess.run(["java", "-jar", "KickAss.jar", "game-v9-kickasm.asm"])
        print("✅ Binario Kick Assembler generato: game-v9-kickasm.prg")

    # 4. Opzione di esecuzione su VICE
    if "--run" in sys.argv or "-r" in sys.argv:
        vice_installed = subprocess.run(["which", "x64sc"], capture_output=True).returncode == 0
        if vice_installed:
            print("🕹️  Avvio emulatore VICE (x64sc)...")
            subprocess.Popen(["x64sc", "-autostart", "game-v9.prg"])
        else:
            print("⚠️  x64sc non installato o non presente nel PATH.")

    print("\n🎉 Pipeline di Build terminata con successo!")

if __name__ == "__main__":
    run_build()
