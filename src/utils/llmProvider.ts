import { GoogleGenAI } from '@google/genai';

export type LlmPurpose =
  | 'clarify-brief'
  | 'brief-to-manifest'
  | 'refine'
  | 'asset-scout'
  | 'generate-sprite'
  | 'explain-error'
  | 'custom-hook';

export interface LlmJsonRequest {
  purpose: LlmPurpose;
  contents: string;
  systemInstruction?: string;
  responseSchema?: unknown;
  model?: string;
}

export interface LlmJsonResponse {
  text: string;
  provider: 'gemini' | 'fake';
  model: string;
}

export interface LlmProvider {
  readonly name: 'gemini' | 'fake';
  readonly model: string;
  isConfigured(): boolean;
  generateJson(req: LlmJsonRequest): Promise<LlmJsonResponse>;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export class GeminiLlmProvider implements LlmProvider {
  readonly name = 'gemini' as const;
  readonly model: string;
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, model = DEFAULT_GEMINI_MODEL) {
    this.model = model;
    this.client = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  isConfigured(): boolean {
    return true;
  }

  async generateJson(req: LlmJsonRequest): Promise<LlmJsonResponse> {
    const model = req.model || this.model;
    const response = await this.client.models.generateContent({
      model,
      contents: req.contents,
      config: {
        responseMimeType: 'application/json',
        ...(req.systemInstruction ? { systemInstruction: req.systemInstruction } : {}),
        ...(req.responseSchema ? { responseSchema: req.responseSchema as any } : {}),
      },
    });
    return {
      text: response.text ?? '',
      provider: 'gemini',
      model,
    };
  }
}

export type FakeLlmScriptItem =
  | string
  | ((req: LlmJsonRequest, callIndex: number) => string);

export interface FakeLlmProviderOptions {
  model?: string;
  scriptedResponses?: FakeLlmScriptItem[];
}

/**
 * Provider offline deterministico per CI/test (attivabile con USE_FAKE_LLM=1).
 * Zero chiamate di rete esterne; supporta risposte scriptate per testare
 * esplicitamente il loop di riparazione LLM senza modificare la pipeline.
 */
export class FakeLlmProvider implements LlmProvider {
  readonly name = 'fake' as const;
  readonly model: string;
  private callCount = 0;
  private readonly scriptedResponses: FakeLlmScriptItem[];

  constructor(options: FakeLlmProviderOptions = {}) {
    this.model = options.model ?? 'fake-llm-deterministic';
    this.scriptedResponses = options.scriptedResponses ?? [];
  }

  isConfigured(): boolean {
    return true;
  }

  getCallCount(): number {
    return this.callCount;
  }

  async generateJson(req: LlmJsonRequest): Promise<LlmJsonResponse> {
    const idx = this.callCount++;
    const scripted = this.scriptedResponses[idx];
    if (scripted !== undefined) {
      const text = typeof scripted === 'function' ? scripted(req, idx) : scripted;
      return { text, provider: 'fake', model: this.model };
    }

    const text = buildDeterministicFakeJson(req);
    return { text, provider: 'fake', model: this.model };
  }
}

function detectFamilyFromText(text: string): string {
  const q = text.toLowerCase();
  if (/breakout|arkanoid|matton|brick/.test(q)) return 'breakout';
  if (/puzzle|match-?3|blocchi|tetris/.test(q)) return 'puzzle';
  if (/scorriment.*sparat|scrolling\s+shoot|shmup/.test(q)) return 'scrolling-shooter';
  if (/piattaform.*scorriment|side-?scroll/.test(q)) return 'scrolling-platformer';
  if (/cors[ae]\s+dall|top-?down\s+rac|formula\s*1|\bf1\b|monoposto/.test(q)) return 'racing';
  if (/avventura|stanze|zelda/.test(q)) return 'adventure';
  if (/combattiment|duell|sport|1v1/.test(q)) return 'sports';
  if (/pac-?man|boulder|labirint|maze/.test(q)) return 'maze';
  if (/ping\s*pong|pong|racchett/.test(q)) return 'paddle';
  if (/rana|frog|traffic|corsie|fiume/.test(q)) return 'crosser';
  if (/salt|platform|piattaform|kong/.test(q)) return 'platformer';
  if (/minim|vuot|hello/.test(q)) return 'arcade';
  return 'shooter';
}

function buildDeterministicFakeJson(req: LlmJsonRequest): string {
  const raw = req.contents;

  if (req.purpose === 'clarify-brief') {
    const tooShort = raw.length < 18;
    return JSON.stringify({
      ready: !tooShort,
      questions: tooShort
        ? [
            {
              id: 'q_family',
              question: 'Che genere di gioco Commodore 64 preferisci?',
              options: ['Sparatutto arcade', 'Platformer', 'Corsie / Frogger'],
            },
          ]
        : [],
    });
  }

  if (req.purpose === 'brief-to-manifest' || req.purpose === 'refine') {
    const family = detectFamilyFromText(raw);
    const isBlue = /blu|blue|mare|fiume/.test(raw.toLowerCase());
    const isPlatformer = family === 'platformer' || family === 'scrolling-platformer';
    return JSON.stringify({
      projectName: `C64 ${family.toUpperCase()}`,
      slug: `fake-${family}`,
      prefix: 'fk1',
      description: `Manifest deterministico generato da FakeLlmProvider (${family}).`,
      profile: {
        family,
        scroll: family === 'crosser' ? 'lanes' : family.includes('scrolling') ? 'horizontal' : 'none',
        colorMode: 'hires',
        players: 1,
      },
      progression: { lives: 3, levels: 1 },
      screen: {
        borderColor: 0,
        bgColor: isBlue ? 6 : 0,
        textColor: 1,
        titleLine1: `C64 ${family.toUpperCase()}`,
        titleLine2: 'PREMI FIRE PER INIZIARE',
      },
      components: [
        {
          id: 'fk_player',
          type: isPlatformer ? 'PlatformerPlayer' : 'PlayerEntity',
          label: 'Giocatore',
          x: 160,
          y: 196,
          color: 13,
          spriteSlot: 0,
          params: { speed: 2, movementAxis: 'horizontal' },
        },
        {
          id: 'fk_enemy',
          type: family === 'paddle' ? 'CpuPaddle' : family === 'crosser' ? 'TrafficPool' : 'SwarmSpawner',
          label: 'Nemico',
          x: 140,
          y: 96,
          color: 2,
          spriteSlot: 1,
          params: { speed: 2, count: 3, frequency: 2 },
        },
        {
          id: 'fk_hud',
          type: 'ScoreHUD',
          label: 'Punteggio',
          x: 32,
          y: 52,
          color: 1,
          spriteSlot: 7,
          params: { hudRow: 0, initialLives: 3 },
        },
      ],
      rules: [
        {
          id: 'r_fk_hit',
          enabled: true,
          label: 'Collisione -> -1 Vita',
          trigger: 'on_collision_player_enemy',
          actions: [{ type: 'subtract_life', value: 1 }, { type: 'play_sfx', sfxKind: 'explosion' }],
        },
      ],
    });
  }

  if (req.purpose === 'asset-scout') {
    const ids = Array.from(raw.matchAll(/"id"\s*:\s*"([^"]+)"/g)).map((m) => m[1]);
    return JSON.stringify({
      suggestions: ids.slice(0, 3).map((id) => ({
        id,
        reason: 'Selezionato deterministicamente dal catalogo verificato (FakeLlmProvider).',
      })),
    });
  }

  if (req.purpose === 'generate-sprite') {
    const isMc = raw.includes('12 colonne');
    const row = isMc ? '....####....' : '........########........';
    return JSON.stringify({
      label: 'fake_sprite',
      color: 3,
      asciiRows: Array.from({ length: 21 }, () => row),
    });
  }

  if (req.purpose === 'explain-error') {
    return JSON.stringify({
      explanation: 'Errore analizzato in modalità offline deterministica.',
      fixHint: 'Verifica i colori hardware (0..15) e gli slot sprite univoci (0..7).',
      manifestField: 'screen.borderColor',
      correctedCodeSnippet: '    lda #COLOR_BLACK\n    jsr vic_set_border',
    });
  }

  return JSON.stringify({
    code: '    inc $D020 ; effetto bordo deterministico',
    summary: 'Hook @custom generato da FakeLlmProvider',
  });
}

export function createLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider | null {
  if (env.USE_FAKE_LLM === '1' || env.USE_FAKE_LLM === 'true') {
    return new FakeLlmProvider();
  }
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GeminiLlmProvider(apiKey);
}

export interface RepairLoopResult<T> {
  ok: boolean;
  value?: T;
  repairs: number;
  attempts: number;
  outcome: 'codegen-success' | 'llm-success' | 'failed';
  errors: string[];
}

/**
 * Esegue il loop deterministico di generazione + validazione + riparazione JSON.
 * Distingue esplicitamente:
 * - codegen-success: fallback o compilazione deterministica senza riparazioni LLM
 * - llm-success: output LLM validato (anche dopo 1+ cicli di riparazione)
 * - failed: superato maxRepairs senza validazione pulita (mai fallback silenzioso)
 */
export async function runJsonRepairLoop<T>(params: {
  provider: LlmProvider;
  purpose: LlmPurpose;
  initialPrompt: string;
  systemInstruction?: string;
  responseSchema?: unknown;
  maxRepairs?: number;
  parseAndNormalize: (rawObj: unknown) => T;
  validate: (candidate: T) => string[];
  formatRepairPrompt: (lastErrors: string[], lastRawJson: string) => string;
}): Promise<RepairLoopResult<T>> {
  const maxRepairs = params.maxRepairs ?? 3;
  let lastErrors: string[] = [];
  let lastRawJson = '';

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    const contents =
      attempt === 0
        ? params.initialPrompt
        : params.formatRepairPrompt(lastErrors, lastRawJson);

    const response = await params.provider.generateJson({
      purpose: params.purpose,
      contents,
      systemInstruction: params.systemInstruction,
      responseSchema: params.responseSchema,
    });

    const text = response.text;
    if (!text) {
      lastErrors = ['Risposta vuota dal modello AI.'];
      continue;
    }

    try {
      const parsed = JSON.parse(text);
      const normalized = params.parseAndNormalize(parsed);
      const errors = params.validate(normalized);
      if (errors.length === 0) {
        return {
          ok: true,
          value: normalized,
          repairs: attempt,
          attempts: attempt + 1,
          outcome: 'llm-success',
          errors: [],
        };
      }
      lastErrors = errors;
      lastRawJson = JSON.stringify(normalized, null, 2);
    } catch (e: any) {
      lastErrors = [`JSON non parsabile: ${e?.message || 'errore sintassi'}`];
      lastRawJson = text;
    }
  }

  return {
    ok: false,
    repairs: maxRepairs,
    attempts: maxRepairs + 1,
    outcome: 'failed',
    errors: lastErrors,
  };
}
