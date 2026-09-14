import test from 'node:test';
import assert from 'node:assert/strict';
import { model, validSubscription, hash } from './model.mjs';
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:'a'.repeat(87),auth:'b'.repeat(22)}};
const event=(id,place='Linköping')=>({url:`https://polisen.se/aktuellt/handelser/${id}`,place,publishedAt:new Date().toISOString(),description:'En ny händelse'});
test('only new matching events notify; initial history and repeated fetches do not',async()=>{
 const m=model(':memory:');
 try {
  m.ingest([event('old')]);m.put('owner','Linköping',subscription);
  m.ingest([event('old'),event('other','Stockholm'),event('new')]);
  const received=[];await m.deliver(async(sub,payload)=>received.push(JSON.parse(payload)));
  assert.equal(received.length,1);assert.equal(received[0].place,'Linköping');
  m.ingest([event('old'),event('other','Stockholm'),event('new')]);
  await m.deliver(async()=>assert.fail('duplicate notification'));
 } finally {m.db.close();}
});
test('locality change clears pending notifications; another token cannot steal endpoint',()=>{
 const m=model(':memory:');try{
  m.ingest([]);m.put('owner','Linköping',subscription);m.ingest([event('new')]);
  assert.throws(()=>m.put('stranger','Stockholm',subscription));
  m.put('owner','Stockholm',subscription);
  assert.equal(m.db.prepare('SELECT count(*) n FROM outbox').get().n,0);
  assert.equal(m.watch('owner').place,'Stockholm');
  m.remove(hash('owner'));assert.equal(m.watch('owner').place,null);
 }finally{m.db.close();}
});
test('transient failures retry; expired endpoints remove stored subscription',async()=>{
 const m=model(':memory:');try{
  m.ingest([]);m.put('owner','Linköping',subscription);m.ingest([event('new')]);
  await m.deliver(async()=>{throw {statusCode:503};});assert.equal(m.db.prepare('SELECT count(*) n FROM outbox').get().n,1);
  await m.deliver(async()=>{throw {statusCode:410};});assert.equal(m.watch('owner').place,null);
 }finally{m.db.close();}
});
test('reject non-push destinations, credentials, insecure URLs and invalid keys',()=>{
 assert.ok(validSubscription(subscription));
 for(const endpoint of ['http://fcm.googleapis.com/test','https://127.0.0.1/test','https://fcm.googleapis.com.evil.test/','https://evil@fcm.googleapis.com/test','https://fcm.googleapis.com:8443/test']) assert.equal(validSubscription({...subscription,endpoint}),false);
 assert.equal(validSubscription({...subscription,keys:{p256dh:'bad',auth:'bad'}}),false);
});
