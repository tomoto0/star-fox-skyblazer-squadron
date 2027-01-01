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
    const ship=options.metadata.fighter,arena=options.metadata.arena;
    const suffix=arena?'&arena='+arena:ship?'&fighter='+ship:'';
    assert.equal(options.metadata.sku,arena?'skyblazer-arena-'+arena+'-v1':ship?'skyblazer-fighter-'+ship+'-v1':'skyblazer-full-v1');
    assert.equal(options.success_url,origin+'/?checkout=return'+suffix);
    assert.equal(options.cancel_url,origin+'/?checkout=cancel'+suffix);
    assert.equal(options.line_items[0].quantity,1);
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

  await t.test('Air Duel orders restore one arena without granting a campaign or a fighter',async()=>{
    const sign={...credentials,username:'a'+credentials.username};
    const user=cookieOf(await post('register',sign)),account=await status(user);
    const pay=(arena,params={})=>post('checkout',{arena,pilotId:account.pilot.id,currency:'jpy',consent:true,...params},user);
    assert.equal((await get('arenas/cascade')).status,401);
    assert.equal((await get('arenas/cascade',cookie)).status,403);
    assert.equal((await pay('atoll')).status,400);
    assert.equal((await pay('cascade',{fighter:'titan'})).status,400);
    // Open the default quote, then change currency on the same arena.
    const usd=await (await pay('cascade',{currency:'usd'})).json();
    const first=sessions.get(usd.url.split('/').pop());
    assert.equal(first.currency,'usd');
    assert.equal(first.amount_total,149);
    assert.equal(first.status,'open');
    const orders=[['cascade','jpy',150],['ember','eur',119],['drift','gbp',119]];
    for(const [arena,currency,amount] of orders){
      const path='arenas/'+arena;
      const [a,b]=await Promise.all([pay(arena,{currency}),pay(arena,{currency})]);
      assert.equal(a.status,200);
      assert.equal(b.status,200);
      const order=await a.json();
      assert.deepEqual(order,await b.json());
      const item=sessions.get(order.url.split('/').pop());
      assert.equal(first.status,'expired');
      assert.equal(item.currency,currency);
      assert.equal(item.amount_total,amount);
      assert.equal((await status(user)).arenas[arena].currency,currency);
      assert.equal((await get(path,user)).status,403);
      const deliver=fields=>event({...item,status:'complete',payment_status:'paid',...fields});
      assert.equal((await webhook(deliver({payment_status:'unpaid'}))).status,200);
      assert.equal((await get(path,user)).status,403);
      const paid=deliver({});
      assert.equal((await webhook(paid)).status,200);
      assert.equal((await webhook(paid)).status,200);
      assert.deepEqual(await (await pay(arena)).json(),{owned:true});
      const fresh=cookieOf(await post('login',sign));
      assert.equal((await status(fresh)).arenas[arena].state,'paid');
      const level=await get(path,fresh);
      assert.match(level.headers.get('cache-control'),/no-store/);
      const map=await level.json();
      assert.equal(map.id,arena);assert(map.rocks.length>10);
      assert.ok(map.ridges.some(r=>r.axis && r.halfLength>0));
      assert.equal((await get(path,other)).status,403);
      assert.equal((await get('waves/13',fresh)).status,403);
    }
    const after=await status(user);
    assert.equal(after.pilot.unlocked,false);
    assert.equal(after.pilot.revision,account.pilot.revision);
  });

  await t.test('A full game owner can still buy a different fighter. An open order reserves only that fighter.',async()=>{
    const buyer=cookieOf(await post('register',{...credentials,username:'p'+credentials.username}));
    const {id}= (await status(buyer)).pilot;
    const order=(fighter,currency='usd')=>post('checkout',{pilotId:id,currency,consent:true,fighter},buyer);
    const full=await (await order()).json();
    const paidSession=sessions.get(full.url.split('/').pop());
    assert.equal((await webhook(event({...paidSession,status:'complete',payment_status:'paid'}))).status,200);
    const claim=fighter=>post('career',{pilotId:id,action:'unlock',payment:'purchase',id:fighter},buyer);
    const create=stripe.checkout.sessions.create;
    stripe.checkout.sessions.create=async()=>{throw Object.assign(new Error('Invalid checkout'),{
      type:'StripeInvalidRequestError',statusCode:400,
    });};
    assert.equal((await order('phantom')).status,502);
    stripe.checkout.sessions.create=create;
    const offer=await (await order('titan')).json();
    const titan=sessions.get(offer.url.split('/').pop());
    assert.equal(titan.amount_total,229);
    assert.equal((await claim('titan')).status,409);
    // A definitive provider rejection must leave the fighter available for a gift.
    assert.equal((await claim('phantom')).status,200);
    assert.deepEqual(await (await order('phantom')).json(),{owned:true});
    const cancel=token=>post('checkout/cancel',{pilotId:id,fighter:'titan',orderId:titan.metadata.orderId},token);
    assert.equal((await cancel(other)).status,401);
    const expired=await cancel(buyer);
    assert.deepEqual(await expired.json(),{canceled:true});
    assert.equal(titan.status,'expired');
    assert((await status(buyer)).pilot.unlocked);
    const next=await (await order('titan','jpy')).json();
    assert.notEqual(next.url,offer.url);
    const active=sessions.get(next.url.split('/').pop());
    assert.equal((await webhook(event({...active,status:'complete',payment_status:'paid'}))).status,200);
    const current=await (await post('career',{pilotId:id,action:'check-in'},buyer)).json();
    assert.deepEqual(current.career.ships,['skyblazer','phantom','titan']);
    assert.equal(current.career.selected,'phantom');
    assert.deepEqual(current.career.spent,['purchase']);
    assert.equal((await status(buyer)).pilot.checkpoint,null);
  });

  await t.test('Five independent one-time products, signed payments, cancellation and device restoration',async()=>{
    const sign={...credentials,username:'f'+credentials.username};
    const token=cookieOf(await post('register',sign));
    const {pilot:buyer,fighterPrices}=await status(token);
    const pid=buyer.id;
    const operation=(data,who=token)=>post('career',{pilotId:pid,...data},who);
    const profile=async who=>(await operation({action:'check-in'},who)).json();
    const request=(fighter,currency='usd',consent=true)=>post('checkout',
      {pilotId:pid,currency,consent,fighter,amount:1,unlocked:true},token);
    assert.equal((await request('skyblazer')).status,400);
    assert.equal((await request('unknown')).status,400);
    assert.equal((await request('titan','usd',false)).status,400);
    assert.equal((await operation({action:'equip',id:'viper'})).status,409);
    const start=await profile();
    const url=async (id,cur)=>(await (await request(id,cur)).json()).url;
    const link=async (id,cur)=>sessions.get((await url(id,cur)).split('/').pop());
    const [v,v2,titan,pho]=await Promise.all([link('viper','jpy'),link('viper','jpy'),link('titan','eur'),link('phantom','usd')]);
    assert.equal(v.id,v2.id);
    assert.notEqual(v.id,titan.id);
    assert.deepEqual([v.amount_total,titan.amount_total,pho.amount_total],[200,179,149]);
    const deliver=(item,fields={},type='completed')=>event({...item,status:'complete',payment_status:'paid',...fields},type);
    assert.equal((await webhook(deliver(v,{metadata:{...v.metadata,fighter:'titan'}}))).status,400);
    assert.equal((await webhook(deliver(v,{metadata:{...v.metadata,sku:titan.metadata.sku}}))).status,400);
    assert.equal((await webhook(deliver(v,{amount_total:1}))).status,400);
    assert.equal((await webhook(deliver(titan),randomUUID())).status,400);
    await fetch(base+'/?checkout=return&fighter=viper',{headers:{cookie:token}});
    assert.deepEqual((await profile()).career.ships,['skyblazer']);
    assert.equal((await webhook(deliver(v,{payment_status:'unpaid'}))).status,200);
    assert.equal((await status(token)).pending,false);
    assert.equal((await profile()).orders.viper.state,'pending');
    assert.deepEqual(await (await request('viper','jpy')).json(),{pending:true});
    const success=deliver(v,{},'async_payment_succeeded');
    const res=await Promise.all([webhook(success),webhook(success),webhook(deliver(pho)),webhook(deliver(titan)),webhook(deliver(v))]);
    assert(res.every(r=>r.status===200));
    assert.equal((await webhook(deliver(v,{payment_status:'unpaid'},'async_payment_failed'))).status,200);
    const eclipse=await link('eclipse','gbp');
    assert.equal(eclipse.amount_total,199);
    await webhook(deliver(eclipse,{payment_status:'unpaid'},'async_payment_failed'));
    assert(!(await profile()).career.ships.includes('eclipse'));
    assert.equal((await status(token)).retryPayment,false);
    const replacement=await link('eclipse','gbp');
    assert.notEqual(replacement.id,eclipse.id);
    const aurora=await link('aurora','usd');
    assert.equal(aurora.amount_total,179);
    for(const item of [replacement,aurora])assert.equal((await webhook(deliver(item))).status,200);
    const restored=cookieOf(await post('login',sign));
    const synced=await profile(restored);
    assert.deepEqual(synced.career.ships.sort(),['skyblazer',...Object.keys(fighterPrices)].sort());
    assert.deepEqual(synced.orders,{});
    assert.equal(synced.career.sc,start.career.sc);
    assert.equal(synced.career.selected,'skyblazer');
    assert.deepEqual(synced.career.spent,[]);
    assert.equal(synced.paid,false);
    assert.equal((await get('waves/13',restored)).status,403);
    assert.equal((await operation({action:'equip',id:'viper'},restored)).status,200);
    assert.deepEqual(await (await request('viper')).json(),{owned:true});
    assert(!(await profile()).paid);
  });
});
