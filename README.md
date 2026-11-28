# Händelsekollen

Polisens nationella händelsenotiser, med samma gränssnitt som Sites-versionen och ett sökfält för ort. Skriv minst två bokstäver för högst tio förslag. Utan ortsfilter visas alla hämtade händelser, utan dubbletter.

## GitHub Pages

Detta är en fristående GitHub Pages-version. Grundversionen behöver ingen extern server. Pushnotiser och oberoende uppdateringar kräver den separata serverdelen nedan.

1. Skapa det publika projektet `handelsekollen` på kontot `nezzox` och lägg filerna i grenen `main`.
2. Öppna **Settings → Pages → Build and deployment → Source** och välj **GitHub Actions**.
3. Kör arbetsflödet **Uppdatera händelser och publicera** under **Actions**, eller gör en ny incheckning på `main`.
4. Använd den webbplatsadress som GitHub visar när publiceringen lyckats.

Projektets sökväg är `/handelsekollen/`. Vid byte av projektnamn behöver `base` i `vite.config.ts` och favicon-sökvägen i `index.html` anpassas.

## Så hålls sidan aktuell

GitHub Pages serverar statiska filer och kan inte köra den ursprungliga serverdelen. I denna version hämtar GitHub Actions Polisens händelse-API en gång per körning, bygger en gemensam datafil och publicerar sajten. Schemat begär en körning var 20:e minut, vid minut 03, 23 och 43 varje timme. GitHub kan fördröja eller hoppa över schemalagda körningar. I publika projekt kan scheman stängas av efter 60 dagar utan aktivitet; de kan återaktiveras under Actions.

En öppen sida kontrollerar nya datafiler var 20:e minut. **Hämta senaste** hämtar senast publicerade data; knappen startar inte en GitHub-körning. Datum och klockslag visar när uppgifterna hämtades från Polisen. Om data är äldre än 45 minuter visas en fördröjningsvarning.

Om API-hämtningen misslyckas avbryts publiceringen och den tidigare sajten ligger kvar med sin befintliga tidsstämpel. Ett 404-svar stoppar fortsatta anrop via en markör i hämtarens beständiga tillstånd eller GitHubs cache. Stoppa schemat och verifiera endpointen innan markören återställs.

## Källa och begränsningar

[Polisens officiella händelse-API](https://polisen.se/om-polisen/om-webbplatsen/oppna-data/api-over-polisens-handelser/) innehåller de senaste 500 händelsenotiserna i hela landet. Det är ett urval, inte ett fullständigt brottsregister. Händelsekort visar Polisens sammanfattning och länkar till originalnotisen. Inga artikelsidor hämtas för fulltext. Ort väljs från API:ets angivna kommun eller från rubriken om API:et anger ett län. Länsuppgifter utan en angiven ort tillskrivs inte någon enskild kommun. Tider visas i svensk tid.

## Utveckling

Node.js 22.13 eller senare och Python 3.12 eller senare.

```sh
npm ci
npm run fetch:feeds
npm test
npm run dev
```

Produktionsbygge: `npm run build`. Förhandsvisning: `npm run preview`.

Viktiga filer:

- `app/page.tsx`: gränssnitt, ortssökning och uppdatering.
- `app/globals.css`: formgivning för mobil och dator.
- `scripts/fetch-feeds.py`: hämtning, felhantering och datafiler.
- `.github/workflows/police-api-pages.yml`: schemalagd hämtning, tester, bygge och publicering.

Genererade filer, beroenden, cache och hemligheter ska inte checkas in. Google Drive-kopian är en källkodsbackup. Ursprungliga Sites-versionen är separat och har inte ändrats av denna anpassning.

## Webbapp och ortsbevakning

Sajten har manifest, ikoner, service worker och en installationsknapp. Chromium visar sin installationsdialog när webbläsaren tillåter den. På iPhone/iPad visas instruktioner för Dela → Lägg till på hemskärmen. Installerat läge döljer förslaget. Stängt installationsförslag döljs i sju dagar. Vald ort sparas lokalt och kan delas med `?ort=Linköping`. Offline visas en anslutningssida; gamla data maskeras inte som färska.

Knappen **Få pushnotiser vid händelser** visas när en ort är vald. Den är tills vidare avstängd med förklaring: serverdelen har ännu inte driftsatts. När `VITE_API_URL` pekar på den verifierade servern aktiveras anslutningen. Notistillstånd begärs enbart vid knapptryck. Ett lyckat serversvar krävs innan bevakningen visas som aktiv. En ort per enhet; byte av ort ersätter bevakningen, och den kan stängas av. iOS/iPadOS kräver installerad webbapp och stöd för Web Push (16.4+).

### Faktiskt uppmätt GitHub-schema

Kontroll 14 september 2026: de 47 schemalagda körningarna sedan 7 september lyckades, men körningarna startade ungefär var 2–5 timme trots begärt 20-minutersschema. Att bara ändra cron till längre intervall är inte en verifierad lösning. Schemat och den ärliga åldersvarningen behålls som reserv tills en separat hämtare är i drift.

### Separat server (förberedd, inte driftsatt)

`server/` innehåller en Node 24-tjänst med SQLite, standardbiblioteket `web-push`, senast hämtade API-data och återkommande hämtning. Se [server/README.md](server/README.md) för drift, hemligheter, tester och aktivering. Koden kan köras i en container hos valfri driftleverantör med beständig disk och HTTPS. GitHub Pages ligger kvar som sajtens adress.
