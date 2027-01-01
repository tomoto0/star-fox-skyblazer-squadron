import { request } from './access.js';
import { Preview } from './preview.js';
import { SHIPS, shipById, EXTRAS, reward, untilReset, MEDALS, PRICE, BOARDS, BOSS_WAVES } from '../game/career.mjs';

const marks={
  daily:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M9 15l2 2 4-4',
  hangar:'M12 2l2 4v3l8 6v2l-8-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-8 2v-2l8-6V6Z',
  medals:'M4 2h5l4 7m7-7h-5l-4 7m1 0a6.5 6.5 0 1 0 .01 0M10 16l1.5 1.5L15 14',
  world:'M2 12h20M12 2a10 10 0 1 0 .01 0M12 2Q3 12 12 22Q21 12 12 2',
  sc:'M12 2l9 5v10l-9 5-9-5V7zM16 8h-6l-2 2v1l8 2v1l-2 2H8',
  cross:'M12 4a8 8 0 1 0 .01 0M2 12h7m6 0h7M12 2v7m0 6v7',
  wings:'M12 11l10-5-2 5-8 6-8-6-2-5zM6 15l6 5 6-5',
  guard:'M12 2L3 6v5q1 7 9 11 8-4 9-11V6zM8 11l3 3 5-6',
  heart:'M12 21Q-2 10 4 5Q8 2 12 7Q16 2 20 5Q26 10 12 21Z',
  roll:'M5 6a9 9 0 1 1-2 9m2-13v5h5M8 14l4-4 4 4',
  ring:'M12 3a9 9 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0',
  bolt:'M14 2L4 14h7l-1 8 10-12h-7Z',
  crown:'M5 16L2 6l6 4 4-7 4 7 6-4-3 10ZM6 20h12',
  star:'M12 2l3 7 7 .5-5.5 5 2 7-6.5-4-6.5 4 2-7-5.5-5L9 9Z',
  close:'M5 5l14 14M5 19L19 5',
  check:'M4 12l5 5L20 6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
};
const icon = key=>`<svg aria-hidden="true" class="hq-icon" viewBox="0 0 24 24"><path d="${marks[key]}"/></svg>`;
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const bank=data=>`<span class="hq-bank" title="Star Credits">${icon('sc')} ${fmt(data.sc)} SC</span>`;
const tabs={daily:'Daily',hangar:'Hangar',medals:'Medals',world:'World'};
const nav=()=>Object.entries(tabs).map(([key,label])=>`<button data-tab="${key}">${icon(key)}${label}</button>`).join('');
const freeName={purchase:'Full game gift',day30:'Day 30 gift'};
const pad=n=>String(n).padStart(2,'0');

export class PilotDesk {
  constructor(account) {
    this.account=account;
    this.shop=account.access?.shop;
    this.game=account.game;
    this.root=$('pilot-desk');
    this.board='score';
    this.boss=3;
    this.period='all';
    $('pilot-launch').innerHTML=`<div id="pilot-brief"></div><nav aria-label="Pilot services">${nav()}</nav>`;
    $('pilot-launch').onclick=e=>{
      const b=e.target.closest('button');
      if (!b || this.game.state!=='mode') return;
      if (b.dataset.do==='login') {
        this.game._cancelMode();
        $('access-button')?.click();
      } else this.show(b.dataset.tab);
    };
    $('title-desk').onclick=()=>this.show('daily');
    this.root.innerHTML=`<header><div class="hq-brand">${icon('wings')} Pilot HQ</div><div id="hq-balance"></div>
      <button class="hq-close" data-do="close" aria-label="Close pilot headquarters">${icon('close')}</button></header>
      <nav aria-label="Pilot services">${nav()}</nav>
      <div id="hq-scroll"><div id="hq-notice" role="status" hidden></div><section id="hq-view"></section></div>`;
    this.root.oncancel=e=>{e.preventDefault();this.close();};
    this.root.onkeydown=e=>{
      e.stopPropagation();
      if (e.code==='Escape' && this.busy) { e.preventDefault(); return; }
      if (e.code==='Escape' && this.confirm) {
        e.preventDefault();
        this.confirm=null;
        this.draw();
      }
    };
    this.root.onclick=e=>this.click(e.target.closest('button'));
    this.root.onchange=e=>{
      if (e.target.name==='currency') return this.shop.currencyChanged(e.target.form);
      if (e.target.id==='hq-board') this.board=e.target.value;
      else if (e.target.id==='hq-boss') this.boss=Number(e.target.value);
      else return;
      this.draw();
    };
    this.root.onsubmit=e=>{
      e.preventDefault();
      if (e.target.matches('.hq-checkout')) return this.shop.order(e.target);
      this.change({action:'callsign',name:e.target.elements.callsign.value.trim()});
    };
    this.summary();
  }
  get open() { return this.root.open; }
  summary() {
    const {data,gifts,enabled,device,problem}=this.account;
    const label=enabled ? (device?'Device  ·  ':'')+'Day '+data.days : 'Guest pilot';
    $('pilot-brief').innerHTML=`<div>${label} <span> / </span> ${shipById(data.selected).name}</div>
      ${problem?'Sync offline':gifts.length?'<strong>'+gifts.length+' gift'+(gifts.length===1?'':'s')+' ready</strong>':''}
      ${enabled?bank(data):'<button data-do="login">Sign in →</button>'}`;
    $('hq-balance').innerHTML=enabled?bank(data):'<button data-do="login">Sign in →</button>';
  }
  show(tab,ship=this.account.data.selected) {
    if (!['title','mode'].includes(this.game.state)) return;
    this.previous=this.game.state;
    this.game.state='desk';
    this.ship=ship;
    this.root.showModal();
    this.select(tab);
    if (this.account.pilot) this.account.refresh().catch(()=>this.draw());
    this.clock=setInterval(()=>this.countdown(),1000);
  }
  close() {
    if (this.busy) return;
    clearInterval(this.clock);
    this.shop?.stop();
    this.stopPreview();
    this.root.close();
    $('hq-view').replaceChildren();
    this.game.state=this.previous;
  }
  stopPreview() { this.preview?.dispose(); this.preview=null; }
  select(tab) {
    this.shop?.stop();
    if (tab!=='hangar') this.stopPreview();
    this.tab=tab;
    this.confirm=null;
    this.notice();
    this.root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
    $('hq-scroll').scrollTop=0;
    this.draw();
  }
  notice(text='') {
    const panel=$('hq-notice');
    panel.textContent=text;
    panel.hidden=!text;
  }
  draw() {
    const view=$('hq-view');
    const {problem}=this.account;
    const viewFn={daily:()=>this.daily(),hangar:()=>this.hangar(),medals:()=>this.medals(),world:()=>this.world()};
    view.innerHTML=(problem?'<button class="hq-action" data-do="retry">Reconnect to pilot network</button>':'')+viewFn[this.tab]();
    if (this.tab==='hangar') {
      try {
        this.preview??=new Preview();
        this.preview.show($('hq-aircraft'),shipById(this.ship),this.account.data.extras);
      } catch (error) {
        this.stopPreview();
        $('hq-aircraft').textContent='3D preview unavailable';
        console.warn('Hangar preview unavailable',error);
      }
    }
    if (this.tab==='world' && !this.account.device) this.loadBoard();
    this.countdown();
  }
  click(b) {
    if (!b || this.busy) return;
    const {tab,ship,period,extra,pay}=b.dataset;
    if (tab) return this.select(tab);
    if (ship) {
      this.shop?.stop();
      this.notice();
      this.ship=ship; this.confirm=null; this.draw();
      if (this.account.orders[ship]?.state==='pending') this.shop?.wait(ship);
      return;
    }
    if (period) { this.period=period; this.draw(); return; }
    if (extra) return this.change({action:'extra',id:extra});
    if (pay) {
      if (pay==='stripe') this.shop.currency=this.account.orders[this.ship]?.currency ?? this.shop.currency;
      this.confirm=pay;
      this.notice();
      this.draw();
      if (pay==='stripe') this.root.querySelector('.hq-checkout')?.scrollIntoView({block:'nearest'});
      return;
    }
    switch (b.dataset.do) {
      case 'close': return this.close();
      case 'fighter-login':
        this.close();
        if (this.game.state==='mode') this.game._cancelMode();
        return this.shop.signIn(this.ship);
      case 'fighter-cancel': return this.shop.order(null);
      case 'fighter-check': return this.shop.wait(this.ship);
      case 'login': case 'local':
        this.close();
        if (this.game.state==='mode') this.game._cancelMode();
        if (b.dataset.do==='local') this.game._openLeaderboard();
        else $('access-button')?.click();
        break;
      case 'cancel': this.confirm=null; this.draw(); break;
      case 'buy': this.change({action:'unlock',id:this.ship,payment:this.confirm}); break;
      case 'equip': this.change({action:'equip',id:this.ship}); break;
      case 'hide': this.change({action:'callsign',name:null}); break;
      case 'reload': this.draw(); break;
      case 'retry': this.change({action:'check-in'}); break;
    }
  }
  async change(input) {
    if (this.busy) return;
    this.busy=true;
    this.root.setAttribute('aria-busy','true');
    this.notice();
    try {
      await this.account.send(input);
      this.confirm=null;
      this.draw();
      if (input.action==='callsign') this.notice(input.name?'Your callsign is now public.':'Your records are now private.');
    } catch (error) {
      this.notice(error.message);
      $('hq-scroll').scrollTop=0;
      this.confirm=null;
      this.draw();
    } finally { this.busy=false; this.root.removeAttribute('aria-busy'); }
  }
  countdown() {
    const el=$('hq-countdown');
    if (!el) return;
    const remaining=Math.ceil(untilReset(this.account.time)/1000);
    el.textContent=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(pad).join(':');
  }
  daily() {
    const {data:d,enabled,device,gifts}=this.account;
    const day=d.days;
    const first=day<=30?1:31+Math.floor((day-31)/30)*30;
    const slots=Array.from({length:30},(_,i)=>{
      const n=i+first, prize=reward(n);
      const state=n===day?'today':n<day?'claimed':n===day+1?'next':'';
      return `<div class="hq-day ${state} ${prize.sc?'':'rare'}" aria-label="Day ${n}, ${prize.label}${n<=day?', collected':''}">
        <small>DAY ${pad(n)} ${n<=day?icon('check'):''}</small>
        <b>${prize.sc?prize.sc+' SC':prize.ticket?'Fighter':prize.extra==='violet'?'Lasers':prize.extra==='solar'?'Paint':'Exhaust'}</b></div>`;
    }).join('');
    return `<div class="hq-hero daily"><small>${device?'On this device':'Daily login bonus'} &nbsp; / &nbsp; UTC</small>
      <h2>${day?'Day '+pad(day)+' <em>·</em> '+reward(day).label:'Report for duty'}</h2>
      <p>${day?'Collected automatically. Next reward in <strong id="hq-countdown"></strong>':'Collect Star Credits (SC) on each login day. Pick a fighter on Day 30.'}</p>
      ${enabled?'':'<button class="hq-action" data-do="login">Sign in or create account →</button>'}</div>
      <div class="hq-caption"><h3>Flight log</h3><span>Cumulative days · No streak reset</span></div>
      <div class="hq-days">${slots}</div>
      <button class="hq-link" data-tab="hangar">${icon('hangar')}<span>${gifts.length?gifts.map(x=>freeName[x]).join(' + ')+' available':
      day>=30?'Day 30 complete · Keep collecting SC':'Day 30 · Choose one of five fighters'}</span><b>Hangar →</b></button>`;
  }
  hangar() {
    const {data:d,enabled,gifts,device}=this.account;
    const ship=shipById(this.ship);
    const owned=d.ships.includes(this.ship);
    const active=d.selected===this.ship;
    const cost=fmt(PRICE)+' SC';
    const payment=this.confirm==='credits'?cost:freeName[this.confirm];
    let controls;
    if (active) controls=`<span class="hq-active">${icon('check')} Equipped for next sortie</span>`;
    else if (!enabled) controls='<button class="hq-action" data-do="login">Sign in to unlock →</button>';
    else if (owned) controls='<button class="hq-action" data-do="equip">Equip fighter →</button>';
    else if (this.confirm && this.confirm!=='stripe') controls=`<div class="hq-confirm"><p>Use ${payment} for ${ship.name}? This choice is permanent.</p>
      <button class="hq-action" data-do="buy">Confirm</button><button data-do="cancel">Cancel</button></div>`;
    else controls=`${gifts.map(id=>`<button class="hq-action" data-pay="${id}">Use ${freeName[id]} →</button>`).join('')}
      <button class="${gifts.length?'':'hq-action'}" data-pay="credits" ${d.sc<PRICE?'disabled':''}>${icon('sc')} Unlock · ${cost}</button>`;
    if (this.shop && !owned && (!this.confirm || this.confirm==='stripe')) controls=this.shop.controls(ship,controls);
    return `<div class="hq-fleet">${SHIPS.map(s=>`<button data-ship="${s.id}" style="--paint:${s.color}" aria-pressed="${this.ship===s.id}">
      <small>${s.code} ${icon(s.id===d.selected?'check':d.ships.includes(s.id)?'hangar':'lock')}</small><b>${s.name}</b></button>`).join('')}</div>
      <div class="hq-stage" style="--paint:${ship.color}">
        <div id="hq-aircraft"><small>${ship.code} &nbsp; / &nbsp; 3D VIEW</small><span>↔ &nbsp; Drag to rotate</span></div>
        <div class="hq-spec"><small>${ship.role}</small><h2>${ship.name}</h2><p>${ship.description}</p>
          <ul>${ship.perks.map(p=>'<li>'+p+'</li>').join('')}</ul>
          <div class="hq-controls">${controls}</div></div>
      </div>
      <div class="hq-caption"><h3>Finishes</h3><span>Shared across your fleet</span></div>
      <div class="hq-finishes">${EXTRAS.map(x=>`<button data-extra="${x.id}" aria-pressed="${d.extras.includes(x.id)}" ${d.days<x.day?'disabled':''}>
        <small>${d.days<x.day?'Day '+x.day:d.extras.includes(x.id)?'On':'Off'}</small>${x.name}</button>`).join('')}</div>
      <p class="hq-foot">Earn any fighter for ${cost}.${this.shop?.prices?' Individual purchases are permanent and do not unlock extra waves.':''} Day 30 grants one free choice.${device?' Stored on this device.':' Full game owners get a separate free choice.'}</p>`;
  }
  medals() {
    const {data:d,enabled,device}=this.account;
    return `<div class="hq-hero medals"><small>Squadron honors &nbsp; / &nbsp; ${device?'Device':'Pilot record'}</small>
      <h2>${pad(Object.keys(d.medals).length)} <em>/</em> ${MEDALS.length} medals</h2>
      <p>${enabled?'Earn SC once per medal. Progress is recorded at wave clear or defeat.':'Sign in before takeoff to earn medals and Star Credits.'}</p></div>
      <div class="hq-medals">${MEDALS.map(m=>{
        const date=d.medals[m.id], n=Math.min(m.goal,d.counts[m.stat]);
        const tier=m.sc>=500?'gold':m.sc>=250?'silver':'bronze';
        return `<article class="${date?'earned ':''}${tier}">
          <div class="hq-medallion">${icon(m.icon)}</div><div>
          <small>+${fmt(m.sc)} SC</small><h4>${m.name}</h4><p>${m.description}</p>
          <progress max="${m.goal}" value="${n}" aria-label="${m.name} progress"></progress>
          <span>${date?'Awarded · '+esc(date):fmt(n)+' / '+fmt(m.goal)}</span></div>
        </article>`;
      }).join('')}</div>`;
  }
  world() {
    const {pilot,callsign,device}=this.account;
    const option=([key,name],selected)=>`<option value="${key}" ${key===selected?'selected':''}>${name}</option>`;
    const account=pilot ? `<form class="hq-name"><label>Public callsign
        <input value="${esc(callsign||'')}" name="callsign" required pattern="[a-zA-Z0-9_\\-]{3,14}" maxlength="14" title="3–14 letters, digits, dashes or underscores" autocomplete="off" placeholder="Your alias" spellcheck="false"></label>
        <button class="hq-action">${callsign?'Update':'Join rankings'}</button>
        ${callsign?'<button type="button" data-do="hide">Hide my records</button>':''}
        <p>Only your callsign and flight results are public. Use a different name from your login.</p></form>` : '<button class="hq-action" data-do="login">Sign in to compete →</button>';
    return `<div class="hq-hero world"><small>Skyblazer Squadron &nbsp; / &nbsp; Top 50</small>
        <h2>World rankings</h2><p>${device?'World rankings require the online edition.':'One entry per callsign. Daily and Monday resets use UTC.'}</p></div>
      ${device?'':`<div class="hq-filters"><select id="hq-board" aria-label="Ranking category">${Object.entries(BOARDS).map(item=>option(item,this.board)).join('')}</select>
        ${this.board==='boss'?`<select id="hq-boss" aria-label="Boss wave">${BOSS_WAVES.map(n=>option([n,'Wave '+n],this.boss)).join('')}</select>`:''}
        <div>${[['all','All time'],['week','Week'],['day','Today']].map(([p,label])=>`<button data-period="${p}" aria-pressed="${p===this.period}">${label}</button>`).join('')}</div></div>
        <p class="hq-defined">${({score:'Highest score in a single flight',kills:'Personal kills in a single flight',rescues:'Wingmates saved in a single flight',boss:'Fastest time from first sight to destruction',clears:'Total campaigns completed'})[this.board]}</p>
        <div id="hq-table" aria-live="polite"><p>Contacting flight control…</p></div>${account}`}
      <button class="hq-link" data-do="local">${icon('star')} Device rankings <b>Top 30 →</b></button>`;
  }
  async loadBoard() {
    const target=$('hq-table');
    const {period,board,boss}=this;
    try {
      const {entries,mine}=await request(`world?period=${period}&board=${board}&boss=${boss}`);
      if (!target.isConnected) return;
      if (!entries.length) {
        target.innerHTML='<p>No public records yet. Choose a callsign and fly to set the first mark.</p>';
        return;
      }
      if (mine && mine.rank>50) entries.push(mine);
      const points=e=>board==='boss'?(e.points/1000).toFixed(3)+' s':fmt(e.points);
      const row=e=>`<tr class="${e.mine?'is-me':''}"><td>${pad(e.rank)}</td><th scope="row">${esc(e.callsign)}${e.mine?' · YOU':''}</th>
        <td>${shipById(e.ship)?.name||'—'}</td><td>${pad(e.wave)}</td><td>${points(e)}</td></tr>`;
      target.innerHTML=`${mine?`<strong>Your rank &nbsp; #${mine.rank} &nbsp; · &nbsp; ${points(mine)}</strong>`:''}
        <div><table><thead><tr><th>#</th><th>Pilot</th><th>Fighter</th><th>Wave</th><th>${board==='boss'?'Time':board}</th></tr></thead>
        <tbody>${entries.map(row).join('')}</tbody></table></div>`;
    } catch {
      if (target.isConnected) target.innerHTML='<p>World rankings are offline. <button data-do="reload">Retry</button></p>';
    }
  }
}
