import { describe, expect, it } from 'vitest';
import { BUILTIN_PROJECTS, ENGINE_FILES, GameProject } from '../../data/c64Catalog';
import {
  BUILTIN_RESERVED_PREFIXES,
  deriveUniquePrefix,
  GENRE_PROFILES,
  LEGO_TEMPLATES,
  LegoProjectManifest,
  migrateManifestV1ToV2,
  promptToLegoManifest,
} from '../../data/legoRegistry';
import { assembleProject } from '../acmeAssembler';
import { C64Emulator } from '../c64Emulator';
import { buildCrtCartridgeImage } from '../crtBuilder';
import { buildD64DiskImage } from '../d64Builder';
import {
  extractCustomHooks,
  generateProjectFromManifest,
} from '../legoCodegen';
import {
  ENGINE_VERSION,
  SUPPORTED_MANIFEST_SCHEMA_VERSION,
  checkManifestCompatibility,
  validateManifest,
} from '../manifestValidator';
import {
  exportProjectArchiveJson,
  parseImportedProjectArchive,
} from '../projectStorage';
import {
  ALLOWED_LICENSE_CLASSES,
  ALLOWED_LICENSE_IDS,
  AssetCatalogFile,
  RgbaBuffer,
  checkExportLicenses,
  convertRgbaSetToC64Sprites,
  convertRgbaToC64Sprite,
  convertRgbaToC64Tileset,
  exportC64SpriteToAcmeAsm,
  generateCreditsText,
  parseSpritemateJson,
} from '../c64AssetIR';
import catalogJson from '../../../assets/catalog.json';

describe('C64GameEngine Browser Assembler & 6502 Emulator Sanity (R0.5)', () => {
  it('assembles and boots all 7 built-in games without errors or illegal opcodes', () => {
    expect(BUILTIN_PROJECTS.length).toBe(7);

    for (const proj of BUILTIN_PROJECTS) {
      const asm = assembleProject(proj, ENGINE_FILES);
      expect(asm.errors, `Assembly errors in ${proj.slug}: ${JSON.stringify(asm.errors)}`).toEqual([]);
      expect(asm.ok).toBe(true);
      expect(asm.sizeBytes).toBeGreaterThan(100);
      expect(asm.prgBytes.length).toBeGreaterThan(102);

      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      for (let f = 0; f < 4; f++) {
        emu.runFrame();
      }
      const snap = emu.getSnapshot();
      expect(snap.illegalOpcode, `Illegal opcode in ${proj.slug}`).toBeNull();
      expect(snap.cycles).toBeGreaterThan(5000);
    }
  });
});

describe('Engine ABI & Assert Headers (R0.1)', () => {
  it('compiles and executes engine_api.inc and c64assert.inc cleanly with DEBUG_MODE=1', () => {
    const testProj: GameProject = {
      id: 'abi-test',
      slug: 'abi-test',
      prefix: 'ab',
      title: 'ABI Assert Test',
      description: 'Verifica engine_api.inc e c64assert.inc',
      borderColor: 0,
      bgColor: 6,
      textColor: 1,
      usesSprites: false,
      usesSid: false,
      usesInput: false,
      titleLine1: 'ABI TEST',
      titleLine2: 'ASSERT OK',
      files: [
        {
          id: 'abi-main',
          path: 'games/abi-test/ab_main.asm',
          name: 'ab_main.asm',
          folder: 'game',
          content: `
ENGINE_USE_API_TABLE = 1
ENGINE_USE_ASSERT    = 1
DEBUG_MODE           = 1

* = $0801
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp ab_entry

* = $0813
!src "engine.asm"

* = $2400
ab_entry:
    jsr engine_api_vic_init
    lda #$05
    jsr assert_a_nonzero
    lda #$02
    sta ZP_ARG
    lda #$02
    jsr assert_a_eq_arg
    lda #$25
    jsr assert_zp_game_range
    lda #$AA
    sta $03FD
ab_done:
    jmp ab_done
`,
        },
      ],
    };

    const asm = assembleProject(testProj, ENGINE_FILES);
    expect(asm.errors).toEqual([]);
    expect(asm.ok).toBe(true);
    expect(asm.symbols['engine_api_vic_init']).toBeDefined();
    expect(asm.symbols['assert_a_nonzero']).toBeDefined();
    expect(asm.symbols['debug_panic']).toBeDefined();

    const emu = new C64Emulator();
    emu.loadPrg(asm.prgBytes);
    emu.runFrame();
    const snap = emu.getSnapshot();
    expect(snap.illegalOpcode).toBeNull();
    expect(emu.mem[0x03fd]).toBe(0xaa);
  });

  it('halts in debug_panic loop when assert_a_nonzero is called with A=0', () => {
    const panicProj: GameProject = {
      id: 'panic-test',
      slug: 'panic-test',
      prefix: 'pn',
      title: 'Panic Assert Test',
      description: 'Verifica trigger debug_panic su A=0',
      borderColor: 0,
      bgColor: 0,
      textColor: 1,
      usesSprites: false,
      usesSid: false,
      usesInput: false,
      titleLine1: 'PANIC',
      titleLine2: 'TEST',
      files: [
        {
          id: 'pn-main',
          path: 'games/panic-test/pn_main.asm',
          name: 'pn_main.asm',
          folder: 'game',
          content: `
ENGINE_USE_ASSERT = 1
DEBUG_MODE        = 1

* = $0801
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp pn_entry

* = $0813
!src "engine.asm"

* = $2400
pn_entry:
    lda #$00
    jsr assert_a_nonzero
    lda #$55
    sta $03FD
pn_loop:
    jmp pn_loop
`,
        },
      ],
    };

    const asm = assembleProject(panicProj, ENGINE_FILES);
    expect(asm.ok).toBe(true);
    const emu = new C64Emulator();
    emu.loadPrg(asm.prgBytes);
    emu.runFrame();
    expect(emu.mem[0x03fd]).toBe(0x00);
    expect(emu.getSnapshot().pc).toBeGreaterThanOrEqual(asm.symbols['debug_panic']);
  });
});

describe('Manifest v2, GenreProfiles, Validators & Prefixing (R0.6, R1.2–R1.5)', () => {
  it('derives unique prefixes without colliding with reserved repository prefixes', () => {
    const p1 = deriveUniquePrefix('space-invaders', BUILTIN_RESERVED_PREFIXES);
    expect(BUILTIN_RESERVED_PREFIXES.includes(p1)).toBe(false);

    const p2 = deriveUniquePrefix('donkey-kong', BUILTIN_RESERVED_PREFIXES);
    expect(BUILTIN_RESERVED_PREFIXES.includes(p2)).toBe(false);

    const p3 = deriveUniquePrefix('pong-pro', ['pp', 'pon']);
    expect(['pp', 'pon'].includes(p3)).toBe(false);
    expect(p3.length).toBeGreaterThanOrEqual(2);
    expect(p3.length).toBeLessThanOrEqual(5);
  });

  it('defines all 13 game families in GENRE_PROFILES and migrates v1 manifests to v2 cleanly', () => {
    expect(Object.keys(GENRE_PROFILES).sort()).toEqual([
      'adventure',
      'arcade',
      'breakout',
      'crosser',
      'maze',
      'paddle',
      'platformer',
      'puzzle',
      'racing',
      'scrolling-platformer',
      'scrolling-shooter',
      'shooter',
      'sports',
    ]);

    const v1Manifest: LegoProjectManifest = {
      ...LEGO_TEMPLATES[0].defaultManifest,
      schemaVersion: 1,
      profile: undefined,
      progression: undefined,
    };
    const v2 = migrateManifestV1ToV2(v1Manifest);
    expect(v2.schemaVersion).toBe(2);
    expect(v2.profile?.family).toBe('shooter');
    expect(v2.progression?.lives).toBe(3);
  });

  it('validates all templates cleanly and catches ZP overflow, >8 sprites, and unknown asset licenses', () => {
    for (const tpl of LEGO_TEMPLATES) {
      const proj = generateProjectFromManifest(tpl.defaultManifest);
      const res = validateManifest(tpl.defaultManifest, proj, ENGINE_FILES);
      expect(res.valid, `Template ${tpl.id} validation errors: ${JSON.stringify(res.errors)}`).toBe(true);
      expect(res.zpUsedBytes).toBeLessThanOrEqual(96);
    }

    const overflowManifest = migrateManifestV1ToV2(LEGO_TEMPLATES[0].defaultManifest);
    for (let i = 0; i < 20; i++) {
      overflowManifest.components.push({
        id: `extra_${i}`,
        type: 'SwarmSpawner',
        label: `Extra ${i}`,
        x: 100,
        y: 100,
        color: 7,
        spriteSlot: (i % 6) + 2,
        params: { speed: 2 },
      });
    }
    overflowManifest.assets = [
      { id: 'a1', kind: 'sprite', title: 'Alien PNG', license: 'unknown' },
    ];
    const invalidRes = validateManifest(overflowManifest);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.some((e) => e.code === 'ZP_BUDGET_EXCEEDED')).toBe(true);
    expect(invalidRes.errors.some((e) => e.code === 'SPRITE_MUX_REQUIRED')).toBe(true);
    expect(invalidRes.warnings.some((w) => w.code === 'LIC-001')).toBe(true);
    expect(invalidRes.canExportPublic).toBe(false);
  });
});

describe('Lego Codegen, Custom Hooks & Rules (R1.6, R1.8)', () => {
  it('assembles and runs all 5 Lego templates in the C64 emulator', () => {
    for (const tpl of LEGO_TEMPLATES) {
      const proj = generateProjectFromManifest(tpl.defaultManifest);
      const asm = assembleProject(proj, ENGINE_FILES);
      expect(asm.errors, `Template ${tpl.id} ASM error: ${JSON.stringify(asm.errors)}`).toEqual([]);
      expect(asm.ok).toBe(true);

      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      emu.runFrame();
      emu.runFrame();
      expect(emu.getSnapshot().illegalOpcode).toBeNull();
    }
  });

  it('preserves ; @custom-begin/end blocks across manifest edits and code regeneration', () => {
    const manifest = promptToLegoManifest('sparatutto veloce navicella ciano');
    const firstProj = generateProjectFromManifest(manifest);
    const mainFile = firstProj.files.find((f) => f.name.endsWith('_main.asm'))!;
    expect(mainFile.content).toContain('; @custom-begin init');
    expect(mainFile.content).toContain('; @custom-begin update_frame');
    expect(mainFile.content).toContain('; @custom-begin subroutines');

    const editedContent = mainFile.content
      .replace(
        '; @custom-begin init\n; @custom-end init',
        '; @custom-begin init\n    lda #$42\n    sta $03FE\n; @custom-end init'
      )
      .replace(
        '; @custom-begin update_frame\n; @custom-end update_frame',
        '; @custom-begin update_frame\n    inc $03FF\n; @custom-end update_frame'
      );

    const editedProject: GameProject = {
      ...firstProj,
      files: firstProj.files.map((f) => (f.id === mainFile.id ? { ...f, content: editedContent } : f)),
    };

    const updatedManifest: LegoProjectManifest = {
      ...manifest,
      screen: { ...manifest.screen, titleLine1: 'EDITED STAR DEFENDER' },
    };

    const regenerated = generateProjectFromManifest(updatedManifest, editedProject);
    const regenMain = regenerated.files.find((f) => f.name.endsWith('_main.asm'))!;
    const hooks = extractCustomHooks(regenMain.content);

    expect(hooks.init).toContain('lda #$42');
    expect(hooks.init).toContain('sta $03FE');
    expect(hooks.update_frame).toContain('inc $03FF');
    expect(regenMain.content).toContain('!scr "edited star defender", 0');

    const asm = assembleProject(regenerated, ENGINE_FILES);
    expect(asm.errors).toEqual([]);
    expect(asm.ok).toBe(true);
  });

  it('compiles expanded R1.6 rules (on_pickup, on_game_over, spawn_bonus, set_state)', () => {
    const manifest = migrateManifestV1ToV2(LEGO_TEMPLATES[0].defaultManifest);
    manifest.rules.push(
      {
        id: 'r_bonus_spawn',
        enabled: true,
        label: 'Timer -> Spawn Bonus',
        trigger: 'on_timer_tick',
        actions: [{ type: 'spawn_bonus' }],
      },
      {
        id: 'r_pickup_pts',
        enabled: true,
        label: 'Pickup -> +250 + Blip',
        trigger: 'on_pickup',
        actions: [
          { type: 'add_score', value: 250 },
          { type: 'play_sfx', sfxKind: 'blip' },
        ],
      },
      {
        id: 'r_gameover_sfx',
        enabled: true,
        label: 'Game Over -> Explosion + State 0',
        trigger: 'on_game_over',
        actions: [
          { type: 'play_sfx', sfxKind: 'explosion' },
          { type: 'set_state', value: 0 },
        ],
      }
    );

    const proj = generateProjectFromManifest(manifest);
    const asm = assembleProject(proj, ENGINE_FILES);
    expect(asm.errors).toEqual([]);
    expect(asm.ok).toBe(true);
    expect(asm.symbols['sd_spawn_bonus']).toBeDefined();
  });
});

describe('Project Archive JSON & D64 Export (R0.7)', () => {
  it('round-trips project + charset JSON archive and builds standard 174848-byte .d64 images', () => {
    const proj = generateProjectFromManifest(LEGO_TEMPLATES[3].defaultManifest);
    const json = exportProjectArchiveJson(proj);
    const parsed = parseImportedProjectArchive(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.bundle?.project.slug).toBe(proj.slug);
    expect(parsed.bundle?.project.files.length).toBe(proj.files.length);

    const bad = parseImportedProjectArchive('{invalid');
    expect(bad.ok).toBe(false);

    const asm = assembleProject(proj, ENGINE_FILES);
    expect(asm.ok).toBe(true);
    const d64 = buildD64DiskImage(proj.title, [{ name: 'pingpong', prgBytes: asm.prgBytes }]);
    expect(d64.length).toBe(174848);
  });
});

function makeRgba(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): RgbaBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = paint(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { width, height, data };
}

describe('Graphic Asset Pipeline IR, Conversion, Deduplication & Licenses (R3.1, R3.5, R3.6, R3.10, R3.11)', () => {
  it('validates assets/catalog.json against closed license enums (R3.1)', () => {
    const catalog = catalogJson as AssetCatalogFile;
    expect(catalog.schemaVersion).toBe(1);
    expect(catalog.assets.length).toBeGreaterThanOrEqual(5);
    for (const entry of catalog.assets) {
      expect(ALLOWED_LICENSE_CLASSES.has(entry.license.class)).toBe(true);
      expect(ALLOWED_LICENSE_IDS.has(entry.license.id)).toBe(true);
      expect(entry.license.class).not.toBe('unknown');
      expect(entry.hash.startsWith('sha256:')).toBe(true);
    }
  });

  it('preserves opaque Black (#000000) as valid C64 color 0 and only treats alpha < threshold as transparent (L3 fix, R3.10)', () => {
    const buf = makeRgba(24, 21, (x, y) => {
      if (x === 0 && y === 0) return [0, 0, 0, 255]; // Nero opaco reale
      if (x === 1 && y === 0) return [0, 0, 0, 0];   // Trasparente reale
      return [255, 255, 255, 255];
    });
    const res = convertRgbaToC64Sprite(buf, { mode: 'hires', fit: 'pixel-exact', palette: 'pepto' });
    expect(res.pixels[0][0]).toBe(1); // Nero opaco disegnato come pixel pieno
    expect(res.pixels[0][1]).toBe(0); // Alpha=0 trasparente
    expect(res.distinctColors).toBe(2); // Nero + Bianco -> genera errore hires SPR-001
    expect(res.asset.constraints.issues.some((i) => i.code === 'SPR-001')).toBe(true);
  });

  it('optimizes shared MCOL0/MCOL1 across a multicolor sprite set and exports valid ACME ASM (L5/L6 fix, R3.10)', () => {
    const sprA = makeRgba(12, 21, (x) =>
      x < 4 ? [0, 0, 0, 255] : x < 8 ? [255, 255, 255, 255] : [136, 57, 50, 255]
    );
    const sprB = makeRgba(12, 21, (x) =>
      x < 4 ? [0, 0, 0, 255] : x < 8 ? [255, 255, 255, 255] : [103, 182, 189, 255]
    );
    const setRes = convertRgbaSetToC64Sprites(
      [
        { id: 'hero_a', buffer: sprA },
        { id: 'hero_b', buffer: sprB },
      ],
      { mode: 'multicolor', fit: 'pixel-exact' }
    );
    expect(setRes.results.length).toBe(2);
    expect(setRes.results[0].mcol0).toBe(setRes.sharedColors[0]);
    expect(setRes.results[0].mcol1).toBe(setRes.sharedColors[1]);
    expect(setRes.results[1].mcol0).toBe(setRes.sharedColors[0]);
    expect(setRes.results[1].mcol1).toBe(setRes.sharedColors[1]);

    const asmBlock = exportC64SpriteToAcmeAsm(setRes.results[0].asset, 'gm');
    expect(asmBlock).toContain('gm_hero_a:');
    expect(asmBlock).toContain('MCOL0($D025)=');
    expect((asmBlock.match(/!byte /g) ?? []).length).toBe(22); // 21 righe * 3 + 1 byte padding
  });

  it('deduplicates tiles in hires/multicolor tilesets and emits CHR-002 above 256 unique tiles (R3.11)', () => {
    // 16x8 con due tile 8x8 identici -> deduplicato ad 1 solo carattere
    const repeated = makeRgba(16, 8, (x, y) => ((x % 8) === y ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const dedupRes = convertRgbaToC64Tileset(repeated, { mode: 'hires', deduplicate: true });
    expect(dedupRes.cellCols).toBe(2);
    expect(dedupRes.cellRows).toBe(1);
    expect(dedupRes.uniqueCount).toBe(1);
    expect(dedupRes.screenMap[0]).toEqual([0, 0]);

    // 257 tile distinti (17x16 celle = 272 celle) -> supera limite 256 -> CHR-002
    const overflow = makeRgba(17 * 8, 16 * 8, (x, y) => {
      const cellIdx = Math.floor(y / 8) * 17 + Math.floor(x / 8);
      const localBit = (y % 8) * 8 + (x % 8);
      // Codifica binaria dell'indice cella nei primi 9 pixel del tile per garantire unicità
      const on = localBit < 9 ? ((cellIdx >> localBit) & 1) === 1 : false;
      return on ? [255, 255, 255, 255] : [0, 0, 0, 255];
    });
    const ovRes = convertRgbaToC64Tileset(overflow, { mode: 'hires', deduplicate: true });
    expect(ovRes.uniqueCount).toBe(272);
    expect(ovRes.issues.some((i) => i.code === 'CHR-002')).toBe(true);
  });

  it('round-trips Spritemate .spm JSON -> C64Asset -> ACME ASM -> 6502 assembler (R3.6)', () => {
    const spm = JSON.stringify({
      colors: { '0': 0, '1': 15, '3': 2 },
      sprites: [
        {
          name: 'knight_walk',
          color: 7,
          multicolor: true,
          pixels: Array.from({ length: 21 }, (_, r) =>
            Array.from({ length: 12 }, (__, c) => (r === c ? 2 : r % 2 === 0 ? 1 : 0))
          ),
        },
      ],
    });
    const assets = parseSpritemateJson(spm);
    expect(assets.length).toBe(1);
    expect(assets[0].mode).toBe('multicolor');
    expect(assets[0].colors.shared).toEqual([15, 2]);

    const sprAsm = exportC64SpriteToAcmeAsm(assets[0], 'kn');
    const proj: GameProject = {
      id: 'spm-test',
      slug: 'spm-test',
      prefix: 'kn',
      title: 'SPM Roundtrip',
      description: 'Test .spm',
      borderColor: 0,
      bgColor: 0,
      textColor: 1,
      usesSprites: true,
      usesSid: false,
      usesInput: false,
      titleLine1: 'SPM',
      titleLine2: 'OK',
      files: [
        {
          id: 'kn-main',
          path: 'games/spm-test/kn_main.asm',
          name: 'kn_main.asm',
          folder: 'game',
          content: `* = $0801\n!byte $0B,$08,$0A,$00,$9E,$32,$30,$36,$34,$00,$00,$00\n* = $0810\njmp kn_start\n* = $0813\n!src "engine.asm"\n* = $2000\n${sprAsm}\n* = $2400\nkn_start:\n    jsr vic_init\nkn_halt:\n    jmp kn_halt\n`,
        },
      ],
    };
    const asm = assembleProject(proj, ENGINE_FILES);
    expect(asm.errors).toEqual([]);
    expect(asm.ok).toBe(true);
    expect(asm.symbols['kn_knight_walk']).toBe(0x2000);
  });

  it('blocks public export on unknown/restricted licenses and generates CREDITS.txt (R3.5)', () => {
    const blocked = checkExportLicenses([
      { id: 'a1', title: 'Mystery', license: 'unknown' },
      { id: 'a2', title: 'Restricted', license: 'restricted-terms' },
    ]);
    expect(blocked.canExportPublic).toBe(false);
    expect(blocked.issues.some((i) => i.code === 'LIC-001')).toBe(true);
    expect(blocked.issues.some((i) => i.code === 'LIC-002')).toBe(true);

    const allowed = checkExportLicenses([
      { id: 'a3', title: 'Hero Sprite', author: 'PixelArtist', license: 'CC-BY-4.0', url: 'https://example.org/hero' },
    ]);
    expect(allowed.canExportPublic).toBe(true);

    const credits = generateCreditsText('Test Game', [
      { id: 'a3', kind: 'sprite', title: 'Hero Sprite', author: 'PixelArtist', license: 'cc-by', url: 'https://example.org/hero' },
    ]);
    expect(credits).toContain('CREDITS — Test Game');
    expect(credits).toContain('Hero Sprite [a3]');
    expect(credits).toContain('PixelArtist');
  });

  it('supports Bayer 2x2 dithering, errorMask, 64B binary export, .spm round-trip export, raw 2048B charset and Tiled JSON (R3.2, R3.6)', async () => {
    const {
      exportC64SpriteToBinary,
      exportC64SpriteToSpritemateJson,
      importRawCharsetBinary,
      importTiledMapJson,
    } = await import('../c64AssetIR');

    // Ordered 2x2 dithering + errorMask + sampledBuffer
    const grad = makeRgba(24, 21, (x) => [x * 10, x * 10, x * 10, 255]);
    const res = convertRgbaToC64Sprite(grad, { mode: 'multicolor', dither: 'ordered', fit: 'pixel-exact' });
    expect(res.sampledBuffer.width).toBe(12);
    expect(res.errorMask.length).toBe(21);
    expect(res.errorMask[0].length).toBe(12);

    // 64-byte binary + 66-byte PRG load header
    const bin64 = exportC64SpriteToBinary(res.asset, false);
    const bin66 = exportC64SpriteToBinary(res.asset, true, 0x2000);
    expect(bin64.length).toBe(64);
    expect(bin66.length).toBe(66);
    expect(bin66[0]).toBe(0x00);
    expect(bin66[1]).toBe(0x20);

    // Spritemate .spm export round-trip
    const spmOut = exportC64SpriteToSpritemateJson([res.asset]);
    const reparsed = parseSpritemateJson(spmOut);
    expect(reparsed.length).toBe(1);
    expect(reparsed[0].mode).toBe('multicolor');
    expect(reparsed[0].frames?.[0].rows).toEqual(res.pixels);

    // Raw 2048-byte charset binary import
    const rawChr = new Uint8Array(2048);
    rawChr[0] = 0xff;
    rawChr[8] = 0xaa;
    const chrAsset = importRawCharsetBinary(rawChr, { id: 'raw_test' });
    expect(chrAsset.tiles?.length).toBe(256);
    expect(chrAsset.tiles?.[0].pixels[0]).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(chrAsset.tiles?.[1].pixels[0]).toEqual([1, 0, 1, 0, 1, 0, 1, 0]);

    // Tiled JSON map import & MAP-001 overflow check
    const tiledValid = JSON.stringify({
      width: 2,
      height: 2,
      layers: [{ type: 'tilelayer', width: 2, height: 2, data: [1, 2, 1, 3] }],
    });
    const mapAsset = importTiledMapJson(tiledValid);
    expect(mapAsset.screenMap).toEqual([
      [0, 1],
      [0, 2],
    ]);
    expect(mapAsset.constraints.status).toBe('ok');

    const tiledBad = JSON.stringify({
      width: 2,
      height: 1,
      layers: [{ type: 'tilelayer', width: 2, height: 1, data: [1, 300] }],
    });
    const badMap = importTiledMapJson(tiledBad);
    expect(badMap.constraints.issues.some((i) => i.code === 'MAP-001')).toBe(true);
  });

  it('round-trips raw 2048B charset binary, raw 2000B screen binary and ACME export (R3.6, R3.9)', async () => {
    const {
      exportC64CharsetToBinary,
      importRawCharsetBinary,
      exportC64ScreenToRawBinary,
      importRawScreenBinary,
      exportC64AssetToAcmeAsm,
    } = await import('../c64AssetIR');

    const tilePixels = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (__, c) => (r === c ? 1 : 0))
    );
    const binChr = exportC64CharsetToBinary([{ id: 0x60, pixels: tilePixels }], 'hires');
    expect(binChr.length).toBe(2048);
    const parsedChr = importRawCharsetBinary(binChr, { id: 'rt_chr', mode: 'hires' });
    expect(parsedChr.tiles?.find((t) => t.id === 0x60)?.pixels).toEqual(tilePixels);
    expect(exportC64AssetToAcmeAsm(parsedChr, 'rt')).toContain('rt_char_96:');

    const grid = Array.from({ length: 25 }, (_, r) =>
      Array.from({ length: 40 }, (__, c) => ({ charId: (r + c) & 0x7f, color: (c % 15) + 1 }))
    );
    const binScr = exportC64ScreenToRawBinary(grid);
    expect(binScr.length).toBe(2000);
    const parsedScr = importRawScreenBinary(binScr, 'rt_scr');
    expect(parsedScr.kind).toBe('screen');
    expect(parsedScr.screenMap?.[12][20]).toBe(grid[12][20].charId);
    expect(parsedScr.colorMap?.[12][20]).toBe(grid[12][20].color);
    expect(exportC64AssetToAcmeAsm(parsedScr, 'rt')).toContain('rt_rt_scr_chars:');
  });
});

describe('Classic Game Manifests (R1.7, R6.1), ACME Error Translator (R2.10) & SID Audio Catalog (R3.8)', () => {
  it('validates, generates, assembles and boots all 5 classic manifest presets and all 13 families (R1.7, R6.1-R6.9)', async () => {
    const { CLASSIC_MANIFEST_PRESETS, buildManifestForFamily, GENRE_PROFILES } = await import('../../data/legoRegistry');

    for (const [key, manifest] of Object.entries(CLASSIC_MANIFEST_PRESETS)) {
      const proj = generateProjectFromManifest(manifest);
      const val = validateManifest(manifest, proj, ENGINE_FILES);
      expect(val.valid, `Classic manifest ${key} validation errors: ${JSON.stringify(val.errors)}`).toBe(true);

      const asm = assembleProject(proj, ENGINE_FILES);
      expect(asm.errors, `Classic manifest ${key} ASM errors: ${JSON.stringify(asm.errors)}`).toEqual([]);
      expect(asm.ok).toBe(true);

      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      for (let f = 0; f < 4; f++) emu.runFrame();
      expect(emu.getSnapshot().illegalOpcode).toBeNull();
    }

    for (const familyKey of Object.keys(GENRE_PROFILES) as Array<keyof typeof GENRE_PROFILES>) {
      const m = buildManifestForFamily(familyKey);
      expect(m.schemaVersion).toBe(2);
      expect(m.profile?.family).toBe(familyKey);
      const proj = generateProjectFromManifest(m);
      const val = validateManifest(m, proj, ENGINE_FILES);
      expect(val.valid, `Family ${familyKey} errors: ${JSON.stringify(val.errors)}`).toBe(true);
      const asm = assembleProject(proj, ENGINE_FILES);
      expect(asm.ok, `Family ${familyKey} ASM errors: ${JSON.stringify(asm.errors)}`).toBe(true);
      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      for (let f = 0; f < 4; f++) emu.runFrame();
      expect(emu.getSnapshot().illegalOpcode).toBeNull();
    }
  });

  it('translates the 10 most common ACME errors into actionable Italian explanations (R2.10)', async () => {
    const { translateAcmeError } = await import('../acmeErrorTranslator');
    const samples = [
      'Simbolo non definito: my_var',
      'File non trovato: missing.inc',
      'Branch out of range (-140 bytes)',
      'Simbolo già definito nel file',
      'Valore out of range per byte immediato',
      'Syntax error: unexpected token',
      'Sovrapposizione segment in memoria $2000',
      'Errore direttiva !byte malformata',
      'Blocco !ifdef non chiuso',
      'Nessun byte eseguibile in output',
    ];
    for (const message of samples) {
      const human = translateAcmeError({ file: 'test_main.asm', line: 42, message });
      expect(human.summary.length).toBeGreaterThan(10);
      expect(human.summary).not.toBe(message);
      expect(human.hint.length).toBeGreaterThan(10);
    }
  });

  it('provides at least 20 verified CC0/own SID audio presets covering SFX and 3-voice sequences (R3.8)', async () => {
    const { SID_AUDIO_CATALOG } = await import('../sidAudio');
    expect(SID_AUDIO_CATALOG.length).toBeGreaterThanOrEqual(20);
    const sfxCount = SID_AUDIO_CATALOG.filter((p) => p.category === 'sfx').length;
    const musicCount = SID_AUDIO_CATALOG.filter((p) => p.category === 'music' && p.sequence).length;
    expect(sfxCount).toBeGreaterThanOrEqual(12);
    expect(musicCount).toBeGreaterThanOrEqual(6);
    for (const p of SID_AUDIO_CATALOG) {
      expect(['CC0', 'own']).toContain(p.license);
      if (p.sequence) {
        expect(p.sequence.lead.length).toBe(16);
        expect(p.sequence.chord.length).toBe(16);
        expect(p.sequence.bass.length).toBe(16);
      }
    }
  });
});

describe('CRT Cartridge Export (R7.1), Engine Versioning (R7.4) & Roadmap Completion', () => {
  it('builds valid 8KB/16KB VICE/CCS64 .CRT cartridge images with CBM80 autostart signature (R7.1)', () => {
    const proj = generateProjectFromManifest(LEGO_TEMPLATES[0].defaultManifest);
    const asm = assembleProject(proj, ENGINE_FILES);
    expect(asm.ok).toBe(true);

    const crt = buildCrtCartridgeImage(proj.title, asm.prgBytes);
    // 64B CRT header + 16B CHIP header + 8KB/16KB ROM
    expect(crt.length === 64 + 16 + 8192 || crt.length === 64 + 16 + 16384).toBe(true);
    const sig = String.fromCharCode(...crt.slice(0, 16));
    expect(sig).toBe('C64 CARTRIDGE   ');
    const chipSig = String.fromCharCode(...crt.slice(64, 68));
    expect(chipSig).toBe('CHIP');
    // CBM80 autostart magic bytes at ROM +4..+8 (CRT offset 84..88)
    expect(Array.from(crt.slice(84, 89))).toEqual([0xc3, 0xc2, 0xcd, 0x38, 0x30]);
    // Bootloader ends with JMP ($4C) to entry address
    expect(crt.slice(80, 208).includes(0x4c)).toBe(true);

    expect(() => buildCrtCartridgeImage('Empty', new Uint8Array(1))).toThrow();
    expect(() => buildCrtCartridgeImage('TooBig', new Uint8Array(20000))).toThrow();
  });

  it('checks Engine/Schema compatibility and flags unsupported schema or future engine versions (R7.4)', () => {
    expect(ENGINE_VERSION).toBe('2.4.0');
    expect(SUPPORTED_MANIFEST_SCHEMA_VERSION).toBe(2);

    const okReport = checkManifestCompatibility({ schemaVersion: 2, engineVersion: '2.4.0' });
    expect(okReport.compatible).toBe(true);
    expect(okReport.status).toBe('ok');

    const v1Report = checkManifestCompatibility({ schemaVersion: 1, engineVersion: '1.0.0' });
    expect(v1Report.compatible).toBe(true);
    expect(v1Report.status).toBe('migrated');

    const badSchema = checkManifestCompatibility({
      schemaVersion: 99 as unknown as 1 | 2,
      engineVersion: '2.4.0',
    });
    expect(badSchema.compatible).toBe(false);
    expect(badSchema.status).toBe('unsupported');

    const badEngine = checkManifestCompatibility({ schemaVersion: 2, engineVersion: '9.0.0' });
    expect(badEngine.compatible).toBe(false);
    expect(badEngine.status).toBe('unsupported');

    const badManifest: LegoProjectManifest = {
      ...LEGO_TEMPLATES[0].defaultManifest,
      schemaVersion: 99 as unknown as 1 | 2,
    };
    const val = validateManifest(badManifest);
    expect(val.valid).toBe(false);
    expect(val.errors.some((e) => e.code === 'ENGINE_COMPATIBILITY')).toBe(true);
  });

  it('has 0 planned tasks remaining in ROADMAP.md (all R* entries marked Completato)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const md = fs.readFileSync(path.resolve(process.cwd(), 'ROADMAP.md'), 'utf8');
    const rows = md
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^\|\s*R\d+\.\d+\s*\|/.test(l));
    expect(rows.length).toBeGreaterThanOrEqual(40);
    const pending = rows.filter((row) => !/\(Completato\b/i.test(row));
    expect(pending, `Pending roadmap rows: ${pending.join('\n')}`).toEqual([]);
  });
});




