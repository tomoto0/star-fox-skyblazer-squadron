import { arenaById,atoll } from './arenas.mjs';
import { DuelMatch } from './match.mjs';
import { DuelView } from './view.mjs';
import { lobby,overlay,DuelHUD } from './hud.mjs';
import { audio } from '../core/audio.js';
import { rollDirection } from '../game/barrelRoll.mjs';

const $=id=>document.getElementById(id);
export class AirDuel {
  constructor(g){
    this.g=g;this.root=$('air-duel');
    this.arena='atoll';this.level=1;
    this.root.onclick=e=>{
      const button=e.target.closest('button');
      if(!button||button.disabled||button.dataset.throttle||this.busy)return;
      const restoreFocus=e.detail===0;
      button.blur();
      const {op,arena,ship,level}=button.dataset;
      if(arena||ship||level!==undefined){
        if(arena)this.arena=arena;
        if(ship)this.ship=ship;
        if(level!==undefined)this.level=Number(level);
        const scroll=this.root.firstElementChild.scrollTop;
        audio.ui();this.lobby();
        this.root.firstElementChild.scrollTop=scroll;
        if(restoreFocus){
          const key=arena?'arena':ship?'ship':'level';
          this.root.querySelector('[data-'+key+'][aria-pressed=true]')?.focus();
        }
      }else this.action(op);
    };
  }
  allowed(id){return id==='atoll'||this.g.access?.account.arenas?.[id]?.state==='paid';}
  open(id=this.arena,message=''){
    const g=this.g;
    this.dispose();
    if(arenaById(id))this.arena=id;
    if(!g.career.data.ships.includes(this.ship))this.ship=g.career.data.selected;
    g.sortie.close();
    $('title-screen').classList.add('hidden');
    $('pilot-toast').hidden=true;
    g.hud.hide();
    g.state='duel';this.root.classList.remove('hidden');
    this.lobby(message);
  }
  lobby(message){
    this.phase='lobby';this.root.innerHTML=lobby(this);
    if(message)$('ad-message').textContent=message;
  }
  holdThrottle(e){
    if(!this.live||this.busy||e.button!==0||this.heldThrottle)return;
    e.preventDefault();
    const {currentTarget:button,pointerId}=e;
    const events=new AbortController();
    const options={capture:true,signal:events.signal};
    // The pointer left the canvas near a corner. Don't keep steering there.
    this.g.input.deactivateMouse();
    const release=event=>{
      if(event&&event.pointerId!==pointerId)return;
      events.abort();
      if(button.hasPointerCapture?.(pointerId))button.releasePointerCapture(pointerId);
      this.heldThrottle=null;
      this.g.input.deactivateMouse();
    };
    this.heldThrottle={action:button.dataset.throttle,release};
    window.addEventListener('pointerup',release,options);
    window.addEventListener('pointercancel',release,options);
    button.addEventListener('lostpointercapture',release,options);
    try{button.setPointerCapture(pointerId);}catch{/* Window listeners cover missing capture. */}
  }
  controls(enable){
    const i=this.g.input;
    // Pause (including tab blur), resume, end of match and exit share this path.
    this.heldThrottle?.release();
    if(this.hud?.throttle){
      this.hud.throttle.hidden=!enable;
      this.hud.markThrottle('');
    }
    if(this.match)this.match.pilot.queuedRoll=0;
    i.resetRollTap();
    i.keys.clear();i.endFrame();i.mouse.down=i.mouse.rightDown=false;
    i.deactivateMouse();i.setTouchEnabled(enable);
  }
  dispose(){
    this.controls(false);this.view?.dispose();
    this.view=this.match=this.hud=null;
  }
  back(){
    this.dispose();
    this.root.classList.add('hidden');this.root.replaceChildren();
    $('title-screen').classList.remove('hidden');
    this.g.state='title';this.g._showModeSelect(true);
  }
  async start(replay=false){
    if(this.busy)return;
    const g=this.g,shop=g.access?.arenaShop;
    if(!this.allowed(this.arena))return shop?.open(this.arena);
    this.busy=true;
    try{
      this.root.setAttribute('aria-busy','true');
      const source=this.arena==='atoll'?atoll():await shop.map(this.arena);
      // Always recheck ownership. Only retain the old collision tree when
      // the fresh server layout matches the mesh used by this replay.
      const same=replay&&this.view&&JSON.stringify(source)===JSON.stringify(this.match.map);
      const map=same?this.match.map:source;
      if(map.id!==this.arena||!g.career.data.ships.includes(this.ship))throw Error('Refresh your hangar to fly.');
      this.match=new DuelMatch(map,this.ship,this.level);
      if(same)this.view.reset(this.match);
      else{
        this.view?.dispose();
        this.view=new DuelView(g,this.match);
      }
      this.phase='ready';this.timer=3;
      this.hud=new DuelHUD(this.root,this.match,g.input.touch.capable);
      for(const button of this.hud.throttle?.children||[]){
        button.addEventListener('pointerenter',()=>g.input.deactivateMouse());
        button.addEventListener('pointerdown',e=>this.holdThrottle(e));
      }
      this.controls(true);this.labels();
      this.hud.update(this);
      audio.playTrack(map.base==='space'?'boss':map.base);
      if(document.hidden)this.pause();
    }catch(error){
      this.dispose();
      if(error.status===403&&g.access)delete g.access.account.arenas[this.arena];
      this.lobby(error.status?error.message:'Could not launch. Retry or return to Select Sortie.');
      if(error.status===401)shop?.signIn(this.arena);
      else if(!error.status)console.error('Air Duel launch:',error);
    }finally{
      this.root.removeAttribute('aria-busy');this.busy=false;
    }
  }
  labels(){
    for(const [key,active] of [['auto',this.g.settings.autoFire],['mute',!this.g.settings.muted]]){
      this.root.querySelector('[data-op="'+key+'"]')?.setAttribute('aria-pressed',String(active));
    }
  }
  modal(phase){
    this.controls(false);this.phase=phase;
    $('ad-modal').innerHTML=overlay(this);
    audio.updateEngine(1,0,false,false);
    $('ad-modal').querySelector('button')?.focus({preventScroll:true});
  }
  get live(){return this.phase==='ready'||this.phase==='live';}
  pause(){
    if(this.live){this.prePause=this.phase;this.modal('paused');}
  }
  resume(){
    this.phase=this.prePause;
    $('ad-modal').replaceChildren();this.controls(true);
  }
  action(op){
    if(this.busy)return;
    switch(op){
      case 'launch':return this.start();
      case 'rematch':return this.start(true);
      case 'pause':return this.pause();
      case 'resume':return this.resume();
      case 'menu':return this.open();
      case 'back':return this.back();
      case 'guide':
        this.preGuide=this.phase;
        if(!this.view){
          this.root.insertAdjacentHTML('beforeend','<div id="ad-modal"></div>');
          this.root.firstElementChild.inert=true;
        }
        return this.modal('guide');
      case 'dismiss':
        if(this.preGuide==='lobby')return this.lobby();
        return this.modal('paused');
      case 'quit':
        if(!this.live&&this.phase!=='paused')return;
        this.wasPaused=this.phase==='paused';
        if(!this.wasPaused)this.prePause=this.phase;
        return this.modal('leave');
      case 'cancel':return this.wasPaused?this.modal('paused'):this.resume();
      case 'auto':this.g._toggleAutoFire(false);this.labels();break;
      case 'mute':this.g._toggleMute();this.labels();break;
    }
  }
  key(e){
    if(this.busy||e.repeat)return;
    if(e.code==='Escape'){
      e.preventDefault();
      this.action(({lobby:'back',guide:'dismiss',paused:'resume',leave:'cancel',report:'menu'})[this.phase]||(this.live?'quit':''));
    }else if(e.code==='KeyP')this.action(this.live?'pause':this.phase==='paused'?'resume':'');
    else if(e.code==='KeyM')this.action('mute');
    else if(this.live&&e.code==='KeyF')this.action('auto');
    else if(e.code==='Enter'&&this.phase==='lobby'&&!this.root.contains(document.activeElement))this.start();
    else if(!this.live&&e.code.startsWith('Arrow'))this.navigate(e.code==='ArrowLeft'||e.code==='ArrowUp'?-1:1);
  }
  navigate(step){
    const row=this.root.querySelector('#ad-modal')||this.root;
    const choices=[...row.querySelectorAll('button:enabled')];
    if(!choices.length)return;
    const index=choices.indexOf(document.activeElement);
    const next=index<0?(step>0?0:choices.length-1):(index+step+choices.length)%choices.length;
    choices[next].focus();
  }
  update(dt){
    const g=this.g,i=g.input;
    if(this.busy)return;
    if(!this.live&&this.phase!=='finish'){
      if(i.justPressed('PadNext','PadPrevious'))this.navigate(i.justPressed('PadNext')?1:-1);
      if(i.justPressed('GamepadConfirm')){
        if(this.root.contains(document.activeElement))document.activeElement.click();
        else if(this.phase==='lobby')this.start();
      }else if(i.justPressed('GamepadPause','KeyB'))this.key({code:'Escape',preventDefault(){}});
      return;
    }
    if(this.live&&i.justPressed('GamepadPause'))return this.pause();
    if(this.phase==='finish'){
      this.timer-=dt;this.view.update(dt*.44);
      if(this.timer<=0)this.modal('report');
      return;
    }
    const m=this.match,p=m.pilot;
    const held=this.heldThrottle?.action;
    const boosting=i.boosting||held==='boost';
    const braking=i.braking||held==='brake';
    this.hud.markThrottle(boosting?'boost':braking?'brake':'');
    if(this.phase==='ready'){
      this.timer-=dt;
      if(this.timer<=0){i.resetRollTap();this.phase='live';}
    }else{
      let x=i.moveX,y=i.moveY;
      if(!x&&!y&&!held&&i.mouse.active){
        const axis=a=>Math.sign(a)*Math.max(0,Math.abs(a)-.045)*1.7;
        x=axis(i.mouse.nx);y=axis(i.mouse.ny);
      }
      const sens=g.settings.sensitivity||1;
      const drive=p.drive;
      m.advance(dt,{x:x*sens,y:y*sens*(g.settings.invertY?-1:1),boosting,braking,
        shoot:i.firing,lock:i.chargeHeld,bomb:i.justPressed('KeyB'),roll:rollDirection(i)});
      if(p.drive!==drive&&p.drive===1)audio.boost();
      if(m.result){
        this.phase='finish';this.timer=1.65;this.controls(false);
      }else audio.updateEngine(p.speedFactor,Math.abs(p.bank),p.rollTime>0,true);
    }
    this.view.update(dt);this.hud.update(this);
  }
}
