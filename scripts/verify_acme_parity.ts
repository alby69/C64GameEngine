#!/usr/bin/env tsx
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  assembleProject,
  convertRgbaToC64Sprite,
  exportC64AssetToAcmeAsm,
  type GameProject,
} from '../src/core/index';
import { loadEngineFilesFromDisk, loadGameFilesFromDisk } from '../src/core/node';

const GAMES = [
  'hello',
  'space-invaders',
  'asteroids',
  'frog',
  'donkey-kong',
  'f1',
  'caverne',
];

function sha256Hex(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function hasAcmeBinary(): boolean {
  try {
    execFileSync('acme', ['--version'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function buildAssetGeneratedTestProject(): GameProject {
  const rgba = new Uint8ClampedArray(24 * 21 * 4);
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 24; x++) {
      const i = (y * 24 + x) * 4;
      const on = x === y || x + y === 20;
      rgba[i] = on ? 255 : 0;
      rgba[i + 1] = on ? 255 : 0;
      rgba[i + 2] = on ? 255 : 0;
      rgba[i + 3] = on ? 255 : 0;
    }
  }
  const spr = convertRgbaToC64Sprite({ width: 24, height: 21, data: rgba }, { mode: 'hires', fit: 'pixel-exact' });
  const asmBlock = exportC64AssetToAcmeAsm(spr.asset, 'pr');
  return {
    id: 'parity-asset',
    slug: 'parity-asset',
    prefix: 'pr',
    title: 'Asset Parity',
    description: 'Asset ASM parity verification',
    borderColor: 0,
    bgColor: 0,
    textColor: 1,
    usesSprites: true,
    usesSid: false,
    usesInput: false,
    titleLine1: 'PARITY',
    titleLine2: 'ASSET',
    files: [
      {
        id: 'pr-main',
        path: 'games/parity-asset/pr_main.asm',
        name: 'pr_main.asm',
        folder: 'game',
        content: `* = $0801
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00
* = $0810
    jmp pr_start
* = $2000
${asmBlock}
* = $2100
pr_start:
    lda $2000
    sta $0400
pr_halt:
    jmp pr_halt
`,
      },
    ],
  };
}

function main(): void {
  const engineFiles = loadEngineFilesFromDisk();
  const acmeAvailable = hasAcmeBinary();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'c64-acme-parity-'));

  let failures = 0;

  try {
    for (const slug of GAMES) {
      const gameDir = path.resolve(process.cwd(), 'games', slug);
      const gameFiles = loadGameFilesFromDisk(gameDir);
      const proj: GameProject = {
        id: slug,
        slug,
        prefix: slug.slice(0, 2),
        title: slug,
        description: slug,
        borderColor: 0,
        bgColor: 0,
        textColor: 1,
        usesSprites: true,
        usesSid: true,
        usesInput: true,
        titleLine1: slug,
        titleLine2: 'TEST',
        files: gameFiles,
      };
      const resA = assembleProject(proj, engineFiles);
      const resB = assembleProject(proj, engineFiles);
      if (!resA.ok || !resB.ok) {
        console.error(`[FAIL] ${slug}: browser assembler failed`, resA.errors);
        failures++;
        continue;
      }
      const hashA = sha256Hex(resA.prgBytes);
      const hashB = sha256Hex(resB.prgBytes);
      if (hashA !== hashB) {
        console.error(`[FAIL] ${slug}: non-deterministic browser assembly (${hashA} !== ${hashB})`);
        failures++;
        continue;
      }

      if (acmeAvailable) {
        const mainFile = gameFiles.find((f) => f.name.endsWith('_main.asm'));
        if (mainFile) {
          const outPrg = path.join(tmpDir, `${slug}.prg`);
          execFileSync(
            'acme',
            ['-f', 'cbm', '-o', outPrg, '-I', 'engine', '-I', `games/${slug}`, `games/${slug}/${mainFile.name}`],
            { stdio: 'pipe' }
          );
          const acmeBytes = new Uint8Array(fs.readFileSync(outPrg));
          const acmeHash = sha256Hex(acmeBytes);
          if (acmeHash !== hashA) {
            console.error(
              `[FAIL] ${slug}: byte mismatch browser (${resA.prgBytes.length}B ${hashA.slice(0, 12)}) vs ACME (${acmeBytes.length}B ${acmeHash.slice(0, 12)})`
            );
            failures++;
            continue;
          }
          console.log(`[OK] ${slug}: byte-for-byte parity (${acmeBytes.length}B, sha256=${hashA.slice(0, 12)})`);
        }
      } else {
        console.log(`[OK] ${slug}: deterministic browser PRG (${resA.prgBytes.length}B, sha256=${hashA.slice(0, 12)})`);
      }
    }

    const assetProj = buildAssetGeneratedTestProject();
    const assetA = assembleProject(assetProj, engineFiles);
    const assetB = assembleProject(assetProj, engineFiles);
    if (!assetA.ok || sha256Hex(assetA.prgBytes) !== sha256Hex(assetB.prgBytes)) {
      console.error('[FAIL] parity-asset failed determinism');
      failures++;
    } else if (acmeAvailable) {
      const asmPath = path.join(tmpDir, 'pr_main.asm');
      const outPrg = path.join(tmpDir, 'pr_main.prg');
      fs.writeFileSync(asmPath, assetProj.files[0].content, 'utf8');
      execFileSync('acme', ['-f', 'cbm', '-o', outPrg, asmPath], { stdio: 'pipe' });
      const acmeBytes = new Uint8Array(fs.readFileSync(outPrg));
      if (sha256Hex(acmeBytes) !== sha256Hex(assetA.prgBytes)) {
        console.error('[FAIL] parity-asset byte mismatch vs ACME');
        failures++;
      } else {
        console.log(`[OK] parity-asset: byte-for-byte parity vs ACME (${acmeBytes.length}B)`);
      }
    } else {
      console.log(`[OK] parity-asset: deterministic PRG (${assetA.prgBytes.length}B)`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (failures > 0) {
    process.exit(1);
  }
}

main();
