// Set only after the independent HTTPS service has been deployed and verified.
export const apiBase = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
export const serviceWorkerReady = () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => navigator.serviceWorker.ready);
export const readSaved = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const save = (key: string, value: string | null) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* Filtering/install UI still works without storage. */ } };
