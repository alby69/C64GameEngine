# Lezione 1 — Pensare in 6502 con Python (Layer 0)

**Obiettivo:** scrivere un vero programma macchina 6502 usando Python, compilarlo in un file `.prg` pronto per il Commodore 64 ed eseguirlo davvero in memoria per verificarne il risultato.

## 1. `Byte` e `Word`: i mattoni base

Sul Commodore 64 non esistono interi infiniti come in Python:
- Un **`Byte`** contiene esattamente 8 bit (da `0` a `255`, cioè `$00–$FF`).
- Una **`Word`** contiene 16 bit (da `0` a `65535`, cioè `$0000–$FFFF`) e rappresenta quasi sempre un indirizzo di memoria.

Il processore 6502 memorizza le Word in ordine **Little-Endian**: prima il byte basso (`lsb`), poi il byte alto (`msb`). `c64lib` se ne occupa per te e blocca subito eventuali errori di range:

```python
from c64lib.core import Byte, Word

flags = Byte(0x00).bit_set(0).bit_set(3)  # Byte($09) = 0b00001001
print(flags.to_hex())                     # "$09"

border = Word(0xD020)
print(border.lsb.to_hex(), border.msb.to_hex())  # "$20" "$D0"
print(border.to_bytes_le())                      # b" \xd0" (0x20, 0xD0)
```

> **Attenzione:** `Byte` è *immutabile*. Metodi come `bit_set()`, `bit_clear()` e `bit_toggle()` restituiscono un **nuovo** `Byte` senza modificare quello originale.

## 2. Il tuo primo programma: caricare un valore, fare una scelta, salvarlo

Il 6502 ha tre piccoli registri interni:
- **`A` (Accumulatore)**: dove fai quasi tutti i calcoli (`LDA`, `ADC`, `SBC`, `CMP`, `STA`).
- **`X` e `Y` (Indici)**: comodissimi per contatori e cicli su tabelle.

In `c64lib`, li guidi usando `ProgramBuilder`, `CPU6502` e blocchi strutturati `IfBlock` — così non devi scrivere a mano decine di etichette e salti!

```python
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
```

Quando un blocco `IfBlock` è molto lungo (oltre ±127 byte, il limite fisico dei branch relativi del 6502), `c64lib` inserisce automaticamente un salto `JMP` di rimbalzo così il codice compila sempre senza errori.

## 3. Aggiungere tabelle dati con `DataBytes`

Spesso un gioco ha bisogno di dati costanti (note musicali, animazioni, mappe). Invece di caricarli istruzione per istruzione, usa `create_data_block()`:

```python
builder.create_data_block("tabella_velocita", [1, 2, 4, 8])
```

L'assemblatore interno emette `.byte $01, $02, $04, $08`, mentre l'esportatore ACME converte automaticamente in `!byte`.

## 4. Compilare in `.prg` ed eseguirlo davvero con `Mini6502Emulator`

`Simple6502Assembler` conosce tutti i **151 opcode legali** del MOS 6502 e genera direttamente il file eseguibile `.prg` con load address `$0801` e stub `10 SYS 2061`. Puoi persino **provarlo subito in Python** senza uscire dal terminale:

```python
from c64lib.core import Mini6502Emulator, parse_basic_sys_entry

prg_bytes = Simple6502Assembler(builder).assemble_bytes()
print(hex(parse_basic_sys_entry(prg_bytes)))  # 0x80d (rileva anche SYS 2064 / raw)

emu = Mini6502Emulator()
entry_pc = emu.load_prg(prg_bytes)  # Usa parse_basic_sys_entry() internamente!
emu.run(max_instructions=200)

print(f"Avviato da PC={entry_pc}, fermato per: {emu.halt_reason}")
print(f"Risultato in $00C0: ${emu.ram[0x00C0]:02X}")  # $AA!
```

## 5. Controllare la qualità del codice: Formatter, Linter e Profiler

Prima di caricare un programma sul C64, puoi ripulirlo e stimarne il costo rispetto al budget PAL **50Hz** (**19.656 cicli per frame** a 0.985 MHz):

```python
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
```

Il linter peephole applica **5 regole automatiche**:
1. `redundant_loads`: elimina due `LDA` identiche di fila.
2. `store_to_load`: rimuove un `LDA X` inutile subito dopo `STA X`.
3. `redundant_flags`: toglie `CLC`/`SEC`/`CLD`/`SED`/`CLI`/`SEI` ripetuti.
4. `noop_math`: elimina operazioni che non cambiano nulla (`ADC #$00`, `AND #$FF`, `ORA #$00`, ecc.).
5. `unreachable_code`: segnala codice irraggiungibile dopo `JMP`, `RTS` o `RTI`.

Il profiler distingue inoltre il costo reale di ogni modalità di indirizzamento (ad esempio `LDA #$01` = 2 cicli contro `LDA $D020` = 4 cicli).

## Prova tu!

Cambia `builder.emit(CPU6502.LDA(5))` in `LDA(4)` e rilancia il codice sopra: vedrai `emu.ram[0x00C0]` passare automaticamente da `$AA` a `$55`.

## Punto di controllo

Sai creare Byte/Word, scrivere logica 6502 strutturata, allegare tabelle dati, compilare un `.prg`, ottimizzarlo e verificarlo nell'emulatore. Ora impariamo a parlare con il chip video e il joystick!

-> Prosegui con la [Lezione 2 — Colori e joystick](02-layer1-hardware-driver.md).
