import { FieldComms } from './fieldComms.mjs';
import { PLAYER_Z } from '../game/drive.mjs';
import { lessons, reactions, waveCalls, feedback, RADIO_GAP } from './radio.mjs';

// Priority and maximum useful age in game seconds. Do not put warnings in
// the HUD's FIFO. An urgent rescue or a lesson may outlast the threat.
const rules = {
  answer:[11,RADIO_GAP+.55], warn:[10,.18], critical:[9,3], open:[8,3], last:[8,3],
  vent:[7,.38], boss:[7,4], finish:[7,2], contact:[6,1.8], scrape:[6,1.5],
  wounded:[6,2], cover:[5,RADIO_GAP+.55], recovery:[5,3], clean:[4,2.5],
  armor:[7,2.6], move:[6,2.25], moving:[6,.65], drift:[5,1.2], scraping:[5,1.5], overshoot:[5,1.5],
  swarm:[5,1.4], overdrive:[4,1.6], streak:[3,1.5], reflect:[2,1.2],
};
// One decision per optional event, including events signalled every
// frame. A declined call must not roll again on the next frame.
const chance = {
  clean:.46, reflect:.28, streak:.42, recovery:.55, overdrive:.62,
  finish:.56, vent:.57, contact:.72, cover:.55, scrape:.45, wounded:.64,
};
const corrections = new Set(['drift','scraping','overshoot']);
const advice = new Set(['armor','move','moving']);
const replies = { KIT:'VEGA', VEGA:'NOVA', NOVA:'KIT' };

export class FlightRadio {
  constructor(game,prepare,random=Math.random,variant=Math.random) {
    this.field=new FieldComms(game,variant);
    this.random=random;
    this.game=game;
    this.prepare=prepare;
    this.pending=new Map();
    this.used=new Set();
    this.previous={};
    this.cursor=0;
  }

  begin() {
    const g=this.game;
    this.field.begin();
    this.calls=waveCalls[g.wave];
    if (g.wave===1 || g.wave<this.lastSwarm) this.lastSwarm=undefined;
    this.prepare(feedback.swarm);
    this.pending.clear();
    this.used.clear();
    this.lastCrash=-Infinity;
    this.correctAt=0;
    this.tipAt=0;
    this._resetAim();
    this.quietUntil=0;
    this.chatAt=0;
    this.low=g.hp<=g.maxHp*.30;
    this.powered=false;
    if (g.wave===1) {
      this.previous={};
      this.lastVoice=null;
      this.cursor=0;
    }
    // Only the current wave, including its short, time-critical cues.
    for (const cue of Object.values(this.calls)) this.prepare(cue);
  }

  _resetAim() {
    this.hullHits=0;
    this.lastHull=this.lastWeak=-Infinity;
    this.steadySince=this.game.waveTimer;
    this.steadyX=this.game.player?.x;
    this.steadyY=this.game.player?.y;
  }

  ready(name) {
    const pilot=this.game.wingmates.list.find(p=>p.name===name);
    return pilot && pilot.hp>0 && pilot.hidden<=0 && pilot.danger<=0;
  }

  choose(event) {
    const team=this.game.wingmates.list;
    let fallback;
    for (let i=0;i<team.length;i++) {
      const name=team[(this.cursor+i)%team.length].name;
      if (!this.ready(name)) continue;
      const cue=reactions[event][name];
      if (name!==this.previous[event] && name!==this.lastVoice) return cue;
      if (!fallback || name!==this.previous[event]) fallback=cue;
    }
    return fallback;
  }

  // Judge an actual unshielded hit. Cruising in an empty sky or
  // boosting cleanly through a gate does not warrant a reprimand.
  hit(src) {
    const g=this.game, now=g.waveTimer;
    if (g.wave<=2 || now<this.correctAt || g.hp<=.30*g.maxHp) return;
    if (src==='crash') {
      const again=now-this.lastCrash<=13;
      this.lastCrash=now;
      if (g.player.speedFactor>1.48) this.signal('overshoot');
      else if (again) this.signal('scraping');
      else if (g.terrain.courseAt(PLAYER_Z)) this.signal('scrape');
    } else if (src==='bullet' && now-this.steadySince>2.6) {
      this.signal('drift');
    }
  }

  // Count only player laser impacts, never allied fire or bomb damage.
  bossHit(weak) {
    const g=this.game, now=g.waveTimer;
    if (weak) {
      this.lastWeak=now;
      this.hullHits=0;
      this.pending.delete('armor');
      return;
    }
    if (now-this.lastHull>1.35) this.hullHits=0;
    this.lastHull=now;
    if (++this.hullHits>=8 && g._bossPhaseNum===1 && now-this.lastWeak>2 &&
        now>=this.tipAt && !this.used.has('armor')) this.signal('armor');
  }

  // Called by a specific chatter opportunity, never from the frame poll.
  offerChat(category) {
    if (!this.canChat()) return false;
    const chance=category==='kill'||category==='ambient' ? .36 : .58;
    if (this.random()<chance) return true;
    this.chatAt=this.game.waveTimer+5+4*this.random();
    return false;
  }

  signal(event,who=null,replyTo=null) {
    const g=this.game;
    if (g.state!=='playing' || g.rival.active || g._pendingClear ||
        this.used.has(event) || this.pending.has(event)) return;
    const cue=this.calls[event] ?? feedback[event] ?? (who ? reactions[event]?.[who] :
      reactions[event] && this.choose(event));
    if (!cue || !this.ready(cue.who)) return;
    const rate=chance[event] ?? (rules[event]?1:chance.contact);
    if (rate<1 && this.random()>=rate) {
      this.used.add(event);
      return;
    }
    const [priority,age]=rules[event] ?? rules.contact;
    this.pending.set(event,{cue,priority,until:g.waveTimer+age,replyTo});
    this.prepare(cue);
  }

  // Comebacks follow the actual end of a transmission. A cancelled line
  // (skip, change of wave, rescue superseded by retreat) gets no answer.
  heard(cue) {
    const g=this.game;
    this.field.heard(cue);
    this.lastVoice=cue.who;
    if (g.state!=='playing') return;
    this.quietUntil=g.waveTimer+4.3+this.random()*3.4;
    this.chatAt=g.waveTimer+(g.wave<=2 ? 14 : 11)+this.random()*6;
    // On Waves 9 and 16 finish the two-person exchange. If that costs
    // us a warning, call the next volley instead of speaking too late.
    if (cue.event==='boss' && this.calls.answer) this.signal('answer',null,cue.who);
    if (cue.event==='rescued' && this.ready(cue.who)) {
      this.signal('cover',replies[cue.who],cue.who);
    }
  }

  // Match the scripted formation, not a wandering elite of the same type.
  contact(type,pattern) {
    if ((type==='drone' && pattern!=='skyDive') ||
        (type==='phantom' && pattern!==([13,19].includes(this.game.wave)?'sidePincer':'sideSweep'))) return;
    if (this.calls[type]) this.signal(type);
  }

  canChat() {
    const g=this.game;
    if (g.hud.radioBusy || this.pending.size || g.waveTimer<this.chatAt ||
        g._pendingClear || g.rival.active) return false;
    // The longest casual clip is 3.72 s. Leave space for its tail and pause.
    return !this.reserved(4+RADIO_GAP);
  }

  reserved(seconds) {
    const g=this.game, until=g.waveTimer+seconds;
    const lesson=lessons[g.wave]?.[g.lessonIndex];
    if (lesson && lesson.at<until) return true;
    if (g.boss && !this.used.has('warn') && g.boss.specialCd<seconds) return true;
    if (!g.boss && until>(g.waveSpec.boss ? g.waveSpec.bossAt : g.waveSpec.length)) return true;
    for (let i=g.eventIdx;i<g.events.length && g.events[i].t<until;i++) {
      const e=g.events[i], type=e.args[0];
      if (e.kind==='say' || (this.calls[type] && !this.used.has(type))) return true;
    }
    return false;
  }

  crowded() {
    let inbound=0;
    for (const e of this.game.enemies.list) {
      if (!e.alive || e.dying || e.ground || !e.mesh?.visible) continue;
      const {x,y,z}=e.mesh.position;
      if (z < -315 || z > -32 || y < 0 || Math.abs(x-this.game.player.x)>45-z*.72) continue;
      if (++inbound>=7) return true;
    }
    return false;
  }

  relevant({cue,replyTo}) {
    const g=this.game, b=g.boss;
    if (!this.ready(cue.who) || (replyTo && !this.ready(replyTo))) return false;
    if (corrections.has(cue.event) && (g.waveTimer<this.correctAt || g.hp<=g.maxHp*.30)) return false;
    if (advice.has(cue.event) && g.waveTimer<this.tipAt) return false;
    switch (cue.event) {
      case 'swarm': return !b && this.crowded();
      case 'armor': return b?.alive && !b.offscreen && g._bossPhaseNum===1 &&
        !(b.headWeak??b.core).active && this.hullHits>=8 && g.waveTimer-this.lastHull<1.6 &&
        b.weakpoints.some(w=>w.alive && w.active) &&
        (![6,12,16,21,26].includes(g.wave) || b.weakpoints.every(w=>w.alive));
      case 'move': return b?.alive && !b.offscreen && (g.wave===18 ? b.arsenal.index>0 :
        g.wave===21 && b.core.active && g._bossPhaseNum===2 && g.waveTimer-this.lastWeak>4);
      case 'moving': return b?.alive && g.wave===18 && b.bankingBack && !b.arsenal.plan;
      case 'drift': return g.waveTimer-this.steadySince>2.6;
      case 'boss': case 'answer': return b?.alive && g._bossPhaseNum===1;
      case 'warn': return b?.alive && b.arsenal.plan && b.arsenal.plan!==b.arsenal.front && b.arsenal.plan!==b.arsenal.sweep && b.specialCd>=cue.duration;
      case 'vent': return b?.alive && b.arsenal.vent>=cue.duration;
      case 'open': return b?.alive && g._bossPhaseNum===2 && (b.headWeak??b.core).active;
      case 'last': return b?.alive && g._bossPhaseNum===3 &&
        (g.wave!==21 || (!b.arsenal.plan && b.specialCd>=cue.duration));
      case 'finish': return b?.alive && !b.offscreen && b.hp>0 && b.hp<=.20*b.maxHp;
      case 'critical': return g.hp>0 && g.hp<=g.maxHp*.30;
      case 'recovery': return g.hp>=g.maxHp*.45;
      case 'overdrive': return g.overdriveT>0;
      default: {
        if (rules[cue.event]) return true;
        const type=cue.event==='siege'?'siegecarrier':cue.event==='pincer'?'harrier':cue.event;
        return !b && g.enemies.list.some(e=>e.type===type && e.alive && !e.dying &&
          (type!=='ray' || e.entryMode==='rear' || e.entryMode==='rearPincer'));
      }
    }
  }

  update() {
    const g=this.game, now=g.waveTimer;
    if (g.state!=='playing' || g._pendingClear || g.rival.active) return;
    this.field.observe();
    const p=g.player;
    if (p && (p.rolling || Math.hypot(p.x-this.steadyX,p.y-this.steadyY)>8)) {
      this.steadySince=now;
      this.steadyX=p.x;
      this.steadyY=p.y;
    }
    if (g.hp>0 && g.hp<=g.maxHp*.30 && !this.low) {
      this.low=true;
      this.signal('critical');
    } else if (this.low && g.hp>=g.maxHp*.45) {
      this.low=false;
      this.signal('recovery');
    }
    if (g.overdriveT>0 && !this.powered) this.signal('overdrive');
    this.powered=g.overdriveT>0;
    const b=g.boss;
    // Keep the channel free for lessons and higher-priority attacks. A pack
    // that has already flown past must never generate a delayed warning.
    if (!b && !this.used.has('swarm') && now>=this.quietUntil &&
        g.wave-(this.lastSwarm??-Infinity)>=3 && this.crowded()) this.signal('swarm');
    if (b?.alive) {
      if (b.arsenal.plan && b.arsenal.plan!==b.arsenal.front && b.arsenal.plan!==b.arsenal.sweep && b.specialCd>=this.calls.warn.duration) this.signal('warn');
      if (this.calls.vent && b.arsenal.vent>=this.calls.vent.duration) this.signal('vent');
      if (b.hp<=b.maxHp*.20) this.signal('finish');
      if (g.wave===21 && g._bossPhaseNum===3 && !b.arsenal.plan && b.specialCd>3.5) this.signal('last');
      if (now>=this.tipAt && now>=this.quietUntil && !g.hud.radioBusy && !b.arsenal.plan) {
        if (g.wave===18 && b.arsenal.index>0 && b.specialCd>3.6 && !this.used.has('move')) this.signal('move');
        else if (g.wave===18 && b.bankingBack && g._bossPhaseNum===2 && b.specialCd>3.6) this.signal('moving');
        if (g.wave===21 && g._bossPhaseNum===2 && b.specialCd>3.4 && now-this.lastWeak>4) this.signal('move');
      }
    }
    if (!this.pending.size) return;
    const lesson=lessons[g.wave]?.[g.lessonIndex];
    let best;
    for (const [key,item] of this.pending) {
      if (now>item.until) { this.pending.delete(key);continue; }
      if (g.hud.radioBusy || (best && item.priority<=best.priority)) continue;
      const slot=item.cue.duration+RADIO_GAP+.3;
      if (lesson && now+slot>lesson.at) continue;
      if (advice.has(key) && (now<this.quietUntil || this.reserved(slot))) continue;
      if (item.priority<6 && key!=='cover' && (now<this.quietUntil || this.reserved(slot))) continue;
      if (this.relevant(item)) best=item;
    }
    if (!best) return;
    const cue=best.cue;
    this.pending.delete(cue.event);
    this.used.add(cue.event);
    if (cue.event==='swarm') this.lastSwarm=g.wave;
    if (corrections.has(cue.event)) this.correctAt=now+26;
    if (advice.has(cue.event) || cue.event==='open') this.tipAt=now+14;
    if (!cue.wave) {
      this.previous[cue.event]=cue.who;
      this.cursor=(this.cursor+1)%g.wingmates.list.length;
    }
    // Keep admission, expiry and bookkeeping tied to the original event.
    // An alternate must also fit before the next lesson or reserved call.
    let line=this.field.reaction(cue,name=>this.ready(name));
    if (line.duration>cue.duration && this.reserved(line.duration+RADIO_GAP+.3)) line=cue;
    if (line!==cue) this.prepare(line);
    g.hud.say(line.who,line.text,Math.max(cue.duration,line.duration)+.15);
  }
}
