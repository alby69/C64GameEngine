# 📄 Documento di Miglioramento Architetturale: C64GameEngine (v3)

**Filosofie di riferimento:**
- **KISS**: Una sola responsabilità per modulo. Niente astrazioni anticipate.
- **Unix**: Strumenti piccoli, testo semplice (TSV/JSON), composizione tramite pipeline.
- **DRY**: Una sola fonte di verità (Single Source of Truth). I dati generano il codice, non il contrario.
- **Lego**: Interfacce uniformi, assemblaggio guidato dai dati (`project.json`), riutilizzo totale dei mattoncini.

---

## 1. Verifica dello Stato Attuale e della ROADMAP

### 1.1 Cosa funziona bene (da preservare)
- **Manifest-first + Codegen deterministico**: L'AI genera dati (JSON), non Assembly. È la scelta più "Unix" del progetto.
- **Core headless (`@c64/core`) + CLI + Server MCP**: Strumenti componibili. Lo Studio React è solo un client.
- **Parità Assembler Browser ↔ ACME**: Testata byte-per-byte (`verify_acme_parity.ts`, R0.5).
- **Nessun fallback silenzioso**: Il principio "fallisci in modo esplicito" è applicato correttamente.

### 1.2 Debito Tecnico Residuo (Aree di Intervento)
1. **Duplicazione del percorso di creazione (Violazione DRY)**: Coesistenza tra giochi scritti a mano in `games/` e template generati dal codegen; copertura completa dei giochi classici come manifest validati.
2. **Convenzioni Engine incoerenti (Violazione Lego)**: Uso misto di `ZP_SRC`, `ZP_DST`, `ZP_PTR`, `ZP_ARG`; necessità di convenzioni puntatori uniformi e macro di boilerplate condivise.
3. **Conflitto IRQ Raster**: `mux_init` e `raster_lanes_init` competono per lo stesso vettore `$0314/$0315` senza arbitro centrale.
4. **Tooling frammentato (Violazione Unix)**: Presenza simultanea di `.sh`, `.ps1`, `.bat`, script nella root e in `bin/`, oltre al `Makefile`.
5. **ROADMAP come registro statico**: Mancanza della colonna `Evidenza` e di uno script automatico in CI che verifichi l'esistenza dei file citati.

---

## 2. Piano di Refactoring Architetturale ("Mattoncini Lego")

### 2.1 Registro Moduli come Dati (`engine/modules.tsv`) — DRY + Unix
Un singolo file `engine/modules.tsv` (`module\tflag\trequires\tzp_bytes\tram_bytes\tdescription`) alimenta `tools/gen_deps.sh` (`awk`) per generare:
- `engine/engine_deps.inc` (controlli `!ifdef` / `!ifndef` → `!error` in ACME e browser assembler)
- `src/data/engineModules.ts` (metadati consumati da `manifestValidator.ts` e `legoGenreProfiles.ts`)
- `docs/modules.md` (tabella moduli sempre aggiornata)

### 2.2 Congelamento ABI dell'Engine, Zero Page e Macro (`engine/macros.inc`)
- Standardizzazione dei puntatori Zero Page: `ZP_PTR` (`$0F`), `ZP_PTR2` (`$11`), `ZP_PTR3` (`$13`), eliminando `ZP_SRC`/`ZP_DST` da `engine/` e `games/`.
- Alias uniformi `spr_*` (`spr_init`, `spr_alloc`, `spr_move`, `spr_enable`, `spr_disable`, `spr_set_color`, `spr_set_frame`, `spr_set_msb`, `spr_free`, `spr_hide_all`, `spr_get_x`, `spr_set_mcolor`, `spr_set_mcol_palette`).
- Intestazioni strutturate `;; @name`, `;; @in`, `;; @out`, `;; @clob` nei moduli `engine/*.asm` e generatore `tools/gen_docs.sh` per `docs/api_reference.md`.
- Macro comuni in `engine/macros.inc` (`!macro set_ptr`, `!macro frame_loop`).

### 2.3 Arbitro IRQ Unificato (`engine/irq.asm`)
- Variabili arbitro in `$036C–$036F` (`IRQ_CURRENT_LO`, `IRQ_CURRENT_HI`, `IRQ_ACTIVE`, `IRQ_NEXT_LINE`).
- `irq_init`, `irq_register` (input `A=lo, X=hi`), `irq_dispatch` e `irq_noop`, con supporto diretto in `sprite_mux.asm` e `raster_lanes.asm` quando `ENGINE_USE_IRQ = 1`.

### 2.4 Copertura Manifest Classici (`games/*/project.json`) & Catalogo Errori (`docs/errors.tsv`)
- Ogni gioco classico (`hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne`) espresso come `games/<slug>/project.json` validato e mappato in `CLASSIC_MANIFEST_PRESETS`.
- Catalogo errori `docs/errors.tsv` (`code\tseverity\tmessage_it\tmessage_en\tmanifest_field`) verificato rispetto a `manifestValidator.ts` e `c64AssetIR.ts`.

### 2.5 Provider LLM Intercambiabile (`LlmProvider`) & Tooling Unificato
- Interfaccia `LlmProvider` con `GeminiLlmProvider` (produzione) e `FakeLlmProvider` (test CI deterministici offline `USE_FAKE_LLM=1`, metriche `llm-success` vs `codegen-success`).
- `Makefile` unico per orchestrazione (`up`, `dev`, `down`, `docs`, `check-roadmap`, `check-generated`, `test-all`) eliminando la matrice ridondante `.ps1`.
- Script `tools/roadmap_check.sh` in CI per verificare la colonna `Evidenza` di `ROADMAP.md`.

---

## 3. Riepilogo Fase 8 — Consolidamento

| ID | Voce | Principio | Criterio |
|---|---|---|---|
| **R8.1** | `ROADMAP.md` con colonna `Evidenza` + `tools/roadmap_check.sh` | Unix / Verificabilità | Ogni voce completata ha evidenza verificata automaticamente in CI |
| **R8.2** | `engine/modules.tsv` + `tools/gen_deps.sh` | DRY | Un solo file dati genera `engine_deps.inc`, `engineModules.ts` e `docs/modules.md` |
| **R8.3** | Congelamento ABI + `ZP_PTR2`/`ZP_PTR3` + `macros.inc` + `gen_docs.sh` | Lego / KISS | Zero `ZP_SRC`/`ZP_DST` in `engine/`; `docs/api_reference.md` generato da header `@name` |
| **R8.4** | `engine/irq.asm` arbitro raster | KISS / Lego | `sprite_mux` e `raster_lanes` registrabili tramite `irq_register` senza conflitti |
| **R8.5** | Manifest `games/*/project.json` per tutti i 7 giochi + `@custom` | DRY | Tutti i 7 giochi classici presenti in `CLASSIC_MANIFEST_PRESETS` e `games/*/project.json` |
| **R8.6** | `docs/errors.tsv` catalogo errori condiviso | Unix / DRY | Ogni codice emesso da `manifestValidator` e `c64AssetIR` censito in `docs/errors.tsv` |
| **R8.7** | Interfaccia `LlmProvider` + `FakeProvider` per CI offline | Unix / No-fallback | Repair loop e endpoint testabili in CI senza API key (`USE_FAKE_LLM=1`) |
| **R8.8** | Unificazione tooling (`Makefile` + rimozione `.ps1`) | KISS / Unix | 0 script `.ps1` ridondanti, target `Makefile` completi |
