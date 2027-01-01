# Major Laser

## Wat het is
Een eenvoudiger en duidelijker programma dan LightBurn om een Chinese diodelaser (USB, GRBL) aan te sturen, met een eigen tabblad voor een kleine CNC-frees (GRBL). Hobby, kleinschalig, voor Jesse.

## Gebruikers en situatie
Alleen Jesse. De laser bedienen gaat via een Windows- of Mac-laptop met een USB-kabel, in Chrome of Edge. Op de iPhone kun je instellen, ontwerpen klaarzetten, volgen, pauzeren en stoppen. Grote knoppen.

## Live
- Productie: https://majorlaser.djez.app (ook https://major-laser.jesseboontje-1aa.workers.dev, Worker `major-laser`)
- Test: https://major-laser-preview.jesseboontje-1aa.workers.dev (Worker `major-laser-preview`, eigen database)
- Cloudflare-account: Jesseboontje@hotmail.com (1aaa91af61ee9076f80653f8a1a554d7), privé
- GitHub: JesseBoontje/Major-laser (nu openbaar, Jesse zet hem later op privé)

## Techniek
- Webapp zonder bouwstap: `public/` (HTML, CSS, JS), installeerbaar (manifest + service worker).
- Server: één Cloudflare Worker (`src/worker.js`) die de bestanden uit `public/` meelevert en de API doet. Nieuwe bestanden in `public/` ook in `src/worker.js` opnemen.
- Online zetten: `wrangler deploy --env preview` (test) en `wrangler deploy` (live), vanuit Claude met de Cloudflare-sleutel van de omgeving Default. Pages lukte niet: het uploaden van bestanden botst met de beveiliging van de Claude-omgeving.
- Database: Cloudflare D1. Productie `major-laser`, previews `major-laser-preview` (zie `wrangler.toml`). Schema in `migrations/`.
- Laser: Web Serial (alleen Chrome/Edge op een computer) met GRBL G-code.
- Later: een wifi-kastje (Raspberry Pi of ESP32) tussen laser en wifi.

## Ontwerp
Licht dashboard: grond #F3F2EE, witte panelen, tekst #23272D, oranje #FF6A13 voor laser en START, rood #E5241B alleen voor STOP. IBM Plex Sans, en IBM Plex Mono voor cijfers. Geen AI-uitstraling: geen kleurverlopen, geen gloed. Ontwerp: https://claude.ai/artifact/MB2wJcg45ih6aLUswBaMpR

**Gekozen uiterlijk: ontwerp A, zie docs/ontwerp-a.md.** Stap 1 tot en met 6 en hoofdstuk 6 van de bouwopdracht (delen 1 tot en met 4) staan live (31-12-2026); niet getest op een echte machine. Waar het afwijkt van de regel hierboven gaat ontwerp A voor.

Schermteksten volgens de skill ai-slop-schrappen. De app opent op Start: beide machines schuin van boven, op schaal, met het echte ontwerp erop (`public/js/dashboard.js`).

## Verder bouwen
Zie docs/restklussen.md (bouwbeschrijving voor een LLM) en tests/README.md.

## Bolle vormen en koppeling met Claude
- Bolle vorm: STEP of STL inladen bij Frezen, bolfrees 6 mm. Het model zit als hoogtekaart in het ontwerp (`public/js/bol.js`).
- MCP op `/mcp` (`src/mcp.js`, inloggen met mailcode, `src/mcp-toegang.js`). Krijgt de app er iets bij, werk dan ook `src/mcp.js` bij (gereedschap, uitleg, VERSIE). De MCP mag nooit iets kunnen starten.

## Vaste regels
- Nooit direct op main. Volg de skill functie-bouwen.
- Geen geheime sleutels in de repo.
- Rekenwerk (maten, tijden) altijd narekenen met een voorbeeld uit de praktijk.
- AI mag nooit de laser of de frees starten. Starten alleen op de laptop bij de machine.
- Laser en frees nooit door elkaar: de laser werkt met `$32=1`, de frees met `$32=0`. De app weigert te starten als dat niet klopt.

## Beslissingen
- 2027-01-01: delen = de ander krijgt een eigen kopie. Jesse laat zelf mensen toe (Meer, Mensen; tabel `mensen`); zij zien alleen eigen spullen (id in de database begint met `adres|`). MCP blijft alleen voor de eigenaar.
- 2027-01-01: automatisch bewaren blijft; 'Opslaan als' zet het origineel terug zoals het geopend is.
- 2026-12-31: Jesse gaf akkoord om ontwerp A, Frezen en het foutherstel live te zetten. Terug kan: `wrangler rollback a503b2a1-e76a-48cd-a4ad-ebde030f5693`. Reservekopie van de opslag in de projectmap onder reservekopie/.
- 2026-12-31: geen afvinklijstje voor START (Jesse liet het weghalen). De controles op machine, stand, maat en nulpunt blijven.
- 2026-12-31: Jesse koos ontwerp A als uiterlijk (docs/ontwerp-a.md). Bouwen pas na akkoord.
- 2026-12-31: eigen inlog in de app (code per mail via Cloudflare, zoals Frits en Panklaar), niet Cloudflare Access: dat staat niet aan op het account en zou betaalgegevens vragen. Adressen staan als geheim `TOEGESTAAN` bij de Worker, nooit in de repo.
- 2026-12-30: frees erbij in een eigen tabblad, werkwijze van EZ-CAM (tekening, bewerkingen, controleren, frezen). Voorbeeldmachine: VEVOR 300W, 400 × 400 × 60 mm; definitieve keuze volgt.
- 2026-12-30: ClipperLib (Boost-licentie) voor het verschuiven van freesbanen.
- 2026-12-04: webapp voor Windows en Mac, diodelaser met USB.
- 2026-12-05: database bij Cloudflare (D1), inloggen met mailcode.
- 2026-12-05: eerst zonder wifi-kastje, later toe te voegen.
- 2026-12-05: licht ontwerp gekozen.
- 2026-12-05: Worker in plaats van Cloudflare Pages, omdat Pages-uploads vanuit de Claude-omgeving niet lukken.
