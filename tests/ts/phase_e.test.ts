import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAR_BANK_SIZE,
  CHAR_SIZE,
  SPRITE_H,
  SPRITE_MC_W,
  SPRITE_W,
  createDefaultAssets,
  formatCharsetBytes,
  formatSpriteBytes,
} from '../../src/lib/assetTypes.ts';
import {
  resampleRgba,
  rgbToC64ColorIndex,
  rgbaToCharGlyphs,
  rgbaToSpriteAsset,
} from '../../src/lib/pngToC64.ts';
import {
  PROJECT_ARCHIVE_SCHEMA,
  parseProjectArchive,
  serializeProjectArchive,
} from '../../src/lib/projectArchive.ts';

test('rgbToC64ColorIndex mappa colori RGB su indici Pepto VIC-II corretti', () => {
  assert.equal(rgbToC64ColorIndex(0, 0, 0), 0); // Nero
  assert.equal(rgbToC64ColorIndex(255, 255, 255), 1); // Bianco
  assert.equal(rgbToC64ColorIndex(46, 44, 155), 6); // Blu C64
  assert.equal(rgbToC64ColorIndex(237, 241, 113), 7); // Giallo C64
});

test('rgbaToSpriteAsset converte immagini arbitrarie in sprite 24x21 Hi-Res e 12x21 Multicolor da 64 byte', () => {
  // Immagine 48x42 (2x sprite) con croce bianca/gialla/rossa su sfondo trasparente
  const w = 48;
  const h = 42;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4;
      if (x >= 16 && x < 32 && y >= 8 && y < 34) {
        if (y < 16) {
          rgba[off] = 255;
          rgba[off + 1] = 255;
          rgba[off + 2] = 255;
          rgba[off + 3] = 255;
        } else if (y < 24) {
          rgba[off] = 117;
          rgba[off + 1] = 206;
          rgba[off + 2] = 200;
          rgba[off + 3] = 255;
        } else {
          rgba[off] = 129;
          rgba[off + 1] = 51;
          rgba[off + 2] = 56;
          rgba[off + 3] = 255;
        }
      }
    }
  }

  const hiRes = rgbaToSpriteAsset(rgba, w, h, { name: 'hero_icon', multicolor: false });
  assert.equal(hiRes.multicolor, false);
  assert.equal(hiRes.pixels.length, SPRITE_H);
  assert.equal(hiRes.pixels[0].length, SPRITE_W);
  assert.equal(formatSpriteBytes(hiRes).length, 64);
  assert.ok(hiRes.pixels[10][12] === 1);
  assert.equal(hiRes.pixels[0][0], 0);

  const mc = rgbaToSpriteAsset(rgba, w, h, { name: 'hero_mc', multicolor: true });
  assert.equal(mc.multicolor, true);
  assert.equal(mc.pixels.length, SPRITE_H);
  assert.equal(mc.pixels[0].length, SPRITE_MC_W);
  assert.equal(formatSpriteBytes(mc).length, 64);
  const usedBuckets = new Set(mc.pixels.flat());
  assert.ok(usedBuckets.has(0));
  assert.ok(usedBuckets.size >= 3, 'Multicolor deve distinguere almeno 2 colori oltre lo sfondo');
});

test('rgbaToCharGlyphs suddivide un tileset PNG in glifi 8x8 compatibili con CharPad', () => {
  // Tileset 16x8 (2 glifi affiancati): primo glifo pieno bianco, secondo a scacchiera
  const w = 16;
  const h = 8;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4;
      const lit = x < 8 ? true : (x + y) % 2 === 0;
      if (lit) {
        rgba[off] = 255;
        rgba[off + 1] = 255;
        rgba[off + 2] = 255;
        rgba[off + 3] = 255;
      }
    }
  }

  const glyphs = rgbaToCharGlyphs(rgba, w, h, { baseName: 'tile' });
  assert.equal(glyphs.length, 2);
  assert.equal(glyphs[0].pixels.length, CHAR_SIZE);
  assert.equal(glyphs[1].pixels[0].length, CHAR_SIZE);
  assert.deepEqual(formatCharsetBytes(glyphs), [
    255, 255, 255, 255, 255, 255, 255, 255,
    0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55,
  ]);
  const resampled = resampleRgba(rgba, w, h, 8, 8);
  assert.equal(resampled.length, 8 * 8 * 4);
});

test('projectArchive serializza e ripristina in sicurezza .c64studio.json con validazione schema', () => {
  const assets = createDefaultAssets();
  assets.screen.name = 'galassia_02';
  const customFile = {
    path: 'examples/galassia_02.py',
    language: 'python' as const,
    group: 'examples' as const,
    description: 'Livello custom',
    content: 'print("ok")',
  };

  const json = serializeProjectArchive({
    projectName: 'Star Runner Custom',
    assets,
    files: [customFile],
    defaultPaths: new Set(['README.md']),
    notebookNotes: '# Appunti\nVelocita scroll = 2px',
  });

  const restored = parseProjectArchive(json);
  assert.equal(restored.schema, PROJECT_ARCHIVE_SCHEMA);
  assert.equal(restored.projectName, 'Star Runner Custom');
  assert.equal(restored.assets.screen.name, 'galassia_02');
  assert.equal(restored.assets.chars.length, CHAR_BANK_SIZE);
  assert.equal(restored.customFiles.length, 1);
  assert.equal(restored.customFiles[0].path, 'examples/galassia_02.py');
  assert.ok(restored.notebookNotes.includes('Velocita scroll'));

  assert.throws(() => parseProjectArchive('{bad'), /JSON/);
  assert.throws(() => parseProjectArchive('{"schema":"altro"}'), /Schema archivio non riconosciuto/);
});
