import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

spec = importlib.util.spec_from_file_location("fetch_feeds", Path(__file__).resolve().parents[1] / "scripts/fetch-feeds.py")
feeds = importlib.util.module_from_spec(spec)
spec.loader.exec_module(feeds)


def entry(i, place, summary="Kort notis", location="Östergötlands län"):
    return dict(id=i, datetime="2026-11-28 8:40:52 +01:00", name=f"28 november 08.38, Trafikolycka, vilt, {place}",
                summary=summary, type="Trafikolycka, vilt", url=f"/aktuellt/handelser/2026/november/28/{i}/",
                location={"name": location, "gps": "58.49,15.56"})


class PoliceApiTest(unittest.TestCase):
    def test_localities_and_county_are_distinct(self):
        rows = feeds.parse_events([entry(1, "Linköping"), entry(2, "Norrköping"), entry(3, "Östergötlands län"), entry(4, "Annat", location="Vara")])
        self.assertEqual([r["place"] for r in rows], ["Linköping", "Norrköping", "Östergötlands län", "Vara"])
        self.assertEqual(rows[0]["region"], "Östergötlands län")
        self.assertEqual(rows[0]["publishedAt"], "2026-11-28T07:40:52+00:00")

    def test_deduplication_and_no_fulltext(self):
        item = entry(1, "Linköping")
        rows = feeds.parse_events([item, {**item, "summary": "dubblett"}, {**item, "id": 2}])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["description"], "Kort notis")
        self.assertEqual(rows[0]["url"], "https://polisen.se/aktuellt/handelser/2026/november/28/1/")
        self.assertNotIn("body", rows[0])

    def test_invalid_data_never_replaces_good_snapshot(self):
        item = entry(1, "Linköping")
        for payload in ({}, [], [{**item, "url": "//example.com/aktuellt/handelser/1/"}],
                        [{**item, "url": "https://polisen.se@evil.example/aktuellt/handelser/1/"}]):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                feeds.parse_events(payload)

    def test_404_stops_later_runs_without_overwriting_the_feed(self):
        with tempfile.TemporaryDirectory() as d, patch.dict(feeds.os.environ, {"FEED_STATE_DIR": d, "FEED_OUTPUT_DIR": d}):
            previous = Path(d) / "events.json"
            previous.write_text("previous data")
            with patch.object(feeds, "build_opener") as opener:
                opener.return_value.open.side_effect = HTTPError(feeds.API, 404, "Not Found", {}, None)
                with self.assertRaises(HTTPError):
                    feeds.main()
                with self.assertRaises(SystemExit):
                    feeds.main()
                self.assertEqual(opener.call_count, 1)
                self.assertEqual(previous.read_text(), "previous data")


if __name__ == "__main__":
    unittest.main()
