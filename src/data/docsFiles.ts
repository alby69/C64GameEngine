import { RepoFile } from './repoTypes';

export const DOCS_FILES: RepoFile[] = [
  {
    path: 'docs/index.md',
    language: 'markdown',
    group: 'docs',
    description: 'Indice del corso didattico completo: da zero al tuo primo gioco Commodore 64 con c64lib.',
    content: `# Corso C64GameEngine & \`c64lib\` — Da zero al tuo primo gioco Commodore 64

Benvenuto! Questa documentazione è scritta come un **percorso didattico passo passo**: non serve sapere già programmare in assembly 6502 né conoscere a memoria i registri del Commodore 64. Ogni capitolo introduce **un concetto alla volta**, spiega *perché* serve, mostra un esempio funzionante e ti prepara al passo successivo.

Alla fine della **Lezione 5** avrai costruito, compilato e testato un piccolo gioco arcade completo chiamato **Star Runner 64**, esportabile su emulatore VICE, floppy \`.d64\` e cartuccia ROM \`.crt\`, e saprai usare anche gli **8 giochi nativi ACME** e gli strumenti visivi di **C64GameEngine Studio**.

## Che cosa ti serve per iniziare

- **Opzione più veloce (zero installazioni)**: apri **C64GameEngine Studio** nel browser (\`npm run dev\` o build statica con **Pyodide WebAssembly**), compila gli script Python in \`.prg\` e provali subito nel **Monitor 6502 + VIC-II** reale o con gli **8 giochi nativi** in \`games/\`.
- **In locale con Python 3.10 o superiore**: tutta la libreria \`c64lib\` è scritta in Python puro, senza dipendenze esterne obbligatorie.
- *(Opzionale)* **Docker**, se preferisci compilare e testare (\`acme\`, \`cc65\`, \`pytest\`, Studio statico Nginx e VICE/noVNC) senza installare nulla ([Appendice C](08-docker-workflow.md)).
- *(Opzionale)* L'emulatore **VICE (\`x64sc\`)** per provare i file \`.prg\`, \`.crt\` e \`.d64\` fuori dal browser — oltre a \`Mini6502Emulator\` già integrato in Python.

Per installare il progetto in modalità sviluppo dal repository locale:

\`\`\`bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
\`\`\`

## Mappa del percorso

| Lezione | Cosa costruirai / imparerai | Livello |
| :--- | :--- | :--- |
| [Lezione 0 — Capire il C64 e i 5 layer](00-architettura-5-layer.md) | Come funziona un C64 (RAM, CPU, VIC-II, SID, joystick), stub \`SYS\` e mappa della memoria | Basi |
| [Lezione 1 — Pensare in 6502](01-layer0-core-6502.md) | Byte, Word, istruzioni, \`IfBlock\`, dati, linter, cicli PAL, compilazione \`.prg\` e test E2E | Layer 0 |
| [Lezione 2 — Colori e joystick](02-layer1-hardware-driver.md) | Scrivere nello schermo, allocare la Zero Page senza collisioni e leggere il joystick | Layer 1 |
| [Lezione 3 — Grafica fluida, musica ed effetti](03-layer2-subsystems-video-audio.md) | Double buffer, scorrimento morbido, Color RAM, SFX, tracker SID multi-nota e Raster IRQ | Layer 2 |
| [Lezione 4 — Asset, livelli, floppy e cartucce](04-layer3-storage-toolchain.md) | Importare PNG/JSON, comprimere con RLE, caricare mappe \`.MAP\`/\`.RLE\`, creare \`.d64\` e \`.crt\` | Layer 3 |
| [Lezione 5 — Il gioco completo: Star Runner 64](05-layer4-gameplay-engine.md) | Stati di gioco, 24 nemici col Multiplexer, proiettili, collisioni 2D, cure, High Score | Layer 4 |

## Appendici pratiche

| Appendice | Quando consultarla |
| :--- | :--- |
| [Appendice A — Riferimento rapido API](06-api-reference.md) | Classi Python \`c64lib\`, \`GameAPI\`, 21 moduli ACME \`engine/\` e moduli Web Studio |
| [Appendice B — Test, emulatore, CI e coverage](07-build-ci-e-coverage.md) | Suite unificata da 32 test Python + 16 test TypeScript/parità e CI |
| [Appendice C — Workflow con Docker](08-docker-workflow.md) | Container per \`acme\`, \`cc65\`, \`pytest\`, Studio statico e VICE/noVNC |
| [Appendice D — Studio IDE, PNG & Gestione GitHub](09-studio-ide-e-github.md) | Guida a IDE ibrido (Pyodide/Server), Monitor 6502, SID, Blocks, PNG e GitHub |
| [ADR 0001 — Merge C64GameEngine](adr/0001-hybrid-execution-and-merge.md) | Decisioni architetturali sull'unificazione tra \`c64lib\` e \`C64GameEngine\` |

> **Consiglio per studiare bene:** esegui gli esempi uno dopo l'altro nell'**IDE Python** (in locale o offline via Pyodide WASM) e prova i file \`.prg\` generati cliccando **Esegui nel Monitor 6502**.
`,
  },
  {
    path: 'docs/00-architettura-5-layer.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 0: come funziona il Commodore 64 in parole semplici e mappa memoria dei 5 layer.',
    content: `# Lezione 0 — Capire il Commodore 64 e i 5 layer

Prima di scrivere la prima riga di codice, dedichiamo 5 minuti a capire *che macchina* stiamo programmando. Il bello del Commodore 64 è che è piccolo e trasparente: non c'è nessun sistema operativo pesante tra il tuo codice e lo schermo.

## 1. Gli ingredienti del Commodore 64

Immagina il C64 come un piccolo teatro con quattro protagonisti che parlano attraverso una lavagna comune chiamata **memoria RAM** (64 KB, cioè indirizzi da \`$0000\` a \`$FFFF\`):

- **CPU MOS 6502 / 6510**: è il cervello. Esegue circa un milione di semplici operazioni al secondo (es. "copia questo numero", "somma 1", "salta se uguale a zero").
- **VIC-II (\`$D000–$D02E\`)**: è il pittore dello schermo. Legge i caratteri, i colori e gli **8 sprite hardware** 50 volte al secondo (standard PAL europeo).
- **SID (\`$D400–$D418\`)**: è il sintetizzatore musicale. Offre 3 voci indipendenti con onde quadre, triangolari, dente di sega, rumore e inviluppi ADSR.
- **CIA1 (\`$DC00\`) e CIA2 (\`$DD00\`)**: sono gli addetti alle comunicazioni esterne (joystick, tastiera, timer, banco video e lettore floppy 1541).

Ogni volta che scrivi un numero in un indirizzo come \`$D020\`, non stai salvando una variabile qualsiasi: stai **dando un ordine diretto al chip video** ("cambia subito il colore del bordo").

## 2. Come è divisa la memoria che useremo

Quando lanci un gioco con \`RUN\` su Commodore 64, succede una piccola magia:

1. Il file \`.prg\` viene caricato in RAM partendo da **\`$0801\`**.
2. I primi **12 byte** contengono un minuscolo programma BASIC (\`10 SYS 2061\` nei binari generati da \`c64lib\`; i giochi ACME in \`games/\` usano spesso \`* = $0801\` / \`!basic\` con \`SYS 2064\`).
3. Il BASIC salta automaticamente a **\`$080D\`** (\`2061\`, oppure \`$0810\` / \`2064\` nei giochi ACME) e cede il controllo al tuo codice macchina 6502! \`parse_basic_sys_entry()\` rileva entrambi automaticamente.

| Zona di memoria | Indirizzi | A cosa serve |
| :--- | :--- | :--- |
| **Zero Page** | \`$0000–$00FF\` | I 256 byte "super veloci" della CPU (ideali per variabili e puntatori) |
| **Stack** | \`$0100–$01FF\` | Area usata da \`JSR\`/\`RTS\` e \`PHA\`/\`PLA\` |
| **Screen RAM (Buffer A)** | \`$0400–$07E7\` | I 40×25 = **1.000 caratteri** visibili sullo schermo |
| **Puntatori Sprite** | \`$07F8–$07FF\` | Indicano dove si trova in memoria la forma dei tuoi 8 sprite |
| **Programma utente** | \`$0801–$9FFF\` | Lo stub BASIC \`10 SYS 2061\` seguito dal tuo gioco |
| **Screen RAM (Buffer B)** | \`$2000–$23E7\` | Secondo schermo nascosto usato dal Double Buffer |
| **RAM libera alta** | \`$C000–$CFFF\` | Tabelle sprite, nemici, proiettili, pickup, classifiche |
| **I/O Hardware** | \`$D000–$DFFF\` | Registri VIC-II, SID, **Color RAM (\`$D800–$DBE7\`)**, CIA1, CIA2 |

> **Perché la numerazione esadecimale (\`$\`)?** Sul 6502 si usa la base 16 perché 1 byte va sempre da \`$00\` (0) a \`$FF\` (255), e 2 byte (una Word) descrivono perfettamente ogni indirizzo da \`$0000\` a \`$FFFF\` (65.535).

## 3. Perché \`c64lib\` ha 5 layer incrementali

Scrivere un gioco intero spostando singoli byte è faticoso. \`c64lib\` risolve il problema impilando **5 livelli di astrazione**: ogni livello poggia **solo** su quello sotto.

\`\`\`text
Layer 4: engine      -> gioco completo, stati, 24 nemici, proiettili, High Score
Layer 3: storage     -> asset PNG/JSON, RLE, mappe Tiled, floppy .d64, cartucce .crt
Layer 2: subsystems  -> double buffer, scrolling fluido, SID tracker, raster IRQ
Layer 1: hardware    -> nomi leggibili per VIC-II, SID, CIA1/2, Joystick, Zero Page
Layer 0: core        -> Byte/Word, istruzioni 6502, IfBlock, assembler, emulatore
\`\`\`

Puoi usare solo ciò che ti serve:
- Se vuoi imparare come funziona il processore, parti dal **Layer 0**.
- Se vuoi creare subito un gioco in Python, puoi usare il **Layer 4** sapendo però esattamente cosa genera sotto il cofano.
- Se invece vuoi studiare o estendere codice **Assembly ACME nativo**, il repository include anche **\`engine/\`** (21 moduli condivisi definiti in \`engine/modules.tsv\`) e **8 giochi completi** in \`games/\`.

## 4. Mappa della Zero Page e della RAM alta di \`c64lib\`

Per evitare che due componenti sovrascrivano lo stesso indirizzo per sbaglio, \`c64lib\` assegna indirizzi fissi e documentati:

| Indirizzo | Costante | Ruolo |
| :--- | :--- | :--- |
| \`$009B\` | \`USER_ZP_TMP_SWAP\` | Variabile temporanea swap in \`SpriteMultiplexerManager\` |
| \`$009C\` | \`USER_ZP_TMP_AI\` | Distanza temporanea \`|dx|\` in \`EnemyAIManager\` |
| \`$009D\` | \`USER_ZP_TMP_COL_X\` | Colonna tile temporanea (collisioni 2D) |
| \`$009E\` | \`USER_ZP_TMP_COL_Y\` | Riga tile temporanea (collisioni 2D) |
| \`$009F\` | \`USER_ZP_TMP_RLE\` | Contatore ripetizioni in \`RLEDecompressor6502\` |
| \`$00A1\` | \`USER_ZP_TMP_COL_LO\` | Puntatore Screen RAM (byte basso) per \`row * 40 + col\` |
| \`$00A2\` | \`USER_ZP_TMP_COL_HI\` | Puntatore Screen RAM (byte alto) per \`row * 40 + col\` |
| \`$00A3–$00A4\` | \`USER_ZP_DISK_LO/HI\` | Puntatore RAM disco (\`FastloaderManager\` / \`HighScoreSaveManager\`) |
| \`$00A5–$00F2\` | *(libero)* | Riservato a **\`ZeroPageAllocator\`** per le tue variabili |
| \`$00F3\` | \`USER_ZP_F3\` | Slot attivo (0–2) in \`HighScoreNameEntryScreen\` |
| \`$00F4–$00F5\` | \`USER_ZP_F4/F5\` | Settore X/Y corrente in \`MultiLevelMapStreamer\` |
| \`$00F6\` | \`USER_ZP_F6\` | Indice ciclo colori in \`ColorRAMAnimationManager\` |
| \`$00F7\` | \`USER_ZP_F7\` | Buffer video attivo (\`0=$0400\`, \`1=$2000\`) |
| \`$00F8–$00F9\` | \`USER_ZP_F8/F9\` | Fine Scroll Y e X (0–7 pixel) |
| \`$00FA\` | \`USER_ZP_FA\` | Passo corrente melodia SID (Raster IRQ) |
| \`$00FB\` | \`USER_ZP_FB\` | Punteggio in formato BCD |
| \`$00FC\` | \`USER_ZP_FC\` | Vite residue |
| \`$00FD\` | \`USER_ZP_FD\` | Contatore frame tick dell'IRQ SID |
| \`$00FE\` | \`USER_ZP_FE\` | Stato di gioco (\`0=TITLE\`, \`1=PLAYING\`, \`2=GAMEOVER\`, \`3=NAME_ENTRY\`) |

Le tabelle dell'engine nella RAM alta occupano:
- \`$C100–$C1BF\`: **Sprite Multiplexer** (Y, X, pointer, colore, MSB X per 24 sprite) e stati IA (\`$C180–$C19F\`).
- \`$C200–$C23F\`: **Bullet Pool** (16 proiettili).
- \`$C300–$C33F\`: **Item Pickup Pool** (16 collezionabili).
- \`$C400–$C43F\`: **High Score Table** (64 byte persistenti in \`HIGHSCORE.DAT\`).
- \`$C440–$C442\`: buffer delle 3 iniziali inserite con il joystick.

## Punto di controllo

Adesso hai la mappa mentale completa della macchina. Nella prossima lezione scriverai il tuo **primo programma 6502 vero**, lo compilerai in \`.prg\` e lo vedrai girare nell'emulatore integrato!

-> Prosegui con la [Lezione 1 — Pensare in 6502](01-layer0-core-6502.md).
`,
  },
  {
    path: 'docs/01-layer0-core-6502.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 1: Byte, Word, istruzioni 6502, IfBlock, DataBytes, linter, profiler e primo .prg.',
    content: `# Lezione 1 — Pensare in 6502 con Python (Layer 0)

**Obiettivo:** scrivere un vero programma macchina 6502 usando Python, compilarlo in un file \`.prg\` pronto per il Commodore 64 ed eseguirlo davvero in memoria per verificarne il risultato.

## 1. \`Byte\` e \`Word\`: i mattoni base

Sul Commodore 64 non esistono interi infiniti come in Python:
- Un **\`Byte\`** contiene esattamente 8 bit (da \`0\` a \`255\`, cioè \`$00–$FF\`).
- Una **\`Word\`** contiene 16 bit (da \`0\` a \`65535\`, cioè \`$0000–$FFFF\`) e rappresenta quasi sempre un indirizzo di memoria.

Il processore 6502 memorizza le Word in ordine **Little-Endian**: prima il byte basso (\`lsb\`), poi il byte alto (\`msb\`). \`c64lib\` se ne occupa per te e blocca subito eventuali errori di range:

\`\`\`python
from c64lib.core import Byte, Word

flags = Byte(0x00).bit_set(0).bit_set(3)  # Byte($09) = 0b00001001
print(flags.to_hex())                     # "$09"

border = Word(0xD020)
print(border.lsb.to_hex(), border.msb.to_hex())  # "$20" "$D0"
print(border.to_bytes_le())                      # b" \\xd0" (0x20, 0xD0)
\`\`\`

> **Attenzione:** \`Byte\` è *immutabile*. Metodi come \`bit_set()\`, \`bit_clear()\` e \`bit_toggle()\` restituiscono un **nuovo** \`Byte\` senza modificare quello originale.

## 2. Il tuo primo programma: caricare un valore, fare una scelta, salvarlo

Il 6502 ha tre piccoli registri interni:
- **\`A\` (Accumulatore)**: dove fai quasi tutti i calcoli (\`LDA\`, \`ADC\`, \`SBC\`, \`CMP\`, \`STA\`).
- **\`X\` e \`Y\` (Indici)**: comodissimi per contatori e cicli su tabelle.

In \`c64lib\`, li guidi usando \`ProgramBuilder\`, \`CPU6502\` e blocchi strutturati \`IfBlock\` — così non devi scrivere a mano decine di etichette e salti!

\`\`\`python
from c64lib.core import (
    AddressingMode,
    CPU6502,
    Condition,
    IfBlock,
    ProgramBuilder,
    Simple6502Assembler,
)

builder = ProgramBuilder()

# Somma 5 + 10 usando una subroutine riutilizzabile
sub = builder.create_subroutine("add_ten")
sub.add(CPU6502.CLC())
sub.add(CPU6502.ADC(10, AddressingMode.IMMEDIATE))

builder.emit(CPU6502.LDA(5))
builder.emit(CPU6502.JSR(sub.elements[0].name))
builder.emit(CPU6502.emit("CMP", 15, AddressingMode.IMMEDIATE))

# Se A == 15 salva $AA nella cella $00C0, altrimenti $55
with IfBlock(builder, Condition.EQUAL) as br:
    builder.emit(CPU6502.LDA(0xAA))
    br.Else()
    builder.emit(CPU6502.LDA(0x55))

builder.emit(CPU6502.STA(0x00C0, AddressingMode.ZERO_PAGE))
builder.emit(CPU6502.emit("BRK", mode=AddressingMode.IMPLIED))

print(builder.to_asm())
\`\`\`

Quando un blocco \`IfBlock\` è molto lungo (oltre ±127 byte, il limite fisico dei branch relativi del 6502), \`c64lib\` inserisce automaticamente un salto \`JMP\` di rimbalzo così il codice compila sempre senza errori.

## 3. Aggiungere tabelle dati con \`DataBytes\`

Spesso un gioco ha bisogno di dati costanti (note musicali, animazioni, mappe). Invece di caricarli istruzione per istruzione, usa \`create_data_block()\`:

\`\`\`python
builder.create_data_block("tabella_velocita", [1, 2, 4, 8])
\`\`\`

L'assemblatore interno emette \`.byte $01, $02, $04, $08\`, mentre l'esportatore ACME converte automaticamente in \`!byte\`.

## 4. Compilare in \`.prg\` ed eseguirlo davvero con \`Mini6502Emulator\`

\`Simple6502Assembler\` conosce tutti i **151 opcode legali** del MOS 6502 e genera direttamente il file eseguibile \`.prg\` con load address \`$0801\` e stub \`10 SYS 2061\`. Puoi persino **provarlo subito in Python** senza uscire dal terminale:

\`\`\`python
from c64lib.core import Mini6502Emulator, parse_basic_sys_entry

prg_bytes = Simple6502Assembler(builder).assemble_bytes()
print(hex(parse_basic_sys_entry(prg_bytes)))  # 0x80d (rileva anche SYS 2064 / raw)

emu = Mini6502Emulator()
entry_pc = emu.load_prg(prg_bytes)  # Usa parse_basic_sys_entry() internamente!
emu.run(max_instructions=200)

print(f"Avviato da PC={entry_pc}, fermato per: {emu.halt_reason}")
print(f"Risultato in $00C0: \${emu.ram[0x00C0]:02X}")  # $AA!
\`\`\`

## 5. Controllare la qualità del codice: Formatter, Linter e Profiler

Prima di caricare un programma sul C64, puoi ripulirlo e stimarne il costo rispetto al budget PAL **50Hz** (**19.656 cicli per frame** a 0.985 MHz):

\`\`\`python
from c64lib.core import (
    AssemblyAutoFormatter,
    AssemblyLinterOptimizer,
    CPU6502CycleProfiler,
)

asm_pulito = AssemblyAutoFormatter.format_source(builder.to_asm())
righe_ottimizzate, stats = AssemblyLinterOptimizer.analyze_and_optimize(
    asm_pulito.splitlines()
)
print("Statistiche linter:", stats)

profile = CPU6502CycleProfiler.profile_program(builder)
print(CPU6502CycleProfiler.format_profile_report(profile))
\`\`\`

Il linter peephole applica **5 regole automatiche**:
1. \`redundant_loads\`: elimina due \`LDA\` identiche di fila.
2. \`store_to_load\`: rimuove un \`LDA X\` inutile subito dopo \`STA X\`.
3. \`redundant_flags\`: toglie \`CLC\`/\`SEC\`/\`CLD\`/\`SED\`/\`CLI\`/\`SEI\` ripetuti.
4. \`noop_math\`: elimina operazioni che non cambiano nulla (\`ADC #$00\`, \`AND #$FF\`, \`ORA #$00\`, ecc.).
5. \`unreachable_code\`: segnala codice irraggiungibile dopo \`JMP\`, \`RTS\` o \`RTI\`.

Il profiler distingue inoltre il costo reale di ogni modalità di indirizzamento (ad esempio \`LDA #$01\` = 2 cicli contro \`LDA $D020\` = 4 cicli).

## Prova tu!

Cambia \`builder.emit(CPU6502.LDA(5))\` in \`LDA(4)\` e rilancia il codice sopra: vedrai \`emu.ram[0x00C0]\` passare automaticamente da \`$AA\` a \`$55\`.

## Punto di controllo

Sai creare Byte/Word, scrivere logica 6502 strutturata, allegare tabelle dati, compilare un \`.prg\`, ottimizzarlo e verificarlo nell'emulatore. Ora impariamo a parlare con il chip video e il joystick!

-> Prosegui con la [Lezione 2 — Colori e joystick](02-layer1-hardware-driver.md).
`,
  },
  {
    path: 'docs/02-layer1-hardware-driver.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 2: MemoryMap, ZeroPageAllocator, chip VIC-II/SID/CIA e lettura Joystick porta 2.',
    content: `# Lezione 2 — Colori e joystick (Layer 1)

**Obiettivo:** smettere di ricordare indirizzi esadecimali a memoria e iniziare a pilotare davvero lo schermo e il joystick del Commodore 64 usando \`c64lib.hardware\`.

## 1. Cos'è un registro hardware?

Ricorda: sul C64 i chip si comandano scrivendo in celle precise della memoria. Scrivere \`$D020\` a mano in dieci posti diversi rende il codice difficile da leggere. Il Layer 1 dà un **nome chiaro e tipizzato** a ogni registro:

- **\`VIC2\` (\`$D000–$D02E\`)**: posizioni sprite (\`SP0X..SP7Y\`), bit MSB X (\`MSB_X\`), linea raster (\`RASTER\`), abilitazione sprite (\`SPENA\`), puntatore schermo (\`MEMPTR $D018\`), bordo (\`BORDERCOLOR $D020\`), sfondo (\`BGCOLOR0 $D021\`), colori sprite (\`SP0COL..SP7COL\`).
- **\`SID\` (\`$D400–$D418\`)**: le 3 voci audio (frequenza, larghezza impulso, forma d'onda, inviluppo ADSR) e volume master (\`SIGVOL $D418\`).
- **\`CIA1\` (\`$DC00\`)**: **Joystick Porta 2** (\`PRA\`), Porta 1 (\`PRB\`) e controllo interrupt (\`ICR $DC0D\`).
- **\`CIA2\` (\`$DD00\`)**: banco memoria video VIC-II e comunicazione seriale verso il lettore floppy 1541.
- **\`SystemVectors\` e \`Kernal\`**: vettori IRQ \`$0314/$0315\`, routine standard \`$EA31\`, stampa carattere \`CHROUT ($FFD2)\` e lettura tastiera \`GETIN ($FFE4)\`.

## 2. Il tuo primo "Hello Screen" interattivo

Ecco un programma completo che colora bordo e sfondo (blu classico C64 con cornice nera) e poi rimane in attesa nel loop principale:

\`\`\`python
from c64lib.core import CPU6502, AddressingMode, ProgramBuilder, Simple6502Assembler
from c64lib.hardware import VIC2

builder = ProgramBuilder()
builder.emit(CPU6502.SEI())  # Ferma gli interrupt di sistema mentre configuriamo

builder.emit(CPU6502.LDA(0))  # 0 = Nero
builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))

builder.emit(CPU6502.LDA(6))  # 6 = Blu C64
builder.emit(CPU6502.STA(VIC2.BGCOLOR0, AddressingMode.ABSOLUTE))

loop = builder.generate_label("main_loop")
builder.add_label(loop)
builder.emit(CPU6502.JMP(loop.name))

Simple6502Assembler(builder).compile_to_prg("dist/hello.prg")
\`\`\`

> **Consiglio:** questo stesso esempio pronto all'uso si trova in \`examples/01_hello_border.py\`.

## 3. Leggere il Joystick Porta 2 (senza impazzire coi bit)

Sul Commodore 64 i pulsanti del joystick funzionano **al contrario** rispetto a quanto si immagina (*logica attiva bassa*):
- bit \`1\` = tasto **non** premuto
- bit \`0\` = tasto **premuto**

| Azione | Bitmask su \`CIA1.PRA ($DC00)\` |
| :--- | :--- |
| Su | \`$01\` (bit 0) |
| Giù | \`$02\` (bit 1) |
| Sinistra | \`$04\` (bit 2) |
| Destra | \`$08\` (bit 3) |
| **Fire** | \`$10\` (bit 4) |

La classe \`JoystickPort2\` nasconde questa logica e restituisce direttamente una condizione usabile con \`IfBlock\`:

\`\`\`python
from c64lib.core import CPU6502, AddressingMode, IfBlock, ProgramBuilder
from c64lib.hardware import JoystickPort2, VIC2

builder = ProgramBuilder()
joy2 = JoystickPort2(builder)

with IfBlock(builder, joy2.is_fire_pressed()):
    builder.emit(CPU6502.LDA(2))  # Rosso quando premi Fire!
    builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
\`\`\`

Puoi usare lo stesso identico schema con \`joy2.is_up_pressed()\`, \`is_down_pressed()\`, \`is_left_pressed()\` e \`is_right_pressed()\`.

## 4. Variabili sicure in Zero Page con \`ZeroPageAllocator\`

Quando scrivi un gioco vero, avrai bisogno di qualche byte veloce per i tuoi contatori personali (es. timer di invincibilità, livello corrente, velocità boss). **Non scegliere indirizzi a caso** o rischi di sovrascrivere il motore di gioco!

Usa \`ZeroPageAllocator\`: pesca automaticamente dalla fascia sicura \`$00A5–$00F2\` e ti restituisce sempre lo stesso indirizzo se chiedi due volte lo stesso nome:

\`\`\`python
from c64lib.hardware import ZeroPageAllocator

zp = ZeroPageAllocator()
boss_hp = zp.alloc("boss_hp")      # es. Word($00A5)
wave_num = zp.alloc("wave_num")    # es. Word($00A6)
assert zp.alloc("boss_hp") == boss_hp  # Nessun duplicato!
\`\`\`

## Punto di controllo

Adesso sai cambiare colori ai registri VIC-II, reagire al joystick porta 2 e creare variabili in Zero Page senza collisioni. Nella prossima lezione faremo *muovere e suonare* il C64 a 50 fotogrammi al secondo!

-> Prosegui con la [Lezione 3 — Grafica fluida, musica ed effetti](03-layer2-subsystems-video-audio.md).
`,
  },
  {
    path: 'docs/03-layer2-subsystems-video-audio.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 3: Double Buffer, Fine Scrolling, Color RAM, SFX, Tracker SID multi-nota e Raster IRQ.',
    content: `# Lezione 3 — Grafica fluida, musica ed effetti (Layer 2)

**Obiettivo:** dare al tuo gioco l'aspetto e il suono di un vero titolo arcade anni '80 a 50 FPS usando \`c64lib.subsystems\`.

## 1. Evitare lo sfarfallio: \`DoubleBufferManager\`

Se cancelli e ridisegni lo schermo mentre il pennello elettronico della TV lo sta leggendo, vedrai uno sfarfallio fastidioso. Il rimedio classico è il **Double Buffering**:
- **Buffer A** vive in \`$0400\` (nibble \`$10\` su \`$D018\`).
- **Buffer B** vive in \`$2000\` (nibble \`$80\` su \`$D018\`, ben lontano dal tuo codice in \`$0801\`).

Disegni sul buffer nascosto, poi con un solo cambio di bit li scambi istantaneamente:

\`\`\`python
from c64lib.subsystems import DoubleBufferManager

db = DoubleBufferManager(builder, active_buffer_zp=0xF7)
db.init_double_buffer(default_charset_nibble=0x04)
# ... aggiorna la Screen RAM nascosta ...
db.swap_buffers(default_charset_nibble=0x04)
\`\`\`

## 2. Scorrimento fluido pixel per pixel: \`SmoothFineScrollingManager\`

Lo schermo testo del C64 è fatto di celle 8×8. Se sposti una mappa cella per cella, l'animazione scatta. Il VIC-II offre due registri segreti — i 3 bit bassi (0–7 px) di \`$D011\` (verticale) e \`$D016\` (orizzontale) — per far scorrere l'intero schermo **di un singolo pixel alla volta**:

\`\`\`python
from c64lib.subsystems import SmoothFineScrollingManager

scroll = SmoothFineScrollingManager(builder)
scroll.init_scrolling()
scroll.scroll_right()          # oppure scroll_left(), scroll_up(), scroll_down()
scroll.update_vic_registers()  # preserva gli altri bit con AND #$F8
\`\`\`

## 3. Cambiare atmosfera con \`ColorRAMAnimationManager\`

La Color RAM (\`$D800–$DBE7\`, 1.000 byte) decide il colore di ogni singola cella di schermo. Con \`ColorRAMAnimationManager\` puoi cambiare istantaneamente bioma (foresta verde, ghiaccio ciano, lava rossa) o far pulsare gli elementi del fondale:

\`\`\`python
from c64lib.subsystems import ColorRAMAnimationManager

colors = ColorRAMAnimationManager(builder)
colors.init_color_anim()
colors.apply_biome_color_ram(0x05)  # 5 = Verde foresta
colors.update_palette_cycle()       # Aggiorna il ciclo colore a 50Hz
\`\`\`

## 4. Effetti sonori e musica chiptune con il chip SID

Il chip SID è la vera star del Commodore 64. Con \`c64lib\` hai due strumenti complementari:

### a) Effetti sonori immediati (\`SFXEnvelopeEngine\`)

\`\`\`python
from c64lib.subsystems import SFXEnvelopeEngine, SIDMaster, SIDVoice, Waveform

sid = SIDMaster(builder)
sid.set_volume(15)  # Volume massimo (0..15)

sfx = SFXEnvelopeEngine(builder)
sfx.trigger_laser_sfx()      # Effetto sparo laser sulla voce 1
sfx.trigger_explosion_sfx()  # Effetto esplosione con rumore

# Oppure controlla tu una voce singola
voce1 = SIDVoice(builder, 1)
voce1.set_adsr(attack=0, decay=9, sustain=0, release=4)
voce1.play_note(0x1C32, Waveform.PULSE)
\`\`\`

### b) Musica in sottofondo a 50Hz (\`SIDChiptuneTracker\`)

Perché la musica continui a suonare con tempo perfetto **anche mentre il gioco fa calcoli pesanti**, la eseguiamo in un **Raster Interrupt (IRQ)** alla linea 242 dello schermo.

\`SIDChiptuneTracker\` trasforma semplici stringhe di note in **tabelle byte reali (\`DataBytes\`)** che scorrono automaticamente frame dopo frame (sincronizzate sul minimo comune multiplo delle lunghezze delle tracce, fino a 64 step):

\`\`\`python
from c64lib.subsystems import RasterInterruptManager, SIDChiptuneTracker

irq_mgr = RasterInterruptManager(builder)
tracker = SIDChiptuneTracker(builder, irq_mgr)

tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")  # Melodia (Voce 2)
tracker.load_track(3, "C-2:8 G-2:8")              # Basso (Voce 3)
tracker.init_chiptune()
tracker.create_frame_irq_player(line=242)
\`\`\`

> **Scorciatoia visuale:** in **SID Studio** puoi comporre pattern a 3 voci, testarli dal vivo con WebAudio e gli 8 preset SFX, ed esportare direttamente il codice Python \`SIDChiptuneTracker\` o le tabelle ACME \`music_player.asm\` ([Guida 09](09-studio-ide-e-github.md)).

## 5. Vedere "a occhio nudo" quanta CPU consuma il tuo codice

I programmatori C64 usano da quarant'anni un trucco geniale: cambiano il colore del bordo prima e dopo una routine pesante. Più è alta la fascia colorata sullo schermo, più cicli ha consumato quel pezzo di codice:

\`\`\`python
from c64lib.subsystems import RasterCycleProfiler

RasterCycleProfiler.emit_profile_start(builder, color_code=2)  # Rosso: inizio misura
# ... qui metti la routine di IA o collisioni ...
RasterCycleProfiler.emit_profile_end(builder, reset_color=0)   # Nero: fine misura
\`\`\`

> **Consiglio:** prova l'esempio completo \`examples/02_raster_audio.py\` per sentire subito musica + effetti sincronizzati sul raster.

## Punto di controllo

Sai come ottenere uno schermo senza sfarfallio, far scorrere il fondale al pixel, generare effetti laser/esplosioni e suonare musica chiptune dentro un Raster IRQ. Ora vediamo come importare **grafica, livelli e creare dischi/cartucce**!

-> Prosegui con la [Lezione 4 — Asset, livelli, floppy e cartucce](04-layer3-storage-toolchain.md).
`,
  },
  {
    path: 'docs/04-layer3-storage-toolchain.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 4: importatori sprite/charset PNG/JSON, RLE, TilemapLevelImporter, Tiled, .d64 e .crt.',
    content: `# Lezione 4 — Asset, livelli, floppy e cartucce (Layer 3)

**Obiettivo:** importare grafica e mappe create fuori da Python, comprimerle per farle stare nella preziosa RAM del C64 e impacchettare il gioco in un floppy \`.d64\` o una cartuccia ROM \`.crt\`.

## 1. Importare sprite 24×21 e charset 8×8 da PNG o JSON

Sul C64 ogni sprite hardware è una griglia di **24×21 pixel** salvata in **64 byte** (63 byte di grafica + 1 byte di allineamento), mentre ogni carattere di un font è una griglia **8×8** salvata in **8 byte**.

\`c64lib\` include importatori **in Python puro** (non serve installare Pillow): accettano file **JSON** (ottimi per disegnare in ASCII art o da tool web) oppure **PNG 8-bit non-interlacciati**, sia in modalità *hi-res* che *multicolor*:

\`\`\`python
from c64lib.storage import CharsetAssetImporter, SpriteAssetImporter

# Esempio 1: navicella 24x21 da JSON ASCII ('#' = pixel acceso, '.' = spento)
nave_json = {
    "multicolor": False,
    "pixels": [
        "...........##...........",
        "..........####..........",
        ".........######.........",
        "........###..###........",
    ] + ["........########........"] * 17,
}
sprite_bytes = SpriteAssetImporter.from_json(nave_json)  # esattamente 64 byte!

# Esempio 2: importazione diretta da file PNG
# sprite_bytes = SpriteAssetImporter.from_png("assets/nave.png", multicolor=False)
# charset_bytes = CharsetAssetImporter.from_png("assets/font.png", multicolor=False)

# Inserisce la grafica direttamente dentro il programma compilato
SpriteAssetImporter.emit_sprite_data_block(builder, "spr_nave", sprite_bytes)
\`\`\`

Per convertire colori RGB qualsiasi nei 16 colori ufficiali del C64 sono disponibili anche \`C64_PALETTE\` e \`rgb_to_c64_color(r, g, b)\`. Nel browser, **SpritePad** e **CharPad** offrono inoltre il pulsante **Importa PNG** (\`pngToC64.ts\`) con quantizzazione automatica sulla palette VIC-II Pepto ([Guida 09](09-studio-ide-e-github.md)).

## 2. Risparmiare spazio con la compressione RLE

Una schermata intera pesa **1.000 byte**; 10 livelli occupano già un sesto dell'intera RAM! Con la compressione **RLE** (marcatore \`$FE\`), lunghe sequenze di tile uguali (cielo, pareti, spazio vuoto) si riducono drasticamente:

\`\`\`python
from c64lib.storage import RLERunLengthEncoder

livello_raw = bytes([0x20] * 600 + [0x01] * 400)
livello_rle = RLERunLengthEncoder.compress(livello_raw)
print(RLERunLengthEncoder.get_compression_stats(livello_raw, livello_rle))

# Verifica di ritorno esatto byte per byte
assert RLERunLengthEncoder.decompress(livello_rle, expected_length=1000) == livello_raw
\`\`\`

## 3. Caricare livelli \`.MAP\` e \`.RLE\` in Screen RAM (\`TilemapLevelImporter\`)

\`TilemapLevelImporter\` unisce \`FastloaderManager\` e \`RLEDecompressor6502\` in due righe di codice: riconosce automaticamente dall'estensione se il livello è grezzo (\`.MAP\`) oppure compresso (\`.RLE\`):

\`\`\`python
from c64lib.storage import FastloaderManager, TilemapLevelImporter

fastloader = FastloaderManager(builder)
fastloader.install_fastloader()

level_imp = TilemapLevelImporter(builder, fastloader, screen_ram_base=0x0400)
level_imp.emit_level_load_routine("LEVEL1.RLE")  # carica in $C500 e decomprime in $0400
level_imp.emit_fill_color_ram(color=5)           # colora il livello in verde
\`\`\`

Per leggere da Python un file livello sul disco puoi usare \`TilemapLevelImporter.load_level_bytes("livello1.rle")\`, che restituisce sempre **1.000 byte** pronti per la Screen RAM.

## 4. Mappe giganti da Tiled (128×128 in chunk da 1 KB)

Se vuoi creare un mondo enorme con l'editor gratuito **Tiled**, \`TiledLargeMapChunker\` lo taglia in 16 settori da 32×32 (\`MAP_C0_0.BIN\` … \`MAP_C3_3.BIN\`) più un file \`INDEX.DAT\`:

\`\`\`python
from c64lib.storage import TiledLargeMapChunker

chunker = TiledLargeMapChunker(chunk_width=32, chunk_height=32)
chunks, index_dat = chunker.chunk_large_tiled_json(chunker.generate_sample_128x128_json())
print(f"Generati {len(chunks)} chunk, indice di {len(index_dat)} byte")
\`\`\`

> **Consiglio:** esegui \`examples/03_rle_d64_export.py\` per vedere un'intera mappa 128×128 compressa (risparmio ~58%) e salvata su un vero disco floppy \`.d64\`.

## 5. Esportare in 7 formati (inclusi Floppy \`.d64\` e Cartuccia \`.crt\`)

Con un'unica chiamata a \`ModularAssemblerEngine.export_all()\`, \`c64lib\` genera contemporaneamente:
- **\`internal\`**: file \`.asm\` nativo e binario \`.prg\`.
- **\`acme\`**, **\`kick\`**, **\`tmp\`**, **\`ca65\`**: sorgenti pronti per i cross-assembler più famosi della scena C64.
- **\`crt\`**: cartuccia ROM da 8 KB già rilocata all'indirizzo **\`$8009\`** con firma \`CBM80\`.
- **\`d64\`**: immagine floppy Commodore 1541 da **174.848 byte** (35 tracce, BAM e directory concatenata multi-settore fino a 144 file!).

\`\`\`python
from c64lib.storage import ModularAssemblerEngine

engine = ModularAssemblerEngine(builder)
outputs = engine.export_all(base_name="star_runner", prg_filename="star_runner.prg", output_dir="dist")
print(outputs)
\`\`\`

## Punto di controllo

Sai preparare grafica PNG/JSON, comprimere mappe, caricarle da disco e distribuire il gioco su floppy o cartuccia. È arrivato il momento più divertente: **assemblare il gioco completo!**

-> Prosegui con la [Lezione 5 — Il gioco completo: Star Runner 64](05-layer4-gameplay-engine.md).
`,
  },
  {
    path: 'docs/05-layer4-gameplay-engine.md',
    language: 'markdown',
    group: 'docs',
    description: 'Lezione 5: tutorial completo per costruire Star Runner 64 usando tutti i 5 layer e C64Game.',
    content: `# Lezione 5 — Costruire il gioco completo: Star Runner 64 (Layer 4)

**Obiettivo:** unire **tutto** ciò che hai imparato nelle Lezioni 0–4 per creare un piccolo gioco arcade completo chiamato **Star Runner 64**, con schermata titolo, musica SID, giocatore, 24 nemici via Sprite Multiplexer, proiettili, collisioni 2D, oggetti cura, punteggio BCD, schermata Game Over e inserimento del nome in classifica con il joystick!

## 1. La ricetta di un gioco arcade con \`C64Game\`

Ogni gioco basato su \`c64lib.engine\` segue sempre lo stesso schema pulito:

1. **Setup hardware**: colori, audio SID, fastloader, musica nel Raster IRQ.
2. **Inizializzazione oggetti**: stati di gioco, vite, punteggio, sprite giocatore, multiplexer nemici, pool proiettili e pickup.
3. **Loop principale (\`with game.main_loop():\`)**: gestito come una macchina a stati:
   - \`STATE_TITLE (0)\`: mostra il titolo e aspetta **Fire**.
   - \`STATE_PLAYING (1)\`: aggiorna IA nemici, proiettili, collisioni proiettile-nemico, collisioni tile 2D e pickup.
   - \`STATE_GAMEOVER (2)\`: mostra la classifica e aspetta **Fire** per passare al Name Entry.
   - \`STATE_NAME_ENTRY (3)\`: il giocatore sceglie 3 lettere (\`A–Z\`) con **Su/Giù/Sinistra/Destra** e conferma con **Fire**.
4. **Esportazione multi-target**: genera \`.prg\`, \`.crt\`, \`.d64\` e sorgenti assembly.

## 2. Come funzionano i blocchi principali di \`c64lib.engine\`

- **\`SpriteMultiplexerManager(builder, max_sprites=24)\`**: il VIC-II può mostrare solo 8 sprite alla volta sulla stessa riga. Il multiplexer ordina **5 tabelle sincronizzate** (Y, X, MSB X in \`$C1A0\`, pointer, colore) e ri-assegna i registri hardware (compreso \`$D010\` per X > 255) durante lo split Raster IRQ!
- **\`EnemyAIManager\`**: calcola la distanza Manhattan 2D (\`|dx| + |dy|\`) tra ogni nemico e il giocatore per passare da \`PATROL\` a \`CHASE\`.
- **\`BulletPoolManager\`**: gestisce 16 proiettili in \`$C200–$C23F\`. \`check_bullet_enemy_collisions()\` controlla ogni proiettile contro i nemici: quando colpisce, disattiva entrambi, somma **+0x25** al punteggio BCD e attiva l'esplosione SID.
- **\`TileCollisionDetector\` e \`SpriteToTileCollisionMatrix\`**: calcolano l'indirizzo esatto \`screen_base + row * 40 + col\` in 16 bit su \`$A1/$A2\` e leggono la vera cella 2D con \`LDA ($A1),Y\`.
- **\`ItemPickupEngine\`**: controlla i collezionabili in \`$C300–$C33F\`; i pickup \`ItemType.HEALTH\` ripristinano una vita (fino a un massimo di 4) e ridisegnano il cuore sullo schermo, gli altri assegnano punti bonus BCD.
- **\`HighScoreTable\` e \`HighScoreNameEntryScreen\`**: mostrano i 5 record su 5 righe separate convertendo lettere in ScreenCode e cifre BCD in testo leggibile (\`ORA #$30\`).

## 3. Codice completo di Star Runner 64

Salva questo script come \`star_runner.py\` ed eseguilo con \`python star_runner.py\`: genera subito **\`dist/star_runner.prg\`**, **\`dist/star_runner.crt\`** e **\`dist/star_runner.d64\`**!

\`\`\`python
from c64lib import (
    BoundedScoreManager,
    BulletPoolManager,
    C64Game,
    CPU6502CycleProfiler,
    ColorRAMAnimationManager,
    DoubleBufferManager,
    EnemyAIManager,
    FastloaderManager,
    GameStateManager,
    HighScoreNameEntryScreen,
    HighScoreSaveManager,
    HighScoreTable,
    IfBlock,
    ItemPickupEngine,
    JoystickPort2,
    LivesManager,
    ModularAssemblerEngine,
    RasterCycleProfiler,
    RasterInterruptManager,
    SFXEnvelopeEngine,
    SIDChiptuneTracker,
    SIDMaster,
    SmoothFineScrollingManager,
    Sprite,
    SpriteDataImporter,
    SpriteMultiplexerManager,
    SpriteToTileCollisionMatrix,
    TileCollisionDetector,
    TilemapLevelImporter,
    VIC2,
)

# 1. Crea il gioco e imposta i colori iniziali
game = C64Game("StarRunner64")
game.disable_interrupts()
game.border_color = 0
game.background_color = 6

# 2. Configura video, audio, IRQ musicale e fastloader
db = DoubleBufferManager(game.builder)
db.init_double_buffer()
scroll = SmoothFineScrollingManager(game.builder)
scroll.init_scrolling()
biomes = ColorRAMAnimationManager(game.builder)
biomes.init_color_anim()

sid = SIDMaster(game.builder)
sid.set_volume(15)
sfx = SFXEnvelopeEngine(game.builder)

irq_mgr = RasterInterruptManager(game.builder)
tracker = SIDChiptuneTracker(game.builder, irq_mgr)
tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")
tracker.load_track(3, "C-2:8 G-2:8")
tracker.init_chiptune()
tracker.create_frame_irq_player(line=242)

fastloader = FastloaderManager(game.builder)
fastloader.install_fastloader()
level_imp = TilemapLevelImporter(game.builder, fastloader)
level_imp.emit_level_load_routine("LEVEL1.RLE")

# 3. Stati di gioco, HUD, High Score, sprite giocatore e nemici
state = GameStateManager(game.builder)
state.set_state(GameStateManager.STATE_TITLE)
state.draw_text("STAR RUNNER 64", screen_offset=40 * 8 + 13, color=1)
state.draw_text("PRESS FIRE", screen_offset=40 * 12 + 15, color=7)

score_mgr = BoundedScoreManager(game.builder)
score_mgr.init_score()
lives_mgr = LivesManager(game.builder)
lives_mgr.init_lives(3)

joy2 = JoystickPort2(game.builder)
hs_save = HighScoreSaveManager(game.builder, fastloader)
hs_save.load_high_scores("HIGHSCORE.DAT")
hs_table = HighScoreTable(game.builder)
name_entry = HighScoreNameEntryScreen(game.builder, joy2)

player = Sprite(game.builder, 0)
player.enable()
player.set_position(160, 180)
player.set_color(1)
SpriteDataImporter.set_sprite_pointer(game.builder, 0, 13)

mplex = SpriteMultiplexerManager(game.builder, max_sprites=24)
mplex.init_multiplexer()
ai = EnemyAIManager(game.builder, mplex)
bullets = BulletPoolManager(game.builder)
bullets.init_bullet_pool()
items = ItemPickupEngine(game.builder)
tile_det = TileCollisionDetector(game.builder)
matrix = SpriteToTileCollisionMatrix(game.builder, mplex)

# 4. Loop principale a stati
with game.main_loop():
    RasterCycleProfiler.emit_profile_start(game.builder, color_code=2)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_TITLE)):
        with IfBlock(game.builder, joy2.is_fire_pressed()):
            sfx.trigger_laser_sfx()
            state.set_state(GameStateManager.STATE_PLAYING)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_PLAYING)):
        scroll.scroll_left()
        scroll.update_vic_registers()
        mplex.emit_sort_routine()
        ai.emit_ai_update_routine(VIC2.SP0X, VIC2.SP0Y)
        bullets.update_bullets()
        bullets.check_bullet_enemy_collisions(mplex, score_mgr, sfx)
        items.check_player_item_pickups(VIC2.SP0X, VIC2.SP0Y, score_mgr, lives_mgr)
        for lbl in tile_det.check_player_tile_collision(VIC2.SP0X, VIC2.SP0Y):
            game.builder.add_label(lbl)
        matrix.emit_matrix_collision_check()

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_GAMEOVER)):
        hs_table.render_table()
        with IfBlock(game.builder, joy2.is_fire_pressed()):
            name_entry.init_entry_screen()
            state.set_state(GameStateManager.STATE_NAME_ENTRY)

    with IfBlock(game.builder, state.check_state(GameStateManager.STATE_NAME_ENTRY)):
        name_entry.update_entry_controls(state)

    RasterCycleProfiler.emit_profile_end(game.builder, reset_color=0)

# 5. Stima budget CPU PAL ed esportazione multi-target
profile = CPU6502CycleProfiler.profile_program(game.builder)
print(CPU6502CycleProfiler.format_profile_report(profile))

assembler = ModularAssemblerEngine(game.builder)
assembler.export_all(
    base_name="star_runner",
    prg_filename="star_runner.prg",
    output_dir="dist",
)
print("Gioco esportato in dist/star_runner.{prg,crt,d64}")
\`\`\`

## 4. Idee per personalizzare subito il tuo gioco

Una volta avviato su VICE (\`x64sc -autostart dist/star_runner.prg\`), prova queste modifiche incrementali:
- Cambia la melodia del tracker usando altre note (\`A-4:4\`, \`F-4:4\`, \`REST:4\`).
- Importa la tua navicella disegnata in JSON o PNG con \`SpriteAssetImporter\` e sostituisci lo sprite pointer 13.
- Riduci \`max_sprites\` da 24 a 12 per osservare come scende il numero di cicli nel report PAL.
- Usa \`ZeroPageAllocator\` per aggiungere un contatore personalizzato di bonus o livello.

## Complimenti!

Hai completato l'intero percorso da zero fino a un vero eseguibile Commodore 64 multipiattaforma. Puoi testare subito \`star_runner.py\` nell'**IDE Python → Esegui nel Monitor 6502**, ispezionarlo da Python con \`GameAPI\` (\`tests/test_game_api_and_engine.py\`) o esplorare gli **8 giochi ACME** già inclusi in \`games/\`. Per continuare consulta:
- [Appendice A — Riferimento rapido API](06-api-reference.md)
- [Appendice B — Test, emulatore e coverage](07-build-ci-e-coverage.md)
- [Appendice C — Workflow con Docker](08-docker-workflow.md)
- [Appendice D — Studio IDE, PNG & Gestione GitHub](09-studio-ide-e-github.md)
`,
  },
  {
    path: 'docs/06-api-reference.md',
    language: 'markdown',
    group: 'docs',
    description: 'Appendice A: dizionario rapido di tutte le classi Python di c64lib, dei 21 moduli ACME e di Studio.',
    content: `# Appendice A — Riferimento rapido API (\`C64GameEngine\` / \`c64lib\`)

Tieni questa scheda aperta mentre programmi per ritrovare subito i nomi delle classi Python, dei moduli Assembly ACME e dei moduli di Studio.

## Layer 0 — \`c64lib.core\`

| Classe / Enum | Ruolo |
| :--- | :--- |
| \`Byte(value)\` | Intero 8-bit immutabile (\`0–255\`) con \`bit_set\`, \`bit_clear\`, \`bit_toggle\`, \`to_hex\` |
| \`Word(value)\` | Intero 16-bit Little-Endian (\`0–65535\`) con \`lsb\`, \`msb\`, \`to_bytes_le\` |
| \`AddressingMode\` | Enum delle 12 modalità di indirizzamento MOS 6502 |
| \`Instruction\` | Singola istruzione assembly formattabile con \`to_asm()\` |
| \`CPU6502\` | Factory statica per le istruzioni (\`LDA\`, \`STA\`, \`JSR\`, \`RTS\`, \`emit(...)\`, ecc.) |
| \`Label\`, \`DataBytes\`, \`CodeBlock\`, \`ProgramBuilder\` | Costruzione AST, tabelle dati byte e subroutine |
| \`Condition\`, \`BranchHelper\`, \`IfBlock\` | Controllo di flusso strutturato con \`with\` e trampoline \`JMP\` automatici |
| \`BasicStub\` | Genera load address \`$0801\` + stub di avvio \`10 SYS 2061\` (12 byte esatti) |
| \`parse_basic_sys_entry(prg)\` | Rileva dinamicamente l'entry point da qualsiasi PRG (\`SYS 2061\` → \`$080D\`, \`SYS 2064\` → \`$0810\`, raw) |
| \`Simple6502Assembler\` | Assemblatore 2-pass con **151 opcode legali** e supporto \`DataBytes\` |
| \`AssemblyAutoFormatter\` | Formattazione colonne del sorgente assembly |
| \`AssemblyLinterOptimizer\` | Linter peephole a 5 regole (\`redundant_loads\`, \`store_to_load\`, \`redundant_flags\`, \`noop_math\`, \`unreachable_code\`) |
| \`CPU6502CycleProfiler\` | Stima cicli per modalità di indirizzamento (\`MODE_CYCLES_MAP\`) e % budget PAL 50Hz |
| \`Mini6502Emulator\` | Emulatore MOS 6502 in Python puro per smoke/E2E test reali sui file \`.prg\` |

## Layer 1 — \`c64lib.hardware\`

- \`MemoryMap\`, \`ZeroPageAllocator\`, \`SystemVectors\`, \`Kernal\`, \`VIC2\`, \`SID\`, \`CIA1\`, \`CIA2\`, \`JoystickPort2\`.

## Layer 2 — \`c64lib.subsystems\`

- \`DoubleBufferManager\`, \`SmoothFineScrollingManager\`, \`ColorRAMAnimationManager\`, \`SIDChiptuneTracker\`, \`SFXEnvelopeEngine\`, \`RasterInterruptManager\`, \`RasterCycleProfiler\`.

## Layer 3 — \`c64lib.storage\`

- \`RLERunLengthEncoder\`, \`RLEDecompressor6502\`, \`TileType\`, \`TiledMapConverter\`, \`TiledLargeMapChunker\`, \`MultiLevelMapStreamer\`, \`FastloaderManager\`, \`D64DiskImageExporter\`, \`HighScoreSaveManager\`, \`SpriteAssetImporter\`, \`CharsetAssetImporter\`, \`TilemapLevelImporter\`, \`ModularAssemblerEngine\` (7 adapter).

## Layer 4 — \`c64lib.engine\`

- \`GameStateManager\`, \`BoundedScoreManager\`, \`LivesManager\`, \`Sprite\`, \`SpriteMultiplexerManager\`, \`TileCollisionDetector\`, \`EnemyAIManager\`, \`BulletPoolManager\`, \`ItemPickupEngine\`, \`HighScoreTable\`, \`C64Game\`, \`GameAPI\`.

## Engine Assembly ACME (\`engine/\`) & Giochi (\`games/\`)

- **21 moduli ACME definiti in \`engine/modules.tsv\`** (25 file totali con \`engine.asm\`, \`engine_deps.inc\`, \`c64hw.inc\`, \`modules.tsv\`): \`boot.asm\`, \`vic_driver.asm\`, \`sid_driver.asm\`, \`sprite_mgr.asm\` (alias \`spr_*\`), \`input.asm\`, \`text.asm\`, \`math.asm\`, \`irq.asm\` (\`$036E–$0371\`), \`sprite_mux.asm\`, \`tilemap.asm\`, \`collision.asm\`, \`music_player.asm\`, \`raster_lanes.asm\`, \`tile_collision_ext.asm\`, \`object_pool.asm\`, \`platformer_physics.asm\`, \`platformer_player.asm\`, \`grid_utils.asm\`, \`macros.inc\`, \`engine_api.inc\`, \`c64assert.inc\`.
- **8 giochi completi (\`games/\`)**: \`asteroids\`, \`caverne\`, \`donkey-kong\`, \`f1\`, \`frog\`, \`hello\`, \`pipe-mania\`, \`space-invaders\`.

## Moduli Web Studio (\`src/lib/\`, \`src/data/\`)

- \`toolRegistry.ts\` (13 strumenti), \`hybridPythonRunner.ts\` + \`c64libPyBundle.ts\` + \`public/pyodide-worker.mjs\`, \`acmeAssembler.ts\`, \`c64Emulator.ts\`, \`sidAudio.ts\`, \`blocklyCatalog.ts\`, \`pngToC64.ts\`, \`projectArchive.ts\`.
`,
  },
  {
    path: 'docs/07-build-ci-e-coverage.md',
    language: 'markdown',
    group: 'docs',
    description: 'Appendice B: suite unificata 32 test Python + 16 test TypeScript/parità e CI GitHub Actions.',
    content: `# Appendice B — Test, emulatore, CI e coverage

\`\`\`bash
# 32 test Python su 7 file (layer 0–4, E2E 6502 e GameAPI su engine ACME)
pytest -v --cov=c64lib --cov-report=term-missing

# 16 test TypeScript su 4 file in tests/ts/ (8 giochi ACME, parità Python<->TS, SID, Blockly, Pyodide, PNG, Archivio)
npm run test:ts

# Verifica rapida sola parità ACME <-> runtime TypeScript
npm run verify:acme-parity

# Verifica statica TypeScript e build produzione Vite
npm run lint && npm run build

# Rigenera engine_deps.inc e doc moduli dopo modifiche a engine/modules.tsv
./tools/gen_deps.sh && ./tools/gen_docs.sh
\`\`\`

La pipeline \`.github/workflows/ci.yml\` esegue in automatico **\`python-and-e2e\`**, **\`studio-web-and-parity\`** e **\`docker\`** ad ogni push su \`main\`.
`,
  },
  {
    path: 'docs/08-docker-workflow.md',
    language: 'markdown',
    group: 'docs',
    description: 'Appendice C: guida al workflow Docker (Python, toolchain ACME/CC65, Studio Nginx + Pyodide, VICE/noVNC).',
    content: `# Appendice C — Lavorare senza installare nulla con Docker

\`\`\`bash
docker compose run --rm build                # Compila PRG, CRT, D64 in ./dist
docker compose run --rm test                 # Esegue i 32 test Python (incluso engine/ e games/)
docker compose run --rm lint                 # Controllo stile ruff
docker compose --profile tools run --rm shell
docker compose --profile web up --build web  # Studio offline (Nginx + Pyodide) su :8080
\`\`\`

Usa \`make build\`, \`make test\`, \`make e2e\`, \`make lint\`, \`make shell\`, \`make web\`, \`make vice\`, \`make clean\`.
`,
  },
  {
    path: 'docs/09-studio-ide-e-github.md',
    language: 'markdown',
    group: 'docs',
    description: 'Appendice D: guida a Studio IDE (Pyodide/Server), Monitor 6502, Import PNG, .c64studio.json e gestione repo GitHub.',
    content: `# Guida 09 — Studio IDE, Asset PNG, Archivio Progetto & Gestione GitHub

## 1. Modalità ibrida Python (\`Auto / Server / Pyodide\`)

- **Auto (Ibrido)**: usa \`/api/compile\` quando il server locale è attivo e passa automaticamente a **Pyodide WebAssembly** negli hosting statici (es. GitHub Pages).
- **Server / Pyodide Browser**: selezionabili direttamente dalla barra dell'IDE (29 file \`src/c64lib/**/*.py\`).

## 2. Import PNG & Archivio \`.c64studio.json\`

- **SpritePad & CharPad → Importa PNG**: converte immagini PNG sulla palette VIC-II Pepto in sprite \`24×21\` / \`12×21\` o glifi \`8×8\`.
- **Panoramica → Salva \`.c64studio.json\` / Importa Progetto**: salva e ripristina l'intero stato grafico e gli script personalizzati in un unico file portabile.

## 3. Gestione del repository GitHub (\`alby69/C64GameEngine\`)

1. **Un solo monorepo ufficiale**: \`alby69/C64GameEngine\` contiene \`src/c64lib/\`, \`engine/\`, \`games/\`, Studio Web, Docker e CI unificata.
2. **Regola \`.gitignore\`**: escludere solo i binari compilati (\`dist/\`, \`build/\`, \`*.prg\`, \`*.d64\`, \`*.crt\`), mai \`*.asm\`, così \`engine/*.asm\` e \`games/*/*.asm\` restano tracciati.
3. **Aggiornamento da ZIP esportato**: clona \`https://github.com/alby69/C64GameEngine.git\`, estrai i file aggiornati dello ZIP e fai commit/push su \`main\`.
`,
  },
  {
    path: 'docs/adr/0001-hybrid-execution-and-merge.md',
    language: 'markdown',
    group: 'docs',
    description: 'ADR 0001: decisioni architetturali del merge tra c64lib e alby69/C64GameEngine.',
    content: `# ADR 0001 — Architettura unificata C64GameEngine ed esecuzione ibrida

- **Stato:** Completato (Fasi A–E implementate)
- **Data:** 2026-12-31

Unifica \`c64lib\` (Python 5 layer + asset/storage toolchain) con \`alby69/C64GameEngine\` (**21 moduli ACME** in \`engine/modules.tsv\`, 8 giochi, Monitor 6502, SID Studio, Blockly, Pyodide WASM offline, PNG converter, archivio \`.c64studio.json\`, integrità sorgenti \`*.asm\` e CI unificata) in un solo monorepo \`alby69/C64GameEngine\`.
`,
  },
];
