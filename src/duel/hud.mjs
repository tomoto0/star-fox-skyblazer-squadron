import {Vector3} from 'three';
import { terrainAhead,trace,TITAN_TURN } from './flight.mjs';
import { arenas,levels,arenaById } from './arenas.mjs';
import { SHIPS,shipById } from '../game/career.mjs';

const delta=new Vector3(),aim=new Vector3();
const pct=s=>s.hp>0?Math.max(1,Math.round(s.hp/s.build.maxHp*100)):0;
const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
const lock='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></svg>';
const button=(action,label,type='')=>`<button data-op="${action}" class="${type}">${label}</button>`;
const throttleButton=(action,key)=>`<button type="button" data-throttle="${action}" aria-pressed="false">
  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 12 8-7 8 7M4 19l8-7 8 7"/></svg>
  <span><em>HOLD</em>${action.toUpperCase()}</span><kbd>${key}</kbd></button>`;
const panel=(title,desc,buttons)=>`<div class="ad-overlay"><section role="dialog" aria-label="${title}"><small>AIR DUEL</small><h2>${title}</h2>${desc}<div class="ad-actions">${buttons}</div></section></div>`;
function recordKey(d){
  return 'skyblazer.duel.best.v1.'+(d.g.career.pilot?.id||'local')+'.'+d.arena+'.'+d.level;
}
function record(d,win=0){
  try{
    const key=recordKey(d),old=Number(localStorage.getItem(key));
    if(win>0 && (!old||win<old)){localStorage.setItem(key,String(win));return win;}
    return old;
  }catch{return 0;}
}
export function lobby(d){
  const map=arenaById(d.arena),pilot=d.g.career.data,shop=d.g.access?.arenaShop;
  const open=d.allowed(map.id),best=record(d);
  const price=shop?.quote()||'Locked';
  const fighter=shipById(d.ship);
  const role=d.ship==='titan'?'Heavy guard · Turn −'+Math.round((1-TITAN_TURN)*100)+'%':fighter.role;
  const paid=d.g.access?.account;
  const badge=id=>id==='atoll'?'FREE':d.allowed(id)?'OWNED':lock+' '+price;
  const entry=paid?.arenas?.[map.id];
  const buy=entry?.state==='pending'?'Check payment':!shop?'Store edition only':!paid.accounts?'Store offline':!paid.pilot?'Sign in to unlock':'Unlock arena';
  return `<div class="ad-lobby" style="--art:url('../assets/ui/arenas/${map.id}.jpg')"><section>
    <header><div><small>SKYBLAZER SQUADRON</small><h1>AIR DUEL</h1></div>${button('back','Select Sortie')}</header>
    <div class="ad-intro"><span>1 VS 1</span>  THORNE &nbsp; / &nbsp; 3 MIN &nbsp; / &nbsp; ONE LIFE</div>
    <div class="ad-maps">${arenas.map(m=>`<button data-arena="${m.id}" aria-pressed="${m===map}" style="--arena:url('../assets/ui/arenas/${m.id}.jpg')">
      <em>${badge(m.id)}</em><small>${m.tag}</small><b>${m.name}</b></button>`).join('')}</div>
    <div class="ad-tactic"><p>${map.tactic}</p><span>${best?'Best win · '+best.toFixed(1)+' s':'No repair pickups'}</span></div>
    <div class="ad-setup">
      <div><small>YOUR FIGHTER</small><div class="ad-fleet">${SHIPS.filter(ship=>pilot.ships.includes(ship.id)).map(ship=>`<button data-ship="${ship.id}" title="${ship.name}" aria-pressed="${ship.id===d.ship}"><img src="./assets/ui/fleet/${ship.id}.png" alt="${ship.name}"></button>`).join('')}<div><b>${fighter.name}</b><p>${role}</p></div></div></div>
      <div><small>RIVAL SKILL</small><div class="ad-level">${levels.map((l,i)=>`<button aria-pressed="${d.level===i}" data-level="${i}">${l}</button>`).join('')}</div></div>
    </div>
    <footer><div><p>${open?'Win by knockout or highest shield percentage.':!shop?'This edition includes Azure Atoll. The other arenas require the account edition.':'One-time purchase per arena. Choose your currency at checkout. Sign in to restore access.'}</p>
      <span id="ad-message" role="status">${open?'Campaign checkpoints stay safe.':shop&&!paid?.checkout?'Checkout is offline. You can still play Azure Atoll.':''}</span></div>
      ${button('guide','Controls')}<button class="ad-go" data-op="launch" ${!open&&!paid?.accounts?'disabled':''}>${open?'Start duel':buy}</button></footer>
    </section></div>`;
}
export function overlay(d){
  const resume=button('resume','Resume','ad-go');
  if(d.phase==='paused')return panel('Paused','<p>The duel clock is stopped.</p>',resume+button('guide','Controls')+button('quit','Leave duel'));
  if(d.phase==='leave')return panel('Leave duel?','<p>This match will end. Your campaign checkpoint will stay safe.</p>',
    button('cancel','Stay','ad-go')+button('menu','Leave duel'));
  if(d.phase==='guide'){
    const label=(keys,tap)=>d.g.input.touch.capable?tap:
      `<span class="desktop-tip">${keys}</span><span class="touch-tip">${tap}</span>`;
    return panel('Flight controls',`<dl>
      <dt>${label('Arrows · WASD · Mouse','Stick')}</dt><dd>Bank, climb and loop. Hold to turn.</dd>
      <dt>${label('Space · Click · F','Auto fire')}</dt><dd>Magnetic lasers · Aim ahead of the target.</dd>
      <dt>${label('C · LOCK','LOCK')}</dt><dd>Hold until locked, release to fire. Rocks break lock.</dd>
      <dt>${label('B · BOMB','BOMB')}</dt><dd>One shot. Press again to detonate. Break away from amber mines.</dd>
      <dt>${label('Q / E · ROLL<br>LB / RB','ROLL')}</dt><dd>Reflect lasers and missiles on contact. ${label('You can also double-tap A/D or ←/→ in the same direction.','Tap left or right to roll.')}</dd>
      <dt class="ad-boost">${label('⌘ COMMAND · BOOST','BOOST')}</dt><dd>Hold to accelerate up to 3.50× cruise.</dd>
      <dt class="ad-brake">${label('⌥ OPTION · BRAKE','BRAKE')}</dt><dd>Hold to slow to 0.42× for tighter turns.</dd>
      <dt>CRUISE</dt><dd>Release both to return to 1.00× and recharge.</dd>
      <dt>RELEASE</dt><dd>After the gauge runs out, let go and press again.</dd>
      <dt>Radar</dt><dd>Up is forward. + / − shows relative height. An amber diamond marks a creature or meteor. Change speed or break away.</dd>
      <dt>Hazards</dt><dd>Light arrows trace a monster’s flight or a meteor’s fall. Steer clear. Both fighters can be hit.</dd>
      </dl>`,button('dismiss','Got it','ad-go'));
  }
  const m=d.match,p=m.pilot;
  const win=m.result==='VICTORY',best=record(d,win?m.time:0);
  const stats=[['Time',m.time.toFixed(1)+' s'],['Accuracy',Math.round(100*p.hits/Math.max(1,p.shots))+'%'],
    ['On his six',p.tail.toFixed(1)+' s'],['Best win',best?best.toFixed(1)+' s':'—']];
  return panel(m.result,`<p>${arenaById(d.arena).name} · ${shipById(d.ship).name} · ${levels[d.level]}</p>
    <div class="ad-results">${stats.map(([label,val])=>`<div><small>${label}</small><b>${val}</b></div>`).join('')}</div>
    <p>Shield remaining &nbsp; YOU ${pct(p)}% &nbsp; / &nbsp; THORNE ${pct(m.ace)}%</p>`,
    button('rematch','Rematch','ad-go')+button('menu','Change arena')+button('back','Select Sortie'));
}

export class DuelHUD {
  constructor(root,match,touch){
    root.innerHTML=`<div class="ad-hud">
      <div class="ad-instruments">
        <div class="ad-bars"><div><b>${shipById(match.pilot.id).name}</b> <span data-ui="my"></span></div>
          <div class="ad-track"><i data-ui="hp"></i></div><div class="ad-track fuel"><i data-ui="fuel"></i></div>
          <small data-ui="drive"><span data-ui="mode"></span> <span data-ui="charge"></span> <b data-ui="factor"></b></small></div>
        <div class="ad-clock"><small data-ui="round">AIR DUEL</small><b data-ui="time"></b></div>
        <div class="ad-bars red"><div><b>THORNE</b><span data-ui="his"></span></div><div class="ad-track"><i data-ui="enemy"></i></div><small data-ui="range"></small></div>
      </div>
      <div class="ad-tools">${button('auto','Auto')}${button('mute','Sound')}<button data-op="pause" aria-label="Pause">Ⅱ</button>${button('quit','Exit')}</div>
      ${touch?'':`<div class="ad-throttle" data-ui="throttle" role="group" aria-label="Speed controls">
        ${throttleButton('boost','⌘ CMD')}${throttleButton('brake','⌥ OPT')}</div>`}
      <div class="ad-radar"><span></span><i data-ui="blip"></i><em data-ui="diamond" hidden></em><b data-ui="alt"></b></div>
      <div class="ad-aim" data-ui="aim"><i></i></div>
      <div class="ad-contact" data-ui="contact"></div><div class="ad-arrow" data-ui="arrow"></div><div class="ad-lock" data-ui="lock"></div>
      <div class="ad-encounter" data-ui="hazard" hidden><i data-ui="bearing"></i><span data-ui="risk"></span></div>
      <div class="ad-alert" data-ui="warning"></div><div class="ad-call" data-ui="call"></div>
      <div class="ad-mag" data-ui="ammo"></div><div class="ad-hit" data-ui="flash"></div>
    </div><div id="ad-modal"></div>`;
    for(const el of root.querySelectorAll('[data-ui]'))this[el.dataset.ui]=el;
    this.lastSeen=match.ace.pos.clone();this.lastTime=0;
  }
  markThrottle(action){
    if(!this.throttle||this.activeThrottle===action)return;
    this.activeThrottle=action;
    for(const button of this.throttle.children){
      button.setAttribute('aria-pressed',String(button.dataset.throttle===action));
    }
  }
  crossing(m){
    const p=m.pilot,f=m.encounters;
    const incoming=f?.incoming(p,m.map,2.65);
    const track=incoming||m.hazards.threat(p);
    this.diamond.hidden=!track;
    if(track){
      delta.subVectors(track.pos,p.pos);
      const hx=delta.dot(p.right),hz=delta.dot(p.forward);
      const k=42/Math.max(256,Math.hypot(hx,hz));
      this.diamond.style.left=(50+hx*k)+'%';this.diamond.style.top=(50-hz*k)+'%';
    }
    const e=m.hazards.active;
    if(incoming){
      const eta=f.start+incoming.eta-m.time;
      const label=f.beast?f.route.name:'METEORS';
      this.risk.textContent=label+'  ·  '+(eta<.2?'EVADE':eta.toFixed(1)+'s');
      this.hazard.dataset.kind=f.beast?'monster':'meteor';
      this.hazard.classList.toggle('close',eta<.8);
      this.bearing.style.transform='rotate('+Math.atan2(-delta.dot(p.up),delta.dot(p.right))+'rad)';
      this.hazard.hidden=false;return;
    }
    if(!e||!Number.isFinite(e.pilotArmed)||e.hit.has(p)){
      if(!this.hazard.hidden)this.hazard.hidden=true;
      return;
    }
    const threat=track;
    if(!threat&&m.time>e.passAt){this.hazard.hidden=true;return;}
    const eta=threat?.eta??e.passAt-m.time;
    delta.subVectors(e.pos,p.pos);
    const x=delta.dot(p.right),y=delta.dot(p.up),z=delta.dot(p.forward);
    const source=z<0?'AFT':Math.max(Math.abs(x),Math.abs(y))<z*.07?'AHEAD':
      Math.abs(y)>Math.abs(x)?(y>0?'HIGH':'LOW'):(x>0?'RIGHT':'LEFT');
    const text=e.kind.toUpperCase()+'  ·  '+source+'  '+(eta<.2?'NOW':eta.toFixed(1)+'s');
    if(this.risk.textContent!==text)this.risk.textContent=text;
    if(this.hazard.dataset.kind!==e.kind)this.hazard.dataset.kind=e.kind;
    this.hazard.classList.toggle('close',!!threat&&eta<.8);
    this.bearing.style.transform='rotate('+Math.atan2(-y,x)+'rad)';
    if(this.hazard.hidden)this.hazard.hidden=false;
  }
  update(d){
    const m=d.match,p=m.pilot,e=m.ace,cam=d.view.camera;
    const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
    put(this.my,pct(p)+'%');put(this.his,pct(e)+'%');
    this.hp.style.transform='scaleX('+p.hp/p.build.maxHp+')';
    this.enemy.style.transform='scaleX('+e.hp/100+')';
    this.fuel.style.transform='scaleX('+p.meter/100+')';
    const mode=p.releaseDrive?'RELEASE':p.drive>0?'BOOST':p.drive<0?'BRAKE':'CRUISE';
    if(this.mode.textContent!==mode)this.mode.dataset.mode=this.mode.textContent=mode;
    put(this.charge,Math.round(p.meter)+'%');
    put(this.factor,p.speedFactor.toFixed(2)+'×');
    put(this.time,clock(Math.ceil(m.left)));
    put(this.round,m.extra?'OVERTIME':'AIR DUEL');
    if(m.sight){this.lastSeen.copy(e.pos);this.lastTime=m.time;}
    delta.subVectors(this.lastSeen,p.pos);
    const dist=delta.length(),x=delta.dot(p.right),y=delta.dot(p.up),z=delta.dot(p.forward);
    const lost=m.time-this.lastTime>2.6;
    put(this.range,m.sight?Math.round(dist)+' M  ·  '+(z<0?'AFT':'FWD'):'SIGNAL LOST');
    const scale=42/Math.max(256,Math.hypot(x,z));
    this.blip.style.left=(50+x*scale)+'%';this.blip.style.top=(50-z*scale)+'%';
    this.blip.style.opacity=lost?0:m.sight?1:.43;
    put(this.alt,lost?'':(y>0?'+':'')+Math.round(y));
    aim.copy(p.pos).addScaledVector(p.forward,Math.max(82,Math.min(dist,280))).project(cam);
    this.aim.style.top=(50-aim.y*50)+'%';
    this.aim.style.left=(50+aim.x*50)+'%';
    aim.copy(this.lastSeen).project(cam);
    const outside=z<=0||Math.max(Math.abs(aim.x),Math.abs(aim.y))>.87;
    this.contact.hidden=!m.sight || outside || p.lock>0 || e.hp<=0;
    if(!this.contact.hidden){
      this.contact.style.left=(50+aim.x*50)+'%';
      this.contact.style.top=(50-aim.y*50)+'%';
      this.contact.style.marginTop=-Math.min(48,14+innerHeight*4/(dist+35))+'px';
    }
    this.arrow.hidden=lost||(!outside && m.sight);
    if(!this.arrow.hidden){
      const angle=Math.atan2(-y,x);
      this.arrow.style.cssText='left:'+(50+Math.cos(angle)*32)+'%;top:'+(50+Math.sin(angle)*25)+'%;transform:translate(-50%,-50%) rotate('+angle+'rad);opacity:'+(m.sight?1:.49);
    }
    this.lock.hidden=!(m.sight && !outside && p.lock>0);
    if(!this.lock.hidden){
      this.lock.style.left=(50+50*aim.x)+'%';this.lock.style.top=(50-50*aim.y)+'%';
      this.lock.classList.toggle('held',p.lock===1);
    }
    const missile=m.rounds.find(b=>b.live&&b.owner===e&&b.kind==='rocket');
    const mine=m.rounds.find(b=>b.live&&b.kind==='mine');
    const payload=m.rounds.find(b=>b.live&&b.kind==='bomb'&&b.owner===e);
    let warning='';
    if(p.warning)warning='RETURN TO AIRSPACE';
    else if(terrainAhead(p,m.map,.95,5.5)<=1)warning=m.map.base==='space'?'OBSTACLE AHEAD':'TERRAIN AHEAD';
    else if(m.lance.active)warning=m.lance.committed?
      (!p.rollCd?'CRIMSON LANCE  /  ROLL':'CRIMSON LANCE  /  BREAK'):'LANCE CHARGING';
    else if(missile&&!missile.jammed)warning=missile.pos.distanceToSquared(p.pos)<196**2&&!p.rollCd?'MISSILE  /  ROLL':'MISSILE INBOUND';
    else if(mine&&mine.pos.distanceToSquared(p.pos)<155**2&&trace(m.map,p.pos,mine.pos)>1)warning='MINE  /  BREAK AWAY';
    else if(payload&&payload.pos.distanceToSquared(p.pos)<175**2&&trace(m.map,p.pos,payload.pos)>1)warning='BOMB INBOUND';
    else if(m.sight&&m.ai.dropAt)warning='MINE DEPLOYING';
    else if(m.sight&&m.ai.fuse)warning='BOMB ARMED';
    else if(e.lock>.36)warning='ENEMY LOCK';
    else if(!m.sight)warning=lost?'SEARCHING':'LAST KNOWN POSITION';
    else if(z<0&&dist<235&&e.forward.dot(delta)<-.68*dist)warning='ON YOUR SIX';
    put(this.warning,warning);
    this.crossing(m);
    const deflect=p.deflectTime>0;
    this.call.classList.toggle('deflect',deflect);
    put(this.call,d.phase==='ready'?String(Math.ceil(d.timer)):deflect?'DEFLECT!':m.time<.74?'FIGHT':'');
    const rocket=p.missileCd>0?p.missileCd.toFixed(1)+' s':p.lock>=1?'LOCKED':p.lock>0?Math.floor(p.lock*100)+'%':'READY';
    const bomb=m.rounds.some(b=>b.live&&b.owner===p&&b.kind==='bomb')?'DETONATE':p.bomb;
    put(this.ammo,'LOCK  '+rocket+'    /    BOMB  '+bomb);
    this.flash.style.opacity=Math.min(.74,p.flash*2.6);
  }
}
