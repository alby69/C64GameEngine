# C64GameEngine 2.0: analisi del repository e specifica per Google AI Studio

Analisi del 23 dicembre 2026 su [alby69/C64GameEngine](https://github.com/alby69/C64GameEngine), commit `adc2afb`.

- **Parte A**: cosa c’è oggi, cosa funziona, cosa no.
- **Parte B**: la specifica del prodotto, da dare all’agente.
- **Parte C**: le milestone, con i prompt da incollare una alla volta.

---

## 0. Come usare questo documento

1. Crea il tag `v1-legacy` e lavora su un **fork** del repository.
2. Aggiungi nel fork questo file come `docs/SPEC.md`.
3. In AI Studio apri **Build** e usa **Import from GitHub**.
4. Copia la sezione **B.1** nelle istruzioni di sistema e in un file `AGENTS.md` nella radice.
5. Invia **un prompt di milestone per volta** (Parte C).
6. Dopo ogni milestone sincronizza con GitHub, leggi il diff e controlla che la CI sia verde. Alla prima importazione verifica che `engine/` e `games/` non siano stati modificati.

**Vincolo di ambiente.** Le web app di AI Studio hanno un client web (React) e un server Node.js ([documentazione](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)). Non contare su Python nativo o ACME dentro AI Studio: lì i test Python girano con Pyodide sotto Node, mentre ACME e Python nativo girano in GitHub Actions.

---

# Parte A: analisi

## A.1 Sintesi

La base a basso livello è buona: motore Assembly, giochi scritti a mano, assembler ed emulatore nel browser. Lo strato che dovrebbe permettere di **creare** giochi è invece in gran parte apparente: diversi template non sono giochi, e la roadmap segna come completate cose che non lo sono.

La priorità non è aggiungere funzioni. È avere **pochi mattoncini che funzionano davvero**, ciascuno dimostrato da un test che osserva il gioco.

## A.2 Cosa funziona (da conservare)

| Elemento | Verifica fatta |
|---|---|
| `engine/`: moduli 6502 opzionali con registro `modules.tsv` | Compilano dentro i giochi |
| 7 giochi in `games/` | `make test-all` superato (ACME 0.97) |
| Assembler TypeScript (`acmeAssembler.ts`) | Stesso output di ACME, byte per byte, sui 7 giochi e su un caso con asset |
| Typecheck, 32 test Vitest, build Vite | Tutti superati |
| Emulatore TypeScript (`c64Emulator.ts`) | Avvia i giochi compilati ed è ispezionabile |
| Editor sprite, charset, schermate, mappe, SID; export PRG, D64, CRT | Presenti; **non li ho provati nell’interfaccia** |

## A.3 Problemi riscontrati, in ordine di gravità

### 1. Diversi template non sono giochi

- **Breakout**: ho avviato la partita senza toccare nulla. In 600 fotogrammi (circa 12 secondi PAL) il punteggio è salito a 350 e le vite sono rimaste 3. La palla rimbalza anche senza paddle e i mattoni non si distruggono mai.
- **Puzzle** e **labirinto**: ogni pressione di fuoco vale 25 punti. Non ci sono abbinamenti, gemme da raccogliere o muri che fermano.
- **Template “a scorrimento”**: cambia solo lo scroll fine (`$D016`), lo schermo non scorre.
- **Regole ignorate in 9 template su 13** (Pong e gli 8 di `arcadeFamiliesCodegen.ts`): togliendo tutte le regole dal manifest, l’Assembly generato resta identico.

Il test dei “golden prompt” controlla che il programma si assembli e non si blocchi nei primi fotogrammi. Il 100% di successo significa “parte”, non “si gioca”.

### 2. La roadmap non è affidabile

- **R8.5** dichiara un `games/*/project.json` per tutti i 7 giochi: nel repository non ce n’è nessuno.
- **R8.8** dichiara zero file `.ps1`: in `scripts/` ce ne sono 6.
- `tools/roadmap_check.sh` controlla solo che esistano i file citati, e salta i percorsi con `*`.

### 3. Il catalogo asset contiene dati inventati

`assets/catalog.json` elenca 32 asset “verificati”, ma:

- gli hash sono sequenze costruite (`…e4f5`, `…e4f6`, `…e4f7`, `8899aabbccddeeff…`);
- nessuna voce contiene pixel o un file scaricabile;
- due percorsi interni non esistono (`cav_sprites.asm`, `cav_charset.asm`);
- le pagine esterne non sono verificate (ne ho cercata una senza trovarla);
- `c64AssetIR.ts` etichetta come `sha256` un numero ricavato dalla lunghezza delle opzioni.

Per una piattaforma didattica e per le licenze è un rischio serio: **va rimosso** e ricostruito solo con file reali.

### 4. Due percorsi di avvio sono rotti

- **Docker di produzione**: il `Dockerfile` copia solo `src/`, `engine/`, `games/`, ma il codice importa anche `docs/`, `assets/` e `ROADMAP.md`. Ho simulato il contesto di build (senza eseguire Docker): `vite build` fallisce.
- **`server.ts` con `NODE_ENV=production`**: si chiude all’avvio, perché `app.get('*')` non è valido in Express 5.

La CI non prova nessuno dei due.

### 5. Ciò che si vede non è sempre ciò che si esporta

Per i giochi classici il monitor parte in modalità “Sim”: sono reimplementazioni in JavaScript (5 file, 2.784 righe), non il PRG compilato. Per chi studia è fuorviante.

### 6. Duplicazioni e complessità

- Tre generatori di codice basati su stringhe Assembly.
- Il server ha un suo validatore, con budget di zero page diversi dal catalogo (giocatore 8 contro 4 byte, sciame 14 contro 5).
- In `standardLegoCodegen.ts` l’allocatore si ferma in silenzio a `$7F`: le variabili successive si sovrapporrebbero.
- Due wizard, script di avvio `.sh`, `.bat` e `.ps1` in tre posti.
- La pipeline “multi-agente” nel browser riconosce il prompt con espressioni regolari e riporta token e durate fissi. Con il server configurato, il manifest può venire da Gemini.
- 9 dipendenze npm mai importate (`framer-motion`, `date-fns`, `recharts`, `react-router-dom`, `canvas-confetti`, `uuid`, tre `@dnd-kit/*`). Le segnalazioni di `npm audit` che ho visto vengono da due di queste catene.

### 7. Mancanze rispetto alla tua visione

- Non c’è un canvas a blocchi agganciabili né un modello a eventi.
- Python non fa parte del percorso di creazione del gioco.
- Il dizionario IT/EN è usato solo in piccola parte dell’interfaccia.
- Manca il file `LICENSE`: senza, altri non hanno il permesso di riusare o contribuire con chiarezza.
- `public/assets/aistudio/` pubblica sorgenti incollati (marcati “C64C”): verifica di averne i diritti, oppure toglili.

## A.4 Contesto esterno che cambia le scelte

**Concorrenza e nome.** Il 20 ottobre 2026 è uscito [C64 Engine di polytricity](https://polytricity.itch.io/c64-engine/devlog), un creatore di giochi C64 senza codice, per desktop, aggiornato molto spesso. Il nome è quasi identico al tuo. Inseguirlo sul numero di funzioni ha poco senso. Il tuo spazio è: **web, aperto, con CLI, e un percorso visibile blocchi → Python → Assembly**. Valuta un nuovo nome, senza “Lego” o “Scratch” (marchi altrui).

**IA e minorenni.** I [termini dell’API Gemini](https://aistudio.google.com/docs/terms) vietano di usarla in applicazioni rivolte a minori di 18 anni, o a cui è probabile che accedano. Per gli utenti nello Spazio economico europeo richiedono inoltre i servizi a pagamento. Una piattaforma scolastica ricade facilmente nel primo caso. **Raccomandazione: l’app per gli studenti non chiama nessuna IA.** AI Studio resta il tuo strumento di sviluppo. (Non è un parere legale.)

**Blocchi.** Conviene usare [Blockly](https://www.raspberrypi.org/blog/new-home-for-blockly/), libreria open source oggi curata dalla Raspberry Pi Foundation, invece di costruire un editor da zero.

## A.5 Decisioni da confermare prima di iniziare

La specifica assume le risposte consigliate. Se ne cambi una, modifica il testo prima di inviarlo.

| Decisione | Consigliato |
|---|---|
| IA nell’app studente | No (il codice attuale resta in `v1-legacy`) |
| Backend | Nessuno: sito statico |
| Lingua dell’API Python | Inglese; blocchi, aiuto ed errori in IT ed EN |
| Licenze | MIT per il codice, CC BY-SA 4.0 per le lezioni |
| Template iniziali | 4 completi invece di 13 parziali |

---

# Parte B: specifica del prodotto

## B.1 Istruzioni per l’agente (istruzioni di sistema e `AGENTS.md`)

```text
Stai trasformando C64GameEngine in una piattaforma didattica per creare giochi
Commodore 64 con blocchi e Python. La specifica è in docs/SPEC.md.
Rispondi e documenta in italiano; identificatori del codice in inglese.

REGOLE
1. KISS: scegli la soluzione più semplice che soddisfa i criteri. Niente
   astrazioni per bisogni futuri.
2. Unix: strumenti piccoli, file di testo, stdin/stdout, codici di uscita.
3. DRY: ogni informazione ha una sola fonte. I file derivati si generano e
   iniziano con "GENERATO: non modificare".
4. Una funzione è finita solo se un test osserva il suo COMPORTAMENTO
   nell'emulatore. "Compila" e "non si blocca" non bastano.
5. Non inventare mai dati: URL, hash, licenze, autori, metriche, risultati.
6. Niente finzioni: nessuna simulazione che imita una funzione mancante.
7. Niente fallback silenziosi: ogni errore dice cosa, dove, perché, come si
   risolve.
8. Quando sostituisci del codice, cancella il vecchio nella stessa milestone
   in cui il nuovo passa i test.
9. Ogni nuova dipendenza richiede una riga di motivazione in docs/adr/.
10. engine/ e games/ devono continuare a superare test e parità dell'assembler.
11. Lavora su una sola milestone. Chiudi elencando: fatto, comandi di test
    eseguiti con il loro output, NON fatto, dubbi. Se non puoi eseguire un
    comando, dillo.
```

## B.2 Visione e utenti

> Costruisci un gioco agganciando blocchi, leggilo in Python, scopri cosa fa il C64.

- **Studente principiante**: blocchi, risultato immediato, nessun registro da conoscere.
- **Studente intermedio**: Python vero, sullo stesso progetto.
- **Curioso e retro-programmatore**: Assembly, memoria, cicli, raster.
- **Docente**: lezioni con verifiche automatiche, nessun account, nessun dato inviato a server.

## B.3 Architettura

```text
 Blocchi (Blockly)  <-->  game.py (C64Py)         unica fonte di verità
                               |
                  compilatore Python (solo libreria standard)
                   ast -> controllo -> IR -> 6502
                               |
                 game.asm + game.map.json
                  |                          |
        Web: assembler TypeScript      CLI/CI: ACME
                  |                          |
               game.prg  (identico byte per byte)
                  |                          |
        emulatore TypeScript          emulatore Python
```

Scelte e motivi:

- **Compilatore in Python**: il modulo `ast` fa già il parsing, e gli studenti avanzati possono leggere il compilatore.
- **Un solo compilatore**: nel browser gira con Pyodide in un Web Worker, caricato solo quando serve; in CLI gira nativo.
- **Riuso**: assembler, emulatore e motore esistono già. L’emulatore Python si estrae da `tools/c64test.py`.
- **Parità**: due assembler e due emulatori sono ammessi solo con test che ne confrontano i risultati.
- **Nessun backend**: il sito si pubblica su GitHub Pages; i progetti restano nel browser (IndexedDB) e si esportano in zip.

## B.4 Struttura del repository

```text
engine/        Assembly 6502 riutilizzabile (resta)
games/         giochi scritti a mano (restano: esempi di livello 5)
blocks/        un file TOML per primitiva: la fonte di blocchi, API e aiuto
c64/           compilatore e CLI Python (parser, check, ir, codegen, emu, cli)
templates/     un gioco completo per cartella
web/           interfaccia React
tests/         test di compilatore, parità e round-trip
docs/          architettura, decisioni (adr/), guide generate
```

| Azione | Elementi |
|---|---|
| Tenere | `engine/`, `games/`, assembler, emulatore, editor grafici e SID, export PRG e D64, conversione PNG |
| Sostituire | i tre codegen con `c64/`; manifest e wizard con `game.py` e template |
| Rimuovere | simulatori JS, catalogo asset attuale, server e pannelli IA, pipeline “multi-agente”, bundle Nostr/IPFS, server MCP, 9 dipendenze inutilizzate, script duplicati |
| Rimandare | export CRT, import da formati di terze parti |

La rimozione avviene quando il sostituto funziona. Il codice rimosso resta recuperabile da `v1-legacy`.

## B.5 Il linguaggio C64Py

C64Py è un **sottoinsieme di Python valido sintatticamente**, con semantica da macchina a 8 bit. Le differenze vanno dichiarate, perché sono materia di lezione.

**Ammesso**

- Tipi `byte` (0..255), `sbyte` (-128..127), `word` (0..65535), `bool`; array a dimensione fissa.
- Assegnazioni, `if`/`elif`/`else`, `while`, `for ... in range(...)`.
- Funzioni senza ricorsione; `global`.
- `+ - & | ^ << >>`, confronti, `and or not`; `* // %` con avviso sul costo.

**Vietato, con errore spiegato:** numeri decimali, liste che crescono, dizionari, classi dell’utente, eccezioni, ricorsione, import diversi da `c64`.

**Numeri:** l’overflow “gira” (255 + 1 = 0). Il compilatore avvisa quando può prevederlo.

**Eventi**

| Decoratore | Blocco |
|---|---|
| `@on_start` | Quando il gioco inizia |
| `@every_frame` | Per sempre, a ogni fotogramma |
| `@on_press(FIRE)` | Quando premi un tasto |
| `@on_collision(a, b)` | Quando due cose si toccano |
| `@every(seconds=1)` | Ogni N secondi |
| `@on_message("nome")` + `send("nome")` | Invia e ricevi un messaggio |
| `@on_enter("scena")` + `goto("scena")` | Cambio di scena |

Ordine deterministico in ogni fotogramma: input, tasti, `every_frame`, timer, collisioni, messaggi. I gestori valgono nella scena `"game"`, salvo parametro `scene=`.

**Esempio completo**

```python
from c64 import *

paddle = Sprite("paddle", x=160, y=220, color=GREEN)
palla = Sprite("palla", x=160, y=100, color=WHITE)
dx: sbyte = 2
dy: sbyte = 2
vite: byte = 3
punti: word = 0


@on_start
def prepara():
    screen(border=BLACK, background=BLACK)
    show_number(punti, x=1, y=0)
    show_number(vite, x=35, y=0)


@every_frame
def muovi_paddle():
    if joy.left and paddle.x > 24:
        paddle.x -= 4
    if joy.right and paddle.x < 320:
        paddle.x += 4


@every_frame
def muovi_palla():
    global dx, dy, vite
    palla.x += dx
    palla.y += dy
    if palla.x < 24 or palla.x > 320:
        dx = -dx
    if palla.y < 50:
        dy = -dy
    if palla.y > 240:
        vite -= 1
        show_number(vite, x=35, y=0)
        palla.move_to(160, 100)
        if vite == 0:
            goto("game_over")


@on_collision(palla, paddle)
def rimbalzo():
    global dy, punti
    dy = -2
    punti += 1
    show_number(punti, x=1, y=0)
    sound.blip()


@on_enter("game_over")
def fine():
    print_at(15, 12, "game over")
```

**Uscite del compilatore:** `game.prg`; `game.asm` commentato con le righe Python; `game.map.json` che lega riga Python, righe Assembly, indirizzi, byte e cicli stimati. La disposizione in memoria è calcolata dal compilatore; una sovrapposizione è un errore, mai un adattamento silenzioso.

## B.6 Il registro dei mattoncini

Ogni primitiva è definita **una volta**. Dal registro si generano blocchi Blockly, toolbox, stub `c64.pyi`, controlli del compilatore, aiuto in interfaccia e documentazione.

```toml
# blocks/sprite.move_to.toml
id = "sprite.move_to"
signature = "Sprite.move_to(x: word, y: byte)"
category = "sprite"
level = 1
module = "sprite_mgr"
routines = ["sprite_move", "sprite_set_msb"]
test = "tests/blocks/test_sprite_move_to.py"

[label]
it = "porta %sprite a x %x y %y"
en = "move %sprite to x %x y %y"

[help.what]
it = "Sposta la figura in un punto dello schermo."
en = "Moves the sprite to a point on screen."

[help.python]
it = "nave.move_to(160, 200)"
en = "ship.move_to(160, 200)"

[help.machine]
it = "Scrive X in $D000+2n, il nono bit di X in $D010 e Y in $D001+2n."
en = "Writes X to $D000+2n, X bit 8 to $D010 and Y to $D001+2n."
```

La CI fallisce se manca una lingua, un livello di aiuto o il test.

**Primo insieme (circa 30):** eventi (7), controllo (`if`, ripeti, variabili), sprite (mostra, nascondi, muovi, colore, animazione), input, collisioni, testo e punteggio, suono, casuale, scene.

**Mattoncini composti** (“vite”, “punteggio”, “nemici a sciame”, “salto”): funzioni C64Py in una libreria `kit`, apribili e modificabili dallo studente.

## B.7 Ambiente visuale

```text
+----------------+---------------------+--------------------+
| Lezione / Aiuto | Blocchi | Python    | Gioco (emulatore)  |
|                 |                     | Prova  Pausa       |
|                 |   canvas con        | +1 fotogramma      |
|                 |   eventi            |--------------------|
|                 |                     | Ispettore:         |
|                 |                     | variabili, sprite  |
+----------------+---------------------+--------------------+
        Pannello Assembly (dal livello 3) - Problemi - Budget
```

- Selezionando un blocco si evidenziano le righe Python e Assembly corrispondenti.
- L’emulatore esegue **sempre il PRG compilato**.
- Indicatori di budget: cicli per fotogramma (PAL: 19.656), byte, sprite.
- Gli errori si agganciano al blocco o alla riga, con un suggerimento.
- Il livello scelto nasconde pannelli e blocchi non ancora introdotti.
- Accessibilità: uso da tastiera, contrasto adeguato, informazioni mai affidate al solo colore.

**Blocchi e Python.** Fase 1: i blocchi generano Python. Fase 2: round-trip completo tramite `ast`. Dopo `c64 fmt`, `py → blocchi → py` deve dare lo stesso testo. I commenti si conservano; ciò che non ha un blocco diventa un blocco “codice Python”, mai perso.

## B.8 CLI

```text
c64 new <nome> --template pong    crea un progetto
c64 new <nome> --empty            parte da zero
c64 check game.py                 controlla e spiega gli errori
c64 fmt game.py                   formato canonico
c64 build game.py -o game.prg     compila
c64 asm game.py                   stampa l'Assembly commentato
c64 explain game.py:12            Assembly, byte e cicli di una riga
c64 test [cartella]               esegue i test di comportamento
c64 run [cartella]                avvia in VICE, se installato
c64 template save <nome>          salva il progetto come template
```

Ogni comando accetta `--json`. Codice di uscita 0 solo in caso di successo. Il `Makefile` resta per i comandi di sviluppo.

## B.9 Template, lezioni e test

```text
templates/pong/
  game.py          il gioco finito
  start.py         il punto di partenza dello studente
  assets/          file reali, ciascuno con autore e licenza
  lesson.it.md     passi: obiettivo, spiegazione, indizio, verifica
  lesson.en.md
  test_game.py     test di comportamento
```

```python
def test_il_paddle_si_muove(game):
    prima = game.sprite("paddle").x
    game.hold("right", frames=10)
    assert game.sprite("paddle").x > prima


def test_palla_mancata_toglie_una_vita(game):
    game.place("paddle", x=24, y=220)
    game.place("palla", x=200, y=230)
    game.run(frames=20)
    assert game.var("vite") == 2
```

Lo stesso test gira in CLI (emulatore Python) e nella lezione web (Pyodide collegato all’emulatore TypeScript).

**Template iniziali, in ordine:** `raccogli` (movimento e collisioni), `pong`, `breakout` (mattoni in Screen RAM che spariscono), `sparatutto`. Platform e labirinto vengono dopo, quando questi sono solidi.

Un template creato da zero è un normale progetto con lo stesso formato.

## B.10 Percorso di studio

| Livello | Nome | Si impara | Prova finale |
|---|---|---|---|
| 0 | Esplora | Coordinate, colori, parametri | Cambia velocità e colori di un gioco |
| 1 | Blocchi | Eventi, condizioni, variabili | Costruisci `raccogli` |
| 2 | Python | Sintassi, funzioni, cicli, tipi a 8 bit | Riscrivi e amplia `pong` |
| 3 | La macchina | Binario, esadecimale, memoria, VIC-II, SID, `peek`/`poke` | Scrivi direttamente sullo schermo |
| 4 | Assembly | Registri, salti, chiamate, cicli, `asm()` | Riscrivi una tua funzione e misura i cicli |
| 5 | Il metallo | Raster IRQ, multiplexing, charset | Studia e modifica i giochi in `games/` |

Ogni lezione segue lo schema: **prova, osserva, capisci perché, modifica, verifica**.

## B.11 Documentazione

- **Nell’interfaccia**: ogni blocco ha un aiuto a tre profondità (cosa fa, in Python, nel C64), più un glossario.
- **Nel codice Python**: docstring su ogni modulo e funzione pubblica, con un esempio dove serve.
- **Nell’Assembly**: intestazioni `@name`, `@in`, `@out`, `@clob` già in uso; commenti sul perché.
- **Nel repository**: `README` breve (avvio in 5 minuti), `docs/architecture.md`, `docs/adr/`, `CONTRIBUTING.md`, `LICENSE`.
- **Stato del progetto**: la roadmap elenca, per ogni voce chiusa, il nome del test che la dimostra.

## B.12 Requisiti non funzionali

- Nessun account, telemetria o chiamata a servizi IA.
- Dopo il primo caricamento funziona offline.
- Compilazione dei template sotto 2 secondi con Pyodide già caricato (obiettivo da misurare).
- Emulazione fluida a 50 fotogrammi al secondo su un portatile scolastico (obiettivo da misurare).
- Ogni dipendenza ha versione fissata e licenza compatibile.

## B.13 CI

GitHub Actions esegue: typecheck, Vitest, build web; test Python; `make test-all`; compilazione e test di ogni template; parità ACME/assembler; parità tra i due emulatori; round-trip blocchi (dalla M6); controllo che i file generati siano aggiornati; un test nel browser che apre il sito **pubblicabile** e avvia un template.

---

# Parte C: milestone e prompt

Non passare alla successiva se i criteri non sono soddisfatti.

## M0. Verità e pulizia

**Criteri:** CI verde; sito statico che si compila e si apre; nessun dato inventato; `LICENSE` presente.

```text
Leggi docs/SPEC.md e applica la milestone M0.
- Rimuovi assets/catalog.json e il codice che dipende da quei dati.
- Rimuovi server, pannelli IA, pipeline multi-agente, Nostr/IPFS, MCP e le
  dipendenze inutilizzate. Controlla ogni import prima di cancellare.
- Rimuovi i simulatori JS: il monitor usa solo l'emulatore 6502.
- Togli Docker web e nginx; il sito è statico.
- Aggiungi LICENSE (MIT) e sostituisci ROADMAP.md con le milestone M0-M7,
  tutte "da fare".
- Nascondi i template diversi da quelli che rispondono davvero alle regole e
  marcali "sperimentali".
Non aggiungere funzioni.
```

## M1. Test di comportamento

**Criteri:** un solo oggetto `game` di test; almeno 3 test sensati per ciascuno dei 7 giochi; parità tra gli emulatori.

```text
Applica la milestone M1. Estrai da tools/c64test.py l'emulatore in c64/emu.py
e separa i test per gioco. Crea l'interfaccia di test di B.9 e un test di
parità tra emulatore Python e TypeScript (memoria e registri dopo N fotogrammi
con gli stessi input). Ogni test deve poter fallire: dimostralo su un caso.
```

## M2. Compilatore C64Py minimo

**Criteri:** `raccogli` e `pong` scritti in C64Py superano i test di comportamento; errori chiari per ogni costrutto vietato; parità ACME.

```text
Applica la milestone M2: compilatore di B.5 in c64/, solo libreria standard.
Procedi per fette verticali: variabili e if; sprite e input; eventi; collisioni;
testo e suono. Dopo ogni fetta un test che esegue il PRG. Usa le routine di
engine/. Genera game.map.json. Scrivi prima docs/adr/ per tipi, convenzione di
chiamata e disposizione in memoria.
```

## M3. Registro dei mattoncini e CLI

**Criteri:** blocchi, stub e documentazione generati dal registro; tutti i comandi di B.8 tranne `run` e `template save`, con test.

```text
Applica la milestone M3 (B.6 e B.8). Sposta nel registro ogni primitiva del
compilatore. Elimina le liste duplicate. Aggiungi il controllo CI di
completezza delle traduzioni, dell'aiuto e dei test.
```

## M4. Editor a blocchi

**Criteri:** costruisco `raccogli` da un progetto vuoto usando solo il mouse, premo Prova e gioco; lo stesso percorso è coperto da un test nel browser.

```text
Applica la milestone M4 (B.3 e B.7): Blockly con toolbox generata, Python in
sola lettura accanto, compilatore in un Web Worker con Pyodide, emulatore,
errori agganciati ai blocchi, salvataggio locale ed export zip.
```

## M5. Template e lezioni

**Criteri:** i 4 template di B.9 completi; lezioni dei livelli 0-2 con verifiche automatiche.

```text
Applica la milestone M5 (B.9 e B.10). Per ogni template: game.py, start.py,
lezioni IT/EN, test di comportamento. Nel breakout i mattoni spariscono e
mancare la palla costa una vita: scrivi i test che lo provano. Rimuovi i
vecchi codegen, manifest e wizard.
```

## M6. Due direzioni e vista Assembly

**Criteri:** round-trip identico su tutti i template; selezione sincronizzata blocco, Python, Assembly.

```text
Applica la milestone M6: parser da C64Py a blocchi tramite ast, c64 fmt,
editor Python modificabile, evidenziazione tramite game.map.json, cicli per
riga, esecuzione un fotogramma alla volta.
```

## M7. Percorso completo e pubblicazione

**Criteri:** lezioni dei livelli 3-5; sito pubblicato; una persona nuova completa il primo gioco senza aiuto.

```text
Applica la milestone M7: lezioni dei livelli 3-5, peek/poke, blocchi asm(),
glossario, guida per docenti, test di accessibilità da tastiera e
pubblicazione su GitHub Pages.
```

## Collaudo con persone

Dopo M4 e dopo M5, fai provare la piattaforma a 3-5 persone senza aiutarle. Annota dove si fermano e correggi quello prima di aggiungere altro.

## Rischi principali

| Rischio | Contromisura |
|---|---|
| Il compilatore cresce troppo | Sottoinsieme piccolo; ogni costrutto entra solo se una lezione lo richiede |
| Codice generato troppo lento | Misurare i cicli da M2; ottimizzare solo i casi che sforano il fotogramma |
| Pyodide pesante sulle reti scolastiche | Caricamento differito e cache offline; misurare in M4 |
| L’agente dichiara finito ciò che non lo è | Test di comportamento, CI esterna ad AI Studio, prova a mano di ogni milestone |
| Round-trip fragile | Arriva solo in M6; fino ad allora i blocchi sono la sorgente del Python |
