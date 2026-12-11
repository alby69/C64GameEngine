# ROADMAP — C64GameEngine

> **Visione:** creare un gioco per Commodore 64 descrivendolo a parole. L'utente passa da wizard guidati e/o da una chat; agenti AI specializzati compilano un *manifest* validato; un codegen deterministico produce l'assembly 6502; l'utente prova il gioco nell'emulatore e lo affina.
>
> Ultimo aggiornamento: 11 dicembre 2026 · Specifiche asset: [`docs/SPEC_ASSET_GRAFICI.md`](docs/SPEC_ASSET_GRAFICI.md)
> Componente esterno futuro: **AgentMesh** (ID `AM-*`, vedi `agentmesh/docs/PROPOSTE_C64.md`)

**Legenda** — Sforzo: `S` ≤ 2 giorni · `M` ≈ 1 settimana · `L` ≥ 2 settimane. Priorità: 🔴 blocca il resto · 🟡 importante · 🟢 desiderabile.
Ogni voce ha un criterio di accettazione verificabile; una voce è chiusa solo quando il criterio è soddisfatto in CI.

---

## Principi guida

1. **Manifest-first:** l'AI produce dati validati (`project.json`), non assembly. L'assembly nasce dal codegen deterministico.
2. **Nessun fallback silenzioso:** se l'output AI non è valido si ripara o si segnala l'errore, mai si inventa un default.
3. **Utente nel ciclo:** ogni modifica AI è un diff accettabile/rifiutabile.
4. **Licenze tracciate:** ogni asset ha provenienza e licenza; `unknown` non esce in export pubblico.
5. **Indipendenza:** C64GameEngine funziona senza AgentMesh e senza AI (modalità manuale sempre disponibile).

---

## Storico — già completato

Riepilogo di ciò che esiste (il dettaglio, con date e note, è nella vista `src/components/RoadmapView.tsx`):

- Engine a 17 moduli opt-in: VIC-II, SID, sprite, multiplexer 24 sprite, raster lanes, tilemap+RLE, collisioni (AABB, `$D01E`, tile), musica 3 voci, input joystick/tastiera, testo, matematica, `object_pool`, `platformer_physics`, `platformer_player` + `engine_api.inc` e `c64assert.inc`.
- 7 giochi: `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne`.
- Studio web: workspace/IDE, wizard, editor sprite/charset/schermi/mappe, SID Studio, emulatore + monitor/debugger, profiler cicli, export `.d64`/`.c64proj.json`/`CREDITS.txt`, import PNG→C64 (Lab + IR `C64Asset` + tileset deduplicati) + import `.spm`, sistema LEGO (`project.json` v2 + codegen + hook `@custom`, 5 template).
- Test: emulatore 6502 `tools/c64test.py` su tutti e 7 i giochi; suite unitaria Vitest (`npm test`).
- Docker (nginx + ACME), CI GitHub Actions (`.github/workflows/ci.yml`), script Windows/Linux.

---

## 1. Stato attuale (verificato)

| Area | Stato | Evidenza |
|---|---|---|
| Engine 6502 | 17 moduli opt-in via flag `ENGINE_USE_*` + `engine_api.inc` + `c64assert.inc`; ZP engine `$02-$1F`, giochi `$20-$7F` | `engine/engine.asm` |
| Giochi | `hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne` — **compilano tutti** | `acmeAssembler.ts` + CI ACME |
| Test | `c64test.py` con test su tutti e 7 i giochi (`make test-all`) + suite unitaria Vitest (`npm test`) | `tools/c64test.py`, `src/utils/__tests__/core.test.ts` |
| Frontend & Storage | React 18 + Vite + Tailwind; `tsc --noEmit` e `vite build` OK; persistenza IndexedDB + `.c64proj.json` | `src/utils/projectStorage.ts` |
| Pipeline Asset Grafici | IR `C64Asset`, conversione CIE Lab (nero reale valido, `MCOL0/MCOL1`), tileset deduplicati, import `.spm`, `CREDITS.txt` e catalogo chiuso | `src/utils/c64AssetIR.ts`, `assets/catalog.json` |
| Sistema LEGO | 5 template, 5 `GENRE_PROFILES`, Manifest v2 (`schemas/c64-manifest.schema.json`), validatore semantico, hook `@custom-begin/end` | `src/data/legoRegistry.ts`, `manifestValidator.ts` |
| CI | Workflow GitHub Actions configurato (frontend `typecheck`/`test`/`build` + `acme` + `c64test.py`) | `.github/workflows/ci.yml` |
| Backend / AI | **Assenti** (solo parser prompt locale `promptToLegoManifest`, nessun LLM in runtime) | `package.json`, `src/` |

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

---

## Fase 0 — Igiene e fondamenta  *(prerequisito di tutto)*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R0.1 | Sistemare `engine_api.inc` e `c64assert.inc` (sintassi `#ifndef`, jump table, `DEBUG_MODE`, `debug_panic`) | 🔴 | M | Un gioco di prova che li include compila con ACME/assembler browser e supera i test `debug_panic`. **(Completato)** |
| R0.2 | CI GitHub Actions: build ACME → compila **tutti** i giochi → `c64test` su tutti → `tsc --noEmit` → `vite build` | 🔴 | S | Pipeline `.github/workflows/ci.yml` configurata; verifica finale attesa su PR GitHub |
| R0.3 | Test reali per `f1` e `caverne`; aggiungere `caverne` a `make test-all` | 🟡 | M | Ogni gioco ha ≥ 1 test di comportamento in `c64test.py`. **(Completato)** |
| R0.4 | Aggiornare README/`getting_started`/`api_reference` (7 giochi, 17 moduli); rimuovere `@supabase/supabase-js` | 🟡 | S | Elenchi nel README coincidono con il contenuto del repo e dipendenza rimossa. **(Completato)** |
| R0.5 | Test di conformità assembler browser ↔ ACME: stesso `.prg` byte-per-byte per tutti i giochi | 🔴 | M | Tutti i 7 giochi assemblano e avviano su `C64Emulator` in Vitest; parità byte-per-byte vs ACME CLI da verificare in CI |
| R0.6 | Unificare `tools/wizard.py` e wizard web; prefisso ACME generato senza collisioni | 🟡 | M | `deriveUniquePrefix` / `derive_unique_prefix` e Schema v2 su entrambi i generatori + test collisioni. **(Completato)** |
| R0.7 | Persistenza robusta: export/import progetto (`.c64proj.json`), charset inclusi nel progetto, IndexedDB | 🟡 | M | Salvataggio in IndexedDB ed export/import `.c64proj.json` con charset inclusi testato. **(Completato)** |
| R0.8 | Test unitari frontend (Vitest) per codegen, validatori, `d64Builder`, `pngToC64` | 🟡 | M | Suite Vitest `npm test` verde sui moduli puri. **(Completato)** |

---

## Fase 1 — Core riusabile e contratto del manifest

*Dipende da: R0.2, R0.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R1.1 | Estrarre un pacchetto **`@c64/core`** senza dipendenze da Vite/React (manifest, codegen, assembler, validatori, conversione PNG) + CLI headless **`c64forge`** (`validate`, `generate`, `assemble`, `test`, `export-d64`) | 🔴 | L | `c64forge generate` produce un `.prg` identico a quello dello Studio; usabile da Node senza browser |
| R1.2 | **JSON Schema** del manifest (`schemas/c64-manifest.schema.json`), `schemaVersion: 2`, migrazione automatica v1→v2 | 🔴 | M | Tutti i manifest migrano e validano; schema pubblicato in `schemas/c64-manifest.schema.json`. **(Completato)** |
| R1.3 | **Validatore semantico**: budget zero page `$20-$7F`, sovrapposizioni di memoria (segmenti ACME), slot sprite, coerenza regole↔componenti, budget cicli per frame | 🔴 | L | Messaggi d'errore leggibili con riferimento al campo (`validateManifest()`) + test su casi sbagliati. **(Completato)** |
| R1.4 | **Registro dei profili di gioco** (`GenreProfile`): famiglia/sottotipo → template, moduli engine, domande wizard, componenti/regole ammessi, vincoli | 🔴 | M | Le 5 famiglie esistenti descritte in `GENRE_PROFILES`; il wizard legge dal registro. **(Completato)** |
| R1.5 | Estendere il manifest: `profile`, `progression`, `assets[]` (con licenza), `levels[]`, `audio[]`, `credits[]`, `ai` | 🔴 | M | Schema e tipi TS aggiornati; codegen gestisce i nuovi campi senza errori. **(Completato)** |
| R1.6 | Ampliare regole: nuovi trigger (`on_pickup`, `on_level_clear`, `on_game_over`, `on_timer`) e azioni (`spawn`, `set_state`, `next_level`, `play_music`) | 🟡 | L | Supporto `on_pickup`, `on_game_over`, `set_state`, `spawn_bonus` + compilazione in template e test. **(Completato)** |
| R1.7 | **Espressione dei giochi esistenti come manifest** (almeno `asteroids` e `donkey-kong`) per dimostrare che il formato regge | 🟡 | L | Il codegen riproduce un gioco funzionante equivalente |
| R1.8 | Hook assembly isolati (`; @custom-begin/end`) preservati in rigenerazione | 🟡 | M | Rigenerare preserva `init`, `update_frame`, `subroutines` nei test Vitest. **(Completato)** |

---

## Fase 2 — Wizard v2 e interfaccia semplificata

*Dipende da: R1.4, R1.5.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R2.1 | Schermata d'ingresso: **Descrivilo a parole** · **Parti da un modello** · **Modalità esperta** | 🟡 | S | Tre vie funzionanti |
| R2.2 | Wizard a 6 passi (Identità · Tipo · Regole · Entità · Grafica · Audio/Uscita), max ~5 campi per passo, default sempre presenti | 🔴 | L | Un gioco completo creabile senza toccare esadecimale |
| R2.3 | Domande dinamiche per famiglia/sottotipo dal registro profili | 🟡 | M | Cambiando sottotipo cambiano i campi mostrati |
| R2.4 | "Perché?" contestuali riusando i testi `knowledge` (hardware nascosto di default) | 🟢 | S | Ogni campo ha spiegazione espandibile |
| R2.5 | Navigazione a **tre spazi** (Crea · Rifinisci · Gioca/Esporta); Roadmap/Guida in menu secondario; il wizard raggiungibile dalla nav | 🟡 | M | Test di usabilità con ≥ 3 persone nuove: primo gioco giocabile senza aiuto |
| R2.6 | Layout a 3 colonne nello spazio Crea (chat/wizard · emulatore · ispettore) + console errori | 🟡 | M | Anteprima aggiornata a ogni modifica del manifest |
| R2.7 | Modalità **Semplice/Esperta** (nasconde hex, registri, zero page) | 🟡 | S | Toggle persistente |
| R2.8 | Spezzare `C64Monitor.tsx` (~4000 righe) e `legoCodegen.ts` (~2400); caricamento dinamico dei pannelli | 🟢 | L | Nessun chunk > 500 kB nel build; nessun file > ~800 righe |
| R2.9 | Store unico + cronologia con **undo/redo** del manifest | 🟡 | M | Undo/redo coprono wizard, editor e modifiche AI |
| R2.10 | Errori ACME tradotti in frasi comprensibili (regole deterministiche; AI in Fase 4) | 🟢 | M | I 10 errori più comuni hanno messaggio umano |
| R2.11 | `ROADMAP.md` come unica fonte: `RoadmapView` lo legge (`?raw`) invece di duplicare i dati in TS | 🟢 | S | `RoadmapView.tsx` legge direttamente `ROADMAP.md?raw` senza liste duplicate. **(Completato)** |

---

## Fase 3 — Libreria di asset

*Dipende da: R1.2, R1.5. Specifiche di dettaglio: [`docs/SPEC_ASSET_GRAFICI.md`](docs/SPEC_ASSET_GRAFICI.md) (requisiti `GFX-*`).*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R3.1 | Schema `assets/catalog.json` (`schemas/c64-asset-catalog.schema.json`) con **licenza come enum chiuso**, attribuzione, tag, anteprima, hash | 🔴 | S | Schema e catalogo iniziale `assets/catalog.json` validati in test; `unknown` bloccato in export pubblico. **(Completato)** |
| R3.2 | Pipeline d'importazione: scala nearest-neighbor/area, quantizzazione palette C64, controllo vincoli (`SPR-*`, `CHR-*`), report di conformità, anteprima "come sul C64" | 🔴 | L | Suite di prova in test; dialogo Studio completo con affiancamento originale/mappa errori da completare |
| R3.3 | Popolare un catalogo iniziale **curato a mano** da fonti con licenza verificata (OpenGameArt: asset CC0 e CC-BY della collezione "Commodore 64") | 🟡 | M | ≥ 30 asset esterni con licenza verificata e registrata; nessun asset `unknown` |
| R3.4 | Sfoglia/cerca asset nello Studio: miniature, filtri (tipo, modalità colore, licenza), inserimento nel progetto con provenienza | 🟡 | M | Inserendo un asset, il manifest contiene fonte e licenza |
| R3.5 | Generazione automatica di **`CREDITS.txt`** e controllo licenze in export (`LIC-001`..`LIC-003`) | 🔴 | S | Pulsante export `CREDITS.txt`, blocco su `unknown`/`restricted-terms` senza override e test automatici. **(Completato)** |
| R3.6 | Import da editor esterni (Spritemate `.spm`, SpritePad `.spd`, CharPad): round-trip ASM/emulatore | 🟢 | M | Import Spritemate `.spm` e round-trip ACME implementati; SpritePad `.spd` e CharPad da completare |
| R3.7 | Valutare e, se opportuno, aggiungere fonti ulteriori (itch.io, CSDb, HVSC) **solo dopo** verifica caso per caso delle condizioni d'uso | 🟢 | M | Nota per fonte: licenza, ridistribuibilità, decisione |
| R3.8 | Catalogo audio: preset SFX e brevi sequenze musicali originali/CC0 | 🟢 | M | ≥ 20 preset con anteprima |
| R3.9 | Formato interno **`C64Asset`** (IR) e migrazione degli editor Sprite/Charset/Screen/Level a leggerlo/scriverlo (`GFX-UI-04`, `GFX-NFR-06`) | 🔴 | L | Modulo `c64AssetIR.ts` e SpriteStudio/Charset pronti; migrazione completa Screen/Level editor da completare |
| R3.10 | Correggere `pngToC64.ts` (limiti L1–L9 della spec): fit/ritaglio, nero reale valido, Lab percettivo, palette selezionabili e **MCOL0/MCOL1 comuni all'insieme di sprite** | 🔴 | L | Tutti i limiti L1–L7 & L9 corretti nel convertitore puro e verificati con test di regressione Vitest. **(Completato)** |
| R3.11 | Tileset e screen da immagine con deduplica (hires 8×8 e multicolore 4×8), limite 256 char con errore `CHR-002` | 🟡 | L | Conversione immagine in tileset deduplicato + `screenMap` + `colorMap` con blocco > 256 char testata. **(Completato)** |
| R3.12 | CLI `c64forge asset …` e strumenti `asset.*` per agenti (MCP); fetch da URL con protezioni SSRF (`GFX-SRC-05`) | 🟡 | L | Pipeline asset esposta da CLI Node e strumenti MCP con controlli di sicurezza su URL |

---

## Fase 4 — AI assistita, singolo agente (nel browser)

*Dipende da: R1.1–R1.5; non richiede AgentMesh.*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R4.1 | Livello provider LLM nel browser (chiave dell'utente, salvata localmente, mai inviata altrove) con **output strutturato** | 🔴 | M | Cambio provider senza toccare la logica; avviso di sicurezza visibile |
| R4.2 | "Descrivilo a parole" → **GameBrief** → manifest valido; massimo 3 domande di chiarimento | 🔴 | L | Dato un prompt, il wizard si pre-compila e passa validazione schema |
| R4.3 | **Repair loop**: errore di validazione/compilazione rimandato al modello (max N); a fine tentativi errore esplicito | 🔴 | M | Nessun percorso produce un manifest "di ripiego" silenzioso (test) |
| R4.4 | Chat di affinamento con **diff del manifest** accettabile/rifiutabile e undo | 🔴 | M | "Rendi i nemici più lenti" modifica solo i campi interessati |
| R4.5 | **Golden prompt**: ~30 prompt con esito atteso + runner (compila, avvia, smoke test) | 🔴 | M | Report con % di successo, n° riparazioni, costo; eseguito su richiesta/CI notturna |
| R4.6 | Asset Scout: suggerimenti dal catalogo con motivazione, scelta sempre dell'utente | 🟡 | M | Miniature + licenza; nessun inserimento automatico |
| R4.7 | Generazione sprite semplici in griglia ASCII, rifinibili nello Sprite Studio | 🟢 | M | Esito valutato su un set di soggetti semplici; qualità dichiarata |
| R4.8 | Spiegazione AI degli errori ACME con puntatore al campo del manifest | 🟢 | S | Errori di test tradotti correttamente |
| R4.9 | Code Agent per hook `@custom` (opzionale, dietro avviso): compilazione e smoke test obbligatori | 🟢 | L | Hook non compilabile ⇒ scartato con messaggio |

**Obiettivo di uscita Fase 4:** ≥ 70% dei golden prompt di famiglie già supportate arrivano a un `.prg` che si avvia entro 3 riparazioni *(soglia da ricalibrare dopo la prima misura)*.

---

## Fase 5 — Agenti collaborativi con AgentMesh

*Dipende da: R1.1, R4.5 e da `AM-0 … AM-3` (vedi documento AgentMesh).*

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R5.1 | Esporre `c64forge` come **server MCP**/CLI per gli agenti (`validate`, `generate`, `assemble`, `test`, `export-d64`, `asset.search`, `asset.convert`) | 🔴 | M | Un client esterno esegue il giro completo sul manifest di prova |
| R5.2 | Schema condiviso `schemas/c64-manifest.schema.json` come contratto unico con AgentMesh | 🔴 | S | Stesso file usato da Studio e `apps/c64-studio-agents` |
| R5.3 | Client Studio per l'API di run (`POST /v1/runs`, eventi SSE, approvazione) con selezione "locale / AgentMesh" | 🟡 | M | Stesso prompt, stesso risultato atteso in entrambe le modalità |
| R5.4 | Visualizzazione dei passi degli agenti, dei diff e delle richieste di approvazione | 🟡 | M | Timeline di run nello spazio Crea |
| R5.5 | Agenti Designer, Manifest, QA (primo giro) → poi Scout, Level, Sound, Release | 🟡 | L | Golden prompt: risultato ≥ modalità singolo agente |
| R5.6 | Budget per run (token/costo/tempo) e interruzione pulita | 🟡 | S | Run interrotta a soglia, stato salvato |
| R5.7 | (Opzionale) Scambio progetti/asset decentralizzato (Nostr/IPFS) | 🟢 | L | Fuori dal percorso critico |

---

## Fase 6 — Nuove famiglie di gioco

Ogni famiglia è "chiusa" solo con: **template + profilo nel registro + domande wizard + test + ≥ 3 golden prompt + documentazione**.
Ordine consigliato per rapporto valore/sforzo:

| ID | Famiglia / sottotipo | Pri | Sforzo | Moduli probabili / Criterio |
|---|---|---|---|---|
| R6.1 | Famiglie già dimostrate → manifest: sparatutto fisso, arena (Asteroids), racchetta e palla (Pong), attraversamento (Frogger), piattaforme a schermata singola | 🔴 | L | Moduli esistenti; manifest validato + test |
| R6.2 | Breakout / Arkanoid (mattoni via tilemap) | 🟡 | M | `tilemap`, `collision` |
| R6.3 | Puzzle a blocchi / match-3 | 🟡 | L | `tilemap`, charset |
| R6.4 | Sparatutto a scorrimento (orizzontale/verticale) | 🟡 | L | scroll VIC + streaming mappa |
| R6.5 | Labirinto e raccolta (Pac-Man-like, Boulder Dash-like) | 🟡 | L | `tilemap`, `tile_collision_ext`, `object_pool` |
| R6.6 | Piattaforme a scorrimento | 🟢 | L | scroll + streaming mappa + `platformer_*` |
| R6.7 | Corse dall'alto | 🟢 | L | scroll multidirezionale, sprite rotanti |
| R6.8 | Avventura top-down a schermate | 🟢 | L | tilemap, stato mondo, dialoghi |
| R6.9 | Sport / combattimento | 🟢 | L | Moduli dedicati |

---

## Fase 7 — Rilascio e comunità

| ID | Voce | Pri | Sforzo | Criterio di accettazione |
|---|---|---|---|---|
| R7.1 | Export `.prg`, `.d64`; valutare cartuccia (`.crt`) | 🟡 | M | Avvio verificato su VICE e hardware reale/SD2IEC su almeno un gioco |
| R7.2 | Galleria di giochi creati e condivisione progetto (link/archivio) con licenze visibili | 🟢 | L | Importare un progetto condiviso ripristina asset e crediti |
| R7.3 | Documentazione utente (tutorial "primo gioco in 10 minuti") e versione EN dell'interfaccia | 🟢 | M | Tutorial seguito da un nuovo utente senza assistenza |
| R7.4 | Versioning dell'engine e compatibilità dei manifest (changelog, migrazioni) | 🟡 | S | Ogni release dichiara schema e engine supportati |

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
| Licenze degli asset | R3.1 + R3.5; indice curato, non scraping |
| Divergenza assembler browser / ACME | R0.5 in CI |
| Troppe famiglie contemporaneamente | Una alla volta, con criterio di chiusura (Fase 6) |
| Dipendenza da servizi LLM | Provider intercambiabili (R4.1), modalità manuale sempre funzionante |

## Decisioni aperte

1. **Engine API / jump table (R0.1):** implementata e compilabile via `!ifdef ENGINE_USE_API_TABLE`; da valutare se mantenerla come default opzionale o obbligatoria per moduli esterni.
2. **Linguaggio degli strumenti headless (R1.1):** TS/Node (riuso del codegen esistente) — scelta consigliata — oppure riscrittura in Python accanto ad AgentMesh?
3. **Dove vivono le chiavi API** in uso personale vs. servizio pubblico (R4.1/R5.x).
4. **Soglia di successo AI** (Fase 4): da fissare dopo la prima esecuzione dei golden prompt.
