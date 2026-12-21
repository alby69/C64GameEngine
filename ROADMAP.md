# ROADMAP — C64GameEngine

> **Visione:** creare un gioco per Commodore 64 descrivendolo a parole. L'utente passa da wizard guidati e/o da una chat; agenti AI specializzati compilano un *manifest* validato; un codegen deterministico produce l'assembly 6502; l'utente prova il gioco nell'emulatore e lo affina.
>
> Ultimo aggiornamento: 14 dicembre 2026 · Architettura v3: [`docs/PROPOSTE_ARCHITETTURA_V3.md`](docs/PROPOSTE_ARCHITETTURA_V3.md)
> Componente esterno futuro: **AgentMesh** (ID `AM-*`, vedi `agentmesh/docs/PROPOSTE_C64.md`)

**Legenda** — Sforzo: `S` ≤ 2 giorni · `M` ≈ 1 settimana · `L` ≥ 2 settimane. Priorità: 🔴 blocca il resto · 🟡 importante · 🟢 desiderabile.
Ogni voce ha un criterio di accettazione verificabile ed una colonna **Evidenza** verificata in CI (`tools/roadmap_check.sh`); una voce è chiusa solo quando il criterio è soddisfatto.

---

## Principi guida

1. **Manifest-first:** l'AI produce dati validati (`project.json`), non assembly. L'assembly nasce dal codegen deterministico.
2. **Nessun fallback silenzioso:** se l'output AI non è valido si ripara o si segnala l'errore, mai si inventa un default.
3. **Utente nel ciclo:** ogni modifica AI è un diff accettabile/rifiutabile; nessun asset o scelta estetica viene inserita dall'AI senza conferma.
4. **Licenze tracciate (enum chiuso):** classi ammesse `free-reuse` (`CC0`, `public-domain`), `attribution` (`CC-BY-3.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`), `restricted-terms`, `own`, `unknown`. `unknown` è solo locale e blocca l'export pubblico (`LIC-001`); `restricted-terms` richiede accettazione esplicita (`LIC-002`); `attribution` genera `CREDITS.txt` (`LIC-003`).
5. **Determinismo e purezza:** stesso input + stesse opzioni producono identico IR `c64asset/1` e byte ACME su browser e Node; decodifica file/DOM separata dagli algoritmi puri.
6. **Indipendenza:** C64GameEngine funziona senza AgentMesh e senza AI (modalità manuale sempre disponibile).

---

## Storico — già completato

Riepilogo di ciò che esiste (il dettaglio, con date e note, è nella vista `src/components/RoadmapView.tsx`):

- Engine a 17+ moduli opt-in: VIC-II, SID, sprite, multiplexer 24 sprite, raster lanes, arbitro IRQ unificato, tilemap+RLE, collisioni (AABB, `$D01E`, tile), musica 3 voci, input joystick/tastiera, testo, matematica, `object_pool`, `platformer_physics`, `platformer_player` + `engine_api.inc`, `c64assert.inc` e `macros.inc`.
- 7 giochi: `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne`.
- Studio web: workspace/IDE, wizard, editor sprite/charset/schermi/mappe, SID Studio, emulatore + monitor/debugger, profiler cicli, export `.d64`/`.c64proj.json`/`CREDITS.txt`, import PNG→C64 (Lab + IR `C64Asset` + dithering 2×2 + anteprima/mappa errori + tileset deduplicati), import/export `.spm`, Asset Browser da catalogo, sistema LEGO (`project.json` v2 + codegen + hook `@custom`, 13 template).
- Test: emulatore 6502 `tools/c64test.py` su tutti e 7 i giochi; suite unitaria Vitest (`npm test`).
- Docker (nginx + ACME), CI GitHub Actions (`.github/workflows/ci.yml`), `Makefile` unificato.

---

## 1. Stato attuale (verificato)

| Area | Stato | Evidenza |
|---|---|---|
| Engine 6502 | Moduli opt-in via flag `ENGINE_USE_*` + `modules.tsv` + `irq.asm` + `macros.inc` + `engine_api.inc` + `c64assert.inc`; ZP engine `$02-$1F`, giochi `$20-$7F` | `engine/engine.asm`, `engine/modules.tsv`, `CHANGELOG.md` |
| Giochi | `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne` — **compilano tutti** + `games/*/project.json` | `scripts/verify_acme_parity.ts`, `games/` |
| Test | `c64test.py` su tutti e 7 i giochi (`make test-all`) + suite unitaria Vitest (`npm test`) + 54 golden prompt | `tools/c64test.py`, `src/utils/__tests__/core.test.ts` |
| Core & CLI | Package headless `src/core` senza dipendenze DOM/Vite + CLI Node `npm run c64forge` (incluso `export-crt`) | `src/core/index.ts`, `src/cli/c64forge.ts` |
| Frontend & Storage | React 18 + Vite + Tailwind; navigazione a 3 spazi (`Crea · Rifinisci · Gioca/Esporta`), bilingue IT/EN, layout 3 colonne + Error Console, Galleria, chunk `< 500 kB` | `src/App.tsx`, `src/components/WorkspaceView.tsx`, `src/components/GameGalleryView.tsx` |
| Pipeline Asset & Audio | IR `C64Asset` nei 4 editor, Lab + dithering 2×2, import batch PNG/tileset, Asset Browser, 24 preset SID CC0/own, `CREDITS.txt`, `.CRT` | `src/utils/c64AssetIR.ts`, `src/components/BatchAssetImportModal.tsx`, `src/utils/crtBuilder.ts` |
| Sistema LEGO | 13 famiglie di gioco + 13 template + 13 `GENRE_PROFILES`, preset classici, Manifest v2, hook `@custom` | `src/data/legoTemplates.ts`, `src/utils/manifestValidator.ts` |
| CI | Workflow GitHub Actions sincronizzato (`npm ci` + `roadmap_check` + `gen_docs` + `verify:acme-parity` + `npm test` + `vite build` + `acme` + `c64test.py`) | `.github/workflows/ci.yml`, `tools/roadmap_check.sh` |
| Backend / AI | Express (`server.ts`) con `LlmProvider` (`Gemini` / `FakeLlmProvider`), repair loop, AgentMesh multi-agente (`/api/v1/runs` + SSE/approvazioni/budget), Nostr/IPFS & MCP | `server.ts`, `src/utils/llmProvider.ts`, `src/utils/agentMeshEngine.ts` |

---

## 2. Architettura target: "prompt → gioco"

```
 Prompt libero ─┐
                ├─► [Game Designer] ─► GameBrief ─► [Manifest Agent] ─► project.json (v2)
 Wizard (form) ─┘                                         │                 │
                                                          │        validazione JSON Schema
                                                          │        + validatore semantico
                                    ┌─────────────────────┤                 │
                                    ▼          ▼          ▼                 ▼
                              [Asset Scout] [Level]  [Sound]       manifest completo
                                    └──────────┴──────────┘                 │
                                                                            ▼
                                              codegen DETERMINISTICO (TS, no LLM)
                                                                            ▼
                                                              ACME ─► .prg ─► c64test + emulatore
                                                                            │
                                         errori / metriche ◄── [QA Agent] ◄─┘
                                                │ (max N cicli di riparazione)
                                                ▼
                                 Revisione umana ─► export .prg / .d64 + CREDITS
```

### Vincoli hardware e codici di validazione asset (`SPR-*`, `CHR-*`, `MAP-*`, `MEM-*`, `LIC-*`)

- **Sprite VIC-II:** Hires `24×21` (1 colore `$D027–$D02E` + trasparente, 63+1 byte a `$2000` / blocco `$80+`); Multicolor `12×21` doppi pixel (`00`=trasparente, `01`=MCOL0 `$D025`, `10`=proprio, `11`=MCOL1 `$D026` comuni agli sprite attivi).
- **Charset & Schermo:** Hires `8×8` (1 ink Color RAM + `$D021`), Multicolor `4×8` (`$D021/$D022/$D023` + colore 0–7 con bit 3 attivo in Color RAM), max 256 caratteri (`2048 B` a `$3000`); Screen `40×25` (`1000+1000 B`); Mappe `N×M` con RLE (`tilemap.asm`).
- **Codici stabili:** `SPR-001` (>1 colore hires), `SPR-002` (>3 colori multicolor), `SPR-003` (conflitto `MCOL0/MCOL1` nell'insieme), `SPR-004` (aspect ratio lontano da 24:21), `CHR-001` (troppi colori nella cella), `CHR-002` (>256 tile distinti), `MAP-001` (indice tile fuori range), `MEM-001` (sovrapposizione segmenti), `LIC-001` (`unknown` in export pubblico), `LIC-002` (`restricted-terms` senza override), `LIC-003` (attribuzione senza testo/autore).

---

## Fase 0 — Igiene e fondamenta  *(prerequisito di tutto)*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R0.1 | Sistemare `engine_api.inc` e `c64assert.inc` (sintassi `!ifdef`, jump table, `DEBUG_MODE`, `debug_panic`) | 🔴 | M | Un gioco di prova che li include compila con ACME/assembler browser e supera i test `debug_panic`. **(Completato)** | `engine/engine_api.inc`, `engine/c64assert.inc` |
| R0.2 | CI GitHub Actions: build ACME → compila **tutti** i giochi → `c64test` su tutti → `tsc --noEmit` → `vite build` | 🔴 | S | Pipeline `.github/workflows/ci.yml` + `package-lock.json` allineato (`npm ci --dry-run` verde). **(Completato)** | `.github/workflows/ci.yml`, `package-lock.json` |
| R0.3 | Test reali per `f1` e `caverne`; aggiungere `caverne` a `make test-all` | 🟡 | M | Ogni gioco ha ≥ 1 test di comportamento in `c64test.py`. **(Completato)** | `tools/c64test.py`, `Makefile` |
| R0.4 | Aggiornare README/`getting_started`/`api_reference` (7 giochi, 17 moduli); rimuovere `@supabase/supabase-js` | 🟡 | S | Elenchi nel README coincidono con il contenuto del repo e dipendenza rimossa. **(Completato)** | `README.md`, `docs/getting_started.md`, `package.json` |
| R0.5 | Test di conformità assembler browser ↔ ACME: stesso `.prg` byte-per-byte per tutti i giochi e per ASM generati da asset | 🔴 | M | Script `verify_acme_parity.ts` (`npm run verify:acme-parity`) + Vitest su tutti i 7 giochi e codegen LEGO. **(Completato)** | `scripts/verify_acme_parity.ts`, `src/utils/acmeAssembler.ts` |
| R0.6 | Unificare `tools/wizard.py` e wizard web; prefisso ACME generato senza collisioni | 🟡 | M | `deriveUniquePrefix` / `derive_unique_prefix` e Schema v2 su entrambi i generatori + test collisioni. **(Completato)** | `tools/wizard.py`, `src/utils/legoCodegen.ts` |
| R0.7 | Persistenza robusta: export/import progetto (`.c64proj.json`), charset inclusi nel progetto, IndexedDB | 🟡 | M | Salvataggio in IndexedDB ed export/import `.c64proj.json` con charset inclusi testato. **(Completato)** | `src/utils/projectStorage.ts` |
| R0.8 | Test unitari frontend (Vitest) per codegen, validatori, `d64Builder`, `pngToC64` | 🟡 | M | Suite Vitest `npm test` verde sui moduli puri. **(Completato)** | `src/utils/__tests__/core.test.ts` |

---

## Fase 1 — Core riusabile e contratto del manifest

*Dipende da: R0.2, R0.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R1.1 | Estrarre un pacchetto **`@c64/core`** senza dipendenze da Vite/React (manifest, codegen, assembler, validatori, conversione PNG/IR) + CLI headless **`c64forge`** (`validate`, `generate`, `assemble`, `test`, `export-d64`, `asset`) | 🔴 | L | `src/core` privo di `?raw`/DOM e CLI `npm run c64forge` verificata su `assemble`, `test`, `export-d64`, `asset`. **(Completato)** | `src/core/index.ts`, `src/cli/c64forge.ts` |
| R1.2 | **JSON Schema** del manifest (`schemas/c64-manifest.schema.json`), `schemaVersion: 2`, migrazione automatica v1→v2 | 🔴 | M | Tutti i manifest migrano e validano; schema pubblicato in `schemas/c64-manifest.schema.json`. **(Completato)** | `schemas/c64-manifest.schema.json`, `src/utils/manifestValidator.ts` |
| R1.3 | **Validatore semantico**: budget zero page `$20-$7F`, sovrapposizioni di memoria (segmenti ACME), slot sprite, coerenza regole↔componenti, budget cicli per frame | 🔴 | L | Messaggi d'errore leggibili con riferimento al campo (`validateManifest()`) + test su casi sbagliati. **(Completato)** | `src/utils/manifestValidator.ts` |
| R1.4 | **Registro dei profili di gioco** (`GenreProfile`): famiglia/sottotipo → template, moduli engine, domande wizard, componenti/regole ammessi, vincoli | 🔴 | M | Le famiglie descritte in `GENRE_PROFILES`; il wizard legge dal registro. **(Completato)** | `src/data/legoGenreProfiles.ts` |
| R1.5 | Estendere il manifest: `profile`, `progression`, `assets[]` (con licenza), `levels[]`, `audio[]`, `credits[]`, `ai` | 🔴 | M | Schema e tipi TS aggiornati; codegen gestisce i nuovi campi senza errori. **(Completato)** | `src/data/legoTypes.ts`, `src/utils/legoCodegen.ts` |
| R1.6 | Ampliare regole: nuovi trigger (`on_pickup`, `on_level_clear`, `on_game_over`, `on_timer`) e azioni (`spawn`, `set_state`, `next_level`, `play_music`) | 🟡 | L | Supporto `on_pickup`, `on_game_over`, `set_state`, `spawn_bonus` + compilazione in template e test. **(Completato)** | `src/utils/legoCodegen.ts`, `src/data/legoTemplates.ts` |
| R1.7 | **Espressione dei giochi esistenti come manifest** (almeno `asteroids` e `donkey-kong`) per dimostrare che il formato regge | 🟡 | L | `CLASSIC_MANIFEST_PRESETS` per `asteroids` e `donkey-kong` validati, assemblati e avviati in Vitest. **(Completato)** | `src/data/classicManifestPresets.ts` |
| R1.8 | Hook assembly isolati (`; @custom-begin/end`) preservati in rigenerazione | 🟡 | M | Rigenerare preserva `init`, `update_frame`, `subroutines` nei test Vitest. **(Completato)** | `src/utils/legoCodegen.ts`, `src/utils/__tests__/core.test.ts` |

---

## Fase 2 — Wizard v2 e interfaccia semplificata

*Dipende da: R1.4, R1.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R2.1 | Schermata d'ingresso: **Descrivilo a parole** · **Parti da un modello** · **Modalità esperta** | 🟡 | S | Tre vie funzionanti in `WizardNewGameV2`. **(Completato)** | `src/components/WizardNewGameV2.tsx` |
| R2.2 | Wizard a 6 passi (Identità · Tipo · Regole · Entità · Grafica · Audio/Uscita), max ~5 campi per passo, default sempre presenti | 🔴 | L | Un gioco completo creabile senza toccare esadecimale (`WizardNewGameV2`). **(Completato)** | `src/components/WizardNewGameV2.tsx` |
| R2.3 | Domande dinamiche per famiglia/sottotipo dal registro profili | 🟡 | M | Cambiando sottotipo cambiano i campi mostrati dal registro `GENRE_PROFILES`. **(Completato)** | `src/components/WizardNewGameV2.tsx`, `src/data/legoGenreProfiles.ts` |
| R2.4 | "Perché?" contestuali riusando i testi `knowledge` (hardware nascosto di default) | 🟢 | S | Ogni passo espone la guida contestuale "Perché?". **(Completato)** | `src/components/WizardNewGameV2.tsx` |
| R2.5 | Navigazione a **tre spazi** (Crea · Rifinisci · Gioca/Esporta); Roadmap/Guida in menu secondario; il wizard raggiungibile dalla nav | 🟡 | M | Top bar snella a 3 spazi (`Crea · Rifinisci · Gioca / Esporta`), menu `Altro`, toggle `IT/EN` e CTA `Nuovo Gioco`. **(Completato)** | `src/App.tsx` |
| R2.6 | Layout a 3 colonne nello spazio Crea (chat/wizard · emulatore · ispettore) + console errori | 🟡 | M | `WorkspaceView` a 3 colonne con `WorkspaceErrorConsole` live per manifest, ACME tradotti ed ASM statico. **(Completato)** | `src/components/WorkspaceView.tsx`, `src/components/WorkspaceErrorConsole.tsx` |
| R2.7 | Modalità **Semplice/Esperta** (nasconde hex, registri, zero page e mostra riepiloghi umani dei vincoli asset) | 🟡 | S | Toggle persistente `useStudioExperienceMode` in `localStorage`. **(Completato)** | `src/utils/studioPrefs.ts`, `src/App.tsx` |
| R2.8 | Spezzare `C64Monitor.tsx` (~4000 righe) e `legoCodegen.ts` (~2400); caricamento dinamico dei pannelli | 🟢 | L | Split modulare (`monitor/*`, `codegen/*`, `Workspace*`), lazy loading e tutti i chunk build `< 500 kB`. **(Completato)** | `src/components/C64Monitor.tsx`, `src/utils/codegen/` |
| R2.9 | Store unico + cronologia con **undo/redo** del manifest (incluse importazioni e auto-fix asset) | 🟡 | M | Undo/redo (`Annulla`/`Ripristina`) su modifiche manifest ed asset nel Workspace. **(Completato)** | `src/components/WorkspaceView.tsx`, `src/utils/projectStorage.ts` |
| R2.10 | Errori ACME tradotti in frasi comprensibili (regole deterministiche; AI in Fase 4) | 🟢 | M | `translateAcmeError`: le 10 cause ACME più comuni tradotte e testate in Vitest. **(Completato)** | `src/utils/acmeErrorTranslator.ts` |
| R2.11 | `ROADMAP.md` come unica fonte: `RoadmapView` lo legge (`?raw`) invece di duplicare i dati in TS | 🟢 | S | `RoadmapView.tsx` legge direttamente `ROADMAP.md?raw` senza liste duplicate. **(Completato)** | `src/components/RoadmapView.tsx`, `ROADMAP.md` |

---

## Fase 3 — Libreria e pipeline asset grafici/audio

*Dipende da: R1.2, R1.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R3.1 | Schema `assets/catalog.json` (`schemas/c64-asset-catalog.schema.json`) con **licenza come enum chiuso**, attribuzione, tag, anteprima, hash SHA-256 | 🔴 | S | Schema e catalogo `assets/catalog.json` validati in test; `unknown` bloccato in export pubblico. **(Completato)** | `schemas/c64-asset-catalog.schema.json`, `assets/catalog.json` |
| R3.2 | Pipeline d'importazione e **Dialogo Importazione**: anteprima originale vs C64 con **mappa degli errori**, opzioni fit/resample/palette/alpha/colore trasparente, **dithering 2×2**, auto-fix e export `.bin`/IR | 🔴 | L | Dialogo `AssetImportModal` in Sprite Studio, dithering Bayer 2×2, mappa errori e golden tests superati. **(Completato)** | `src/components/AssetImportModal.tsx`, `src/utils/c64AssetIR.ts` |
| R3.3 | Popolare un catalogo iniziale **curato a mano** da fonti con licenza verificata (OpenGameArt: asset CC0 e CC-BY della collezione "Commodore 64") | 🟡 | M | 32 asset verificati in `assets/catalog.json` testati in Vitest; nessun asset `unknown`. **(Completato)** | `assets/catalog.json` |
| R3.4 | **Asset Browser** nello Studio: miniature/metadati, filtri (tipo, modalità colore, licenza, ricerca), badge licenza e inserimento diretto in `manifest.assets[]` con provenienza | 🟡 | M | `AssetBrowserModal` nel Workspace con filtri, badge licenza e inserimento nel manifest con provenienza. **(Completato)** | `src/components/AssetBrowserModal.tsx` |
| R3.5 | Generazione automatica di **`CREDITS.txt`** e blocco/avviso licenze in export (`LIC-001`..`LIC-003`) | 🔴 | S | Pulsante `CREDITS.txt`, blocco su `unknown`/`restricted-terms` senza override e test automatici. **(Completato)** | `src/utils/c64AssetIR.ts`, `src/utils/manifestValidator.ts` |
| R3.6 | Import/export formati editor esterni: P1 Spritemate `.spm` (round-trip) + SpritePad `.spd`/`.spr`; P2 Tiled JSON, charset/screen binari grezzi (`2048B`, `1000+1000B`), Koala bitmap; P3 CharPad `.ctm`, VICE `.vsf` | 🟢 | L | `.spm`, SpritePad `.spd`/`.spr`, Tiled JSON, raw charset `2048B`, raw screen `2000B`, Koala `.kla` e CharPad `.ctm` testati; VICE `.vsf` opzionale. **(Completato P1–P3 core)** | `src/utils/c64AssetIR.ts`, `src/utils/__tests__/goldenPrompts.test.ts` |
| R3.7 | Fonti online, fetch sicuro da URL (solo `https`, allow-list domini, limiti dimensione/timeout, anti-SSRF, verifica MIME) e valutazione scritta (C64GFX, itch.io, CSDb, Lemon64, Style64, HVSC) | 🟢 | M | `safeAssetFetch.ts` anti-SSRF verificato in Vitest + `docs/ASSET_SOURCES_EVALUATION.md`. **(Completato)** | `src/utils/safeAssetFetch.ts`, `docs/ASSET_SOURCES_EVALUATION.md` |
| R3.8 | Catalogo audio: preset SFX e brevi sequenze musicali originali/CC0 | 🟢 | M | 24 preset (16 SFX + 8 sequenze 3 voci) con anteprima e caricamento in SID Studio. **(Completato)** | `src/utils/sidAudio.ts`, `src/components/SidStudioView.tsx` |
| R3.9 | Formato interno **`C64Asset` (`c64asset/1`)** e migrazione completa dei 4 editor (Sprite, Charset, Screen, Level) + validazione progetto (`SPR-003`, `MEM-001`) + export non distruttivo `*_sprites.asm` | 🔴 | L | Import/export IR `c64asset/1` bidirezionale attivo in tutti e 4 gli editor (Sprite, Charset, Screen, Level) + check progetto. **(Completato)** | `src/utils/c64AssetIR.ts`, `src/components/SpriteStudioView.tsx` |
| R3.10 | Correggere `pngToC64.ts` (limiti L1–L9): fit/ritaglio (`pixel-exact`/`contain`/`cover`/`stretch`), **nero reale valido**, Lab percettivo, palette selezionabili (`studio`/`pepto`/`vice`) e **`MCOL0`/`MCOL1` comuni all'insieme di sprite** | 🔴 | L | Convertitore puro senza DOM (`c64AssetIR.ts`), nero preservato e MCOL condivisi verificati in Vitest. **(Completato)** | `src/utils/pngToC64.ts`, `src/utils/c64AssetIR.ts` |
| R3.11 | **Tileset e screen da immagine** (hires `8×8` / multicolor `4×8`) con deduplica, specchiature opzionali, limite `256` char (`CHR-002`) + modalità **batch** multi-PNG e property test su input malformati (`≤ 4096×4096`) | 🟡 | L | Tileset deduplicato + `CHR-002` + `BatchAssetImportModal` per sprite multi-PNG/cartella e tileset PNG negli editor. **(Completato)** | `src/utils/c64AssetIR.ts`, `src/components/BatchAssetImportModal.tsx` |
| R3.12 | CLI `c64forge asset import|validate|export|search|credits` e strumenti MCP (`asset.search`, `asset.fetch`, `asset.convert`, `asset.validate`, `asset.credits`) con conferma utente obbligatoria | 🟡 | L | CLI `c64forge asset *` e server MCP stdio (`npm run c64forge:mcp`) verificati in Node. **(Completato)** | `src/cli/c64forge.ts`, `src/cli/c64McpServer.ts` |

---

## Fase 4 — AI assistita, singolo agente (nel browser)

*Dipende da: R1.1–R1.5; non richiede AgentMesh.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R4.1 | Livello provider LLM server-side (`server.ts` + `@google/genai`, chiave protetta in `Settings > Secrets`) con **output strutturato** | 🔴 | M | Endpoint `/api/ai/*` su server Express con `responseSchema` tipizzato. **(Completato)** | `server.ts`, `src/utils/manifestValidator.ts` |
| R4.2 | "Descrivilo a parole" → **GameBrief** → manifest valido; massimo 3 domande di chiarimento opzionali | 🔴 | L | `/api/ai/clarify-brief` + `/api/ai/brief-to-manifest` integrati in `WizardNewGameV2`. **(Completato)** | `server.ts`, `src/components/WizardNewGameV2.tsx` |
| R4.3 | **Repair loop**: errore di validazione rimandato al modello (max 3 tentativi); a fine tentativi errore esplicito | 🔴 | M | Loop di riparazione server-side su `brief-to-manifest` e `refine` con HTTP 422 esplicito. **(Completato)** | `server.ts`, `src/utils/manifestValidator.ts` |
| R4.4 | Chat di affinamento con **diff del manifest** accettabile/rifiutabile e undo | 🔴 | M | `AiAssistantPanel` con anteprima diff, Applica/Scarta e Undo/Redo nel Workspace. **(Completato)** | `src/components/AiAssistantPanel.tsx` |
| R4.5 | **Golden prompt**: 30 prompt con esito atteso + runner (compila, avvia, smoke test) | 🔴 | M | Suite Vitest su golden prompt (`goldenPrompts.test.ts`, 100% pass su pipeline offline/deterministica). **(Completato)** | `src/utils/__tests__/goldenPrompts.test.ts` |
| R4.6 | Asset Scout: suggerimenti dal catalogo con motivazione, scelta sempre dell'utente | 🟡 | M | `/api/ai/asset-scout` integrato in `AssetBrowserModal` con inserimento manuale. **(Completato)** | `server.ts`, `src/components/AssetBrowserModal.tsx` |
| R4.7 | Generazione sprite semplici in griglia ASCII (`24×21` / `12×21`), rifinibili nello Sprite Studio | 🟢 | M | `/api/ai/generate-sprite` collegato al canvas di `SpriteStudioView`. **(Completato)** | `server.ts`, `src/components/SpriteStudioView.tsx` |
| R4.8 | Spiegazione AI degli errori ACME con puntatore al campo del manifest | 🟢 | S | `/api/ai/explain-error` con campo manifest e snippet nel pannello ACME. **(Completato)** | `server.ts`, `src/utils/acmeErrorTranslator.ts` |
| R4.9 | Code Agent per hook `@custom` (opzionale, dietro avviso): compilazione obbligatoria | 🟢 | L | `/api/ai/custom-hook` + `assembleProject()` obbligatoria prima di applicare. **(Completato)** | `server.ts`, `src/utils/legoCodegen.ts` |

**Obiettivo di uscita Fase 4:** ≥ 70% dei golden prompt di famiglie già supportate arrivano a un `.prg` che si avvia entro 3 riparazioni *(verificato al 100% in Vitest sulla pipeline deterministica)*.

---

## Fase 5 — Agenti collaborativi con AgentMesh

*Dipende da: R1.1, R4.5 e da `AM-0 … AM-3` (vedi documento AgentMesh).*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R5.1 | Esporre `c64forge` come **server MCP**/CLI per gli agenti (`validate`, `generate`, `assemble`, `test`, `export_d64`, `asset_search`, `asset_credits`) | 🔴 | M | Server MCP JSON-RPC stdio in `src/cli/c64McpServer.ts` (`npm run c64forge:mcp`). **(Completato)** | `src/cli/c64McpServer.ts` |
| R5.2 | Schema condiviso `schemas/c64-manifest.schema.json` come contratto unico con AgentMesh | 🔴 | S | Schema condiviso in `schemas/c64-manifest.schema.json` validato. **(Completato)** | `schemas/c64-manifest.schema.json` |
| R5.3 | Client Studio per l'API di run (`POST /v1/runs`, eventi SSE, approvazione) con selezione "locale / AgentMesh" | 🟡 | M | Endpoint `/api/v1/runs` + `/v1/runs` SSE/approve/cancel + toggle `Locale / AgentMesh` verificati. **(Completato)** | `server.ts`, `src/utils/agentMeshEngine.ts` |
| R5.4 | Visualizzazione dei passi degli agenti, dei diff e delle richieste di approvazione | 🟡 | M | `AgentMeshRunPanel` nello spazio Crea con timeline live, diff manifest e pulsanti Approva/Rifiuta. **(Completato)** | `src/components/AgentMeshRunPanel.tsx` |
| R5.5 | Agenti Designer, Manifest, QA (primo giro) → poi Scout, Level, Sound, Release | 🟡 | L | Pipeline a 7 agenti specializzati coperta su 54 golden prompt in `agentMesh.test.ts`. **(Completato)** | `src/utils/__tests__/agentMesh.test.ts` |
| R5.6 | Budget per run (token/costo/tempo) e interruzione pulita | 🟡 | S | Budget step/token/durata con stato `budget_exceeded` e salvataggio ultimo manifest valido. **(Completato)** | `src/utils/agentMeshEngine.ts` |
| R5.7 | (Opzionale) Scambio progetti/asset decentralizzato (Nostr/IPFS) | 🟢 | L | Bundle `.c64ipfs.json` con SHA-256 CID, evento Nostr NIP-78 e import/export verificato. **(Completato)** | `src/components/WorkspacePlayExportStation.tsx`, `src/components/GameGalleryView.tsx` |

---

## Fase 6 — Nuove famiglie di gioco

Ogni famiglia è "chiusa" solo con: **template + profilo nel registro + domande wizard + test + ≥ 3 golden prompt + documentazione**.
Ordine consigliato per rapporto valore/sforzo:

| ID | Famiglia / sottotipo | Pri | Sforzo | Moduli probabili / Criterio | Evidenza |
|---|---|---|---|---|---|
| R6.1 | Famiglie già dimostrate → manifest: sparatutto fisso, arena (Asteroids), racchetta e palla (Pong), attraversamento (Frogger), piattaforme a schermata singola | 🔴 | L | Moduli esistenti, 5+ preset classici validati, assemblati e avviati + golden prompt. **(Completato)** | `src/data/classicManifestPresets.ts` |
| R6.2 | Breakout / Arkanoid (mattoni via tilemap) | 🟡 | M | Template `brick-breaker`, profilo `breakout`, codegen 6502, test emulatore + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.3 | Puzzle a blocchi / match-3 | 🟡 | L | Template `puzzle-blocks`, profilo `puzzle`, griglia colore + combo BCD, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.4 | Sparatutto a scorrimento (orizzontale/verticale) | 🟡 | L | Template `scrolling-shooter`, profilo `scrolling-shooter`, `$D016`, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.5 | Labirinto e raccolta (Pac-Man-like, Boulder Dash-like) | 🟡 | L | Template `maze-collector`, profilo `maze`, tile collision + gemme, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.6 | Piattaforme a scorrimento | 🟢 | L | Template `scrolling-platformer`, profilo `scrolling-platformer`, fisica + scroll, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.7 | Corse dall'alto | 🟢 | L | Template `top-down-racing`, profilo `racing`, pista scorrevole, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.8 | Avventura top-down a schermate | 🟢 | L | Template `top-down-adventure`, profilo `adventure`, stanze & chiavi, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R6.9 | Sport / combattimento | 🟢 | L | Template `sports-combat`, profilo `sports`, arena 1v1, test + golden prompt. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |

---

## Fase 7 — Rilascio e comunità

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R7.1 | Export `.prg`, `.d64`; valutare cartuccia (`.crt`) | 🟡 | M | `crtBuilder.ts` (cartuccia 8KB/16KB `CBM80`), CLI `c64forge export-crt` e export UI `.PRG/.D64/.CRT`. **(Completato)** | `src/utils/crtBuilder.ts`, `src/utils/d64Builder.ts` |
| R7.2 | Galleria di giochi creati e condivisione progetto (link/archivio) con licenze visibili | 🟢 | L | `GameGalleryView` con badge licenza, export e ripristino link `#c64game=` / JSON con asset e crediti. **(Completato)** | `src/components/GameGalleryView.tsx` |
| R7.3 | Documentazione utente (tutorial "primo gioco in 10 minuti") e versione EN dell'interfaccia | 🟢 | M | `docs/TUTORIAL_10_MINUTI.md`, sezione guidata in `HelpView` e toggle bilingue `IT/EN` (`i18n.ts`). **(Completato)** | `docs/TUTORIAL_10_MINUTI.md`, `src/utils/i18n.ts` |
| R7.4 | Versioning dell'engine e compatibilità dei manifest (changelog, migrazioni) | 🟡 | S | `ENGINE_VERSION` / `SUPPORTED_MANIFEST_SCHEMA_VERSION`, `checkManifestCompatibility()` e `CHANGELOG.md`. **(Completato)** | `src/utils/manifestValidator.ts`, `CHANGELOG.md` |

---

## Fase 8 — Consolidamento (KISS, Unix, DRY, Lego)

*Analisi v3 in [`docs/PROPOSTE_ARCHITETTURA_V3.md`](docs/PROPOSTE_ARCHITETTURA_V3.md).*

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R8.1 | `ROADMAP.md` con colonna **Evidenza** verificata e script automatico `tools/roadmap_check.sh` in CI | 🔴 | S | Tutte le voci completate hanno evidenza concreta e `tools/roadmap_check.sh` esce con 0 errori in CI. **(Completato)** | `ROADMAP.md`, `tools/roadmap_check.sh`, `.github/workflows/ci.yml` |
| R8.2 | Registro moduli `engine/modules.tsv` + `tools/gen_deps.sh` per generare `engine/engine_deps.inc`, `src/data/engineModules.ts` e `docs/modules.md` | 🔴 | M | Un solo file dati genera codice ACME, metadati TS e doc; CI fallisce se non rigenerato o su combinazioni moduli invalide. **(Completato)** | `engine/modules.tsv`, `tools/gen_deps.sh`, `engine/engine_deps.inc`, `src/data/engineModules.ts`, `docs/modules.md` |
| R8.3 | Congelamento ABI (`spr_*`, `A=lo, X=hi`), migrazione `ZP_SRC`/`ZP_DST` → `ZP_PTR2`/`ZP_PTR3`, `engine/macros.inc`, commenti `@name/@in/@out/@clob` e `tools/gen_docs.sh` | 🔴 | M | `grep -rnE 'ZP_SRC\|ZP_DST' engine/` vuoto; `docs/api_reference.md` generato dai commenti; parità byte-per-byte dei 7 giochi preservata. **(Completato)** | `engine/c64hw.inc`, `engine/macros.inc`, `engine/engine_api.inc`, `tools/gen_docs.sh`, `docs/api_reference.md` |
| R8.4 | Arbitro IRQ raster unificato `engine/irq.asm` (`irq_init`, `irq_register`, `irq_dispatch`) integrato con `sprite_mux.asm` e `raster_lanes.asm` | 🔴 | M | `sprite_mux` e `raster_lanes` funzionano sotto `ENGINE_USE_IRQ = 1` tramite `irq_register` e superano il test su emulatore 6502. **(Completato)** | `engine/irq.asm`, `engine/engine.asm`, `engine/sprite_mux.asm`, `engine/raster_lanes.asm` |
| R8.5 | Tutti i 7 giochi classici espressi come `games/*/project.json` + `CLASSIC_MANIFEST_PRESETS` (`hello`, `f1`, `caverne` aggiunti) | 🟡 | M | Tutti i 7 giochi hanno `games/<slug>/project.json` validato con `validateManifest()`, assemblato e avviato su emulatore. **(Completato)** | `games/`, `src/data/classicManifestPresets.ts` |
| R8.6 | Catalogo errori unico `docs/errors.tsv` allineato con `manifestValidator.ts` e `c64AssetIR.ts` | 🟡 | S | Ogni codice d'errore emesso in `manifestValidator.ts` e `c64AssetIR.ts` è censito in `docs/errors.tsv` con testo IT/EN. **(Completato)** | `docs/errors.tsv`, `src/utils/manifestValidator.ts`, `src/utils/c64AssetIR.ts` |
| R8.7 | Interfaccia `LlmProvider` (`GeminiLlmProvider` + `FakeLlmProvider`) in `server.ts` per test CI deterministici (`USE_FAKE_LLM=1`) | 🟡 | M | Suite test sul repair loop e metriche `llm-success` vs `codegen-success` verde senza API key. **(Completato)** | `src/utils/llmProvider.ts`, `server.ts` |
| R8.8 | Unificazione tooling di build/avvio (`Makefile` + `tools/build.sh`), rimozione matrice `.ps1` ridondante | 🟢 | S | 0 file `.ps1` in `scripts/` o root; target `Makefile` `up`, `dev`, `down`, `docs`, `check-roadmap`, `check-generated` operativi. **(Completato)** | `Makefile`, `tools/build.sh`, `README.md` |

---

## Fase 9 — Wizard Interattivo Modulare & Componenti Custom (KISS / DRY / UNIX)

| ID | Voce | Pri | Sforzo | Criterio di accettazione | Evidenza |
|---|---|---|---|---|---|
| R9.1 | Moduli e Componenti Archetipi (`PlayerEntity`, `SwarmSpawner`, `ProjectileEmitter`, `ScoreTracker`, `CollisionHandler`) disaccoppiati in cataloghi riusabili | 🔴 | M | Ogni componente ha opzioni predefinite e schema validabile senza logica monolitica. **(Completato)** | `src/data/legoTemplates.ts`, `src/utils/legoCodegen.ts` |
| R9.2 | Wizard guidato a step intermedi con indicatore di progresso (Passo X di Y, passi rimanenti) e scelta tra opzioni standard o componenti custom da zero | 🔴 | M | L'utente può navigare liberamente tra i passaggi, scegliere preset o inserire codice/parametri custom. **(Completato)** | `src/components/WizardNewGameV2.tsx` |
| R9.3 | Storico delle modifiche nel Wizard con supporto nativo a Backtracking / Undo/Redo per ciascuno step | 🟡 | S | Possibilità di annullare o ripristinare le scelte effettuate nei passaggi precedenti senza perdere il contesto. **(Completato)** | `src/components/WizardNewGameV2.tsx` |
| R9.4 | Validazione incrementale e preview live in tempo reale ad ogni step con generazione ASM deterministica immediata | 🟡 | S | Feedback immediato su errori di budget Zero Page o conflitti sprite prima di completare il wizard. **(Completato)** | `src/components/WizardNewGameV2.tsx`, `src/utils/manifestValidator.ts` |

---

## Dipendenze principali

```
R0.2 ─┬─► R0.5 ─► R1.1 ─┬─► R4.x ─► (golden prompt R4.5) ─┐
      │                 │                                  ├─► R5.x ◄── AM-0…AM-3
      └─► R1.2 ─► R1.3  └─► R5.1 ───────────────────────────┘
R1.4 + R1.5 ─► R2.x (wizard v2)        R1.2 + R1.5 ─► R3.x (asset)        R1.x ─► R6.x
R8.1..R8.4 ─► R8.5..R8.8 (Consolidamento DRY / Unix / Lego)
```

## Rischi aperti

| Rischio | Mitigazione |
|---|---|
| Manifest troppo rigido per giochi non previsti | Hook `@custom` (R1.8) + estensione graduale del registro (R1.4) |
| Qualità variabile dell'AI | Golden prompt (R4.5) come misura oggettiva; `FakeLlmProvider` in CI (R8.7) |
| Licenze degli asset | R3.1 + R3.5 + enum chiuso; indice curato `assets/catalog.json`, non scraping |
| Divergenza assembler browser / ACME | R0.5 in CI + rigenerazione `gen_docs.sh` verificata |
| Troppe famiglie contemporaneamente | Una alla volta, con criterio di chiusura (Fase 6) |
| Dipendenza da servizi LLM | Provider intercambiabili (`LlmProvider`), modalità manuale sempre funzionante |

## Decisioni aperte

1. **Engine API / jump table (R0.1):** implementata e compilabile via `!ifdef ENGINE_USE_API_TABLE`; mantenuta opzionale per i giochi minimali.
2. **Linguaggio degli strumenti headless (R1.1):** TS/Node (`src/core` + `c64forge`) + pipeline Unix (`awk` / shell per generazione codice e doc).
3. **Palette C64 predefinita e soglia auto-fix asset (R3.2/R3.10):** calibrare la soglia massima di errore percettivo Lab su immagini reali (`studio`, `pepto`, `vice`).
4. **Hosting del catalogo `assets/catalog.json` e policy `restricted-terms` (R3.1/R3.7):** versionato nel repo; blocco `restricted-terms` in export pubblico salvo override esplicito.
5. **Dove vivono le chiavi API:** esclusivamente lato server (`process.env.GEMINI_API_KEY`) o `FakeLlmProvider` (`USE_FAKE_LLM=1`) in CI.
6. **Soglia di successo AI:** misurata separando `codegen-success` deterministico e `llm-success` via `FakeLlmProvider`.
