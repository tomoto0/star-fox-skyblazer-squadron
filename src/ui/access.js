import { ArenaShop } from './arenaShop.mjs';
import { arenaById } from '../duel/arenas.mjs';
import { FighterShop } from './fighterShop.mjs';
import { LocalCheckpointRepository, validCheckpoint } from '../game/checkpoints.js';

const prices = {usd:'US$5', jpy:'¥500', eur:'€4', gbp:'£4'};
const $ = id => document.getElementById(id);

export async function request(path, data) {
  const response = await fetch('/api/'+path,{
    credentials:'same-origin', cache:'no-store',
    signal:AbortSignal.timeout?.(path==='checkout'?36000:10000),
    ...(data && {method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),keepalive:path==='checkpoint'||path==='career'}),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Please try again.'),{status:response.status});
  return result;
}

class PilotSaves {
  constructor(pilot) { this.pilot = pilot; }
  async readAll() {
    const {pilot} = await request('account');
    if (pilot?.id !== this.pilot.id) throw new Error('Sign in again.');
    Object.assign(this.pilot,pilot);
    return pilot.checkpoint ? [pilot.checkpoint] : [];
  }
  isCurrent(row) { return row.savedAt === this.pilot.checkpoint?.savedAt; }
  async verify(row) {
    const {pilot} = await request('account');
    return pilot?.id === this.pilot.id && pilot.revision === this.pilot.revision &&
      pilot.checkpoint?.savedAt === row.savedAt;
  }
  async write(checkpoint) {
    const pilot = this.pilot;
    const result = await request('checkpoint',{pilotId:pilot.id,revision:pilot.revision,checkpoint});
    Object.assign(pilot,{revision:result.revision,checkpoint});
    return true;
  }
  clear() { return this.write(null); }
}

function localCurrency() {
  const region = new Intl.Locale(navigator.language).maximize().region;
  if (region==='JP') return 'jpy';
  if (region==='GB') return 'gbp';
  return 'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' ').includes(region) ? 'eur' : 'usd';
}

export class FlightAccess {
  static async connect() {
    const account = await request('account').catch(()=>({offline:true}));
    return new FlightAccess(account);
  }
  constructor(account) {
    this.account = account;
    this.full = !!account.pilot?.unlocked && __SKY_FULL__;
    this.repository = account.pilot ? new PilotSaves(account.pilot) : new LocalCheckpointRepository();
    this.panel = $('access-panel');
    this.currency = localCurrency();
    this.shop = new FighterShop(this,request);
    this.arenaShop=new ArenaShop(this,request);
  }

  async attach(game) {
    this.game = game;
    const button = $('access-button');
    const pilot = this.account.pilot;
    button.textContent = pilot ? (pilot.unlocked ? 'FULL GAME  ·  ' : 'PILOT  ·  ')+pilot.username : 'SIGN IN';
    button.onclick = () => {
      if (game.state !== 'title') return;
      this.atGate = false;
      pilot ? this.profile() : this.auth();
    };
    this.panel.oncancel = event => {event.preventDefault(); this.close();};
    window.addEventListener('pageshow',event => { if (event.persisted) location.reload(); });
    document.addEventListener('visibilitychange',async()=>{
      if (document.hidden || !this.panel.open || !$('access-pay')) return;
      const current = await request('account').catch(()=>null);
      if (!current || !this.panel.open || !$('access-pay')) return;
      if (current.pilot?.id!==pilot?.id) return location.replace('/');
      if (current.pilot?.unlocked) return location.replace('/?resume=1');
      if (current.pending) this.waitForPayment();
    });
    const query = new URLSearchParams(location.search);
    const status = query.get('checkout');
    if (!status && !query.has('resume')) return;
    history.replaceState(null,'',location.pathname);
    await game.sortie.loading;
    const arena=query.get('arena');
    if(arenaById(arena) && arena!=='atoll'){
      game.duel.open(arena);
      return this.arenaShop.open(arena,status);
    }
    if (query.has('fighter')) return this.shop.restore(query.get('fighter'),status);
    this.atGate = true;
    if (this.full) return this.resume();
    if (!pilot) return this.auth();
    if (status==='return' || this.account.pending) return this.waitForPayment();
    this.offer(status==='cancel' ? 'Checkout canceled. Your flight is saved.' : '');
  }

  resume() {
    const row = this.game.sortie.selected;
    if (row && row.clearedWave>=12) this.game.startGame(row.mode,row);
    else this.profile();
  }

  preserve(row) {
    this.saved = row ? this.game.sortie._mutate(()=>this.repository.write(row)) : Promise.resolve(false);
  }

  async gate(row) {
    this.atGate = true;
    this.row = row;
    this.game.state = 'access';
    this.game.hud.hide();
    this.game.input.setTouchEnabled(false);
    this.game.input.keys.clear();
    if (this.account.pilot) {
      if (this.saved && !(await this.saved)) {
        const current = await request('account').catch(()=>null);
        if (current && current.pilot?.id!==this.account.pilot.id) {
          this.needsReload = true;
          return this.auth(false,'Sign in again to save this flight.');
        }
        return this.retry('We couldn’t save your flight. Check your connection before checkout.',()=>{
          this.preserve(row);
          return this.gate(row);
        });
      }
      const current = await request('account').catch(()=>null);
      if (!current) return this.retry('We couldn’t verify your full game access.',()=>this.gate(row));
      if (current.pilot?.id!==this.account.pilot.id) {
        this.needsReload = true;
        return this.auth(false,'Sign in again to continue.');
      }
      if (current.pilot.unlocked) return location.replace('/?resume=1');
      if (current.pending) return this.waitForPayment();
      return this.offer();
    }
    this.auth();
  }

  async wave(n) {
    $('wave-loading').hidden = false;
    try {
      return await request('waves/'+n);
    } catch (error) {
      if (error.status===401 || error.status===403) {
        this.atGate = true;
        this.row = null;
        this.needsReload = true;
        this.account.pilot = null;
        this.auth(false,'Your session has ended. Sign in to restore your last checkpoint.');
      } else this.retry('We couldn’t load this wave. Check your connection.',()=>{
        this.panel.close();
        return this.game.loadWave(n);
      });
      return null;
    } finally { $('wave-loading').hidden = true; }
  }

  close() {
    if (this.busy) return;
    clearTimeout(this.timer);
    this.panel.close();
    const arena=this.afterLogin?.includes('&arena=') && this.game.duel?.arena;
    this.afterLogin=null;
    if(arena && !this.needsReload)return this.game.duel.open(arena);
    if (this.needsReload) return location.replace('/');
    this.game._quitToTitle();
    this.atGate = false;
    this.row = this.saved = null;
  }

  draw(kicker,title,content,message='') {
    clearTimeout(this.timer);
    this.game.state = 'access';
    this.game.input.keys.clear();
    this.game.input.pressedThisFrame.clear();
    this.panel.innerHTML = `
      <aside class="flight-art" aria-hidden="true">
        <div class="flight-brand"><svg viewBox="0 0 64 40"><path d="M1 7 24 15 32 0 40 15 63 7 45 25 36 22 32 36 28 22 19 25Z"/><path d="M8 23 24 27 28 38Z M56 23 40 27 36 38Z"/></svg>SKYBLAZER <b>SQUADRON</b></div>
        <div class="flight-route">
          <div>${this.atGate ? 'WAVE 12  /  CLEAR' : 'CAMPAIGN  /  26 WAVES'}</div>
          <strong>${this.atGate ? '13 — 26' : 'Pilot ID'}</strong>
          <div class="flight-track">${Array.from({length:26},(_,i)=>'<i class="'+(i<12?'passed':'')+'"></i>').join('')}</div>
          <span>${this.atGate ? '14 WAVES REMAINING' : 'ONE ACCOUNT  •  ALL DEVICES'}</span>
        </div>
      </aside>
      <section class="flight-form">
        <button type="button" id="access-close" aria-label="Return to title">×</button>
        <div class="flight-kicker">${kicker}</div>
        <h1 id="access-title" tabindex="-1">${title}</h1>
        ${content}
        <p class="flight-error" id="access-message" role="status"></p>
        <button type="button" class="flight-link exit" id="access-exit">← &nbsp; Return to title</button>
      </section>`;
    $('access-close').onclick = $('access-exit').onclick = () => this.close();
    $('access-message').textContent = message;
    if (!this.panel.open) this.panel.showModal();
    if(this.afterLogin?.includes('&arena=')){
      const map=arenaById(this.game.duel.arena);
      const art=this.panel.querySelector('.flight-art');
      art.style.backgroundImage="linear-gradient(180deg,#06122ad9,transparent 39%,#06122aef 94%),url('./assets/ui/arenas/"+map.id+".jpg')";
      const route=this.panel.querySelector('.flight-route');
      route.innerHTML='<div>AIR DUEL</div><strong>1 vs 1</strong><span>ONE PILOT ACCOUNT • RESTORE ON SIGN-IN</span>';
      for(const id of ['access-exit','access-close'])$(id).setAttribute('aria-label','Back to Air Duel');
      $('access-exit').textContent='Back to Air Duel';
    }
    this.panel.scrollTop = 0;
    $('access-title').focus({preventScroll:true});
  }
  async run(fn) {
    if (this.busy) return;
    this.busy = true;
    const form = this.panel.querySelector('.flight-form');
    form.inert = true;
    form.setAttribute('aria-busy','true');
    $('access-message').textContent = 'Connecting…';
    try { await fn(); }
    catch (error) { $('access-message').textContent = error.status ? error.message : 'Connection failed. Please try again.'; }
    finally {
      this.busy = false;
      form.inert = false;
      form.removeAttribute('aria-busy');
    }
  }
  retry(reason,fn) {
    this.draw('FLIGHT CONTROL','Connection lost',`<p>${reason}</p><button id="access-retry" class="flight-primary">Try again</button>`);
    $('access-retry').onclick = () => this.run(fn);
  }

  auth(register=false,message='') {
    const heading = register ? 'Create your pilot ID' : 'Sign in to fly';
    this.draw(this.atGate?'WAVE 12 COMPLETE  /  FULL GAME':'PILOT ACCOUNT',heading,`
      <p>${this.afterLogin?.includes('&arena=')?'Sign in to buy an Air Duel battlefield or restore your previously unlocked arenas.':this.afterLogin ? 'Sign in to add a fighter to your hangar. Already own it? Use the same pilot account to restore your fleet.' : this.atGate ? 'You cleared Wave 12. Sign in or create an account to save your flight and unlock Waves 13–26 with a one-time purchase.'
        : 'Collect daily Star Credits, earn medals and keep your fleet and checkpoint across devices.'}</p>
      <form id="access-auth" novalidate>
        <label>Username<input autocomplete="username" name="username" autocapitalize="none" spellcheck="false" pattern="[a-zA-Z0-9_\\-]{3,24}" maxlength="24" required placeholder="${register?'3–24 letters, numbers, _ or -':'Pilot username'}"></label>
        <label>Password<input type="password" autocomplete="${register?'new':'current'}-password" name="password" minlength="12" maxlength="128" required placeholder="${register?'At least 12 characters':'Your password'}"></label>
        <button class="flight-primary" type="submit">${register?'Create account':'Sign in'} <span>→</span></button>
      </form>
      <button class="flight-link" id="access-switch">${register?'Already a pilot? Sign in':'New pilot? Create an account'}</button>
      ${this.atGate ? '<p class="flight-note">Already purchased? Sign in with the same account to restore access.</p>' : ''}
    `,message || (this.account.accounts?'':'Accounts are temporarily unavailable. You can still fly Waves 1–12.'));
    $('access-switch').onclick = () => this.auth(!register);
    $('access-auth').onsubmit = event => {
      event.preventDefault();
      const {username,password} = event.target.elements;
      if (!username.validity.valid || username.value.length < 3) {
        $('access-message').textContent = 'Enter a username with 3–24 letters, numbers, underscores or hyphens.';
        return username.focus();
      }
      if (!password.validity.valid || password.value.length < 12) {
        $('access-message').textContent = 'Enter a password with 12–128 characters.';
        return password.focus();
      }
      const data = Object.fromEntries(new FormData(event.target));
      this.run(async()=>{
        await request(register?'register':'login',data);
        const {pilot} = await request('account');
        if (!pilot) throw new Error();
        this.needsReload = true;
        const destination=this.atGate?'/?resume=1':this.afterLogin || '/?pilot=1';
        const row = this.afterLogin?.includes('&arena=') ? null : this.atGate ? this.row : this.game.sortie.selected;
        // Never overwrite a later cloud flight with a guest save during restore.
        if (row && validCheckpoint(row) && (pilot.unlocked || (row.clearedWave<=12 && row.mode==='standard')) &&
            (!pilot.checkpoint || (this.atGate && pilot.checkpoint.clearedWave < row.clearedWave))) {
          const transfer = async () => {
            await new PilotSaves(pilot).write(row);
            try { new LocalCheckpointRepository().clear(); } catch { /* Private browsing. */ }
            location.replace(destination);
          };
          try { await transfer(); }
          catch { this.retry('Sign-in succeeded, but your save did not sync.',transfer); }
        } else location.replace(destination);
      });
    };
  }

  profile() {
    const pilot = this.account.pilot;
    this.draw('PILOT ACCOUNT',this.full?'Full game unlocked':'Flight record',`
      <p>Signed in as <strong id="pilot-name"></strong></p>
      <p>${pilot.checkpoint ? 'Continue from Wave '+(pilot.checkpoint.clearedWave+1) : 'No active checkpoint.'}</p>
      <p>${this.full?'All 26 waves are yours. Sign in on another device to restore your purchase.':'Waves 1–12 are free. Your progress saves automatically.'}</p>
      ${this.game.career?.gifts.includes('purchase')?'<p>Choose your bonus fighter in the Hangar.</p>':''}
      <button type="button" id="access-logout" class="flight-link">Sign out</button>`);
    $('pilot-name').textContent = pilot.username;
    $('access-logout').onclick = () => this.run(async()=>{await request('logout',{});location.replace('/');});
  }

  offer(message='') {
    if (this.account.pilot?.unlocked) return location.replace('/?resume=1');
    this.draw('ONE-TIME PURCHASE  /  NO SUBSCRIPTION','Unlock Waves 13–26',`
      <div class="flight-included">
        <img src="./assets/ui/fleet/phantom.png" alt="">
        <div><strong>14 new waves</strong><span>Continue from your saved flight.</span></div>
        <div><strong>One fighter of your choice</strong><span>Pick any unowned fighter in the Hangar.</span></div>
      </div>
      <p>Your purchase stays with <strong id="pilot-name"></strong>. Sign in on any device to restore it and resume your flight.</p>
      <form id="access-order" novalidate>
        <fieldset><legend>Choose your currency</legend>
          <div class="flight-prices">${Object.entries(prices).map(([code,label])=>`
            <label><input type="radio" name="currency" value="${code}" ${this.currency===code?'checked':''}><span>${code.toUpperCase()}<b>${label}</b></span></label>`).join('')}</div>
        </fieldset>
        <label class="flight-consent"><input type="checkbox" required name="consent"><span>I want immediate access once payment is confirmed. I understand that I lose my right to cancel when delivery begins. Digital sales are final and non-refundable, except where required by law.</span></label>
        <button type="submit" class="flight-primary" id="access-pay" ${this.account.checkout?'':'disabled'}></button>
        <div class="flight-secure">Secure checkout with <b>Stripe</b></div>
      </form>`,message || (this.account.checkout?'':'Checkout is temporarily unavailable. Your flight is saved.'));
    $('pilot-name').textContent = this.account.pilot.username;
    const order = $('access-order');
    const price = () => {
      this.currency = order.elements.currency.value;
      $('access-pay').textContent = 'Unlock full game  ·  '+prices[this.currency]+'   →';
    };
    price();
    order.onchange = () => {
      price();
      if (order.elements.consent.checked && this.account.checkout) $('access-message').textContent = '';
    };
    order.onsubmit = event => {
      event.preventDefault();
      if (!order.elements.consent.checked) {
        $('access-message').textContent = 'Confirm immediate access and the refund terms before you continue.';
        return order.elements.consent.focus();
      }
      this.run(async()=>{
        const result = await request('checkout',{pilotId:this.account.pilot.id,currency:this.currency,consent:order.elements.consent.checked});
        if (result.unlocked) location.replace('/?resume=1');
        else if (result.pending) this.waitForPayment();
        else location.assign(result.url);
      });
    };
  }

  waitForPayment() {
    this.draw('STRIPE  /  PAYMENT STATUS','Confirming payment',`
      <p>We’ll open your next flight as soon as Stripe confirms your payment. Your checkpoint is saved. You can return later with the same account.</p>
      <button id="access-check" class="flight-primary">Check payment status</button>`);
    let attempts = 0;
    const check = async () => {
      clearTimeout(this.timer);
      try {
        const account = await request('account');
        if (!this.panel.open || !$('access-check')) return;
        if (!account.pilot) return this.auth();
        if (account.pilot.id !== this.account.pilot?.id) return location.replace('/');
        if (account.pilot.unlocked) return location.replace('/?resume=1');
        if (account.retryPayment) return this.offer('Payment was not completed. Please try again.');
        $('access-message').textContent = account.pending ? 'Payment is processing. Please do not pay again.' : 'Awaiting confirmation…';
      } catch { $('access-message').textContent = 'Could not check payment. Try again.'; }
      if (++attempts<15 && $('access-check')) this.timer = setTimeout(check,2500);
    };
    $('access-check').onclick = check;
    check();
  }
}
