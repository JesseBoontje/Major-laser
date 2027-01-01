# Tests

Browsertests met Playwright. Ze gebruiken de ingebouwde **proefmodus** (nagebootste GRBL-laser, `public/js/nep-laser.js`) of `tests/nep-grbl.js` (nep Web Serial-poort). Er is geen echte laser nodig.

## Draaien
1. Lokale server: `npx wrangler dev --port 8788 --local-upstream localhost:8788`, met `GEEN_INLOG=1` in `.dev.vars` (alleen op de eigen computer; inloggen staat dan uit). Voor `inloggen.js` juist `TOEGESTAAN=test@example.com` in `.dev.vars`, zie bovenaan dat bestand.
   Database (eerst één keer de lokale database: `npx wrangler d1 execute major-laser --local --file migrations/0001_basis.sql`, daarna hetzelfde met `0002_machines_frezen.sql` en `0003_inloggen.sql`, `0004_mcp.sql`, `0005_mensen.sql` en `0006_bestanden.sql`).
2. Per test: `node tests/<naam>.js [map-voor-schermafbeeldingen]`. Andere server: `BASIS=https://... node tests/<naam>.js`.
3. Playwright moet vindbaar zijn (`npm i playwright` of `NODE_PATH=$(npm root -g)`).

## Wat ze controleren
| Test | Controleert |
|---|---|
| inloggen.js | code per mail, eenmalig, maximaal 5 pogingen en 3 codes per kwartier, uitloggen, niets te lezen of te wissen zonder inlog |
| laptop-en-iphone.js | tekenen, maten, SVG inladen, verbinden (nep), pijltjes, nulpunt, proefloop, start/pauze/stop, logboek, ontwerpen bewaren; iPhone-weergave |
| proefmodus-iphone.js | proefmodus op iPhone-formaat: pijltjes, ga naar, proefloop, pauze, stop, logboek |
| materialen-proefkaart.js | materiaal maken, proefkaart maken, foto erbij, vakje kiezen → materiaal, materiaal toepassen op lagen |
| tekst-foto-zoom.js | tekst met lettertype, zoomen en knijpen, foto inladen en instellen, vloeiende kop, start en stop |
| onderdelen-herkennen.js | foto bijsnijden, omzetten naar losse delen, één/meerdere/alle delen kiezen |
| storingen-en-opslag.js | storing stopt de taak, volle opslag, werkgebied, gaten eerst, wissen op twee apparaten |
| frees-banen.js | maten, lipjes, kamer met eiland, boren en foutmeldingen van de freesbanen, nagemeten in de simulatie |
| dashboard.js | Start en Ontwerpen: leeg begin, ontwerp op schaal op de machine, lopende taak met pauze en stop, filter en openen, smalle telefoon, offline |
| bol.mjs | bolle vorm met een halve bol van 25 mm: de frees gaat nergens in het model (zonder browser: `node tests/bol.mjs`) |
| mcp.mjs | koppeling met Claude: niets zonder sleutel, alleen claude.ai mag koppelen, maken en wijzigen, starten kan niet |
| nieuw-sluiten.js | Nieuw en Sluiten: vraag bij een ontwerp zonder naam, geen lege "Naamloos" |
| opslaan.js | Opslaan en Opslaan als, twee apparaten op dezelfde database |
| delen.js | mensen toelaten, ieder eigen spullen, kopie sturen, wisselen van account (server als bij inloggen.js) |
| letters.js | elke letter in elk lettertype op 41 hoogtes: niets valt weg, de vorm blijft gelijk |
| frezen-scherm.js | het hele tabblad Frezen in proefmodus, met freeswissel, stop en logboek |

De laatste vijf stoppen met een foutcode als iets niet klopt. Elke andere test print zijn bevindingen en eindigt met `fouten: []` als er geen fouten in de browser waren. Lees de uitvoer, er zijn (nog) geen harde asserts.
