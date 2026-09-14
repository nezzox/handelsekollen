import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import webpush from 'web-push';
import { model, hash, validSubscription } from './model.mjs';

const root=resolve(import.meta.dirname,'..');
const storage=resolve(process.env.STORAGE_DIR || '/data');
const origin=process.env.SITE_ORIGIN || 'https://nezzox.github.io';
const interval=20*60*1000;
for (const name of ['VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT']) if (!process.env[name]) throw Error(`Missing ${name}`);
webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
await mkdir(storage,{recursive:true});
const data=resolve(storage,'feeds');
const state=model(resolve(storage,'watches.sqlite'));
let feeds=new Map(), places=new Set(), lastSuccess=null;
async function readFeeds() {
  const next=new Map();
  for(let i=0;i<21;i++) { try { next.set(i,JSON.parse(await readFile(resolve(data,`${i}.json`),'utf8'))); } catch { /* Partial initial failure is reported by the feed API. */ } }
  if (!next.size) throw Error('No feeds');
  feeds=next; places=new Set([...feeds.values()].flatMap(feed=>feed.events.map(e=>e.place)));
  return [...new Map([...feeds.values()].flatMap(feed=>feed.events).map(e=>[e.url,e])).values()];
}
// Never initialize a new installation from old data before its first successful fetch.
try { await readFeeds(); } catch {}
async function refresh() {
  const started=Date.now();
  try {
    await new Promise((done,fail) => {
      const child=spawn('python3',['scripts/fetch-feeds.py'],{cwd:root,env:{...process.env,FEED_CACHE_DIR:resolve(storage,'cache'),FEED_OUTPUT_DIR:data},stdio:'inherit'});
      const timeout=setTimeout(()=>child.kill('SIGKILL'),12*60*1000);
      child.on('error',error=>{clearTimeout(timeout);fail(error);});
      child.on('exit',code=>{clearTimeout(timeout);code===0?done():fail(Error('Feed collection failed'));});
    });
    state.ingest(await readFeeds());
    lastSuccess=new Date().toISOString();
    await state.deliver((sub,payload)=>webpush.sendNotification(sub,payload,{TTL:86400,timeout:10000}));
  } catch(error) { console.error('Refresh failed:', error.name); }
  finally { timer=setTimeout(refresh,Math.max(1000,interval-(Date.now()-started))); }
}
let timer;
const limits=new Map();
const server=createServer(async(req,res)=> {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  const reply=(status,body)=> { res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body)); };
  if (req.headers.origin && req.headers.origin!==origin) return reply(403,{error:'Origin not allowed'});
  if(req.headers.origin===origin) res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Methods','GET, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET' && path==='/health') return reply(lastSuccess?200:503,{lastSuccess});
  if(req.method==='GET' && path==='/config') return reply(state.ready()&&feeds.size?200:503,{publicKey:process.env.VAPID_PUBLIC_KEY});
  if(req.method==='GET' && /^\/data\/\d+\.json$/.test(path)) {
    const feed=feeds.get(Number(path.match(/\d+/)[0]));
    return reply(feed?200:503,feed || {error:'Feed not ready'});
  }
  if(path!=='/subscription') return reply(404,{error:'Not found'});
  const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!token) return reply(401,{error:'Invalid capability token'});
  if(req.method==='GET') return reply(200,state.watch(token));
  if(req.method==='DELETE') {state.remove(hash(token));return reply(200,{place:null});}
  if(req.method!=='PUT') return reply(405,{error:'Method not allowed'});
  // Bounded in-memory abuse control. Reverse proxies must additionally rate-limit by trusted client IP.
  const ip=req.socket.remoteAddress;
  const bucket=limits.get(ip) || {count:0,until:Date.now()+60000};
  if(Date.now()>bucket.until){bucket.count=0;bucket.until=Date.now()+60000;}
  if(++bucket.count>30) return reply(429,{error:'Too many requests'});
  limits.set(ip,bucket);
  for(const [key,value] of limits) if(value.until<Date.now()) limits.delete(key);
  try {
    if(!state.ready() || !feeds.size) return reply(503,{error:'Initial feed collection in progress'});
    if(!req.headers['content-type']?.startsWith('application/json')) return reply(415,{error:'JSON required'});
    let raw='';
    for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>8192){reply(413,{error:'Too large'});req.destroy();return;}}
    const body=JSON.parse(raw);
    if(!places.has(body.place) || !validSubscription(body.subscription)) return reply(400,{error:'Invalid locality or subscription'});
    if(!state.watch(token).place && state.db.prepare('SELECT count(*) AS n FROM subscriptions').get().n>=10000) return reply(503,{error:'Capacity reached'});
    state.put(token,body.place,body.subscription);
    return reply(200,{place:body.place});
  } catch {return reply(400,{error:'Could not save subscription'});}
});
server.requestTimeout=15000;
server.listen(Number(process.env.PORT || 8080),'0.0.0.0');
void refresh();
process.on('SIGTERM',()=>{clearTimeout(timer);server.close(()=>process.exit(0));});
