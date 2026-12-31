import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { VirtualFile } from '../../src/core/c64Types.ts';
import {
  BLOCKLY_PRESETS,
  WorkspaceBlock,
  generateBlocklyAcmeProject,
  generateBlocklyPythonCode,
} from '../../src/data/blocklyCatalog.ts';
import { assembleProject } from '../../src/utils/acmeAssembler.ts';
import { C64Emulator, parseBasicSysEntry } from '../../src/utils/c64Emulator.ts';
import {
  SID_SONG_PRESETS,
  generateAcmeMusicAsm,
  generatePythonSidScript,
  noteToSidWord,
} from '../../src/utils/sidAudio.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function loadEngineFilesFromDisk(): VirtualFile[] {
  const dir = path.join(ROOT, 'engine');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.asm') || f.endsWith('.inc'))
    .map((name) => ({
      id: `disk-eng-${name}`,
      path: `engine/${name}`,
      name,
      folder: 'engine',
      readOnly: true,
      content: fs.readFileSync(path.join(dir, name), 'utf-8'),
    }));
}

test('noteToSidWord coincide al bit con Python MIDINoteTable.note_to_sid_freq', () => {
  const notes = ['C-2', 'C#3', 'A-4', 'F#4', 'G-5', '---'];
  const pyOut = execFileSync(
    'python3',
    [
      '-c',
      `import json; from c64lib import MIDINoteTable; print(json.dumps([MIDINoteTable.note_to_sid_freq(n) for n in ${JSON.stringify(notes)}]))`,
    ],
    {
      cwd: ROOT,
      env: { ...process.env, PYTHONPATH: path.join(ROOT, 'src') },
      encoding: 'utf-8',
    }
  );
  const pyFreqs = JSON.parse(pyOut.trim()) as number[];
  const tsFreqs = notes.map((n) => noteToSidWord(n));
  assert.deepEqual(tsFreqs, pyFreqs);
});

test('generateAcmeMusicAsm produce triplette valide compatibili con music_player.asm', () => {
  const asm = generateAcmeMusicAsm(SID_SONG_PRESETS[0], 1);
  assert.ok(asm.includes('ENGINE_USE_MUSIC = 1'));
  assert.ok(asm.includes('sid_song_track:'));
  assert.ok(asm.includes('!byte $00, $00, $FF'));
});

test('SID Studio generatePythonSidScript compila realmente con c64lib ed esegue su C64Emulator', () => {
  const pyCode = generatePythonSidScript(SID_SONG_PRESETS[0]);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'c64lib-sid-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'dist'));
    const scriptPath = path.join(tmpDir, 'sid_chiptune.py');
    fs.writeFileSync(scriptPath, pyCode, 'utf-8');

    execFileSync('python3', [scriptPath], {
      cwd: tmpDir,
      env: { ...process.env, PYTHONPATH: path.join(ROOT, 'src') },
      encoding: 'utf-8',
    });

    const prgPath = path.join(tmpDir, 'dist', 'sid_chiptune.prg');
    assert.equal(fs.existsSync(prgPath), true);
    const prgBytes = new Uint8Array(fs.readFileSync(prgPath));
    assert.equal(parseBasicSysEntry(prgBytes), 0x080d);

    const emu = new C64Emulator();
    emu.loadPrg(prgBytes);
    emu.runFrame();
    const snap = emu.getSnapshot();
    assert.equal(snap.illegalOpcode, null);
    assert.equal(emu.mem[0xd418] & 0x0f, SID_SONG_PRESETS[0].masterVolume);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Tutti i preset Visual Blocks compilano sia via ACME engine sia via Python c64lib', () => {
  const engineFiles = loadEngineFilesFromDisk();

  for (const preset of BLOCKLY_PRESETS) {
    const blocks: WorkspaceBlock[] = preset.blocks.map((b, i) => ({
      uid: `t-${preset.id}-${i}`,
      defId: b.defId,
      params: { ...b.params },
    }));

    // 1. Verifica ACME + esecuzione reale su C64Emulator
    const acmeProject = generateBlocklyAcmeProject(blocks);
    const res = assembleProject(acmeProject, engineFiles);
    assert.equal(
      res.ok,
      true,
      `Errore ACME per preset ${preset.id}: ${res.errors.map((e) => e.message).join('; ')}`
    );
    const emu = new C64Emulator();
    emu.loadPrg(res.prgBytes);
    for (let f = 0; f < 3; f++) emu.runFrame();
    assert.equal(emu.getSnapshot().illegalOpcode, null);

    if (preset.id === 'space-ship') {
      const sprites = emu.getHardwareSprites();
      assert.equal(sprites[0].enabled, true);
      assert.equal(sprites[0].x, 168);
      assert.equal(sprites[0].y, 196);
    }

    // 2. Verifica Python c64lib reale
    const pyCode = generateBlocklyPythonCode(blocks);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `c64lib-blk-${preset.id}-`));
    try {
      fs.mkdirSync(path.join(tmpDir, 'dist'));
      const scriptPath = path.join(tmpDir, 'visual_blocks.py');
      fs.writeFileSync(scriptPath, pyCode, 'utf-8');
      execFileSync('python3', [scriptPath], {
        cwd: tmpDir,
        env: { ...process.env, PYTHONPATH: path.join(ROOT, 'src') },
        encoding: 'utf-8',
      });
      const prgBytes = new Uint8Array(
        fs.readFileSync(path.join(tmpDir, 'dist', 'visual_blocks.prg'))
      );
      assert.ok(prgBytes.length > 20);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
});
