# Tutorial: Il Tuo Primo Gioco Commodore 64 in 10 Minuti (R7.3)

> **English Quick Summary:** This 10-minute guide takes you from zero to a playable `.PRG`, `.D64`, or `.CRT` Commodore 64 game using **Crea (Create)**, **Rifinisci (Refine)**, and **Gioca / Esporta (Play / Export)**. Switch the Studio interface between **IT** and **EN** anytime via the globe button in the top bar.

---

## Minuto 0–2 · Scegli una Famiglia o Descrivi il Gioco a Parole

1. Clicca **Nuovo Gioco** nella barra superiore.
2. Scegli una delle 3 modalità del Wizard v2:
   - **Descrivilo a parole**: scrivi un prompt libero (es. *"sparatutto a scorrimento laterale nello spazio con navicella veloce e bonus scudo"*).
   - **Parti da un modello**: seleziona una delle **13 famiglie di gioco** (`shooter`, `platformer`, `crosser`, `paddle`, `arcade`, `breakout`, `puzzle`, `scrolling-shooter`, `maze`, `scrolling-platformer`, `racing`, `adventure`, `sports`).
   - **Modalità esperta**: configura manualmente prefisso ACME, colori VIC-II, Zero Page e regole.
3. Conferma il riepilogo per generare il **Manifest `project.json` v2** e il sorgente Assembly 6502.

---

## Minuto 2–4 · Costruisci & Sperimenta nello Spazio "Crea"

Lo spazio **Crea** è organizzato in **3 colonne sincronizzate**:

- **Colonna Sinistra — Palette LEGO & File ASM:** trascina componenti (`PlayerShip`, `Paddle`, `Ball`, `EnemyFormation`, `Pickups`) o apri i file generati.
- **Colonna Centro — Scena 320×200 & Console Errori:** sposta le entità sulla griglia 8×8 e controlla la **Console Errori ACME & Manifest** (traduzione errori in italiano + *Spiega con AI*).
- **Colonna Destra — Monitor VIC-II, Chat AI & AgentMesh:**
  - Attiva **AgentMesh Multi-Agente** per orchestrare Designer, Manifest, Asset Scout, Level, Sound e QA con timeline, budget run e approvazione diff.
  - Usa **Annulla / Ripristina** in alto per tornare indietro su qualsiasi modifica.

---

## Minuto 4–6 · Rifinisci Grafica, Tileset & Audio SID

Apri la scheda **Rifinisci**:

1. **Sprite (24×21 / 12×21):** disegna o importa singoli PNG o una **cartella/batch multi-PNG** (con dithering Bayer 2×2 e `MCOL0`/`MCOL1` condivisi).
2. **Caratteri (8×8):** disegna tile UDG o importa un **tileset da immagine** con deduplica automatica e controllo del limite `CHR-002` (256 tile).
3. **Schermi (40×25) & Mappe Livelli:** componi schermate RLE o importa mappe da Tiled JSON / `.ctm`.
4. **Audio SID:** scegli tra 24 preset CC0/own o componi sequenze 3-voci per `music_player.asm`.

---

## Minuto 6–8 · Verifica Hardware 6502, Hitbox e Licenze

1. Sul Monitor VIC-II seleziona **6502 Reale** e attiva **Hitbox** per ispezionare collisioni AABB, registri `$D000–$D02E` e cicli CPU.
2. Verifica che tutti gli asset abbiano una licenza ammessa (`CC0`, `CC-BY-*`, `own`): asset con licenza `unknown` bloccano l'export pubblico (`LIC-001`).

---

## Minuto 8–10 · Gioca, Esporta (.PRG / .D64 / .CRT) & Condividi

Apri **Gioca / Esporta**:

- **`.PRG`**: eseguibile immediato per VICE (`x64sc gioco.prg`), Ultimate64 o SD2IEC.
- **`.D64`**: immagine disco Commodore 1541 a 35 tracce (`174.848` byte).
- **`.CRT`**: immagine cartuccia C64 Normal (8KB/16KB con firma `CBM80`) per VICE (`-cartcrt`) e Kung Fu Flash (anche via CLI: `npm run c64forge -- export-crt games/space-invaders`).
- **`CREDITS.txt` / Nostr-IPFS / Link Condivisibile (`#c64game=`):** condividi il gioco nella Galleria assicurando attribuzioni e SHA-256 CID integri.
