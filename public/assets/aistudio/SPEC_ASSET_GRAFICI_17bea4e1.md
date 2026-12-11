# SPEC — Pipeline degli asset grafici C64 (sprite, charset, tilemap, schermate)

> **Stato:** bozza 0.1 · 11 dicembre 2026
> **Ambito:** come C64GameEngine acquisisce, converte, valida, cataloga ed esporta grafica per C64, partendo da file locali, da fonti online o da uno script/CLI di conversione.
> **Documenti correlati:** [`../ROADMAP.md`](../ROADMAP.md) (Fase 3, ID `R3.*`) · [`PROPOSTE_MIGLIORAMENTO.md`](PROPOSTE_MIGLIORAMENTO.md) (sez. 6) · `agentmesh/docs/PROPOSTE_C64.md`
> **Convenzioni:** requisiti `GFX-*` con priorità **MUST** (indispensabile), **SHOULD** (importante), **MAY** (opzionale). Fase: P1 = primo rilascio, P2 = successivo, P3 = futuro.

---

## 1. Scopo e non-obiettivi

**Scopo.** Permettere a un utente (o a un agente AI) di ottenere, per un gioco, asset grafici **validi per l'hardware C64**, con provenienza e licenza tracciate, e di inserirli nel progetto senza toccare byte esadecimali.

**Non-obiettivi** (in questa specifica):
- generare immagini con modelli di diffusione/AI generativa di immagini;
- editor grafici nuovi (si riusano Sprite Studio, Charset, Screen, Level Map editor, che dovranno solo leggere/scrivere il formato interno di sez. 5);
- ridistribuire in massa contenuti di terzi: il sistema indicizza e *rimanda* alle fonti.

---

## 2. Stato attuale (verificato nel codice)

`src/utils/pngToC64.ts` (169 righe) converte un `File` PNG in sprite o tile 8×8. Limiti rilevati, da trattare come requisiti di correzione:

| # | Limite | Conseguenza |
|---|---|---|
| L1 | Ridimensiona con `drawImage` direttamente a 24×21 / 12×21 (o 8×8) | Proporzioni deformate; nessun ritaglio/adattamento |
| L2 | Colore più vicino con distanza RGB euclidea | Scelte cromatiche poco fedeli |
| L3 | `r+g+b < 24` ⇒ pixel trattato come **trasparente** | Il **nero** (colore 0) non è utilizzabile come colore reale |
| L4 | Multicolore: tutti i colori oltre i 3 più frequenti finiscono nel bit-pair `11` (MCOL1) senza scelta ottimale; si emette solo un avviso | Resa scorretta; colori condivisi non restituiti al chiamante |
| L5 | I colori condivisi `$D025/$D026` non sono restituiti dal risultato | Perdita di informazione indispensabile per l'ASM |
| L6 | Nessuna scelta a livello di **insieme di sprite** (i colori condivisi sono globali tra tutti gli sprite) | Sprite diversi con MCOL diversi si renderebbero male insieme |
| L7 | Charset: solo hires 8×8 con soglia di luminanza; niente charset multicolore (4×8), niente colore per cella, niente deduplica | Non adatto a tileset reali |
| L8 | Nessun import di mappe, schermate (40×25), bitmap, né di formati degli editor C64 | — |
| L9 | Solo `File` del browser, nessuna modalità headless/batch | Non utilizzabile da CLI/CI/agenti |

La palette usata dallo Studio (`C64_PALETTE` in `c64Catalog.ts`) è una variante tra le molte in circolazione (es. `#883932` per il rosso). Le palette C64 non sono univoche: va resa selezionabile (GFX-CNV-04).

---

## 3. Fonti: cosa è stato verificato e cosa no

Il testo di partenza (analisi ricevuta in questa chat) propone diverse fonti. Controlli effettuati su ciò che era verificabile:

| Fonte | Verifica | Esito | Uso consentito dalla spec |
|---|---|---|---|
| **Spritemate** (`Esshahn/spritemate`) | README letto | Importa/esporta formato nativo **`.spm` (JSON)**, SpritePad `.spd` 2.0 e `.spr` 1.8.1, snapshot VICE `.vsf`; esporta ASM (KickAssembler e ACME). Funziona lato client | **Formato di import P1** (`.spm`, `.spd`). Lo schema esatto di `.spm` va derivato dal sorgente/esempi (non verificato qui) |
| **OpenSprite** (`jowin202/OpenSprite`) | README letto | Legge/scrive `.spd`, `.prg`, `.bin`, importa `.spm` | Riferimento per i formati binari |
| **OpenGameArt** — collezione "Commodore 64" | Pagine viste in sessione precedente | Asset con licenza dichiarata per singola pagina (CC0 e CC-BY 3.0 esempi) | **Fonte primaria curata** (sez. 7) |
| **`reidrac/c64-pixel-tools`** | Clonato e letto | Due script (`img2sprite.py`, `img2tileset.py`, ~270 righe), **richiedono Python 2.7** + Pillow; **nessun file di licenza** nel repo | **Solo riferimento algoritmico.** Non copiare codice (senza licenza i diritti restano all'autore). Reimplementare da specifica |
| **`classilla/oblast`** | Clonato, licenza letta | Contiene sorgenti e *tutti* gli asset del gioco, ma sotto **Floodgap Free Software License (FFSL)**, con termini propri; i derivati, inclusi "sottoinsiemi sostanziali", restano soggetti alla FFSL | Classe licenza `restricted-terms`: consultabile come studio, **non** inseribile nel catalogo come riusabile liberamente |
| **`cadaver/c64gameframework`** | Clonato | Il codice ha una licenza permissiva (testo "permission is hereby granted…"). Gli asset dell'esempio sono dichiarati basati su "Steel Ranger" (condizioni degli asset **non verificate**) | Riferimento tecnico per la pipeline; asset da non riusare senza verifica |
| **`bdgscotland/c64-kb`** | Clonato | Licenza **BSD-3-Clause**; base di conoscenza C64 servita via **MCP** (Qdrant + FalkorDB). È documentazione tecnica per agenti di codice, **non** un archivio di asset | Utile per il *Code Agent* (registri, tecniche), fuori ambito per la grafica; vedi `PROPOSTE_C64.md` |
| **`lewismoten/crystal-palace`** | Clonato | Usa `asset-studio.json` come manifest di asset e script Python per compilare/esportare; **nessuna licenza trovata** nel repo | Solo ispirazione per il "contratto" JSON; non riusare codice/asset |
| **C64GFX**, **itch.io (tag C64)**, **CSDb**, **Lemon64**, **Style64** | **Non verificati** (il testo ne cita numeri e caratteristiche che non ho potuto controllare) | — | Candidate da valutare una per una (R3.7); fino ad allora trattate come `unknown` |

Nota: il testo ricevuto cita riferimenti numerati (`[[59]]`, `[[38]]`, …) che non corrispondono a fonti presenti nella conversazione; le affermazioni non confermate sopra vanno considerate ipotesi.

---

## 4. Concetti hardware di riferimento

Vincoli che il sistema deve conoscere e far rispettare (valori standard VIC-II):

| Tipo | Dimensioni / formato | Vincoli colore | Dati |
|---|---|---|---|
| **Sprite hires** | 24×21 pixel | 1 colore proprio + trasparente (colore in `$D027-$D02E`) | 63 byte, in blocchi da 64 |
| **Sprite multicolore** | 12×21 pixel doppi (24 px di larghezza visiva) | per pixel: `00` trasparente, `01` MCOL0 (`$D025`), `10` colore proprio, `11` MCOL1 (`$D026`). **MCOL0/MCOL1 sono comuni a tutti gli sprite** | 63 byte, blocchi da 64 |
| **Carattere hires** | 8×8 | 1 colore ink per cella (color RAM, 0-15) + sfondo `$D021` | 8 byte/char; charset = 256 char = 2048 byte |
| **Carattere multicolore** | 4×8 pixel doppi | per cella: `00`=`$D021`, `01`=`$D022`, `10`=`$D023`, `11`=colore cella (0-7); un char è multicolore se il colore in color RAM è ≥ 8 | idem |
| **Schermo testo/tile** | 40×25 | screen RAM (codici char) + color RAM | 1000 + 1000 byte |
| **Bitmap hires** *(P2)* | 320×200 | 2 colori per cella 8×8 | 8000 byte + 1000 screen RAM |
| **Bitmap multicolore** *(P2)* | 160×200 | 4 colori per cella 8×8 (sfondo + 2 da screen RAM + 1 da color RAM) | 8000 + 1000 + 1000 + 1 byte sfondo; formato "Koala" ≈ 10003 byte con intestazione di caricamento |
| **Mappa** | N×M tile | indice tile ≤ 255 (se 1 byte) | RLE già supportata da `engine/tilemap.asm` |

Convenzioni già nell'engine che la pipeline deve rispettare: sprite a partire da `$2000` (puntatore `$80` = `$2000/64`), charset UDG a `$3000`, ZP `$20-$7F` riservata ai giochi, mappa di memoria in `docs/memory_map.md`.

---

## 5. Formato interno: `C64Asset` (IR)

Tutti gli importer producono, e tutti gli exporter consumano, questa rappresentazione. È anche ciò che finisce in `assets[]` del manifest (ROADMAP R1.5).

```jsonc
{
  "schema": "c64asset/1",
  "id": "spr_knight_walk",
  "kind": "sprite",                    // sprite | charset | tilemap | screen | bitmap
  "mode": "multicolor",                // hires | multicolor
  "size": { "w": 12, "h": 21, "frames": 4 },
  "colors": {
    "palette": "pepto",                // id palette di riferimento
    "own": 7,                          // colore proprio (sprite)
    "shared": [ 9, 8 ]                 // MCOL0, MCOL1 — SEMPRE esplicitati
  },
  "frames": [ { "rows": [[0,2,2,1,...], /* 21 righe */ ] } ],  // indici bit-pair o 0/1
  "provenance": {
    "source": { "type": "library|upload|url", "ref": "oga:c64-style-knight",
                "url": "https://…", "retrievedOn": "2026-12-11" },
    "author": "…",
    "license": { "id": "CC0", "class": "free-reuse", "attributionRequired": false },
    "hash": "sha256:…",
    "importer": { "name": "png", "version": "1.0.0", "options": { } }
  },
  "constraints": { "status": "ok|warn|error", "issues": [ /* sez. 8 */ ] }
}
```

Per charset: `tiles[]` (ognuno con `pixels` e `cellColor`), `multicolorShared: [bg, mc1, mc2]`. Per tilemap/screen: `layers[]` con `tileIndex`, `colorIndex` (opzionale), dimensioni, `charsetRef`.
**Regola di determinismo:** stesso input + stesse opzioni ⇒ stesso IR e stessi byte in uscita, su ogni piattaforma (GFX-NFR-01).

---

## 6. Requisiti funzionali

### 6.1 Importer

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-IMP-01 | Import **PNG** (RGBA e indicizzato) da `File` (browser) e da percorso (CLI) | MUST | P1 |
| GFX-IMP-02 | Import **Spritemate `.spm`** (JSON). Schema derivato da sorgente/esempi, con test su file reali | MUST | P1 |
| GFX-IMP-03 | Import **SpritePad `.spd` 2.0** e `.spr` 1.8.1 (binari); verificare specifiche prima di implementare | SHOULD | P1 |
| GFX-IMP-04 | Import **Tiled** (JSON, layer di tile) → tilemap; limiti: ≤ 256 tile distinti, dimensioni mappa dichiarate | SHOULD | P2 |
| GFX-IMP-05 | Import binario di **charset** (2048 byte) e **screen** (1000+1000 byte) grezzi, con indirizzo di caricamento opzionale | SHOULD | P2 |
| GFX-IMP-06 | Import **Koala/bitmap multicolore** → schermata/immagine di titolo | MAY | P2 |
| GFX-IMP-07 | Import **CharPad** (verificare specifica del formato) | MAY | P3 |
| GFX-IMP-08 | Estrazione sprite da snapshot VICE `.vsf` | MAY | P3 |
| GFX-IMP-09 | Limiti di sicurezza su ogni input: dimensione file, dimensione immagine (es. ≤ 4096×4096), numero frame, nessuna espansione non limitata; errori espliciti, mai crash | MUST | P1 |

### 6.2 Conversione (PNG → C64)

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-CNV-01 | Modalità di adattamento: **pixel-exact** (immagine già a griglia C64), **contain**, **cover** con ritaglio, **stretch**; default = pixel-exact se le dimensioni sono già compatibili, altrimenti contain | MUST | P1 |
| GFX-CNV-02 | Ridimensionamento: *nearest* e *area-average*, selezionabile; per multicolore tenere conto del **pixel doppio** (rapporto 2:1) | MUST | P1 |
| GFX-CNV-03 | Trasparenza **solo** da canale alpha (soglia configurabile). **Il nero è un colore valido** (correzione di L3). In assenza di alpha, opzione esplicita "colore trasparente = X" | MUST | P1 |
| GFX-CNV-04 | Palette selezionabile (almeno: quella dello Studio e una seconda di riferimento) e **distanza colore percettiva** (es. spazio Lab) al posto del RGB euclideo | SHOULD | P1 |
| GFX-CNV-05 | **Selezione ottimale dei colori** sotto vincolo: per sprite multicolore scegliere (colore proprio, MCOL0, MCOL1) che minimizzano l'errore totale; per cella charset scegliere i colori per cella | MUST | P1 |
| GFX-CNV-06 | **Insieme di sprite** (sprite sheet / progetto): scegliere MCOL0/MCOL1 **comuni** all'insieme, con report dell'errore per sprite; possibilità di fissarli manualmente (correzione di L6) | MUST | P1 |
| GFX-CNV-07 | Il risultato **restituisce sempre** colore proprio, MCOL0, MCOL1 e mappa bit-pair (correzione di L4/L5) | MUST | P1 |
| GFX-CNV-08 | Dithering opzionale (nessuno / ordinato 2×2) per mantenere dettaglio con pochi colori; disattivato di default | MAY | P2 |
| GFX-CNV-09 | **Tileset da immagine**: taglio in celle 8×8 (hires) o 4×8 (multicolore), **deduplica** dei tile identici, rilevamento opzionale di specchiature, limite 256 char con errore chiaro se superato | MUST | P1 |
| GFX-CNV-10 | **Screen da immagine**: produce screen RAM + color RAM + charset associato, con report delle celle che violano i vincoli | SHOULD | P2 |
| GFX-CNV-11 | Anteprima "come apparirà sul C64" (palette e proporzioni reali) affiancata all'originale, con **mappa degli errori** (celle/pixel modificati) | MUST | P1 |
| GFX-CNV-12 | Modalità batch: cartella di PNG → insieme di sprite/animazione con naming coerente | SHOULD | P2 |

### 6.3 Validazione dei vincoli

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-VAL-01 | Ogni asset ha un report `constraints` con codici stabili (sez. 8), severità e **suggerimento di correzione** | MUST | P1 |
| GFX-VAL-02 | Validazione sul **progetto**: sprite ≤ slot disponibili (8, o 24 con multiplexer), un solo set MCOL0/MCOL1 per sprite attivi insieme, charset ≤ 256, ingombro memoria entro la mappa (`$2000`, `$3000`, …) senza sovrapposizioni | MUST | P1 |
| GFX-VAL-03 | L'asset non conforme è **bloccato dall'export** finché non viene corretto o accettato esplicitamente (override registrato) | SHOULD | P1 |

### 6.4 Esportazione

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-EXP-01 | **ASM ACME**: `!byte` con commenti (etichetta, dimensioni, colori), blocchi sprite da 64 byte allineati, prefisso del gioco (`<prefix>_spr_…`), nessun simbolo duplicato | MUST | P1 |
| GFX-EXP-02 | **Binario** (`.bin`) con o senza intestazione di caricamento; inclusione via `!binary` | SHOULD | P1 |
| GFX-EXP-03 | **JSON IR** per lo scambio con editor e agenti | MUST | P1 |
| GFX-EXP-04 | Generazione del **pezzo di manifest** (`assets[]`) e dei **crediti** (`CREDITS.txt`) | MUST | P1 |
| GFX-EXP-05 | Integrazione con `<prefix>_sprites.asm` esistente (`* = $2000`, blocchi da `$80`), senza sovrascrivere sprite non gestiti | MUST | P1 |
| GFX-EXP-06 | Esportazione verso Spritemate `.spm` / SpritePad `.spd` (round-trip) | MAY | P3 |

*Nota sullo "script suggerito" nel testo di partenza:* proponeva uno script Python che da JSON Spritemate/PNG indicizzato generi un header `.h` o `.asm`. Il repo usa **assembly ACME**, quindi l'header `.h` non serve. Le funzioni di conversione di questa spec sono previste in **TypeScript** dentro `@c64/core` (ROADMAP R1.1) per funzionare sia nel browser sia da CLI Node, evitando di mantenere due implementazioni. Un wrapper Python resta possibile ma non è richiesto.

---

## 7. Acquisizione da fonti online e licenze

### 7.1 Principi

1. **Indice curato, non scraping.** Non ho verificato che le fonti offrano API ufficiali; l'approccio è un catalogo (`assets/catalog.json`) compilato a mano o in modo assistito, con link alla fonte. Nessun download di massa.
2. **Download solo su azione dell'utente**, da un URL del catalogo o incollato dall'utente, con conferma della licenza.
3. **La licenza è un dato obbligatorio** e determina cosa si può fare (tabella 7.2).
4. Il convertitore **non accede alla rete**; il recupero dei file è un passo separato e isolato.

### 7.2 Classi di licenza

| Classe | Esempi | Uso in progetto | Export pubblico | Nel catalogo |
|---|---|---|---|---|
| `free-reuse` | CC0 | sì | sì | sì |
| `attribution` | CC-BY 3.0/4.0 | sì | sì, **con crediti obbligatori** (auto-generati) | sì |
| `restricted-terms` | FFSL (Oblast), licenze custom | solo dopo lettura/accettazione dei termini | **no per default**; richiede override manuale con nota | solo come riferimento, non "riusabile" |
| `own` | creato dall'utente | sì | sì | — |
| `unknown` | fonte non verificata | **solo locale** | **bloccato** | no (o marcato "da verificare") |

L'enum è **chiuso**: ogni nuova licenza richiede una revisione esplicita.

### 7.3 Requisiti

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-SRC-01 | Schema `assets/catalog.json`: `id`, titolo, autore, `sourceUrl`, licenza (classe + id), `attributionText`, tipo, dimensioni, modalità colore, tag, miniatura, hash, `reviewedOn`, `reviewedBy` | MUST | P1 |
| GFX-SRC-02 | Catalogo iniziale ≥ 30 asset **verificati a mano**, partendo dalla collezione "Commodore 64" di OpenGameArt | SHOULD | P1 |
| GFX-SRC-03 | Aggiunta da URL: l'utente incolla un URL, l'app mostra pagina/licenza rilevata (se leggibile) e **richiede conferma esplicita** della classe di licenza prima di salvare | SHOULD | P2 |
| GFX-SRC-04 | Controllo licenze all'export: blocco/avviso per `unknown` e `restricted-terms`; generazione `CREDITS.txt` per `attribution` | MUST | P1 |
| GFX-SRC-05 | Sicurezza del recupero URL: solo `https`, allow-list di domini, limite di dimensione e tempo, nessun reindirizzamento verso reti private (protezione SSRF), tipo di file verificato sul contenuto e non sull'estensione | MUST | P2 |
| GFX-SRC-06 | Valutazione per singola fonte (C64GFX, itch.io, CSDb, Style64, HVSC per audio) con nota scritta: licenza, ridistribuibilità, decisione. **Nessuna integrazione prima della nota** | SHOULD | P2 |
| GFX-SRC-07 | Rispetto delle condizioni dei siti (robots, limiti di frequenza, termini d'uso) per qualunque accesso automatico | MUST | P2 |

---

## 8. Codici di validazione (estratto iniziale)

| Codice | Severità | Significato | Suggerimento |
|---|---|---|---|
| `SPR-001` | error | Sprite hires con più di 1 colore | Passa a multicolore o riduci a 1 colore |
| `SPR-002` | error | Sprite multicolore con più di 3 colori (+ trasparente) | Esegui quantizzazione ottimale (GFX-CNV-05) |
| `SPR-003` | warn | MCOL0/MCOL1 diversi da quelli degli altri sprite dell'insieme | Unifica i colori condivisi (GFX-CNV-06) |
| `SPR-004` | warn | Immagine di origine con proporzioni diverse da 24:21 | Scegli adattamento contain/cover |
| `CHR-001` | error | Cella con più colori del consentito | Riduci colori o usa modalità multicolore |
| `CHR-002` | error | Più di 256 tile distinti | Riusa tile, specchia, riduci l'immagine |
| `MAP-001` | error | Indice tile fuori intervallo | Ricostruisci mappa dal tileset |
| `MEM-001` | error | Sovrapposizione di memoria con altro segmento | Sposta l'asset o riduci |
| `LIC-001` | error | Licenza `unknown` in export pubblico | Verifica e dichiara la licenza |
| `LIC-002` | error | `restricted-terms` in export pubblico senza override | Rimuovi l'asset o registra l'accettazione |
| `LIC-003` | warn | Attribuzione richiesta ma testo mancante | Completa `attributionText` |

---

## 9. Interfacce

### 9.1 CLI (parte di `c64forge`, ROADMAP R1.1)

```
c64forge asset import   <file|url>  --kind sprite|charset|screen|tilemap  [--mode hires|multicolor]
                                    [--fit pixel-exact|contain|cover|stretch] [--palette <id>]
                                    [--shared 9,8] [--dither none|ordered] --out <asset.json>
c64forge asset validate <asset.json|project> [--format text|json]
c64forge asset export   <asset.json> --asm|--bin|--json --prefix <pfx> --out <path>
c64forge asset search   "<testo>" [--kind …] [--license free-reuse,attribution]
c64forge asset credits  <project>  --out CREDITS.txt
```

Esempio di uscita ASM (indicativo, formato da fissare in GFX-EXP-01):

```asm
; asset: spr_knight_walk  frame 0/4   mode: multicolor
; own=$07  MCOL0($D025)=$09  MCOL1($D026)=$08
; source: OpenGameArt "C64 style knight" — CC0
knt_spr_knight_walk_0:
    !byte $00,$aa,$00, $02,$ff,$80, … ; 63 byte dati
    !byte $00                          ; padding a 64
```

### 9.2 Strumenti per agenti (MCP / chiamata locale)

| Strumento | Input | Output |
|---|---|---|
| `asset.search` | testo, tipo, modalità, classi di licenza ammesse | elenco candidati (id, miniatura, licenza, motivazione tag) |
| `asset.fetch` | id catalogo o URL + conferma licenza | file in area di lavoro + `provenance` |
| `asset.convert` | file, tipo, opzioni (sez. 6.2) | `C64Asset` + report vincoli + anteprima |
| `asset.validate` | asset o progetto | report con codici sez. 8 |
| `asset.credits` | progetto | testo crediti + elenco blocchi licenza |

Regola: gli agenti **non scelgono in silenzio**: propongono candidati; l'inserimento nel progetto richiede conferma dell'utente (coerente con `PROPOSTE_MIGLIORAMENTO.md`, sez. 6.4).

### 9.3 Interfaccia utente

| ID | Requisito | Pri | Fase |
|---|---|---|---|
| GFX-UI-01 | **Asset Browser**: miniature, filtri (tipo, modalità colore, licenza, dimensioni), badge licenza sempre visibile | MUST | P1 |
| GFX-UI-02 | **Dialogo di importazione**: originale e risultato C64 affiancati, opzioni (sez. 6.2) con valori di default sensati, contatore dei vincoli (es. "colori usati 3/3"), pulsante "Correggi automaticamente" | MUST | P1 |
| GFX-UI-03 | Modalità **Semplice**: nasconde esadecimale e registri; mostra solo "Questo sprite usa 3 colori: OK" e un pulsante di correzione | SHOULD | P1 |
| GFX-UI-04 | Gli editor esistenti (Sprite, Charset, Screen, Level) leggono/scrivono `C64Asset` | MUST | P1 |
| GFX-UI-05 | Pannello **Crediti e licenze** del progetto, con avvisi in tempo reale | SHOULD | P1 |
| GFX-UI-06 | Annulla/ripristina per importazioni e correzioni automatiche | SHOULD | P1 |

---

## 10. Requisiti non funzionali

| ID | Requisito |
|---|---|
| GFX-NFR-01 | **Determinismo**: stesso input e opzioni ⇒ output byte-identico (browser e Node) |
| GFX-NFR-02 | Prestazioni: conversione di uno sprite < 200 ms; tileset da immagine 320×200 < 2 s su hardware ordinario |
| GFX-NFR-03 | Il convertitore è **puro** (nessuna rete, nessun filesystem fuori dai parametri) e testabile senza DOM: separare il decoding PNG dal `File`/canvas del browser |
| GFX-NFR-04 | Messaggi d'errore in italiano chiaro, con codice stabile (sez. 8) |
| GFX-NFR-05 | Nessun dato dell'utente inviato a terzi dalla pipeline; l'eventuale uso di AI avviene solo tramite i meccanismi dichiarati (Fase 4 della ROADMAP) |
| GFX-NFR-06 | Compatibilità all'indietro: i progetti con sprite/charset attuali si aprono senza perdita e vengono migrati a `C64Asset` |

---

## 11. Test e criteri di accettazione

1. **Golden files**: set di immagini di prova (conformi, non conformi, con alpha, con nero reale, con proporzioni diverse) con IR e byte attesi; eseguito in CI.
2. **Regressione L1–L9** (sez. 2): un test per ogni limite corretto (es. un PNG con pixel neri validi resta nero).
3. **Round-trip**: `.spm` → IR → ASM → assemblato con ACME → caricato nell'emulatore → sprite visibile con i colori attesi (verifica sui byte `$D025-$D02E` e sul blocco puntato).
4. **Conformità** dell'ASM prodotto con l'assembler dell'engine (ROADMAP R0.5): stesso `.prg` con ACME reale e con assembler del browser.
5. **Property test**: per qualunque PNG ≤ limite, l'output ha lunghezza 63/64 byte per sprite e rispetta i vincoli colore, oppure restituisce un errore con codice.
6. **Sicurezza**: file corrotti, PNG enormi, URL verso reti private, tipi MIME falsi ⇒ rifiuto con errore (non crash).
7. **Licenze**: un progetto con asset `unknown` non esporta in modalità pubblica; uno con CC-BY produce `CREDITS.txt` corretto.
8. **Usabilità**: 3 persone nuove importano uno sprite da PNG e lo usano in un gioco senza aiuto.

---

## 12. Fasi e collegamento con la ROADMAP

| Fase | Contenuto | ID ROADMAP |
|---|---|---|
| **P1** | IR `C64Asset`; conversione corretta (L1–L7); import PNG/`.spm`/`.spd`; validazione e codici; export ASM/bin/JSON; catalogo curato + crediti; Asset Browser e dialogo di importazione | R3.1, R3.2, R3.3, R3.4, R3.5, R3.6 (+ nuovi R3.9–R3.12) |
| **P2** | Tiled, charset/screen grezzi, Koala, tileset/screen da immagine, batch, aggiunta da URL con controlli di sicurezza, valutazione fonti ulteriori | R3.7 (+ nuovi) |
| **P3** | CharPad, estrazione da `.vsf`, export verso editor esterni | — |

Nuove voci proposte per la Fase 3 (aggiunte a `ROADMAP.md`): **R3.9** IR `C64Asset` + migrazione degli editor; **R3.10** quantizzazione ottimale e colori condivisi d'insieme; **R3.11** tileset/screen da immagine con deduplica; **R3.12** CLI `c64forge asset …` e strumenti MCP.

---

## 13. Decisioni aperte

1. **Palette di riferimento**: quale usare come predefinita e quali offrire (oggi una sola, quella di `c64Catalog.ts`).
2. **Schema esatto di `.spm`**: da derivare dal sorgente di Spritemate; verificare licenza e stabilità del formato prima di dipendervi.
3. **Soglia di "buona conversione"** (errore massimo accettabile) per l'auto-correzione: da calibrare su immagini reali.
4. **Dove ospitare il catalogo**: nel repo (versionato, semplice) o in un servizio separato (aggiornabile, ma con infrastruttura).
5. **Politica per `restricted-terms`**: bloccare del tutto oppure consentire con override documentato.
6. **Fonti da aggiungere** dopo la valutazione GFX-SRC-06.

---

## Appendice A — Limiti della verifica

**Verificato in sessione:** codice di `pngToC64.ts` e palette dello Studio; README e licenze di `c64-pixel-tools`, `oblast`, `c64-kb`, `crystal-palace`, `c64gameframework` (clonati); caratteristiche di Spritemate e OpenSprite dai rispettivi README.
**Non verificato:** C64GFX, itch.io (tag C64), CSDb, Lemon64, Style64; schema JSON di `.spm`; specifica di CharPad `.ctm`; licenza di Spritemate; condizioni degli asset di `c64gameframework`; eventuali API ufficiali delle fonti; i valori numerici citati nel testo di partenza.
**Dati hardware (sez. 4):** riportati dalla conoscenza standard del VIC-II; vanno confrontati con `docs/memory_map.md` e con i test dell'engine prima dell'implementazione.
