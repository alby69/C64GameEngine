#!/usr/bin/env tsx
import fs from 'node:fs';
import path from 'node:path';
import {
  assembleProject,
  buildCrtCartridgeImage,
  buildD64DiskImage,
  C64Emulator,
  checkExportLicenses,
  exportC64AssetToAcmeAsm,
  exportC64SpriteToBinary,
  exportC64SpriteToSpritemateJson,
  generateCreditsText,
  generateProjectFromManifest,
  importRawCharsetBinary,
  importTiledMapJson,
  LegoProjectManifest,
  migrateManifestV1ToV2,
  parseSpritemateJson,
  translateAcmeError,
  validateManifest,
  type C64Asset,
  type GameProject,
} from '../core/index';
import { loadCatalogFromDisk, loadEngineFilesFromDisk, loadGameFilesFromDisk } from '../core/node';

function printHelp(): void {
  console.log(`c64forge — CLI headless per C64GameEngine (@c64/core)

Comandi progetto:
  c64forge validate <manifest.json>
  c64forge generate <manifest.json> [-o <outDir>]
  c64forge assemble <manifestOrGameDir> [-o <out.prg>]
  c64forge test <manifestOrPrg> [--frames 20]
  c64forge export-d64 <manifestOrGameDir> [-o <out.d64>]
  c64forge export-crt <manifestOrGameDir> [-o <out.crt>]

Comandi asset (IR c64asset/1 & catalogo):
  c64forge asset search [query] [--kind sprite|charset|tilemap|screen|bitmap] [--license free-reuse|attribution|own]
  c64forge asset validate <assetOrManifest.json>
  c64forge asset import <input.(spm|tmj|json|bin|chr)> [-o <out.c64asset.json>] [--kind charset] [--id asset_id]
  c64forge asset export <asset.c64asset.json> [--format asm|bin|spm] [-o <outFile>]
  c64forge asset credits <manifest.json> [-o CREDITS.txt]
`);
}

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function resolveSafePath(target: string): string {
  const resolved = path.resolve(process.cwd(), target);
  const rel = path.relative(process.cwd(), resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Percorso non consentito fuori dal workspace: ${target}`);
  }
  return resolved;
}

function loadManifest(manifestPath: string): LegoProjectManifest {
  const raw = fs.readFileSync(resolveSafePath(manifestPath), 'utf8');
  return migrateManifestV1ToV2(JSON.parse(raw));
}

function buildProjectFromInput(inputPath: string): { project: GameProject; manifest?: LegoProjectManifest } {
  const abs = resolveSafePath(inputPath);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    const manifestInDir = path.join(abs, 'project.json');
    if (fs.existsSync(manifestInDir)) {
      const m = loadManifest(path.relative(process.cwd(), manifestInDir));
      return { project: generateProjectFromManifest(m), manifest: m };
    }
    const slug = path.basename(abs);
    const files = loadGameFilesFromDisk(abs);
    const cfg = files.find((f) => f.name.endsWith('_config.inc'));
    const prefix = cfg ? cfg.name.replace(/_config\.inc$/i, '') : slug.slice(0, 3);
    return {
      project: {
        id: slug,
        slug,
        prefix,
        title: slug.toUpperCase(),
        description: `Progetto da cartella ${slug}`,
        borderColor: 0,
        bgColor: 0,
        textColor: 1,
        usesSprites: files.some((f) => f.name.includes('sprites')),
        usesSid: true,
        usesInput: true,
        titleLine1: slug.toUpperCase(),
        titleLine2: 'READY',
        files,
      },
    };
  }
  const m = loadManifest(inputPath);
  return { project: generateProjectFromManifest(m), manifest: m };
}

export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    printHelp();
    return 0;
  }

  const cmd = argv[0];
  const rest = argv.slice(1);
  const engineFiles = loadEngineFilesFromDisk();

  if (cmd === 'validate') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge validate <manifest.json>');
      return 1;
    }
    const manifest = loadManifest(target);
    const proj = generateProjectFromManifest(manifest);
    const res = validateManifest(manifest, proj, engineFiles);
    console.log(
      JSON.stringify(
        {
          valid: res.valid,
          canExportPublic: res.canExportPublic,
          zpUsedBytes: res.zpUsedBytes,
          zpBudgetBytes: res.zpBudgetBytes,
          estimatedSprites: res.estimatedSprites,
          errors: res.errors,
          warnings: res.warnings,
        },
        null,
        2
      )
    );
    return res.valid ? 0 : 2;
  }

  if (cmd === 'generate') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge generate <manifest.json> [-o <outDir>]');
      return 1;
    }
    const manifest = loadManifest(target);
    const proj = generateProjectFromManifest(manifest);
    const res = validateManifest(manifest, proj, engineFiles);
    if (!res.valid) {
      console.error('Manifest non valido:', JSON.stringify(res.errors, null, 2));
      return 2;
    }
    const outDir = resolveSafePath(getFlag(rest, '-o') ?? path.join('dist', proj.slug));
    fs.mkdirSync(outDir, { recursive: true });
    for (const file of proj.files) {
      fs.writeFileSync(path.join(outDir, file.name), file.content, 'utf8');
    }
    const asm = assembleProject(proj, engineFiles);
    if (!asm.ok) {
      for (const e of asm.errors) {
        const human = translateAcmeError(e);
        console.error(`${human.original}\n  -> ${human.summary} (${human.hint})`);
      }
      return 3;
    }
    fs.writeFileSync(path.join(outDir, `${proj.slug}.prg`), asm.prgBytes);
    console.log(`Generati ${proj.files.length} sorgenti e ${proj.slug}.prg (${asm.sizeBytes} byte) in ${outDir}`);
    return 0;
  }

  if (cmd === 'assemble') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge assemble <manifestOrGameDir> [-o <out.prg>]');
      return 1;
    }
    const { project } = buildProjectFromInput(target);
    const asm = assembleProject(project, engineFiles);
    if (!asm.ok) {
      for (const e of asm.errors) {
        const human = translateAcmeError(e);
        console.error(`${human.original}\n  -> ${human.summary}`);
      }
      return 3;
    }
    const outPath = resolveSafePath(getFlag(rest, '-o') ?? `${project.slug}.prg`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, asm.prgBytes);
    console.log(`Assemblato ${outPath}: ${asm.sizeBytes} byte ($${asm.loadAddress.toString(16).toUpperCase()}–$${asm.endAddress.toString(16).toUpperCase()})`);
    return 0;
  }

  if (cmd === 'test') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge test <manifestOrPrg> [--frames 20]');
      return 1;
    }
    const frames = Math.max(1, Math.min(300, Number(getFlag(rest, '--frames') ?? 15)));
    let prgBytes: Uint8Array;
    const abs = resolveSafePath(target);
    if (abs.toLowerCase().endsWith('.prg')) {
      prgBytes = new Uint8Array(fs.readFileSync(abs));
    } else {
      const { project, manifest } = buildProjectFromInput(target);
      if (manifest) {
        const val = validateManifest(manifest, project, engineFiles);
        if (!val.valid) {
          console.error('Validazione fallita:', val.errors);
          return 2;
        }
      }
      const asm = assembleProject(project, engineFiles);
      if (!asm.ok) {
        console.error('Assemblaggio fallito:', asm.errors);
        return 3;
      }
      prgBytes = asm.prgBytes;
    }

    const emu = new C64Emulator();
    emu.loadPrg(prgBytes);
    for (let f = 0; f < frames; f++) {
      emu.runFrame();
    }
    const snap = emu.getSnapshot();
    console.log(
      JSON.stringify(
        {
          ok: snap.illegalOpcode === null,
          framesExecuted: frames,
          pc: `$${snap.pc.toString(16).toUpperCase().padStart(4, '0')}`,
          rasterLine: snap.rasterLine,
          vicBgColor: snap.vicBg,
          vicBorderColor: snap.vicBorder,
          illegalOpcode: snap.illegalOpcode,
        },
        null,
        2
      )
    );
    return snap.illegalOpcode === null ? 0 : 4;
  }

  if (cmd === 'export-d64') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge export-d64 <manifestOrGameDir> [-o <out.d64>]');
      return 1;
    }
    const { project, manifest } = buildProjectFromInput(target);
    if (manifest) {
      const lic = checkExportLicenses(manifest.assets ?? []);
      if (!lic.canExportPublic) {
        console.error('Export pubblico bloccato da regole licenza (LIC-001/002):', lic.issues);
        return 5;
      }
    }
    const asm = assembleProject(project, engineFiles);
    if (!asm.ok) {
      console.error('Assemblaggio fallito:', asm.errors);
      return 3;
    }
    const d64 = buildD64DiskImage(project.title.slice(0, 16), [
      { name: project.slug.slice(0, 16), prgBytes: asm.prgBytes },
    ]);
    const outPath = resolveSafePath(getFlag(rest, '-o') ?? `${project.slug}.d64`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, d64);
    console.log(`Esportato disco D64: ${outPath} (${d64.length} byte)`);
    return 0;
  }

  if (cmd === 'export-crt') {
    const target = rest[0];
    if (!target) {
      console.error('Uso: c64forge export-crt <manifestOrGameDir> [-o <out.crt>]');
      return 1;
    }
    const { project, manifest } = buildProjectFromInput(target);
    if (manifest) {
      const lic = checkExportLicenses(manifest.assets ?? []);
      if (!lic.canExportPublic) {
        console.error('Export pubblico bloccato da regole licenza (LIC-001/002):', lic.issues);
        return 5;
      }
    }
    const asm = assembleProject(project, engineFiles);
    if (!asm.ok) {
      console.error('Assemblaggio fallito:', asm.errors);
      return 3;
    }
    const crt = buildCrtCartridgeImage(project.title, asm.prgBytes);
    const outPath = resolveSafePath(getFlag(rest, '-o') ?? `${project.slug}.crt`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, crt);
    console.log(`Esportata cartuccia CRT: ${outPath} (${crt.length} byte)`);
    return 0;
  }

  if (cmd === 'asset') {
    const sub = rest[0];
    const subArgs = rest.slice(1);

    if (sub === 'search') {
      const catalog = loadCatalogFromDisk();
      const query = (subArgs.find((a: string) => !a.startsWith('-')) ?? '').toLowerCase();
      const kind = getFlag(subArgs, '--kind');
      const licenseClass = getFlag(subArgs, '--license');
      const matches = catalog.assets.filter((item) => {
        if (kind && item.kind !== kind) return false;
        if (licenseClass && item.license.class !== licenseClass) return false;
        if (query) {
          const hay = `${item.id} ${item.title} ${item.author} ${item.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
      console.log(JSON.stringify({ count: matches.length, assets: matches }, null, 2));
      return 0;
    }

    if (sub === 'validate') {
      const target = subArgs[0];
      if (!target) {
        console.error('Uso: c64forge asset validate <assetOrManifest.json>');
        return 1;
      }
      const parsed = JSON.parse(fs.readFileSync(resolveSafePath(target), 'utf8'));
      if (parsed.schema === 'c64asset/1') {
        const asset = parsed as C64Asset;
        const lic = checkExportLicenses([
          {
            id: asset.id,
            title: asset.id,
            license:
              asset.provenance.license.id === 'CC0'
                ? 'cc0'
                : asset.provenance.license.id === 'public-domain'
                ? 'public-domain'
                : asset.provenance.license.id.startsWith('CC-BY-SA')
                ? 'cc-by-sa'
                : asset.provenance.license.id.startsWith('CC-BY')
                ? 'cc-by'
                : asset.provenance.license.id === 'own'
                ? 'original'
                : 'unknown',
            author: asset.provenance.author,
            url: asset.provenance.source.url,
          },
        ]);
        console.log(JSON.stringify({ constraints: asset.constraints, licenseCheck: lic }, null, 2));
        return asset.constraints.status === 'error' ? 2 : 0;
      }
      const manifest = migrateManifestV1ToV2(parsed);
      const lic = checkExportLicenses(manifest.assets ?? []);
      console.log(JSON.stringify(lic, null, 2));
      return lic.canExportPublic ? 0 : 2;
    }

    if (sub === 'import') {
      const target = subArgs[0];
      if (!target) {
        console.error('Uso: c64forge asset import <input.(spm|tmj|json|bin|chr)> [-o <out.c64asset.json>]');
        return 1;
      }
      const abs = resolveSafePath(target);
      const ext = path.extname(abs).toLowerCase();
      const id = getFlag(subArgs, '--id') ?? path.basename(abs, ext).replace(/[^a-z0-9_]/gi, '_');
      let asset: C64Asset;
      if (ext === '.spm') {
        const list = parseSpritemateJson(fs.readFileSync(abs, 'utf8'));
        asset = list[0];
      } else if (ext === '.bin' || ext === '.chr') {
        const bytes = new Uint8Array(fs.readFileSync(abs));
        asset = importRawCharsetBinary(bytes, { id });
      } else if (ext === '.tmj' || ext === '.json') {
        asset = importTiledMapJson(fs.readFileSync(abs, 'utf8'), id);
      } else {
        console.error(`Formato non supportato da CLI headless: ${ext}`);
        return 1;
      }
      const outPath = getFlag(subArgs, '-o');
      const jsonOut = JSON.stringify(asset, null, 2);
      if (outPath) {
        fs.writeFileSync(resolveSafePath(outPath), jsonOut, 'utf8');
        console.log(`Scritto IR c64asset/1 in ${outPath}`);
      } else {
        console.log(jsonOut);
      }
      return 0;
    }

    if (sub === 'export') {
      const target = subArgs[0];
      if (!target) {
        console.error('Uso: c64forge asset export <asset.c64asset.json> [--format asm|bin|spm] [-o <outFile>]');
        return 1;
      }
      const asset = JSON.parse(fs.readFileSync(resolveSafePath(target), 'utf8')) as C64Asset;
      const fmt = getFlag(subArgs, '--format') ?? 'asm';
      const outPath = getFlag(subArgs, '-o');
      if (fmt === 'bin') {
        const bin = exportC64SpriteToBinary(asset, true, 0x2000);
        if (outPath) {
          fs.writeFileSync(resolveSafePath(outPath), bin);
          console.log(`Esportato binario PRG ${outPath} (${bin.length} byte)`);
        } else {
          process.stdout.write(bin);
        }
        return 0;
      }
      const text =
        fmt === 'spm'
          ? exportC64SpriteToSpritemateJson([asset])
          : exportC64AssetToAcmeAsm(asset);
      if (outPath) {
        fs.writeFileSync(resolveSafePath(outPath), text, 'utf8');
        console.log(`Esportato ${fmt.toUpperCase()} in ${outPath}`);
      } else {
        console.log(text);
      }
      return 0;
    }

    if (sub === 'credits') {
      const target = subArgs[0];
      if (!target) {
        console.error('Uso: c64forge asset credits <manifest.json> [-o CREDITS.txt]');
        return 1;
      }
      const manifest = loadManifest(target);
      const txt = generateCreditsText(manifest.projectName, manifest.assets ?? [], manifest.credits ?? []);
      const outPath = getFlag(subArgs, '-o');
      if (outPath) {
        fs.writeFileSync(resolveSafePath(outPath), txt, 'utf8');
        console.log(`Generato ${outPath}`);
      } else {
        console.log(txt);
      }
      return 0;
    }
  }

  printHelp();
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('c64forge.ts')) {
  runCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
