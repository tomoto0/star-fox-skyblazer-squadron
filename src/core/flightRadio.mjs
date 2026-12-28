import { lessons, reactions, waveCalls, RADIO_GAP } from './radio.mjs';

// Priority and maximum useful age in game seconds. Do not put warnings in
// the HUD's FIFO. An urgent rescue or a lesson may outlast the threat.
const rules = {
  answer:[11,RADIO_GAP+.55], warn:[10,.18], critical:[9,3], open:[8,3], last:[8,3],
  vent:[7,.38], boss:[7,4], finish:[7,2], contact:[6,1.8], scrape:[6,1.5],
  wounded:[6,2], cover:[5,RADIO_GAP+.55], recovery:[5,3], clean:[4,2.5],
  overdrive:[4,1.6], streak:[3,1.5], reflect:[2,1.2],
};
const replies = { KIT:'VEGA', VEGA:'NOVA', NOVA:'KIT' };

export class FlightRadio {
  constructor(game,prepare) {
    this.game=game;
    this.prepare=prepare;
    this.pending=new Map();
    this.used=new Set();
    this.previous={};
    this.cursor=0;
  }

  begin() {
    const g=this.game;
    this.calls=waveCalls[g.wave];
    this.pending.clear();
    this.used.clear();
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

  respawn() {
    this.low=false;
    this.pending.clear();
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

  signal(event,who=null,replyTo=null) {
    const g=this.game;
    if (g.state!=='playing' || g.rival.active || g._pendingClear ||
        this.used.has(event) || this.pending.has(event)) return;
    const cue=this.calls[event] ?? (who ? reactions[event]?.[who] :
      reactions[event] && this.choose(event));
    if (!cue || !this.ready(cue.who)) return;
    const [priority,age]=rules[event] ?? rules.contact;
    this.pending.set(event,{cue,priority,until:g.waveTimer+age,replyTo});
    this.prepare(cue);
  }

  // Comebacks follow the actual end of a transmission. A cancelled line
  // (skip, change of wave, rescue superseded by retreat) gets no answer.
  heard(cue) {
    const g=this.game;
    this.lastVoice=cue.who;
    if (g.state!=='playing') return;
    this.quietUntil=g.waveTimer+3.2;
    this.chatAt=g.waveTimer+(g.wave<=2 ? 12 : 9);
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
        (type==='phantom' && pattern!==(this.game.wave===13?'sidePincer':'sideSweep'))) return;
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

  relevant({cue,replyTo}) {
    const g=this.game, b=g.boss;
    if (!this.ready(cue.who) || (replyTo && !this.ready(replyTo))) return false;
    switch (cue.event) {
      case 'boss': case 'answer': return b?.alive && g._bossPhaseNum===1;
      case 'warn': return b?.alive && b.arsenal.plan && b.specialCd>=cue.duration;
      case 'vent': return b?.alive && b.arsenal.vent>=cue.duration;
      case 'open': return b?.alive && g._bossPhaseNum===2 && (b.headWeak??b.core).active;
      case 'last': return b?.alive && g._bossPhaseNum===3;
      case 'finish': return b?.alive && b.hp>0 && b.hp<=.20*b.maxHp;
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
    if (b?.alive) {
      if (b.arsenal.plan && b.specialCd>=this.calls.warn.duration) this.signal('warn');
      if (this.calls.vent && b.arsenal.vent>=this.calls.vent.duration) this.signal('vent');
      if (b.hp<=b.maxHp*.20) this.signal('finish');
    }
    if (!this.pending.size) return;
    const lesson=lessons[g.wave]?.[g.lessonIndex];
    let best;
    for (const [key,item] of this.pending) {
      if (now>item.until) { this.pending.delete(key);continue; }
      if (g.hud.radioBusy || (best && item.priority<=best.priority)) continue;
      const slot=item.cue.duration+RADIO_GAP+.3;
      if (lesson && now+slot>lesson.at) continue;
      if (item.priority<6 && key!=='cover' && (now<this.quietUntil || this.reserved(slot))) continue;
      if (this.relevant(item)) best=item;
    }
    if (!best) return;
    const cue=best.cue;
    this.pending.delete(cue.event);
    this.used.add(cue.event);
    if (!cue.wave) {
      this.previous[cue.event]=cue.who;
      this.cursor=(this.cursor+1)%g.wingmates.list.length;
    }
    g.hud.say(cue.who,cue.text,cue.duration+.15);
  }
}
