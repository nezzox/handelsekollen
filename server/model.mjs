import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
export const hash = value => createHash('sha256').update(value).digest('hex');
export function validSubscription(sub) {
  try {
    const url = new URL(sub.endpoint);
    const allowed = url.hostname === 'fcm.googleapis.com' || url.hostname === 'updates.push.services.mozilla.com' || url.hostname === 'web.push.apple.com' || url.hostname.endsWith('.notify.windows.com');
    return allowed && url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash && sub.endpoint.length < 4096 && /^[A-Za-z0-9_-]{87}$/.test(sub.keys.p256dh) && /^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth);
  } catch { return false; }
}
export function model(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS events (url TEXT PRIMARY KEY, place TEXT NOT NULL, published TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS subscriptions (owner TEXT PRIMARY KEY, endpoint TEXT UNIQUE NOT NULL, subscription TEXT NOT NULL, place TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS outbox (owner TEXT PRIMARY KEY, body TEXT NOT NULL, place TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  return {
    db,
    ready: () => !!db.prepare("SELECT value FROM meta WHERE key='initialized'").get(),
    watch: (owner) => db.prepare('SELECT place FROM subscriptions WHERE owner=?').get(hash(owner)) || {place:null},
    put(owner, place, subscription) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO subscriptions VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET endpoint=excluded.endpoint, subscription=excluded.subscription, place=excluded.place').run(hash(owner), hash(subscription.endpoint), JSON.stringify(subscription), place);
        db.prepare('DELETE FROM outbox WHERE owner=?').run(hash(owner));
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    remove(ownerHash) {
      db.prepare('DELETE FROM subscriptions WHERE owner=?').run(ownerHash);
      db.prepare('DELETE FROM outbox WHERE owner=?').run(ownerHash);
    },
    ingest(events, now=Date.now()) {
      const initialized = this.ready();
      db.exec('BEGIN IMMEDIATE');
      try {
        const added=[];
        for (const event of events) {
          const result = db.prepare('INSERT OR IGNORE INTO events VALUES(?,?,?)').run(event.url,event.place,event.publishedAt);
          if (result.changes && initialized && Date.parse(event.publishedAt) >= now - 86400000 && Date.parse(event.publishedAt) <= now + 300000) added.push(event);
        }
        for (const sub of db.prepare('SELECT owner,place FROM subscriptions').all()) {
          const matching=added.filter(event => event.place === sub.place);
          if (!matching.length) continue;
          const body = matching.length === 1 ? matching[0].description.slice(0,180) : `${matching.length} nya händelser. Senast: ${matching[0].description.slice(0,150)}`;
          // One pending notification per device: coalesce when the push provider is unavailable.
          db.prepare('INSERT INTO outbox VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET body=excluded.body,place=excluded.place,created=excluded.created').run(sub.owner,body,sub.place,now);
        }
        db.prepare("INSERT OR REPLACE INTO meta VALUES('initialized','1')").run();
        db.prepare('DELETE FROM events WHERE published < ?').run(new Date(now-30*86400000).toISOString());
        db.prepare('DELETE FROM outbox WHERE created < ?').run(now-86400000);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    async deliver(send) {
      for (const row of db.prepare('SELECT o.*,s.subscription FROM outbox o JOIN subscriptions s USING(owner)').all()) {
        try {
          await send(JSON.parse(row.subscription), JSON.stringify({place:row.place,body:row.body}));
          db.prepare('DELETE FROM outbox WHERE owner=? AND created=?').run(row.owner,row.created);
        } catch (error) { if ([404,410].includes(error.statusCode)) this.remove(row.owner); }
      }
    }
  };
}
