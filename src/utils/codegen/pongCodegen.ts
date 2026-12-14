import { C64_PALETTE, GameProject } from '../../core/c64Types';
import { LegoProjectManifest } from '../../data/legoRegistry';
import { parseSpritesFromAsm, spriteGridToAcmeAsm } from '../c64Utils';
import {
  buildPongCharsetAsm,
  createPresetSpriteGrid,
  extractCustomHooks,
  renderCustomHook,
  sfxEnumConst,
} from './codegenHelpers';

export function generatePongProjectFromManifest(
  manifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const slug =
    manifest.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '') || 'ping-pong';
  const p =
    manifest.prefix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || 'pp';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const plyComp = manifest.components.find((c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer');
  const cpuComp = manifest.components.find((c) => c.type === 'CpuPaddle');
  const ballComp = manifest.components.find((c) => c.type === 'BallEntity');
  const hudComp = manifest.components.find((c) => c.type === 'ScoreHUD');

  const borderConst = C64_PALETTE[manifest.screen.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[manifest.screen.bgColor]?.constant ?? 'COLOR_BLUE';
  const textConst = C64_PALETTE[manifest.screen.textColor]?.constant ?? 'COLOR_WHITE';

  const plySpeed = Math.max(1, Math.min(6, Math.round(plyComp?.params.speed ?? 3)));
  const plyColorConst = C64_PALETTE[plyComp?.color ?? 13]?.constant ?? 'COLOR_LIGHTGREEN';
  const plyX = Math.max(28, Math.min(80, Math.round(plyComp?.x ?? 36)));

  const cpuSpeed = Math.max(1, Math.min(5, Math.round(cpuComp?.params.speed ?? 2)));
  const cpuColorConst = C64_PALETTE[cpuComp?.color ?? 10]?.constant ?? 'COLOR_LIGHTRED';
  const cpuX = Math.max(264, Math.min(308, Math.round(cpuComp?.x ?? 296)));

  const ballSpeed = Math.max(2, Math.min(6, Math.round(ballComp?.params.speed ?? 3)));
  const ballColorConst = C64_PALETTE[ballComp?.color ?? 7]?.constant ?? 'COLOR_YELLOW';
  const ballSfxConst = sfxEnumConst(ballComp?.params.sfxKind ?? 'blip');
  const winPoints = Math.max(1, Math.min(9, Math.round(hudComp?.params.initialLives ?? 9)));

  const line1Lower = (manifest.screen.titleLine1 || 'PING PONG 2D - C64 EDITION')
    .toLowerCase()
    .slice(0, 32)
    .replace(/"/g, "'");
  const line2Lower = (manifest.screen.titleLine2 || 'PREMI SPAZIO O FUOCO PER GIOCARE')
    .toLowerCase()
    .slice(0, 34)
    .replace(/"/g, "'");

  const existingMainFile = existingProject?.files.find((f) => f.name.endsWith('_main.asm'));
  const preservedHooks = existingMainFile ? extractCustomHooks(existingMainFile.content) : {};

  const existingSprFile = existingProject?.files.find((f) => f.name.includes('sprites'));
  const parsedSprites = existingSprFile ? parseSpritesFromAsm(existingSprFile.content) : [];
  const plyPixels = customPlayerPixels ?? parsedSprites[0]?.pixels ?? createPresetSpriteGrid('paddle_ply');
  const cpuPixels = parsedSprites[1]?.pixels ?? createPresetSpriteGrid('paddle_cpu');
  const ballPixels = parsedSprites[2]?.pixels ?? createPresetSpriteGrid('ball');

  const spriteAsm = `* = $2000

${spriteGridToAcmeAsm(`${p}_spr_paddle_ply`, plyPixels, 0)}

${spriteGridToAcmeAsm(`${p}_spr_paddle_cpu`, cpuPixels, 1)}

${spriteGridToAcmeAsm(`${p}_spr_ball`, ballPixels, 2)}
`;

  const charsetAsm = buildPongCharsetAsm(manifest.projectName, p);

  const configContent = `${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}

${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1
${P}_STATE_GAMEOVER  = 2

${P}_WIN_SCORE       = ${winPoints}
${P}_COURT_MIN_Y     = 74
${P}_COURT_MAX_Y     = 194

${P}_PLY_X           = ${plyX}
${P}_PLY_SPEED       = ${plySpeed}
${P}_PLY_COLOR       = ${plyColorConst}
${P}_PLY_BLOCK       = $80

${P}_CPU_X_LO        = $${(cpuX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_CPU_X_HI        = ${(cpuX >> 8) & 1}
${P}_CPU_SPEED       = ${cpuSpeed}
${P}_CPU_COLOR       = ${cpuColorConst}
${P}_CPU_BLOCK       = $81

${P}_BALL_SPEED      = ${ballSpeed}
${P}_BALL_COLOR      = ${ballColorConst}
${P}_BALL_BLOCK      = $82
${P}_BALL_SFX        = ${ballSfxConst}

${P}_STATE           = $20
${P}_FRAME           = $21
${P}_PLY_SCORE       = $22
${P}_CPU_SCORE       = $23
${P}_WINNER          = $24
${P}_WAIT_FIRE       = $25
${P}_SERVE_CD        = $26
${P}_SERVE_DIR       = $27
${P}_PLY_Y           = $28
${P}_PLY_SLOT        = $29
${P}_CPU_Y           = $2A
${P}_CPU_SLOT        = $2B
${P}_BALL_X_LO       = $2C
${P}_BALL_X_HI       = $2D
${P}_BALL_Y          = $2E
${P}_BALL_VX         = $2F
${P}_BALL_VY         = $30
${P}_BALL_SLOT       = $31
`;

  const mainContent = `; ${manifest.projectName.toUpperCase()} - ${p}_main.asm
; acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm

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
    jsr vic_set_charset_3000

    lda #${P}_BORDER_COLOR
    jsr vic_set_border
    lda #${P}_BG_COLOR
    jsr vic_set_bg

    lda #$00
    sta ${P}_PLY_SCORE
    sta ${P}_CPU_SCORE
    sta ${P}_SERVE_DIR
    sta ${P}_WAIT_FIRE
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    jsr ${p}_draw_title
${renderCustomHook('init', preservedHooks)}
    rts

${p}_draw_court:
    jsr vic_clear_screen
    lda #0
    ldx #1
    jsr text_gotoxy
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #38
.${p}_top_bar:
    txa
    pha
    lda #$4D
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_top_bar

    lda #2
    ldx #1
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$40
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #18
.${p}_tr_l:
    txa
    pha
    lda #$41
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_tr_l
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$49
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #17
.${p}_tr_r:
    txa
    pha
    lda #$41
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_tr_r
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$42
    jsr text_putc

    ldy #3
.${p}_field_row:
    tya
    pha
    ldx #1
    jsr text_gotoxy
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #$43
    jsr text_putc

    pla
    pha
    ldx #20
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$48
    jsr text_putc

    pla
    pha
    ldx #38
    jsr text_gotoxy
    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #$44
    jsr text_putc

    pla
    tay
    iny
    cpy #23
    bne .${p}_field_row

    lda #23
    ldx #1
    jsr text_gotoxy
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$45
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #18
.${p}_br_l:
    txa
    pha
    lda #$46
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_br_l
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$49
    jsr text_putc
    lda #COLOR_CYAN
    jsr text_set_color
    ldx #17
.${p}_br_r:
    txa
    pha
    lda #$46
    jsr text_putc
    pla
    tax
    dex
    bne .${p}_br_r
    lda #COLOR_WHITE
    jsr text_set_color
    lda #$47
    jsr text_putc

    lda #COLOR_LIGHTBLUE
    jsr text_set_color
    lda #24
    ldx #3
    jsr text_gotoxy
    lda #>${p}_str_footer
    ldx #<${p}_str_footer
    jsr text_print

    jsr ${p}_draw_hud
    rts

${p}_draw_hud:
    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #1
    ldx #2
    jsr text_gotoxy
    lda #>${p}_str_ply
    ldx #<${p}_str_ply
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda ${P}_PLY_SCORE
    jsr ${p}_print_2bcd

    lda #COLOR_YELLOW
    jsr text_set_color
    lda #1
    ldx #14
    jsr text_gotoxy
    lda #>${p}_str_hdr
    ldx #<${p}_str_hdr
    jsr text_print

    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #1
    ldx #31
    jsr text_gotoxy
    lda #>${p}_str_cpu
    ldx #<${p}_str_cpu
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda ${P}_CPU_SCORE
    jsr ${p}_print_2bcd
    rts

${p}_print_2bcd:
    pha
    lsr
    lsr
    lsr
    lsr
    ora #$30
    jsr text_putc
    pla
    and #$0F
    ora #$30
    jsr text_putc
    rts

${p}_clear_banner:
    ldy #8
.${p}_cb_row:
    tya
    pha
    ldx #4
    ldy #32
    jsr text_clear_area
    pla
    tay
    iny
    cpy #17
    bne .${p}_cb_row
    rts

${p}_draw_title:
    jsr sprite_hide_all
    jsr ${p}_draw_court
    jsr ${p}_clear_banner
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #9
    ldx #6
    jsr text_gotoxy
    lda #>${p}_str_title
    ldx #<${p}_str_title
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda #11
    ldx #5
    jsr text_gotoxy
    lda #>${p}_str_vs
    ldx #<${p}_str_vs
    jsr text_print
    lda #COLOR_CYAN
    jsr text_set_color
    lda #14
    ldx #5
    jsr text_gotoxy
    lda #>${p}_str_hint
    ldx #<${p}_str_hint
    jsr text_print
    rts

${p}_draw_gameover:
    jsr sprite_hide_all
    jsr ${p}_draw_hud
    jsr ${p}_clear_banner
    lda ${P}_WINNER
    bne .${p}_go_cpu
    lda #COLOR_LIGHTGREEN
    jsr text_set_color
    lda #10
    ldx #8
    jsr text_gotoxy
    lda #>${p}_str_win_ply
    ldx #<${p}_str_win_ply
    jsr text_print
    jmp .${p}_go_sub
.${p}_go_cpu:
    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #10
    ldx #8
    jsr text_gotoxy
    lda #>${p}_str_win_cpu
    ldx #<${p}_str_win_cpu
    jsr text_print
.${p}_go_sub:
    lda #30
    sta ${P}_WAIT_FIRE
    lda #${P}_STATE_GAMEOVER
    sta ${P}_STATE
    rts

${p}_start_game:
    jsr ${p}_draw_court
    jsr sprite_init
    lda #$00
    sta ${P}_PLY_SCORE
    sta ${P}_CPU_SCORE
    sta ${P}_SERVE_DIR
    jsr ${p}_draw_hud
    lda #$03
    sta VIC_SPR_EXP_Y

    lda #134
    sta ${P}_PLY_Y
    jsr sprite_alloc
    sta ${P}_PLY_SLOT
    ldx #${P}_PLY_BLOCK
    jsr sprite_set_frame
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_COLOR
    jsr sprite_set_color
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_X
    ldy ${P}_PLY_Y
    jsr sprite_move
    lda ${P}_PLY_SLOT
    jsr sprite_enable

    lda #134
    sta ${P}_CPU_Y
    jsr sprite_alloc
    sta ${P}_CPU_SLOT
    ldx #${P}_CPU_BLOCK
    jsr sprite_set_frame
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_COLOR
    jsr sprite_set_color
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_LO
    ldy ${P}_CPU_Y
    jsr sprite_move
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_HI
    jsr sprite_set_msb
    lda ${P}_CPU_SLOT
    jsr sprite_enable

    jsr sprite_alloc
    sta ${P}_BALL_SLOT
    ldx #${P}_BALL_BLOCK
    jsr sprite_set_frame
    lda ${P}_BALL_SLOT
    ldx #${P}_BALL_COLOR
    jsr sprite_set_color
    jsr ${p}_reset_ball
    lda ${P}_BALL_SLOT
    jsr sprite_enable

    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

${p}_reset_ball:
    lda #168
    sta ${P}_BALL_X_LO
    lda #$00
    sta ${P}_BALL_X_HI
    lda #144
    sta ${P}_BALL_Y
    lda ${P}_SERVE_DIR
    eor #$01
    sta ${P}_SERVE_DIR
    bne .${p}_srv_left
    lda #${P}_BALL_SPEED
    sta ${P}_BALL_VX
    lda #$01
    sta ${P}_BALL_VY
    jmp .${p}_srv_sync
.${p}_srv_left:
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_BALL_VX
    lda #$FF
    sta ${P}_BALL_VY
.${p}_srv_sync:
    lda #28
    sta ${P}_SERVE_CD
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_LO
    ldy ${P}_BALL_Y
    jsr sprite_move
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_HI
    jsr sprite_set_msb
    rts

${p}_update:
    inc ${P}_FRAME
    jsr input_read_joy_any
    jsr input_read_kbd
    lda ${P}_STATE
    cmp #${P}_STATE_PLAYING
    beq .${p}_upd_play
    lda ${P}_WAIT_FIRE
    beq .${p}_chk_fire_start
    dec ${P}_WAIT_FIRE
    rts
.${p}_chk_fire_start:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .${p}_do_start
    lda INPUT_KEY
    cmp #$20
    bne .${p}_wait_done
.${p}_do_start:
    jsr ${p}_start_game
.${p}_wait_done:
    rts

.${p}_upd_play:
    lda #JOY_UP
    jsr input_is_pressed
    beq .${p}_chk_ply_dn
    lda ${P}_PLY_Y
    sec
    sbc #${P}_PLY_SPEED
    cmp #${P}_COURT_MIN_Y
    bcs .${p}_ply_set_u
    lda #${P}_COURT_MIN_Y
.${p}_ply_set_u:
    sta ${P}_PLY_Y
.${p}_chk_ply_dn:
    lda #JOY_DOWN
    jsr input_is_pressed
    beq .${p}_sync_ply
    lda ${P}_PLY_Y
    clc
    adc #${P}_PLY_SPEED
    cmp #${P}_COURT_MAX_Y
    bcc .${p}_ply_set_d
    lda #${P}_COURT_MAX_Y
.${p}_ply_set_d:
    sta ${P}_PLY_Y
.${p}_sync_ply:
    lda ${P}_PLY_SLOT
    ldx #${P}_PLY_X
    ldy ${P}_PLY_Y
    jsr sprite_move

    lda ${P}_BALL_VX
    bmi .${p}_cpu_center
    lda ${P}_BALL_Y
    sec
    sbc #12
    bcs .${p}_cpu_target_ok
    lda #${P}_COURT_MIN_Y
    jmp .${p}_cpu_target_ok
.${p}_cpu_center:
    lda #134
.${p}_cpu_target_ok:
    sta ZP_TMP
    sec
    sbc ${P}_CPU_Y
    bpl .${p}_cpu_diff_pos
    eor #$FF
    clc
    adc #$01
.${p}_cpu_diff_pos:
    cmp #$04
    bcc .${p}_sync_cpu
    lda ZP_TMP
    cmp ${P}_CPU_Y
    bcc .${p}_cpu_up
    lda ${P}_CPU_Y
    clc
    adc #${P}_CPU_SPEED
    cmp #${P}_COURT_MAX_Y
    bcc .${p}_cpu_store
    lda #${P}_COURT_MAX_Y
    jmp .${p}_cpu_store
.${p}_cpu_up:
    lda ${P}_CPU_Y
    sec
    sbc #${P}_CPU_SPEED
    cmp #${P}_COURT_MIN_Y
    bcs .${p}_cpu_store
    lda #${P}_COURT_MIN_Y
.${p}_cpu_store:
    sta ${P}_CPU_Y
.${p}_sync_cpu:
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_LO
    ldy ${P}_CPU_Y
    jsr sprite_move
    lda ${P}_CPU_SLOT
    ldx #${P}_CPU_X_HI
    jsr sprite_set_msb

    lda ${P}_SERVE_CD
    beq .${p}_move_ball
    dec ${P}_SERVE_CD
    beq .${p}_srv_sfx
    jmp .${p}_end_frame
.${p}_srv_sfx:
    lda #${P}_BALL_SFX
    jsr sid_play_sfx
    jmp .${p}_end_frame

.${p}_move_ball:
    lda ${P}_BALL_VX
    bmi .${p}_ball_x_neg
    clc
    lda ${P}_BALL_X_LO
    adc ${P}_BALL_VX
    sta ${P}_BALL_X_LO
    bcc .${p}_ball_y_upd
    inc ${P}_BALL_X_HI
    jmp .${p}_ball_y_upd
.${p}_ball_x_neg:
    clc
    lda ${P}_BALL_X_LO
    adc ${P}_BALL_VX
    sta ${P}_BALL_X_LO
    bcs .${p}_ball_y_upd
    dec ${P}_BALL_X_HI

.${p}_ball_y_upd:
    clc
    lda ${P}_BALL_Y
    adc ${P}_BALL_VY
    sta ${P}_BALL_Y
    cmp #69
    bcs .${p}_chk_bot_wall
    lda #69
    sta ${P}_BALL_Y
    jmp .${p}_bounce_y
.${p}_chk_bot_wall:
    cmp #220
    bcc .${p}_chk_ply_hit
    lda #219
    sta ${P}_BALL_Y
.${p}_bounce_y:
    lda #$00
    sec
    sbc ${P}_BALL_VY
    sta ${P}_BALL_VY
    lda #${P}_BALL_SFX
    jsr sid_play_sfx

.${p}_chk_ply_hit:
    lda ${P}_BALL_VX
    bmi .${p}_ply_x_chk
    jmp .${p}_chk_cpu_hit
.${p}_ply_x_chk:
    lda ${P}_BALL_X_HI
    beq .${p}_ply_x_lo
    jmp .${p}_chk_goals
.${p}_ply_x_lo:
    lda ${P}_BALL_X_LO
    cmp #${plyX}
    bcs .${p}_ply_x_hi_ok
    jmp .${p}_chk_goals
.${p}_ply_x_hi_ok:
    cmp #${plyX + 12}
    bcc .${p}_ply_y_chk
    jmp .${p}_chk_goals
.${p}_ply_y_chk:
    lda ${P}_PLY_Y
    sec
    sbc #14
    bcc .${p}_ply_y_bot
    cmp ${P}_BALL_Y
    beq .${p}_ply_y_bot
    bcc .${p}_ply_y_bot
    jmp .${p}_chk_goals
.${p}_ply_y_bot:
    lda ${P}_PLY_Y
    clc
    adc #38
    bcs .${p}_do_ply_hit
    cmp ${P}_BALL_Y
    bcs .${p}_do_ply_hit
    jmp .${p}_chk_goals
.${p}_do_ply_hit:
    lda #${plyX + 12}
    sta ${P}_BALL_X_LO
    lda #${P}_BALL_SPEED
    sta ${P}_BALL_VX
    lda ${P}_PLY_Y
    jsr ${p}_calc_spin
    sta ${P}_BALL_VY
    lda #SID_SFX_LASER
    jsr sid_play_sfx
    jmp .${p}_sync_ball

.${p}_chk_cpu_hit:
    lda ${P}_BALL_X_HI
    bne .${p}_cpu_x_lo
    jmp .${p}_chk_goals
.${p}_cpu_x_lo:
    lda ${P}_BALL_X_LO
    cmp #$${((cpuX - 12) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    bcs .${p}_cpu_x_hi_ok
    jmp .${p}_chk_goals
.${p}_cpu_x_hi_ok:
    cmp #$${((cpuX + 2) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    bcc .${p}_cpu_y_chk
    jmp .${p}_chk_goals
.${p}_cpu_y_chk:
    lda ${P}_CPU_Y
    sec
    sbc #14
    bcc .${p}_cpu_y_bot
    cmp ${P}_BALL_Y
    beq .${p}_cpu_y_bot
    bcc .${p}_cpu_y_bot
    jmp .${p}_chk_goals
.${p}_cpu_y_bot:
    lda ${P}_CPU_Y
    clc
    adc #38
    bcs .${p}_do_cpu_hit
    cmp ${P}_BALL_Y
    bcs .${p}_do_cpu_hit
    jmp .${p}_chk_goals
.${p}_do_cpu_hit:
    lda #$${((cpuX - 13) & 0xff).toString(16).toUpperCase().padStart(2, '0')}
    sta ${P}_BALL_X_LO
    lda #(-${P}_BALL_SPEED) & $FF
    sta ${P}_BALL_VX
    lda ${P}_CPU_Y
    jsr ${p}_calc_spin
    sta ${P}_BALL_VY
    lda #${P}_BALL_SFX
    jsr sid_play_sfx
    jmp .${p}_sync_ball

.${p}_chk_goals:
    lda ${P}_BALL_X_HI
    bne .${p}_chk_goal_r
    lda ${P}_BALL_X_LO
    cmp #25
    bcs .${p}_sync_ball
    sed
    clc
    lda ${P}_CPU_SCORE
    adc #$01
    sta ${P}_CPU_SCORE
    cld
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    lda ${P}_CPU_SCORE
    cmp #${P}_WIN_SCORE
    bcc .${p}_score_cont
    lda #$01
    sta ${P}_WINNER
    jmp ${p}_draw_gameover

.${p}_chk_goal_r:
    lda ${P}_BALL_X_LO
    cmp #$42
    bcc .${p}_sync_ball
    sed
    clc
    lda ${P}_PLY_SCORE
    adc #$01
    sta ${P}_PLY_SCORE
    cld
    lda #SID_SFX_UFO
    jsr sid_play_sfx
    lda ${P}_PLY_SCORE
    cmp #${P}_WIN_SCORE
    bcc .${p}_score_cont
    lda #$00
    sta ${P}_WINNER
    jmp ${p}_draw_gameover

.${p}_score_cont:
    jsr ${p}_draw_hud
    jsr ${p}_reset_ball
    jmp .${p}_end_frame

.${p}_sync_ball:
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_LO
    ldy ${P}_BALL_Y
    jsr sprite_move
    lda ${P}_BALL_SLOT
    ldx ${P}_BALL_X_HI
    jsr sprite_set_msb

.${p}_end_frame:
${renderCustomHook('update_frame', preservedHooks)}
    jsr sid_tick
    rts

${renderCustomHook('subroutines', preservedHooks)}

${p}_calc_spin:
    sta ZP_TMP
    lda ${P}_BALL_Y
    clc
    adc #10
    sec
    sbc ZP_TMP
    bmi .${p}_sp_top2
    cmp #8
    bcc .${p}_sp_top2
    cmp #16
    bcc .${p}_sp_top1
    cmp #25
    bcc .${p}_sp_mid
    cmp #33
    bcc .${p}_sp_bot1
    lda #$02
    rts
.${p}_sp_top2:
    lda #$FE
    rts
.${p}_sp_top1:
    lda #$FF
    rts
.${p}_sp_mid:
    lda ${P}_FRAME
    and #$01
    bne .${p}_sp_m1
    lda #$FF
    rts
.${p}_sp_m1:
    lda #$01
    rts
.${p}_sp_bot1:
    lda #$01
    rts

${p}_str_hdr:
    !scr "ping pong 2d", 0
${p}_str_ply:
    !scr "tu ", 0
${p}_str_cpu:
    !scr "cpu ", 0
${p}_str_title:
    !scr "${line1Lower}", 0
${p}_str_vs:
    !scr "giocatore (verde) vs cpu (rosso)", 0
${p}_str_hint:
    !scr "${line2Lower}", 0
${p}_str_footer:
    !scr "w/s o frecce: muovi  primo a ${winPoints} vince", 0
${p}_str_win_ply:
    !scr "complimenti! hai vinto!", 0
${p}_str_win_cpu:
    !scr "la cpu ha vinto il match!", 0

!src "${p}_charset.asm"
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
      { id: `${slug}-chr`, path: `games/${slug}/${p}_charset.asm`, name: `${p}_charset.asm`, folder: 'game', content: charsetAsm },
      { id: `${slug}-spr`, path: `games/${slug}/${p}_sprites.asm`, name: `${p}_sprites.asm`, folder: 'game', content: spriteAsm },
    ],
  };
}
