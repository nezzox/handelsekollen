"""Enrich RSS items with cached article bodies within a bounded request budget."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import json
import os
import time

from article_body import parse_article_body


def enrich_bodies(results, cache_directory):
    cache_path = Path(cache_directory) / "bodies.json"
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    unique = {event["url"]: event for _, data, _ in results for event in data["events"]}
    now = time.time()
    deadline = time.monotonic() + int(os.environ.get("BODY_FETCH_BUDGET_SECONDS", "420"))

    def signature(event):
        return sha256((event["title"] + "\n" + event["description"]).encode()).hexdigest()

    def fetch_body(event):
        url = event["url"]
        if time.monotonic() >= deadline:
            return url, None
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.netloc != "polisen.se" or not parsed.path.startswith("/aktuellt/handelser/"):
            return url, None
        try:
            request = Request(url, headers={"Accept": "text/html", "User-Agent": "Handelsekollen/1.0 (RSS reader)"})
            with urlopen(request, timeout=15) as response:
                if urlparse(response.url).netloc != "polisen.se":
                    raise ValueError("Unexpected redirect")
                html = response.read(2_000_001)
            if len(html) > 2_000_000:
                raise ValueError("Event page too large")
            paragraphs = parse_article_body(html.decode("utf-8-sig"))
            return url, {"signature": signature(event), "paragraphs": paragraphs, "checkedAt": datetime.now(timezone.utc).isoformat(), "retryAfter": 0}
        except Exception:
            return url, {"signature": signature(event), "retryAfter": now + 900}

    pending = []
    for event in unique.values():
        saved = cache.get(event["url"], {})
        if saved.get("signature") != signature(event) or ("paragraphs" not in saved and saved.get("retryAfter", 0) <= now):
            pending.append(event)
    pending.sort(key=lambda event: event["publishedAt"], reverse=True)
    print(f"Article bodies: {len(pending)} to fetch, {len(unique) - len(pending)} cached or deferred", flush=True)
    processed = 0
    with ThreadPoolExecutor(max_workers=6) as executor:
        for url, result in executor.map(fetch_body, pending):
            if result is not None:
                cache[url] = result
                processed += 1
                if processed % 100 == 0:
                    print(f"Article bodies: fetched {processed}/{len(pending)}", flush=True)

    ready = 0
    for _, data, _ in results:
        for event in data["events"]:
            saved = cache.get(event["url"], {})
            current = saved.get("signature") == signature(event)
            event["body"] = saved.get("paragraphs", []) if current else []
            event["bodyStatus"] = "ready" if current and "paragraphs" in saved else "unavailable" if current else "pending"
            if event["bodyStatus"] == "ready":
                ready += 1
    # Keep only events still present in the RSS feeds. Cache is not an archive.
    cache = {url: entry for url, entry in cache.items() if url in unique}
    temporary = cache_path.with_suffix(".tmp")
    temporary.write_text(json.dumps(cache, ensure_ascii=False))
    temporary.replace(cache_path)
    print(f"Article bodies ready: {ready}/{sum(len(data['events']) for _, data, _ in results)}", flush=True)
