#!/usr/bin/env python3
"""
C64 Game Engine - Game Generator Wizard (tools/wizard.py)
Genera la struttura standard di un nuovo gioco in games/<slug>/ con manifest
project.json (Schema v2), prefisso ACME privo di collisioni, allocazione Zero Page ($20-$7F)
e hook isolati ; @custom-begin / ; @custom-end compatibili con legoCodegen.ts.
"""
import argparse
import glob
import json
import os
import re


def sanitize_slug(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")
    return cleaned or "nuovo-gioco"


def collect_existing_prefixes(games_root: str = "games") -> set[str]:
    used: set[str] = set()
    if not os.path.isdir(games_root):
        return used
    for entry in os.listdir(games_root):
        gdir = os.path.join(games_root, entry)
        if not os.path.isdir(gdir):
            continue
        for path in glob.glob(os.path.join(gdir, "*_main.asm")):
            base = os.path.basename(path)
            pref = base[:-len("_main.asm")].lower()
            if pref:
                used.add(pref)
    return used


def derive_unique_prefix(slug: str, games_root: str = "games", extra_used: set[str] | None = None) -> str:
    """Deriva un prefisso ACME breve (2-5 caratteri alfanumerici) garantito univoco."""
    used = collect_existing_prefixes(games_root)
    if extra_used:
        used |= {p.lower() for p in extra_used}

    parts = [re.sub(r"[^a-z0-9]", "", p.lower()) for p in re.split(r"[-_]+", slug) if p]
    parts = [p for p in parts if p]
    joined = "".join(parts) or "gm"

    candidates: list[str] = []
    if len(parts) >= 2:
        initials = "".join(p[0] for p in parts)[:4]
        if len(initials) >= 2:
            candidates.append(initials)
    if len(joined) >= 2:
        candidates.append(joined[:3])
        candidates.append(joined[:2])
        candidates.append(joined[:4])
        candidates.append(joined[:5])

    base = (candidates[0] if candidates else joined[:3]).ljust(2, "x")[:4]
    for cand in candidates:
        if len(cand) >= 2 and cand not in used:
            return cand

    for n in range(2, 100):
        suff = f"{base[:3]}{n}"[:5]
        if suff not in used:
            return suff
    return base


def default_sprite_asm(prefix: str) -> str:
    sprite_rows = [
        "....##....",
        "...####...",
        "...####...",
        "..######..",
        ".########.",
        "##########",
        "###.##.###",
        "##..##..##",
        "....##....",
    ]
    grid = [[0] * 24 for _ in range(21)]
    for dy, row in enumerate(sprite_rows):
        for dx, ch in enumerate(row):
            if ch == "#":
                grid[6 + dy][7 + dx] = 1

    lines = [
        "; =============================================================================",
        f"; {prefix}_sprites.asm - Dati sprite hires 24x21 ($2000, blocco $80)",
        "; =============================================================================",
        "* = $2000",
        "",
        f"{prefix}_spr_0:",
    ]
    for y in range(21):
        b0 = sum((1 << (7 - x)) for x in range(8) if grid[y][x])
        b1 = sum((1 << (7 - x)) for x in range(8) if grid[y][8 + x])
        b2 = sum((1 << (7 - x)) for x in range(8) if grid[y][16 + x])
        lines.append(f"    !byte ${b0:02X}, ${b1:02X}, ${b2:02X}")
    lines.append("    !byte $00")
    return "\n".join(lines) + "\n"


def create_game(raw_slug: str, title: str | None = None, template_id: str = "minimal-arcade", games_root: str = "games"):
    slug = sanitize_slug(raw_slug)
    prefix = derive_unique_prefix(slug, games_root=games_root)
    p = prefix.lower()
    P = prefix.upper()
    game_title = (title or slug.replace("-", " ").title()).strip()
    game_dir = os.path.join(games_root, slug)
    os.makedirs(game_dir, exist_ok=True)

    family = "shooter" if template_id == "space-shooter" else "arcade"
    manifest = {
        "schemaVersion": 2,
        "projectName": game_title,
        "slug": slug,
        "prefix": p,
        "description": f"Progetto {game_title} generato da C64GameEngine Wizard.",
        "templateId": template_id,
        "profile": {
            "family": family,
            "subtype": "standard",
            "scroll": "none",
            "colorMode": "hires",
            "players": 1,
        },
        "screen": {
            "borderColor": 6,
            "bgColor": 0,
            "textColor": 14,
            "titleLine1": game_title.upper()[:32],
            "titleLine2": "PREMI SPAZIO O FIRE PER INIZIARE",
        },
        "components": [
            {
                "id": "ply_1",
                "type": "PlayerEntity",
                "label": "Giocatore Principale",
                "x": 156,
                "y": 140,
                "color": 13,
                "spriteSlot": 0,
                "params": {"speed": 3, "inputMapping": "JOY_ANY", "movementAxis": "4way"},
            },
            {
                "id": "hud_1",
                "type": "ScoreHUD",
                "label": "HUD Base",
                "x": 32,
                "y": 52,
                "color": 1,
                "spriteSlot": 0,
                "params": {"hudRow": 1, "initialLives": 3},
            },
        ],
        "rules": [
            {
                "id": "r_fire_sfx",
                "enabled": True,
                "label": "Fuoco -> Suono Blip SID",
                "trigger": "on_fire",
                "actions": [{"type": "play_sfx", "sfxKind": "blip"}],
            }
        ],
        "progression": {"lives": 3, "levels": 1},
        "assets": [],
        "levels": [],
        "audio": [],
        "credits": [],
    }

    config_content = f"""; =============================================================================
; {game_title.upper()} - {p}_config.inc
; =============================================================================
; Zero Page riservata ai giochi: $20-$7F (l'engine usa $02-$1F).
; =============================================================================

{P}_BORDER_COLOR    = COLOR_LIGHTBLUE
{P}_BG_COLOR        = COLOR_BLACK
{P}_TEXT_COLOR      = COLOR_LIGHTBLUE

{P}_STATE_TITLE     = 0
{P}_STATE_PLAYING   = 1
{P}_PLY_START_X     = 156
{P}_PLY_START_Y     = 140
{P}_PLY_SPEED       = 3
{P}_PLY_COLOR       = COLOR_LIGHTGREEN
{P}_PLY_BLOCK       = $80

{P}_STATE           = $20
{P}_FRAME           = $21
{P}_PLY_X           = $22
{P}_PLY_Y           = $23
{P}_PLY_SLOT        = $24
{P}_SCORE_LO        = $25
{P}_SCORE_HI        = $26
{P}_LIVES           = $27
"""

    line1 = game_title.lower()[:32].replace('"', "'")
    line2 = "premi spazio o fire per iniziare"
    main_content = f"""; =============================================================================
; {game_title.upper()} - {p}_main.asm
; =============================================================================
; Compilazione:
;   acme -f cbm -o games/{slug}/{slug.replace('-', '_')}.prg -I engine -I games/{slug} games/{slug}/{p}_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp {p}_entry

* = $0813
!src "engine.asm"
!src "{p}_config.inc"

* = $2000
!src "{p}_sprites.asm"

* = $2400
{p}_entry:
    sei
    cld
    jsr {p}_init
    cli

{p}_main_loop:
    jsr vic_wait_raster
    jsr {p}_update
    jmp {p}_main_loop

{p}_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init
    lda #{P}_BORDER_COLOR
    jsr vic_set_border
    lda #{P}_BG_COLOR
    jsr vic_set_bg
    lda #{P}_STATE_TITLE
    sta {P}_STATE
    jsr {p}_draw_title
; @custom-begin init
; @custom-end init
    rts

{p}_draw_title:
    jsr vic_clear_screen
    lda #{P}_TEXT_COLOR
    jsr text_set_color
    lda #8
    ldx #4
    jsr text_gotoxy
    lda #>{p}_str_title
    ldx #<{p}_str_title
    jsr text_print
    lda #12
    ldx #4
    jsr text_gotoxy
    lda #>{p}_str_hint
    ldx #<{p}_str_hint
    jsr text_print
    rts

{p}_start_game:
    jsr vic_clear_screen
    jsr sprite_init
    lda #$00
    sta {P}_SCORE_LO
    sta {P}_SCORE_HI
    lda #$03
    sta {P}_LIVES
    lda #{P}_PLY_START_X
    sta {P}_PLY_X
    lda #{P}_PLY_START_Y
    sta {P}_PLY_Y
    jsr sprite_alloc
    sta {P}_PLY_SLOT
    ldx #{P}_PLY_BLOCK
    jsr sprite_set_frame
    lda {P}_PLY_SLOT
    ldx #{P}_PLY_COLOR
    jsr sprite_set_color
    lda {P}_PLY_SLOT
    ldx {P}_PLY_X
    ldy {P}_PLY_Y
    jsr sprite_move
    lda {P}_PLY_SLOT
    jsr sprite_enable
    lda #{P}_STATE_PLAYING
    sta {P}_STATE
    rts

{p}_update:
    inc {P}_FRAME
    jsr input_read_joy_any
    jsr input_read_kbd
    lda {P}_STATE
    cmp #{P}_STATE_PLAYING
    beq .{p}_play
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .{p}_go
    lda INPUT_KEY
    cmp #$20
    bne .{p}_done
.{p}_go:
    jsr {p}_start_game
.{p}_done:
    rts
.{p}_play:
    lda #JOY_LEFT
    jsr input_is_pressed
    beq .{p}_chk_r
    lda {P}_PLY_X
    cmp #28
    bcc .{p}_chk_r
    sec
    sbc #{P}_PLY_SPEED
    sta {P}_PLY_X
.{p}_chk_r:
    lda #JOY_RIGHT
    jsr input_is_pressed
    beq .{p}_sync
    lda {P}_PLY_X
    cmp #230
    bcs .{p}_sync
    clc
    adc #{P}_PLY_SPEED
    sta {P}_PLY_X
.{p}_sync:
    lda {P}_PLY_SLOT
    ldx {P}_PLY_X
    ldy {P}_PLY_Y
    jsr sprite_move
; @custom-begin update_frame
; @custom-end update_frame
    jsr sid_tick
    rts

; @custom-begin subroutines
; @custom-end subroutines

{p}_str_title:
    !scr "{line1}", 0
{p}_str_hint:
    !scr "{line2}", 0
"""

    with open(os.path.join(game_dir, "project.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
    with open(os.path.join(game_dir, f"{p}_config.inc"), "w", encoding="utf-8") as f:
        f.write(config_content)
    with open(os.path.join(game_dir, f"{p}_main.asm"), "w", encoding="utf-8") as f:
        f.write(main_content)
    with open(os.path.join(game_dir, f"{p}_sprites.asm"), "w", encoding="utf-8") as f:
        f.write(default_sprite_asm(p))

    print(f"[WIZARD] Gioco '{slug}' (prefisso '{p}') generato in {game_dir}/")


def main():
    parser = argparse.ArgumentParser(description="C64 Game Engine Wizard")
    subparsers = parser.add_subparsers(dest="command")
    create_parser = subparsers.add_parser("create", help="Crea un nuovo gioco")
    create_parser.add_argument("slug", help="Nome/slug del gioco (es. alien-shooter)")
    create_parser.add_argument("--title", default=None, help="Titolo visualizzato del gioco")
    create_parser.add_argument("--template", default="minimal-arcade", help="Template iniziale")

    args = parser.parse_args()
    if args.command == "create":
        create_game(args.slug, title=args.title, template_id=args.template)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
