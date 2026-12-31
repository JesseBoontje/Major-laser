# Major Laser – bouwbeschrijving restklussen (voor een LLM)

Dit document is geschreven voor een AI-assistent (Claude, ChatGPT of een andere LLM) die Major Laser verder bouwt. Lees eerst `CLAUDE.md`, `docs/plan-major-laser.md` en `docs/voortgang.md`. Stand: 6-12-2026, alles hieronder is **nog niet gebouwd**.

---

## 1. Context in het kort

- **Eigenaar:** Jesse, vakman in een metaalwerkplaats. Hij werkt alleen op zijn iPhone, leest geen code en spreekt Nederlands. Rapporteer aan hem kort, in gewone taal, zonder code of bestandsnamen. Hij test zelf op de testlink.
- **App:** een eenvoudig alternatief voor LightBurn voor een Chinese diodelaser met USB en GRBL 1.1.
  - De laser bedien je op een Windows- of Mac-laptop in Chrome of Edge (Web Serial).
  - Op de iPhone ontwerp je, stel je in, volg je, pauzeer je en stop je.
- **Live:** https://majorlaser.djez.app (Worker `major-laser`)
- **Test:** https://major-laser-preview.jesseboontje-1aa.workers.dev (Worker `major-laser-preview`, eigen database)

## 2. Harde regels (niet van afwijken)

1. **AI start nooit de laser.** Starten (START, proefloop) kan alleen op de laptop bij de laser. Een API, de iPhone of een AI mag ontwerpen maken, pauzeren en stoppen, maar **nooit** een taak of proefloop starten.
2. **Werk nooit op `main`.** Gebruik een branch, zet het op de testlink, laat Jesse testen en zet het pas live na zijn akkoord.
3. **Geen geheime sleutels in de repo.**
4. **Reken maten en tijden na** met een voorbeeld uit de praktijk, en zet die som in `docs/voortgang.md`.
5. **Ontwerp:** het gekozen uiterlijk staat in `docs/ontwerp-a.md` en gaat voor op dit lijstje.
   - Licht thema: grond `#F3F2EE`, witte panelen, tekst `#23272D`.
   - Oranje `#FF6A13` voor laser en START; rood `#E5241B` alleen voor STOP.
   - IBM Plex Sans, en IBM Plex Mono voor cijfers.
   - Geen kleurverlopen, geen gloed.
   - Knoppen minstens 44 px hoog (werkhandschoenen).
6. **Taal in de app:** Nederlands, kort, zonder vakjargon. Komma als decimaalteken in wat de gebruiker ziet (invoer met punt én komma accepteren).
7. **Zeg nooit dat iets klaar is zonder het getest te hebben.** Zie `tests/README.md`.

## 3. Hoe de code in elkaar zit

Er is geen bouwstap: gewone ES-modules in de browser.

| Bestand | Wat |
|---|---|
| `src/worker.js` | Cloudflare Worker. Levert alle bestanden uit `public/` (lijst `BESTANDEN`, elk nieuw bestand hier importeren én toevoegen) en de API `/api/...`. |
| `wrangler.toml` | Worker, D1-databases (`DB`), env `preview` met `routes = []` (anders kaapt de preview het live domein). Bestandsregels: Text voor html/css/js, Data voor png/woff. |
| `migrations/0001_basis.sql` | Tabellen `materialen`, `proefkaarten`, `ontwerpen`, `logboek`, `status`. Nieuwe tabellen in een nieuw bestand `0002_...sql`, uitvoeren op beide databases. |
| `public/index.html` | Alle schermen (`#scherm-laser`, `#scherm-ontwerpen`, `#scherm-materialen`, `#scherm-logboek`) en dialogen (`<dialog class="dialoog">`). |
| `public/styles.css` | Stijl, mobiel onder 760 px (tabbalk onderin). |
| `public/app.js` | Alle schermlogica, in blokken met `// ---------- Naam ----------` (Ontwerp, Tekenen, Gereedschap, Tekst, Foto, Transformeren, Lagen, Laser, Ontwerpen, Materialen, Proefkaarten, Schermen). `window.__majorLaser` geeft tests toegang. |
| `public/js/geo.js` | Vormen (`rect`, `ellipse`, `pad`, `foto`), `wereldLijnen(v)`, `naarWereld(v)`, `kaderVanVormen`, `vastpunt`, SVG lezen (`leesSvg`, `padNaarLijnen`), streeplettertype `lijnTekst`. |
| `public/js/gcode.js` | `maakTaak({lagen, vormen, sMax, startpunt, vastpuntIndex, rasters})` geeft `{regels, kader, tijdSec, lengte}`. Ook `vulSegmenten` (scanlijnen even-oneven), `maakProefloop`, `tijdTekst`. |
| `public/js/grbl.js` | Klasse `Grbl` (EventTarget). Web Serial, GRBL-tekentelprotocol (buffer 120), `?` elke 250 ms. Methodes: `verbind(nepPoort?)`, `verbreek`, `startTaak`, `pauze`, `verder`, `stop`, `ontgrendel`, `verschuif`, `gaNaar`, `nulpuntHier`, `nulpuntMachine`. Events: `status`, `verbonden`, `verbroken`, `melding`, `instellingen`, `voortgang`, `klaar`, `gestopt`. |
| `public/js/nep-laser.js` | Proefmodus: nagebootste GRBL, 5× sneller, beweegt geleidelijk. |
| `public/js/opslag.js` | Eerst lokaal (localStorage `majorlaser.*`) met een wachtrij, daarna D1. `verzameling(naam)` voor materialen en proefkaarten. Nieuwste `bijgewerkt` wint. |
| `public/js/tekst.js` | Tekst naar lijnen met opentype.js (`js/opentype.js`) en 6 lettertypes in `public/fonts/`. Letters worden één voor één geplaatst, omdat opentype.js sommige GSUB-regels niet aankan. |
| `public/js/foto.js` | Foto inlezen, helderheid, contrast, negatief, bijsnijden (`uitsnede`), dithering (Jarvis, Stucki, Floyd, Atkinson, drempel, grijs). |
| `public/js/omtrek.js` | Onderdelen herkennen (marching squares, Douglas-Peucker, gaten bij hun deel). |
| `public/js/proefkaart.js` | Proefkaart maken (raster vermogen × snelheid met gegraveerde waarden). |
| `public/sw.js` | Service worker, network-first. **Bij elk nieuw bestand: toevoegen aan de lijst en het cachenummer ophogen.** |

**Ontwerpmodel:**
`{ id, naam, lagen:[{id, naam, kleur, modus:'lijn'|'vullen'|'beide', vermogen%, snelheid mm/min, passes, interval mm, aan, foto?}], vormen:[{id, type, laag, naam, x, y, w, h, rot, ...}], werkgebied:{w:400,h:400}, materiaal?, bijgewerkt }`

Eenheden zijn mm, Y gaat omhoog en de oorsprong ligt linksonder.

**Online zetten** (alleen vanuit een omgeving met de Cloudflare-sleutel):
- Test: `wrangler deploy --env preview`
- Live: `wrangler deploy`

Controleer daarna met `GET /accounts/{account}/workers/scripts/<naam>/content/v2` dat de nieuwe code erin zit. Controleer ook dat `majorlaser.djez.app` nog naar de service `major-laser` wijst (`GET /accounts/{account}/workers/domains`).

**Testen:**
- Zie `tests/README.md`.
- Draai na elke klus alle tests.
- Voeg voor elke nieuwe functie een test toe in dezelfde stijl: iPhone-formaat via `devices['iPhone 13']`, proefmodus, en aan het eind `fouten: []`.

---

## 4. Restklussen, in aanbevolen volgorde

Grootte: S = een paar uur, M = een dag, L = meerdere dagen.

### 4.1 Inloggen met Cloudflare Access (S) – BELANGRIJK, eerst doen
**Waarom:** de app en de API zijn nu open voor iedereen die het adres kent. Iedereen kan ontwerpen, materialen en het logboek lezen of wissen.

**Bouw:**
- Cloudflare Zero Trust → Access → Application (self-hosted) voor `majorlaser.djez.app` en de preview-host.
- Policy: alleen Jesse's e-mailadres. Login met eenmalige code per mail (gekozen op 5-12-2026).
- `*.workers.dev` live afsluiten (`workers_dev = false` voor live), of ook achter Access zetten.

**In de Worker:** controleer de header `Cf-Access-Jwt-Assertion` (JWT, controleer tegen de team-certs) voor `/api/*`. Zonder geldige header: 401.

**Klaar als:** de app zonder login niet opent; met de mailcode wel; de iPhone-app (op het beginscherm) blijft werken na inloggen.

### 4.2 Live volgen en stoppen op de iPhone (M)
**Doel:** de laptop laseert en de iPhone (elders) ziet de voortgang en de kop, en kan **PAUZE**, **VERDER** en **STOP** geven. De iPhone kan **niet** starten.

**Bouw:**
- Migratie `0002_live.sql`:
  - tabel `opdrachten (id TEXT PRIMARY KEY, soort TEXT NOT NULL, tijd INTEGER NOT NULL, gedaan INTEGER DEFAULT 0)`
  - `soort` alleen `pauze`, `verder` of `stop`
- De tabel `status` bestaat al.
- API:
  - `PUT /api/live` (laptop, elke 1–2 s tijdens een taak en 1× per 10 s in rust): `{ apparaat, staat, voortgang%, restSec, kop:[x,y], taakNaam, kader, bijgewerkt }`
  - `GET /api/live`: laatste status. Ouder dan 15 s = "laptop niet bereikbaar".
  - `POST /api/opdracht {soort}`: weiger alles behalve pauze, verder of stop met 400.
  - `GET /api/opdracht?na=tijd`: laptop haalt open opdrachten op en markeert ze als gedaan.
- Laptop (`app.js`, blok Laser): tijdens een taak status sturen en elke 1 s opdrachten ophalen; uitvoeren via `laser.pauze() / verder() / stop()`. Melding op de laptop: "Gestopt vanaf iPhone".
- iPhone (geen Web Serial): op het Laser-scherm een kaart "Laptop" met staat, voortgang, resttijd en een kopstip op de tekening, plus grote knoppen PAUZE/VERDER en een rode STOP.
- **Geen START-knop.** STOP vraagt geen bevestiging (veiligheid gaat voor).
- Vertraging: opdracht → laser maximaal ~2 s. Zeg dat eerlijk in de uitleg: "De noodknop op de laser is altijd sneller."

**Klaar als:** met twee browsers (laptop met proefmodus en iPhone-formaat) STOP vanaf de iPhone de taak binnen 3 s stopt, en het logboek "gestopt vanaf iPhone" toont.

**Test:** twee Playwright-contexten tegen dezelfde lokale server.

### 4.3 Logboek: filters en zoeken (S)
**Doel:**
- zoeken op ontwerpnaam en materiaal
- filter op periode (vandaag / week / maand / alles)
- filter op uitkomst (klaar / gestopt / proefmodus)
- totaal aantal taken en totale lasertijd van wat er nu getoond wordt

**Bouw:** client-side filteren over `opslag.logboekLijst()` (max 500 regels is genoeg). Bekijk eerst welke velden een logregel heeft (zoek `logboekToevoegen` in `app.js`).

**Klaar als:** zoeken op "multiplex" alleen die regels toont en het totaal klopt. Reken de totale tijd na met 3 regels.

### 4.4 Nulpunt bewaren (S)
**Doel:** vaste plekken op het bed bewaren ("Hoek mal", "Midden plaat") en er later naartoe gaan.

**Bouw:**
- In het positie-paneel: "Bewaar deze plek" met een naam. Sla de **machinecoördinaten** op (MPos, niet WPos) in localStorage, en ook in D1 als nieuwe `verzameling('nulpunten')` (tabel erbij in de migratie, plus de API-route zoals materialen).
- Een lijst met "Ga hierheen" (`$J=G53 G90 X.. Y.. F3000`; G53 = machinecoördinaten) en "Maak dit het nulpunt" (eerst erheen, dan `nulpuntHier`).
- Werkt alleen als de laser na aanzetten op dezelfde plek staat. Lasers zonder eindschakelaars weten hun positie niet na uitzetten. Zet dat in de uitleg.

**Klaar als:** in proefmodus een plek bewaren, wegjoggen, "Ga hierheen" de kop terugzet op ±0,1 mm.

### 4.5 DXF inladen (M)
**Doel:** DXF-tekeningen (uit CAD) inladen zoals SVG.

**Bouw:** eigen parser in `public/js/dxf.js` (geen bibliotheek nodig).
- Lees groepcode/waarde-paren; sectie `ENTITIES` (en `BLOCKS` + `INSERT` met schaal, draaiing en verplaatsing).
- Ondersteun:
  - `LINE`
  - `LWPOLYLINE` (met bulge, code 42 → boog)
  - `POLYLINE`/`VERTEX`
  - `CIRCLE`
  - `ARC` (graden, tegen de klok)
  - `ELLIPSE` (verhouding, start/eind in radialen)
  - `SPLINE` (benader via controlepunten of fit-punten; De Boor als het kan)
- Eenheden: `$INSUNITS` in de HEADER (4 = mm, 1 = inch × 25,4, 5 = cm × 10, 0 = onbekend → mm).
- Losse LINE-stukken die op elkaar aansluiten (binnen 0,01 mm) samenvoegen tot ketens. Gesloten ketens krijgen `dicht: true` (nodig voor vullen).
- Gebruik `nieuwPad(laag, lijnen, naam)` en dezelfde plaatsing als SVG (`$("inladen")` in `app.js`), met accept `.svg,.dxf`.

**Klaar als:** een DXF met een rechthoek 100×50 met een gat Ø10 als 100,00 × 50,00 mm binnenkomt, het gat bij vullen leeg blijft, en een inch-bestand goed wordt omgerekend.

**Test:** zet kleine DXF-testbestanden in `tests/`.

### 4.6 Extra vulpatronen en lijnhoek (M)
**Doel:** per laag bij "vullen" kiezen uit:
- **Lijnen** (nu)
- **Lijnen onder een hoek** (0–180°)
- **Kruisarcering** (twee richtingen, 90° uit elkaar)
- **Offset/contour** (binnenwaarts verschoven omtrekken, met de lijnafstand als stap)

**Bouw:**
- In `gcode.js`: hoek = lijnen draaien met −hoek, `vulSegmenten`, segmenten terugdraaien met +hoek.
- Offset: polygoon-offset (bijvoorbeeld via een raster-afstandskaart, of Clipper-achtig met een kleine eigen implementatie). Stop als de vorm verdwijnt.
- Laag-editor: veld "Patroon" en "Hoek °".
- De tijdschatting telt vanzelf mee via `g0` en `g1`.

**Klaar als:** een vierkant van 20 mm bij 0,5 mm afstand en 45° ±40 lijnen geeft van de juiste lengte, en kruisarcering ±2× de tijd. Reken dit na.

### 4.7 Slim op de plaat leggen / nesten (L)
**Doel:** gekozen delen zo zuinig mogelijk op een plaat van B × H mm leggen, met een tussenruimte (standaard 2 mm), optioneel met aantal kopieën.

**Bouw:** begin eenvoudig.
- Rechthoekig nesten op het kader van elk deel: "skyline" of "maximal rectangles", draaien 0/90°, grootste eerst.
- Later eventueel echte vormen (no-fit polygon). Niet nodig voor de eerste versie.
- Dialoog: plaatmaat (standaard het werkgebied), tussenruimte, aantal per deel, "draaien mag".
- Toon wat niet past ("3 delen passen niet").

**Klaar als:** 10 rechthoeken 50×30 op een plaat 200×100 met 2 mm ruimte netjes in rijen liggen, zonder overlap. Test op overlap met een functie die alle kaders paarsgewijs vergelijkt.

### 4.8 AI-koppeling via een API (M)
**Doel:** Claude of ChatGPT kan ontwerpen maken en materialen lezen, zodat Jesse kan vragen: "maak een naambordje 100×30 met 'Jesse' in stencil".

**Bouw:**
- Eerst 4.1 (Access).
- Voor de AI een aparte sleutel: een Access **service token**, of een eigen API-sleutel als Worker-secret (`wrangler secret put AI_SLEUTEL`), nooit in de repo.
- Endpoints `/api/ai/...`:
  - `GET materialen`
  - `GET ontwerpen`
  - `POST ontwerp` (JSON-ontwerpmodel, met controle: maten > 0, binnen het werkgebied, lagen bestaan)
  - `PUT ontwerp/:id`
- **Geen endpoint om te starten, en ook geen opdracht-endpoint.**
- Eventueel later een MCP-server (Cloudflare Worker met `McpAgent`) met tools `lees_materialen`, `maak_ontwerp`, `lijst_ontwerpen`. Weer zonder starten.
- Tekst kan de server niet zelf omzetten naar lijnen (opentype.js draait in de browser). Sla tekstvormen op als `{type:'tekst-wacht', tekst, lettertype, hoogte}` en laat de app die bij openen omzetten met `tekstNaarLijnen`.

**Klaar als:** een `curl` met de sleutel een ontwerp aanmaakt dat op de iPhone in de ontwerpenlijst verschijnt; zonder sleutel 401; en dat er nergens een startroute is (controleer de router).

### 4.9 Telefoonindeling (S)
**Vervangen door ontwerp A**, zie `docs/ontwerp-a.md`. Voer de lijst hieronder niet apart uit.

**Probleem:** op de iPhone moet je veel scrollen tussen het werkvlak, de maten en de knoppen.

**Bouw:**
- Op het Laser-scherm onder 760 px het werkvlak bovenaan houden (sticky of 45vh).
- Panelen eronder inklapbaar (`<details>`): Maten, Lagen, Positie, Taak.
- Een vaste balk onderin (boven de tabbalk) met STOP en PAUZE zolang de laser loopt.

**Klaar als:** op iPhone 13-formaat het werkvlak en de taakknoppen zonder scrollen zichtbaar zijn tijdens een taak (schermafbeelding).

### 4.10 Kerf-correctie en lipjes (L, later)
- **Kerf:** snijlijnen een halve snijbreedte naar buiten (buitenrand) of naar binnen (gaten) leggen. Instelling per laag in mm (diodelaser ~0,1–0,2 mm). Gebruikt dezelfde offset als 4.6.
- **Lipjes:** onderbrekingen van X mm om de Y mm in snijlijnen, zodat delen in de plaat blijven. In `maakTaak` bij lijn-lagen de G1-stukken onderbreken met S0.

**Klaar als:** een vierkant van 20 mm met kerf 0,15 naar buiten 20,15 × 20,15 mm meet in de G-code, en 4 lipjes van 1 mm de snijlengte met 4 mm verkorten.

### 4.11 Fase 6–8 uit het plan
- **Fase 6, afwerking:** lege staten, foutmeldingen in gewone taal, toetsenbord op de laptop (pijltjes = joggen, Ctrl+Z = ongedaan maken; **ongedaan maken bestaat nog niet**, voeg een geschiedenis van ~30 stappen toe aan `gewijzigd()`).
- **Fase 7:** werkplaats-check (skill `werkplaats-check`): met handschoenen bedienbaar, geen dataverlies, rekenwerk klopt, uitleg niet nodig.
- **Fase 8:** handleiding voor Jesse in eenvoudige taal met plaatjes, in `docs/handleiding.md`.

### 4.12 Overig open
- `main`-branch aanmaken. Dat werd door de beveiliging van de Claude-omgeving geblokkeerd; Jesse kan het in GitHub zelf doen. Zet daarna `claude/upbeat-hypatia-0t4tat` erin.
- Claude-project voor deze app (met `CLAUDE.md` als instructies).
- **Eerste test met de echte laser:**
  - Proefloop zonder licht.
  - Controleer `$30` (max S, vaak 1000) en `$32=1` (lasermodus).
  - Controleer de richting van X en Y (`$3`).
  - Controleer de maat: een vierkant van 50 mm snijden en meten.
  - Leg afwijkingen vast in `docs/voortgang.md`.

---

## 5. Werkwijze per klus (samengevat)
1. Lees de betrokken blokken in `app.js` en de modules. Verander zo weinig mogelijk buiten de klus.
2. Bouw en draai lokaal met `wrangler dev`. Draai alle tests plus een nieuwe test.
3. Zet het op de testlink (`--env preview`) en controleer de code via de API.
4. Werk `docs/voortgang.md` bij (wat af is, wat getest is, de nagerekende som), commit en push naar de werkbranch.
5. Geef Jesse in maximaal een paar regels: wat er nieuw is, de testlink, 3 à 4 testpunten en een keuzemenu.
6. Pas live na zijn akkoord.
