# Major Laser – gekozen uiterlijk: ontwerp A (voor een LLM)

Jesse koos richting A op 31-12-2026 en zei over het uitgewerkte ontwerp: "Zover ik nu kan bepalen ziet het er goed uit, aanpassingen komen bij gebruik verwacht ik." Bouw dus in kleine stappen die later makkelijk te wijzigen zijn.

Jesse gaf op 31-12-2026 akkoord om te bouwen, eerst op de testlink. **Stap 1 (stijl, letters, pictogrammen, navigatie), 2 (Start, Ontwerpen), 3 (Laser) en 4 (Frezen) zijn gebouwd**; de rest nog niet. Het dashboard uit pull request 2 is de eerste versie, die Jesse niet mooi genoeg vond. Ontwerp A komt daarvoor in de plaats.

## Waar staat het
- Klikbaar ontwerp (alleen voor Jesse): https://claude.ai/artifact/FtRfXQJEKhDov9m8ezUk2N
- Bron en plaatjes: `/mnt/project-files/dashboard/ronde4/` in de projectmap. `index.html` is alle schermen, `drie.js` het 3D-venster, `modellen.js` de vier STEP-modellen van Jesse.
- **Zet `modellen.js` en de STEP-bestanden niet in deze repository.** Die is openbaar.

Het klikbare ontwerp is leidend voor het uiterlijk. Waar dit document of de werkende app iets over veiligheid zegt, gaat dat voor.

## Uitgangspunten
1. **De machine of het werkstuk is het beeld.** Schuin van boven getekend, met hout erop. Eén groot beeld per scherm, bediening eronder (iPhone) of ernaast (laptop).
2. **Iets staat er één keer.** Schermteksten volgens de skill ai-slop-schrappen.
3. **Eén donkere hoofdknop per scherm.**
4. **Pictogrammen laten zien wat eruit komt**: een blokje hout met een kamer, gaten of een rand. Zelf getekend, geen losse set erbij halen.

## Stijl
| Wat | Waarde |
|---|---|
| Grond, tweede band | `#F3F2EE`, `#E9E6DE` |
| Tekst, zachte tekst | `#23272D`, `#5F656C` |
| Lijn | `#DDDAD2` |
| Oranje | `#FF6A13`: laser, START, nulpunt, gekozen bewerking |
| Rood | `#E5241B`: alleen STOP |
| Hout in pictogrammen | `#E6CDA2`, `#B98F58`, `#9A7343` |
| Gebrand in hout | `#5A3418` |

- Letter: IBM Plex Sans in 400, 500, 600 en 700, ook voor cijfers. Dit vervangt IBM Plex Mono. In `public/fonts/` staan nu alleen 400 en 700: 500 en 600 toevoegen, niet van Google laden.
- Koppen 27, 22 en 17 px. Tekst 16 px, bijtekst 15 px.
- Knoppen minstens 44 px hoog, hoofdknop 52, START 60.
- Houtfoto's `berk.jpg` en `eik.jpg` zijn zelf gemaakt, dus vrij te gebruiken.
- Geen kleurverlopen, geen gloed, geen schaduw onder panelen.

## Indeling
- **iPhone:** vijf knoppen onderaan: Start, Laser, Frezen, Ontwerpen, Meer. Inhoud hooguit 460 px breed.
- **Laptop (vanaf 900 px):** dezelfde knoppen links in een balk van 104 px. Op werkschermen een groot beeld met rechts een paneel van 420 px.
- **Draait er iets:** op elke pagina een balk bovenaan met de voortgang en STOP. Op het scherm van die machine zelf staan Pauze en STOP groot.

| Scherm | Inhoud |
|---|---|
| Start | Laser en Frees als tekening, met het laatste ontwerp, de tijd en de knop Verder |
| Laser | Tekenen, Instellen, Draaien |
| Frezen | Tekenen, Bewerken, Draaien |
| Ontwerpen | Alles met plaatje. Filter: Alles, Laser, Frees, 3D. Knop Nieuw |
| 3D-model | Bekijken, Nulpunt |
| Meer | Materialen, Proefkaarten, Freesjes, Logboek |

## 3D-model (hoort bij 6.4 en 6.5 van de bouwbeschrijving)
- Eén vinger draait, twee vingers schuiven en zoomen. Knoppen Schuin, Boven, Voor, Rechts.
- **Bekijken:** maatlijnen aan het model, zoals op een werktekening. Tik op een bewerking en de vlakken worden oranje.
- **Nulpunt:** Hoek, Midden of zelf een wit punt aantikken. Verschuiven met plus en min, een getal, of slepen aan een pijl. Per as staat erbij van waar tot waar het werkstuk loopt.
- **Kwartslag:** om X of Y ligt het hout anders. Om Z draaien alleen de assen.
- **Te hoog:** werkstuk plus 5 mm heffen mag niet boven de slag in Z komen (nu 60 mm). Anders melden, en later in de app START weigeren.
- `drie.js` doet dit zonder three.js, met driehoeken die `occt-import-js` uit een STEP-bestand haalt. Bruikbaar als begin.
- In het ontwerp zijn de bewerkingen per model met de hand ingevuld. Zelf herkennen moet nog gebouwd worden.

**Sommen uit het ontwerp, Zijkant 238 × 35 × 8 mm:**

| Handeling | X | Y | Z |
|---|---|---|---|
| Nulpunt Hoek | 0 tot 238 | 0 tot 35 | −8 tot 0 |
| Nulpunt Midden | −119 tot 119 | −17,5 tot 17,5 | −8 tot 0 |
| Midden, daarna X 1 mm verder | −120 tot 118 | −17,5 tot 17,5 | −8 tot 0 |
| Hoek, daarna 90° om Z | 0 tot 35 | −238 tot 0 | −8 tot 0 |
| Hoek, daarna kwartslag om Y | 0 tot 8 | 0 tot 35 | −238 tot 0, en de melding "te hoog" |

## Wat de app al kan en niet mag verdwijnen
Het ontwerp toont niet alles. Geef dit een plek in dezelfde stijl:
- Laser: verbinden, zoomen, meer lagen, foto bewerken, proefloop, ontgrendelen, proefmodus.
- Frezen: bewerking instellen, simuleren, wissel van freesje per ronde, X/Y-nul en Z-nul apart. Het ontwerp heeft maar één knop "Zet hier op nul"; voor de frees blijven het er twee.
- Verder: werkgebied instellen, houtmaat, meldingen, werken zonder internet.
- START staat alleen op de laptop. Jesse liet op 31-12-2026 de drie vinkjes uit het ontwerp weghalen: niet bouwen. De controles die er al waren (zoals `$32` en bij de frees het nulpunt) blijven.

## Volgorde
1. Stijl, letters, pictogrammen en navigatie. Alle bestaande functies blijven werken.
2. Start en Ontwerpen.
3. Laser: Tekenen, Instellen, Draaien.
4. Frezen: Tekenen, Bewerken, Draaien.
5. Meer: Materialen, Proefkaarten, Freesjes, Logboek.
6. 3D-model, samen met 6.4 en 6.5.

Na elke stap een testlink voor Jesse.

**Klaar als:** elk scherm klopt met het klikbare ontwerp op iPhone 13-formaat, op 320 px breed en op 1366 × 768; niets breder is dan het scherm; alle tests in `tests/` slagen; en bestaande ontwerpen van Jesse nog openen.

## Nog niet gecontroleerd
- Draaien en zoomen op een echte iPhone.
- Het klikbare ontwerp stuurt geen machine aan.
