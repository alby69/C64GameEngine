#!/usr/bin/env tsx
/**
 * Server MCP (Model Context Protocol over stdio JSON-RPC 2.0) per c64forge (R5.1, R3.12).
 * Espone tool headless per agenti esterni: validate, generate, assemble, test, export_d64, asset_search, asset_credits.
 */
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assembleProject,
  buildD64DiskImage,
  C64Emulator,
  generateCreditsText,
  generateProjectFromManifest,
  migrateManifestV1ToV2,
  validateManifest,
} from '../core/index';
import { loadCatalogFromDisk, loadEngineFilesFromDisk } from '../core/node';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, any>;
}

const MCP_TOOLS = [
  {
    name: 'validate',
    description: 'Valida un manifest JSON C64GameEngine v2 (budget ZP, sprite slot, licenze, segmento ACME).',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: { manifest: { type: 'object' } },
    },
  },
  {
    name: 'generate',
    description: 'Genera i sorgenti Assembly 6502 deterministici da un manifest Lego v2.',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: { manifest: { type: 'object' } },
    },
  },
  {
    name: 'assemble',
    description: 'Compila un manifest Lego v2 in binario .PRG C64 tramite l assemblatore ACME integrato.',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: { manifest: { type: 'object' } },
    },
  },
  {
    name: 'test',
    description: 'Compila ed esegue smoke-test su emulatore 6502 per N frame verificando assenza di opcode illegali.',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: {
        manifest: { type: 'object' },
        frames: { type: 'integer', default: 20 },
      },
    },
  },
  {
    name: 'export_d64',
    description: 'Genera un immagine disco Commodore 1541 (.D64) in base64 a partire dal manifest.',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: { manifest: { type: 'object' } },
    },
  },
  {
    name: 'asset_search',
    description: 'Cerca nel catalogo curato assets/catalog.json per query, tipo o classe di licenza.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        kind: { type: 'string' },
        licenseClass: { type: 'string' },
      },
    },
  },
  {
    name: 'asset_credits',
    description: 'Genera il testo CREDITS.txt dalle attribuzioni degli asset nel manifest.',
    inputSchema: {
      type: 'object',
      required: ['manifest'],
      properties: { manifest: { type: 'object' } },
    },
  },
];

function respond(id: string | number | null | undefined, result: unknown) {
  if (id === undefined) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
}

function respondError(id: string | number | null | undefined, code: number, message: string) {
  if (id === undefined) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } })}\n`);
}

function handleToolCall(name: string, args: Record<string, any>) {
  const engineFiles = loadEngineFilesFromDisk();

  switch (name) {
    case 'validate': {
      const m = migrateManifestV1ToV2(args.manifest);
      const proj = generateProjectFromManifest(m);
      const validation = validateManifest(m, proj, engineFiles);
      return { content: [{ type: 'text', text: JSON.stringify(validation, null, 2) }] };
    }
    case 'generate': {
      const m = migrateManifestV1ToV2(args.manifest);
      const proj = generateProjectFromManifest(m);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                slug: proj.slug,
                prefix: proj.prefix,
                files: proj.files.map((f) => ({ path: f.path, bytes: f.content.length, content: f.content })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
    case 'assemble': {
      const m = migrateManifestV1ToV2(args.manifest);
      const proj = generateProjectFromManifest(m);
      const asm = assembleProject(proj, engineFiles);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: asm.ok,
                loadAddress: asm.loadAddress,
                sizeBytes: asm.sizeBytes,
                errors: asm.errors,
                prgBase64: Buffer.from(asm.prgBytes).toString('base64'),
              },
              null,
              2
            ),
          },
        ],
      };
    }
    case 'test': {
      const m = migrateManifestV1ToV2(args.manifest);
      const proj = generateProjectFromManifest(m);
      const asm = assembleProject(proj, engineFiles);
      if (!asm.ok) {
        return { content: [{ type: 'text', text: JSON.stringify({ ok: false, errors: asm.errors }) }], isError: true };
      }
      const frames = Math.max(1, Math.min(300, Number(args.frames ?? 20)));
      const emu = new C64Emulator();
      emu.loadPrg(asm.prgBytes);
      for (let i = 0; i < frames; i++) emu.runFrame();
      const snap = emu.getSnapshot();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: !snap.halted, framesRun: frames, pc: snap.pc, halted: snap.halted }, null, 2),
          },
        ],
      };
    }
    case 'export_d64': {
      const m = migrateManifestV1ToV2(args.manifest);
      const proj = generateProjectFromManifest(m);
      const asm = assembleProject(proj, engineFiles);
      if (!asm.ok) {
        return { content: [{ type: 'text', text: JSON.stringify({ ok: false, errors: asm.errors }) }], isError: true };
      }
      const d64 = buildD64DiskImage(proj.title, [{ name: proj.slug, prgBytes: asm.prgBytes }]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: true, bytes: d64.length, d64Base64: Buffer.from(d64).toString('base64') }),
          },
        ],
      };
    }
    case 'asset_search': {
      const catalog = loadCatalogFromDisk();
      const q = String(args.query || '').toLowerCase();
      const kind = args.kind ? String(args.kind) : null;
      const lic = args.licenseClass ? String(args.licenseClass) : null;
      const matches = catalog.assets.filter((item) => {
        if (kind && item.kind !== kind) return false;
        if (lic && item.license.class !== lic) return false;
        if (q) {
          const hay = `${item.id} ${item.title} ${item.author} ${item.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      return { content: [{ type: 'text', text: JSON.stringify({ count: matches.length, assets: matches }, null, 2) }] };
    }
    case 'asset_credits': {
      const m = migrateManifestV1ToV2(args.manifest);
      const text = generateCreditsText(m.projectName, m.assets ?? [], m.credits);
      return { content: [{ type: 'text', text }] };
    }
    default:
      throw new Error(`Tool MCP sconosciuto: ${name}`);
  }
}

export function startMcpServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req: JsonRpcRequest;
    try {
      req = JSON.parse(trimmed);
    } catch {
      respondError(null, -32700, 'Parse error');
      return;
    }

    try {
      if (req.method === 'initialize') {
        respond(req.id, {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'c64forge-mcp', version: '1.0.0' },
        });
      } else if (req.method === 'tools/list') {
        respond(req.id, { tools: MCP_TOOLS });
      } else if (req.method === 'tools/call') {
        const toolName = String(req.params?.name || '');
        const toolArgs = (req.params?.arguments || {}) as Record<string, any>;
        respond(req.id, handleToolCall(toolName, toolArgs));
      } else if (req.method === 'notifications/initialized') {
        // notification, no response required
      } else {
        respondError(req.id, -32601, `Method not found: ${req.method}`);
      }
    } catch (err: any) {
      respondError(req.id, -32000, err?.message || 'Internal error');
    }
  });
}

// Avvia automaticamente solo se eseguito come entrypoint CLI
const currentFile = fileURLToPath(import.meta.url);
const isDirectRun =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(currentFile);

if (isDirectRun) {
  startMcpServer();
}
