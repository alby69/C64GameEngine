import { C64_PALETTE, GameProject } from '../../core/c64Types';
import { LegoProjectManifest } from '../../data/legoRegistry';
import { parseSpritesFromAsm, spriteGridToAcmeAsm } from '../c64Utils';
import {
  createPresetSpriteGrid,
  extractCustomHooks,
  PresetSpriteKind,
  renderCustomHook,
} from './codegenHelpers';

/**
 * R6.2–R6.9 — Generatore dedicato alle 8 famiglie avanzate:
 * Breakout, Puzzle, Scrolling Shooter, Maze Collector, Scrolling Platformer,
 * Top-Down Racing, Top-Down Adventure, Sports/Combat.
 * Tutte usano moduli reali di engine.asm, Screen RAM ($0400/$D800), VIC-II e audio SID.
 */
export function generateExtendedFamilyProject(
  manifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const existingMain = existingProject?.files.find((f) => f.name.endsWith('_main.asm'));
  const preservedHooks = existingMain ? extractCustomHooks(existingMain.content) : {};

  const slug =
    manifest.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '') || 'c64-game';
  const p = manifest.prefix.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'gm';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const tpl = manifest.templateId;
  const borderConst = C64_PALETTE[manifest.screen.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[manifest.screen.bgColor]?.constant ?? 'COLOR_BLACK';
  const textConst = C64_PALETTE[manifest.screen.textColor]?.constant ?? 'COLOR_WHITE';

  const ply = manifest.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer');
  const enemy = manifest.components.find((c) => c.type === 'SwarmSpawner' || c.type === 'TrafficPool' || c.type === 'CpuPaddle');
  const ball = manifest.components.find((c) => c.type === 'BallEntity');
  const hud = manifest.components.find((c) => c.type === 'ScoreHUD');

  const plyX = Math.max(24, Math.min(312, Math.round(ply?.x ?? 152)));
  const plyY = Math.max(54, Math.min(220, Math.round(ply?.y ?? 180)));
  const plySpeed = Math.max(1, Math.min(6, Math.round(ply?.params.speed ?? 3)));
  const plyColor = C64_PALETTE[ply?.color ?? 13]?.constant ?? 'COLOR_LIGHTGREEN';
  const enmX = Math.max(32, Math.min(296, Math.round(enemy?.x ?? 220)));
  const enmY = Math.max(72, Math.min(200, Math.round(enemy?.y ?? 116)));
  const enmSpeed = Math.max(1, Math.min(5, Math.round(enemy?.params.speed ?? 2)));
  const enmColor = C64_PALETTE[enemy?.color ?? 10]?.constant ?? 'COLOR_LIGHTRED';
  const ballSpeed = Math.max(2, Math.min(6, Math.round(ball?.params.speed ?? 3)));
  const initialLives = Math.max(1, Math.min(9, Math.round(hud?.params.initialLives ?? 3)));

  const line1Lower = (manifest.screen.titleLine1 || manifest.projectName).toLowerCase().slice(0, 32).replace(/"/g, "'");
  const line2Lower = (manifest.screen.titleLine2 || 'premi fuoco o spazio').toLowerCase().slice(0, 34).replace(/"/g, "'");

  let sprKind0: PresetSpriteKind = 'player';
  let sprKind1: PresetSpriteKind = 'enemy';
  if (tpl === 'brick-breaker') {
    sprKind0 = 'brick_paddle';
    sprKind1 = 'ball';
  } else if (tpl === 'puzzle-blocks') {
    sprKind0 = 'puzzle_cursor';
  } else if (tpl === 'top-down-racing') {
    sprKind0 = 'race_car';
    sprKind1 = 'race_car';
  } else if (tpl === 'sports-combat') {
    sprKind0 = 'fighter';
    sprKind1 = 'fighter';
  } else if (tpl === 'scrolling-platformer') {
    sprKind1 = 'vehicle';
  }

  const existingSprFile = existingProject?.files.find((f) => f.name.includes('sprites'));
  const parsedSpr = existingSprFile ? parseSpritesFromAsm(existingSprFile.content) : [];
  const p0 = customPlayerPixels ?? parsedSpr[0]?.pixels ?? createPresetSpriteGrid(sprKind0);
  const p1 = parsedSpr[1]?.pixels ?? createPresetSpriteGrid(sprKind1);
  const p2 = parsedSpr[2]?.pixels ?? createPresetSpriteGrid('bullet');

  const spriteAsm = `* = $2000

${spriteGridToAcmeAsm(`${p}_spr_0`, p0, 0)}

${spriteGridToAcmeAsm(`${p}_spr_1`, p1, 1)}

${spriteGridToAcmeAsm(`${p}_spr_2`, p2, 2)}
`;

  const configContent = `; ${manifest.projectName.toUpperCase()} - ${p}_config.inc (${tpl})
${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}
${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1
${P}_INIT_LIVES      = ${initialLives}
${P}_PLY_START_X_LO  = $${(plyX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_PLY_START_X_HI  = ${(plyX >> 8) & 1}
${P}_PLY_START_Y     = ${plyY}
${P}_PLY_SPEED       = ${plySpeed}
${P}_PLY_COLOR       = ${plyColor}
${P}_ENM_START_X_LO  = $${(enmX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_ENM_START_X_HI  = ${(enmX >> 8) & 1}
${P}_ENM_START_Y     = ${enmY}
${P}_ENM_SPEED       = ${enmSpeed}
${P}_ENM_COLOR       = ${enmColor}
${P}_BALL_SPEED      = ${ballSpeed}

${P}_STATE           = $20
${P}_FRAME           = $21
${P}_SCORE_LO        = $22
${P}_SCORE_HI        = $23
${P}_LIVES           = $24
${P}_WAIT_FIRE       = $25
${P}_PLY_X_LO        = $26
${P}_PLY_X_HI        = $27
${P}_PLY_Y           = $28
${P}_PLY_SLOT        = $29
${P}_ENM_X_LO        = $2A
${P}_ENM_X_HI        = $2B
${P}_ENM_Y           = $2C
${P}_ENM_DIR         = $2D
${P}_ENM_SLOT        = $2E
${P}_AUX_ACT         = $2F
${P}_AUX_X_LO        = $30
${P}_AUX_X_HI        = $31
${P}_AUX_Y           = $32
${P}_AUX_VX          = $33
${P}_AUX_VY          = $34
${P}_AUX_SLOT        = $35
${P}_ROOM_ID         = $36
`;

  const initPlayfieldAsm = (() => {
    if (tpl === 'brick-breaker') {
      return `    ; Disegna muro mattoni (righe 3..5 su $0400/$D800)
    ldy #3
.${p}_brk_row:
    tya
    pha
    ldx #4
    jsr text_gotoxy
    lda #COLOR_YELLOW
    jsr text_set_color
    ldx #32
.${p}_brk_col:
    txa
    pha
    lda #$A0
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_brk_col
    pla
    tay
    iny
    cpy #6
    bne .${p}_brk_row`;
    }
    if (tpl === 'puzzle-blocks') {
      return `    ; Griglia colorata Match-3 (righe 6..13)
    ldy #6
.${p}_pzl_row:
    tya
    pha
    ldx #12
    jsr text_gotoxy
    ldx #16
.${p}_pzl_col:
    txa
    pha
    and #$03
    clc
    adc #$02
    jsr text_set_color
    lda #$51
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_pzl_col
    pla
    tay
    iny
    cpy #14
    bne .${p}_pzl_row`;
    }
    if (tpl === 'maze-collector') {
      return `    ; Muri e gemme labirinto su Screen RAM
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #3
    ldx #2
    jsr text_gotoxy
    ldx #36
.${p}_mzc_top:
    txa
    pha
    lda #$23
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_mzc_top
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #10
    ldx #6
    jsr text_gotoxy
    ldx #28
.${p}_mzc_gems:
    txa
    pha
    lda #$2A
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_mzc_gems`;
    }
    if (tpl === 'top-down-racing') {
      return `    ; Cordoli verticali pista F1 (col 6 e col 33)
    ldy #2
.${p}_rac_row:
    tya
    pha
    ldx #6
    jsr text_gotoxy
    lda #COLOR_RED
    jsr text_set_color
    lda #$A0
    jsr text_putc
    pla
    pha
    ldx #33
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$A0
    jsr text_putc
    pla
    tay
    iny
    cpy #24
    bne .${p}_rac_row`;
    }
    if (tpl === 'top-down-adventure') {
      return `    ; Stanza iniziale 0 con porta e tesoro
    lda #$00
    sta ${P}_ROOM_ID
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #12
    ldx #18
    jsr text_gotoxy
    lda #$2B
    jsr text_putc`;
    }
    if (tpl === 'scrolling-platformer') {
      return `    ; Terreno continuo su riga 22
    lda #COLOR_GREEN
    jsr text_set_color
    lda #22
    ldx #0
    jsr text_gotoxy
    ldx #40
.${p}_srn_gnd:
    txa
    pha
    lda #$A0
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_srn_gnd`;
    }
    if (tpl === 'scrolling-shooter') {
      return `    ; Starfield iniziale su righe 4..20
    lda #COLOR_WHITE
    jsr text_set_color
    lda #6
    ldx #10
    jsr text_gotoxy
    lda #$2E
    jsr text_putc
    lda #14
    ldx #28
    jsr text_gotoxy
    lda #$2A
    jsr text_putc`;
    }
    return `    ; Arena centrale 1v1
    lda #COLOR_CYAN
    jsr text_set_color
    lda #21
    ldx #2
    jsr text_gotoxy
    ldx #36
.${p}_spt_floor:
    txa
    pha
    lda #$40
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_spt_floor`;
  })();

  const familyLoopAsm = (() => {
    if (tpl === 'brick-breaker') {
      return `    ; Movimento orizzontale barra + fisica palla rimbalzante
    lda #JOY_LEFT
    jsr input_is_pressed
    beq .${p}_chk_r
    lda ${P}_PLY_X_LO
    cmp #28
    bcc .${p}_chk_r
    sec
    sbc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
.${p}_chk_r:
    lda #JOY_RIGHT
    jsr input_is_pressed
    beq .${p}_sync_p
    lda ${P}_PLY_X_LO
    cmp #220
    bcs .${p}_sync_p
    clc
    adc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
.${p}_sync_p:
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_LO
    ldy ${P}_PLY_Y
    jsr sprite_move

    ; Aggiorna palla 2D ($AUX_X/Y)
    clc
    lda ${P}_AUX_X_LO
    adc ${P}_AUX_VX
    sta ${P}_AUX_X_LO
    cmp #28
    bcs .${p}_bx_hi
    lda #${P}_BALL_SPEED
    sta ${P}_AUX_VX
.${p}_bx_hi:
    cmp #230
    bcc .${p}_by_upd
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_AUX_VX
.${p}_by_upd:
    clc
    lda ${P}_AUX_Y
    adc ${P}_AUX_VY
    sta ${P}_AUX_Y
    cmp #76
    bcs .${p}_by_bot
    ; Colpita fascia mattoni: inverti VY e +50 BCD!
    lda #${P}_BALL_SPEED
    sta ${P}_AUX_VY
    sed
    clc
    lda ${P}_SCORE_LO
    adc #$50
    sta ${P}_SCORE_LO
    lda ${P}_SCORE_HI
    adc #$00
    sta ${P}_SCORE_HI
    cld
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
    jmp .${p}_sync_b
.${p}_by_bot:
    cmp #214
    bcc .${p}_sync_b
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_AUX_VY
    lda #SID_SFX_LASER
    jsr sid_play_sfx
.${p}_sync_b:
    lda ${P}_AUX_SLOT
    ldx ${P}_AUX_X_LO
    ldy ${P}_AUX_Y
    jsr sprite_move`;
    }

    return `    ; Movimento 4-way / orizzontale giocatore + azione + nemico AABB
    lda #JOY_LEFT
    jsr input_is_pressed
    beq .${p}_chk_r
    sec
    lda ${P}_PLY_X_LO
    sbc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
    bcs .${p}_cl_l
    dec ${P}_PLY_X_HI
.${p}_cl_l:
    lda ${P}_PLY_X_HI
    bne .${p}_chk_r
    lda ${P}_PLY_X_LO
    cmp #24
    bcs .${p}_chk_r
    lda #24
    sta ${P}_PLY_X_LO
.${p}_chk_r:
    lda #JOY_RIGHT
    jsr input_is_pressed
    beq .${p}_chk_u
    clc
    lda ${P}_PLY_X_LO
    adc #${P}_PLY_SPEED
    sta ${P}_PLY_X_LO
    bcc .${p}_cl_r
    inc ${P}_PLY_X_HI
.${p}_cl_r:
    lda ${P}_PLY_X_HI
    beq .${p}_chk_u
    lda ${P}_PLY_X_LO
    cmp #$38
    bcc .${p}_chk_u
    lda #$38
    sta ${P}_PLY_X_LO
.${p}_chk_u:
    lda #JOY_UP
    jsr input_is_pressed
    beq .${p}_chk_d
    lda ${P}_PLY_Y
    sec
    sbc #${P}_PLY_SPEED
    cmp #56
    bcc .${p}_chk_d
    sta ${P}_PLY_Y
.${p}_chk_d:
    lda #JOY_DOWN
    jsr input_is_pressed
    beq .${p}_sync_p
    lda ${P}_PLY_Y
    clc
    adc #${P}_PLY_SPEED
    cmp #218
    bcs .${p}_sync_p
    sta ${P}_PLY_Y
.${p}_sync_p:
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_LO
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_HI
    jsr sprite_set_msb

    ; Azione Fuoco (sparo / match puzzle / colpo arena)
    lda #JOY_FIRE
    ldx #10
    jsr input_debounce
    beq .${p}_upd_enm
    sed
    clc
    lda ${P}_SCORE_LO
    adc #$25
    sta ${P}_SCORE_LO
    lda ${P}_SCORE_HI
    adc #$00
    sta ${P}_SCORE_HI
    cld
    lda #SID_SFX_LASER
    jsr sid_play_sfx

.${p}_upd_enm:
    lda ${P}_ENM_DIR
    and #$01
    bne .${p}_enm_l
    clc
    lda ${P}_ENM_X_LO
    adc #${P}_ENM_SPEED
    sta ${P}_ENM_X_LO
    cmp #220
    bcc .${p}_enm_sync
    lda #$01
    sta ${P}_ENM_DIR
    jmp .${p}_enm_sync
.${p}_enm_l:
    sec
    lda ${P}_ENM_X_LO
    sbc #${P}_ENM_SPEED
    sta ${P}_ENM_X_LO
    cmp #48
    bcs .${p}_enm_sync
    lda #$00
    sta ${P}_ENM_DIR
.${p}_enm_sync:
    lda ${P}_ENM_SLOT
    ldx ${P}_ENM_X_LO
    ldy ${P}_ENM_Y
    jsr sprite_move

    ; Collisione AABB giocatore <-> ostacolo/nemico
    lda ${P}_ENM_X_LO
    lsr
    sta ZP_TMP_X
    lda ${P}_ENM_Y
    sta ZP_TMP_Y
    lda ${P}_PLY_X_HI
    lsr
    lda ${P}_PLY_X_LO
    ror
    sta ZP_ARG
    lda ${P}_PLY_Y
    sta ZP_ARG2
    lda #10
    ldx #14
    jsr coll_check_aabb
    beq .${p}_after_coll
    lda ${P}_LIVES
    beq .${p}_after_coll
    dec ${P}_LIVES
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    lda #${P}_PLY_START_X_LO
    sta ${P}_PLY_X_LO
    lda #${P}_PLY_START_X_HI
    sta ${P}_PLY_X_HI
    lda #${P}_PLY_START_Y
    sta ${P}_PLY_Y
.${p}_after_coll:`;
  })();

  const scrollEffectAsm =
    tpl === 'scrolling-shooter' || tpl === 'scrolling-platformer' || tpl === 'top-down-racing'
      ? `    ; Animazione registro scroll VIC $D016
    lda ${P}_FRAME
    and #$07
    eor #$07
    ora #$C8
    sta $D016`
      : `    nop`;

  const mainContent = `; ${manifest.projectName.toUpperCase()} - ${p}_main.asm
; Template: ${tpl} · acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm
ENGINE_USE_COLLISION = 1

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ${p}_entry

* = $0813
!src "engine.asm"
!src "${p}_config.inc"

* = $2000
!src "${p}_sprites.asm"

* = $2400
${p}_entry:
    sei
    cld
    jsr ${p}_init
    cli

${p}_main_loop:
    jsr vic_wait_raster
    jsr ${p}_update
    jmp ${p}_main_loop

${p}_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init
    lda #${P}_BORDER_COLOR
    jsr vic_set_border
    lda #${P}_BG_COLOR
    jsr vic_set_bg
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    lda #$00
    sta ${P}_WAIT_FIRE
    jsr ${p}_draw_title
${renderCustomHook('init', preservedHooks)}
    rts

${p}_draw_title:
    jsr vic_clear_screen
    lda #${P}_TEXT_COLOR
    jsr text_set_color
    lda #8
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_title
    ldx #<${p}_str_title
    jsr text_print
    lda #12
    ldx #4
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print
    rts

${p}_start_game:
    jsr vic_clear_screen
    jsr sprite_init
    lda #$00
    sta ${P}_SCORE_LO
    sta ${P}_SCORE_HI
    lda #${P}_INIT_LIVES
    sta ${P}_LIVES
${initPlayfieldAsm}

    lda #${P}_PLY_START_X_LO
    sta ${P}_PLY_X_LO
    lda #${P}_PLY_START_X_HI
    sta ${P}_PLY_X_HI
    lda #${P}_PLY_START_Y
    sta ${P}_PLY_Y
    jsr sprite_alloc
    sta ${P}_PLY_SLOT
    ldx #$80
    jsr sprite_set_frame
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_COLOR
    jsr sprite_set_color
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_LO
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    ldx ${P}_PLY_X_HI
    jsr sprite_set_msb
    lda ${P}_PLY_SLOT
    jsr sprite_enable

    lda #${P}_ENM_START_X_LO
    sta ${P}_ENM_X_LO
    lda #${P}_ENM_START_X_HI
    sta ${P}_ENM_X_HI
    lda #${P}_ENM_START_Y
    sta ${P}_ENM_Y
    lda #$00
    sta ${P}_ENM_DIR
    jsr sprite_alloc
    sta ${P}_ENM_SLOT
    ldx #$81
    jsr sprite_set_frame
    lda ${P}_ENM_SLOT
    ldx #${P}_ENM_COLOR
    jsr sprite_set_color
    lda ${P}_ENM_SLOT
    ldx ${P}_ENM_X_LO
    ldy ${P}_ENM_Y
    jsr sprite_move
    lda ${P}_ENM_SLOT
    jsr sprite_enable

    lda #160
    sta ${P}_AUX_X_LO
    lda #150
    sta ${P}_AUX_Y
    lda #${P}_BALL_SPEED
    sta ${P}_AUX_VX
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_AUX_VY
    jsr sprite_alloc
    sta ${P}_AUX_SLOT
    ldx #$82
    jsr sprite_set_frame
    lda ${P}_AUX_SLOT
    ldx #COLOR_YELLOW
    jsr sprite_set_color
    ${tpl === 'brick-breaker' ? `lda ${P}_AUX_SLOT\n    jsr sprite_enable` : ''}

    jsr ${p}_draw_hud
    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

${p}_draw_hud:
    lda #${P}_TEXT_COLOR
    jsr text_set_color
    lda #0
    ldx #2
    jsr text_gotoxy
    lda #>${p}_str_score
    ldx #<${p}_str_score
    jsr text_print
    lda ${P}_SCORE_LO
    ldx ${P}_SCORE_HI
    jsr text_print_bcd
    lda #0
    ldx #26
    jsr text_gotoxy
    lda #>${p}_str_lives
    ldx #<${p}_str_lives
    jsr text_print
    lda ${P}_LIVES
    jsr text_print_digit
    rts

${p}_update:
    inc ${P}_FRAME
    jsr input_read_joy_any
    jsr input_read_kbd
    lda ${P}_STATE
    cmp #${P}_STATE_TITLE
    beq .${p}_upd_title
    jmp .${p}_upd_play
.${p}_upd_title:
    lda ${P}_WAIT_FIRE
    beq .${p}_chk_start
    dec ${P}_WAIT_FIRE
    rts
.${p}_chk_start:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .${p}_go_play
    lda INPUT_KEY
    cmp #$20
    bne .${p}_t_done
.${p}_go_play:
    jsr ${p}_start_game
.${p}_t_done:
    rts

.${p}_upd_play:
${scrollEffectAsm}
${familyLoopAsm}
    lda ${P}_LIVES
    bne .${p}_cont
    jsr sprite_hide_all
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    lda #30
    sta ${P}_WAIT_FIRE
    jsr ${p}_draw_title
    rts
.${p}_cont:
${renderCustomHook('update_frame', preservedHooks)}
    jsr ${p}_draw_hud
    jsr sid_tick
    rts

${renderCustomHook('subroutines', preservedHooks)}

${p}_str_title:
    !scr "${line1Lower}", 0
${p}_str_hint:
    !scr "${line2Lower}", 0
${p}_str_score:
    !scr "punti ", 0
${p}_str_lives:
    !scr "vite ", 0
`;

  return {
    id: existingProject?.id ?? slug,
    slug,
    prefix: p,
    title: manifest.projectName,
    description: manifest.description,
    borderColor: manifest.screen.borderColor,
    bgColor: manifest.screen.bgColor,
    textColor: manifest.screen.textColor,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: manifest.screen.titleLine1.toUpperCase(),
    titleLine2: manifest.screen.titleLine2.toUpperCase(),
    isBuiltIn: existingProject?.isBuiltIn ?? false,
    files: [
      { id: `${slug}-json`, path: `games/${slug}/project.json`, name: 'project.json', folder: 'game', content: JSON.stringify(manifest, null, 2) },
      { id: `${slug}-main`, path: `games/${slug}/${p}_main.asm`, name: `${p}_main.asm`, folder: 'game', content: mainContent },
      { id: `${slug}-cfg`, path: `games/${slug}/${p}_config.inc`, name: `${p}_config.inc`, folder: 'game', content: configContent },
      { id: `${slug}-spr`, path: `games/${slug}/${p}_sprites.asm`, name: `${p}_sprites.asm`, folder: 'game', content: spriteAsm },
    ],
  };
}
