export type PoliceEvent = { title: string; description: string; category: string; place: string; region: string; url: string; publishedAt: string; updated: boolean; body?: string[]; bodyStatus?: "ready" | "pending" | "unavailable" };
function decode(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&#(x[\da-f]+|\d+);/gi, (_, n: string) => {
    const code = n[0].toLowerCase() === "x" ? parseInt(n.slice(1),16) : parseInt(n,10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  }).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n: string) => ({amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[n] || ""));
}
function clean(value: string) { return decode(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); }
export function parseFeed(xml: string, region: string): PoliceEvent[] {
  if (!/<rss[\s>]/i.test(xml) || !/<channel[\s>]/i.test(xml)) throw new Error("Ogiltigt RSS-flöde");
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(match => {
    const get = (tag: string) => clean(match[1].match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,"i"))?.[1] || "");
    const title = get("title"), url = get("link"), date = Date.parse(get("pubDate"));
    let parsed: URL; try { parsed = new URL(url); } catch { return []; }
    if (!title || !Number.isFinite(date) || parsed.hostname !== "polisen.se" || parsed.protocol !== "https:") return [];
    const parts = title.replace(/^Uppdaterad\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s*/i, "").split(/,\s*/);
    return [{ title, description: get("description"), category: parts.length >= 3 ? parts.slice(1,-1).join(", ") || "Händelse" : "Händelse", place: (parts.length >= 3 ? parts[parts.length-1] : "") || region, region, url, publishedAt: new Date(date).toISOString(), updated: /^Uppdaterad\b/.test(title) }];
  });
}
