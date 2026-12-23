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
