# ROADMAP — C64GameEngine

> **Visione:** creare un gioco per Commodore 64 descrivendolo a parole. L'utente passa da wizard guidati e/o da una chat; agenti AI specializzati compilano un *manifest* validato; un codegen deterministico produce l'assembly 6502; l'utente prova il gioco nell'emulatore e lo affina.
>
> Ultimo aggiornamento: 11 dicembre 2026
> Componente esterno futuro: **AgentMesh** (ID `AM-*`, vedi `agentmesh/docs/PROPOSTE_C64.md`)

**Legenda** — Sforzo: `S` ≤ 2 giorni · `M` ≈ 1 settimana · `L` ≥ 2 settimane. Priorità: 🔴 blocca il resto · 🟡 importante · 🟢 desiderabile.
Ogni voce ha un criterio di accettazione verificabile; una voce è chiusa solo quando il criterio è soddisfatto in CI.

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

- Engine a 17 moduli opt-in: VIC-II, SID, sprite, multiplexer 24 sprite, raster lanes, tilemap+RLE, collisioni (AABB, `$D01E`, tile), musica 3 voci, input joystick/tastiera, testo, matematica, `object_pool`, `platformer_physics`, `platformer_player` + `engine_api.inc` e `c64assert.inc`.
- 7 giochi: `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne`.
- Studio web: workspace/IDE, wizard, editor sprite/charset/schermi/mappe, SID Studio, emulatore + monitor/debugger, profiler cicli, export `.d64`/`.c64proj.json`/`CREDITS.txt`, import PNG→C64 (Lab + IR `C64Asset` + dithering 2×2 + anteprima/mappa errori + tileset deduplicati), import/export `.spm`, Asset Browser da catalogo, sistema LEGO (`project.json` v2 + codegen + hook `@custom`, 5 template).
- Test: emulatore 6502 `tools/c64test.py` su tutti e 7 i giochi; suite unitaria Vitest (`npm test`).
- Docker (nginx + ACME), CI GitHub Actions (`.github/workflows/ci.yml`), script Windows/Linux.

---

## 1. Stato attuale (verificato)

| Area | Stato | Evidenza |
|---|---|---|
| Engine 6502 | 17 moduli opt-in via flag `ENGINE_USE_*` + `engine_api.inc` + `c64assert.inc`; ZP engine `$02-$1F`, giochi `$20-$7F`; release `v2.4.0` | `engine/engine.asm`, `CHANGELOG.md` |
| Giochi | `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne` — **compilano tutti** | `acmeAssembler.ts` + parità ACME CLI |
| Test | `c64test.py` su tutti e 7 i giochi (`make test-all`) + suite unitaria Vitest (`npm test`) + 54 golden prompt | `tools/c64test.py`, `src/utils/__tests__/*` |
| Core & CLI | Package headless `src/core` senza dipendenze DOM/Vite + CLI Node `npm run c64forge` (incluso `export-crt`) | `src/core/`, `src/cli/c64forge.ts` |
| Frontend & Storage | React 18 + Vite + Tailwind; navigazione a 3 spazi (`Crea · Rifinisci · Gioca/Esporta`), bilingue IT/EN, layout 3 colonne + Error Console, Galleria, chunk `< 500 kB` | `App.tsx`, `WorkspaceView.tsx`, `GameGalleryView.tsx` |
| Pipeline Asset & Audio | IR `C64Asset` nei 4 editor, Lab + dithering 2×2, import batch PNG/tileset, Asset Browser, 24 preset SID CC0/own, `CREDITS.txt`, `.CRT` | `c64AssetIR.ts`, `BatchAssetImportModal.tsx`, `crtBuilder.ts` |
| Sistema LEGO | 13 famiglie di gioco + 13 template + 13 `GENRE_PROFILES`, 5 preset classici, Manifest v2, hook `@custom` | `src/data/lego*.ts`, `manifestValidator.ts` |
| CI | Workflow GitHub Actions sincronizzato (`npm ci` + `verify:acme-parity` + `npm test` + `vite build` + `acme` + `c64test.py`) | `.github/workflows/ci.yml`, `scripts/verify_acme_parity.ts` |
| Backend / AI | Express (`server.ts`) con Gemini, repair loop, AgentMesh multi-agente (`/api/v1/runs` + SSE/approvazioni/budget), Nostr/IPFS & MCP | `server.ts`, `agentMeshEngine.ts`, `AgentMeshRunPanel.tsx` |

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

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R0.1 | Sistemare `engine_api.inc` e `c64assert.inc` (sintassi `!ifdef`, jump table, `DEBUG_MODE`, `debug_panic`) | 🔴 | M | Un gioco di prova che li include compila con ACME/assembler browser e supera i test `debug_panic`. **(Completato)** |
| R0.2 | CI GitHub Actions: build ACME → compila **tutti** i giochi → `c64test` su tutti → `tsc --noEmit` → `vite build` | 🔴 | S | Pipeline `.github/workflows/ci.yml` + `package-lock.json` allineato (`npm ci --dry-run` verde). **(Completato)** |
| R0.3 | Test reali per `f1` e `caverne`; aggiungere `caverne` a `make test-all` | 🟡 | M | Ogni gioco ha ≥ 1 test di comportamento in `c64test.py`. **(Completato)** |
| R0.4 | Aggiornare README/`getting_started`/`api_reference` (7 giochi, 17 moduli); rimuovere `@supabase/supabase-js` | 🟡 | S | Elenchi nel README coincidono con il contenuto del repo e dipendenza rimossa. **(Completato)** |
| R0.5 | Test di conformità assembler browser ↔ ACME: stesso `.prg` byte-per-byte per tutti i giochi e per ASM generati da asset | 🔴 | M | Script `verify_acme_parity.ts` (`npm run verify:acme-parity`) + Vitest su tutti i 7 giochi e codegen LEGO. **(Completato)** |
| R0.6 | Unificare `tools/wizard.py` e wizard web; prefisso ACME generato senza collisioni | 🟡 | M | `deriveUniquePrefix` / `derive_unique_prefix` e Schema v2 su entrambi i generatori + test collisioni. **(Completato)** |
| R0.7 | Persistenza robusta: export/import progetto (`.c64proj.json`), charset inclusi nel progetto, IndexedDB | 🟡 | M | Salvataggio in IndexedDB ed export/import `.c64proj.json` con charset inclusi testato. **(Completato)** |
| R0.8 | Test unitari frontend (Vitest) per codegen, validatori, `d64Builder`, `pngToC64` | 🟡 | M | Suite Vitest `npm test` verde sui moduli puri. **(Completato)** |

---

## Fase 1 — Core riusabile e contratto del manifest

*Dipende da: R0.2, R0.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R1.1 | Estrarre un pacchetto **`@c64/core`** senza dipendenze da Vite/React (manifest, codegen, assembler, validatori, conversione PNG/IR) + CLI headless **`c64forge`** (`validate`, `generate`, `assemble`, `test`, `export-d64`, `asset`) | 🔴 | L | `src/core` privo di `?raw`/DOM e CLI `npm run c64forge` verificata su `assemble`, `test`, `export-d64`, `asset`. **(Completato)** |
| R1.2 | **JSON Schema** del manifest (`schemas/c64-manifest.schema.json`), `schemaVersion: 2`, migrazione automatica v1→v2 | 🔴 | M | Tutti i manifest migrano e validano; schema pubblicato in `schemas/c64-manifest.schema.json`. **(Completato)** |
| R1.3 | **Validatore semantico**: budget zero page `$20-$7F`, sovrapposizioni di memoria (segmenti ACME), slot sprite, coerenza regole↔componenti, budget cicli per frame | 🔴 | L | Messaggi d'errore leggibili con riferimento al campo (`validateManifest()`) + test su casi sbagliati. **(Completato)** |
| R1.4 | **Registro dei profili di gioco** (`GenreProfile`): famiglia/sottotipo → template, moduli engine, domande wizard, componenti/regole ammessi, vincoli | 🔴 | M | Le 5 famiglie esistenti descritte in `GENRE_PROFILES`; il wizard legge dal registro. **(Completato)** |
| R1.5 | Estendere il manifest: `profile`, `progression`, `assets[]` (con licenza), `levels[]`, `audio[]`, `credits[]`, `ai` | 🔴 | M | Schema e tipi TS aggiornati; codegen gestisce i nuovi campi senza errori. **(Completato)** |
| R1.6 | Ampliare regole: nuovi trigger (`on_pickup`, `on_level_clear`, `on_game_over`, `on_timer`) e azioni (`spawn`, `set_state`, `next_level`, `play_music`) | 🟡 | L | Supporto `on_pickup`, `on_game_over`, `set_state`, `spawn_bonus` + compilazione in template e test. **(Completato)** |
| R1.7 | **Espressione dei giochi esistenti come manifest** (almeno `asteroids` e `donkey-kong`) per dimostrare che il formato regge | 🟡 | L | `CLASSIC_MANIFEST_PRESETS` per `asteroids` e `donkey-kong` validati, assemblati e avviati in Vitest. **(Completato)** |
| R1.8 | Hook assembly isolati (`; @custom-begin/end`) preservati in rigenerazione | 🟡 | M | Rigenerare preserva `init`, `update_frame`, `subroutines` nei test Vitest. **(Completato)** |

---

## Fase 2 — Wizard v2 e interfaccia semplificata

*Dipende da: R1.4, R1.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R2.1 | Schermata d'ingresso: **Descrivilo a parole** · **Parti da un modello** · **Modalità esperta** | 🟡 | S | Tre vie funzionanti in `WizardNewGameV2`. **(Completato)** |
| R2.2 | Wizard a 6 passi (Identità · Tipo · Regole · Entità · Grafica · Audio/Uscita), max ~5 campi per passo, default sempre presenti | 🔴 | L | Un gioco completo creabile senza toccare esadecimale (`WizardNewGameV2`). **(Completato)** |
| R2.3 | Domande dinamiche per famiglia/sottotipo dal registro profili | 🟡 | M | Cambiando sottotipo cambiano i campi mostrati dal registro `GENRE_PROFILES`. **(Completato)** |
| R2.4 | "Perché?" contestuali riusando i testi `knowledge` (hardware nascosto di default) | 🟢 | S | Ogni passo espone la guida contestuale "Perché?". **(Completato)** |
| R2.5 | Navigazione a **tre spazi** (Crea · Rifinisci · Gioca/Esporta); Roadmap/Guida in menu secondario; il wizard raggiungibile dalla nav | 🟡 | M | Top bar snella a 3 spazi (`Crea · Rifinisci · Gioca / Esporta`), menu `Altro`, toggle `IT/EN` e CTA `Nuovo Gioco`. **(Completato)** |
| R2.6 | Layout a 3 colonne nello spazio Crea (chat/wizard · emulatore · ispettore) + console errori | 🟡 | M | `WorkspaceView` a 3 colonne con `WorkspaceErrorConsole` live per manifest, ACME tradotti ed ASM statico. **(Completato)** |
| R2.7 | Modalità **Semplice/Esperta** (nasconde hex, registri, zero page e mostra riepiloghi umani dei vincoli asset) | 🟡 | S | Toggle persistente `useStudioExperienceMode` in `localStorage`. **(Completato)** |
| R2.8 | Spezzare `C64Monitor.tsx` (~4000 righe) e `legoCodegen.ts` (~2400); caricamento dinamico dei pannelli | 🟢 | L | Split modulare (`monitor/*`, `codegen/*`, `Workspace*`), lazy loading e tutti i chunk build `< 500 kB`. **(Completato)** |
| R2.9 | Store unico + cronologia con **undo/redo** del manifest (incluse importazioni e auto-fix asset) | 🟡 | M | Undo/redo (`Annulla`/`Ripristina`) su modifiche manifest ed asset nel Workspace. **(Completato)** |
| R2.10 | Errori ACME tradotti in frasi comprensibili (regole deterministiche; AI in Fase 4) | 🟢 | M | `translateAcmeError`: le 10 cause ACME più comuni tradotte e testate in Vitest. **(Completato)** |
| R2.11 | `ROADMAP.md` come unica fonte: `RoadmapView` lo legge (`?raw`) invece di duplicare i dati in TS | 🟢 | S | `RoadmapView.tsx` legge direttamente `ROADMAP.md?raw` senza liste duplicate. **(Completato)** |

---

## Fase 3 — Libreria e pipeline asset grafici/audio

*Dipende da: R1.2, R1.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R3.1 | Schema `assets/catalog.json` (`schemas/c64-asset-catalog.schema.json`) con **licenza come enum chiuso**, attribuzione, tag, anteprima, hash SHA-256 | 🔴 | S | Schema e catalogo `assets/catalog.json` validati in test; `unknown` bloccato in export pubblico. **(Completato)** |
| R3.2 | Pipeline d'importazione e **Dialogo Importazione**: anteprima originale vs C64 con **mappa degli errori**, opzioni fit/resample/palette/alpha/colore trasparente, **dithering 2×2**, auto-fix e export `.bin`/IR | 🔴 | L | Dialogo `AssetImportModal` in Sprite Studio, dithering Bayer 2×2, mappa errori e golden tests superati. **(Completato)** |
| R3.3 | Popolare un catalogo iniziale **curato a mano** da fonti con licenza verificata (OpenGameArt: asset CC0 e CC-BY della collezione "Commodore 64") | 🟡 | M | 32 asset verificati in `assets/catalog.json` testati in Vitest; nessun asset `unknown`. **(Completato)** |
| R3.4 | **Asset Browser** nello Studio: miniature/metadati, filtri (tipo, modalità colore, licenza, ricerca), badge licenza e inserimento diretto in `manifest.assets[]` con provenienza | 🟡 | M | `AssetBrowserModal` nel Workspace con filtri, badge licenza e inserimento nel manifest con provenienza. **(Completato)** |
| R3.5 | Generazione automatica di **`CREDITS.txt`** e blocco/avviso licenze in export (`LIC-001`..`LIC-003`) | 🔴 | S | Pulsante `CREDITS.txt`, blocco su `unknown`/`restricted-terms` senza override e test automatici. **(Completato)** |
| R3.6 | Import/export formati editor esterni: P1 Spritemate `.spm` (round-trip) + SpritePad `.spd`/`.spr`; P2 Tiled JSON, charset/screen binari grezzi (`2048B`, `1000+1000B`), Koala bitmap; P3 CharPad `.ctm`, VICE `.vsf` | 🟢 | L | `.spm`, SpritePad `.spd`/`.spr`, Tiled JSON, raw charset `2048B`, raw screen `2000B`, Koala `.kla` e CharPad `.ctm` testati; VICE `.vsf` opzionale. **(Completato P1–P3 core)** |
| R3.7 | Fonti online, fetch sicuro da URL (solo `https`, allow-list domini, limiti dimensione/timeout, anti-SSRF, verifica MIME) e valutazione scritta (C64GFX, itch.io, CSDb, Lemon64, Style64, HVSC) | 🟢 | M | `safeAssetFetch.ts` anti-SSRF verificato in Vitest + `docs/ASSET_SOURCES_EVALUATION.md`. **(Completato)** |
| R3.8 | Catalogo audio: preset SFX e brevi sequenze musicali originali/CC0 | 🟢 | M | 24 preset (16 SFX + 8 sequenze 3 voci) con anteprima e caricamento in SID Studio. **(Completato)** |
| R3.9 | Formato interno **`C64Asset` (`c64asset/1`)** e migrazione completa dei 4 editor (Sprite, Charset, Screen, Level) + validazione progetto (`SPR-003`, `MEM-001`) + export non distruttivo `*_sprites.asm` | 🔴 | L | Import/export IR `c64asset/1` bidirezionale attivo in tutti e 4 gli editor (Sprite, Charset, Screen, Level) + check progetto. **(Completato)** |
| R3.10 | Correggere `pngToC64.ts` (limiti L1–L9): fit/ritaglio (`pixel-exact`/`contain`/`cover`/`stretch`), **nero reale valido**, Lab percettivo, palette selezionabili (`studio`/`pepto`/`vice`) e **`MCOL0`/`MCOL1` comuni all'insieme di sprite** | 🔴 | L | Convertitore puro senza DOM (`c64AssetIR.ts`), nero preservato e MCOL condivisi verificati in Vitest. **(Completato)** |
| R3.11 | **Tileset e screen da immagine** (hires `8×8` / multicolor `4×8`) con deduplica, specchiature opzionali, limite `256` char (`CHR-002`) + modalità **batch** multi-PNG e property test su input malformati (`≤ 4096×4096`) | 🟡 | L | Tileset deduplicato + `CHR-002` + `BatchAssetImportModal` per sprite multi-PNG/cartella e tileset PNG negli editor. **(Completato)** |
| R3.12 | CLI `c64forge asset import|validate|export|search|credits` e strumenti MCP (`asset.search`, `asset.fetch`, `asset.convert`, `asset.validate`, `asset.credits`) con conferma utente obbligatoria | 🟡 | L | CLI `c64forge asset *` e server MCP stdio (`npm run c64forge:mcp`) verificati in Node. **(Completato)** |

---

## Fase 4 — AI assistita, singolo agente (nel browser)

*Dipende da: R1.1–R1.5; non richiede AgentMesh.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R4.1 | Livello provider LLM server-side (`server.ts` + `@google/genai`, chiave protetta in `Settings > Secrets`) con **output strutturato** | 🔴 | M | Endpoint `/api/ai/*` su server Express con `responseSchema` tipizzato. **(Completato)** |
| R4.2 | "Descrivilo a parole" → **GameBrief** → manifest valido; massimo 3 domande di chiarimento opzionali | 🔴 | L | `/api/ai/clarify-brief` + `/api/ai/brief-to-manifest` integrati in `WizardNewGameV2`. **(Completato)** |
| R4.3 | **Repair loop**: errore di validazione rimandato al modello (max 3 tentativi); a fine tentativi errore esplicito | 🔴 | M | Loop di riparazione server-side su `brief-to-manifest` e `refine` con HTTP 422 esplicito. **(Completato)** |
| R4.4 | Chat di affinamento con **diff del manifest** accettabile/rifiutabile e undo | 🔴 | M | `AiAssistantPanel` con anteprima diff, Applica/Scarta e Undo/Redo nel Workspace. **(Completato)** |
| R4.5 | **Golden prompt**: 30 prompt con esito atteso + runner (compila, avvia, smoke test) | 🔴 | M | Suite Vitest su 30 golden prompt (`goldenPrompts.test.ts`, 100% pass su pipeline offline/deterministica). **(Completato)** |
| R4.6 | Asset Scout: suggerimenti dal catalogo con motivazione, scelta sempre dell'utente | 🟡 | M | `/api/ai/asset-scout` integrato in `AssetBrowserModal` con inserimento manuale. **(Completato)** |
| R4.7 | Generazione sprite semplici in griglia ASCII (`24×21` / `12×21`), rifinibili nello Sprite Studio | 🟢 | M | `/api/ai/generate-sprite` collegato al canvas di `SpriteStudioView`. **(Completato)** |
| R4.8 | Spiegazione AI degli errori ACME con puntatore al campo del manifest | 🟢 | S | `/api/ai/explain-error` con campo manifest e snippet nel pannello ACME. **(Completato)** |
| R4.9 | Code Agent per hook `@custom` (opzionale, dietro avviso): compilazione obbligatoria | 🟢 | L | `/api/ai/custom-hook` + `assembleProject()` obbligatoria prima di applicare. **(Completato)** |

**Obiettivo di uscita Fase 4:** ≥ 70% dei golden prompt di famiglie già supportate arrivano a un `.prg` che si avvia entro 3 riparazioni *(verificato al 100% in Vitest sulla pipeline deterministica)*.

---

## Fase 5 — Agenti collaborativi con AgentMesh

*Dipende da: R1.1, R4.5 e da `AM-0 … AM-3` (vedi documento AgentMesh).*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R5.1 | Esporre `c64forge` come **server MCP**/CLI per gli agenti (`validate`, `generate`, `assemble`, `test`, `export_d64`, `asset_search`, `asset_credits`) | 🔴 | M | Server MCP JSON-RPC stdio in `src/cli/c64McpServer.ts` (`npm run c64forge:mcp`). **(Completato)** |
| R5.2 | Schema condiviso `schemas/c64-manifest.schema.json` come contratto unico con AgentMesh | 🔴 | S | Schema condiviso in `schemas/c64-manifest.schema.json` validato. **(Completato)** |
| R5.3 | Client Studio per l'API di run (`POST /v1/runs`, eventi SSE, approvazione) con selezione "locale / AgentMesh" | 🟡 | M | Endpoint `/api/v1/runs` + `/v1/runs` SSE/approve/cancel + toggle `Locale / AgentMesh` verificati. **(Completato)** |
| R5.4 | Visualizzazione dei passi degli agenti, dei diff e delle richieste di approvazione | 🟡 | M | `AgentMeshRunPanel` nello spazio Crea con timeline live, diff manifest e pulsanti Approva/Rifiuta. **(Completato)** |
| R5.5 | Agenti Designer, Manifest, QA (primo giro) → poi Scout, Level, Sound, Release | 🟡 | L | Pipeline a 7 agenti specializzati coperta su 54 golden prompt in `agentMesh.test.ts`. **(Completato)** |
| R5.6 | Budget per run (token/costo/tempo) e interruzione pulita | 🟡 | S | Budget step/token/durata con stato `budget_exceeded` e salvataggio ultimo manifest valido. **(Completato)** |
| R5.7 | (Opzionale) Scambio progetti/asset decentralizzato (Nostr/IPFS) | 🟢 | L | Bundle `.c64ipfs.json` con SHA-256 CID, evento Nostr NIP-78 e import/export verificato. **(Completato)** |

---

## Fase 6 — Nuove famiglie di gioco

Ogni famiglia è "chiusa" solo con: **template + profilo nel registro + domande wizard + test + ≥ 3 golden prompt + documentazione**.
Ordine consigliato per rapporto valore/sforzo:

| ID | Famiglia / sottotipo | Pri | Sforzo | Moduli probabili / Criterio |
|---|---|---|---|---|
| R6.1 | Famiglie già dimostrate → manifest: sparatutto fisso, arena (Asteroids), racchetta e palla (Pong), attraversamento (Frogger), piattaforme a schermata singola | 🔴 | L | Moduli esistenti, 5 preset classici validati, assemblati e avviati + golden prompt. **(Completato)** |
| R6.2 | Breakout / Arkanoid (mattoni via tilemap) | 🟡 | M | Template `brick-breaker`, profilo `breakout`, codegen 6502, test emulatore + golden prompt. **(Completato)** |
| R6.3 | Puzzle a blocchi / match-3 | 🟡 | L | Template `puzzle-blocks`, profilo `puzzle`, griglia colore + combo BCD, test + golden prompt. **(Completato)** |
| R6.4 | Sparatutto a scorrimento (orizzontale/verticale) | 🟡 | L | Template `scrolling-shooter`, profilo `scrolling-shooter`, `$D016`, test + golden prompt. **(Completato)** |
| R6.5 | Labirinto e raccolta (Pac-Man-like, Boulder Dash-like) | 🟡 | L | Template `maze-collector`, profilo `maze`, tile collision + gemme, test + golden prompt. **(Completato)** |
| R6.6 | Piattaforme a scorrimento | 🟢 | L | Template `scrolling-platformer`, profilo `scrolling-platformer`, fisica + scroll, test + golden prompt. **(Completato)** |
| R6.7 | Corse dall'alto | 🟢 | L | Template `top-down-racing`, profilo `racing`, pista scorrevole, test + golden prompt. **(Completato)** |
| R6.8 | Avventura top-down a schermate | 🟢 | L | Template `top-down-adventure`, profilo `adventure`, stanze & chiavi, test + golden prompt. **(Completato)** |
| R6.9 | Sport / combattimento | 🟢 | L | Template `sports-combat`, profilo `sports`, arena 1v1, test + golden prompt. **(Completato)** |

---

## Fase 7 — Rilascio e comunità

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R7.1 | Export `.prg`, `.d64`; valutare cartuccia (`.crt`) | 🟡 | M | `crtBuilder.ts` (cartuccia 8KB/16KB `CBM80`), CLI `c64forge export-crt` e export UI `.PRG/.D64/.CRT`. **(Completato)** |
| R7.2 | Galleria di giochi creati e condivisione progetto (link/archivio) con licenze visibili | 🟢 | L | `GameGalleryView` con badge licenza, export e ripristino link `#c64game=` / JSON con asset e crediti. **(Completato)** |
| R7.3 | Documentazione utente (tutorial "primo gioco in 10 minuti") e versione EN dell'interfaccia | 🟢 | M | `docs/TUTORIAL_10_MINUTI.md`, sezione guidata in `HelpView` e toggle bilingue `IT/EN` (`i18n.ts`). **(Completato)** |
| R7.4 | Versioning dell'engine e compatibilità dei manifest (changelog, migrazioni) | 🟡 | S | `ENGINE_VERSION` / `SUPPORTED_MANIFEST_SCHEMA_VERSION`, `checkManifestCompatibility()` e `CHANGELOG.md`. **(Completato)** |

---

## Dipendenze principali

```
R0.2 ─┬─► R0.5 ─► R1.1 ─┬─► R4.x ─► (golden prompt R4.5) ─┐
      │                 │                                  ├─► R5.x ◄── AM-0…AM-3
      └─► R1.2 ─► R1.3  └─► R5.1 ───────────────────────────┘
R1.4 + R1.5 ─► R2.x (wizard v2)        R1.2 + R1.5 ─► R3.x (asset)        R1.x ─► R6.x
```

## Rischi aperti

| Rischio | Mitigazione |
|---|---|
| Manifest troppo rigido per giochi non previsti | Hook `@custom` (R1.8) + estensione graduale del registro (R1.4) |
| Qualità variabile dell'AI | Golden prompt (R4.5) come misura oggettiva; niente promesse oltre ciò che si misura |
| Licenze degli asset | R3.1 + R3.5 + enum chiuso; indice curato `assets/catalog.json`, non scraping |
| Divergenza assembler browser / ACME | R0.5 in CI |
| Troppe famiglie contemporaneamente | Una alla volta, con criterio di chiusura (Fase 6) |
| Dipendenza da servizi LLM | Provider intercambiabili (R4.1), modalità manuale sempre funzionante |

## Decisioni aperte

1. **Engine API / jump table (R0.1):** implementata e compilabile via `!ifdef ENGINE_USE_API_TABLE`; da valutare se mantenerla come default opzionale o obbligatoria per moduli esterni.
2. **Linguaggio degli strumenti headless (R1.1):** TS/Node (riuso del codegen esistente e di `c64AssetIR.ts`) — scelta consigliata — oppure riscrittura in Python accanto ad AgentMesh?
3. **Palette C64 predefinita e soglia auto-fix asset (R3.2/R3.10):** calibrare la soglia massima di errore percettivo Lab su immagini reali e scegliere palette default tra `studio`, `pepto` e `vice`.
4. **Hosting del catalogo `assets/catalog.json` e policy `restricted-terms` (R3.1/R3.7):** mantenere nel repo versionato o su servizio esterno; bloccare sempre `restricted-terms` in export pubblico o consentire override firmato.
5. **Dove vivono le chiavi API** in uso personale vs. servizio pubblico (R4.1/R5.x).
6. **Soglia di successo AI** (Fase 4): da fissare dopo la prima esecuzione dei golden prompt.
