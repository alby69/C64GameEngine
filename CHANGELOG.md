# Changelog & Compatibilità Engine / Manifest — C64GameEngine

Ogni release dichiara esplicitamente la **versione dell'Engine 6502** (`ENGINE_VERSION`), la **versione massima dello Schema Manifest** (`SUPPORTED_MANIFEST_SCHEMA_VERSION`) e la **compatibilità minima** (`MIN_SUPPORTED_ENGINE_VERSION`).

---

## `v2.4.0` — 2026-12-14 *(Schema Manifest `v2`, Min compatibile `v1.0.0`)*

- **13 Famiglie di Gioco Complete (R6.1–R6.9):** aggiunte e verificate con template dedicato, profilo in `GENRE_PROFILES`, codegen deterministico, golden prompt e boot su emulatore 6502: `shooter`, `platformer`, `crosser`, `paddle`, `arcade`, `breakout`, `puzzle`, `scrolling-shooter`, `maze`, `scrolling-platformer`, `racing`, `adventure`, `sports`.
- **AgentMesh Multi-Agente & Bundle Decentralizzati (R5.3–R5.7):** endpoint `POST /api/v1/runs` (`/v1/runs`), streaming SSE eventi/diff/approvazioni, budget run con interruzione pulita, client Studio `AgentMeshRunPanel` ed export/import `.c64ipfs.json` (SHA-256 CID + Nostr NIP-78).
- **UI a 3 Spazi & Code Splitting (R2.5, R2.6, R2.8):** navigazione snella `Crea · Rifinisci · Gioca / Esporta` + menu `Altro`, layout Crea a 3 colonne con `WorkspaceErrorConsole`, split di `C64Monitor.tsx` / `WorkspaceView.tsx` / `legoCodegen.ts` con tutti i chunk Vite `< 500 kB`.
- **Pipeline Asset Batch & Rilascio (R3.11, R7.1–R7.4):** importazione batch cartella multi-PNG e tileset da immagine, generatore cartucce Commodore 64 `.CRT` (8KB/16KB Normal `CBM80`) in UI e CLI `c64forge export-crt`, Galleria Giochi con licenze tracciate e link `#c64game=`, interfaccia bilingue **IT / EN** e tutorial in 10 minuti.

---

## `v2.0.0` — 2026-12-11 *(Schema Manifest `v2`, Migrazione automatica da `v1`)*

- Introduzione di `schemas/c64-manifest.schema.json` (`schemaVersion: 2`) con `profile`, `progression`, `assets[]`, `levels[]`, `audio[]`, `credits[]`, `ai`.
- Migrazione automatica `migrateManifestV1ToV2()` senza perdite per manifest v1 creati precedentemente.
- Aggiunta pipeline asset `c64asset/1`, import PNG con dithering Bayer 2×2, `CREDITS.txt` con enum licenze chiuso, Wizard v2 6 passi, Undo/Redo, server Express + Gemini AI e CLI/MCP `c64forge`.

---

## `v1.0.0` — 2026-12-09 *(Schema Manifest `v1`)*

- Motore assembly 6502 modulare a 17 moduli opt-in (`engine/*.asm`), 7 giochi integrati (`hello`, `space-invaders`, `asteroids`, `frog`, `donkey-kong`, `f1`, `caverne`), suite `c64test.py`, Studio web con editor grafici, SID Studio e builder LEGO iniziale (5 template).

---

## Regole di Compatibilità & Migrazione

| Manifest Input | Comportamento `checkManifestCompatibility()` | Esito |
|---|---|---|
| `schemaVersion: 2`, `engineVersion <= 2.4.0` | Validazione diretta con Schema v2 | `ok` (`compatible: true`) |
| `schemaVersion: 1`, `engineVersion >= 1.0.0` | Migrazione automatica via `migrateManifestV1ToV2()` + avviso informativo | `migrated` (`compatible: true`) |
| `schemaVersion > 2` o `engineVersion` major `> 2` | Blocco esplicito con codice `ENGINE_COMPATIBILITY` | `unsupported` (`compatible: false`) |
