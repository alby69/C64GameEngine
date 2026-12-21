# API Reference — C64 Game Engine

> **Documento auto-generato da `tools/gen_docs.sh`** a partire da `engine/modules.tsv`, `engine/c64hw.inc`, `engine/macros.inc` e dagli header `;; @name / @in / @out / @clob` in `engine/*.asm`.

```asm
; Includere la libreria (una sola volta, all'inizio del file principale)
!src "engine.asm"
```

---

## Convenzioni ABI e Zero Page (v3)

| Convenzione | Regola |
|---|---|
| Puntatori 16 bit su Zero Page | `ZP_PTR` (`$0F-$10`), `ZP_PTR2` (`$11-$12`, sorgente/argomento), `ZP_PTR3` (`$13-$14`, destinazione). Zero `ZP_SRC`/`ZP_DST`. |
| Passaggio indirizzo 16 bit nei registri (ABI nuova) | `A` = byte basso (`<addr`), `X` = byte alto (`>addr`). Le routine storiche (`text_print`, `mus_init`, ecc.) mantengono la loro firma documentata per compatibilità binaria. |
| Alias uniformi sprite (`spr_*`) | `spr_init`, `spr_alloc`, `spr_free`, `spr_move`, `spr_set_msb`, `spr_get_x`, `spr_enable`, `spr_disable`, `spr_hide_all`, `spr_set_color`, `spr_set_frame`, `spr_set_mcolor`, `spr_set_mcol_palette` puntano a zero byte di overhead alle rispettive `sprite_*`. |
| Macro condivise (`engine/macros.inc`) | `+set_ptr addr, ZP_PTR2`, `+frame_loop label, update_fn, draw_fn`, `+set_raster_hook handler`. |
| Arbitro IRQ raster (`engine/irq.asm`) | `ENGINE_USE_IRQ = 1` unifica `$0314/$0315` (`$03A8-$03AB`) tra `sprite_mux` e `raster_lanes`. |
| Budget memoria Engine | Zero Page `$02-$1F` (`30 B`), RAM assoluta `$0300-$03AB`. I giochi usano liberamente `$20-$7F`. |

---

## c64hw.inc — Costanti hardware

| Simbolo | Valore | Descrizione |
|---|---|---|
| `VIC_SPR0_X` … `VIC_SPR7_Y` | `$D000`–`$D00F` | Coordinate degli 8 sprite hardware |
| `VIC_SPR_X_MSB` | `$D010` | 9° bit delle coordinate X |
| `VIC_RASTER` | `$D012` | Linea di raster corrente |
| `VIC_SPR_ENA` | `$D015` | Abilitazione degli sprite |
| `VIC_SPR_COLL_S` / `_B` | `$D01E` / `$D01F` | Collisioni hardware |
| `VIC_BORDER_COL`, `VIC_BG_COL0..3` | `$D020`–`$D024` | Colori bordo e sfondo |
| `SID_V1_*` … `SID_V3_*` | `$D400`–`$D414` | Registri delle 3 voci SID |
| `SID_VOL_CTRL` | `$D418` | Volume master e routing filtro |
| `CIA1_PORT_A` / `CIA1_PORT_B` | `$DC00` / `$DC01` | Porte joystick e matrice tastiera |
| `JOY_UP/DOWN/LEFT/RIGHT/FIRE` | `$01/$02/$04/$08/$10` | Maschere joystick (logica invertita) |
| `ZP_PTR`, `ZP_PTR2`, `ZP_PTR3` | `$0F`, `$11`, `$13` | Puntatori 16 bit condivisi dell'engine |
| `IRQ_CURRENT_LO` … `IRQ_NEXT_LINE` | `$03A8`–`$03AB` | Variabili arbitro IRQ unificato (`engine/irq.asm`) |
