import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { database } from '../../server/store.mjs';
import { createFlightServer } from '../../server.mjs';
import { captureFlight } from '../../src/game/checkpoints.js';

const uri = process.env.SKY_TEST_DATABASE_URL;
if (!uri || uri===process.env.DATABASE_URL) throw new Error('Use a separate SKY_TEST_DATABASE_URL test database.');

function checkpoint(wave) {
  const ships = ['VEGA','KIT','NOVA'].map(name=>({name,hp:64,hidden:0,fireCd:1,bombCd:2,specialCd:3}));
  return captureFlight({state:'waveclear',wave,runMode:'standard',hp:51,lives:1,score:104000,
    _rollHinted:true,_siphonKills:1,maxCombo:15,ringMaxHpBonus:0,upgradeRanks:{},
    stats:{kills:5,shots:185,hits:7,rings:1},player:{meter:32,bombs:1},wingmates:{list:ships}});
}

test('MySQL, account restore, Checkout and signed event delivery', async t=>{
  const db=await database(uri,{migrate:true});
  t.after(()=>db.end());
  const stripe=new Stripe('sk_test_offline');
  const secret=randomUUID();
  const origin='http://127.0.0.1:8747';
  const sessions=new Map(), keys=new Map();
  // Replace only provider network calls. Signature verification, storage,
  // cookies, distribution and the public HTTP routes run unmodified.
  stripe.checkout.sessions.create=async (options,{idempotencyKey:key})=>{
    assert.equal(options.mode,'payment');
    assert.equal(options.locale,'en');
    assert.equal(options.metadata.userId,options.client_reference_id);
    assert.equal(options.metadata.orderId,key);
    assert.equal(options.adaptive_pricing.enabled,false);
    assert.equal(options.success_url,origin+'/?checkout=return');
    assert.equal(options.cancel_url,origin+'/?checkout=cancel');
    if (keys.has(key)) return sessions.get(keys.get(key));
    const id='cs_test_'+randomUUID();
    const {currency,unit_amount}=options.line_items[0].price_data;
    const session={id,metadata:options.metadata,client_reference_id:options.client_reference_id,
      mode:'payment',status:'open',livemode:false,currency,amount_total:unit_amount,
      url:'https://checkout.stripe.com/c/pay/'+id};
    sessions.set(id,session);
    keys.set(key,id);
    return session;
  };
  stripe.checkout.sessions.retrieve=async id=>sessions.get(id);
  stripe.checkout.sessions.expire=async id=>{sessions.get(id).status='expired';};
  const server=await createFlightServer({db,stripe,secret,origin});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const post=(path,data,cookie='',from=origin,signature='')=>fetch(base+'/api/'+path,{method:'POST',
    headers:{origin:from,cookie,'stripe-signature':signature,'content-type':'application/json'},body:JSON.stringify(data)});
  const get=(path,cookie='',headers={})=>fetch(base+'/api/'+path,{headers:{cookie,...headers}});
  const status=async cookie=>(await (await get('account',cookie)).json());
  const credentials={username:'qa_'+randomUUID().slice(0,12),password:randomUUID()};
  const cookieOf=resp=>{
    assert.equal(resp.status,200);
    const cookie=resp.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly; SameSite=Lax/);
    return cookie.split(';')[0];
  };
  assert.equal((await post('register',credentials,'','https://invalid.example')).status,403);
  assert.equal((await post('checkout',{})).status,401);
  const cookie=cookieOf(await post('register',{...credentials,unlocked:true}));
  const {pilot}=await status(cookie);
  const pilotId=pilot.id;
  assert(!pilot.unlocked && !pilot.password_hash);
  assert.equal((await post('login',{...credentials,password:randomUUID()})).status,401);
  assert.equal((await post('register',credentials)).status,409);
  const other=cookieOf(await post('register',{...credentials,username:'b'+credentials.username}));
  const bonus=(token,id='phantom')=>post('career',{action:'unlock',id,pilotId,payment:'purchase',paid:true,sc:9000},token);
  assert.equal((await bonus('')).status,401);
  assert.equal((await bonus(other)).status,401);
  assert.equal((await bonus(cookie)).status,409);
  assert.equal((await get('waves/13',cookie)).status,403);
  assert.equal((await get('waves/26',cookie)).status,403);
  const save=(checkpoint,revision,token=cookie)=>post('checkpoint',{pilotId,revision,checkpoint},token);
  assert.equal((await save(checkpoint(15),0)).status,403);
  assert.equal((await save({unlocked:true},0)).status,400);
  const handoff=checkpoint(12);
  assert.equal((await save(handoff,0,other)).status,401);
  assert.equal((await save(handoff,0)).status,200);
  assert.equal((await save(null,0)).status,409);
  assert.deepEqual((await status(cookie)).pilot.checkpoint,handoff);
  const buy=(currency,consent=true)=>post('checkout',{pilotId,currency,consent,amount:1},cookie);
  assert.equal((await buy('usd',false)).status,400);
  assert.equal((await buy('cad')).status,400);
  const [a,b]=await Promise.all([buy('usd'),buy('usd')]);
  assert.deepEqual(await a.json(),await b.json());
  assert.equal(keys.size,1);
  let session;
  for(const [currency,amount] of Object.entries({usd:500,jpy:500,eur:400,gbp:400})) {
    const {url}=await (await buy(currency)).json();
    session=sessions.get(url.split('/').pop());
    assert.equal(session.amount_total,amount);
    assert.equal(session.currency,currency);
  }
  assert.equal([...sessions.values()].filter(s=>s.status==='open').length,1);
  await fetch(base+'/?checkout=return',{headers:{cookie}});
  assert(!(await status(cookie)).pilot.unlocked);
  const webhook=(event,key=secret)=>{
    const payload=JSON.stringify(event);
    const sig=stripe.webhooks.generateTestHeaderString({payload,secret:key});
    return post('stripe/webhook',event,'',origin,sig);
  };
  const event=(fields={},type='completed')=>({id:'evt_'+randomUUID(),type:'checkout.session.'+type,
    livemode:false,data:{object:{...session,status:'complete',payment_status:'paid',...fields}}});
  const paid=event();
  assert.equal((await webhook(paid,randomUUID())).status,400);
  for (const patch of [{amount_total:1},{currency:'jpy'},{client_reference_id:'other'},{id:'cs_unrelated'},{livemode:true}]) {
    assert.equal((await webhook(event(patch))).status,400);
  }
  const pending=event({payment_status:'unpaid'});
  assert.equal((await webhook(pending)).status,200);
  assert((await status(cookie)).pending);
  assert(!(await status(cookie)).pilot.unlocked);
  assert.deepEqual(await (await buy('gbp')).json(),{pending:true});
  const delayed=event({},'async_payment_succeeded');
  const deliveries=await Promise.all([webhook(delayed),webhook(delayed),webhook(paid),webhook(pending)]);
  assert(deliveries.every(r=>r.status===200));
  assert.equal((await webhook(event({},'async_payment_failed'))).status,200);
  const [[receipt]]=await db.execute('SELECT COUNT(*) AS n FROM sky_stripe_events WHERE id=?',[delayed.id]);
  assert.equal(receipt.n,1);
  const [[order]]=await db.execute('SELECT state FROM sky_orders WHERE stripe_session=?',[session.id]);
  assert.equal(order.state,'paid');
  assert.deepEqual(await (await buy('eur')).json(),{unlocked:true});
  assert.equal(keys.size,4);
  assert(!(await status(other)).pilot.unlocked);
  assert.equal((await get('waves/13',other)).status,403);
  const {pilot:guest}=await status(other);
  const extraOrder=await (await post('checkout',{pilotId:guest.id,currency:'jpy',consent:true},other)).json();
  const extra=sessions.get(extraOrder.url.split('/').pop());
  assert.equal((await webhook(event({...extra,status:'complete',payment_status:'unpaid'}))).status,200);
  assert((await status(other)).pending);
  assert.equal((await webhook(event({...extra,status:'complete',payment_status:'unpaid'},'async_payment_failed'))).status,200);
  assert((await status(other)).retryPayment);
  assert(!(await status(other)).pilot.unlocked);
  const second=cookieOf(await post('login',credentials));
  assert((await status(second)).pilot.unlocked);
  assert.deepEqual((await status(second)).pilot.checkpoint,handoff);
  const gift=await bonus(second);
  assert.equal(gift.status,200);
  assert.equal((await gift.json()).career.selected,'phantom');
  assert.equal((await bonus(cookie,'titan')).status,409);
  assert.equal((await save({...checkpoint(5),fighter:'titan'},1)).status,403);
  const js=await (await get('play.js',second)).text();
  assert(js.includes('Blast Doors') && js.includes('BLACK SUN'));
  // The compressed bundle is reused across requests of the same edition.
  for(const encoding of ['gzip','deflate','identity']){
    const locked=await get('play.js',other,{'Accept-Encoding':encoding});
    assert.match(locked.headers.get('cache-control'),/private.*no-store/);
    assert(!(await locked.text()).includes('Blast Doors'));
    const full=await get('play.js',second,{'Accept-Encoding':encoding});
    assert.equal(await full.text(),js);
  }
  for (let wave=13;wave<=26;wave++) {
    const res=await get('waves/'+wave,second);
    assert.equal(res.status,200);
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert((await res.json()).events.length>0);
  }
  const media=await get('media',second,{Range:'bytes=0-7'});
  assert.equal(media.status,206);
  assert.match(media.headers.get('cache-control'),/private/);
  assert.equal((await media.arrayBuffer()).byteLength,8);
  assert.equal((await save(checkpoint(20),1,second)).status,200);
  assert.equal((await save(null,2,second)).status,200);
  assert.equal((await save(handoff,2,cookie)).status,409);
  assert.equal((await status(cookie)).pilot.checkpoint,null);
  assert((await status(cookie)).pilot.unlocked);
  assert.equal((await post('logout',{},second)).status,200);
  assert.equal((await get('waves/26',second)).status,401);
  assert.equal((await get('waves/26',cookie)).status,200);
});
