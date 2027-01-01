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

## 30-12-2026 Fouten hersteld en tabblad Frezen – gebouwd, nog niet op de testlink of live
Getest met een nagebootste laser en frees op iPhone- en laptopformaat, niet met een echte machine.
- Storing, alarm, herstart of losse kabel stopt de taak; het logboek zegt "storing".
- Volle opslag: het ontwerp gaat naar de database, of er staat eerlijk dat het niet bewaard is.
- Werkgebied instelbaar; START blijft dicht als het ontwerp er niet op past.
- Gaten voor buitenranden, per laag. Gewiste materialen verdwijnen op elk apparaat. Het scherm blijft aan tijdens een taak.
- Telefoon: één paneel tegelijk (Maten, Lagen, Kop, Taak).
- Frezen: eigen ontwerp, hout, frezenbak, Contour / Kamer / Boren, lipjes, simulatie, proefloop in de lucht, freeswissel per ronde, verplichte nulpunten, controle op laser- of freesstand.
- Som: zie docs/plan-frezen.md. Een contour van 100 × 60 mm meet in de simulatie 99,9 × 59,9 mm bij een raster van 0,16 mm.
Vóór het uitrollen: `migrations/0002_machines_frezen.sql` uitvoeren op beide databases.
Nog niet: inloggen (Cloudflare-sleutel ontbreekt in deze omgeving), DXF, vlakken, V-groef, meetplaatje voor Z, 3D, eerste proef op een echte machine.

## Dashboard – gebouwd op 31-12-2026, nog niet op de testlink
- De app opent op het dashboard: laser en frees van boven, op dezelfde schaal, met het echte ontwerp erop. Tijdens een taak beweegt de brug mee en staan voortgang en pauze erbij.
- Letterfout hersteld: bij sommige letterhoogtes viel een letter weg. Tekst die eerder is geplaatst en een letter mist: Aanpassen en opnieuw Plaatsen.

## Bolle vormen en koppeling met Claude (1-1-2027) – op de testlink
- Rekenvoorbeeld: halve bol straal 25 mm, bolfrees 6 mm. Op 15 mm uit het midden hoort 25 - √(625 - 225) = 5 mm diep; de simulatie geeft 4,98. Nergens meer dan 0,02 mm te diep, hooguit 0,21 mm te veel.
- Halve gans 98,6 × 100 × 18 mm: ± 1,5 uur, hout 22 mm.
- Niet getest op een echte frees.
