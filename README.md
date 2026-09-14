# Händelsekollen

Polisens händelser från alla 21 län, med samma gränssnitt som Sites-versionen och ett sökfält för ort. Skriv minst två bokstäver för högst tio förslag. Utan ortsfilter visas alla hämtade händelser, utan dubbletter.

## GitHub Pages

Detta är en fristående GitHub Pages-version. Grundversionen behöver ingen extern server. Pushnotiser och oberoende uppdateringar kräver den separata serverdelen nedan.

1. Skapa det publika projektet `handelsekollen` på kontot `nezzox` och lägg filerna i grenen `main`.
2. Öppna **Settings → Pages → Build and deployment → Source** och välj **GitHub Actions**.
3. Kör arbetsflödet **Uppdatera händelser och publicera** under **Actions**, eller gör en ny incheckning på `main`.
4. Använd den webbplatsadress som GitHub visar när publiceringen lyckats.

Projektets sökväg är `/handelsekollen/`. Vid byte av projektnamn behöver `base` i `vite.config.ts` och favicon-sökvägen i `index.html` anpassas.

## Så hålls sidan aktuell

GitHub Pages serverar statiska filer och kan inte köra den ursprungliga serverdelen. I denna version hämtar GitHub Actions alla 21 RSS-flöden, bygger datafiler och publicerar sajten. Schemat begär en körning var 20:e minut, vid minut 03, 23 och 43 varje timme. GitHub kan fördröja eller hoppa över schemalagda körningar. I publika projekt kan scheman stängas av efter 60 dagar utan aktivitet; de kan återaktiveras under Actions.

En öppen sida kontrollerar nya datafiler var 20:e minut. **Hämta senaste** hämtar senast publicerade data; knappen startar inte en GitHub-körning. Datum och klockslag visar när uppgifterna hämtades från Polisen. Om data är äldre än 45 minuter visas en fördröjningsvarning.

Vid fel i ett enskilt flöde används senast lyckade hämtning, om en sådan finns i GitHubs cache. Flödet markeras som otillgängligt. Om alla flöden misslyckas avbryts publiceringen och den tidigare sajten ligger kvar. Cache är en hjälp vid avbrott, inte permanent lagring. Inga historiska händelseregister byggs upp.

## Källa och begränsningar

[Polisens lokala RSS-flöden](https://polisen.se/Aktuellt/RSS/Lokala-RSS-floden/).

Enbart händelseflöden ingår, inte nyheter, pressmeddelanden eller lediga jobb. RSS innehåller ett begränsat urval av polisens arbete och är inte ett komplett brottsregister. Ortsnamnet hämtas från händelsens rubrik. Saknas ort används länet. Länssammanfattningar delas inte upp på enskilda kommuner. Tider visas i svensk tid. Händelser länkar till polisens original.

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
- `lib/feeds.json`: de 21 verifierade RSS-adresserna.
- `lib/rss.ts`: säker tolkning av polisens RSS-format.
- `scripts/fetch-feeds.py`: hämtning, felhantering och datafiler.
- `.github/workflows/pages.yml`: schemalagd hämtning, tester, bygge och publicering.

Genererade filer, beroenden, cache och hemligheter ska inte checkas in. Google Drive-kopian är en källkodsbackup. Ursprungliga Sites-versionen är separat och har inte ändrats av denna anpassning.

## Brödtext på korten

Händelsernas fullständiga brödtext hämtas från polisens originalsidor och visas direkt på korten med styckeindelning. Endast innehållet i artikelns textfält används; menyer, sidfot och metadata inkluderas inte. Texten visas som vanlig text, inte som exekverbar HTML.

Texterna cachelagras i `.feed-cache/bodies.json` och hämtas om när RSS-rubriken eller sammanfattningen ändras. Sex hämtningar körs samtidigt med en total tidsbudget på sju minuter. Första hämtningen kan kräva flera körningar för de cirka 4 000 äldre händelserna; nyast prioriteras och resterande texter fylls på automatiskt. Vid fel visas en kort notis och länken till Polisen. Cache för händelser som inte längre finns i RSS-flödena tas bort.

Test av extraheringen: `python3 -m unittest discover -s tests -p 'test_*.py'`.

## Webbapp och ortsbevakning

Sajten har manifest, ikoner, service worker och en installationsknapp. Chromium visar sin installationsdialog när webbläsaren tillåter den. På iPhone/iPad visas instruktioner för Dela → Lägg till på hemskärmen. Installerat läge döljer förslaget. Stängt installationsförslag döljs i sju dagar. Vald ort sparas lokalt och kan delas med `?ort=Linköping`. Offline visas en anslutningssida; gamla data maskeras inte som färska.

Knappen **Få pushnotiser vid händelser** visas när en ort är vald. Den är tills vidare avstängd med förklaring: serverdelen har ännu inte driftsatts. När `VITE_API_URL` pekar på den verifierade servern aktiveras anslutningen. Notistillstånd begärs enbart vid knapptryck. Ett lyckat serversvar krävs innan bevakningen visas som aktiv. En ort per enhet; byte av ort ersätter bevakningen, och den kan stängas av. iOS/iPadOS kräver installerad webbapp och stöd för Web Push (16.4+).

### Faktiskt uppmätt GitHub-schema

Kontroll 14 september 2026: de 47 schemalagda körningarna sedan 7 september lyckades, men körningarna startade ungefär var 2–5 timme trots begärt 20-minutersschema. Att bara ändra cron till längre intervall är inte en verifierad lösning. Schemat och den ärliga åldersvarningen behålls som reserv tills en separat hämtare är i drift.

### Separat server (förberedd, inte driftsatt)

`server/` innehåller en Node 24-tjänst med SQLite, standardbiblioteket `web-push`, beständig RSS/artikelcache och återkommande hämtning. Se [server/README.md](server/README.md) för drift, hemligheter, tester och aktivering. Koden kan köras i en container hos valfri driftleverantör med beständig disk och HTTPS. GitHub Pages ligger kvar som sajtens adress.
