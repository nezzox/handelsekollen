"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, MapPin, Radio, RefreshCw, Rss, X, AlertCircle, Globe2 } from "lucide-react";
import { Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem, ComboboxEmpty } from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { AppInstall } from "@/components/app-install";
import { PlaceWatch } from "@/components/place-watch";
import { apiBase, readSaved, save } from "@/lib/app-config";
import type { PoliceEvent } from "@/lib/police-event";
type FeedResult = { events: PoliceEvent[]; fetchedAt: string };
const source = "https://polisen.se/om-polisen/om-webbplatsen/oppna-data/api-over-polisens-handelser/";
const day = (date: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "long", year: "numeric" }).format(new Date(date));
const clock = (date: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(date));
export default function Home() {
  const [result, setResult] = useState<FeedResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [place, setPlace] = useState<string | null>(() => new URLSearchParams(location.search).get("ort") || readSaved("selected-place"));
  const [placeQuery, setPlaceQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const active = useRef(false);
  const refresh = useCallback(async () => {
    if (active.current) return;
    active.current = true; setBusy(true); setFailed(false);
    try {
      const response = await fetch(`${apiBase ? `${apiBase}/` : import.meta.env.BASE_URL}data/events.json`, {
        signal: AbortSignal.timeout(25000), cache: "no-store"
      });
      if (!response.ok) throw new Error("Flödet kunde inte hämtas");
      const data: FeedResult = await response.json();
      if (!Array.isArray(data.events) || !Number.isFinite(Date.parse(data.fetchedAt))) throw new Error("Ogiltigt flöde");
      setResult(data);
    } catch { setFailed(true); }
    finally { active.current = false; setBusy(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const interval = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 20 * 60 * 1000);
    return () => clearInterval(interval);
  }, [refresh]);
  const events = useMemo(() => result?.events ?? [], [result]);
  const places = useMemo(() => [...new Set(events.map(e => e.place).filter(Boolean))].sort((a,b) => a.localeCompare(b,"sv")),[events]);
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sv");
  const suggestions = placeQuery.trim().length >= 2 ? places.filter(p => normalize(p).includes(normalize(placeQuery.trim()))).slice(0,10) : [];
  const filtered = useMemo(() => place ? events.filter(e => e.place === place) : events,[events,place]);
  const shown = filtered.slice(0,limit);
  const lastUpdated = result?.fetchedAt;
  const stale = lastUpdated && Date.now() - Date.parse(lastUpdated) > 45 * 60 * 1000;
  const choose = (value: string | null) => { setPlace(value); save("selected-place", value); setLimit(40); const url = new URL(location.href); value ? url.searchParams.set("ort", value) : url.searchParams.delete("ort"); history.replaceState(null, "", url); };
  const ready = result !== null;
  return <div className="app-shell">
    <header className="topbar"><div className="topbar-inner"><a href={import.meta.env.BASE_URL} className="brand" aria-label="Händelsekollen startsida"><span className="brand-mark"><Radio size={23}/></span>händelsekollen<span className="brand-period">.</span></a><span className="source-label"><Rss size={15}/> Händelser från Polisen</span></div></header>
    <main className="workspace">
      <aside className="sidebar"><div className="eyebrow">DITT OMRÅDE</div><h1>Vad händer <br/>nära dig?</h1><p className="intro">Polisens senaste händelser, samlade på ett ställe.</p>
        <div className="place-picker"><label htmlFor="place">Sök din ort</label><Combobox items={suggestions} filter={() => true} value={place} onValueChange={choose} onInputValueChange={setPlaceQuery}><ComboboxInput id="place" placeholder="Skriv din ort…" className="w-full h-12 rounded-lg bg-white" showTrigger={false} showClear/><ComboboxContent><ComboboxEmpty>{placeQuery.trim().length < 2 ? "Skriv minst två bokstäver för att söka." : busy ? "Hämtar orter från Polisens notiser…" : "Inga hämtade händelser matchar orten."}</ComboboxEmpty><ComboboxList>{(item: string) => <ComboboxItem key={item} value={item} className="py-2.5 text-base">{item}</ComboboxItem>}</ComboboxList></ComboboxContent></Combobox><p className="picker-hint">Skriv minst två bokstäver och välj din ort bland förslagen.</p></div>
        <button className={`all-places ${!place ? "selected" : ""}`} onClick={() => choose(null)}><Globe2 size={19}/><span>Hela Sverige</span>{!place && <Check size={17}/>}</button>
        {place && <PlaceWatch place={place}/>}
        <AppInstall/>
        <div className="feed-note"><Rss size={19}/><div><strong>Från hela landet</strong><p>Polisens senaste notiser i hela landet. Utan vald ort visas alla hämtade notiser.</p></div></div>
        <div className="sidebar-bottom"><span className="small-label">KÄLLA</span><a href={source} target="_blank" rel="noreferrer">Polisens händelse-API <ArrowUpRight size={15}/></a><p>Fristående tjänst. Inte en del av Polismyndigheten.</p></div>
      </aside>
      <section className="main-feed" aria-label="Polishändelser">
        <div className="feed-heading"><div><div className="eyebrow">HÄNDELSEFLÖDET</div><h2>{place || "Hela Sverige"}</h2></div><button className="refresh" onClick={() => void refresh()} disabled={busy}><RefreshCw size={16} className={busy ? "spinning" : ""}/><span>{busy ? "Hämtar…" : "Hämta senaste"}</span></button></div>
        <div className="overview"><div><span className="overview-number">{ready ? filtered.length.toLocaleString("sv-SE") : "—"}</span><span>händelser i flödet</span></div><div><span className="overview-number">{busy ? "…" : failed ? "Ej nåbart" : "Polisen"}</span><span>källa</span></div><div className="update-info"><span className={`connection-dot ${busy || failed || stale ? "pending" : ""}`}/><span>{busy ? "Kontrollerar uppdateringar" : lastUpdated ? `Hämtat ${day(lastUpdated)} ${clock(lastUpdated)}` : "Ingen anslutning"}<small>Kontrollerar publicerade uppgifter var 20:e minut</small></span></div></div>
        {stale && <div role="status" className="warning"><AlertCircle size={18}/><p>Uppgifterna hämtades senast {day(lastUpdated)} kl. {clock(lastUpdated)}. Nyare uppgifter har ännu inte publicerats. {apiBase ? "Hämtningen kan vara fördröjd." : "GitHubs schemalagda hämtning kan dröja flera timmar."}</p></div>}
        {failed && <div role="alert" className="warning"><AlertCircle size={18}/><div><strong>Kunde inte hämta händelseflödet.</strong><p>{ready ? "Listan kan vara ofullständig eller innehålla tidigare hämtade uppgifter." : "Försök igen med Hämta senaste."}</p></div></div>}
        <div className="list-toolbar"><div>{place ? <span className="place-chip"><MapPin size={14}/>{place}<button aria-label="Ta bort ortsfilter" onClick={() => choose(null)}><X size={14}/></button></span> : <span>Senaste händelserna</span>}</div><span>Nyast först</span></div>
        <div aria-live="polite" className="sr-only">{busy ? "Hämtar händelseflödet." : `${filtered.length} händelser för ${place || "hela Sverige"}.`}</div>
        {!ready && busy ? <div className="loading-list">{[0,1,2,3].map(n => <div className="loading-row" key={n}><Skeleton className="h-5 w-12"/><div><Skeleton className="h-6 w-3/5 mb-4"/><Skeleton className="h-4 w-full"/><Skeleton className="h-4 w-1/3 mt-3"/></div></div>)}</div> : shown.length === 0 ? <Empty className="empty-state"><MapPin size={30}/><EmptyTitle>{busy ? "Hämtar händelser…" : ready ? "Inga händelser att visa" : "Flödet är inte tillgängligt"}</EmptyTitle><EmptyDescription>{place ? `Inga hämtade händelser är angivna för ${place}.` : "Händelser visas här när Polisens notiser har hämtats."}</EmptyDescription>{place && <button className="refresh" onClick={() => choose(null)}>Visa hela Sverige</button>}</Empty> : <div className="event-list">{shown.map((event,index) => <div key={event.url}>
          {(index === 0 || day(shown[index-1].publishedAt) !== day(event.publishedAt)) && <div className="date-divider"><span>{day(event.publishedAt)}</span><span className="date-rule"/></div>}
          <article className="event-row"><div className="event-time"><time dateTime={event.publishedAt}>{clock(event.publishedAt)}</time><span>Händelsetid</span></div><div className="event-content"><div className="event-meta"><span className={`category ${/trafik|rattfyll/i.test(event.category) ? "traffic" : /sammanfattning/i.test(event.category) ? "summary" : ""}`}>{event.category}</span>{event.updated && <span className="updated">Uppdaterad</span>}</div><h3><a href={event.url} target="_blank" rel="noreferrer">{event.description || event.category}<ArrowUpRight className="event-arrow" size={18}/></a></h3><div className="event-location"><MapPin size={14}/><span>{event.place}</span>{event.region !== event.place && <><span className="location-separator">·</span><span>{event.region}</span></>}</div>
            <div className="event-source"><a href={event.url} target="_blank" rel="noreferrer">Läs hela notisen hos Polisen <ArrowUpRight size={14}/></a></div></div></article>
        </div>)}</div>}
        {filtered.length > limit && <div className="load-more"><button onClick={() => setLimit(n => n+40)}>Visa fler händelser</button><span>Visar {shown.length} av {filtered.length.toLocaleString("sv-SE")}</span></div>}
        <footer className="feed-footer"><p>Uppgifterna är polisens inledande information och kan ändras. Notiserna visar ett urval av polisens arbete, inte alla inträffade brott.</p><span>Tider i svensk tid · Läs hela händelsen hos Polisen <ArrowUpRight size={13}/></span><a className="mobile-source" href={source} target="_blank" rel="noreferrer">Källa: Polisens händelse-API. Fristående tjänst.</a></footer>
      </section>
    </main>
  </div>;
}
