# Onderzoek 30-12-2026: verbeterpunten en plan voor Frezen

Jesse koos op 30-12-2026: eerst de fouten, dan Frezen. Wat er gebouwd is staat in `docs/voortgang.md`. Bron van het onderzoek: code doorgelezen, de vijf bestaande browsertests gedraaid (geen browserfouten) en gerichte proeven met een nagebootste laser. Niet getest: een echte laser of frees.

## 1. Verbeterpunten in wat er al is

| # | Punt | Hoe vastgesteld |
|---|---|---|
| 1 | De app en opslag zijn open zonder inloggen. Zie restklussen 4.1. | Live `/api/ontwerpen` geeft 200 zonder login; de router controleert nergens rechten, ook niet bij wissen. |
| 2 | Na een alarm of foutmelding stuurt de app alle regels door en meldt daarna "klaar" (ook in het logboek). `verwerk()` in `grbl.js` moet bij `error` of `ALARM` de taak stoppen met resultaat "fout". | Proef: 60 van 60 regels verstuurd, gebeurtenis `klaar`, zowel bij error:33 als bij ALARM:1 gevolgd door ontgrendelen. |
| 3 | Is de opslag van de browser vol (foto's), dan gaat het ontwerp verloren terwijl er "Opgeslagen" staat. `lokaalSchrijf` slikt de fout in en `synchroniseer` slaat het ontbrekende ontwerp over. | Proef met volle localStorage: `opgeslagen: true`, server geeft 404. |
| 4 | Werkgebied staat vast op 400 × 400 en er is geen waarschuwing als het werk erbuiten valt. | Vorm tot 480 mm wordt zonder melding omgezet. |
| 5 | Gaten worden niet eerst gesneden; de volgorde is de tekenvolgorde. Een los deel kan verschuiven voordat het gat erin zit. | Rechthoek met gat: buitenrand komt eerst. |
| 6 | Telefoon: de pagina is 2650 px hoog bij een scherm van 664 px; START begint op 2373 px. Zie restklussen 4.9. | Gemeten op iPhone 13-formaat. |
| 7 | Een gewist materiaal of proefkaart blijft op andere apparaten staan. `lijst()` in `opslag.js` haalt gewiste regels niet weg. | Proef met twee browsers. |
| 8 | Geen ongedaan maken, geen DXF, laptop kan in slaap vallen tijdens een taak (geen wake lock). | Code. |

## 2. EZ-CAM als basis?

- Niet als bouwbasis: gesloten programma, alleen Windows 10/11, EZ-MILL Express kost 995 dollar. GRBL staat niet op de bekeken pagina's; ondersteuning is dus onbevestigd.
- Wel als werkwijze, want die kent Jesse: tekening, dan een lijst bewerkingen (work steps: Face, Pocket, Contour, Drill), dan controleren, dan de code. Volgorde van de lijst is de volgorde van frezen.
- Uit EZ-CAM 2026 overnemen: hulpplaatje bij elke invoer, bewerkingenlijst altijd in beeld, naam direct aanpassen, simuleren zonder het venster te sluiten, tikken op een vorm in plaats van eerst een pad maken.
- Geen beeldmerk, iconen of teksten van EZ-CAM kopiëren.
- Bronnen: https://ezcam.com/product-detail/ezmill-express/ , https://ezcam.com/?p=18742 , https://ezcam.com/f-a-q/ , https://ezcam.com/ezstore/?p=683 , https://www.ezcam.com/downloads/ezmillxtutorial2.pdf

## 3. Voorstel: eigen tabblad Frezen

Eigen tabblad, met gedeelde tekenfuncties, ontwerpen en logboek. Bij verbinden kies je de machine. Er is één machine tegelijk verbonden.

Machineprofiel: naam, soort (laser of frees), werkgebied X/Y/Z, max toerental, eindschakelaars ja/nee, veilige hoogte.

**Waarom niet een laag erbij op het laserscherm:** een frees heeft diepte, freesdiameter en een draaiende spindel. Verkeerd om starten is gevaarlijk: laserstand `$32=1` slaat het wachten op de spindel over, en GRBL schrijft voor frezen `$32=0` voor (https://github.com/gnea/grbl/blob/master/doc/markdown/laser_mode.md). De app controleert `$32` vóór elke start en weigert als die niet bij de machine past.

### Eerste versie (2,5D hout)
1. Materiaal: B × H × dikte, nulpunt X/Y, Z-nul bovenop het hout.
2. Frezenbak: diameter, aantal snijkanten, toerental, voeding, insteekvoeding, diepte per gang. Beginwaarden zijn voorzichtig en worden met een proefstuk bepaald.
3. Bewerkingen: Contour (buitenom, binnenom, op de lijn), Kamer (met eilanden), Boren, Vlakken.
4. Lipjes bij contour door en door, standaard aan.
5. Controle: gesimuleerd bovenaanzicht met diepte, tijd, en weigeren buiten het werkgebied of dieper dan het hout plus een kleine marge.
6. Proefloop op veilige hoogte met de spindel uit. START alleen op de laptop bij de machine.

Later: V-groef letters, DXF, meetplaatje voor Z (G38.2), freeswissel tijdens een taak, 3D.

### Rekenvoorbeeld (moet een test worden)
Rechthoek 100 × 60 mm buitenom, frees 3,175 mm, plaat 6 mm, 0,2 mm doorfrezen, 1 mm per gang, 600 mm/min.
- Freesbaan (midden van de frees, rond om de buitenhoeken): 320 + 2π × 1,5875 = 329,97 mm.
- Gangen: 6,2 / 1 = 7. Schuin zakken onder 5 graden: 6,2 / tan 5° = 70,87 mm. Freesweg 7 × 329,97 + 70,87 = 2380,7 mm, ± 3 min 58 s. De app rekent 2380,6 mm en 4 min 09 s, inclusief aanloop van de spindel en ijlgang.
- Het deel wordt dan 100,000 × 60,000 mm. Binnenhoeken krijgen altijd minstens R 1,59.

### Techniek
- Nieuwe modules `frees-paden.js` (verschuiven, kamers) en `frees-gcode.js`; `grbl.js` uitbreiden met Z en spindel. `leesStatus` rekent nu alleen X en Y om, en jog kent geen Z.
- Verschuiven van contouren is lastig zelf te schrijven. Bekijk een bestaande, vrij te gebruiken bibliotheek (Clipper-soort) en controleer eerst de licentie. Kiri:Moto (MIT) is een voorbeeld ter vergelijking.
- Pauze bij frezen: de feed hold van GRBL laat de spindel draaien. STOP tijdens beweging geeft alarm en mogelijk positieverlies: daarna opnieuw nulpunt zetten, niet zomaar hervatten.
- Punt 2 hierboven is een voorwaarde: bij een frees mag een overgeslagen regel nooit gevolgd worden door de rest van de taak.
- Foto graveren, `M4` en zacht licht horen niet op het freesscherm.

### Nog van Jesse nodig
Definitieve keuze van de machine. Voorbeeld van Jesse: VEVOR 300W (400 × 400 × 60 mm, 12400 tpm, max 1200 mm/min, GRBL 1.1, toerental met draaiknop volgens de productpagina). Die waarden zijn het begin en zijn instelbaar. Zonder echte machine blijft alles getest met een nagebootste frees.

## 4. Volgorde
1. Punten 2 t/m 5 en 7 herstellen, plus inloggen.
2. Frezen op de testlink met nagebootste frees: materiaal, frezenbak, contour en boren.
3. Kamer, vlakken, lipjes, simulatie.
4. Eerste proef op de echte machine: in de lucht, dan zacht hout, dan nameten.
