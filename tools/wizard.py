#!/usr/bin/env python3
"""
C64 Game Engine - Game Generator Wizard (tools/wizard.py)
Genera la struttura standard di un nuovo gioco nella cartella games/<slug>/
rispettando le convenzioni di prefisso, Zero Page ($20-$7F) e commenti rigorosi.
"""
import os
import sys
import argparse

def create_game(slug):
    prefix = slug[:3].lower().replace("-", "_")
    game_dir = os.path.join("games", slug)
    os.makedirs(game_dir, exist_ok=True)

    config_path = os.path.join(game_dir, f"{prefix}_config.inc")
    main_path = os.path.join(game_dir, f"{prefix}_main.asm")
    player_path = os.path.join(game_dir, f"{prefix}_player.asm")
    hud_path = os.path.join(game_dir, f"{prefix}_hud.asm")
    sprites_path = os.path.join(game_dir, f"{prefix}_sprites.asm")

    config_content = f"""; =============================================================================
; File: {prefix}_config.inc
; Descrizione: Configurazione e Zero Page del gioco {slug}
; Regola Zero Page: Usare solo l'intervallo $20-$7F per evitare conflitti con l'engine.
; =============================================================================

{prefix.upper()}_ZP_PLAYER_X   = $20
{prefix.upper()}_ZP_PLAYER_Y   = $21
{prefix.upper()}_ZP_STATE      = $22

STATE_TITLE      = 0
STATE_PLAYING    = 1
"""

    main_content = f"""; =============================================================================
; File: {prefix}_main.asm
; Descrizione: Entry point principale del gioco {slug}
; =============================================================================
* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp {prefix}_entry

* = $0813
!src "engine.asm"
!src "{prefix}_config.inc"

* = $2000
!src "{prefix}_sprites.asm"

* = $2400
{prefix}_entry:
    sei
    cld
    jsr {prefix}_init
    cli

{prefix}_main_loop:
    jsr vic_wait_raster
    jsr {prefix}_update
    jmp {prefix}_main_loop

{prefix}_init:
    jsr vic_init
    jsr sid_init
    jsr sprite_init
    jsr input_init
    jsr text_init
    rts

{prefix}_update:
    rts
"""

    with open(config_path, "w", encoding="utf-8") as f:
        f.write(config_content)
    with open(main_path, "w", encoding="utf-8") as f:
        f.write(main_content)
    with open(player_path, "w", encoding="utf-8") as f:
        f.write("; Player logic module\n")
    with open(hud_path, "w", encoding="utf-8") as f:
        f.write("; HUD rendering module\n")
    with open(sprites_path, "w", encoding="utf-8") as f:
        f.write("; 24x21 sprite bitmaps\n")

    print(f"[WIZARD] Gioco '{slug}' generato con successo in {game_dir}/")

def main():
    parser = argparse.ArgumentParser(description="C64 Game Engine Wizard")
    subparsers = parser.add_subparsers(dest="command")
    create_parser = subparsers.add_parser("create", help="Crea un nuovo gioco")
    create_parser.add_argument("slug", help="Nome/slug del gioco (es. alien_shooter)")

    args = parser.parse_args()
    if args.command == "create":
        create_game(args.slug)
    else:
        parser.print_help()

if __name__ == "__main__":
    main()
