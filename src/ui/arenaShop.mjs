import { cataloguePrice, fighterPrice } from './fighterShop.mjs';
import { arenaById } from '../duel/arenas.mjs';

export class ArenaShop {
  constructor(access,request){
    this.access=access;this.request=request;
  }
  signIn(id){
    const a=this.access;
    a.atGate=false;
    a.afterLogin='/?checkout=duel&arena='+id;
    a.auth();
  }
  quote(){
    const prices=this.access.account.arenaPrices;
    return prices?cataloguePrice(prices):'Locked';
  }
  async refresh(){
    const a=this.access;
    const account=await this.request('account');
    if(account.pilot?.id!==a.account.pilot?.id)throw new Error('Your account changed. Reload to restore access.');
    a.account.arenas=account.arenas;
    a.account.checkout=account.checkout;
    a.account.arenaPrices=account.arenaPrices;
    return account;
  }
  async map(id){return this.request('arenas/'+id);}
  async open(id,status){
    const a=this.access,arena=arenaById(id);
    if(!arena||id==='atoll')return;
    a.atGate=false;
    a.afterLogin='/?checkout=duel&arena='+id;
    if(!a.account.pilot)return this.signIn(id);
    if(a.account.arenas?.[id]?.state==='paid')return this.restore(id);
    if(status==='return'||a.account.arenas?.[id]?.state==='pending')return this.wait(id);
    const prices=a.account.arenaPrices;
    if(!prices)return a.retry('Cannot load arena prices.',async()=>{await this.refresh();this.open(id);});
    const prior=a.account.arenas?.[id];
    a.currency=prior?.currency||a.currency;
    a.draw('AIR DUEL   /   SINGLE ARENA',arena.name,`
      <p>Unlock this battlefield permanently for <strong id="arena-pilot"></strong>. Sign in with this pilot account on any device to restore it.</p>
      <p>One payment. No subscription. Campaign access, fighters and other arenas are sold separately.</p>
      <form id="duel-order">
        <fieldset><legend>Choose your currency</legend><div class="flight-prices">
          ${Object.entries(prices).map(([code,value])=>`<label><input type="radio" name="currency" value="${code}" ${a.currency===code?'checked':''}><span>${code.toUpperCase()}<b>${fighterPrice(code,value)}</b></span></label>`).join('')}
        </div></fieldset>
        <label class="flight-consent"><input type="checkbox" required name="consent"><span>I want immediate access upon payment confirmation. I understand that digital sales are final and non-refundable except where required by law.</span></label>
        <button type="submit" class="flight-primary" ${a.account.checkout?'':'disabled'}></button>
        <div class="flight-secure">Secure checkout with <b>Stripe</b></div>
      </form>`, !a.account.checkout?'Checkout is temporarily unavailable.':status==='cancel'?'Checkout canceled. You can resume at any time.':'');
    document.getElementById('arena-pilot').textContent=a.account.pilot.username;
    const form=document.getElementById('duel-order');
    form.onchange=()=>{
      a.currency=form.elements.currency.value;
      form.querySelector('button').textContent=(prior?.state==='open'&&a.currency===prior.currency?'Resume checkout':'Unlock arena')+' · '+fighterPrice(a.currency,prices[a.currency]);
    };
    form.onchange();
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.elements.consent.checked||!a.account.checkout)return;
      a.run(async()=>{
        const data=await this.request('checkout',{pilotId:a.account.pilot.id,arena:id,
          currency:a.currency,consent:true});
        if(data.url)location.assign(data.url);
        else this.wait(id);
      });
    };
  }
  restore(id){
    const a=this.access;
    clearTimeout(a.timer);
    a.panel.close();a.afterLogin=null;
    a.game.duel.open(id,'Arena restored. Ready to fly.');
  }
  wait(id){
    const a=this.access;
    a.draw('AIR DUEL  /  ORDER STATUS','Confirming payment',
      '<p>Access will appear once the payment is confirmed. You can leave and sign in again later. Please do not pay twice.</p><button class="flight-primary" id="arena-check">Check status</button>');
    const button=document.getElementById('arena-check');
    let attempts=0;
    const check=async()=>{
      clearTimeout(a.timer);button.disabled=true;
      try{
        const account=await this.refresh();
        if(!a.panel.open||!button.isConnected)return;
        if(account.arenas?.[id]?.state==='paid')return this.restore(id);
        if(!account.arenas?.[id])return this.open(id,'cancel');
      }catch(err){
        if(a.panel.open&&button.isConnected)document.getElementById('access-message').textContent=err.message;
      }
      button.disabled=false;
      if(++attempts<15&&a.panel.open&&button.isConnected)a.timer=setTimeout(check,2500);
    };
    button.onclick=check;check();
  }
}
