import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { GameProject, VirtualFile } from '../../src/core/c64Types.ts';
import { assembleProject } from '../../src/utils/acmeAssembler.ts';
import { translateAcmeError } from '../../src/utils/acmeErrorTranslator.ts';
import { C64Emulator, parseBasicSysEntry } from '../../src/utils/c64Emulator.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function loadEngineFilesFromDisk(): VirtualFile[] {
  const dir = path.join(ROOT, 'engine');
  const entries = fs.readdirSync(dir).filter((f) => f.endsWith('.asm') || f.endsWith('.inc'));
  return entries.map((name) => ({
    id: `disk-eng-${name}`,
    path: `engine/${name}`,
    name,
    folder: 'engine',
    readOnly: true,
    content: fs.readFileSync(path.join(dir, name), 'utf-8'),
  }));
}

function loadGameProjectFromDisk(slug: string): GameProject {
  const dir = path.join(ROOT, 'games', slug);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf-8')) as {
    prefix?: string;
    projectName?: string;
    description?: string;
  };
  const files: VirtualFile[] = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.asm') || f.endsWith('.inc'))
    .map((name) => ({
      id: `disk-${slug}-${name}`,
      path: `games/${slug}/${name}`,
      name,
      folder: 'game',
      content: fs.readFileSync(path.join(dir, name), 'utf-8'),
    }));

  return {
    id: `disk-${slug}`,
    slug,
    prefix: manifest.prefix ?? slug,
    title: manifest.projectName ?? slug,
    description: manifest.description ?? '',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: true,
    usesInput: true,
    titleLine1: '',
    titleLine2: '',
    isBuiltIn: true,
    files,
  };
}

const GAME_SLUGS = [
  'asteroids',
  'caverne',
  'donkey-kong',
  'f1',
  'frog',
  'hello',
  'pipe-mania',
  'space-invaders',
];

test('parseBasicSysEntry risolve dinamicamente SYS 2061, SYS 2064 e indirizzi raw', () => {
  const makeStubPrg = (sysAddr: number) => {
    const digits = Array.from(String(sysAddr), (c) => c.charCodeAt(0));
    return new Uint8Array([0x01, 0x08, 0x0b, 0x08, 0x0a, 0x00, 0x9e, ...digits, 0x00, 0x00, 0x00, 0xea]);
  };

  assert.equal(parseBasicSysEntry(makeStubPrg(2061)), 0x080d);
  assert.equal(parseBasicSysEntry(makeStubPrg(2064)), 0x0810);
  assert.equal(parseBasicSysEntry(new Uint8Array([0x09, 0x80, 0xea, 0x00])), 0x8009);
});

test('Tutti gli 8 giochi si assemblano deterministicamente e girano su CPU 6502 reale', () => {
  const engineFiles = loadEngineFilesFromDisk();
  assert.ok(engineFiles.length >= 20, 'Servono almeno 20 file engine');

  for (const slug of GAME_SLUGS) {
    const project = loadGameProjectFromDisk(slug);
    const r1 = assembleProject(project, engineFiles);
    assert.equal(
      r1.ok,
      true,
      `Errore assemblaggio ${slug}: ${r1.errors.map((e) => `${e.file}:${e.line} ${e.message}`).join('; ')}`
    );
    assert.equal(r1.errors.length, 0);
    assert.equal(r1.loadAddress, 0x0801);
    assert.ok(r1.prgBytes.length > 40, `${slug} PRG troppo piccolo: ${r1.prgBytes.length}`);
    assert.equal(parseBasicSysEntry(r1.prgBytes), 0x0810, `${slug} entry deve essere $0810`);

    // Determinismo byte-per-byte
    const r2 = assembleProject(project, engineFiles);
    assert.deepEqual(r1.prgBytes, r2.prgBytes, `${slug} assemblaggio non deterministico`);

    // Boot + esecuzione reale di 5 frame PAL su C64Emulator
    const emu = new C64Emulator();
    emu.loadPrg(r1.prgBytes);
    for (let f = 0; f < 5; f++) {
      emu.runFrame();
    }
    const snap = emu.getSnapshot();
    assert.equal(snap.illegalOpcode, null, `${slug} ha eseguito opcode illegale`);
    assert.ok(snap.cycles > 5000, `${slug} troppi pochi cicli eseguiti: ${snap.cycles}`);

    const rgba = new Uint8ClampedArray(360 * 240 * 4);
    emu.renderFrameToBuffer(rgba);
    assert.equal(rgba[3], 255);
  }

  // Verifica stato VIC-II e testo scritto in Screen RAM ($0400 + 10*40 + 12 = "ciao") per hello
  const helloProj = loadGameProjectFromDisk('hello');
  const helloAsm = assembleProject(helloProj, engineFiles);
  const emu = new C64Emulator();
  emu.loadPrg(helloAsm.prgBytes);
  emu.runFrame();
  const snap = emu.getSnapshot();
  assert.equal(snap.vicBorder, 0);
  assert.equal(snap.vicBg, 0);
  const msgOffset = 0x0400 + 10 * 40 + 12;
  assert.deepEqual(Array.from(emu.mem.slice(msgOffset, msgOffset + 4)), [3, 9, 1, 15]);
});

test('translateAcmeError traduce errori ACME comuni in italiano', () => {
  const err = translateAcmeError({
    file: 'test_main.asm',
    line: 42,
    message: "Simbolo non definito: 'MISSING_LABEL'",
  });
  assert.ok(err.original.includes('test_main.asm:42'));
  assert.ok(err.summary.length > 10);
  assert.ok(err.hint.length > 10);
});

test('Parita Python c64lib Mini6502Emulator <-> TypeScript C64Emulator sullo stesso PRG', () => {
  const pyScript = `
import base64, json, pathlib, tempfile
from c64lib import C64Game, GameAPI, Simple6502Assembler, Sprite

game = C64Game("ParityTest")
game.disable_interrupts()
game.border_color = 2
game.background_color = 0

spr = Sprite(game.builder, index=0)
spr.enable()
spr.set_color(7)
spr.set_position(x=300, y=140)

with game.main_loop():
    pass

with tempfile.TemporaryDirectory() as td:
    prg_path = pathlib.Path(td) / "parity.prg"
    Simple6502Assembler(game.builder).compile_to_prg(prg_path)
    prg = prg_path.read_bytes()

api = GameAPI.from_bytes(prg)
api.run(max_instructions=200)
pos = api.sprite_pos(0)

out = {
    "prgBase64": base64.b64encode(prg).decode("ascii"),
    "border": api.peek(0xD020) & 0x0F,
    "bg": api.peek(0xD021) & 0x0F,
    "sprEnable": api.peek(0xD015),
    "spr0": pos,
}
print(json.dumps(out))
`;

  const raw = execFileSync('python3', ['-c', pyScript], {
    cwd: ROOT,
    env: { ...process.env, PYTHONPATH: path.join(ROOT, 'src') },
    encoding: 'utf-8',
  });
  const pyOut = JSON.parse(raw.trim()) as {
    prgBase64: string;
    border: number;
    bg: number;
    sprEnable: number;
    spr0: { enabled: boolean; x: number; y: number; color: number };
  };

  const prgBytes = new Uint8Array(Buffer.from(pyOut.prgBase64, 'base64'));
  assert.equal(parseBasicSysEntry(prgBytes), 0x080d, 'PRG c64lib deve avviare da SYS 2061 ($080D)');

  const tsEmu = new C64Emulator();
  tsEmu.loadPrg(prgBytes);
  tsEmu.runFrame();

  const tsSnap = tsEmu.getSnapshot();
  const tsSprites = tsEmu.getHardwareSprites();

  assert.equal(tsSnap.illegalOpcode, null);
  assert.equal(tsSnap.vicBorder, pyOut.border);
  assert.equal(tsSnap.vicBg, pyOut.bg);
  assert.equal(tsSnap.sprEnable, pyOut.sprEnable);
  assert.equal(tsSprites[0].enabled, pyOut.spr0.enabled);
  assert.equal(tsSprites[0].x, pyOut.spr0.x);
  assert.equal(tsSprites[0].y, pyOut.spr0.y);
  assert.equal(tsSprites[0].color, pyOut.spr0.color);
});
