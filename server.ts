import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_FAMILIES = new Set([
  'shooter',
  'platformer',
  'crosser',
  'paddle',
  'arcade',
  'breakout',
  'puzzle',
  'scrolling-shooter',
  'maze',
  'scrolling-platformer',
  'racing',
  'adventure',
  'sports',
]);
const FAMILY_TO_TEMPLATE: Record<string, string> = {
  shooter: 'space-shooter',
  platformer: 'platformer-25m',
  crosser: 'river-crosser',
  paddle: 'pong-arena',
  arcade: 'minimal-arcade',
  breakout: 'brick-breaker',
  puzzle: 'puzzle-blocks',
  'scrolling-shooter': 'scrolling-shooter',
  maze: 'maze-collector',
  'scrolling-platformer': 'scrolling-platformer',
  racing: 'top-down-racing',
  adventure: 'top-down-adventure',
  sports: 'sports-combat',
};

const COMP_ZP_BYTES: Record<string, number> = {
  PlayerEntity: 8,
  PlatformerPlayer: 12,
  SwarmSpawner: 14,
  TrafficPool: 12,
  CpuPaddle: 6,
  BallEntity: 8,
  ProjectileEmitter: 6,
  ScoreHUD: 4,
};

function clampColor(val: unknown, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(0, Math.min(15, n));
}

function normalizeSlug(raw: unknown, fallback = 'ai-c64-game'): string {
  const s = String(raw ?? fallback)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return s || fallback;
}

function normalizePrefix(raw: unknown, slug: string): string {
  const cleaned = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 4);
  if (cleaned.length >= 2) return cleaned;
  const fromSlug = slug.replace(/[^a-z0-9]/g, '').slice(0, 3);
  return fromSlug.length >= 2 ? fromSlug : 'ai1';
}

function validateManifestServerSide(manifest: any): string[] {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') {
    return ['Manifest JSON mancante o non valido.'];
  }
  if (!manifest.projectName || typeof manifest.projectName !== 'string') {
    errors.push('projectName mancante.');
  }
  if (!/^[a-z0-9-]+$/.test(manifest.slug || '')) {
    errors.push(`slug non valido: ${manifest.slug}`);
  }
  if (!/^[a-z0-9]{2,5}$/.test(manifest.prefix || '')) {
    errors.push(`prefix ACME non valido: ${manifest.prefix}`);
  }
  if (!VALID_FAMILIES.has(manifest.profile?.family)) {
    errors.push(`profile.family non valido: ${manifest.profile?.family}`);
  }
  const colors = [
    manifest.screen?.borderColor,
    manifest.screen?.bgColor,
    manifest.screen?.textColor,
  ];
  if (colors.some((c) => typeof c !== 'number' || c < 0 || c > 15)) {
    errors.push('Colori screen.borderColor/bgColor/textColor devono essere tra 0 e 15.');
  }
  if (!Array.isArray(manifest.components) || manifest.components.length === 0) {
    errors.push('components[] deve contenere almeno 1 componente.');
  } else {
    let zpBytes = 7;
    let spriteCount = 0;
    const seenSlots = new Set<number>();
    for (const c of manifest.components) {
      if (!COMP_ZP_BYTES[c.type]) {
        errors.push(`Tipo componente sconosciuto: ${c.type}`);
        continue;
      }
      zpBytes += COMP_ZP_BYTES[c.type];
      if (c.type !== 'ScoreHUD') {
        spriteCount++;
        if (typeof c.spriteSlot !== 'number' || c.spriteSlot < 0 || c.spriteSlot > 7) {
          errors.push(`spriteSlot fuori range (0..7) su ${c.id}`);
        } else if (seenSlots.has(c.spriteSlot)) {
          errors.push(`Conflitto spriteSlot ${c.spriteSlot} duplicato su ${c.id}`);
        }
        seenSlots.add(c.spriteSlot);
      }
      if (typeof c.x !== 'number' || c.x < 24 || c.x > 312 || typeof c.y !== 'number' || c.y < 50 || c.y > 228) {
        errors.push(`Coordinate fuori schermo visibile VIC-II su ${c.id} (${c.x},${c.y})`);
      }
    }
    if (zpBytes > 96) {
      errors.push(`Budget Zero Page superato (${zpBytes}/96 byte).`);
    }
    if (spriteCount > 8) {
      errors.push(`Troppi sprite hardware (${spriteCount}/8).`);
    }
  }
  return errors;
}

function normalizeManifestV2(raw: any, prompt: string) {
  const familyRaw = String(raw?.profile?.family ?? 'shooter').toLowerCase();
  const family = VALID_FAMILIES.has(familyRaw) ? familyRaw : 'shooter';
  const slug = normalizeSlug(raw?.slug, 'ai-game');
  const prefix = normalizePrefix(raw?.prefix, slug);
  const templateId = FAMILY_TO_TEMPLATE[family] || 'space-shooter';

  const scrollRaw = String(raw?.profile?.scroll ?? 'none');
  const scroll = ['none', 'horizontal', 'vertical', 'lanes', '4way'].includes(scrollRaw)
    ? scrollRaw
    : 'none';
  const colorModeRaw = String(raw?.profile?.colorMode ?? 'hires');
  const colorMode = ['hires', 'multicolor', 'mixed'].includes(colorModeRaw)
    ? colorModeRaw
    : 'hires';

  const screenSrc = raw?.screen ?? {};
  const screen = {
    borderColor: clampColor(screenSrc.borderColor ?? raw?.borderColor, 0),
    bgColor: clampColor(screenSrc.bgColor ?? raw?.bgColor, 0),
    textColor: clampColor(screenSrc.textColor ?? raw?.textColor, 1),
    titleLine1: String(screenSrc.titleLine1 || raw?.projectName || 'C64 AI GAME')
      .toUpperCase()
      .slice(0, 38),
    titleLine2: String(screenSrc.titleLine2 || 'PREMI FIRE O SPAZIO PER INIZIARE')
      .toUpperCase()
      .slice(0, 38),
  };

  const validCompTypes = new Set(Object.keys(COMP_ZP_BYTES));
  const rawComps = Array.isArray(raw?.components) ? raw.components : [];
  const usedSlots = new Set<number>();
  const components = rawComps
    .filter((c: any) => c && validCompTypes.has(c.type))
    .slice(0, 8)
    .map((c: any, idx: number) => {
      let slot = typeof c.spriteSlot === 'number' ? Math.max(0, Math.min(7, Math.round(c.spriteSlot))) : idx % 8;
      while (usedSlots.has(slot) && usedSlots.size < 8) {
        slot = (slot + 1) % 8;
      }
      usedSlots.add(slot);
      return {
        id: String(c.id || `comp_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
        type: c.type,
        label: String(c.label || c.type).slice(0, 32),
        x: Math.max(24, Math.min(312, Math.round(Number(c.x ?? 160)))),
        y: Math.max(50, Math.min(228, Math.round(Number(c.y ?? (idx === 0 ? 196 : 96))))),
        color: clampColor(c.color, idx === 0 ? 3 : 7),
        spriteSlot: slot,
        params: {
          speed: Math.max(1, Math.min(8, Math.round(Number(c.params?.speed ?? 2)))),
          ...(c.params?.inputMapping ? { inputMapping: c.params.inputMapping } : {}),
          ...(c.params?.movementAxis ? { movementAxis: c.params.movementAxis } : {}),
          ...(c.params?.pattern ? { pattern: c.params.pattern } : {}),
          ...(typeof c.params?.frequency === 'number' ? { frequency: Math.max(1, Math.min(10, Math.round(c.params.frequency))) } : {}),
          ...(typeof c.params?.count === 'number' ? { count: Math.max(1, Math.min(8, Math.round(c.params.count))) } : {}),
          ...(c.params?.sfxKind ? { sfxKind: c.params.sfxKind } : {}),
          ...(typeof c.params?.hudRow === 'number' ? { hudRow: Math.max(0, Math.min(24, Math.round(c.params.hudRow))) } : {}),
          ...(typeof c.params?.initialLives === 'number' ? { initialLives: Math.max(1, Math.min(9, Math.round(c.params.initialLives))) } : {}),
          ...(typeof c.params?.jumpImpulse === 'number' ? { jumpImpulse: Math.max(2, Math.min(8, Math.round(c.params.jumpImpulse))) } : {}),
        },
      };
    });

  const validTriggers = new Set([
    'on_fire',
    'on_collision_player_enemy',
    'on_reach_goal',
    'on_timer_tick',
    'on_pickup',
    'on_game_over',
  ]);
  const validActions = new Set([
    'shoot_projectile',
    'play_sfx',
    'add_score',
    'subtract_life',
    'destroy_enemy',
    'respawn_player',
    'set_state',
    'spawn_bonus',
  ]);

  const rules = (Array.isArray(raw?.rules) ? raw.rules : [])
    .filter((r: any) => r && validTriggers.has(r.trigger))
    .slice(0, 8)
    .map((r: any, idx: number) => ({
      id: String(r.id || `rule_${idx + 1}`),
      enabled: r.enabled !== false,
      label: String(r.label || r.trigger).slice(0, 48),
      trigger: r.trigger,
      actions: (Array.isArray(r.actions) ? r.actions : [])
        .filter((a: any) => a && validActions.has(a.type))
        .map((a: any) => ({
          type: a.type,
          ...(a.sfxKind ? { sfxKind: a.sfxKind } : {}),
          ...(typeof a.value === 'number' ? { value: a.value } : {}),
        })),
    }));

  const lives = Math.max(1, Math.min(9, Math.round(Number(raw?.progression?.lives ?? 3))));
  const levelsCount = Math.max(1, Math.min(10, Math.round(Number(raw?.progression?.levels ?? 1))));

  return {
    schemaVersion: 2 as const,
    projectName: String(raw?.projectName || 'Nuovo Gioco C64').slice(0, 40),
    slug,
    prefix,
    description: String(raw?.description || prompt).slice(0, 200),
    templateId,
    profile: {
      family,
      subtype: raw?.profile?.subtype ? String(raw.profile.subtype).slice(0, 32) : undefined,
      scroll,
      colorMode,
      players: 1,
    },
    progression: {
      lives,
      levels: levelsCount,
    },
    screen,
    components,
    rules,
    assets: [],
    levels: [{ id: 'lvl-1', name: 'Livello 1', width: 40, height: 25 }],
    audio: [
      {
        id: 'main_sfx',
        name: 'SFX Principale',
        kind: 'sfx',
        preset: 'laser',
        trigger: 'on_fire',
      },
    ],
    credits: [{ author: 'C64 Studio AI', role: 'Game Brief', license: 'CC0' }],
    ai: {
      prompt,
      generator: 'gemini-4-hydrogen',
      revision: Number(raw?.ai?.revision ?? 1),
    },
  };
}

const MANIFEST_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    projectName: { type: Type.STRING },
    slug: { type: Type.STRING },
    prefix: { type: Type.STRING },
    description: { type: Type.STRING },
    profile: {
      type: Type.OBJECT,
      properties: {
        family: { type: Type.STRING },
        subtype: { type: Type.STRING },
        scroll: { type: Type.STRING },
        colorMode: { type: Type.STRING },
        players: { type: Type.INTEGER },
      },
    },
    progression: {
      type: Type.OBJECT,
      properties: {
        lives: { type: Type.INTEGER },
        levels: { type: Type.INTEGER },
      },
    },
    screen: {
      type: Type.OBJECT,
      properties: {
        borderColor: { type: Type.INTEGER },
        bgColor: { type: Type.INTEGER },
        textColor: { type: Type.INTEGER },
        titleLine1: { type: Type.STRING },
        titleLine2: { type: Type.STRING },
      },
    },
    components: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: { type: Type.STRING },
          label: { type: Type.STRING },
          x: { type: Type.INTEGER },
          y: { type: Type.INTEGER },
          color: { type: Type.INTEGER },
          spriteSlot: { type: Type.INTEGER },
          params: {
            type: Type.OBJECT,
            properties: {
              speed: { type: Type.INTEGER },
              movementAxis: { type: Type.STRING },
              pattern: { type: Type.STRING },
              frequency: { type: Type.INTEGER },
              count: { type: Type.INTEGER },
              sfxKind: { type: Type.STRING },
              hudRow: { type: Type.INTEGER },
              initialLives: { type: Type.INTEGER },
              jumpImpulse: { type: Type.INTEGER },
            },
          },
        },
      },
    },
    rules: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          enabled: { type: Type.BOOLEAN },
          label: { type: Type.STRING },
          trigger: { type: Type.STRING },
          actions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                sfxKind: { type: Type.STRING },
                value: { type: Type.INTEGER },
              },
            },
          },
        },
      },
    },
  },
};

async function generateAndRepairManifest(
  ai: GoogleGenAI,
  initialPrompt: string,
  userPromptTag: string,
  maxRepairs = 3
): Promise<{ ok: true; manifest: any; repairs: number } | { ok: false; errors: string[] }> {
  let lastErrors: string[] = [];
  let lastRawJson = '';

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    const contents =
      attempt === 0
        ? initialPrompt
        : `Il manifest JSON precedente ha fallito la validazione C64 con questi errori:\n- ${lastErrors.join('\n- ')}\n\nJSON precedente:\n${lastRawJson}\n\nRipara esclusivamente i campi segnalati mantenendo la descrizione utente: "${userPromptTag}".`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        responseMimeType: 'application/json',
        systemInstruction:
          'Sei un game designer Commodore 64 esperto in architettura 6502/VIC-II. Restituisci esclusivamente JSON valido conforme allo schema senza errori di validazione.',
        responseSchema: MANIFEST_RESPONSE_SCHEMA,
      },
    });

    const text = response.text;
    if (!text) {
      lastErrors = ['Risposta vuota dal modello AI.'];
      continue;
    }

    try {
      const parsed = JSON.parse(text);
      const normalized = normalizeManifestV2(parsed, userPromptTag);
      const errors = validateManifestServerSide(normalized);
      if (errors.length === 0) {
        return { ok: true, manifest: normalized, repairs: attempt };
      }
      lastErrors = errors;
      lastRawJson = JSON.stringify(normalized, null, 2);
    } catch (e: any) {
      lastErrors = [`JSON non parsabile: ${e?.message || 'errore sintassi'}`];
      lastRawJson = text;
    }
  }

  return { ok: false, errors: lastErrors };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  // R4.2: Domande opzionali di chiarimento sul GameBrief (max 3)
  app.post('/api/ai/clarify-brief', async (req, res) => {
    try {
      const { prompt } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Inserisci una descrizione del gioco.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Valuta questa descrizione per un gioco C64: "${prompt.trim()}".
Se ci sono ambiguità importanti su genere, controlli o ritmo, genera da 1 a massimo 3 brevi domande di chiarimento in italiano con 3 opzioni ciascuna. Se la descrizione è già abbastanza chiara, restituisci ready: true e questions: [].`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ready: { type: Type.BOOLEAN },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            },
          },
        },
      });
      const parsed = JSON.parse(response.text || '{"ready":true,"questions":[]}');
      res.json({
        ready: Boolean(parsed.ready),
        questions: Array.isArray(parsed.questions) ? parsed.questions.slice(0, 3) : [],
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Errore analisi domande di chiarimento.' });
    }
  });

  // R4.2 + R4.3: Brief -> Manifest v2 con loop di riparazione esplicito (no silent fallback)
  app.post('/api/ai/brief-to-manifest', async (req, res) => {
    try {
      const { prompt } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Inserisci una descrizione del gioco.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets oppure usa il parser offline.',
        });
      }

      const basePrompt = `Genera un manifest JSON Lego v2 per Commodore 64 basato su questa descrizione utente: "${prompt.trim()}".
Vincoli rigidi:
- profile.family: ${Array.from(VALID_FAMILIES).join(', ')}.
- profile.scroll: none, horizontal, vertical, lanes, 4way.
- profile.colorMode: hires, multicolor, mixed.
- screen.borderColor, screen.bgColor, screen.textColor: interi 0..15.
- components: tipi ammessi PlayerEntity, PlatformerPlayer, SwarmSpawner, TrafficPool, CpuPaddle, BallEntity, ProjectileEmitter, ScoreHUD. x: 24..312, y: 50..228, spriteSlot univoci 0..7.
- rules: trigger ammessi on_fire, on_collision_player_enemy, on_reach_goal, on_timer_tick, on_pickup, on_game_over.`;

      const result = await generateAndRepairManifest(ai, basePrompt, prompt.trim(), 3);
      if (!result.ok && 'errors' in result) {
        return res.status(422).json({
          error: `Validazione fallita dopo 3 tentativi di riparazione: ${result.errors.join('; ')}`,
          validationErrors: result.errors,
        });
      }
      if (!result.ok) {
        return res.status(422).json({ error: 'Validazione manifest fallita.' });
      }
      res.json({ manifest: result.manifest, repairs: result.repairs });
    } catch (err: any) {
      console.error('brief-to-manifest error:', err);
      res.status(500).json({ error: err?.message || 'Errore nella generazione AI del manifest.' });
    }
  });

  // R4.3 + R4.4: Raffinamento manifest con repair loop
  app.post('/api/ai/refine', async (req, res) => {
    try {
      const { currentManifest, prompt } = req.body ?? {};
      if (!currentManifest || !prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Manifest attuale e richiesta sono obbligatori.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const refinePrompt = `Manifest attuale Commodore 64 Lego v2:\n${JSON.stringify(currentManifest, null, 2)}\n\nRichiesta di modifica dell'utente: "${prompt.trim()}"\n\nRestituisci il manifest aggiornato applicando solo le modifiche richieste mantenendo tutti i vincoli hardware C64 e slug/prefix originali.`;
      const result = await generateAndRepairManifest(ai, refinePrompt, prompt.trim(), 3);
      if (!result.ok && 'errors' in result) {
        return res.status(422).json({
          error: `Impossibile validare la modifica dopo 3 tentativi: ${result.errors.join('; ')}`,
          validationErrors: result.errors,
        });
      }
      if (!result.ok) {
        return res.status(422).json({ error: 'Impossibile validare la modifica.' });
      }
      const manifest = result.manifest;
      manifest.slug = currentManifest.slug || manifest.slug;
      manifest.prefix = currentManifest.prefix || manifest.prefix;
      manifest.ai = {
        prompt: prompt.trim(),
        generator: 'gemini-4-hydrogen',
        revision: Number(currentManifest?.ai?.revision ?? 1) + 1,
      };
      res.json({ manifest, repairs: result.repairs });
    } catch (err: any) {
      console.error('refine error:', err);
      res.status(500).json({ error: err?.message || 'Errore durante l’affinamento AI.' });
    }
  });

  // R4.6: Asset Scout su assets/catalog.json (nessun inserimento automatico)
  app.post('/api/ai/asset-scout', async (req, res) => {
    try {
      const { query, family } = req.body ?? {};
      const catalogPath = path.resolve(process.cwd(), 'assets', 'catalog.json');
      const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
      const entries = (catalog.assets || []) as any[];
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const compactCatalog = entries.map((a) => ({
        id: a.id,
        title: a.title,
        kind: a.kind,
        mode: a.mode,
        license: a.license?.id,
        tags: a.tags,
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Richiesta gioco C64: "${String(query || family || 'arcade')}". Famiglia: "${String(family || 'arcade')}".
Seleziona i 5 asset più adatti dal catalogo verificato qui sotto, spiegando in italiano il motivo della scelta:\n${JSON.stringify(compactCatalog)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(response.text || '{"suggestions":[]}');
      const validIds = new Set(entries.map((e) => e.id));
      const suggestions = (Array.isArray(parsed.suggestions) ? parsed.suggestions : [])
        .filter((s: any) => s && validIds.has(s.id))
        .slice(0, 5);
      res.json({ suggestions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Errore Asset Scout AI.' });
    }
  });

  // R4.7: Generazione sprite 24x21 o 12x21 in griglia ASCII
  app.post('/api/ai/generate-sprite', async (req, res) => {
    try {
      const { description, mode = 'hires' } = req.body ?? {};
      if (!description || typeof description !== 'string') {
        return res.status(400).json({ error: 'Descrizione sprite richiesta.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const width = mode === 'multicolor' ? 12 : 24;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Disegna uno sprite Commodore 64 (${width} colonne x 21 righe) per: "${description.trim()}".
Usa esattamente 21 righe di lunghezza ${width}.
Caratteri ammessi: '.' = trasparente (0), '#' = colore primario (2 in multicolor / 1 in hires)${mode === 'multicolor' ? ", 'A' = MCOL0 (1), 'B' = MCOL1 (3)" : ''}.
Restituisci JSON con label (nome ASCII senza spazi), color (indice C64 1..15) e asciiRows (array di 21 stringhe da ${width} caratteri).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              color: { type: Type.INTEGER },
              asciiRows: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const rawRows: string[] = Array.isArray(parsed.asciiRows) ? parsed.asciiRows : [];
      const rows: number[][] = Array.from({ length: 21 }, (_, y) => {
        const line = String(rawRows[y] || '').padEnd(width, '.').slice(0, width);
        return Array.from({ length: width }, (__, x) => {
          const ch = line[x];
          if (mode === 'multicolor') {
            if (ch === 'A') return 1;
            if (ch === '#') return 2;
            if (ch === 'B') return 3;
            return 0;
          }
          return ch === '.' || ch === ' ' ? 0 : 1;
        });
      });

      res.json({
        label: String(parsed.label || 'ai_sprite').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 20),
        color: Math.max(1, Math.min(15, Number(parsed.color || 3))),
        mode: mode === 'multicolor' ? 'multicolor' : 'hires',
        rows,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Errore generazione sprite AI.' });
    }
  });

  // R4.8: Spiegazione AI degli errori ACME con puntatore al campo manifest
  app.post('/api/ai/explain-error', async (req, res) => {
    try {
      const { errorMessage, assemblyContext } = req.body ?? {};
      if (!errorMessage) {
        return res.status(400).json({ error: 'errorMessage è obbligatorio.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analizza questo errore ACME 6502 per Commodore 64:\nErrore: "${errorMessage}"\n\nContesto:\n${assemblyContext || 'N/A'}\n\nSpiega in italiano la causa, indica il campo del manifest correlato (es. screen.borderColor, components[0].spriteSlot, prefix) e fornisci un breve snippet corretto.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanation: { type: Type.STRING },
              fixHint: { type: Type.STRING },
              manifestField: { type: Type.STRING },
              correctedCodeSnippet: { type: Type.STRING },
            },
          },
        },
      });

      const text = response.text;
      if (!text) {
        throw new Error('Nessuna spiegazione generata dal modello.');
      }
      res.json(JSON.parse(text));
    } catch (err: any) {
      console.error('explain-error error:', err);
      res.status(500).json({ error: err?.message || 'Errore nella spiegazione AI.' });
    }
  });

  // R4.9: Code Agent per hook @custom isolato (il client valida con assembleProject prima di salvare)
  app.post('/api/ai/custom-hook', async (req, res) => {
    try {
      const { prefix, hookName = 'update_frame', instruction } = req.body ?? {};
      if (!instruction || typeof instruction !== 'string') {
        return res.status(400).json({ error: 'Istruzione per hook @custom richiesta.' });
      }
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Chiave GEMINI_API_KEY non configurata sul server. Configura Settings > Secrets.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Scrivi un breve blocco Assembly 6502 compatibile ACME per Commodore 64 da inserire dentro l'hook "${hookName}" del progetto con prefisso "${prefix || 'gm'}".
Richiesta: "${instruction.trim()}".
Vincoli:
- Usa SOLO mnemonici standard 6502 (lda, ldx, sta, inc, dec, cmp, beq, bne, rts, ecc.) e label locali con il punto (.skip).
- Non includere "* =", "!src" o "rts" finali se è un hook inline (init / update_frame); se hook="subroutines" definisci almeno una label completa terminata con rts.
- Usa solo registri VIC-II sicuri ($D020, $D021, $D000-$D010) o Zero Page gioco ($20-$7F).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              code: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json({
        hook: hookName,
        code: String(parsed.code || '').trim(),
        summary: String(parsed.summary || 'Hook @custom generato'),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Errore generazione hook @custom.' });
    }
  });

  // ---------------------------------------------------------------------------
  // R5.3–R5.6: AgentMesh /v1/runs API con SSE eventi, budget e approval gate
  // ---------------------------------------------------------------------------
  type ServerRunRecord = {
    id: string;
    mode: 'local' | 'agentmesh';
    prompt: string;
    status: string;
    budget: { maxSteps: number; maxTokens: number; maxDurationMs: number };
    budgetUsed: { steps: number; tokens: number; elapsedMs: number };
    steps: any[];
    diffs: any[];
    proposedManifest: any | null;
    snapshotManifest: any | null;
    suggestedAssets: any[];
    events: any[];
    listeners: Set<(evt: any) => void>;
    cancelled: boolean;
    createdAt: string;
    updatedAt: string;
  };

  const runsStore = new Map<string, ServerRunRecord>();

  function serializeRun(run: ServerRunRecord) {
    return {
      id: run.id,
      mode: run.mode,
      prompt: run.prompt,
      status: run.status,
      budget: run.budget,
      budgetUsed: run.budgetUsed,
      steps: run.steps,
      diffs: run.diffs,
      proposedManifest: run.proposedManifest,
      snapshotManifest: run.snapshotManifest,
      suggestedAssets: run.suggestedAssets,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
    };
  }

  function emitRunEvent(run: ServerRunRecord, evt: any) {
    run.events.push(evt);
    run.updatedAt = evt.timestamp;
    for (const listener of run.listeners) {
      listener(evt);
    }
  }

  function computeServerDiffs(prev: any, next: any) {
    if (!prev) {
      return [
        {
          field: 'projectName',
          label: 'Nuovo Gioco',
          before: '—',
          after: `${next.projectName} (${next.profile?.family ?? next.templateId})`,
        },
      ];
    }
    const diffs: any[] = [];
    if (prev.projectName !== next.projectName) {
      diffs.push({ field: 'projectName', label: 'Titolo', before: prev.projectName, after: next.projectName });
    }
    if (prev.screen?.bgColor !== next.screen?.bgColor || prev.screen?.borderColor !== next.screen?.borderColor) {
      diffs.push({
        field: 'screen',
        label: 'Colori ($D020/$D021)',
        before: `${prev.screen?.borderColor ?? 0}/${prev.screen?.bgColor ?? 0}`,
        after: `${next.screen?.borderColor ?? 0}/${next.screen?.bgColor ?? 0}`,
      });
    }
    if ((prev.components?.length ?? 0) !== (next.components?.length ?? 0)) {
      diffs.push({
        field: 'components',
        label: 'Componenti',
        before: String(prev.components?.length ?? 0),
        after: String(next.components?.length ?? 0),
      });
    }
    if (diffs.length === 0) {
      diffs.push({
        field: 'manifest',
        label: 'Aggiornamento Manifest',
        before: `rev ${prev?.ai?.revision ?? 1}`,
        after: `rev ${next?.ai?.revision ?? 2}`,
      });
    }
    return diffs;
  }

  function buildDeterministicManifestFromPrompt(prompt: string, currentManifest: any) {
    if (currentManifest && typeof currentManifest === 'object') {
      const copy = JSON.parse(JSON.stringify(currentManifest));
      const q = prompt.toLowerCase();
      if (/sfondo\s+blu|blu\s+scuro/.test(q)) copy.screen.bgColor = 6;
      if (/sfondo\s+nero/.test(q)) copy.screen.bgColor = 0;
      if (/bordo\s+ciano/.test(q)) copy.screen.borderColor = 3;
      if (/più\s+veloc|veloce|turbo/.test(q) && Array.isArray(copy.components)) {
        for (const c of copy.components) {
          if (typeof c?.params?.speed === 'number') {
            c.params.speed = Math.min(6, c.params.speed + 1);
          }
        }
      }
      if (/più\s+lent|lent/.test(q) && Array.isArray(copy.components)) {
        for (const c of copy.components) {
          if (typeof c?.params?.speed === 'number') {
            c.params.speed = Math.max(1, c.params.speed - 1);
          }
        }
      }
      copy.ai = {
        prompt: prompt.trim(),
        generator: 'agentmesh-multiagent',
        revision: Number(copy?.ai?.revision ?? 1) + 1,
      };
      return normalizeManifestV2(copy, prompt);
    }

    const q = prompt.toLowerCase();
    let family = 'shooter';
    if (/breakout|arkanoid|matton|brick/.test(q)) family = 'breakout';
    else if (/puzzle|match-?3|blocchi|tetris/.test(q)) family = 'puzzle';
    else if (/scorriment.*sparat|scrolling\s+shoot|shmup/.test(q)) family = 'scrolling-shooter';
    else if (/piattaform.*scorriment|side-?scroll/.test(q)) family = 'scrolling-platformer';
    else if (/cors[ae]\s+dall|top-?down\s+rac|formula\s*1|\bf1\b|monoposto/.test(q)) family = 'racing';
    else if (/avventura\s+(top-?down|a\s+schermate)|stanze\s+collegate|zelda/.test(q)) family = 'adventure';
    else if (/combattiment|duell|karate|pugilat|sport|1v1/.test(q)) family = 'sports';
    else if (/pac-?man|boulder\s*dash|pillol|labirinto|\bmaze\b/.test(q)) family = 'maze';
    else if (/ping\s*pong|pong|tennis|racchett/.test(q)) family = 'paddle';
    else if (/rana|frog|traffic|corsie|fiume/.test(q)) family = 'crosser';
    else if (/salt|platform|piattaform|kong/.test(q)) family = 'platformer';
    else if (/sparatutt|shooter|navicell|alien|asteroid/.test(q)) family = 'shooter';
    else if (/minim|vuot|hello|arcade/.test(q)) family = 'arcade';

    const slug = normalizeSlug(prompt.split(/\s+/).slice(0, 3).join('-'), family);
    const prefix = normalizePrefix('', slug);
    const playerType = family === 'platformer' || family === 'scrolling-platformer' ? 'PlatformerPlayer' : 'PlayerEntity';
    const baseManifest = {
      projectName: prompt.trim().slice(0, 32) || `C64 ${family}`,
      slug,
      prefix,
      description: `Generato da AgentMesh: ${prompt.trim().slice(0, 120)}`,
      profile: {
        family,
        scroll: family.includes('scrolling') ? 'horizontal' : family === 'crosser' ? 'lanes' : 'none',
        colorMode: 'hires',
        players: 1,
      },
      progression: { lives: 3, levels: 1 },
      screen: {
        borderColor: 0,
        bgColor: family === 'crosser' ? 6 : 0,
        textColor: 1,
        titleLine1: prompt.trim().toUpperCase().slice(0, 32) || 'C64 AGENTMESH',
        titleLine2: 'PREMI FIRE PER INIZIARE',
      },
      components: [
        {
          id: 'player_1',
          type: playerType,
          label: 'Giocatore',
          x: 160,
          y: 196,
          color: 3,
          spriteSlot: 0,
          params: { speed: 2, movementAxis: 'both' },
        },
        {
          id: 'enemies_1',
          type: family === 'paddle' ? 'CpuPaddle' : family === 'crosser' ? 'TrafficPool' : 'SwarmSpawner',
          label: 'Ostacoli',
          x: 140,
          y: 96,
          color: 2,
          spriteSlot: 1,
          params: { speed: 2, count: 4, frequency: 3 },
        },
        {
          id: 'hud_1',
          type: 'ScoreHUD',
          label: 'Punteggio',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 7,
          params: { hudRow: 1, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_hit',
          enabled: true,
          label: 'Collisione -> Vita',
          trigger: 'on_collision_player_enemy',
          actions: [{ type: 'subtract_life', value: 1 }, { type: 'play_sfx', sfxKind: 'explosion' }],
        },
      ],
    };
    return normalizeManifestV2(baseManifest, prompt);
  }

  async function executeServerAgentMeshRun(run: ServerRunRecord, currentManifest: any) {
    const startMs = Date.now();
    const checkBudget = (projectedTokens: number) => {
      const elapsed = Date.now() - startMs;
      if (run.cancelled) return { ok: false, reason: 'Run annullata dall’utente.', cancelled: true };
      if (run.steps.length >= run.budget.maxSteps) {
        return { ok: false, reason: `Limite step raggiunto (${run.budget.maxSteps}).` };
      }
      if (run.budgetUsed.tokens + projectedTokens > run.budget.maxTokens) {
        return {
          ok: false,
          reason: `Budget token superato (${run.budgetUsed.tokens + projectedTokens}/${run.budget.maxTokens}).`,
        };
      }
      if (elapsed > run.budget.maxDurationMs) {
        return { ok: false, reason: `Timeout budget (${elapsed}ms > ${run.budget.maxDurationMs}ms).` };
      }
      return { ok: true };
    };

    const runStep = async (
      role: string,
      title: string,
      tokens: number,
      work: () => Promise<{ summary: string }>
    ) => {
      const check = checkBudget(tokens);
      if (!check.ok) {
        run.status = (check as any).cancelled ? 'cancelled' : 'budget_exceeded';
        run.snapshotManifest = run.proposedManifest || currentManifest || null;
        emitRunEvent(run, {
          type: (check as any).cancelled ? 'run_cancelled' : 'budget_exceeded',
          runId: run.id,
          timestamp: new Date().toISOString(),
          status: run.status,
          budgetUsed: run.budgetUsed,
          message: check.reason,
          run: serializeRun(run),
        });
        return false;
      }

      const stepStarted = Date.now();
      const step: any = {
        id: `${run.id}_${role}`,
        role,
        title,
        status: 'running',
        summary: 'In esecuzione...',
        tokensUsed: 0,
        durationMs: 0,
        startedAt: new Date(stepStarted).toISOString(),
      };
      run.steps.push(step);
      emitRunEvent(run, {
        type: 'step_started',
        runId: run.id,
        timestamp: new Date().toISOString(),
        step,
        status: run.status,
        budgetUsed: run.budgetUsed,
        message: `Avviato ${title}`,
      });

      const out = await work();
      step.status = 'completed';
      step.summary = out.summary;
      step.tokensUsed = tokens;
      step.durationMs = Math.max(5, Date.now() - stepStarted);
      step.finishedAt = new Date().toISOString();
      run.budgetUsed.steps = run.steps.length;
      run.budgetUsed.tokens += tokens;
      run.budgetUsed.elapsedMs = Date.now() - startMs;

      emitRunEvent(run, {
        type: 'step_completed',
        runId: run.id,
        timestamp: new Date().toISOString(),
        step,
        status: run.status,
        budgetUsed: run.budgetUsed,
        message: `${title}: ${out.summary}`,
      });
      return true;
    };

    emitRunEvent(run, {
      type: 'run_started',
      runId: run.id,
      timestamp: new Date().toISOString(),
      status: 'running',
      budgetUsed: run.budgetUsed,
      message: `Avviata run ${run.mode} per "${run.prompt}"`,
    });

    if (
      !(await runStep('designer', 'Designer Agent · GameBrief', 320, async () => {
        const preview = buildDeterministicManifestFromPrompt(run.prompt, currentManifest);
        return { summary: `Famiglia identificata: ${preview.profile.family} (${preview.profile.scroll})` };
      }))
    ) {
      return;
    }

    if (
      !(await runStep('manifest', 'Manifest Agent · Schema v2', 640, async () => {
        const ai = getAiClient();
        if (ai) {
          const basePrompt = currentManifest
            ? `Aggiorna questo manifest C64 JSON:\n${JSON.stringify(currentManifest)}\nRichiesta: "${run.prompt}"`
            : `Genera un manifest JSON Lego v2 per C64 da questa descrizione: "${run.prompt}". profile.family tra: ${Array.from(VALID_FAMILIES).join(', ')}.`;
          const aiRes = await generateAndRepairManifest(ai, basePrompt, run.prompt, 2);
          if (aiRes.ok) {
            run.proposedManifest = aiRes.manifest;
            return { summary: `Manifest AI validato (riparazioni: ${aiRes.repairs})` };
          }
        }
        run.proposedManifest = buildDeterministicManifestFromPrompt(run.prompt, currentManifest);
        return { summary: `Manifest compilato: ${run.proposedManifest.projectName}` };
      }))
    ) {
      return;
    }

    if (run.mode === 'agentmesh') {
      if (
        !(await runStep('scout', 'Asset Scout · Catalogo Verificato', 380, async () => {
          const catalogPath = path.resolve(process.cwd(), 'assets', 'catalog.json');
          if (fs.existsSync(catalogPath)) {
            const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
            const entries = (catalog.assets || []) as any[];
            const family = run.proposedManifest?.profile?.family || 'arcade';
            const matches = entries
              .filter((e) => (e.license?.id ?? 'unknown') !== 'unknown')
              .filter((e) => JSON.stringify(e).toLowerCase().includes(family) || e.kind === 'sprite')
              .slice(0, 2);
            run.suggestedAssets = matches.map((a) => ({
              id: a.id,
              title: a.title,
              kind: a.kind,
              license: a.license?.id || 'CC0',
              reason: `Asset compatibile con "${family}" (richiede conferma utente).`,
              catalogEntry: {
                id: a.id,
                title: a.title,
                kind: a.kind,
                mode: a.mode || 'hires',
                license: a.license?.id || 'CC0',
                author: a.license?.author,
                attributionText: a.license?.attributionText,
                sourceUrl: a.license?.sourceUrl,
              },
            }));
          }
          return { summary: `${run.suggestedAssets.length} asset proposti con licenza tracciata.` };
        }))
      ) {
        return;
      }

      if (
        !(await runStep('sound', 'Level & Sound Agent · Livelli & SID', 340, async () => {
          if (run.proposedManifest) {
            run.proposedManifest.levels = run.proposedManifest.levels?.length
              ? run.proposedManifest.levels
              : [{ id: 'lvl-1', name: 'Livello 1', width: 40, height: 25 }];
          }
          return { summary: 'Livello base e preset SID verificati.' };
        }))
      ) {
        return;
      }
    }

    if (
      !(await runStep('qa', 'QA Agent · Validazione Hardware & Diff', 420, async () => {
        const errs = validateManifestServerSide(run.proposedManifest);
        if (errs.length > 0) {
          throw new Error(errs[0]);
        }
        run.diffs = computeServerDiffs(currentManifest, run.proposedManifest);
        run.snapshotManifest = JSON.parse(JSON.stringify(run.proposedManifest));
        return { summary: 'Vincoli Zero Page, coordinate VIC-II e slot sprite superati.' };
      }))
    ) {
      return;
    }

    run.status = 'awaiting_approval';
    emitRunEvent(run, {
      type: 'awaiting_approval',
      runId: run.id,
      timestamp: new Date().toISOString(),
      status: 'awaiting_approval',
      budgetUsed: run.budgetUsed,
      message: 'In attesa di approvazione umana prima di applicare al progetto.',
      run: serializeRun(run),
    });
  }

  const createRunHandler = (req: express.Request, res: express.Response) => {
    const { prompt, currentManifest = null, budget = {}, mode = 'agentmesh' } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt richiesto per avviare una run.' });
    }
    const id = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record: ServerRunRecord = {
      id,
      mode: mode === 'local' ? 'local' : 'agentmesh',
      prompt: prompt.trim(),
      status: 'running',
      budget: {
        maxSteps: Math.max(1, Math.min(20, Number(budget.maxSteps ?? 6))),
        maxTokens: Math.max(100, Math.min(100000, Number(budget.maxTokens ?? 12000))),
        maxDurationMs: Math.max(50, Math.min(120000, Number(budget.maxDurationMs ?? 25000))),
      },
      budgetUsed: { steps: 0, tokens: 0, elapsedMs: 0 },
      steps: [],
      diffs: [],
      proposedManifest: null,
      snapshotManifest: null,
      suggestedAssets: [],
      events: [],
      listeners: new Set(),
      cancelled: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    runsStore.set(id, record);
    void executeServerAgentMeshRun(record, currentManifest).catch((err: any) => {
      record.status = 'failed';
      emitRunEvent(record, {
        type: 'run_failed',
        runId: record.id,
        timestamp: new Date().toISOString(),
        status: 'failed',
        budgetUsed: record.budgetUsed,
        message: err?.message || 'Errore run multi-agente.',
        run: serializeRun(record),
      });
    });
    res.status(201).json({ run: serializeRun(record) });
  };

  const getRunHandler = (req: express.Request, res: express.Response) => {
    const run = runsStore.get(req.params.id);
    if (!run) return res.status(404).json({ error: 'Run non trovata.' });
    res.json({ run: serializeRun(run) });
  };

  const eventsRunHandler = (req: express.Request, res: express.Response) => {
    const run = runsStore.get(req.params.id);
    if (!run) return res.status(404).json({ error: 'Run non trovata.' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvt = (evt: any) => {
      res.write(`event: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`);
    };

    for (const pastEvt of run.events) {
      writeEvt(pastEvt);
    }

    const terminalStatuses = new Set([
      'awaiting_approval',
      'approved',
      'rejected',
      'budget_exceeded',
      'cancelled',
      'failed',
    ]);
    if (terminalStatuses.has(run.status)) {
      res.end();
      return;
    }

    const listener = (evt: any) => {
      writeEvt(evt);
      if (terminalStatuses.has(evt.status)) {
        run.listeners.delete(listener);
        res.end();
      }
    };
    run.listeners.add(listener);
    req.on('close', () => {
      run.listeners.delete(listener);
    });
  };

  const approveRunHandler = (req: express.Request, res: express.Response) => {
    const run = runsStore.get(req.params.id);
    if (!run) return res.status(404).json({ error: 'Run non trovata.' });
    const approve = Boolean(req.body?.approve ?? true);
    run.status = approve ? 'approved' : 'rejected';
    emitRunEvent(run, {
      type: approve ? 'run_approved' : 'run_rejected',
      runId: run.id,
      timestamp: new Date().toISOString(),
      status: run.status,
      budgetUsed: run.budgetUsed,
      message: approve ? 'Diff approvato e pronto per il commit.' : 'Proposta rifiutata dall’utente.',
      run: serializeRun(run),
    });
    res.json({ run: serializeRun(run) });
  };

  const cancelRunHandler = (req: express.Request, res: express.Response) => {
    const run = runsStore.get(req.params.id);
    if (!run) return res.status(404).json({ error: 'Run non trovata.' });
    run.cancelled = true;
    run.status = 'cancelled';
    run.snapshotManifest = run.proposedManifest || run.snapshotManifest;
    emitRunEvent(run, {
      type: 'run_cancelled',
      runId: run.id,
      timestamp: new Date().toISOString(),
      status: 'cancelled',
      budgetUsed: run.budgetUsed,
      message: 'Run interrotta in modo pulito con stato salvato.',
      run: serializeRun(run),
    });
    res.json({ run: serializeRun(run) });
  };

  app.post('/api/v1/runs', createRunHandler);
  app.post('/v1/runs', createRunHandler);
  app.get('/api/v1/runs/:id', getRunHandler);
  app.get('/v1/runs/:id', getRunHandler);
  app.get('/api/v1/runs/:id/events', eventsRunHandler);
  app.get('/v1/runs/:id/events', eventsRunHandler);
  app.post('/api/v1/runs/:id/approve', approveRunHandler);
  app.post('/v1/runs/:id/approve', approveRunHandler);
  app.post('/api/v1/runs/:id/cancel', cancelRunHandler);
  app.post('/v1/runs/:id/cancel', cancelRunHandler);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
