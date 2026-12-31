# Pipe Mania C64 (GIOCO C64)

Un clone ispirato al classico *Pipe Mania* sviluppato in **Assembly 6502** per Commodore 64, integrato nell'ecosistema **C64GameEngine**.

## 🎮 Concetto di Gioco

- **Obiettivo**: L'acqua entra da una sorgente (`S`), scorre automaticamente nei tubi e deve raggiungere l'uscita (`E`) senza bloccarsi o perdere.
- **Meccaniche**: Il giocatore muove un cursore e preme fuoco per ruotare i tubi sul tabellone, guadagnando tempo e creando un percorso valido.

---

## 📂 Struttura della Cartella (`games/pipe-mania/`)

```text
games/pipe-mania/
├── project.json      # Manifest Lego v2 del gioco
├── pipe_config.inc   # Costanti, dimensioni mappa (10x10), tipi di tubi ed enumerazioni direzioni
├── pipe_main.asm     # Codice sorgente principale in Assembly 6502 (ACME compatible)
└── README.md         # Documentazione completa del progetto
```

---

## 🛠 Tecnologie e Specifiche

- **CPU**: MOS 6510 (compatibile 6502)
- **Linguaggio**: Assembly 6502
- **Assembler**: ACME / C64GameEngine Assembler integrato
- **Video**: Character Mode (VIC-II) con griglia logica 10×10
- **Audio**: SID chip ($D400) per effetti sonori (blip, acqua, errori)

---

## 🧠 Memory Map di Riferimento

| Indirizzo | Uso | Note |
|---|---|---|
| `$0020 – $007F` | Zero Page Gioco | Coordinate cursor_x, cursor_y, water_x, water_y, water_dir |
| `$0400 – $07E7` | Screen RAM | Mappa di gioco 40x25 (visualizzazione 10x10) |
| `$0801 – $080C` | BASIC Loader | Trampolino SYS 2064 |
| `$0810` | Entry Point | Inizio codice `pipe_main.asm` |
| `$D000 – $D02E` | Registri VIC-II | Controllo schermo, raster, colori |
| `$D400 – $D41C` | Registri SID | Schedulazione audio ed effetti sonori |

---

## 🚀 Come Compilare ed Eseguire

Puoi compilare ed eseguire questo gioco direttamente all'interno dello studio **C64GameEngine** (selezionandolo dalla galleria o importando il manifest `project.json`), oppure tramite la toolchain ACME:

```bash
acme -f cbm -o pipe.prg games/pipe-mania/pipe_main.asm
x64sc pipe.prg
```
