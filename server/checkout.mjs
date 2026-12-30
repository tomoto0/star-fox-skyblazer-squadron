import { randomUUID } from 'node:crypto';
import { transaction, RequestError } from './store.mjs';

const SKU = 'skyblazer-full-v1';
export const PRICES = Object.freeze({usd:500, jpy:500, eur:400, gbp:400});
const CONSENT = 'immediate-v1';
const EVENTS = new Set(['checkout.session.completed','checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed','checkout.session.expired']);
const waiting = { pending:true };

export async function checkout(db, stripe, origin, pilot, { currency, consent }) {
  if (pilot.unlocked) return {unlocked:true};
  if (typeof currency !== 'string' || !Object.hasOwn(PRICES,currency) || consent !== true) {
    throw new RequestError(400,'Select a currency and confirm immediate delivery.');
  }
  // Reserve a durable key before calling Stripe. A network retry, two tabs or a
  // restart must all converge on one open Checkout Session per account.
  const order = await transaction(db, async conn => {
    const [[user]] = await conn.execute('SELECT unlocked FROM sky_pilots WHERE id=? FOR UPDATE',[pilot.id]);
    if (user.unlocked) return null;
    const [[open]] = await conn.execute(
      "SELECT * FROM sky_orders WHERE pilot=? AND state IN ('creating','open','pending') LIMIT 1 FOR UPDATE",[pilot.id]);
    if (open) return open;
    const id = randomUUID();
    await conn.execute("INSERT INTO sky_orders (id,pilot,currency,amount,consent_version,state) VALUES (?,?,?,?,?,'creating')",
      [id,pilot.id,currency,PRICES[currency],CONSENT]);
    return {id, currency, state:'creating'};
  });
  if (!order) return {unlocked:true};
  if (order.state === 'pending') return waiting;
  if (order.currency !== currency) {
    if (!order.stripe_session) throw new RequestError(409,'Finish the checkout already in progress in '+order.currency.toUpperCase()+'.');
    // Cancel the old payment link before issuing one for a different currency.
    try { await stripe.checkout.sessions.expire(order.stripe_session); }
    catch { return waiting; }
    await db.execute("UPDATE sky_orders SET state='expired',checkout_url=NULL WHERE id=? AND state='open'",[order.id]);
    return checkout(db,stripe,origin,pilot,{currency,consent});
  }
  if (order.state === 'open') {
    const current = await stripe.checkout.sessions.retrieve(order.stripe_session);
    if (current.status === 'complete') return waiting;
    if (current.status === 'open') return {url:order.checkout_url};
    await db.execute("UPDATE sky_orders SET state='expired',checkout_url=NULL WHERE id=? AND state='open'",[order.id]);
    return checkout(db,stripe,origin,pilot,{currency,consent});
  }
  const session = await stripe.checkout.sessions.create({
    mode:'payment', locale:'en', client_reference_id:pilot.id,
    integration_identifier:'skyblazer_mqxkplta',
    metadata:{sku:SKU, userId:pilot.id, orderId:order.id},
    adaptive_pricing:{enabled:false},
    line_items:[{quantity:1,price_data:{currency,unit_amount:PRICES[currency],
      product_data:{name:'Skyblazer Squadron • Full Game',description:'Waves 13–26 · One-time purchase · No subscription'}}}],
    success_url:origin+'/?checkout=return', cancel_url:origin+'/?checkout=cancel',
  },{idempotencyKey:order.id});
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
  if (!EVENTS.has(event.type) || session.metadata?.sku !== SKU) return;
  if (event.livemode !== live || session.livemode !== live || session.mode !== 'payment' ||
      !session.metadata.orderId || !event.id || !session.id) throw new RequestError(400,'Invalid session.');
  await transaction(db, async conn => {
    const [[order]] = await conn.execute('SELECT * FROM sky_orders WHERE id=? FOR UPDATE',[session.metadata.orderId]);
    if (!order || order.stripe_session !== session.id || order.pilot !== session.client_reference_id ||
        order.pilot !== session.metadata.userId || order.currency !== session.currency ||
        order.amount !== session.amount_total || order.amount !== PRICES[order.currency]) {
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
    if (paid) await conn.execute('UPDATE sky_pilots SET unlocked=1 WHERE id=?',[order.pilot]);
  });
}
