import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, Layers, Lightbulb, Search, Wrench } from 'lucide-react';
import { ENGINE_API, MEMORY_MAP, REFACTORING_MAPPING } from '../data/c64Catalog';

interface RoadmapViewProps {
  onOpenWizard: () => void;
  onOpenGameInWorkspace: (projectId: string) => void;
  onOpenTab: (tab: 'workspace' | 'editor' | 'sid' | 'help') => void;
}

type RoadmapCategory = 'Tutte' | 'Engine 6502' | 'Giochi' | 'Editor & IDE' | 'Build & Test';
type RoadmapStatus = 'Tutti' | 'Completato' | 'Proposto';

interface RoadmapItem {
  id: string;
  title: string;
  status: 'Completato' | 'Proposto';
  category: Exclude<RoadmapCategory, 'Tutte'>;
  priority: 'Alta' | 'Media' | 'Implementata';
  moduleTarget: string;
  summary: string;
  impact: string;
  actionLabel?: string;
  onAction?: 'asteroids' | 'space-invaders' | 'frog' | 'donkey-kong' | 'editor' | 'sid' | 'wizard' | 'workspace';
}

const ROADMAP_ITEMS: RoadmapItem[] = [
  {
    id: 'impl-lego-system',
    title: 'Builder Visuale Lego (project.json) & Studio 3 Pannelli',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'legoRegistry.ts · legoCodegen.ts · LegoStudioPanels.tsx',
    summary:
      'Sistema dichiarativo a blocchi componibili (PlayerEntity, PlatformerPlayer, SwarmSpawner, TrafficPool, ProjectileEmitter, ScoreHUD) con allocazione dinamica Zero Page ($20-$7F), editor regole IF->THEN, scena 320x200 drag&drop con snap 8x8 e Galleria Template + Prompt-to-Game.',
    impact: 'Abilita la creazione visuale di giochi C64 mantenendo trasparenza totale e generazione automatica di sorgenti ACME 6502 puliti.',
    actionLabel: 'Apri Nuovo Gioco',
    onAction: 'wizard',
  },
  {
    id: 'impl-emu6502-hitbox',
    title: 'Esecutore Reale 6502 (.PRG) & Overlay Hitbox AABB',
    status: 'Completato',
    category: 'Build & Test',
    priority: 'Implementata',
    moduleTarget: 'src/utils/c64Emulator.ts · C64Monitor.tsx',
    summary:
      'Emulatore 6502 + VIC-II + CIA1 in TypeScript eseguito frame-by-frame sul vero .PRG compilato nel browser, completo di aritmetica BCD, sprite hardware ($D000-$D02E), latch $D01E/$D01F e overlay Hitbox AABB.',
    impact: 'Consente di testare immediatamente qualsiasi gioco Lego o modificato in ASM direttamente su CPU 6502 reale.',
    actionLabel: 'Apri Workspace',
    onAction: 'workspace',
  },
  {
    id: 'impl-png-c64',
    title: 'Pipeline Importazione PNG -> C64 Sprite & Tile 8x8',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'src/utils/pngToC64.ts · SpriteStudioView · CharsetEditorView',
    summary:
      'Convertitore browser da PNG a sprite 24x21 Hires, 12x21 Multicolore ($D01C) e tile 8x8 ($3000) con quantizzazione sulla palette VIC-II a 16 colori e segnalazione automatica dei vincoli colore per cella.',
    impact: 'Accelera il porting di asset grafici mantenendo la piena conformita ai limiti hardware del C64.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
  {
    id: 'impl-mux',
    title: 'Raster Sprite Multiplexer (24 sprite virtuali)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/sprite_mux.asm · c64hw.inc',
    summary:
      'Ordinamento per Y e riassegnazione dinamica degli 8 slot VIC-II tramite interrupt raster su $0314/$0315 e coda double-buffered in $C000-$C10D. Opzionale via ENGINE_USE_SPRITE_MUX = 1.',
    impact: 'Consente fino a 24 sprite simultanei senza sfarfallio mantenendo retrocompatibilita totale.',
    actionLabel: 'Ispeziona Asteroidi',
    onAction: 'asteroids',
  },
  {
    id: 'impl-asteroids',
    title: 'Nuovo gioco Asteroidi sullo standard Engine',
    status: 'Completato',
    category: 'Giochi',
    priority: 'Implementata',
    moduleTarget: 'games/asteroids/ast_*.asm',
    summary:
      'Porting completo in Assembly 6502 + simulatore giocabile nel Monitor VIC-II: 44 sprite hires, 32 rotazioni nave, fisica 10.6 con attrito, iperspazio, disco volante con mira e battito dinamico.',
    impact: 'Dimostra uso avanzato dell engine oltre i limiti degli 8 sprite hardware.',
    actionLabel: 'Gioca ad Asteroidi',
    onAction: 'asteroids',
  },
  {
    id: 'impl-kbd-matrix',
    title: 'Scansione tastiera multi-tasto simultaneo',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/input.asm · KBD_MATRIX ($034C)',
    summary:
      'Aggiunto salvataggio dell intera matrice 8x8 e API input_key_matrix per rilevare combinazioni simultanee (es. O/P + Q + Spazio) senza cross-talk con la porta 1 del joystick.',
    impact: 'Indispensabile per giochi arcade con rotazione, spinta e fuoco contemporanei.',
    actionLabel: 'Apri Workspace',
    onAction: 'asteroids',
  },
  {
    id: 'impl-math-vic-sid',
    title: 'Estensioni Math 32-angoli, VIC Raster IRQ e 8 SFX SID',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'math.asm · vic_driver.asm · sid_driver.asm',
    summary:
      'Aggiunti math_dir32_x/y (scala 12), math_abs16, vic_enable_raster_irq / vic_ack_raster_irq e 4 nuovi preset SID (THRUST, HYPERSPACE, BEAT_LO, BEAT_HI).',
    impact: 'Elimina formule trigonometriche duplicate nei giochi e centralizza la gestione interrupt VIC-II.',
    actionLabel: 'Prova Audio SID',
    onAction: 'sid',
  },
  {
    id: 'impl-editors',
    title: 'Suite Editor Grafica (Caratteri, Schermi, Mappe, Sprite)',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'src/components/*EditorView.tsx',
    summary:
      'Quattro editor visivi integrati nello Studio per progettare charset 8x8 ($3000), schermate PETSCII 40x25 ($0400), mappe livelli con test collisioni e sprite 24x21 ($2000).',
    impact: 'Esporta blocchi Assembly ACME pronti da includere nei progetti games/<slug>/.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
  {
    id: 'impl-wizard-help',
    title: 'Wizard guidato, Guida interattiva e Roadmap tecnica',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'WizardView · HelpView · RoadmapView',
    summary:
      'Creazione guidata di nuovi giochi con validazione statica ACME (label locali, !scr minuscolo, Zero Page) e manuale interattivo ricercabile.',
    impact: 'Riduce gli errori tipici del 6502/ACME fin dal primo avvio.',
    actionLabel: 'Crea Nuovo Gioco',
    onAction: 'wizard',
  },
  {
    id: 'prop-tilemap',
    title: 'Modulo engine/tilemap.asm + Decompressore RLE',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/tilemap.asm · ScreenEditor · LevelMapEditor',
    summary:
      'Driver opzionale (ENGINE_USE_TILEMAP = 1) per copiare schermate 40x25, decomprimere flussi RLE ($FE count char) e disegnare griglie di mappe tile 2x2 o personalizzate in Screen/Color RAM.',
    impact: 'Collega direttamente gli editor visuali dello Studio al codice Assembly compilabile.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
  {
    id: 'prop-collision',
    title: 'Modulo engine/collision.asm (AABB + $D01E)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/collision.asm',
    summary:
      'Driver opzionale (ENGINE_USE_COLLISION = 1) con lettura cached di $D01E/$D01F, test AABB 8-bit centrato (coll_check_aabb) e controllo con wrap-around toroidale (coll_check_toroidal).',
    impact: 'Centralizza hitbox AABB, collisioni toroidali e latch hardware $D01E/$D01F.',
    actionLabel: 'Ispeziona Engine',
    onAction: 'workspace',
  },
  {
    id: 'prop-scroll',
    title: 'Scrolling hardware 8-direzioni ($D016 / $D011)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/vic_driver.asm',
    summary:
      'Aggiunte vic_set_scroll_x, vic_set_scroll_y, vic_set_scroll_borders (modalita 38 colonne / 24 righe), vic_set_charset_3000 e vic_set_bg_multicolor.',
    impact: 'Abilita scorrimento fine pixel-per-pixel e charset custom a $3000.',
    actionLabel: 'Vedi Workspace',
    onAction: 'workspace',
  },
  {
    id: 'prop-multicolor',
    title: 'Modalita Sprite e Charset Multicolore ($D01C / $D025-$D026)',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'SpriteStudioView · CharsetEditorView · sprite_mgr.asm',
    summary:
      'Supporto completo Hires e Multicolore in Sprite (12x21, $D01C, $D025-$D026) e Charset (4x8, $D016 bit 4, $D022-$D023) con API sprite_set_mcolor e sprite_set_mcol_palette.',
    impact: 'Offre grafica a 4 colori con esportazione ACME pronta per il progetto.',
    actionLabel: 'Apri Editor Grafici',
    onAction: 'editor',
  },
  {
    id: 'prop-music',
    title: 'Sequenziatore musicale SID 50 Hz (engine/music_player.asm)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/music_player.asm · SidStudioView',
    summary:
      'Player pattern-based 50 Hz su Voce 2 (ENGINE_USE_MUSIC = 1) che lascia libere Voci 0 e 1 agli 8 preset SFX, piu sequenziatore live a 16 step con export tabelle in Audio SID.',
    impact: 'Colonne sonore di sottofondo in tempo reale sincronizzate al raster frame.',
    actionLabel: 'Apri Sequenziatore SID',
    onAction: 'sid',
  },
  {
    id: 'prop-build-prg',
    title: 'Compilazione .PRG diretta & Runner Multi-Gioco c64test.py',
    status: 'Completato',
    category: 'Build & Test',
    priority: 'Implementata',
    moduleTarget: 'acmeAssembler.ts · tools/c64test.py · Makefile',
    summary:
      'Cross-assembler 6502 a 2 passate direttamente nel browser con download .PRG e .symbols, piu test runner multi-gioco (--game space-invaders | asteroids | hello) e target make test-all.',
    impact: 'Compilazione istantanea dal browser in .PRG binario pronto per VICE o C64 reale.',
    actionLabel: 'Compila nel Workspace',
    onAction: 'workspace',
  },
  {
    id: 'prop-debugger',
    title: 'Debugger 6502 Live & Dump Memoria Zero Page',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'WorkspaceView · Debugger 6502',
    summary:
      'Scheda Debugger 6502 in tempo reale con registri CPU (PC, A, X, Y, SP, flag NV-BDIZC) e dump esadecimale/ASCII interattivo di Zero Page ($00-$4F), variabili Engine ($0300+), MUX ($C000) e PRG.',
    impact: 'Ispezione immediata di stato CPU, bitflag e memoria mentre il gioco gira.',
    actionLabel: 'Apri Debugger 6502',
    onAction: 'workspace',
  },
  {
    id: 'impl-raster-lanes',
    title: 'Modulo engine/raster_lanes.asm & Tile/VIC Estesi',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/raster_lanes.asm · vic_driver.asm · tilemap.asm · text.asm',
    summary:
      'Sequenziatore IRQ raster multi-banda fino a 16 split per $D016 indipendente per corsia, vic_set_cols_38, vic_set_char_bitmap ($3000), tilemap_fill_row/copy_row/plot, text_print_bcd6 e bugfix sprite_set_msb.',
    impact: 'Abilita livelli parallax o stile Frogger a 38 colonne mantenendo fisso lo HUD superiore.',
    actionLabel: 'Ispeziona Frog',
    onAction: 'frog',
  },
  {
    id: 'impl-frog',
    title: 'Nuovo gioco Frog con Mappe, Schermi e Charset Multicolore',
    status: 'Completato',
    category: 'Giochi',
    priority: 'Implementata',
    moduleTarget: 'games/frog/frog_*.asm · frogPresets.ts · C64Monitor',
    summary:
      'Gioco stile Frogger completo in Assembly 6502 (0 accessi diretti $D000-$DC0F): 11 bande raster, 9 corsie multicolore scorrevoli, charset UDG $3000 animato, 12 sprite rana, 5 tane, simulatore nel Monitor e preset negli Editor.',
    impact: 'Integra l intero ciclo Schermo -> Mappa Corsie -> Charset UDG -> Runtime sull engine.',
    actionLabel: 'Gioca a Frog',
    onAction: 'frog',
  },
  {
    id: 'prop-d64',
    title: 'Esportazione Immagine Disco .D64 (VICE / SD2IEC / Kung Fu Flash)',
    status: 'Completato',
    category: 'Build & Test',
    priority: 'Implementata',
    moduleTarget: 'src/utils/d64Builder.ts · WorkspaceView',
    summary:
      'Generatore client-side di file .D64 a 35 tracce con directory BAM standard per impacchettare uno o piu .PRG compilati dallo Studio in un singolo floppy virtuale pronto per hardware reale.',
    impact: 'Consente il deploy multi-gioco immediato su floppy virtuali e cartucce moderne C64.',
    actionLabel: 'Apri Workspace',
    onAction: 'workspace',
  },
  {
    id: 'prop-sprite-dbg',
    title: 'Overlay Hitbox AABB, Griglia Raster e Latch $D01E nel Monitor',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'C64Monitor.tsx · WorkspaceView.tsx',
    summary:
      'Modalita diagnostica sovrapposta al Monitor VIC-II per visualizzare linee di split raster ($D012), bounding box di collision.asm, zone di spawn e stato dei registri $D01E/$D01F.',
    impact: 'Accorcia drasticamente il debug visivo delle collisioni e dello sfarfallio raster.',
    actionLabel: 'Apri Monitor',
    onAction: 'workspace',
  },
  {
    id: 'prop-sid-multitrack',
    title: 'Sequenziatore SID a 3 Voci con Filtri Passa-Basso ($D415-$D418)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/music_player.asm · SidStudioView.tsx',
    summary:
      'Estensione di music_player.asm con supporto polifonico fino a 3 tracce, modulazione cutoff/risonanza SID ($D415-$D417) ed esportazione compatta delle tabelle dal Sequenziatore Studio.',
    impact: 'Colonne sonore complete multi-voce direttamente dentro il motore senza player esterni.',
    actionLabel: 'Apri Audio SID',
    onAction: 'sid',
  },
  {
    id: 'prop-anim-timeline',
    title: 'Timeline Animazioni per Sprite 24x21 e Caratteri UDG ($3000)',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'SpriteStudioView.tsx · CharsetEditorView.tsx',
    summary:
      'Anteprima animata multi-frame con onion-skinning per sequenze sprite (es. 12 frame di Frog o 32 rotazioni nave) e cicli charset tipo tartarughe subacquee, con export tabelle durata.',
    impact: 'Permette di progettare e verificare cicli di animazione completi prima di compilare.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
  {
    id: 'prop-pal-ntsc',
    title: 'Rilevamento Automatico PAL (50 Hz) / NTSC (60 Hz) e Delta-Timing',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/vic_driver.asm · engine/c64hw.inc',
    summary:
      'Routine vic_detect_tv_system durante il boot per adattare automaticamente velocita di gioco, sweep SID e linee massime di raster split fra C64 europei PAL e americani NTSC.',
    impact: 'Garantisce gameplay identico su entrambe le varianti hardware Commodore 64.',
    actionLabel: 'Ispeziona Engine',
    onAction: 'workspace',
  },
  {
    id: 'prop-raster-profiler',
    title: 'Profiler Cicli CPU 6502 per Frame & Raster Band Budget',
    status: 'Completato',
    category: 'Build & Test',
    priority: 'Implementata',
    moduleTarget: 'tools/c64test.py · WorkspaceView.tsx',
    summary:
      'Misurazione automatica dei cicli consumati per ciascuna routine (_update, _draw, IRQ) rispetto al budget di 19.656 cicli per frame PAL con soglie di allerta in c64test.py.',
    impact: 'Previene rallentamenti o sforamenti delle linee raster su hardware reale.',
    actionLabel: 'Apri Workspace',
    onAction: 'workspace',
  },
  {
    id: 'prop-f1-multitrack',
    title: 'Motore F1 Multi-Tracciato con 24 Circuiti e Selezione Visiva',
    status: 'Completato',
    category: 'Giochi',
    priority: 'Implementata',
    moduleTarget: 'games/f1/f1_*.asm · f1Presets.ts',
    summary:
      'Gestione completa di 24 circuiti ufficiali con tabelle di lunghezza, curvatura, cielo e tavolozze scuderie integrate con gli editor di livello e schermata.',
    impact: 'Garantisce varieta di tracciati e rigiocabilita arcade di livello superiore.',
    actionLabel: 'Ispeziona F1',
    onAction: 'workspace',
  },
  {
    id: 'prop-f1-anim-sprites',
    title: 'Sprite Multipli per Vetture F1 con Animazione di Sterzo',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'games/f1/f1_sprites.asm · SpriteStudioView.tsx',
    summary:
      'Libreria di fotogrammi multipli per lo sprite vettura (inclinazione sinistra, centro, destra, boost) con scala di profondita a 5 taglie.',
    impact: 'Migliora drasticamente il feedback visivo durante le curve e i sorpassi.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
  {
    id: 'prop-localstorage-scores',
    title: 'Persistenza automatica High Score in LocalStorage',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'C64Monitor.tsx · LocalStorage API',
    summary:
      'Salvataggio persistente dei record di punteggio (High Score) per ciascun gioco (Space Invaders, Asteroids, Frog, F1) tra sessioni di browser diverse.',
    impact: 'Conserva i record personali di gioco anche dopo la chiusura o il refresh della pagina.',
    actionLabel: 'Apri Monitor',
    onAction: 'workspace',
  },
  {
    id: 'prop-crt-customizer',
    title: 'Selettore Tonalità Fosfori CRT (Ambra / Verde / Bianco)',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'C64Monitor.tsx',
    summary:
      'Aggiunta opzione di personalizzazione dei fosfori del monitor virtuale (classico bianco PAL, verde monitor 1702, ambra terminale vintage).',
    impact: 'Offre un esperienza visiva autentica personalizzabile per ogni utente.',
    actionLabel: 'Apri Monitor',
    onAction: 'workspace',
  },
  {
    id: 'impl-tile-collision-ext',
    title: 'Modulo engine/tile_collision_ext.asm (Mappa Attributi & Probe)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/tile_collision_ext.asm · $0382-$0383',
    summary:
      'Driver opzionale (ENGINE_USE_TILE_COLLISION_EXT = 1) per mappe attributi 40x25 separate da Screen RAM ($00=vuoto, $01=solido, $02=scala, $03=scala rotta), sonde check_tile_below/check_tile_ladder e check_aabb_pool.',
    impact: 'Disaccoppia la grafica della schermata dalla fisica platformer e blocca le scale rotte.',
    actionLabel: 'Ispeziona Donkey Kong',
    onAction: 'donkey-kong',
  },
  {
    id: 'impl-object-pool',
    title: 'Modulo engine/object_pool.asm (Pool SoA 16 Entita Dinamiche)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/object_pool.asm · $C140-$C1DF',
    summary:
      'Gestore generico fino a 16 entita dinamiche (barili, fiamme, nemici, proiettili) con spawn/despawn, callback custom (pool_set_updater) e rendering automatico su sprite_mux.',
    impact: 'Rimuove la gestione manuale degli array di entita da ogni nuovo gioco.',
    actionLabel: 'Ispeziona Donkey Kong',
    onAction: 'donkey-kong',
  },
  {
    id: 'impl-platformer-physics',
    title: 'Modulo engine/platformer_physics.asm (Gravita & Pendenze)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/platformer_physics.asm · $0388-$038B',
    summary:
      'Gravita verticale con velocita terminale, scorrimento su travi inclinate a gradini (1-2 px) e discesa probabilistica su scale normali tramite math_rand.',
    impact: 'Fornisce fisica platformer riutilizzabile a nemici e oggetti del pool.',
    actionLabel: 'Ispeziona Engine',
    onAction: 'workspace',
  },
  {
    id: 'impl-platformer-player',
    title: 'Modulo engine/platformer_player.asm (FSM Giocatore Platformer)',
    status: 'Completato',
    category: 'Engine 6502',
    priority: 'Implementata',
    moduleTarget: 'engine/platformer_player.asm · $0390-$03A7',
    summary:
      'Macchina a stati finiti IDLE/WALK/CLIMB/JUMP indipendente dal gioco con salto parabolico, aggancio e snap automatico al centro scala e supporto mux o sprite hardware.',
    impact: 'Accelera lo sviluppo di giochi platform a schermata fissa su C64GameEngine.',
    actionLabel: 'Gioca a Donkey Kong',
    onAction: 'donkey-kong',
  },
  {
    id: 'impl-donkey-kong',
    title: 'Nuovo gioco Donkey Kong (25m) sullo standard Engine',
    status: 'Completato',
    category: 'Giochi',
    priority: 'Implementata',
    moduleTarget: 'games/donkey-kong/dk_*.asm · dkPresets.ts · C64Monitor',
    summary:
      'Stage 1 (25m) completo in Assembly 6502 (0 scritture dirette $D000-$DC0F): DK 48x42 (4 sprite mux), Jumpman con martelli, Pauline, barili su travi inclinate, scale rotte, bidone OIL con fiamme e simulatore giocabile.',
    impact: 'Valida tutta la nuova suite platformer dell engine su un classico arcade completo.',
    actionLabel: 'Gioca a Donkey Kong',
    onAction: 'donkey-kong',
  },
  {
    id: 'impl-editor-scoping',
    title: 'Isolamento Asset per Progetto negli Editor Visuali dello Studio',
    status: 'Completato',
    category: 'Editor & IDE',
    priority: 'Implementata',
    moduleTarget: 'Charset · Screen · LevelMap · SpriteStudio',
    summary:
      'Caratteri UDG, schermate 40x25, mappe livelli, tavolozze tile, timbri sprite e pulsanti preset sono ora strettamente filtrati in base al Progetto attivo senza mescolare asset tra giochi.',
    impact: 'Mantiene puliti esportazione ASM e spazio tile/charset per ciascun gioco.',
    actionLabel: 'Apri Suite Editor',
    onAction: 'editor',
  },
];

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  onOpenWizard,
  onOpenGameInWorkspace,
  onOpenTab,
}) => {
  const [section, setSection] = useState<'roadmap' | 'architecture' | 'api' | 'memory'>('roadmap');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<RoadmapCategory>('Tutte');
  const [statusFilter, setStatusFilter] = useState<RoadmapStatus>('Tutti');

  const completedCount = ROADMAP_ITEMS.filter((i) => i.status === 'Completato').length;
  const proposedCount = ROADMAP_ITEMS.filter((i) => i.status === 'Proposto').length;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ROADMAP_ITEMS.filter((item) => {
      if (categoryFilter !== 'Tutte' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'Tutti' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.moduleTarget} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [search, categoryFilter, statusFilter]);

  const triggerAction = (action?: RoadmapItem['onAction']) => {
    if (action === 'asteroids') onOpenGameInWorkspace('asteroids');
    else if (action === 'space-invaders') onOpenGameInWorkspace('space-invaders');
    else if (action === 'frog') onOpenGameInWorkspace('frog');
    else if (action === 'donkey-kong') onOpenGameInWorkspace('donkey-kong');
    else if (action === 'workspace') onOpenTab('workspace');
    else if (action === 'editor') onOpenTab('editor');
    else if (action === 'sid') onOpenTab('sid');
    else if (action === 'wizard') onOpenWizard();
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-navigation */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#2a3347] pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
            Roadmap Tecnica e Architettura
          </h2>
          <p className="text-sm text-[#8b949e] mt-1 max-w-3xl">
            Evoluzione di <code className="text-[#7ee787]">C64GameEngine</code>: miglioramenti implementati con{' '}
            <code className="text-[#ffa657]">Asteroidi</code> e <code className="text-[#7ee787]">Frog</code> piu
            nuove proposte per motore, editor e pipeline di build.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#161b26] border border-[#2a3347]">
          <button
            type="button"
            onClick={() => setSection('roadmap')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'roadmap' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Roadmap ({completedCount} + {proposedCount})
          </button>
          <button
            type="button"
            onClick={() => setSection('architecture')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'architecture' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Monorepo
          </button>
          <button
            type="button"
            onClick={() => setSection('api')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'api' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            API Engine ({ENGINE_API.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('memory')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              section === 'memory' ? 'bg-[#4f6df5] text-white' : 'text-[#8b949e] hover:text-white'
            }`}
          >
            Mappa Memoria
          </button>
        </div>
      </div>

      {section === 'roadmap' && (
        <div className="space-y-6">
          {/* Summary Strip (clean tabular numbers, no pill badges) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Miglioramenti Implementati</div>
              <div className="text-2xl font-bold text-[#7ee787] mt-1 tabular-nums">{completedCount}</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Include platformer, object pool, DK &amp; Frog</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Proposte Aperte</div>
              <div className="text-2xl font-bold text-[#79c0ff] mt-1 tabular-nums">{proposedCount}</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Backlog evolutivo engine &amp; IDE completato</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">File Engine</div>
              <div className="text-2xl font-bold text-white mt-1 tabular-nums">17</div>
              <div className="text-[11px] text-[#8b949e] mt-1">VIC · SID · SPR · MUX · POOL · PPLY · TCOLL</div>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-4">
              <div className="text-xs text-[#8b949e]">Giochi &amp; Test Suite</div>
              <div className="text-2xl font-bold text-[#ffa657] mt-1 tabular-nums">7</div>
              <div className="text-[11px] text-[#8b949e] mt-1">Space Invaders · Asteroidi · Frog · F1 · DK · Caverne · Hello</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-lg border border-[#2a3347] bg-[#161b26]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8b949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca modulo, routine o proposta (es. multiplexer, tilemap, sid)..."
                aria-label="Cerca nella roadmap"
                className="w-full pl-9 pr-3 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#4f6df5]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as RoadmapStatus)}
                aria-label="Filtra per stato"
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] focus:outline-none focus:border-[#4f6df5]"
              >
                <option value="Tutti">Stato: Tutti</option>
                <option value="Completato">Completati ({completedCount})</option>
                <option value="Proposto">Proposti ({proposedCount})</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as RoadmapCategory)}
                aria-label="Filtra per area"
                className="px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] text-xs text-[#e6edf3] focus:outline-none focus:border-[#4f6df5]"
              >
                <option value="Tutte">Area: Tutte</option>
                <option value="Engine 6502">Engine 6502</option>
                <option value="Giochi">Giochi</option>
                <option value="Editor & IDE">Editor &amp; IDE</option>
                <option value="Build & Test">Build &amp; Test</option>
              </select>
            </div>
          </div>

          {/* Roadmap Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-8 text-center text-sm text-[#8b949e]">
              Nessuna voce trovata per i filtri selezionati.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => {
                const isDone = item.status === 'Completato';
                return (
                  <article
                    key={item.id}
                    className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 flex flex-col justify-between gap-4 hover:border-[#3c4a66] transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            isDone ? 'text-[#7ee787]' : 'text-[#79c0ff]'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Lightbulb className="w-3.5 h-3.5" />
                          )}
                          {item.status}
                        </span>
                        <span className="text-[#8b949e]">
                          {item.category} · {isDone ? 'Rilasciato' : `Priorita ${item.priority}`}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-white">{item.title}</h3>

                      <div className="text-xs font-mono text-[#d2a8ff]">{item.moduleTarget}</div>

                      <p className="text-xs text-[#c9d1d9] leading-relaxed">{item.summary}</p>
                    </div>

                    <div className="pt-3 border-t border-[#242c3d] flex items-center justify-between gap-3">
                      <span className="text-[11px] text-[#8b949e] leading-snug">{item.impact}</span>
                      {item.actionLabel && (
                        <button
                          type="button"
                          onClick={() => triggerAction(item.onAction)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2a3347] bg-[#0d1117] hover:border-[#4f6df5] text-xs font-medium text-[#79c0ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          {item.actionLabel}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'architecture' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Separazione Monorepo: Engine vs Giochi
                </h3>
                <p className="text-sm text-[#8b949e] mt-1">
                  I driver hardware restano confinati in <code className="text-[#7ee787]">engine/</code> mentre ogni
                  gioco vive isolato in <code className="text-[#ffa657]">games/&lt;slug&gt;/</code> e interagisce solo
                  tramite API e costanti simboliche.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWizard}
                className="px-4 py-2 rounded-lg bg-[#4f6df5] hover:bg-[#627df8] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Apri Wizard Nuovo Gioco
              </button>
            </div>

            <div className="overflow-x-auto pt-2">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#2a3347] text-[#8b949e]">
                  <tr>
                    <th className="py-2 pr-4">Modulo Originale</th>
                    <th className="py-2 pr-4">Destinazione Monorepo</th>
                    <th className="py-2">Architettura Applicata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242c3d]">
                  {REFACTORING_MAPPING.map((row) => (
                    <tr key={row.original} className="hover:bg-[#1c2333]">
                      <td className="py-2.5 pr-4 font-mono text-[#ff7b72] whitespace-nowrap">{row.original}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#7ee787] whitespace-nowrap">{row.target}</td>
                      <td className="py-2.5 text-[#c9d1d9]">{row.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="w-4 h-4 text-[#7ee787]" />
                Inclusione condizionale !ifdef
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                Moduli avanzati come <code className="text-[#79c0ff]">sprite_mux.asm</code> si attivano solo se il
                gioco dichiara <code className="text-[#d2a8ff]">ENGINE_USE_SPRITE_MUX = 1</code>, lasciando leggeri i
                giochi base.
              </p>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="w-4 h-4 text-[#ffa657]" />
                Spazio esteso oltre $2FFF
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                I dati sprite risiedono a <code className="text-[#d2a8ff]">$2000-$2AFF</code> (blocco $80+); giochi
                corposi come <code className="text-[#ffa657]">asteroids</code> collocano la logica a{' '}
                <code className="text-[#d2a8ff]">$3000</code> evitando collisioni.
              </p>
            </div>
            <div className="rounded-lg border border-[#2a3347] bg-[#161b26] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Wrench className="w-4 h-4 text-[#79c0ff]" />
                Single Source of Truth (?raw)
              </div>
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                La web app carica direttamente i veri file <code className="text-[#7ee787]">engine/*.asm</code> e{' '}
                <code className="text-[#ffa657]">games/*/*.asm</code>: codice mostrato, analisi statica e compilazione
                ACME sono sempre allineati.
              </p>
            </div>
          </div>
        </div>
      )}

      {section === 'api' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[#2a3347] bg-[#111622] text-[#8b949e]">
                <tr>
                  <th className="py-3 px-4">Modulo</th>
                  <th className="py-3 px-4">Routine Esportata</th>
                  <th className="py-3 px-4">Parametri</th>
                  <th className="py-3 px-4">Comportamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c3d]">
                {ENGINE_API.map((item) => (
                  <tr key={item.name} className="hover:bg-[#1c2333]">
                    <td className="py-2.5 px-4 font-mono text-[#7ee787] whitespace-nowrap">{item.module}</td>
                    <td className="py-2.5 px-4 font-mono text-[#79c0ff] whitespace-nowrap">{item.name}</td>
                    <td className="py-2.5 px-4 font-mono text-[#d2a8ff]">{item.params}</td>
                    <td className="py-2.5 px-4 text-[#c9d1d9]">{item.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'memory' && (
        <div className="rounded-lg border border-[#2a3347] bg-[#161b26] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[#2a3347] bg-[#111622] text-[#8b949e]">
                <tr>
                  <th className="py-3 px-4">Intervallo</th>
                  <th className="py-3 px-4">Proprietario</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">Dettagli Tecnici</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242c3d]">
                {MEMORY_MAP.map((m) => (
                  <tr key={m.range} className="hover:bg-[#1c2333]">
                    <td className="py-2.5 px-4 font-mono text-[#d2a8ff] whitespace-nowrap tabular-nums">
                      {m.range}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-medium whitespace-nowrap ${
                        m.owner === 'Engine'
                          ? 'text-[#7ee787]'
                          : m.owner === 'Gioco'
                          ? 'text-[#ffa657]'
                          : 'text-[#79c0ff]'
                      }`}
                    >
                      {m.owner}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-white whitespace-nowrap">{m.purpose}</td>
                    <td className="py-2.5 px-4 text-[#c9d1d9]">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
