# Lezione 2 — Colori e joystick (Layer 1)

**Obiettivo:** smettere di ricordare indirizzi esadecimali a memoria e iniziare a pilotare davvero lo schermo e il joystick del Commodore 64 usando `c64lib.hardware`.

## 1. Cos'è un registro hardware?

Ricorda: sul C64 i chip si comandano scrivendo in celle precise della memoria. Scrivere `$D020` a mano in dieci posti diversi rende il codice difficile da leggere. Il Layer 1 dà un **nome chiaro e tipizzato** a ogni registro:

- **`VIC2` (`$D000–$D02E`)**: posizioni sprite (`SP0X..SP7Y`), bit MSB X (`MSB_X`), linea raster (`RASTER`), abilitazione sprite (`SPENA`), puntatore schermo (`MEMPTR $D018`), bordo (`BORDERCOLOR $D020`), sfondo (`BGCOLOR0 $D021`), colori sprite (`SP0COL..SP7COL`).
- **`SID` (`$D400–$D418`)**: le 3 voci audio (frequenza, larghezza impulso, forma d'onda, inviluppo ADSR) e volume master (`SIGVOL $D418`).
- **`CIA1` (`$DC00`)**: **Joystick Porta 2** (`PRA`), Porta 1 (`PRB`) e controllo interrupt (`ICR $DC0D`).
- **`CIA2` (`$DD00`)**: banco memoria video VIC-II e comunicazione seriale verso il lettore floppy 1541.
- **`SystemVectors` e `Kernal`**: vettori IRQ `$0314/$0315`, routine standard `$EA31`, stampa carattere `CHROUT ($FFD2)` e lettura tastiera `GETIN ($FFE4)`.

## 2. Il tuo primo "Hello Screen" interattivo

Ecco un programma completo che colora bordo e sfondo (blu classico C64 con cornice nera) e poi rimane in attesa nel loop principale:

```python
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
```

> **Consiglio:** questo stesso esempio pronto all'uso si trova in `examples/01_hello_border.py`.

## 3. Leggere il Joystick Porta 2 (senza impazzire coi bit)

Sul Commodore 64 i pulsanti del joystick funzionano **al contrario** rispetto a quanto si immagina (*logica attiva bassa*):
- bit `1` = tasto **non** premuto
- bit `0` = tasto **premuto**

| Azione | Bitmask su `CIA1.PRA ($DC00)` |
| :--- | :--- |
| Su | `$01` (bit 0) |
| Giù | `$02` (bit 1) |
| Sinistra | `$04` (bit 2) |
| Destra | `$08` (bit 3) |
| **Fire** | `$10` (bit 4) |

La classe `JoystickPort2` nasconde questa logica e restituisce direttamente una condizione usabile con `IfBlock`:

```python
from c64lib.core import CPU6502, AddressingMode, IfBlock, ProgramBuilder
from c64lib.hardware import JoystickPort2, VIC2

builder = ProgramBuilder()
joy2 = JoystickPort2(builder)

with IfBlock(builder, joy2.is_fire_pressed()):
    builder.emit(CPU6502.LDA(2))  # Rosso quando premi Fire!
    builder.emit(CPU6502.STA(VIC2.BORDERCOLOR, AddressingMode.ABSOLUTE))
```

Puoi usare lo stesso identico schema con `joy2.is_up_pressed()`, `is_down_pressed()`, `is_left_pressed()` e `is_right_pressed()`.

## 4. Variabili sicure in Zero Page con `ZeroPageAllocator`

Quando scrivi un gioco vero, avrai bisogno di qualche byte veloce per i tuoi contatori personali (es. timer di invincibilità, livello corrente, velocità boss). **Non scegliere indirizzi a caso** o rischi di sovrascrivere il motore di gioco!

Usa `ZeroPageAllocator`: pesca automaticamente dalla fascia sicura `$00A5–$00F2` e ti restituisce sempre lo stesso indirizzo se chiedi due volte lo stesso nome:

```python
from c64lib.hardware import ZeroPageAllocator

zp = ZeroPageAllocator()
boss_hp = zp.alloc("boss_hp")      # es. Word($00A5)
wave_num = zp.alloc("wave_num")    # es. Word($00A6)
assert zp.alloc("boss_hp") == boss_hp  # Nessun duplicato!
```

## Punto di controllo

Adesso sai cambiare colori ai registri VIC-II, reagire al joystick porta 2 e creare variabili in Zero Page senza collisioni. Nella prossima lezione faremo *muovere e suonare* il C64 a 50 fotogrammi al secondo!

-> Prosegui con la [Lezione 3 — Grafica fluida, musica ed effetti](03-layer2-subsystems-video-audio.md).
