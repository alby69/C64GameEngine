import type { AssemblyError } from '../utils/acmeAssembler';

export interface HumanAcmeError {
  original: string;
  summary: string;
  hint: string;
  manifestHint?: string;
}

const ACME_RULES: {
  pattern: RegExp;
  summary: (m: RegExpMatchArray) => string;
  hint: string;
  manifestHint?: string;
}[] = [
  {
    pattern: /simbolo non definito|symbol not defined|unresolved symbol/i,
    summary: () => 'Manca la definizione di una label o costante usata nel codice.',
    hint: 'Verifica di aver incluso il file *_config.inc o il modulo engine richiesto (es. ENGINE_USE_SID = 1).',
    manifestHint: 'Controlla i componenti/moduli abilitati nel manifest.',
  },
  {
    pattern: /file non trovato|file not found|cannot open/i,
    summary: () => 'File sorgente incluso (!src) non trovato nel progetto.',
    hint: 'Assicurati che il prefisso del progetto corrisponda ai nomi dei file (<prefix>_config.inc, <prefix>_sprites.asm).',
    manifestHint: 'Verifica il campo "prefix" o rigenera i file dal manifest.',
  },
  {
    pattern: /branch out of range|salto relativo troppo lontano/i,
    summary: () => 'Un salto condizionale (BEQ/BNE/BCC/BCS) supera ±127 byte.',
    hint: 'Sostituisci il salto lungo con un branch inverso seguito da JMP al bersaglio.',
  },
  {
    pattern: /duplicate|gi[aà] definito|redefined|already defined/i,
    summary: () => 'Una label o costante è definita due volte nello stesso namespace.',
    hint: 'Usa sempre il prefisso univoco del gioco davanti ai simboli globali o usa label locali con il punto (.loop).',
    manifestHint: 'Cambia il campo "prefix" se entra in conflitto con un altro gioco.',
  },
  {
    pattern: /zero page|indirizzamento.*fuori|range|overflow|out of range/i,
    summary: () => 'Valore numerico o indirizzo fuori dall’intervallo ammesso (8 o 16 bit).',
    hint: 'Un valore immediato (#) deve stare tra 0 e 255 ($00-$FF); le coordinate sprite X superiori a 255 richiedono il bit MSB ($D010).',
    manifestHint: 'Verifica coordinate X/Y dei componenti o parametri di velocità.',
  },
  {
    pattern: /syntax|sintassi|unexpected token|istruzione sconosciuta|unknown opcode/i,
    summary: () => 'Istruzione 6502 o direttiva ACME scritta in formato non riconosciuto.',
    hint: 'Controlla i due punti dopo le label, il simbolo # per i valori immediati o il prefisso $ per gli esadecimali.',
  },
  {
    pattern: /sovrapposizione|overlap|segment/i,
    summary: () => 'Due blocchi di codice o dati occupano gli stessi indirizzi in memoria C64.',
    hint: 'Sposta gli sprite a $2000, il charset a $3000 e lascia il programma principale a partire da $0801.',
    manifestHint: 'Riduci il numero di asset o verifica gli indirizzi di caricamento.',
  },
  {
    pattern: /!byte|!word|!scr|stringa/i,
    summary: () => 'Errore nella tabella dati (!byte, !word o !scr).',
    hint: 'Ricorda che su ACME le stringhe !scr vanno tra virgolette e terminate con , 0 per le routine di testo.',
  },
  {
    pattern: /!ifdef|!else|!endif|condizionale/i,
    summary: () => 'Blocco condizionale !ifdef non chiuso o malformato.',
    hint: 'Ogni !ifdef aperto deve terminare con una riga contenente il blocco chiuso tra graffe { ... }.',
  },
  {
    pattern: /nessun byte|empty|no output|entry/i,
    summary: () => 'Il file principale non ha prodotto byte eseguibili in output.',
    hint: 'Inserisci almeno "* = $0801" e la chiamata a "!basic" o alla routine iniziale.',
  },
];

export function translateAcmeError(err: Pick<AssemblyError, 'file' | 'line' | 'message'>): HumanAcmeError {
  const raw = err.message || 'Errore sconosciuto di assemblaggio.';
  for (const rule of ACME_RULES) {
    const match = raw.match(rule.pattern);
    if (match) {
      return {
        original: `${err.file}:${err.line} — ${raw}`,
        summary: rule.summary(match),
        hint: rule.hint,
        manifestHint: rule.manifestHint,
      };
    }
  }
  return {
    original: `${err.file}:${err.line} — ${raw}`,
    summary: raw,
    hint: `Controlla la riga ${err.line} del file ${err.file} o verifica i campi del manifest.`,
  };
}
