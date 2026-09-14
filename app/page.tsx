"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, MapPin, Radio, RefreshCw, Rss, X, AlertCircle, Globe2 } from "lucide-react";
import { Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem, ComboboxEmpty } from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { AppInstall } from "@/components/app-install";
import { PlaceWatch } from "@/components/place-watch";
import { apiBase, readSaved, save } from "@/lib/app-config";
import feeds from "@/lib/feeds.json";
import type { PoliceEvent } from "@/lib/rss";
type FeedResult = { events: PoliceEvent[]; fetchedAt: string | null; failed?: boolean };
const day = (date: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "long", year: "numeric" }).format(new Date(date));
const clock = (date: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(date));
export default function Home() {
  const [results, setResults] = useState<Record<number, FeedResult>>({});
  const [failed, setFailed] = useState<number[]>([]);
  const [busy, setBusy] = useState(true);
  const [done, setDone] = useState(0);
  const [place, setPlace] = useState<string | null>(() => new URLSearchParams(location.search).get("ort") || readSaved("selected-place"));
  const [placeQuery, setPlaceQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const active = useRef(false);
  const refresh = useCallback(async () => {
    if (active.current) return;
    active.current = true; setBusy(true); setDone(0); setFailed([]);
    let next = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < feeds.length) {
        const i = next++, controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        try {
          const res = await fetch(`${apiBase ? `${apiBase}/` : import.meta.env.BASE_URL}data/${i}.json?t=${Date.now()}`, { signal: controller.signal, cache: "no-store" });
          if (!res.ok) throw new Error("Flödet kunde inte hämtas");
          const data: FeedResult = await res.json();
          setResults(old => ({ ...old, [i]: data }));
          if (data.failed) setFailed(old => [...old, i]);
        } catch { setFailed(old => [...old, i]); }
        finally { clearTimeout(timeout); setDone(old => old + 1); }
      }
    }));
    active.current = false; setBusy(false);
  }, []);
  useEffect(() => {
    void refresh();
    const interval = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 20 * 60 * 1000);
    return () => clearInterval(interval);
  }, [refresh]);
  const events = useMemo(() => {
    const unique = new Map<string, PoliceEvent>();
    for (const result of Object.values(results)) for (const event of result.events) if (!unique.has(event.url)) unique.set(event.url, event);
    return [...unique.values()].sort((a,b) => Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
  }, [results]);
  const places = useMemo(() => [...new Set(events.map(e => e.place).filter(Boolean))].sort((a,b) => a.localeCompare(b,"sv")),[events]);
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sv");
  const suggestions = placeQuery.trim().length >= 2 ? places.filter(p => normalize(p).includes(normalize(placeQuery.trim()))).slice(0,10) : [];
  const filtered = useMemo(() => place ? events.filter(e => e.place === place) : events,[events,place]);
  const shown = filtered.slice(0,limit);
  const lastUpdated = Object.values(results).map(r => r.fetchedAt).filter((date): date is string => Boolean(date)).sort()[0];
  const stale = lastUpdated && Date.now() - Date.parse(lastUpdated) > 45 * 60 * 1000;
  const choose = (value: string | null) => { setPlace(value); save("selected-place", value); setLimit(40); const url = new URL(location.href); value ? url.searchParams.set("ort", value) : url.searchParams.delete("ort"); history.replaceState(null, "", url); };
  const ready = Object.keys(results).length;
  return <div className="app-shell">
    <header className="topbar"><div className="topbar-inner"><a href={import.meta.env.BASE_URL} className="brand" aria-label="Händelsekollen startsida"><span className="brand-mark"><Radio size={23}/></span>händelsekollen<span className="brand-period">.</span></a><span className="source-label"><Rss size={15}/> Händelser från Polisen</span></div></header>
    <main className="workspace">
      <aside className="sidebar"><div className="eyebrow">DITT OMRÅDE</div><h1>Vad händer <br/>nära dig?</h1><p className="intro">Polisens senaste händelser, samlade på ett ställe.</p>
        <div className="place-picker"><label htmlFor="place">Sök din ort</label><Combobox items={suggestions} filter={() => true} value={place} onValueChange={choose} onInputValueChange={setPlaceQuery}><ComboboxInput id="place" placeholder="Skriv din ort…" className="w-full h-12 rounded-lg bg-white" showTrigger={false} showClear/><ComboboxContent><ComboboxEmpty>{placeQuery.trim().length < 2 ? "Skriv minst två bokstäver för att söka." : busy ? "Hämtar orter från polisens flöden…" : "Inga hämtade händelser matchar orten."}</ComboboxEmpty><ComboboxList>{(item: string) => <ComboboxItem key={item} value={item} className="py-2.5 text-base">{item}</ComboboxItem>}</ComboboxList></ComboboxContent></Combobox><p className="picker-hint">Skriv minst två bokstäver och välj din ort bland förslagen.</p></div>
        <button className={`all-places ${!place ? "selected" : ""}`} onClick={() => choose(null)}><Globe2 size={19}/><span>Hela Sverige</span>{!place && <Check size={17}/>}</button>
        {place && <PlaceWatch place={place}/>}
        <AppInstall/>
        <div className="feed-note"><Rss size={19}/><div><strong>Från hela landet</strong><p>Alla 21 läns händelseflöden. Utan vald ort visas samtliga hämtade händelser.</p></div></div>
        <div className="sidebar-bottom"><span className="small-label">KÄLLA</span><a href="https://polisen.se/Aktuellt/RSS/Lokala-RSS-floden/" target="_blank" rel="noreferrer">Polisens RSS-flöden <ArrowUpRight size={15}/></a><p>Fristående tjänst. Inte en del av Polismyndigheten.</p></div>
      </aside>
      <section className="main-feed" aria-label="Polishändelser">
        <div className="feed-heading"><div><div className="eyebrow">HÄNDELSEFLÖDET</div><h2>{place || "Hela Sverige"}</h2></div><button className="refresh" onClick={() => void refresh()} disabled={busy}><RefreshCw size={16} className={busy ? "spinning" : ""}/><span>{busy ? "Hämtar…" : "Hämta senaste"}</span></button></div>
        <div className="overview"><div><span className="overview-number">{ready ? filtered.length.toLocaleString("sv-SE") : "—"}</span><span>händelser i flödet</span></div><div><span className="overview-number">{busy ? `${done}/21` : `${21-failed.length}/21`}</span><span>{busy ? "flöden kontrollerade" : "flöden tillgängliga"}</span></div><div className="update-info"><span className={`connection-dot ${busy || failed.length ? "pending" : ""}`}/><span>{busy ? "Kontrollerar uppdateringar" : lastUpdated ? `Hämtat ${day(lastUpdated)} ${clock(lastUpdated)}` : "Ingen anslutning"}<small>Kontrollerar publicerade uppgifter var 20:e minut</small></span></div></div>
        {stale && <div role="status" className="warning"><AlertCircle size={18}/><p>Uppgifterna hämtades senast {day(lastUpdated)} kl. {clock(lastUpdated)}. Nyare uppgifter har ännu inte publicerats. {apiBase ? "Hämtningen kan vara fördröjd." : "GitHubs schemalagda hämtning kan dröja flera timmar."}</p></div>}
        {failed.length > 0 && <div role="alert" className="warning"><AlertCircle size={18}/><div><strong>{failed.length === 21 ? "Kunde inte hämta polisens flöden." : "Alla flöden kunde inte uppdateras."}</strong><p>{failed.map(i => feeds[i].name).join(", ")}. {ready ? "Listan kan vara ofullständig eller innehålla tidigare hämtade uppgifter." : "Försök igen med Hämta senaste."}</p></div></div>}
        <div className="list-toolbar"><div>{place ? <span className="place-chip"><MapPin size={14}/>{place}<button aria-label="Ta bort ortsfilter" onClick={() => choose(null)}><X size={14}/></button></span> : <span>Senaste publiceringarna</span>}</div><span>Nyast först</span></div>
        <div aria-live="polite" className="sr-only">{busy ? `Hämtar flöden, ${done} av 21 kontrollerade.` : `${filtered.length} händelser för ${place || "hela Sverige"}.`}</div>
        {ready === 0 && busy ? <div className="loading-list">{[0,1,2,3].map(n => <div className="loading-row" key={n}><Skeleton className="h-5 w-12"/><div><Skeleton className="h-6 w-3/5 mb-4"/><Skeleton className="h-4 w-full"/><Skeleton className="h-4 w-1/3 mt-3"/></div></div>)}</div> : shown.length === 0 ? <Empty className="empty-state"><MapPin size={30}/><EmptyTitle>{busy ? "Hämtar händelser…" : ready ? "Inga händelser att visa" : "Flödet är inte tillgängligt"}</EmptyTitle><EmptyDescription>{place ? `Inga hämtade händelser är angivna för ${place}.` : "Händelser visas här när polisens flöden har hämtats."}</EmptyDescription>{place && <button className="refresh" onClick={() => choose(null)}>Visa hela Sverige</button>}</Empty> : <div className="event-list">{shown.map((event,index) => <div key={event.url}>
          {(index === 0 || day(shown[index-1].publishedAt) !== day(event.publishedAt)) && <div className="date-divider"><span>{day(event.publishedAt)}</span><span className="date-rule"/></div>}
          <article className="event-row"><div className="event-time"><time dateTime={event.publishedAt}>{clock(event.publishedAt)}</time><span>Publicerat</span></div><div className="event-content"><div className="event-meta"><span className={`category ${/trafik|rattfyll/i.test(event.category) ? "traffic" : /sammanfattning/i.test(event.category) ? "summary" : ""}`}>{event.category}</span>{event.updated && <span className="updated">Uppdaterad</span>}</div><h3><a href={event.url} target="_blank" rel="noreferrer">{event.description || event.category}<ArrowUpRight className="event-arrow" size={18}/></a></h3><div className="event-location"><MapPin size={14}/><span>{event.place}</span><span className="location-separator">·</span><span>{event.region}</span></div><div className="event-body">{event.body?.map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
            {event.bodyStatus !== "ready" && <p className="body-note">{event.bodyStatus === "unavailable" ? "Brödtexten kunde inte hämtas." : "Brödtexten hämtas vid en kommande uppdatering."}</p>}
            <div className="event-source"><a href={event.url} target="_blank" rel="noreferrer">Läs hos Polisen <ArrowUpRight size={14}/></a></div></div></article>
        </div>)}</div>}
        {filtered.length > limit && <div className="load-more"><button onClick={() => setLimit(n => n+40)}>Visa fler händelser</button><span>Visar {shown.length} av {filtered.length.toLocaleString("sv-SE")}</span></div>}
        <footer className="feed-footer"><p>Uppgifterna är polisens inledande information och kan ändras. Flödena visar ett urval av polisens arbete, inte alla inträffade brott.</p><span>Tider i svensk tid · Läs hela händelsen hos Polisen <ArrowUpRight size={13}/></span><a className="mobile-source" href="https://polisen.se/Aktuellt/RSS/Lokala-RSS-floden/" target="_blank" rel="noreferrer">Källa: Polisens RSS-flöden. Fristående tjänst.</a></footer>
      </section>
    </main>
  </div>;
}
