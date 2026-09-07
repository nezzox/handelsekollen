import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../lib/rss.ts';
const wrap = (title, link = 'https://polisen.se/aktuellt/handelser/test/') => `<rss><channel><item><title>${title}</title><description><![CDATA[<p>En bil &amp; en cykel.</p>]]></description><link>${link}</link><pubDate>Mon, 07 Sep 2026 07:31:57 +0200</pubDate></item></channel></rss>`;
test('Updated title keeps multi-part category and locality', () => {
  const [event] = parseFeed(wrap('Uppdaterad 2026-09-07 08:01:00 7 september 07.31, Trafikolycka, singel, Norrköping'), 'Östergötland');
  assert.equal(event.place, 'Norrköping');
  assert.equal(event.category, 'Trafikolycka, singel');
  assert.equal(event.description, 'En bil & en cykel.');
  assert.equal(event.publishedAt, '2026-09-07T05:31:57.000Z');
  assert.equal(event.updated, true);
});
test('Missing locality falls back to its source region', () => {
  assert.equal(parseFeed(wrap('7 september 07.31, Brand,'), 'Kronoberg')[0].place, 'Kronoberg');
});
test('Untrusted links and HTML error pages are not treated as events', () => {
  assert.equal(parseFeed(wrap('7 september 07.31, Brand, Motala', 'javascript:alert(1)'), 'Östergötland').length, 0);
  assert.throws(() => parseFeed('<html>Blocked</html>', 'Östergötland'));
});
