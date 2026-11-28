# Server för hämtning och Web Push

Status: förberedd och lokalt testad, inte driftsatt. Inga pushprenumerationer sparas eller notiser skickas av den publika sajten innan tjänsten är ansluten.

## Driftkrav

En kontinuerligt körande Node 24-container, HTTPS, utgående HTTPS till Polisen och webbläsarnas pushleverantörer, Python 3 samt beständig volym på `/data`. En instans; SQLite och schemat är inte utformade för flera repliker. Dela inte volym eller databas publikt. Kör bakom en HTTPS-proxy med klientbaserad hastighetsbegränsning. Inbyggd begränsning är 30 registreringsförsök/minut per direkt anslutande IP och högst 10 000 bevakningar.

Bygg från repots rot:

```sh
docker build -f server/Dockerfile -t handelsekollen-server .
```

Skapa VAPID-nycklar en gång med `npm ci --prefix server` och `npm run keys --prefix server` på en betrodd driftmaskin. Lägg följande miljövariabler i driftleverantörens hemlighetslager, aldrig i Git eller en delad logg:

- `VAPID_PUBLIC_KEY`: genererad publik nyckel.
- `VAPID_PRIVATE_KEY`: genererad privat nyckel; behåll vid omstarter och uppdateringar.
- `VAPID_SUBJECT`: projektägarens giltiga kontakt, `mailto:` eller en egen HTTPS-kontaktsida.
- `SITE_ORIGIN`: `https://nezzox.github.io`.
- `STORAGE_DIR`: `/data`, beständig privat volym.
- `PORT`: `8080`.

Kör containern med dessa variabler, automatisk omstart och beständig volym. Övervaka `GET /health`: 503 före första lyckade hämtning, därefter `lastSuccess`. Larma om tidsstämpeln är mer än 45 minuter gammal. Säkerhetskopiera den privata volymen krypterat, med begränsad åtkomst och gallring av gamla säkerhetskopior.

Tjänsten hämtar ett gemensamt flöde från Polisens officiella API vid start och därefter med målintervallet 20 minuter. Inga överlappande hämtningar. Efter en lyckad hämtning byts den minneslagrade datamängden och nya händelser matchas mot sparad ort. Samma händelselänk skickas inte igen vid senare hämtningar. Första hämtningen skapar en utgångspunkt utan historiska notiser. Endast nyupptäckta händelser daterade senaste dygnet är aktuella för notiser. Flera händelser för samma ort samlas i en notis. Tillfälliga pushfel återförsöks efter nästa lyckade hämtning; 404/410 tar bort prenumerationen. Leverans är best effort; en krasch mellan utskick och kvittens kan ge en dubblett.

Databasen innehåller pushprenumeration, vald ort, hash av en slumpmässig enhetstoken och händelselänkar för deduplicering. Ingen GPS, inget namn och ingen e-post samlas in. Stäng av bevakning raderar prenumeration och väntande notis. Notishistorik sparas inte. Kända händelselänkar gallras efter 30 dagar och väntande notiser efter ett dygn. Tappad webbläsarlagring kan lämna en prenumeration som tas bort när pushleverantören meddelar att den upphört; rensa inaktiva prenumerationer administrativt vid behov. Logga aldrig prenumerationers URL:er, nycklar eller Authorization-header.

## Aktivering

1. Driftsätt servern med beständig disk och hemligheter.
2. Kontrollera `/health`, `/config` och `/data/events.json` över HTTPS från sajtens origin.
3. Sätt GitHubs repository variable `VITE_API_URL` till serverns HTTPS-adress utan avslutande snedstreck. Publiceringsflödet läser variabeln vid bygget.
4. Publicera sajten. Prova på verklig Android/Chrome och installerad iPhone-app: tillåt, byt ort, ta emot en ny matchande händelse, klicka notisen och stäng av.
5. När oberoende hämtning och push är verifierade, ta bort `schedule` ur Pages-arbetsflödet. Behåll push/workflow_dispatch för kodpublicering. GitHubs datafiler kan fortsätta finnas som statisk reserv men används inte automatiskt när API är valt; avbrott ska vara synliga.

Tester: `npm test --prefix server`. De skickar inga externa notiser. Krypterad leverans genom Apple/Google/Mozilla kräver driftsatt HTTPS-tjänst och verklig enhet och är ännu inte verifierad.
