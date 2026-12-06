# Voortgang Major Laser

## Fase 1 Plan – af
docs/plan-major-laser.md

## Fase 2 Ontwerp – af
Licht dashboard voor laptop en iPhone gekozen (zie CLAUDE.md).

## Fase 3 Fundering – bezig
Af:
- Databases major-laser en major-laser-preview aangemaakt, met tabellen.
- App-basis: menu, statusscherm (app, database, USB), installeerbaar, opent zonder internet.
- Lokaal getest op laptop- en iPhone-formaat: werkt, geen fouten.
- Live: https://major-laser.jesseboontje-1aa.workers.dev, test: https://major-laser-preview.jesseboontje-1aa.workers.dev. Beide gecontroleerd: database verbonden.

Open:
- Hoofdversie main aanmaken in GitHub (Claude kreeg hier geen toestemming voor van de beveiliging; Jesse gaf wel akkoord).
- Inloggen via Cloudflare Access instellen.
- Claude-project voor deze app.

## Fase 4 Kern – live (6-12-2026, akkoord Jesse)
Af (getest met een nagebootste GRBL-laser, laptop- en iPhone-formaat):
- Tekenen: rechthoek, cirkel, SVG inladen, kopie, wissen.
- Verplaatsen (slepen of maten), verschalen (hoekgrepen of maten, slotje), draaien, 9 vastpunten.
- Lagen: kleur, soort (lijn, vullen, beide), vermogen, snelheid, herhalen, lijnafstand, aan/uit.
- Laser via USB: verbinden, positie, pijltjes per 1/10/50 mm, ga naar X/Y, nulpunt hier, ontgrendelen.
- Startpunt: waar de kop staat (met 9 vastpunten) of vast nulpunt.
- Proefloop zonder licht en met zacht licht, START, PAUZE/VERDER, STOP (ook spatie), voortgang en tijd vooraf.
- Ontwerpen worden automatisch bewaard (apparaat + database), ontwerpenlijst, logboek per taak.
Nog niet (fase 5): tekst, DXF, foto's, materialen, proefkaart, logboek-filters, live volgen op iPhone, slim op de plaat, AI-koppeling.
Niet getest: een echte laser (alleen nagebootst).

## Fase 5 Uitbreiding – bezig (alles tot en met onderdelen herkennen live op 6-12-2026)
Live sinds 6-12-2026: materialen en proefkaart.
Op de testlink (getest met nagebootste laser, iPhone-formaat, geen fouten):
- Inzoomen: knoppen + en −, Werkstuk, Alles; knijpen met twee vingers, schuiven met één vinger, muiswiel.
- Proefmodus: de kop beweegt vloeiend, niet meer van punt naar punt.
- Tekst met 6 lettertypes (strak, vet, schreef, smal, handschrift, stencil), letterhoogte in mm, achteraf aan te passen.
- Foto graveren: Jarvis, Stucki, Floyd-Steinberg, Atkinson, zwart-wit, grijstinten; helderheid, contrast, negatief, voorbeeld. Eigen laag Foto. Tijd nagerekend: 80×60 mm foto ± 5 min.
- Foto bijsnijden met een kader; maat blijft op schaal (nagerekend: 75% uitsnede van 36,96 × 80 mm = 27,72 × 60 mm).
- Onderdelen herkennen: foto omzetten naar losse delen met lijnen (gaten blijven bij hun deel), tikken = één deel kiezen, Meerdere kiezen, Alles kiezen.
Eerder:
Af (getest met nagebootste laser, iPhone-formaat, geen fouten):
- Materialen: aanmaken, bewerken, wissen, met instellingen voor graveren en snijden. Gedeeld via de database.
- Materiaal kiezen bij een ontwerp zet de lagen meteen op die instellingen.
- Proefkaart: raster met vermogen x snelheid, elk vakje met eigen instelling, waarden erbij gegraveerd. Voorbeeld 5x5: ca. 79 x 77 mm, ± 12 min.
- Foto van de proefkaart toevoegen, mooiste vakje kiezen: het materiaal krijgt die instelling.
Nog te doen: DXF, extra vulpatronen, logboek-filters, live volgen op iPhone, nulpunt bewaren, slim op de plaat, AI-koppeling.
