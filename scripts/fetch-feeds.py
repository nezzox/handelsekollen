"""Fetch only the configured police RSS sources; keep last good data per feed."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
import json
import os
import subprocess
import xml.etree.ElementTree as ET
from enrich_bodies import enrich_bodies

ROOT = Path(__file__).resolve().parent.parent
FEEDS = json.loads((ROOT / "lib/feeds.json").read_text())
CACHE = Path(os.environ.get("FEED_CACHE_DIR", str(ROOT / ".feed-cache")))
OUTPUT = Path(os.environ.get("FEED_OUTPUT_DIR", str(ROOT / "public/data")))
CACHE.mkdir(parents=True, exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)

def fetch_feed(pair):
    index, feed = pair
    path = CACHE / f"{index}.json"
    error = None
    for _ in range(2):
        try:
            req = Request(feed["url"], headers={"Accept": "application/rss+xml", "User-Agent": "Handelsekollen/1.0 (RSS reader)"})
            with urlopen(req, timeout=30) as response:
                data = response.read(5_000_001)
            if len(data) > 5_000_000:
                raise ValueError("RSS response too large")
            root = ET.fromstring(data)
            if root.tag != "rss" or root.find("channel") is None:
                raise ValueError("Invalid RSS response")
            # Reuse precisely the same parser as the original application.
            process = subprocess.run(
                ["node", "--experimental-strip-types", "scripts/parse-feed.mjs", feed["name"]],
                input=data, capture_output=True, cwd=ROOT, check=True,
            )
            events = json.loads(process.stdout)
            if len(events) != len(root.findall("./channel/item")):
                raise ValueError("Some RSS entries could not be parsed")
            result = {"events": events, "fetchedAt": datetime.now(timezone.utc).isoformat(), "failed": False}
            path.write_text(json.dumps(result, ensure_ascii=False))
            print(f"OK {feed['name']}: {len(events)}", flush=True)
            return index, result, True
        except Exception as exc:
            error = type(exc).__name__
    result = json.loads(path.read_text()) if path.exists() else {"events": [], "fetchedAt": None}
    result["failed"] = True
    print(f"FAILED {feed['name']}: {error}; retaining last successful data", flush=True)
    return index, result, False

with ThreadPoolExecutor(max_workers=6) as executor:
    results = list(executor.map(fetch_feed, enumerate(FEEDS)))
if not any(success for _, _, success in results):
    raise SystemExit("All feeds failed: stop deployment and keep the previously published site.")
enrich_bodies(results, CACHE)
for index, result, _ in results:
    (OUTPUT / f"{index}.json").write_text(json.dumps(result, ensure_ascii=False))
print(f"Completed: {sum(success for _, _, success in results)}/{len(FEEDS)} feeds")
