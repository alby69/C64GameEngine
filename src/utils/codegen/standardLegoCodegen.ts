import { C64_PALETTE, GameProject, VirtualFile } from '../../core/c64Types';
import {
  LEGO_COMPONENT_CATALOG,
  LegoProjectManifest,
  LegoRule,
} from '../../data/legoRegistry';
import { parseSpritesFromAsm, spriteGridToAcmeAsm } from '../c64Utils';
import {
  createPresetSpriteGrid,
  extractCustomHooks,
  getRulesForTrigger,
  renderCustomHook,
  sfxEnumConst,
} from './codegenHelpers';

export function generateStandardLegoProject(
  manifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const existingMainFile = existingProject?.files.find((f) => f.name.endsWith('_main.asm'));
  const preservedHooks = existingMainFile ? extractCustomHooks(existingMainFile.content) : {};

  const slug =
    manifest.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '') || 'nuovo-gioco';
  const p =
    manifest.prefix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || 'lg';
  const P = p.toUpperCase();
  const gameFile = slug.replace(/-/g, '_');

  const borderConst = C64_PALETTE[manifest.screen.borderColor]?.constant ?? 'COLOR_BLACK';
  const bgConst = C64_PALETTE[manifest.screen.bgColor]?.constant ?? 'COLOR_BLACK';
  const textConst = C64_PALETTE[manifest.screen.textColor]?.constant ?? 'COLOR_WHITE';

  const playerComp = manifest.components.find(
    (c) => c.type === 'PlayerEntity' || c.type === 'PlatformerPlayer'
  );
  const projectileComp = manifest.components.find((c) => c.type === 'ProjectileEmitter');
  const enemyComps = manifest.components
    .filter((c) => c.type === 'SwarmSpawner' || c.type === 'TrafficPool')
    .slice(0, 5);
  const hudComp = manifest.components.find((c) => c.type === 'ScoreHUD');

  const usesSprites = Boolean(playerComp || projectileComp || enemyComps.length > 0);
  const usesCollision = Boolean(
    projectileComp ||
      enemyComps.length > 0 ||
      manifest.rules.some((r) => r.enabled && r.trigger === 'on_collision_player_enemy')
  );

  let nextZp = 0x20;
  const zpLines: string[] = [];
  const allocZp = (sym: string, comment: string): string => {
    const addr = nextZp;
    if (nextZp < 0x7f) nextZp++;
    const hex = `$${addr.toString(16).toUpperCase().padStart(2, '0')}`;
    zpLines.push(`${sym.padEnd(20)} = ${hex}    ; ${comment}`);
    return sym;
  };

  allocZp(`${P}_STATE`, '0=Titolo, 1=Gioco');
  allocZp(`${P}_FRAME`, 'Contatore frame');
  allocZp(`${P}_SCORE_LO`, 'Punteggio BCD basso');
  allocZp(`${P}_SCORE_HI`, 'Punteggio BCD alto');
  allocZp(`${P}_LIVES`, 'Vite residue');
  allocZp(`${P}_WAIT_FIRE`, 'Timer antirimbalzo');
  allocZp(`${P}_GOAL_CD`, 'Cooldown traguardo');

  if (playerComp) {
    allocZp(`${P}_PLY_X_LO`, 'Giocatore X basso');
    allocZp(`${P}_PLY_X_HI`, 'Giocatore X MSB');
    allocZp(`${P}_PLY_Y`, 'Giocatore Y');
    allocZp(`${P}_PLY_SLOT`, 'Slot VIC giocatore');
    if (playerComp.type === 'PlatformerPlayer') {
      allocZp(`${P}_PLY_VY`, 'Velocita verticale salto');
      allocZp(`${P}_PLY_GROUND`, '1=a terra, 0=in salto');
    }
  }

  if (projectileComp) {
    allocZp(`${P}_BLT_ACT`, '1=proiettile attivo');
    allocZp(`${P}_BLT_X_LO`, 'Proiettile X basso');
    allocZp(`${P}_BLT_X_HI`, 'Proiettile X MSB');
    allocZp(`${P}_BLT_Y`, 'Proiettile Y');
    allocZp(`${P}_BLT_SLOT`, 'Slot VIC proiettile');
  }

  enemyComps.forEach((enm, idx) => {
    allocZp(`${P}_E${idx}_ACT`, `Nemico ${idx} (${enm.label}) attivo`);
    allocZp(`${P}_E${idx}_X_LO`, `Nemico ${idx} X basso`);
    allocZp(`${P}_E${idx}_X_HI`, `Nemico ${idx} X MSB`);
    allocZp(`${P}_E${idx}_Y`, `Nemico ${idx} Y`);
    allocZp(`${P}_E${idx}_DIR`, `Nemico ${idx} direzione`);
    allocZp(`${P}_E${idx}_SLOT`, `Nemico ${idx} slot VIC`);
  });

  const pickupRules = getRulesForTrigger(manifest.rules, 'on_pickup');
  const gameOverRules = getRulesForTrigger(manifest.rules, 'on_game_over');
  const usesBonusSystem =
    pickupRules.length > 0 ||
    manifest.rules.some((r) => r.enabled && r.actions.some((a) => a.type === 'spawn_bonus'));

  if (usesBonusSystem) {
    allocZp(`${P}_BONUS_ACT`, '1=bonus attivo');
    allocZp(`${P}_BONUS_X_LO`, 'Bonus X basso');
    allocZp(`${P}_BONUS_X_HI`, 'Bonus X MSB');
    allocZp(`${P}_BONUS_Y`, 'Bonus Y');
    allocZp(`${P}_BONUS_SLOT`, 'Slot VIC bonus');
  }

  const existingSprFile = existingProject?.files.find((f) => f.name.includes('sprites'));
  const parsedSprites = existingSprFile ? parseSpritesFromAsm(existingSprFile.content) : [];

  const blockEntries: { label: string; pixels: number[][] }[] = [];
  const getOrCreateBlock = (slotIdx: number, kind: 'player' | 'enemy' | 'vehicle' | 'bullet'): string => {
    while (blockEntries.length <= slotIdx) {
      const i = blockEntries.length;
      const existing = parsedSprites[i];
      if (i === 0 && customPlayerPixels) {
        blockEntries.push({ label: `${p}_spr_${i}`, pixels: customPlayerPixels });
      } else if (existing) {
        blockEntries.push({ label: existing.label, pixels: existing.pixels });
      } else {
        blockEntries.push({ label: `${p}_spr_${i}`, pixels: createPresetSpriteGrid(kind) });
      }
    }
    return `$${(0x80 + slotIdx).toString(16).toUpperCase()}`;
  };

  const plyBlockHex = playerComp ? getOrCreateBlock(playerComp.spriteSlot ?? 0, 'player') : '$80';
  const bltBlockHex = projectileComp ? getOrCreateBlock(projectileComp.spriteSlot ?? 2, 'bullet') : '$82';
  const enmBlocks = enemyComps.map((e, i) =>
    getOrCreateBlock(e.spriteSlot ?? i + 1, e.type === 'TrafficPool' ? 'vehicle' : 'enemy')
  );

  const plyStartX = Math.max(24, Math.min(312, Math.round(playerComp?.x ?? 152)));
  const plyStartY = Math.max(52, Math.min(226, Math.round(playerComp?.y ?? 196)));
  const plySpeed = Math.max(1, Math.min(6, Math.round(playerComp?.params.speed ?? 3)));
  const plyColorConst = C64_PALETTE[playerComp?.color ?? 13]?.constant ?? 'COLOR_LIGHTGREEN';
  const jumpImpulse = Math.max(2, Math.min(7, Math.round(playerComp?.params.jumpImpulse ?? 5)));
  const bltSpeed = Math.max(2, Math.min(8, Math.round(projectileComp?.params.speed ?? 6)));
  const bltColorConst = C64_PALETTE[projectileComp?.color ?? 7]?.constant ?? 'COLOR_YELLOW';
  const hudRow = Math.max(0, Math.min(23, Math.round(hudComp?.params.hudRow ?? 1)));
  const initialLives = Math.max(1, Math.min(9, Math.round(hudComp?.params.initialLives ?? 3)));

  const line1Lower = (manifest.screen.titleLine1 || manifest.projectName).toLowerCase().replace(/"/g, "'");
  const line2Lower = (manifest.screen.titleLine2 || 'premi fuoco o spazio').toLowerCase().replace(/"/g, "'");

  const usedModuleSet = new Set<string>(['vic_driver.asm', 'sid_driver.asm', 'input.asm', 'text.asm', 'math.asm']);
  if (usesSprites) usedModuleSet.add('sprite_mgr.asm');
  if (usesCollision) usedModuleSet.add('collision.asm');
  for (const c of manifest.components) {
    for (const m of LEGO_COMPONENT_CATALOG[c.type].engineModules) {
      usedModuleSet.add(m);
    }
  }

  const configContent = `; ${manifest.projectName.toUpperCase()} - ${p}_config.inc
; Moduli attivi: ${[...usedModuleSet].join(', ')}
${P}_BORDER_COLOR    = ${borderConst}
${P}_BG_COLOR        = ${bgConst}
${P}_TEXT_COLOR      = ${textConst}
${P}_STATE_TITLE     = 0
${P}_STATE_PLAYING   = 1
${P}_INIT_LIVES      = ${initialLives}
${P}_HUD_ROW         = ${hudRow}
${P}_PLY_START_X_LO  = $${(plyStartX & 0xff).toString(16).toUpperCase().padStart(2, '0')}
${P}_PLY_START_X_HI  = ${(plyStartX >> 8) & 1}
${P}_PLY_START_Y     = ${plyStartY}
${P}_PLY_SPEED       = ${plySpeed}
${P}_PLY_COLOR       = ${plyColorConst}
${P}_PLY_BLOCK       = ${plyBlockHex}
${P}_PLY_JUMP_VY     = ${jumpImpulse}
${P}_BLT_SPEED       = ${bltSpeed}
${P}_BLT_COLOR       = ${bltColorConst}
${P}_BLT_BLOCK       = ${bltBlockHex}
${zpLines.join('\n')}
`;

  const emitRuleActions = (rules: LegoRule[], tag: string, allowEnemyDestroy: boolean): string => {
    const out: string[] = [];
    let playedSfx = false;
    let addedScoreLo = 0;
    let addedScoreHi = 0;
    let subLife = false;
    let respawnPly = false;
    let destroyEnm = false;
    let spawnBonus = false;
    let nextStateVal: number | null = null;

    for (const r of rules) {
      for (const act of r.actions) {
        if (act.type === 'play_sfx' && !playedSfx) {
          playedSfx = true;
          out.push(`    lda #${sfxEnumConst(act.sfxKind ?? projectileComp?.params.sfxKind)}`);
          out.push(`    jsr sid_play_sfx`);
        } else if (act.type === 'add_score') {
          const v = Math.max(0, Math.min(999, act.value ?? 100));
          addedScoreLo += v % 100;
          addedScoreHi += Math.floor(v / 100);
        } else if (act.type === 'subtract_life') {
          subLife = true;
        } else if (act.type === 'respawn_player') {
          respawnPly = true;
        } else if (act.type === 'destroy_enemy' && allowEnemyDestroy) {
          destroyEnm = true;
        } else if (act.type === 'spawn_bonus' && usesBonusSystem) {
          spawnBonus = true;
        } else if (act.type === 'set_state') {
          nextStateVal = Math.max(0, Math.min(255, act.value ?? 0));
        }
      }
    }

    if (addedScoreLo > 0 || addedScoreHi > 0) {
      const bcdLo = parseInt(String(Math.min(99, addedScoreLo)).padStart(2, '0'), 16);
      const bcdHi = parseInt(String(Math.min(99, addedScoreHi)).padStart(2, '0'), 16);
      out.push(`    sed`, `    clc`, `    lda ${P}_SCORE_LO`, `    adc #$${bcdLo.toString(16).toUpperCase().padStart(2, '0')}`, `    sta ${P}_SCORE_LO`, `    lda ${P}_SCORE_HI`, `    adc #$${bcdHi.toString(16).toUpperCase().padStart(2, '0')}`, `    sta ${P}_SCORE_HI`, `    cld`);
    }
    if (destroyEnm) out.push(`    ; Respawn nemico`);
    if (spawnBonus) out.push(`    jsr ${p}_spawn_bonus`);
    if (subLife) {
      out.push(`    lda ${P}_LIVES`, `    beq .${p}_${tag}_nolife`, `    dec ${P}_LIVES`, `.${p}_${tag}_nolife:`);
    }
    if (respawnPly && playerComp) {
      out.push(`    lda #${P}_PLY_START_X_LO`, `    sta ${P}_PLY_X_LO`, `    lda #${P}_PLY_START_X_HI`, `    sta ${P}_PLY_X_HI`, `    lda #${P}_PLY_START_Y`, `    sta ${P}_PLY_Y`);
    }
    if (nextStateVal !== null) {
      out.push(`    lda #$${nextStateVal.toString(16).toUpperCase().padStart(2, '0')}`, `    sta ${P}_STATE`);
    }
    return out.join('\n');
  };

  const fireRules = getRulesForTrigger(manifest.rules, 'on_fire');
  const collRules = getRulesForTrigger(manifest.rules, 'on_collision_player_enemy');
  const goalRules = getRulesForTrigger(manifest.rules, 'on_reach_goal');
  const tickRules = getRulesForTrigger(manifest.rules, 'on_timer_tick');

  const inputReadBlock =
    playerComp?.params.inputMapping === 'JOY_2'
      ? `    lda #$01\n    jsr input_read_joy\n    jsr input_read_kbd`
      : playerComp?.params.inputMapping === 'JOY_1'
      ? `    lda #$00\n    jsr input_read_joy\n    jsr input_read_kbd`
      : `    jsr input_read_joy_any\n    jsr input_read_kbd`;

  const shouldShootOnFire = Boolean(
    projectileComp && fireRules.some((r) => r.actions.some((a) => a.type === 'shoot_projectile'))
  );

  const enemyUpdateAsm = enemyComps
    .map((enm, idx) => {
      const spd = Math.max(1, Math.min(6, Math.round(enm.params.speed ?? 2)));
      const pattern = enm.params.pattern ?? (enm.type === 'TrafficPool' ? 'lane_scroll' : 'patrol');
      const exLo = `${P}_E${idx}_X_LO`;
      const exHi = `${P}_E${idx}_X_HI`;
      const ey = `${P}_E${idx}_Y`;
      const edir = `${P}_E${idx}_DIR`;
      const eslot = `${P}_E${idx}_SLOT`;
      const tag = `e${idx}`;

      const moveCode =
        pattern === 'lane_scroll'
          ? `    sec\n    lda ${exLo}\n    sbc #${spd}\n    sta ${exLo}\n    bcs .${p}_${tag}_no_wrap\n    lda ${exHi}\n    beq .${p}_${tag}_wrap_r\n    dec ${exHi}\n    jmp .${p}_${tag}_no_wrap\n.${p}_${tag}_wrap_r:\n    lda #$38\n    sta ${exLo}\n    lda #$01\n    sta ${exHi}\n.${p}_${tag}_no_wrap:\n    lda ${exHi}\n    bne .${p}_${tag}_sync\n    lda ${exLo}\n    cmp #24\n    bcs .${p}_${tag}_sync\n    lda #$38\n    sta ${exLo}\n    lda #$01\n    sta ${exHi}`
          : `    lda ${edir}\n    and #$01\n    bne .${p}_${tag}_go_left\n    clc\n    lda ${exLo}\n    adc #${spd}\n    sta ${exLo}\n    bcc .${p}_${tag}_chk_r\n    inc ${exHi}\n.${p}_${tag}_chk_r:\n    lda ${exHi}\n    beq .${p}_${tag}_osc\n    lda ${exLo}\n    cmp #$30\n    bcc .${p}_${tag}_osc\n    lda #$01\n    sta ${edir}\n    jmp .${p}_${tag}_osc\n.${p}_${tag}_go_left:\n    sec\n    lda ${exLo}\n    sbc #${spd}\n    sta ${exLo}\n    bcs .${p}_${tag}_chk_l\n    dec ${exHi}\n.${p}_${tag}_chk_l:\n    lda ${exHi}\n    bne .${p}_${tag}_osc\n    lda ${exLo}\n    cmp #28\n    bcs .${p}_${tag}_osc\n    lda #$00\n    sta ${edir}\n.${p}_${tag}_osc:\n${
              pattern === 'sine_wave'
                ? `    lda ${P}_FRAME\n    and #$20\n    beq .${p}_${tag}_sin_up\n    lda ${ey}\n    cmp #155\n    bcs .${p}_${tag}_sync\n    inc ${ey}\n    jmp .${p}_${tag}_sync\n.${p}_${tag}_sin_up:\n    lda ${ey}\n    cmp #68\n    bcc .${p}_${tag}_sync\n    dec ${ey}`
                : pattern === 'march_down'
                ? `    lda ${P}_FRAME\n    and #$3F\n    bne .${p}_${tag}_sync\n    lda ${ey}\n    cmp #185\n    bcc .${p}_${tag}_step_dn\n    lda #76\n    sta ${ey}\n    jmp .${p}_${tag}_sync\n.${p}_${tag}_step_dn:\n    clc\n    adc #8\n    sta ${ey}`
                : `    nop`
            }`;

      const collWithBulletAsm =
        projectileComp && collRules.length > 0
          ? `\n    lda ${P}_BLT_ACT\n    beq .${p}_${tag}_chk_ply\n    lda ${exHi}\n    lsr\n    lda ${exLo}\n    ror\n    sta ZP_TMP_X\n    lda ${ey}\n    sta ZP_TMP_Y\n    lda ${P}_BLT_X_HI\n    lsr\n    lda ${P}_BLT_X_LO\n    ror\n    sta ZP_ARG\n    lda ${P}_BLT_Y\n    sta ZP_ARG2\n    lda #11\n    ldx #16\n    jsr coll_check_aabb\n    beq .${p}_${tag}_chk_ply\n    lda #$00\n    sta ${P}_BLT_ACT\n    lda ${P}_BLT_SLOT\n    jsr sprite_disable\n${emitRuleActions(
              collRules.map((r) => ({
                ...r,
                actions: r.actions.filter((a) => a.type === 'add_score' || a.type === 'play_sfx' || a.type === 'destroy_enemy'),
              })),
              `${tag}_bhit`,
              true
            )}\n    lda #64\n    sta ${exLo}\n    lda #$00\n    sta ${exHi}\n    lda #78\n    sta ${ey}`
          : '';

      const collWithPlayerAsm =
        playerComp && collRules.length > 0
          ? `\n.${p}_${tag}_chk_ply:\n    lda ${exHi}\n    lsr\n    lda ${exLo}\n    ror\n    sta ZP_TMP_X\n    lda ${ey}\n    sta ZP_TMP_Y\n    lda ${P}_PLY_X_HI\n    lsr\n    lda ${P}_PLY_X_LO\n    ror\n    sta ZP_ARG\n    lda ${P}_PLY_Y\n    sta ZP_ARG2\n    lda #10\n    ldx #15\n    jsr coll_check_aabb\n    bne .${p}_${tag}_phit_do\n    jmp .${p}_${tag}_done\n.${p}_${tag}_phit_do:\n${emitRuleActions(collRules, `${tag}_phit`, false)}\n    lda #$38\n    sta ${exLo}\n    lda #$01\n    sta ${exHi}`
          : `.${p}_${tag}_chk_ply:`;

      return `\n    lda ${P}_E${idx}_ACT\n    bne .${p}_${tag}_run\n    jmp .${p}_${tag}_done\n.${p}_${tag}_run:\n${moveCode}\n.${p}_${tag}_sync:\n    lda ${eslot}\n    ldx ${exLo}\n    ldy ${ey}\n    jsr sprite_move\n    lda ${eslot}\n    ldx ${exHi}\n    jsr sprite_set_msb\n${collWithBulletAsm}\n${collWithPlayerAsm}\n.${p}_${tag}_done:`;
    })
    .join('\n');

  const mainContent = `; ${manifest.projectName.toUpperCase()} - ${p}_main.asm
; acme -f cbm -o games/${slug}/${gameFile}.prg -I engine -I games/${slug} games/${slug}/${p}_main.asm
${usesCollision ? 'ENGINE_USE_COLLISION = 1\n' : ''}
* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ${p}_entry

* = $0813
!src "engine.asm"
!src "${p}_config.inc"
${usesSprites ? `\n* = $2000\n!src "${p}_sprites.asm"\n` : ''}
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
    ${usesSprites ? 'jsr sprite_init' : ''}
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
    ${usesSprites ? 'jsr sprite_init' : ''}
    lda #$00
    sta ${P}_SCORE_LO
    sta ${P}_SCORE_HI
    sta ${P}_GOAL_CD
    lda #${P}_INIT_LIVES
    sta ${P}_LIVES
${
  playerComp
    ? `    lda #${P}_PLY_START_X_LO\n    sta ${P}_PLY_X_LO\n    lda #${P}_PLY_START_X_HI\n    sta ${P}_PLY_X_HI\n    lda #${P}_PLY_START_Y\n    sta ${P}_PLY_Y\n    ${playerComp.type === 'PlatformerPlayer' ? `lda #$00\n    sta ${P}_PLY_VY\n    lda #$01\n    sta ${P}_PLY_GROUND` : ''}\n    jsr sprite_alloc\n    sta ${P}_PLY_SLOT\n    ldx #${P}_PLY_BLOCK\n    jsr sprite_set_frame\n    lda ${P}_PLY_SLOT\n    ldx #${P}_PLY_COLOR\n    jsr sprite_set_color\n    lda ${P}_PLY_SLOT\n    ldx ${P}_PLY_X_LO\n    ldy ${P}_PLY_Y\n    jsr sprite_move\n    lda ${P}_PLY_SLOT\n    ldx ${P}_PLY_X_HI\n    jsr sprite_set_msb\n    lda ${P}_PLY_SLOT\n    jsr sprite_enable`
    : ''
}
${
  projectileComp
    ? `    lda #$00\n    sta ${P}_BLT_ACT\n    jsr sprite_alloc\n    sta ${P}_BLT_SLOT\n    ldx #${P}_BLT_BLOCK\n    jsr sprite_set_frame\n    lda ${P}_BLT_SLOT\n    ldx #${P}_BLT_COLOR\n    jsr sprite_set_color`
    : ''
}
${enemyComps
  .map((enm, idx) => {
    const ex = Math.max(24, Math.min(312, Math.round(enm.x)));
    const ey = Math.max(52, Math.min(226, Math.round(enm.y)));
    const colConst = C64_PALETTE[enm.color]?.constant ?? 'COLOR_YELLOW';
    return `    lda #$01\n    sta ${P}_E${idx}_ACT\n    lda #$${(ex & 0xff).toString(16).toUpperCase().padStart(2, '0')}\n    sta ${P}_E${idx}_X_LO\n    lda #${(ex >> 8) & 1}\n    sta ${P}_E${idx}_X_HI\n    lda #${ey}\n    sta ${P}_E${idx}_Y\n    lda #$00\n    sta ${P}_E${idx}_DIR\n    jsr sprite_alloc\n    sta ${P}_E${idx}_SLOT\n    ldx #${enmBlocks[idx]}\n    jsr sprite_set_frame\n    lda ${P}_E${idx}_SLOT\n    ldx #${colConst}\n    jsr sprite_set_color\n    lda ${P}_E${idx}_SLOT\n    ldx ${P}_E${idx}_X_LO\n    ldy ${P}_E${idx}_Y\n    jsr sprite_move\n    lda ${P}_E${idx}_SLOT\n    ldx ${P}_E${idx}_X_HI\n    jsr sprite_set_msb\n    lda ${P}_E${idx}_SLOT\n    jsr sprite_enable`;
  })
  .join('\n')}
${
  usesBonusSystem
    ? `    lda #$00\n    sta ${P}_BONUS_ACT\n    jsr sprite_alloc\n    sta ${P}_BONUS_SLOT\n    ldx #${plyBlockHex}\n    jsr sprite_set_frame\n    lda ${P}_BONUS_SLOT\n    ldx #COLOR_YELLOW\n    jsr sprite_set_color`
    : ''
}
    jsr ${p}_draw_hud
    lda #${P}_STATE_PLAYING
    sta ${P}_STATE
    rts

${p}_draw_hud:
    lda #${P}_TEXT_COLOR
    jsr text_set_color
    lda #${P}_HUD_ROW
    ldx #2
    jsr text_gotoxy
    lda #>${p}_str_score
    ldx #<${p}_str_score
    jsr text_print
    lda ${P}_SCORE_LO
    ldx ${P}_SCORE_HI
    jsr text_print_bcd
    lda #${P}_HUD_ROW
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
${inputReadBlock}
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
    bne .${p}_upd_title_done
.${p}_go_play:
    jsr ${p}_start_game
.${p}_upd_title_done:
    rts

.${p}_upd_play:
${
  playerComp
    ? `    lda #JOY_LEFT\n    jsr input_is_pressed\n    bne .${p}_do_left\n    jmp .${p}_chk_right\n.${p}_do_left:\n    sec\n    lda ${P}_PLY_X_LO\n    sbc #${P}_PLY_SPEED\n    sta ${P}_PLY_X_LO\n    bcs .${p}_clamp_l\n    dec ${P}_PLY_X_HI\n.${p}_clamp_l:\n    lda ${P}_PLY_X_HI\n    bne .${p}_chk_right\n    lda ${P}_PLY_X_LO\n    cmp #24\n    bcs .${p}_chk_right\n    lda #24\n    sta ${P}_PLY_X_LO\n.${p}_chk_right:\n    lda #JOY_RIGHT\n    jsr input_is_pressed\n    bne .${p}_do_right\n    jmp .${p}_chk_vert\n.${p}_do_right:\n    clc\n    lda ${P}_PLY_X_LO\n    adc #${P}_PLY_SPEED\n    sta ${P}_PLY_X_LO\n    bcc .${p}_clamp_r\n    inc ${P}_PLY_X_HI\n.${p}_clamp_r:\n    lda ${P}_PLY_X_HI\n    beq .${p}_chk_vert\n    lda ${P}_PLY_X_LO\n    cmp #$38\n    bcc .${p}_chk_vert\n    lda #$38\n    sta ${P}_PLY_X_LO\n.${p}_chk_vert:\n${
        playerComp.type === 'PlatformerPlayer'
          ? `    lda ${P}_PLY_GROUND\n    beq .${p}_in_air\n    lda #JOY_FIRE\n    ldx #12\n    jsr input_debounce\n    bne .${p}_start_jump\n    lda #JOY_UP\n    jsr input_is_pressed\n    bne .${p}_start_jump\n    jmp .${p}_after_ply_move\n.${p}_start_jump:\n    lda #$00\n    sta ${P}_PLY_GROUND\n    lda #(-${jumpImpulse}) & $FF\n    sta ${P}_PLY_VY\n    lda #SID_SFX_BLIP\n    jsr sid_play_sfx\n.${p}_in_air:\n    clc\n    lda ${P}_PLY_Y\n    adc ${P}_PLY_VY\n    sta ${P}_PLY_Y\n    lda ${P}_FRAME\n    and #$01\n    bne .${p}_chk_floor\n    inc ${P}_PLY_VY\n.${p}_chk_floor:\n    lda ${P}_PLY_Y\n    cmp #${P}_PLY_START_Y\n    bcc .${p}_after_ply_move\n    lda #${P}_PLY_START_Y\n    sta ${P}_PLY_Y\n    lda #$00\n    sta ${P}_PLY_VY\n    lda #$01\n    sta ${P}_PLY_GROUND`
          : playerComp.params.movementAxis === '4way'
          ? `    lda #JOY_UP\n    jsr input_is_pressed\n    beq .${p}_chk_down\n    lda ${P}_PLY_Y\n    sec\n    sbc #${P}_PLY_SPEED\n    cmp #56\n    bcc .${p}_chk_down\n    sta ${P}_PLY_Y\n.${p}_chk_down:\n    lda #JOY_DOWN\n    jsr input_is_pressed\n    beq .${p}_after_ply_move\n    lda ${P}_PLY_Y\n    clc\n    adc #${P}_PLY_SPEED\n    cmp #224\n    bcs .${p}_after_ply_move\n    sta ${P}_PLY_Y`
          : `    nop`
      }\n.${p}_after_ply_move:\n    lda ${P}_PLY_SLOT\n    ldx ${P}_PLY_X_LO\n    ldy ${P}_PLY_Y\n    jsr sprite_move\n    lda ${P}_PLY_SLOT\n    ldx ${P}_PLY_X_HI\n    jsr sprite_set_msb`
    : ''
}
${
  fireRules.length > 0 && playerComp?.type !== 'PlatformerPlayer'
    ? `    lda #JOY_FIRE\n    ldx #10\n    jsr input_debounce\n    bne .${p}_on_fire_do\n    jmp .${p}_after_fire\n.${p}_on_fire_do:\n${
        shouldShootOnFire
          ? `    lda ${P}_BLT_ACT\n    bne .${p}_after_fire\n    lda #$01\n    sta ${P}_BLT_ACT\n    lda ${P}_PLY_X_LO\n    sta ${P}_BLT_X_LO\n    lda ${P}_PLY_X_HI\n    sta ${P}_BLT_X_HI\n    lda ${P}_PLY_Y\n    sec\n    sbc #12\n    sta ${P}_BLT_Y\n    lda ${P}_BLT_SLOT\n    jsr sprite_enable`
          : ''
      }\n${emitRuleActions(fireRules, 'fire', false)}\n.${p}_after_fire:`
    : ''
}
${
  projectileComp
    ? `    lda ${P}_BLT_ACT\n    beq .${p}_after_blt\n    lda ${P}_BLT_Y\n    sec\n    sbc #${P}_BLT_SPEED\n    cmp #52\n    bcs .${p}_blt_alive\n    lda #$00\n    sta ${P}_BLT_ACT\n    lda ${P}_BLT_SLOT\n    jsr sprite_disable\n    jmp .${p}_after_blt\n.${p}_blt_alive:\n    sta ${P}_BLT_Y\n    lda ${P}_BLT_SLOT\n    ldx ${P}_BLT_X_LO\n    ldy ${P}_BLT_Y\n    jsr sprite_move\n    lda ${P}_BLT_SLOT\n    ldx ${P}_BLT_X_HI\n    jsr sprite_set_msb\n.${p}_after_blt:`
    : ''
}
${enemyUpdateAsm}
${
  goalRules.length > 0 && playerComp
    ? `    lda ${P}_GOAL_CD\n    beq .${p}_chk_goal\n    dec ${P}_GOAL_CD\n    jmp .${p}_after_goal\n.${p}_chk_goal:\n    lda ${P}_PLY_Y\n    cmp #72\n    bcs .${p}_after_goal\n    lda #24\n    sta ${P}_GOAL_CD\n${emitRuleActions(goalRules, 'goal', false)}\n.${p}_after_goal:`
    : ''
}
${
  tickRules.length > 0
    ? `    lda ${P}_FRAME\n    and #$3F\n    bne .${p}_after_tick\n${emitRuleActions(tickRules, 'tick', false)}\n.${p}_after_tick:`
    : ''
}
${
  usesBonusSystem && playerComp
    ? `    lda ${P}_BONUS_ACT\n    beq .${p}_after_pickup\n    lda ${P}_BONUS_X_HI\n    lsr\n    lda ${P}_BONUS_X_LO\n    ror\n    sta ZP_TMP_X\n    lda ${P}_BONUS_Y\n    sta ZP_TMP_Y\n    lda ${P}_PLY_X_HI\n    lsr\n    lda ${P}_PLY_X_LO\n    ror\n    sta ZP_ARG\n    lda ${P}_PLY_Y\n    sta ZP_ARG2\n    lda #12\n    ldx #16\n    jsr coll_check_aabb\n    beq .${p}_after_pickup\n    lda #$00\n    sta ${P}_BONUS_ACT\n    lda ${P}_BONUS_SLOT\n    jsr sprite_disable\n${emitRuleActions(pickupRules, 'pickup', false)}\n.${p}_after_pickup:`
    : ''
}
    lda ${P}_LIVES
    bne .${p}_continue_play
${gameOverRules.length > 0 ? emitRuleActions(gameOverRules, 'gameover', false) : ''}
    jsr sprite_hide_all
    lda #${P}_STATE_TITLE
    sta ${P}_STATE
    lda #30
    sta ${P}_WAIT_FIRE
    jsr ${p}_draw_title
    rts

.${p}_continue_play:
${renderCustomHook('update_frame', preservedHooks)}
    jsr ${p}_draw_hud
    jsr sid_tick
    rts

${
  usesBonusSystem
    ? `${p}_spawn_bonus:\n    lda ${P}_BONUS_ACT\n    bne .${p}_sb_done\n    lda #$01\n    sta ${P}_BONUS_ACT\n    lda #140\n    sta ${P}_BONUS_X_LO\n    lda #$00\n    sta ${P}_BONUS_X_HI\n    lda #120\n    sta ${P}_BONUS_Y\n    lda ${P}_BONUS_SLOT\n    ldx ${P}_BONUS_X_LO\n    ldy ${P}_BONUS_Y\n    jsr sprite_move\n    lda ${P}_BONUS_SLOT\n    ldx ${P}_BONUS_X_HI\n    jsr sprite_set_msb\n    lda ${P}_BONUS_SLOT\n    jsr sprite_enable\n.${p}_sb_done:\n    rts\n`
    : ''
}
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

  const files: VirtualFile[] = [
    { id: `${slug}-json`, path: `games/${slug}/project.json`, name: 'project.json', folder: 'game', content: JSON.stringify(manifest, null, 2) },
    { id: `${slug}-main`, path: `games/${slug}/${p}_main.asm`, name: `${p}_main.asm`, folder: 'game', content: mainContent },
    { id: `${slug}-cfg`, path: `games/${slug}/${p}_config.inc`, name: `${p}_config.inc`, folder: 'game', content: configContent },
  ];

  if (usesSprites) {
    const spriteAsm = `* = $2000\n\n${blockEntries
      .map((b, i) => spriteGridToAcmeAsm(b.label, b.pixels, i))
      .join('\n\n')}\n`;
    files.push({ id: `${slug}-spr`, path: `games/${slug}/${p}_sprites.asm`, name: `${p}_sprites.asm`, folder: 'game', content: spriteAsm });
  }

  return {
    id: existingProject?.id ?? slug,
    slug,
    prefix: p,
    title: manifest.projectName,
    description: manifest.description,
    borderColor: manifest.screen.borderColor,
    bgColor: manifest.screen.bgColor,
    textColor: manifest.screen.textColor,
    usesSprites,
    usesSid: true,
    usesInput: true,
    titleLine1: manifest.screen.titleLine1.toUpperCase(),
    titleLine2: manifest.screen.titleLine2.toUpperCase(),
    isBuiltIn: existingProject?.isBuiltIn ?? false,
    files,
  };
}
