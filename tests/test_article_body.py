import sys
from pathlib import Path
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from article_body import parse_article_body


class ArticleBodyTest(unittest.TestCase):
    def test_only_editorial_body_and_paragraphs(self):
        html = '''<nav>Kontakt</nav><main><p class="preamble">Ingress</p>
        <div class="event-content"><div class="text-body editorial-html">
        <p>Första &amp; <strong>viktigaste</strong> stycket.</p>
        <p>Andra stycket.<br>Ny rad.</p><h2>Uppdatering</h2>
        <ul><li>En uppgift</li><li>En till</li></ul>
        <script>malicious()</script></div><div>Text av Någon</div></div></main>'''
        self.assertEqual(parse_article_body(html), ["Första & viktigaste stycket.", "Andra stycket.", "Ny rad.", "Uppdatering", "En uppgift", "En till"])

    def test_missing_body_is_error(self):
        with self.assertRaises(ValueError):
            parse_article_body('<html><body>Tillfälligt fel</body></html>')

    def test_empty_body_is_valid(self):
        self.assertEqual(parse_article_body('<div class="text-body editorial-html"></div>'), [])
