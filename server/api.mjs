import { careerAction, worldBoard } from './career.mjs';
import { RequestError, identify, sessionKey, SESSION_SECONDS, signIn, saveProgress } from './store.mjs';
import { checkout, cancelFighterOrder, fulfill } from './checkout.mjs';
import { paidArena } from './arenas.mjs';
import { fighterPrices, FULL_SKU, arenaAccess, arenaPrices } from './products.mjs';
import { WAVES, FINAL_WAVE } from '../src/game/waves.js';

function json(res, status, payload) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(payload));
}

async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new RequestError(413,'Request too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function limiter(max=12) {
  const buckets = new Map();
  return key => {
    const now = Date.now();
    if (buckets.size >= 4096) {
      for (const [k,v] of buckets) if (now >= v.reset) buckets.delete(k);
      if (buckets.size >= 4096 && !buckets.has(key)) throw new RequestError(429,'Please try again later.');
    }
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.reset) buckets.set(key,bucket={count:0,reset:now+60_000});
    if (++bucket.count > max) throw new RequestError(429,'Too many requests. Try again in one minute.');
  };
}

export function createAPI({db, stripe, secret, live=false, origin}) {
  const limit = limiter();
  const careerLimit = limiter(80);
  const available = !!(db && stripe && secret && origin);
  const secure = origin?.startsWith('https:');
  const cookie = token => 'sky_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+
    (token ? SESSION_SECONDS : 0)+(secure ? '; Secure' : '');

  return async function api(req,res,path) {
    try {
      const get = req.method === 'GET';
      if (path === '/api/stripe/webhook' && req.method === 'POST') {
        if (!available) throw new RequestError(503,'Payments unavailable.');
        await fulfill(db,stripe,secret,live,await body(req,1024*1024),req.headers['stripe-signature']);
        return json(res,200,{received:true});
      }
      if (path === '/api/world' && get) {
        const params=Object.fromEntries(new URL(req.url,'http://localhost').searchParams);
        return json(res,200,await worldBoard(db,await identify(db,req),params));
      }
      if (path === '/api/account' && get) {
        const pilot = await identify(db,req);
        let pending = false, retryPayment = false;
        if (pilot && !pilot.unlocked) {
          const [[order]] = await db.execute(
            "SELECT state FROM sky_orders WHERE pilot=? AND sku=? ORDER BY state IN ('creating','open','pending') DESC, created_at DESC LIMIT 1",[pilot.id,FULL_SKU]);
          pending = order?.state === 'pending';
          retryPayment = order?.state === 'failed' || order?.state === 'expired';
        }
        return json(res,200,{pilot, pending, retryPayment, arenaPrices, arenas:await arenaAccess(db,pilot), accounts:!!db, checkout:available,fighterPrices:available?fighterPrices:undefined});
      }
      if (get && path.startsWith('/api/arenas/')) {
        const id=path.slice('/api/arenas/'.length);
        const pilot=await identify(db,req);
        if(!pilot)throw new RequestError(401,'Sign in to fly this arena.');
        const rights=await arenaAccess(db,pilot);
        if(rights[id]?.state!=='paid')throw new RequestError(403,'Unlock this arena first.');
        res.setHeader('Cache-Control','private, no-store');
        return json(res,200,paidArena(id));
      }
      if (get && /^\/api\/waves\/(1[3-9]|2[0-6])$/.test(path)) {
        const pilot = await identify(db,req);
        if (!pilot?.unlocked) throw new RequestError(pilot?403:401,'Full game required.');
        const n = Number(path.split('/').pop());
        if (n <= FINAL_WAVE) return json(res,200,{...WAVES[n],zone:WAVES[n].zone.id});
      }
      if (req.method !== 'POST') throw new RequestError(404,'Not found.');
      if (req.headers.origin !== origin || !origin ||
          !/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) {
        throw new RequestError(403,'Refresh the game and try again.');
      }
      if (!db) throw new RequestError(503,'Online accounts are unavailable. Your local save is safe.');
      let input;
      try { input = JSON.parse((await body(req,12*1024)).toString()); }
      catch { throw new RequestError(400,'Invalid request.'); }
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RequestError(400,'Invalid request.');
      if (path === '/api/register' || path === '/api/login') {
        limit('ip:'+req.socket.remoteAddress);
        limit('login:'+String(input.username).toLowerCase().slice(0,24));
        const token = await signIn(db, req, input, path === '/api/register');
        res.setHeader('Set-Cookie',cookie(token));
        return json(res,200,{ok:true});
      }
      if (path === '/api/logout') {
        if (sessionKey(req)) await db.execute('DELETE FROM sky_sessions WHERE digest=?',[sessionKey(req)]);
        res.setHeader('Set-Cookie',cookie(''));
        return json(res,200,{ok:true});
      }
      const pilot = await identify(db,req);
      if (!pilot || input.pilotId !== pilot.id) throw new RequestError(401,'Sign in again to continue.');
      if (path === '/api/career') {
        careerLimit('pilot:'+pilot.id);
        return json(res,200,await careerAction(db,pilot,input));
      }
      if (path === '/api/checkpoint') return json(res,200,await saveProgress(db,pilot,input));
      if (path === '/api/checkout' || path === '/api/checkout/cancel') {
        limit('pay:'+pilot.id);
        if (!available) throw new RequestError(503,'Checkout is unavailable. Please try again later.');
        if (path.endsWith('/cancel')) return json(res,200,await cancelFighterOrder(db,stripe,pilot,input));
        return json(res,200,await checkout(db,stripe,origin,pilot,input));
      }
      throw new RequestError(404,'Not found.');
    } catch (error) {
      if (error instanceof RequestError) return json(res,error.status,{error:error.message});
      console.error('Flight API failed',path,error.code || error.name);
      return json(res,503,{error:'Service unavailable. Please try again.'});
    }
  };
}
