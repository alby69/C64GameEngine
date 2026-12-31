# Lezione 3 — Grafica fluida, musica ed effetti (Layer 2)

**Obiettivo:** dare al tuo gioco l'aspetto e il suono di un vero titolo arcade anni '80 a 50 FPS usando `c64lib.subsystems`.

## 1. Evitare lo sfarfallio: `DoubleBufferManager`

Se cancelli e ridisegni lo schermo mentre il pennello elettronico della TV lo sta leggendo, vedrai uno sfarfallio fastidioso. Il rimedio classico è il **Double Buffering**:
- **Buffer A** vive in `$0400` (nibble `$10` su `$D018`).
- **Buffer B** vive in `$2000` (nibble `$80` su `$D018`, ben lontano dal tuo codice in `$0801`).

Disegni sul buffer nascosto, poi con un solo cambio di bit li scambi istantaneamente:

```python
from c64lib.subsystems import DoubleBufferManager

db = DoubleBufferManager(builder, active_buffer_zp=0xF7)
db.init_double_buffer(default_charset_nibble=0x04)
# ... aggiorna la Screen RAM nascosta ...
db.swap_buffers(default_charset_nibble=0x04)
```

## 2. Scorrimento fluido pixel per pixel: `SmoothFineScrollingManager`

Lo schermo testo del C64 è fatto di celle 8×8. Se sposti una mappa cella per cella, l'animazione scatta. Il VIC-II offre due registri segreti — i 3 bit bassi (0–7 px) di `$D011` (verticale) e `$D016` (orizzontale) — per far scorrere l'intero schermo **di un singolo pixel alla volta**:

```python
from c64lib.subsystems import SmoothFineScrollingManager

scroll = SmoothFineScrollingManager(builder)
scroll.init_scrolling()
scroll.scroll_right()          # oppure scroll_left(), scroll_up(), scroll_down()
scroll.update_vic_registers()  # preserva gli altri bit con AND #$F8
```

## 3. Cambiare atmosfera con `ColorRAMAnimationManager`

La Color RAM (`$D800–$DBE7`, 1.000 byte) decide il colore di ogni singola cella di schermo. Con `ColorRAMAnimationManager` puoi cambiare istantaneamente bioma (foresta verde, ghiaccio ciano, lava rossa) o far pulsare gli elementi del fondale:

```python
from c64lib.subsystems import ColorRAMAnimationManager

colors = ColorRAMAnimationManager(builder)
colors.init_color_anim()
colors.apply_biome_color_ram(0x05)  # 5 = Verde foresta
colors.update_palette_cycle()       # Aggiorna il ciclo colore a 50Hz
```

## 4. Effetti sonori e musica chiptune con il chip SID

Il chip SID è la vera star del Commodore 64. Con `c64lib` hai due strumenti complementari:

### a) Effetti sonori immediati (`SFXEnvelopeEngine`)

```python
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
```

### b) Musica in sottofondo a 50Hz (`SIDChiptuneTracker`)

Perché la musica continui a suonare con tempo perfetto **anche mentre il gioco fa calcoli pesanti**, la eseguiamo in un **Raster Interrupt (IRQ)** alla linea 242 dello schermo.

`SIDChiptuneTracker` trasforma semplici stringhe di note in **tabelle byte reali (`DataBytes`)** che scorrono automaticamente frame dopo frame (sincronizzate sul minimo comune multiplo delle lunghezze delle tracce, fino a 64 step):

```python
from c64lib.subsystems import RasterInterruptManager, SIDChiptuneTracker

irq_mgr = RasterInterruptManager(builder)
tracker = SIDChiptuneTracker(builder, irq_mgr)

tracker.load_track(2, "C-4:4 E-4:4 G-4:4 C-5:8")  # Melodia (Voce 2)
tracker.load_track(3, "C-2:8 G-2:8")              # Basso (Voce 3)
tracker.init_chiptune()
tracker.create_frame_irq_player(line=242)
```

> **Scorciatoia visuale:** in **SID Studio** puoi comporre pattern a 3 voci, testarli dal vivo con WebAudio e gli 8 preset SFX, ed esportare direttamente il codice Python `SIDChiptuneTracker` o le tabelle ACME `music_player.asm` ([Guida 09](09-studio-ide-e-github.md)).

## 5. Vedere "a occhio nudo" quanta CPU consuma il tuo codice

I programmatori C64 usano da quarant'anni un trucco geniale: cambiano il colore del bordo prima e dopo una routine pesante. Più è alta la fascia colorata sullo schermo, più cicli ha consumato quel pezzo di codice:

```python
from c64lib.subsystems import RasterCycleProfiler

RasterCycleProfiler.emit_profile_start(builder, color_code=2)  # Rosso: inizio misura
# ... qui metti la routine di IA o collisioni ...
RasterCycleProfiler.emit_profile_end(builder, reset_color=0)   # Nero: fine misura
```

> **Consiglio:** prova l'esempio completo `examples/02_raster_audio.py` per sentire subito musica + effetti sincronizzati sul raster.

## Punto di controllo

Sai come ottenere uno schermo senza sfarfallio, far scorrere il fondale al pixel, generare effetti laser/esplosioni e suonare musica chiptune dentro un Raster IRQ. Ora vediamo come importare **grafica, livelli e creare dischi/cartucce**!

-> Prosegui con la [Lezione 4 — Asset, livelli, floppy e cartucce](04-layer3-storage-toolchain.md).
