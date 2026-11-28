"""Fetch one shared snapshot from the official Police events API."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parent.parent
API = "https://polisen.se/api/events"
MAX_BYTES = 2_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def parse_events(payload):
    if not isinstance(payload, list) or not payload:
        raise ValueError("Expected a non-empty Police API list")
    events, ids, urls = [], set(), set()
    for item in payload:
        try:
            event_id = item["id"]
            title, summary, category = (item[k].strip() for k in ("name", "summary", "type"))
            date = datetime.strptime(item["datetime"], "%Y-%m-%d %H:%M:%S %z")
            location = item["location"]["name"].strip()
            url = urljoin(API, item["url"].strip())
            parts = urlsplit(url)
            if (type(event_id) is not int or event_id <= 0 or not title or not category or not location
                    or date.tzinfo is None or parts.scheme != "https" or parts.netloc != "polisen.se"
                    or not parts.path.startswith("/aktuellt/handelser/")):
                raise ValueError("Invalid Police API entry")
        except (AttributeError, KeyError, TypeError, ValueError) as error:
            raise ValueError("Malformed Police API entry; keeping the previous snapshot") from error
        if event_id in ids or url in urls:
            continue
        ids.add(event_id)
        urls.add(url)
        # County-level API locations can have a municipality in the headline.
        prefix, separator, suffix = title.rpartition(", ")
        place = suffix.strip() if location.casefold().endswith(" län") and separator and "," in prefix else location
        events.append(dict(title=title, description=summary, category=category,
                           place=place or location, region=location, url=url,
                           publishedAt=date.astimezone(timezone.utc).isoformat(),
                           updated=title.casefold().startswith("uppdaterad ")))
    return sorted(events, key=lambda e: e["publishedAt"], reverse=True)


def main():
    marker = Path(os.environ.get("FEED_STATE_DIR", ROOT / ".feed-cache")) / "events-not-found"
    if marker.exists():
        raise SystemExit("Polisens API har svarat 404. Automatisk hämtning är stoppad.")
    req = Request(API, headers={"Accept": "application/json",
                                "User-Agent": "Handelsekollen/2.0 (+https://nezzox.github.io/handelsekollen/)"})
    try:
        with build_opener(NoRedirect).open(req, timeout=30) as response:
            raw = response.read(MAX_BYTES + 1)
    except HTTPError as error:
        if error.code == 404:
            marker.parent.mkdir(parents=True, exist_ok=True)
            marker.touch()
        raise
    if len(raw) > MAX_BYTES:
        raise ValueError("Police API response too large")
    events = parse_events(json.loads(raw))
    output = Path(os.environ.get("FEED_OUTPUT_DIR", ROOT / "public/data"))
    output.mkdir(parents=True, exist_ok=True)
    temp = output / "events.json.tmp"
    temp.write_text(json.dumps(dict(events=events, fetchedAt=datetime.now(timezone.utc).isoformat()),
                               ensure_ascii=False), encoding="utf-8")
    temp.replace(output / "events.json")
    print(f"Polisens API: {len(events)} aktuella notiser.")


if __name__ == "__main__":
    main()
