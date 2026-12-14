import type { GameFamilyId } from './legoRegistry';

export interface GoldenPromptCase {
  id: string;
  prompt: string;
  expectedFamily: GameFamilyId;
  expectMinSprites?: number;
  expectColorHint?: number;
}

export const GOLDEN_PROMPTS: GoldenPromptCase[] = [
  // Shooter (6)
  { id: 'gp-01', prompt: 'Sparatutto spaziale veloce con navicella ciano e ondate aliene', expectedFamily: 'shooter' },
  { id: 'gp-02', prompt: 'Gioco difesa pianeta con laser e invasori verdi dallo spazio', expectedFamily: 'shooter' },
  { id: 'gp-03', prompt: 'Arena asteroidi con astronave bianca che spara proiettili', expectedFamily: 'shooter' },
  { id: 'gp-04', prompt: 'Shooter galassia stile arcade con UFO bonus e scudo blu', expectedFamily: 'shooter' },
  { id: 'gp-05', prompt: 'Cannone laser giallo contro stormo di alieni rossi', expectedFamily: 'shooter' },
  { id: 'gp-06', prompt: 'Difesa stellare rapida con fuoco continuo e punteggio alto', expectedFamily: 'shooter' },

  // Platformer (6)
  { id: 'gp-07', prompt: 'Platformer con eroe rosso che salta sui barili su piattaforme', expectedFamily: 'platformer' },
  { id: 'gp-08', prompt: 'Gioco a piattaforme stile Donkey Kong con scale e salti', expectedFamily: 'platformer' },
  { id: 'gp-09', prompt: 'Salta tra travetti e raccogli bonus in un platformer retrò', expectedFamily: 'platformer' },
  { id: 'gp-10', prompt: 'Eroe arancione con salto alto in stage fisso pieno di nemici', expectedFamily: 'platformer' },
  { id: 'gp-11', prompt: 'Platformer castello con cavalieri e ostacoli che rotolano', expectedFamily: 'platformer' },
  { id: 'gp-12', prompt: 'Avventura a piattaforme a schermata fissa con 4 vite', expectedFamily: 'platformer' },

  // Crosser (6)
  { id: 'gp-13', prompt: 'Rana verde che attraversa 3 corsie di traffico veloce e fiume', expectedFamily: 'crosser' },
  { id: 'gp-14', prompt: 'Gioco attraversamento strada con auto veloci e tronchi sul fiume', expectedFamily: 'crosser' },
  { id: 'gp-15', prompt: 'Frogger classico con movimento in 4 direzioni su corsie', expectedFamily: 'crosser' },
  { id: 'gp-16', prompt: 'Attraversa l autostrada evitando macchine rosse fino alla meta', expectedFamily: 'crosser' },
  { id: 'gp-17', prompt: 'Corsa tra corsie parallele con rana gialla e tartarughe', expectedFamily: 'crosser' },
  { id: 'gp-18', prompt: 'Sfida traffico urbano stile frog arcade con 5 vite', expectedFamily: 'crosser' },

  // Paddle (6)
  { id: 'gp-19', prompt: 'Ping pong veloce blu contro il computer con pallina bianca', expectedFamily: 'paddle' },
  { id: 'gp-20', prompt: 'Sfida pong arena classica con due racchette e rimbalzo', expectedFamily: 'paddle' },
  { id: 'gp-21', prompt: 'Tennis tavolo retrò con pallina rapida e suoni blip', expectedFamily: 'paddle' },
  { id: 'gp-22', prompt: 'Arena racchetta verticale contro avversario CPU su sfondo nero', expectedFamily: 'paddle' },
  { id: 'gp-23', prompt: 'Match ping pong C64 con racchette ciano e punteggio al centro', expectedFamily: 'paddle' },
  { id: 'gp-24', prompt: 'Pong veloce da sala giochi con effetto rimbalzo su bordi', expectedFamily: 'paddle' },

  // Arcade (6)
  { id: 'gp-25', prompt: 'Esplorazione labirinto arcade in 4 direzioni con gemme e bonus', expectedFamily: 'arcade' },
  { id: 'gp-26', prompt: 'Avventura caverne con esploratore viola che raccoglie tesori', expectedFamily: 'arcade' },
  { id: 'gp-27', prompt: 'Gioco raccolta monete in arena libera con fantasmi inseguitori', expectedFamily: 'arcade' },
  { id: 'gp-28', prompt: 'Arcade retrò minimalista con movimento libero e timer bonus', expectedFamily: 'arcade' },
  { id: 'gp-29', prompt: 'Labirinto sotterraneo con torcia gialla e nemici veloci', expectedFamily: 'arcade' },
  { id: 'gp-30', prompt: 'Gioco esplorazione dungeon a schermate con chiavi e punteggio', expectedFamily: 'arcade' },

  // Breakout (R6.2) (3)
  { id: 'gp-31', prompt: 'Breakout arcade con muro di mattoni colorati e barra ciano', expectedFamily: 'breakout' },
  { id: 'gp-32', prompt: 'Arkanoid classico con palla veloce che rompe mattoni gialli', expectedFamily: 'breakout' },
  { id: 'gp-33', prompt: 'Gioco brick breaker con racchetta orizzontale e rimbalzi blip', expectedFamily: 'breakout' },

  // Puzzle (R6.3) (3)
  { id: 'gp-34', prompt: 'Puzzle match-3 colorato su griglia con cursore bianco e combo', expectedFamily: 'puzzle' },
  { id: 'gp-35', prompt: 'Gioco a blocchi stile tetris con eliminazione gemme e punti', expectedFamily: 'puzzle' },
  { id: 'gp-36', prompt: 'Rompicapo griglia colorata C64 con blocchi da allineare', expectedFamily: 'puzzle' },

  // Scrolling Shooter (R6.4) (3)
  { id: 'gp-37', prompt: 'Sparatutto a scorrimento laterale con starfield e caccia blu', expectedFamily: 'scrolling-shooter' },
  { id: 'gp-38', prompt: 'Scrolling shooter veloce stile R-Type con laser e ondate nemiche', expectedFamily: 'scrolling-shooter' },
  { id: 'gp-39', prompt: 'Shmup a scorrimento orizzontale con astronave ciano e fuoco continuo', expectedFamily: 'scrolling-shooter' },

  // Maze Collector (R6.5) (3)
  { id: 'gp-40', prompt: 'Gioco stile Pac-Man in labirinto con muri e gemme gialle', expectedFamily: 'maze' },
  { id: 'gp-41', prompt: 'Boulder Dash con pillole da raccogliere e guardiani nel labirinto', expectedFamily: 'maze' },
  { id: 'gp-42', prompt: 'Maze collector classico con muri blu e fantasmini rossi', expectedFamily: 'maze' },

  // Scrolling Platformer (R6.6) (3)
  { id: 'gp-43', prompt: 'Platformer a scorrimento orizzontale con salto parabolico e monete', expectedFamily: 'scrolling-platformer' },
  { id: 'gp-44', prompt: 'Gioco side-scroller stile corridore veloce su piattaforme verdi', expectedFamily: 'scrolling-platformer' },
  { id: 'gp-45', prompt: 'Piattaforme a scorrimento continuo Sky Runner con ostacoli rossi', expectedFamily: 'scrolling-platformer' },

  // Top-Down Racing (R6.7) (3)
  { id: 'gp-46', prompt: 'Corse dall alto F1 con monoposto rossa su pista scorrevole', expectedFamily: 'racing' },
  { id: 'gp-47', prompt: 'Gioco top-down racing veloce Turbo GP con sorpassi e cordoli', expectedFamily: 'racing' },
  { id: 'gp-48', prompt: 'Sfida autodromo Formula 1 dall alto evitando auto rivali', expectedFamily: 'racing' },

  // Top-Down Adventure (R6.8) (3)
  { id: 'gp-49', prompt: 'Avventura top-down a schermate stile Zelda con stanze collegate', expectedFamily: 'adventure' },
  { id: 'gp-50', prompt: 'Quest of Sidonia multi-stanza con guardiani e chiavi segrete', expectedFamily: 'adventure' },
  { id: 'gp-51', prompt: 'Avventura a schermate con esploratore verde e tesori nascosti', expectedFamily: 'adventure' },

  // Sports / Combat (R6.9) (3)
  { id: 'gp-52', prompt: 'Gioco combattimento arena 1v1 contro sfidante CPU con onde', expectedFamily: 'sports' },
  { id: 'gp-53', prompt: 'Sfida sport calcio o duello rapido contro avversario CPU', expectedFamily: 'sports' },
  { id: 'gp-54', prompt: 'Torneo karate e duello cyber 1v1 con colpi laser nell arena', expectedFamily: 'sports' },
];
