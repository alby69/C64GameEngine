# Valutazione delle Fonti Online di Asset C64 (R3.7)

Questo documento riassume la valutazione tecnica e legale delle principali fonti online di asset grafici e audio per Commodore 64, definendo quali fonti sono ammesse nel catalogo `assets/catalog.json` e nel fetcher sicuro (`src/utils/safeAssetFetch.ts`).

| Fonte | Tipologia Asset | Stato Legale / Licenze | Policy C64GameEngine |
|---|---|---|---|
| **OpenGameArt.org (collezione C64)** | Sprite, tileset, font, audio SFX | Licenze esplicite (`CC0`, `CC-BY 3.0/4.0`, `CC-BY-SA 4.0`) per singolo pacchetto | **Ammessa in allow-list HTTPS.** Importabile con verifica licenza e attribuzione automatica in `CREDITS.txt`. |
| **Style64.org** | Font PETSCII / `C64 Pro`, palette, documentazione | Open Font / Public Domain / CC0 per risorse pubblicate | **Ammessa in allow-list HTTPS** per dataset esplicitamente marcati CC0/PD. |
| **itch.io (asset pack pixel art C64)** | Sprite sheet, tileset, mockup | Variabile: molti pack gratuiti hanno licenza custom (`restricted-terms` o non commerciale) | **Solo su conferma esplicita.** Richiede verifica manuale e flag `restricted-terms` se non CC0/CC-BY. |
| **CSDb (Commodore 64 Scene Database)** | Demo, sprite rip, charset di scena, `.prg` | Opere della demoscene protette da diritto d'autore degli autori salvo diversa indicazione | **Esclusa dallo scraping automatico.** Consentito solo riferimento informativo o asset con consenso esplicito dell'autore. |
| **C64GFX / Lemon64** | Screenshot, gallerie storiche di giochi commerciali | Copyright degli editori originali (non riutilizzabili) | **Esclusa per asset di gioco.** Usabile esclusivamente come riferimento visivo o studio storico. |
| **HVSC (High Voltage SID Collection)** | Brani `.sid` classici (oltre 58.000 tracce) | Copyright dei compositori originali; distribuzione non commerciale archiviata | **Non inclusa nei giochi esportati** senza licenza dell'autore; lo Studio usa i 24 preset originali/CC0 interni (`sidAudio.ts`). |

## Requisiti di sicurezza per il fetch remoto (`safeAssetFetch.ts`)
1. **Solo HTTPS:** qualunque URL `http://`, `file://`, `ftp://` o `data:` viene rifiutato.
2. **Allow-list domini:** consentiti solo domini verificati (`opengameart.org`, `style64.org`, `raw.githubusercontent.com`).
3. **Protezione anti-SSRF:** blocco esplicito di `localhost`, `.local`, IP loopback (`127.*`), link-local (`169.254.*`), RFC1918 (`10.*`, `192.168.*`, `172.16-31.*`) e IPv6 privati (`::1`, `fc00:`, `fe80:`).
4. **Limiti dimensione & timeout:** timeout massimo `8000ms`, payload massimo `2 MB`, verifica stretta del `Content-Type` (`image/png`, `application/json`, `application/octet-stream`).
5. **Licenza obbligatoria:** nessun asset remoto entra in export pubblico senza licenza dichiarata e tracciata (`LIC-001`..`LIC-003`).
