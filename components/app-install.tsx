import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { readSaved, save, serviceWorkerReady } from "@/lib/app-config";
type InstallEvent = Event & { prompt(): Promise<{ outcome: string }> };
export function AppInstall() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if ('serviceWorker' in navigator) void serviceWorkerReady().catch(() => {});
    const mode = matchMedia('(display-mode: standalone)');
    const update = () => setStandalone(mode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    update(); mode.addEventListener('change', update);
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIos(apple); setMobile(apple || /Android/.test(navigator.userAgent));
    setDismissed(Number(readSaved('install-dismissed')) > Date.now() - 7 * 86400000);
    const onPrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const onInstalled = () => { setStandalone(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { mode.removeEventListener('change', update); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  if (standalone || dismissed || (!mobile && !prompt)) return null;
  const install = async () => {
    if (!prompt) { setHelp(true); return; }
    try { const result = await prompt.prompt(); if (result.outcome === 'accepted') setDismissed(true); }
    catch { setHelp(true); }
    finally { setPrompt(null); }
  };
  return <div className="app-install"><button className="install-dismiss" aria-label="Dölj installationsförslaget" onClick={() => { save('install-dismissed', String(Date.now())); setDismissed(true); }}><X size={16}/></button><strong>Händelsekollen på hemskärmen</strong><p>Öppna händelserna direkt, som en app.</p><button className="app-action" onClick={() => void install()}><Download size={17}/>Installera webbappen</button>{help && <p role="status">{ios ? 'Öppna Dela-menyn i webbläsaren och välj Lägg till på hemskärmen. Öppna sedan appen från dess ikon.' : 'Öppna webbläsarens meny och välj Installera app eller Lägg till på startskärmen. Om valet saknas, prova Chrome.'}</p>}</div>;
}
