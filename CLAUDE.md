# Major Laser

## Wat het is
Een eenvoudiger en duidelijker programma dan LightBurn om een Chinese diodelaser (USB, GRBL) aan te sturen. Hobby, kleinschalig, voor Jesse.

## Gebruikers en situatie
Alleen Jesse. De laser bedienen gaat via een Windows- of Mac-laptop met een USB-kabel, in Chrome of Edge. Op de iPhone kun je instellen, ontwerpen klaarzetten, volgen, pauzeren en stoppen. Grote knoppen.

## Live
- Productie: nog in te stellen (Cloudflare Pages-project `major-laser`)
- Cloudflare-account: Jesseboontje@hotmail.com (1aaa91af61ee9076f80653f8a1a554d7), privé
- GitHub: JesseBoontje/Major-laser (nu openbaar, Jesse zet hem later op privé)

## Techniek
- Webapp zonder bouwstap: `public/` (HTML, CSS, JS), installeerbaar (manifest + service worker).
- Server: Cloudflare Pages Functions in `functions/`.
- Database: Cloudflare D1. Productie `major-laser`, previews `major-laser-preview` (zie `wrangler.toml`). Schema in `migrations/`.
- Laser: Web Serial (alleen Chrome/Edge op een computer) met GRBL G-code.
- Later: een wifi-kastje (Raspberry Pi of ESP32) tussen laser en wifi.

## Ontwerp
Licht dashboard: grond #F3F2EE, witte panelen, tekst #23272D, oranje #FF6A13 voor laser en START, rood #E5241B alleen voor STOP. IBM Plex Sans, en IBM Plex Mono voor cijfers. Geen AI-uitstraling: geen kleurverlopen, geen gloed. Ontwerp: https://claude.ai/artifact/MB2wJcg45ih6aLUswBaMpR

## Vaste regels
- Nooit direct op main. Volg de skill functie-bouwen.
- Geen geheime sleutels in de repo.
- Rekenwerk (maten, tijden) altijd narekenen met een voorbeeld uit de praktijk.
- AI mag nooit de laser starten. Starten alleen op de laptop bij de laser.

## Beslissingen
- 2026-12-04: webapp voor Windows en Mac, diodelaser met USB.
- 2026-12-05: database bij Cloudflare (D1), inloggen via Cloudflare Access met mailcode.
- 2026-12-05: eerst zonder wifi-kastje, later toe te voegen.
- 2026-12-05: licht ontwerp gekozen.
