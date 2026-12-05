# Plan: Major Laser

## Doel
Een eenvoudiger en duidelijker programma dan LightBurn om een diodelaser aan te sturen. Voor hobbygebruik, kleinschalig, door Jesse.

## Gebruik in de praktijk
- Thuis of in de werkplaats, bij een Chinese diodelaser met USB-aansluiting (GRBL-besturing).
- Bedienen vanaf een Windows- of Mac-laptop via de USB-kabel, in Chrome of Edge.
- Instellen, ontwerpen klaarzetten, volgen en stoppen kan ook op de iPhone.
- Grote knoppen, ook te bedienen met handschoenen.

## Wat het moet kunnen

### Moet (eerste versie)
**Ontwerpen**
- Eenvoudige vormen tekenen: rechthoek, cirkel en tekst.
- Tekeningen inladen: SVG, DXF en plaatjes.
- Elk deel los of samen selecteren en verplaatsen, verschalen en draaien. Met slepen, of met maten in mm en graden. Met een slotje voor vaste verhoudingen.

**Lagen**
- Elke laag is een duidelijke kaart: kleur, snijden of graveren, vermogen en snelheid.
- Kiezen tussen alleen omlijnen, alleen vullen, of allebei.
- Vullen per lijn, in rondjes langs de rand, of kruislings. Lijndichtheid en hoek zijn instelbaar.

**Foto's graveren**
- Standen: zwart-wit, Jarvis, Stucki, halftoon en grijstinten.
- Schuifjes voor helderheid, contrast en negatief.
- Een voorbeeld van het resultaat vooraf.

**Laser bedienen**
- Verbinden via de USB-kabel.
- De positie van de kop altijd in beeld, in mm.
- Naar een coördinaat in mm gaan, of met pijltjes verschuiven per 1 of 10 mm.
- Het nulpunt op drie manieren: vaste hoek van de machine, waar de kop nu staat, of een opgeslagen punt.
- Het ontwerp vastzetten aan 9 punten: hoeken, randen of midden.
- Proefloop: de kop loopt langzaam het kader af met zwak laserlicht, of helemaal zonder licht.
- Start, pauze, verder en stop. De stopknop staat altijd groot in beeld en werkt ook met de spatiebalk.
- De verwachte tijd vooraf.

**Materialen en proefkaart**
- Vaste, aanpasbare instellingen per materiaal.
- Proefkaart: een raster met per vakje een eigen vermogen en snelheid. De stand wordt in elk vakje mee gegraveerd. De kaart krijgt een nummer en een foto in de app. Een gekozen vakje wordt met één tik een materiaalinstelling.

**Logboek**
- Wat er wanneer gesneden is, met welke instelling.
- Met zoeken en filters op onder andere materiaal en datum.

**Database**
- Materialen, proefkaarten, ontwerpen en logboek staan in een database bij Cloudflare. Op iPhone, Windows en Mac is alles hetzelfde.
- Valt de wifi weg, dan werkt de laptop door met een eigen kopie en werkt hij die later bij.
- Op de iPhone: instellen, ontwerpen klaarzetten, de voortgang live volgen, pauzeren en stoppen.

### Mag later
- Onderdelen slim op de plaat leggen, voor minder afval.
- Koppeling met Claude en ChatGPT. De AI maakt een ontwerp en stelt instellingen voor, maar start de laser nooit.
- Wifi-kastje (Raspberry Pi of ESP32, ongeveer 15 tot 25 euro) tussen laser en wifi, zodat bedienen ook vanaf de iPhone kan zonder laptop aan de laser.
- Snijbreedte-correctie, zodat onderdelen precies passen.
- Bruggetjes, zodat onderdelen niet uit de plaat vallen.

## Keuzes van Jesse
- Een webapp voor Windows en Mac.
- Een diodelaser met USB.
- Tekenen en inladen: minimaal en eenvoudig.
- Lagen duidelijker dan in LightBurn, dat soms haperde en onduidelijk was.
- Proefloop: langzaam en met zacht laservermogen.
- Materiaalinstellingen moeten aanpasbaar zijn.
- Een proefkaart waarop je kunt zien welke stand bij welk vakje hoort.
- Tijd vooraf: ja. Kosten: nee, het is hobby en kleinschalig.
- Logboek met zoeken en filters.
- Onderdelen slim op de plaat leggen.
- Grote knoppen.
- Verschillende manieren voor fotograveren, vullen en omlijnen.
- Het nulpunt op meerdere manieren, met naar een coördinaat in mm gaan.
- Delen van de tekening verplaatsen, verschalen en draaien.
- Pauze en stop.
- Een database, met instellen op iPhone en laptop.
- Database bij Cloudflare.
- Eerst zonder wifi-kastje, het kastje kan later.
- Koppeling met Claude en ChatGPT.
- Een ontwerp zonder AI-uitstraling.
- Geen startcheck, want de laser heeft geen afzuiging of deksel.

## Voorstellen
- **Starten alleen op de laptop bij de laser.** Op de iPhone alleen klaarzetten, volgen, pauzeren en stoppen. Reden: een diodelaser kan brand veroorzaken als je er niet bij bent.
- **Een stekkerdoos met schakelaar als echte noodstop.** Reden: een stopknop in de software helpt niet als de computer vastloopt of de kabel losschiet.
- **Ontwerp volgens de frontend-design skill van Anthropic.** Een nuchtere werkplaatsstijl zonder paarse kleurverlopen en standaardkaartjes.
- **De volgorde van de lijst "Mag later"** is een voorstel, Jesse kan schuiven.

## Techniek (voorstel)
- **Webapp op Cloudflare Pages.** Zonder installatie, met vanzelf updates en een testlink per wijziging.
- **Database:** Cloudflare D1, met een Worker als tussenpersoon. Live volgen gebeurt door de laptop elke paar seconden de stand te laten doorgeven.
- **Laser:** via Web Serial, de USB-kabel vanuit Chrome of Edge, met GRBL-opdrachten (G-code).
- **Offline:** een eigen kopie in de browser op de laptop.
- **Inloggen:** alleen Jesse, via Cloudflare Access.

## Open vragen
- Foto van de laser: merk, type en werkgebied in mm.
- Welke GRBL-versie zit erin? Dat zie ik zodra de laptop verbonden is.
- Moet de app ook Engels kunnen, of alleen Nederlands?

## Klaar als
- Jesse kan zonder uitleg een SVG inladen, plaatsen en graveren.
- Een proefloop loopt precies het kader af, op de juiste plek.
- Pauze, verder en stop werken direct tijdens een echte taak.
- Een maat ingetypt in mm klopt met de meting op het materiaal (bijvoorbeeld een rechthoek van 50 × 30 mm).
- Een materiaal dat op de iPhone is aangepast, staat binnen een paar seconden op de laptop.
- Er raakt geen logboek of instelling kwijt als de wifi even wegvalt.
