import { shipById } from '../game/career.mjs';

export function fighterPrice(code,amount) {
  return code==='jpy' ? '¥'+amount : ({usd:'US$',eur:'€',gbp:'£'})[code]+(amount/100).toFixed(2);
}

// Catalogue labels are independent of the currency selected inside Checkout.
export const cataloguePrice=prices=>fighterPrice('usd',prices.usd);

// Only instantiated by FlightAccess in the account edition. All decisions
// about ownership, open orders and prices come from the signed-in server.
export class FighterShop {
  constructor(access,request) {
    this.access=access;
    this.post=request;
    this.prices=access.account.fighterPrices;
    this.currency=access.currency;
  }
  get desk() { return this.access.game.career.ui; }
  stop() { clearTimeout(this.timer); this.polling=null; }
  signIn(id) {
    this.access.atGate=false;
    this.access.afterLogin='/?checkout=hangar&fighter='+id;
    this.access.auth();
  }
  restore(id,status) {
    if (!shipById(id) || id==='skyblazer') return;
    if (!this.access.account.pilot) return this.signIn(id);
    const desk=this.desk;
    desk.show('hangar',id);
    if (desk.account.data.ships.includes(id)) return this.ready(id);
    if (status==='cancel') desk.notice('Checkout canceled. Resume it here or close the order to use a gift or SC.');
    else if (status==='return' || desk.account.orders[id]?.state==='pending') this.wait(id);
  }
  ready(id) {
    this.stop();
    this.desk.confirm=null;
    this.desk.draw();
    this.desk.notice(shipById(id).name+' is in your hangar. Your flight and Star Credits are unchanged.');
  }
  wait(id) {
    this.stop();
    const desk=this.desk;
    this.polling=id;
    desk.confirm=null;
    desk.draw();
    const check=async count=>{
      if (this.polling!==id) return;
      try {
        await desk.account.refresh();
        if (this.polling!==id) return;
        if (desk.account.data.ships.includes(id)) return this.ready(id);
        if (!desk.account.orders[id]) {
          this.stop();
          desk.draw();
          return desk.notice('No active payment for this fighter. Check your account before trying again.');
        }
      } catch {
        if (this.polling!==id) return;
        desk.notice('Unable to check payment. Sign in again to restore your hangar.');
      }
      if (count<14) this.timer=setTimeout(()=>check(count+1),2500);
    };
    check(0);
  }
  controls(ship,alternatives) {
    const desk=this.desk, id=ship.id, prices=this.prices?.[id], order=desk.account.orders[id];
    if (!prices || desk.account.problem) return alternatives;
    if (!desk.account.pilot)
      return '<button class="hq-action" data-do="fighter-login">Sign in to unlock · '+cataloguePrice(prices)+'</button>';
    if (order?.state==='pending'||this.polling===id) return `
      <p role="status">Waiting for payment confirmation. You can close this window and return later.</p>
      <button data-do="fighter-check">Check payment status</button>`;
    if (desk.confirm==='stripe') {
      const currency=this.currency;
      return `<form class="hq-checkout">
        <fieldset><legend>Choose your currency</legend>
        <div class="hq-quotes">${Object.entries(prices).map(([code,amount])=>`
          <label><input type="radio" name="currency" value="${code}" ${code===currency?'checked':''}>
          <span>${code.toUpperCase()}<b>${fighterPrice(code,amount)}</b></span></label>`).join('')}</div></fieldset>
        <p><strong>${ship.name}</strong> is yours to keep. Sign in on any device to restore it. Campaign access is separate.</p>
        <label class="hq-consent"><input type="checkbox" name="consent" required>
        <span>I want immediate access once payment is confirmed. I understand that my right to cancel ends when delivery begins. No refunds except where required by law.</span></label>
        <button type="submit" class="hq-action">Pay ${fighterPrice(currency,prices[currency])} with Stripe →</button>
        <button type="button" class="hq-back" data-do="cancel">← Back to hangar</button>
      </form>`;
    }
    if (order) return `<button class="hq-action" data-pay="stripe">Resume checkout</button>
      ${order.state==='open'?'<button data-do="fighter-cancel">Close unpaid order</button>':''}`;
    const buy=`<button class="hq-money" data-pay="stripe">Buy once <b>${cataloguePrice(prices)} →</b></button>`;
    return buy+alternatives;
  }
  currencyChanged(form) {
    this.currency=form.elements.currency.value;
    const amount=this.prices[this.desk.ship][this.currency];
    form.querySelector('[type=submit]').textContent='Pay '+fighterPrice(this.currency,amount)+' with Stripe →';
  }
  async order(form) {
    const desk=this.desk, account=desk.account, fighter=desk.ship;
    const current=account.orders[fighter];
    if (desk.busy || !account.pilot || (!form && !current)) return;
    desk.busy=true;
    desk.root.setAttribute('aria-busy','true');
    if (form) form.inert=true;
    try {
      const data={pilotId:account.pilot.id,fighter};
      const result=form?await this.post('checkout',{...data,currency:form.elements.currency.value,
        consent:form.elements.consent.checked}):await this.post('checkout/cancel',{...data,orderId:current.id});
      if (result.url) return location.assign(result.url);
      if (result.pending) return this.wait(fighter);
      await account.refresh();
      if (account.data.ships.includes(fighter)) return this.ready(fighter);
      desk.confirm=null;
      desk.draw();
      desk.notice('Order closed. You can choose another way to unlock this fighter.');
    } catch(error) {
      desk.notice(error.status?error.message:'Cannot reach checkout. Check your connection and try again.');
      document.getElementById('hq-scroll').scrollTop=0;
    } finally {
      if (form) form.inert=false;
      desk.busy=false;
      desk.root.removeAttribute('aria-busy');
    }
  }
}
