import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  Grid3X3,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { C64_PALETTE, GameProject } from '../data/c64Catalog';
import {
  LEGO_COMPONENT_CATALOG,
  LegoComponentInstance,
  LegoComponentType,
  LegoProjectManifest,
  LegoRule,
  LegoRuleActionType,
  LegoRuleTrigger,
} from '../data/legoRegistry';
import { parseSpritesFromAsm } from '../utils/c64Utils';

interface LegoPaletteSidebarProps {
  manifest: LegoProjectManifest;
  activeProject: GameProject;
  selectedCompId: string | null;
  onSelectComp: (id: string) => void;
  onAddComponent: (type: LegoComponentType) => void;
}

export const LegoPaletteSidebar: React.FC<LegoPaletteSidebarProps> = ({
  manifest,
  activeProject,
  selectedCompId,
  onSelectComp,
  onAddComponent,
}) => {
  const sprites = useMemo(() => {
    const sprFile = activeProject.files.find((f) => f.name.includes('sprites'));
    return sprFile ? parseSpritesFromAsm(sprFile.content) : [];
  }, [activeProject.files]);

  const categories: ('Giocatore' | 'Nemici & Pool' | 'Armi & Eventi' | 'HUD & Audio')[] = [
    'Giocatore',
    'Nemici & Pool',
    'Armi & Eventi',
    'HUD & Audio',
  ];

  const usedZp = useMemo(() => {
    let bytes = 7;
    for (const c of manifest.components) {
      bytes += LEGO_COMPONENT_CATALOG[c.type].zpBytes;
    }
    return bytes;
  }, [manifest.components]);

  return (
    <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
      {/* Entita posizionate nella scena */}
      <div>
        <div className="flex items-center justify-between px-1 mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8b949e]">
            Componenti Attivi ({manifest.components.length})
          </span>
          <span className="text-[10px] font-mono text-[#7ee787] tabular-nums">
            ZP {usedZp}/96B
          </span>
        </div>
        <div className="space-y-1">
          {manifest.components.map((comp) => {
            const active = selectedCompId === comp.id;
            const colHex = C64_PALETTE[comp.color]?.hex ?? '#FFFFFF';
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => onSelectComp(comp.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded border text-xs flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                    : 'border-[#242c3d] bg-[#0d1117] text-[#c9d1d9] hover:border-[#3c4a6b]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm border border-white/30 shrink-0"
                    style={{ backgroundColor: colHex }}
                  />
                  <span className="truncate font-medium">{comp.label}</span>
                </span>
                <span className="text-[10px] font-mono text-[#8b949e] tabular-nums shrink-0">
                  {comp.type === 'ScoreHUD' ? `R${comp.params.hudRow ?? 1}` : `${comp.x},${comp.y}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Catalogo Blocchi Lego */}
      <div className="pt-2 border-t border-[#2a3347] space-y-3">
        <div className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[#ffa657]">
          Palette Blocchi Lego
        </div>
        {categories.map((cat) => {
          const items = Object.values(LEGO_COMPONENT_CATALOG).filter((m) => m.category === cat);
          return (
            <div key={cat} className="space-y-1">
              <div className="px-1 text-[10px] font-medium text-[#8b949e]">{cat}</div>
              {items.map((meta) => (
                <button
                  key={meta.type}
                  type="button"
                  onClick={() => onAddComponent(meta.type)}
                  className="w-full text-left px-2.5 py-1.5 rounded border border-[#242c3d] bg-[#111622] hover:border-[#4f6df5] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#e6edf3] truncate">{meta.name}</div>
                    <div className="text-[10px] font-mono text-[#8b949e] truncate">
                      {meta.engineModules[0]}
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[#79c0ff] shrink-0" />
                </button>
              ))}
            </div>
          );
        })}
      </div>

      {/* Asset sprite progetto attivo */}
      {sprites.length > 0 && (
        <div className="pt-2 border-t border-[#2a3347] space-y-1.5">
          <div className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[#79c0ff]">
            Sprite Progetto ({sprites.length})
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {sprites.slice(0, 6).map((sp, i) => (
              <div
                key={sp.id}
                className="p-1.5 rounded border border-[#242c3d] bg-[#0d1117] flex flex-col items-center gap-1"
              >
                <svg viewBox="0 0 24 21" className="w-7 h-6">
                  {sp.pixels.map((row, y) =>
                    row.map((v, x) =>
                      v ? (
                        <rect
                          key={`${x}-${y}`}
                          x={x}
                          y={y}
                          width={1}
                          height={1}
                          fill={C64_PALETTE[sp.defaultColor]?.hex ?? '#FFFFFF'}
                        />
                      ) : null
                    )
                  )}
                </svg>
                <span className="text-[9px] font-mono text-[#8b949e] tabular-nums">
                  ${(0x80 + i).toString(16).toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface LegoCenterViewportProps {
  manifest: LegoProjectManifest;
  activeProject: GameProject;
  selectedCompId: string | null;
  onSelectComp: (id: string | null) => void;
  onMoveComp: (id: string, x: number, y: number, commit: boolean) => void;
  onUpdateRules: (rules: LegoRule[]) => void;
}

const TRIGGER_LABELS: Record<LegoRuleTrigger, string> = {
  on_fire: 'Quando premi Fuoco / Spazio',
  on_collision_player_enemy: 'Quando Giocatore o Colpo tocca Nemico',
  on_reach_goal: 'Quando Giocatore raggiunge la cima (Y < 72)',
  on_timer_tick: 'Ogni 64 frame (~1.2s)',
  on_pickup: 'Quando Giocatore raccoglie un Bonus',
  on_game_over: 'Quando le Vite arrivano a 0 (Game Over)',
};

const ACTION_LABELS: Record<LegoRuleActionType, string> = {
  shoot_projectile: 'Spara Proiettile',
  play_sfx: 'Riproduci Effetto SID',
  add_score: 'Aggiungi Punti BCD',
  subtract_life: 'Sottrai 1 Vita',
  destroy_enemy: 'Respawn Nemico Colpito',
  respawn_player: 'Riposiziona Giocatore',
  set_state: 'Imposta Stato Gioco',
  spawn_bonus: 'Genera Bonus Raccoglibile',
};

export const LegoCenterViewport: React.FC<LegoCenterViewportProps> = ({
  manifest,
  activeProject,
  selectedCompId,
  onSelectComp,
  onMoveComp,
  onUpdateRules,
}) => {
  const [centerTab, setCenterTab] = useState<'scene' | 'rules' | 'generated'>('scene');
  const [snapGrid, setSnapGrid] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [codeTab, setCodeTab] = useState<string>('project.json');
  const stageRef = useRef<HTMLDivElement | null>(null);

  const sprites = useMemo(() => {
    const sprFile = activeProject.files.find((f) => f.name.includes('sprites'));
    return sprFile ? parseSpritesFromAsm(sprFile.content) : [];
  }, [activeProject.files]);

  const borderHex = C64_PALETTE[manifest.screen.borderColor]?.hex ?? '#000000';
  const bgHex = C64_PALETTE[manifest.screen.bgColor]?.hex ?? '#000000';
  const textHex = C64_PALETTE[manifest.screen.textColor]?.hex ?? '#FFFFFF';

  const handlePointerToCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 152, y: 140 };
    const normX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    let vx = Math.round(24 + normX * 296);
    let vy = Math.round(52 + normY * 176);
    if (snapGrid) {
      vx = Math.round(vx / 8) * 8;
      vy = Math.round(vy / 8) * 8;
    }
    vx = Math.max(24, Math.min(312, vx));
    vy = Math.max(52, Math.min(226, vy));
    return { x: vx, y: vy };
  };

  const handleAddRule = () => {
    const next: LegoRule = {
      id: `rule_${Date.now().toString(36)}`,
      enabled: true,
      label: 'Nuova Regola Arcade',
      trigger: 'on_fire',
      actions: [{ type: 'play_sfx', sfxKind: 'blip' }],
    };
    onUpdateRules([...manifest.rules, next]);
  };

  const selectedCodeFile =
    activeProject.files.find((f) => f.name === codeTab) ?? activeProject.files[0];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Sub-navigation Viewport / Rules / Code */}
      <div className="px-3 py-2 border-b border-[#2a3347] bg-[#161b26] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded border border-[#2a3347] bg-[#0d1117] p-0.5">
          <button
            type="button"
            onClick={() => setCenterTab('scene')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              centerTab === 'scene' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Scena 320×200
          </button>
          <button
            type="button"
            onClick={() => setCenterTab('rules')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              centerTab === 'rules' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Regole ({manifest.rules.length})
          </button>
          <button
            type="button"
            onClick={() => setCenterTab('generated')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              centerTab === 'generated' ? 'bg-[#232d42] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            JSON & ASM
          </button>
        </div>

        {centerTab === 'scene' && (
          <button
            type="button"
            onClick={() => setSnapGrid((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono transition-colors ${
              snapGrid
                ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            Snap 8×8 (40×25)
          </button>
        )}
      </div>

      {/* Tab 1: Interactive 320x200 Scene Canvas */}
      {centerTab === 'scene' && (
        <div className="flex-1 overflow-auto p-4 flex flex-col gap-3 bg-[#0d1117]">
          <div className="flex items-center justify-between text-xs text-[#8b949e]">
            <span>Trascina gli sprite sul playfield VIC-II per impostare le coordinate iniziali.</span>
            <span className="font-mono tabular-nums text-[#79c0ff]">320×200 · 40×25 caratteri</span>
          </div>

          {/* C64 Border + 320x200 Playfield */}
          <div
            className="w-full rounded-lg p-3 border border-[#2a3347] select-none"
            style={{ backgroundColor: borderHex }}
            onClick={() => onSelectComp(null)}
          >
            <div
              ref={stageRef}
              className="relative w-full aspect-[16/10] overflow-hidden border border-white/15 cursor-crosshair"
              style={{
                backgroundColor: bgHex,
                backgroundImage: snapGrid
                  ? 'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)'
                  : undefined,
                backgroundSize: snapGrid ? '2.5% 4%' : undefined,
              }}
              onPointerMove={(e) => {
                if (!draggingId) return;
                const { x, y } = handlePointerToCoords(e.clientX, e.clientY);
                onMoveComp(draggingId, x, y, false);
              }}
              onPointerUp={(e) => {
                if (!draggingId) return;
                const { x, y } = handlePointerToCoords(e.clientX, e.clientY);
                onMoveComp(draggingId, x, y, true);
                setDraggingId(null);
              }}
            >
              {/* Preview HUD & Title overlay */}
              <div
                className="absolute inset-x-0 top-1.5 px-3 flex justify-between font-mono text-[10px] pointer-events-none opacity-80"
                style={{ color: textHex }}
              >
                <span>PUNTI 0000</span>
                <span>{manifest.screen.titleLine1}</span>
                <span>VITE 3</span>
              </div>

              {/* Placed Lego Sprites */}
              {manifest.components
                .filter((c) => c.type !== 'ScoreHUD')
                .map((comp) => {
                  const leftPct = ((comp.x - 24) / 320) * 100;
                  const topPct = ((comp.y - 50) / 200) * 100;
                  const sprite = sprites[comp.spriteSlot] ?? sprites[0];
                  const sprHex = C64_PALETTE[comp.color]?.hex ?? '#FFFFFF';
                  const isSelected = selectedCompId === comp.id;
                  return (
                    <div
                      key={comp.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectComp(comp.id);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        onSelectComp(comp.id);
                        setDraggingId(comp.id);
                      }}
                      className={`absolute cursor-grab active:cursor-grabbing transition-shadow ${
                        isSelected
                          ? 'ring-2 ring-[#4f6df5] bg-white/10'
                          : 'hover:ring-1 hover:ring-white/40'
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: '7.5%',
                        height: '10.5%',
                      }}
                      title={`${comp.label} (${comp.x}, ${comp.y})`}
                    >
                      {sprite ? (
                        <svg viewBox="0 0 24 21" className="w-full h-full">
                          {sprite.pixels.map((row, py) =>
                            row.map((v, px) =>
                              v ? (
                                <rect
                                  key={`${px}-${py}`}
                                  x={px}
                                  y={py}
                                  width={1}
                                  height={1}
                                  fill={sprHex}
                                />
                              ) : null
                            )
                          )}
                        </svg>
                      ) : (
                        <div className="w-full h-full border border-dashed border-white/70" style={{ backgroundColor: sprHex }} />
                      )}
                      {isSelected && (
                        <div className="absolute -bottom-4 left-0 px-1 bg-[#0d1117]/90 text-[9px] font-mono text-[#7ee787] whitespace-nowrap pointer-events-none tabular-nums">
                          {comp.x},{comp.y}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Legend */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-[#8b949e] tabular-nums">
            <div className="p-2 rounded border border-[#242c3d] bg-[#161b26]">
              Bordo: {C64_PALETTE[manifest.screen.borderColor]?.name}
            </div>
            <div className="p-2 rounded border border-[#242c3d] bg-[#161b26]">
              Sfondo: {C64_PALETTE[manifest.screen.bgColor]?.name}
            </div>
            <div className="p-2 rounded border border-[#242c3d] bg-[#161b26]">
              Entità: {manifest.components.length}
            </div>
            <div className="p-2 rounded border border-[#242c3d] bg-[#161b26]">
              Regole: {manifest.rules.filter((r) => r.enabled).length} attive
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Visual Event / Rule Builder */}
      {centerTab === 'rules' && (
        <div className="flex-1 overflow-auto p-4 space-y-3 bg-[#0d1117]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-white">Eventi & Regole IF → THEN</h3>
              <p className="text-[11px] text-[#8b949e]">
                Ogni regola genera automaticamente subroutine Assembly 6502 nel ciclo di aggiornamento.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddRule}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#4f6df5] hover:bg-[#627df8] text-xs font-medium text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuova Regola
            </button>
          </div>

          <div className="space-y-2.5">
            {manifest.rules.map((rule) => (
              <div
                key={rule.id}
                className="p-3 rounded-lg border border-[#2a3347] bg-[#161b26] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-white">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        onUpdateRules(
                          manifest.rules.map((r) =>
                            r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                          )
                        )
                      }
                      className="rounded border-[#2a3347]"
                    />
                    <input
                      type="text"
                      value={rule.label}
                      onChange={(e) =>
                        onUpdateRules(
                          manifest.rules.map((r) =>
                            r.id === rule.id ? { ...r, label: e.target.value } : r
                          )
                        )
                      }
                      className="bg-transparent border-b border-transparent focus:border-[#4f6df5] focus:outline-none text-xs text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onUpdateRules(manifest.rules.filter((r) => r.id !== rule.id))}
                    className="p-1 text-[#8b949e] hover:text-[#f85149]"
                    title="Elimina regola"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-mono text-[#ffa657] mb-1">SE (Trigger)</div>
                    <select
                      value={rule.trigger}
                      onChange={(e) =>
                        onUpdateRules(
                          manifest.rules.map((r) =>
                            r.id === rule.id ? { ...r, trigger: e.target.value as LegoRuleTrigger } : r
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                    >
                      {(Object.keys(TRIGGER_LABELS) as LegoRuleTrigger[]).map((t) => (
                        <option key={t} value={t}>
                          {TRIGGER_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono text-[#7ee787] mb-1">ALLORA (Azione principale)</div>
                    <select
                      value={rule.actions[0]?.type ?? 'play_sfx'}
                      onChange={(e) => {
                        const nextType = e.target.value as LegoRuleActionType;
                        const nextActions = [...rule.actions];
                        nextActions[0] = {
                          type: nextType,
                          sfxKind: nextType === 'play_sfx' ? 'laser' : undefined,
                          value: nextType === 'add_score' ? 100 : 1,
                        };
                        onUpdateRules(
                          manifest.rules.map((r) => (r.id === rule.id ? { ...r, actions: nextActions } : r))
                        );
                      }}
                      className="w-full px-2 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                    >
                      {(Object.keys(ACTION_LABELS) as LegoRuleActionType[]).map((a) => (
                        <option key={a} value={a}>
                          {ACTION_LABELS[a]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Live JSON & Generated ACME Code */}
      {centerTab === 'generated' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-[#0d1117]">
          <div className="px-3 py-2 border-b border-[#2a3347] flex flex-wrap gap-1.5">
            {activeProject.files.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCodeTab(f.name)}
                className={`px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                  selectedCodeFile?.name === f.name
                    ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                    : 'border-[#242c3d] bg-[#161b26] text-[#8b949e]'
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>
          <pre className="flex-1 overflow-auto p-4 text-xs font-mono leading-5 text-[#c9d1d9]">
            {selectedCodeFile?.content ?? ''}
          </pre>
        </div>
      )}
    </div>
  );
};

interface LegoInspectorPanelProps {
  manifest: LegoProjectManifest;
  selectedComp: LegoComponentInstance | null;
  onUpdateComp: (comp: LegoComponentInstance) => void;
  onDeleteComp: (id: string) => void;
  onUpdateScreen: (screen: LegoProjectManifest['screen']) => void;
}

export const LegoInspectorPanel: React.FC<LegoInspectorPanelProps> = ({
  manifest,
  selectedComp,
  onUpdateComp,
  onDeleteComp,
  onUpdateScreen,
}) => {
  const [showKnowledge, setShowKnowledge] = useState(true);

  if (!selectedComp) {
    return (
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white">Proprietà Schermo & Titolo VIC-II</span>
          <span className="font-mono text-[10px] text-[#79c0ff]">$D020 / $D021</span>
        </div>

        <div className="space-y-2">
          <div>
            <label className="block text-[11px] text-[#8b949e] mb-1">Titolo Schermata</label>
            <input
              type="text"
              maxLength={32}
              value={manifest.screen.titleLine1}
              onChange={(e) => onUpdateScreen({ ...manifest.screen, titleLine1: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8b949e] mb-1">Sottotitolo / Istruzioni</label>
            <input
              type="text"
              maxLength={36}
              value={manifest.screen.titleLine2}
              onChange={(e) => onUpdateScreen({ ...manifest.screen, titleLine2: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs font-mono text-white"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-1">Bordo ($D020)</label>
              <select
                value={manifest.screen.borderColor}
                onChange={(e) => onUpdateScreen({ ...manifest.screen, borderColor: Number(e.target.value) })}
                className="w-full px-1.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-1">Sfondo ($D021)</label>
              <select
                value={manifest.screen.bgColor}
                onChange={(e) => onUpdateScreen({ ...manifest.screen, bgColor: Number(e.target.value) })}
                className="w-full px-1.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-1">Testo</label>
              <select
                value={manifest.screen.textColor}
                onChange={(e) => onUpdateScreen({ ...manifest.screen, textColor: Number(e.target.value) })}
                className="w-full px-1.5 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              >
                {C64_PALETTE.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const meta = LEGO_COMPONENT_CATALOG[selectedComp.type];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-white truncate">{meta.name}</div>
          <div className="text-[10px] font-mono text-[#79c0ff]">{meta.knowledge.registers}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowKnowledge((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
              showKnowledge
                ? 'border-[#4f6df5] bg-[#1f293d] text-white'
                : 'border-[#2a3347] bg-[#0d1117] text-[#8b949e]'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            Knowledge
          </button>
          <button
            type="button"
            onClick={() => onDeleteComp(selectedComp.id)}
            title="Rimuovi componente"
            className="p-1 rounded border border-[#2a3347] bg-[#0d1117] text-[#8b949e] hover:text-[#f85149]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Knowledge Drawer */}
      {showKnowledge && (
        <div className="p-2.5 rounded border border-[#2a3347] bg-[#0d1117] space-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 font-semibold text-[#ffa657]">
            <Sparkles className="w-3.5 h-3.5" />
            Cosa fa su C64 Hardware
          </div>
          <p className="text-[#e6edf3]">{meta.knowledge.gameEffect}</p>
          <p className="text-[#8b949e] font-mono text-[10.5px] leading-relaxed">
            {meta.knowledge.hardwareDetail}
          </p>
        </div>
      )}

      {/* Coordinate & Colore 16-color C64 */}
      {selectedComp.type !== 'ScoreHUD' && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-0.5">X (24–312)</label>
              <input
                type="number"
                min={24}
                max={312}
                value={selectedComp.x}
                onChange={(e) => onUpdateComp({ ...selectedComp, x: Number(e.target.value) })}
                className="w-full px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-0.5">Y (52–226)</label>
              <input
                type="number"
                min={52}
                max={226}
                value={selectedComp.y}
                onChange={(e) => onUpdateComp({ ...selectedComp, y: Number(e.target.value) })}
                className="w-full px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#8b949e] mb-0.5">Blocco $80+</label>
              <input
                type="number"
                min={0}
                max={7}
                value={selectedComp.spriteSlot}
                onChange={(e) => onUpdateComp({ ...selectedComp, spriteSlot: Number(e.target.value) })}
                className="w-full px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[10px] text-[#8b949e] mb-1">
              <span>Palette VIC-II (16 colori hardware)</span>
              <span className="font-mono text-white">{C64_PALETTE[selectedComp.color]?.name}</span>
            </div>
            <div className="grid grid-cols-8 gap-1">
              {C64_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.name}
                  onClick={() => onUpdateComp({ ...selectedComp, color: c.id })}
                  className={`h-5 rounded-sm border ${
                    selectedComp.color === c.id ? 'border-white ring-1 ring-white' : 'border-[#2a3347]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Parametri contestuali */}
      <div className="space-y-2 pt-1 border-t border-[#242c3d]">
        {meta.fields.map((field) => {
          const val = selectedComp.params[field.key];
          return (
            <div key={String(field.key)} className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[#e6edf3]">{field.label}</label>
                {field.kind === 'slider' && (
                  <span className="text-[11px] font-mono text-[#7ee787] tabular-nums">{String(val ?? field.min ?? 1)}</span>
                )}
              </div>
              {field.kind === 'slider' && (
                <input
                  type="range"
                  min={field.min ?? 1}
                  max={field.max ?? 10}
                  value={Number(val ?? field.min ?? 1)}
                  onChange={(e) =>
                    onUpdateComp({
                      ...selectedComp,
                      params: { ...selectedComp.params, [field.key]: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-[#4f6df5]"
                />
              )}
              {field.kind === 'select' && field.options && (
                <select
                  value={String(val ?? field.options[0]?.value ?? '')}
                  onChange={(e) =>
                    onUpdateComp({
                      ...selectedComp,
                      params: { ...selectedComp.params, [field.key]: e.target.value },
                    })
                  }
                  className="w-full px-2 py-1 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-white"
                >
                  {field.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
              {showKnowledge && (
                <div className="text-[10px] text-[#8b949e] leading-snug">
                  {field.knowledge.gameEffect} ({field.knowledge.registers})
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
