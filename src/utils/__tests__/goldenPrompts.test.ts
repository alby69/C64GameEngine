import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { GOLDEN_PROMPTS } from '../../data/goldenPrompts';
import {
  BUILTIN_RESERVED_PREFIXES,
  migrateManifestV1ToV2,
  promptToLegoManifest,
} from '../../data/legoRegistry';
import { assembleProject } from '../acmeAssembler';
import { C64Emulator } from '../c64Emulator';
import { generateProjectFromManifest } from '../legoCodegen';
import { validateManifest } from '../manifestValidator';
import { loadEngineFilesFromDisk } from '../../core/node';
import {
  importCharPadCtmBinary,
  importKoalaBitmapBinary,
  importSpritePadBinary,
} from '../c64AssetIR';
import { validateSafeAssetUrl } from '../safeAssetFetch';

const ENGINE_FILES = loadEngineFilesFromDisk();

describe('Golden Prompts & Pipeline End-to-End (R4.5)', () => {
  it('compiles, validates, assembles and boots all 30 golden prompts cleanly', () => {
    let passed = 0;
    for (const gp of GOLDEN_PROMPTS) {
      const rawManifest = promptToLegoManifest(gp.prompt, BUILTIN_RESERVED_PREFIXES);
      const manifest = migrateManifestV1ToV2(rawManifest);
      expect(manifest.profile?.family, gp.id).toBe(gp.expectedFamily);

      const project = generateProjectFromManifest(manifest);
      const validation = validateManifest(manifest, project, ENGINE_FILES);
      expect(validation.valid, `${gp.id}: ${validation.errors.map((e) => e.message).join('; ')}`).toBe(true);

      const asm = assembleProject(project, ENGINE_FILES);
      expect(asm.ok, `${gp.id} ACME errors`).toBe(true);
      expect(asm.prgBytes.length).toBeGreaterThan(32);

      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      for (let f = 0; f < 15; f++) {
        emu.runFrame();
      }
      const snap = emu.getSnapshot();
      expect(snap.halted, `${gp.id} CPU halted unexpectedly`).toBe(false);
      passed++;
    }
    expect(passed).toBe(54);
  });

  it('verifies curated assets/catalog.json has >= 30 valid entries and zero unknown licenses (R3.3)', () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'assets/catalog.json'), 'utf8');
    const catalog = JSON.parse(raw);
    expect(catalog.assets.length).toBeGreaterThanOrEqual(30);
    for (const entry of catalog.assets) {
      expect(entry.license.id).not.toBe('unknown');
      expect(entry.license.class).not.toBe('unknown');
      expect(entry.hash).toMatch(/^sha256:[a-f0-9]{16,64}$/);
    }
  });

  it('imports SpritePad .spd, Koala .kla, and CharPad .ctm binaries safely (R3.6)', () => {
    // SpritePad v1 ("SPD" + 3 bytes + 1 sprite 64B)
    const spd = new Uint8Array(6 + 64);
    spd[0] = 0x53; spd[1] = 0x50; spd[2] = 0x44;
    spd[3] = 0; spd[4] = 15; spd[5] = 2;
    spd[6] = 0xff;
    spd[6 + 63] = 0x87; // multicolor + yellow (7)
    const spdAssets = importSpritePadBinary(spd, { id: 'hero_spd' });
    expect(spdAssets.length).toBe(1);
    expect(spdAssets[0].mode).toBe('multicolor');
    expect(spdAssets[0].colors.own).toBe(7);

    // Koala 10003B
    const kla = new Uint8Array(10003);
    kla[0] = 0x00; kla[1] = 0x60;
    kla[2 + 8000] = 0x12;
    kla[2 + 9000] = 0x03;
    kla[2 + 10000] = 0x06;
    const klaAsset = importKoalaBitmapBinary(kla, 'nebula');
    expect(klaAsset.kind).toBe('bitmap');
    expect(klaAsset.colors.own).toBe(6);

    // CharPad CTM v5
    const ctm = new Uint8Array(20 + 2 * 8);
    ctm[0] = 0x43; ctm[1] = 0x54; ctm[2] = 0x4d; ctm[3] = 5;
    ctm[4] = 0; ctm[5] = 11; ctm[6] = 15; ctm[8] = 0;
    ctm[10] = 2; ctm[11] = 0;
    ctm[20] = 0b11111111;
    const ctmAsset = importCharPadCtmBinary(ctm, 'dungeon');
    expect(ctmAsset.tiles?.length).toBe(2);
    expect(ctmAsset.tiles?.[0].pixels[0]).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('enforces anti-SSRF and HTTPS allow-list rules in safeAssetFetch (R3.7)', () => {
    expect(validateSafeAssetUrl('https://opengameart.org/content/c64-starfighter').ok).toBe(true);
    expect(validateSafeAssetUrl('http://opengameart.org/file.png').ok).toBe(false);
    expect(validateSafeAssetUrl('https://127.0.0.1/secret').ok).toBe(false);
    expect(validateSafeAssetUrl('https://localhost:3000/api/health').ok).toBe(false);
    expect(validateSafeAssetUrl('https://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateSafeAssetUrl('https://untrusted-site.example.com/asset.png').ok).toBe(false);
  });
});
