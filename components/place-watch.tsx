import { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { apiBase, readSaved, serviceWorkerReady } from '@/lib/app-config';
const ownerKey = 'watch-owner';
export function PlaceWatch({ place }: { place: string }) {
  const [watched, setWatched] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [supported, setSupported] = useState(false);
  const [iosInstall, setIosInstall] = useState(false);
  useEffect(() => {
    setSupported('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIosInstall(apple && !matchMedia('(display-mode: standalone)').matches && !(navigator as Navigator & { standalone?: boolean }).standalone);
    if (!apiBase) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/config`, { signal: controller.signal }).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => setKey(d.publicKey)).catch(() => setMessage('Bevakningstjänsten kan inte nås just nu.'));
    const owner = readSaved(ownerKey);
    if (owner) void fetch(`${apiBase}/subscription`, { headers: { Authorization: `Bearer ${owner}` }, signal: controller.signal }).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => setWatched(d.place || null)).catch(() => {});
    return () => controller.abort();
  }, []);
  const toggle = async () => {
    setBusy(true); setMessage('');
    try {
      if (watched === place) {
        const response = await fetch(`${apiBase}/subscription`, { method: 'DELETE', headers: { Authorization: `Bearer ${readSaved(ownerKey)}` }, signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw Error('Kunde inte stoppa bevakningen. Försök igen.');
        setWatched(null);
        const registration = await serviceWorkerReady();
        await (await registration.pushManager.getSubscription())?.unsubscribe();
        setMessage('Bevakningen är avstängd på den här enheten.');
        return;
      }
      // Permission must be requested in the original tap gesture, especially on iOS.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw Error('Notiser tilläts inte. Du kan ändra detta i webbläsarens eller telefonens inställningar.');
      let owner = readSaved(ownerKey);
      if (!owner) {
        owner = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('');
        localStorage.setItem(ownerKey, owner); // Must persist before creating a remote watch.
      }
      const registration = await serviceWorkerReady();
      const applicationServerKey = Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const response = await fetch(`${apiBase}/subscription`, { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${owner}` }, body:JSON.stringify({ place, subscription:subscription.toJSON() }), signal:AbortSignal.timeout(15000) });
      if (!response.ok) throw Error('Bevakningen kunde inte sparas. Försök igen.');
      setWatched(place); setMessage(`Du bevakar nu ${place} på den här enheten.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Kunde inte ändra bevakningen.'); }
    finally { setBusy(false); }
  };
  return <div className="place-watch"><button className="app-action" disabled={busy || !apiBase || !key || !supported || iosInstall} onClick={() => void toggle()}>{watched === place ? <BellOff size={17}/> : <Bell size={17}/>}<span>{busy ? 'Sparar…' : watched === place ? 'Stäng av bevakningen' : 'Få pushnotiser vid händelser'}</span></button>
    {!apiBase ? <p>Pushnotiser är inte aktiverade ännu.</p> : iosInstall ? <p>Installera webbappen på hemskärmen och öppna den därifrån för att aktivera notiser.</p> : !supported ? <p>Den här webbläsaren stöder inte pushnotiser. Prova en uppdaterad webbläsare.</p> : <p>{watched && watched !== place ? `Du bevakar ${watched}. Knappen byter bevakningen till ${place}. ` : ''}En ort per enhet. Vi sparar vald ort och enhetens pushprenumeration tills du stänger av bevakningen. Nya händelser skickas efter nästa hämtning.</p>}
    {message && <p role="status">{message}</p>}
  </div>;
}
