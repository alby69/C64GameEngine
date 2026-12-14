import React, { useMemo, useState } from 'react';
import { Cpu } from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import { AssemblyResult } from '../utils/acmeAssembler';
import { EmulatorSnapshot } from '../utils/c64Emulator';
import { LiveHardwareState } from './monitor/monitorShared';

interface WorkspaceInspectorPanelProps {
  tab: 'hardware' | 'debugger' | 'build';
  activeProject: GameProject;
  assembly: AssemblyResult;
  hwState: LiveHardwareState;
  realCpuSnap: EmulatorSnapshot | null;
  realRamCopy: Uint8Array | null;
  copiedId: string | null;
  onCopy: (text: string, key: string) => void;
}

export const WorkspaceInspectorPanel: React.FC<WorkspaceInspectorPanelProps> = ({
  tab,
  activeProject,
  assembly,
  hwState,
  realCpuSnap,
  realRamCopy,
  copiedId,
  onCopy,
}) => {
  const [dumpRegion, setDumpRegion] = useState<'zp-engine' | 'zp-game' | 'engine-ram' | 'mux' | 'prg'>('zp-game');

  const liveMemoryRows = useMemo(() => {
    const hex2 = (v: number) => (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
    const hex4 = (v: number) => (v & 0xffff).toString(16).toUpperCase().padStart(4, '0');
    const scoreLoBcd = parseInt((hwState.score % 100).toString().padStart(2, '0'), 16) || 0;
    const scoreHiBcd = parseInt((Math.floor(hwState.score / 100) % 100).toString().padStart(2, '0'), 16) || 0;

    const readLiveByte = (addr: number): number => {
      if (realRamCopy && addr >= 0 && addr < realRamCopy.length) {
        return realRamCopy[addr];
      }
      if (activeProject.slug === 'frog') {
        const fu = Math.max(0, Math.min(11, Math.round((hwState.playerY - 8) / 16)));
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 3;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0023) return hwState.playerX & 0xff;
        if (addr === 0x0024) return (hwState.playerX >> 8) & 1;
        if (addr === 0x0025) return fu;
        if (addr === 0x0032) return hwState.lives & 0xff;
        if (addr === 0x0033) return hwState.wave & 0xff;
        if (addr === 0x003e) return scoreLoBcd;
        if (addr === 0x003f) return scoreHiBcd;
        if (addr === 0x0314) return (assembly.symbols['raster_lanes_irq'] ?? 0xea31) & 0xff;
        if (addr === 0x0315) return ((assembly.symbols['raster_lanes_irq'] ?? 0xea31) >> 8) & 0xff;
      }

      if (activeProject.slug === 'f1') {
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 5 : 6;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0022) return Math.max(0, (hwState.wave - 1) % 24);
        if (addr === 0x0027) return Math.max(1, Math.min(22, hwState.lives));
        if (addr === 0x0029) return Math.max(10, Math.min(246, Math.round((hwState.playerX - 10) * 0.9)));
        if (addr === 0x002a) return Math.min(72, Math.floor(hwState.score / 5));
      }

      if (activeProject.slug === 'donkey-kong') {
        if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 4;
        if (addr === 0x0021) return hwState.frame & 0xff;
        if (addr === 0x0022) return hwState.lives & 0xff;
        if (addr === 0x0023) return hwState.wave & 0xff;
        if (addr === 0x0391) return hwState.playerX & 0xff;
        if (addr === 0x0393) return hwState.playerY & 0xff;
      }

      if (addr === 0x0009) return hwState.playerX & 0xff;
      if (addr === 0x000a) return hwState.playerY & 0xff;
      if (addr === 0x001c) return (hwState.frame * 37 + 0x5a) & 0xff;
      if (addr === 0x0020) return hwState.gameState === 'TITLE' ? 0 : hwState.gameState === 'PLAYING' ? 1 : 2;
      if (addr === 0x0021) return hwState.playerX & 0xff;
      if (addr === 0x0022) return hwState.playerY & 0xff;
      if (addr === 0x0024) return hwState.frame & 0xff;
      if (addr === 0x0025) return hwState.bulletOn ? 1 : 0;
      if (addr === 0x0026) return hwState.bulletX & 0xff;
      if (addr === 0x0027) return hwState.bulletY & 0xff;
      if (addr === 0x0033) return scoreLoBcd;
      if (addr === 0x0034) return scoreHiBcd;
      if (addr === 0x0035) return hwState.lives & 0xff;
      if (addr === 0x0036) return hwState.wave & 0xff;
      if (addr === 0x0304) return activeProject.textColor & 0x0f;
      if (addr === 0x0305) return activeProject.usesSprites ? (hwState.bulletOn ? 0x03 : 0x01) : 0x00;
      if (addr === 0x0306) return hwState.playerX & 0xff;
      if (addr === 0x0314) return (assembly.symbols['mux_irq_handler'] ?? 0xea31) & 0xff;
      if (addr === 0x0315) return ((assembly.symbols['mux_irq_handler'] ?? 0xea31) >> 8) & 0xff;
      if (addr === 0x033a) return hwState.rasterLine & 0xff;
      if (addr === 0x036b) return 50;
      if (addr === 0xc000) return hwState.playerY & 0xff;
      if (addr === 0xc018) return hwState.playerX & 0xff;
      if (addr >= assembly.loadAddress && addr <= assembly.endAddress && assembly.prgBytes.length > 2) {
        return assembly.prgBytes[2 + (addr - assembly.loadAddress)] ?? 0;
      }
      return 0;
    };

    const spec =
      dumpRegion === 'zp-engine'
        ? { start: 0x0000, count: 32 }
        : dumpRegion === 'zp-game'
        ? { start: 0x0020, count: 48 }
        : dumpRegion === 'engine-ram'
        ? { start: 0x0300, count: 168 }
        : dumpRegion === 'mux'
        ? { start: activeProject.slug === 'frog' ? 0xc110 : 0xc000, count: 48 }
        : { start: assembly.loadAddress, count: 48 };

    const rows: { addr: string; bytes: string[]; ascii: string }[] = [];
    for (let off = 0; off < spec.count; off += 8) {
      const base = spec.start + off;
      const bytes: string[] = [];
      let ascii = '';
      for (let k = 0; k < 8; k++) {
        const b = readLiveByte(base + k);
        bytes.push(hex2(b));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      }
      rows.push({ addr: `$${hex4(base)}`, bytes, ascii });
    }
    return rows;
  }, [dumpRegion, hwState, activeProject, assembly, realRamCopy]);

  const livePc = useMemo(() => {
    if (realCpuSnap) {
      return realCpuSnap.pc.toString(16).toUpperCase().padStart(4, '0');
    }
    const loopAddr =
      assembly.symbols[`${activeProject.prefix}_main_loop`] ??
      assembly.symbols[`${activeProject.prefix}_entry`] ??
      0x0810;
    return ((loopAddr + (hwState.frame % 9)) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  }, [assembly.symbols, activeProject.prefix, hwState.frame, realCpuSnap]);

  const frameProfile = useMemo(() => {
    const baseCycles =
      activeProject.slug === 'f1'
        ? 8420
        : activeProject.slug === 'donkey-kong'
        ? 7980
        : activeProject.slug === 'asteroids'
        ? 7640
        : activeProject.slug === 'frog'
        ? 6380
        : activeProject.slug === 'space-invaders'
        ? 4920
        : 1280;
    const dynamicJitter =
      hwState.gameState === 'PLAYING' ? (hwState.frame % 7) * 64 + (hwState.bulletOn ? 320 : 0) : -baseCycles * 0.45;
    const usedCycles = Math.max(920, Math.round(baseCycles + dynamicJitter));
    const palBudget = 19656;
    const pct = Math.min(99, Math.round((usedCycles / palBudget) * 100));
    return { usedCycles, palBudget, pct };
  }, [activeProject.slug, hwState.frame, hwState.gameState, hwState.bulletOn]);

  const gameFileSlug = activeProject.slug.replace(/-/g, '_');
  const mainAsmName =
    activeProject.files.find((f) => f.name.endsWith('_main.asm'))?.name ?? `${activeProject.prefix}_main.asm`;

  if (tab === 'hardware') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$D000 SPR0_X</span>
            <span className="text-[#79c0ff]">${hwState.playerX.toString(16).toUpperCase().padStart(2, '0')}</span>
          </div>
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$D001 SPR0_Y</span>
            <span className="text-[#79c0ff]">${hwState.playerY.toString(16).toUpperCase().padStart(2, '0')}</span>
          </div>
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$D012 RASTER</span>
            <span className="text-[#7ee787]">${hwState.rasterLine.toString(16).toUpperCase().padStart(2, '0')}</span>
          </div>
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$0020 STATE</span>
            <span className="text-[#ffa657]">{hwState.gameState === 'TITLE' ? '$00' : '$01'}</span>
          </div>
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$D020 BORDER</span>
            <span className="text-[#e6edf3]">{C64_PALETTE[activeProject.borderColor]?.name ?? 'Nero'}</span>
          </div>
          <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] flex justify-between">
            <span className="text-[#8b949e]">$D021 BG_0</span>
            <span className="text-[#e6edf3]">{C64_PALETTE[activeProject.bgColor]?.name ?? 'Nero'}</span>
          </div>
        </div>
        <p className="text-[11px] text-[#8b949e] leading-relaxed">
          L&apos;engine riserva la Zero Page <code className="text-[#d2a8ff]">$02–$1F</code> per i driver e lascia{' '}
          <code className="text-[#7ee787]">$20–$7F</code> completamente libera per il gioco attivo.
        </p>
      </div>
    );
  }

  if (tab === 'debugger') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-5 gap-1.5 font-mono tabular-nums">
          {[
            { reg: 'PC', val: `$${livePc}`, cls: 'text-[#ffa657]' },
            {
              reg: 'A',
              val: `$${((realCpuSnap ? realCpuSnap.a : hwState.playerX) & 0xff)
                .toString(16)
                .toUpperCase()
                .padStart(2, '0')}`,
              cls: 'text-[#79c0ff]',
            },
            {
              reg: 'X',
              val: `$${((realCpuSnap ? realCpuSnap.x : hwState.frame) & 0xff)
                .toString(16)
                .toUpperCase()
                .padStart(2, '0')}`,
              cls: 'text-[#7ee787]',
            },
            {
              reg: 'Y',
              val: `$${((realCpuSnap ? realCpuSnap.y : hwState.playerY) & 0xff)
                .toString(16)
                .toUpperCase()
                .padStart(2, '0')}`,
              cls: 'text-[#d2a8ff]',
            },
            {
              reg: 'SP',
              val: `$${(realCpuSnap ? realCpuSnap.sp : 0xfd).toString(16).toUpperCase().padStart(2, '0')}`,
              cls: 'text-[#e6edf3]',
            },
          ].map((r) => (
            <div key={r.reg} className="p-1.5 rounded bg-[#0d1117] border border-[#242c3d] text-center">
              <div className="text-[10px] text-[#8b949e]">{r.reg}</div>
              <div className={`text-xs font-semibold ${r.cls}`}>{r.val}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[11px] tabular-nums">
          <span className="text-[#8b949e] flex items-center gap-1">
            <Cpu className="w-3 h-3 text-[#7ee787]" /> Flags NV-BDIZC {realCpuSnap ? '(CPU Reale)' : ''}
          </span>
          <span className="text-[#e6edf3]">
            {realCpuSnap
              ? [7, 6, 5, 4, 3, 2, 1, 0].map((b) => (realCpuSnap.p >> b) & 1).join(' ')
              : hwState.gameState === 'TITLE'
              ? '0 0 1 0 0 1 1 0'
              : '0 0 1 0 0 0 0 1'}
          </span>
        </div>

        <div className="p-2.5 rounded bg-[#0d1117] border border-[#242c3d] space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
            <span className="text-[#8b949e]">Profiler CPU / Frame (PAL 50Hz)</span>
            <span className="text-[#7ee787]">
              {frameProfile.usedCycles} / {frameProfile.palBudget} cyc ({frameProfile.pct}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded bg-[#161b26] overflow-hidden">
            <div
              className={`h-full transition-all ${frameProfile.pct > 75 ? 'bg-[#d29922]' : 'bg-[#2ea043]'}`}
              style={{ width: `${frameProfile.pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-[#8b949e] tabular-nums">
            <span>$036A PAL · 50Hz</span>
            <span>
              $D01E:{hwState.bulletOn ? '$03' : '$00'} · $D01F:$00
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#8b949e] font-medium">Dump Memoria:</span>
          <select
            value={dumpRegion}
            onChange={(e) => setDumpRegion(e.target.value as typeof dumpRegion)}
            aria-label="Regione dump memoria 6502"
            className="px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-[11px] font-mono text-white"
          >
            <option value="zp-game">Zero Page Gioco ($0020–$004F)</option>
            <option value="zp-engine">Zero Page Engine ($0000–$001F)</option>
            <option value="engine-ram">Variabili Engine ($0300–$03A7)</option>
            <option value="mux">
              {activeProject.slug === 'frog' ? 'Raster Lanes ($C110–$C13F)' : 'Multiplexer IRQ ($C000–$C02F)'}
            </option>
            <option value="prg">Codice .PRG ($0801+)</option>
          </select>
        </div>

        <div className="p-2 rounded bg-[#0d1117] border border-[#242c3d] font-mono text-[10.5px] leading-5 overflow-x-auto max-h-40 tabular-nums">
          {liveMemoryRows.map((row) => (
            <div key={row.addr} className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-[#d2a8ff]">{row.addr}</span>
              <span className="text-[#c9d1d9]">{row.bytes.join(' ')}</span>
              <span className="text-[#6e7681] ml-auto">{row.ascii}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      <div className="p-2.5 rounded bg-[#0d1117] border border-[#242c3d] space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8b949e]">Comando compilazione ACME</span>
          <button
            type="button"
            onClick={() =>
              onCopy(
                `acme -f cbm -o games/${activeProject.slug}/${gameFileSlug}.prg -I engine -I games/${activeProject.slug} games/${activeProject.slug}/${mainAsmName}`,
                'acme-cmd'
              )
            }
            className="text-[11px] text-[#79c0ff] hover:text-white"
          >
            {copiedId === 'acme-cmd' ? 'Copiato' : 'Copia comando'}
          </button>
        </div>
        <pre className="font-mono text-[11px] text-[#7ee787] overflow-x-auto whitespace-pre-wrap">
          {`make test GAME=${activeProject.slug}\nacme -f cbm -o games/${activeProject.slug}/${gameFileSlug}.prg -I engine -I games/${activeProject.slug} games/${activeProject.slug}/${mainAsmName}`}
        </pre>
      </div>
    </div>
  );
};
