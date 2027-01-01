import { randomUUID } from 'node:crypto';
import { transaction, RequestError } from './store.mjs';
import { freshCareer } from '../src/game/career.mjs';
import { productFor, productBySku, activeOrders, arenaProduct } from './products.mjs';

const CONSENT = 'immediate-v1';
const readCareer=row=>typeof row?.progress==='string' ? JSON.parse(row.progress) : row?.progress ?? freshCareer();
const EVENTS = new Set(['checkout.session.completed','checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed','checkout.session.expired']);
const waiting = { pending:true };

// Always lock pilot -> career -> order, just like the reward path. Never hold
// a SQL lock while calling Stripe. A completed payment must win over cancel.
async function expireOrder(db,stripe,order) {
  if (order.state!=='open' || !order.stripe_session) return false;
  try { await stripe.checkout.sessions.expire(order.stripe_session); }
  catch {
    const session=await stripe.checkout.sessions.retrieve(order.stripe_session);
    if (session.status!=='expired') return false;
  }
  await db.execute("UPDATE sky_orders SET state='expired',checkout_url=NULL WHERE id=? AND state='open'",[order.id]);
  return true;
}

export async function cancelFighterOrder(db,stripe,pilot,{fighter,orderId}) {
  const product=productFor(fighter);
  if (!product?.id || typeof orderId!=='string') throw new RequestError(400,'Select a fighter order.');
  const [[order]]=await db.execute('SELECT * FROM sky_orders WHERE id=? AND pilot=? AND sku=?',
    [orderId,pilot.id,product.sku]);
  if (!order) throw new RequestError(404,'Order not found.');
  if (order.state==='paid') return {owned:true};
  if (['expired','failed'].includes(order.state)) return {canceled:true};
  return await expireOrder(db,stripe,order) ? {canceled:true} : waiting;
}

export async function checkout(db, stripe, origin, pilot, input) {
  const {currency,consent,fighter,arena}=input;
  if(arena!==undefined && fighter!==undefined)throw new RequestError(400,'Choose one product.');
  const product=arena===undefined?productFor(fighter):arenaProduct(arena);
  if (!product) throw new RequestError(400,'Select an available product.');
  if (!product.id && !product.arena && pilot.unlocked) return {unlocked:true};
  if (typeof currency !== 'string' || !Object.hasOwn(product.prices,currency) || consent !== true) {
    throw new RequestError(400,'Select a currency and confirm immediate delivery.');
  }
  const {sku,id:ship}=product;
  const amount=product.prices[currency];
  const order = await transaction(db, async conn => {
    const [[user]]=await conn.execute('SELECT unlocked FROM sky_pilots WHERE id=? FOR UPDATE',[pilot.id]);
    if (!user) throw new RequestError(401,'Sign in again to continue.');
    if (ship) {
      const [[row]]=await conn.execute('SELECT progress FROM sky_careers WHERE pilot=? FOR UPDATE',[pilot.id]);
      if (readCareer(row).ships.includes(ship)) return null;
    } else if (!arena && user.unlocked) return null;
    // All order creation and fulfillment serialize on the pilot above.
    // A secondary-index range lock here would compete with the independent
    // session update by primary key, even across different products.
    const [[existing]]=await conn.execute(
      "SELECT * FROM sky_orders WHERE pilot=? AND sku=? AND (state='paid' OR "+activeOrders+
      ") ORDER BY state='paid' DESC LIMIT 1",[pilot.id,sku]);
    if (existing) return existing.state==='paid' ? null : existing;
    const id=randomUUID();
    await conn.execute("INSERT INTO sky_orders (id,pilot,sku,currency,amount,consent_version,state) VALUES (?,?,?,?,?,?,'creating')",
      [id,pilot.id,sku,currency,amount,CONSENT]);
    return {id,currency,state:'creating',amount};
  });
  if (!order) return ship || arena ? {owned:true} : {unlocked:true};
  if (order.state==='pending') return waiting;
  if (order.currency!==currency) {
    if (!order.stripe_session) throw new RequestError(409,'Resume the existing checkout in '+order.currency.toUpperCase()+'.');
    if (!await expireOrder(db,stripe,order)) return waiting;
    return checkout(db,stripe,origin,pilot,input);
  }
  if (order.state==='open') {
    const current=await stripe.checkout.sessions.retrieve(order.stripe_session);
    if (current.status==='complete') return waiting;
    if (current.status==='open') return {url:order.checkout_url};
    await db.execute("UPDATE sky_orders SET state='expired',checkout_url=NULL WHERE id=? AND state='open'",[order.id]);
    return checkout(db,stripe,origin,pilot,input);
  }
  const suffix=arena?'&arena='+arena:ship?'&fighter='+ship:'';
  const description=arena?'Permanent access to one Air Duel arena · Campaign and other arenas sold separately':ship?'Permanent fighter for this pilot account · Campaign sold separately':
    'Waves 13–26 · One-time purchase · No subscription';
  const options={
    mode:'payment', locale:'en', client_reference_id:pilot.id,
    integration_identifier:'skyblazer_mqxkplta',
    metadata:{sku, userId:pilot.id, orderId:order.id,...(ship?{fighter:ship}:arena?{arena}:{})},
    adaptive_pricing:{enabled:false},
    line_items:[{quantity:1,price_data:{currency,unit_amount:order.amount,
      product_data:{name:'Skyblazer Squadron • '+product.name,description}}}],
    success_url:origin+'/?checkout=return'+suffix, cancel_url:origin+'/?checkout=cancel'+suffix,
  };
  let session;
  try {
    session=await stripe.checkout.sessions.create(options,{idempotencyKey:order.id});
  } catch (error) {
    // A rejected request created no payable session. Release that reservation
    // so the pilot can use a gift. A timeout is ambiguous. Keep its retry key.
    if (error.type==='StripeInvalidRequestError' && error.statusCode===400 && error.code!=='idempotency_key_in_use') {
      await db.execute("UPDATE sky_orders SET state='failed' WHERE id=? AND state='creating' AND stripe_session IS NULL",[order.id]);
      throw new RequestError(502,'Checkout could not start. Choose another payment option or try again later.');
    }
    throw error;
  }
  if (!session.id || !session.url || new URL(session.url).origin !== 'https://checkout.stripe.com') {
    throw new RequestError(502,'Checkout unavailable. Please try again.');
  }
  const [saved] = await db.execute(
    "UPDATE sky_orders SET state='open',stripe_session=?,checkout_url=? WHERE id=? AND state='creating'",
    [session.id,session.url,order.id]);
  if (!saved.affectedRows) {
    const [[existing]] = await db.execute('SELECT state,stripe_session FROM sky_orders WHERE id=?',[order.id]);
    if (existing.state !== 'open' || session.id !== existing.stripe_session) return waiting;
  }
  return {url:session.url};
}

export async function fulfill(db, stripe, secret, live, raw, signature) {
  let event;
  try { event = stripe.webhooks.constructEvent(raw,signature,secret); }
  catch { throw new RequestError(400,'Invalid Stripe signature.'); }
  const session = event.data.object;
  const product=productBySku(session.metadata?.sku);
  if (!EVENTS.has(event.type) || !product) return;
  if (event.livemode !== live || session.livemode !== live || session.mode !== 'payment' ||
      !session.metadata.userId || !session.metadata.orderId || !event.id || !session.id) throw new RequestError(400,'Invalid session.');
  await transaction(db, async conn => {
    const id=session.metadata.userId;
    const [[pilot]]=await conn.execute('SELECT id FROM sky_pilots WHERE id=? FOR UPDATE',[id]);
    const [[row]]=product.id ? await conn.execute('SELECT progress FROM sky_careers WHERE pilot=? FOR UPDATE',[id]) : [[]];
    const [[order]] = await conn.execute('SELECT * FROM sky_orders WHERE id=? FOR UPDATE',[session.metadata.orderId]);
    if (!pilot || !order || order.sku!==product.sku || product.id!==session.metadata.fighter ||
        product.arena!==session.metadata.arena ||
        order.stripe_session !== session.id || order.pilot !== session.client_reference_id ||
        order.pilot !== session.metadata.userId || order.currency !== session.currency ||
        order.amount !== session.amount_total || order.amount !== product.prices[order.currency]) {
      throw new RequestError(400,'Invalid order.');
    }
    const [receipt] = await conn.execute('INSERT IGNORE INTO sky_stripe_events (id,order_id,event_type) VALUES (?,?,?)',
      [event.id,order.id,event.type]);
    if (!receipt.affectedRows || order.state === 'paid') return;
    // An earlier "completed" event may be delivered after an asynchronous result.
    const paid = (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded')
      && session.payment_status === 'paid' && session.status === 'complete';
    const state = paid ? 'paid' : event.type.endsWith('expired') ? 'expired'
      : event.type.endsWith('failed') ? 'failed' : 'pending';
    if (state === 'pending' && ['expired','failed'].includes(order.state)) return;
    await conn.execute('UPDATE sky_orders SET state=?,checkout_url=NULL WHERE id=?',[state,order.id]);
    if (!paid || product.arena) return;
    if (!product.id) {
      await conn.execute('UPDATE sky_pilots SET unlocked=1 WHERE id=?',[order.pilot]);
      return;
    }
    // Add ownership only. Preserve the pilot's selected ship, saved flight,
    // current rank, credits, login day and both independent gift choices.
    const career=readCareer(row);
    if (career.ships.includes(product.id)) return;
    career.ships.push(product.id);
    if (row) await conn.execute('UPDATE sky_careers SET progress=? WHERE pilot=?',[JSON.stringify(career),id]);
    else await conn.execute('INSERT INTO sky_careers (pilot,progress) VALUES (?,?)',[id,JSON.stringify(career)]);
  });
}
