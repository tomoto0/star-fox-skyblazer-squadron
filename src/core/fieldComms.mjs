import { fieldCalls, routeCalls, radio } from './radio.mjs';
import { routeAt } from '../world/route.mjs';
import { CRUISE, PLAYER_Z } from '../game/drive.mjs';

const concern = new Set(['critical','red','close','rolllow','pilot']);
// A reply is eligible only on the next transmission, while the setup is fresh.
const replies = {
  'vega-field-banter-3':'patch', 'nova-field-banter-3':'coffee', 'kit-field-banter-3':'rattle',
};
const flexible = new Set(['streak','reflect','drift','clean']);

// Read the same local line as the pilots, including a moving tunnel mouth.
// Either choice at a fork is legitimate, even at the outside of a bend.
function farFromRoute(g, line) {
  const p=g.player;
  if (!p || Math.abs(p.x)<90 || p.rolling || g.boss || g.hazards?.imminent) return false;
  if (g.terrain.passChunkAt?.(PLAYER_Z,90)?.userData.pass) return false;
  const gate=g.terrain.wingLine?.(PLAYER_Z,line);
  if (gate) return Math.abs(p.x-gate.x)>Math.max(94, (gate.w??0)+48);
  const {center,halfWidth}=routeAt(g,PLAYER_Z);
  return Math.abs(p.x-center)>halfWidth+40;
}

// Only describe a target the player can actually see. A lock wins over a
// nearer ship. Never describe the hull of a second ship as the locked one.
function targetStatus(g) {
  const lock=g._chargeLock?.ref;
  let status, best=Infinity;
  for (const e of g.enemies.list) {
    if (!e.alive || e.dying || e.screened || !e.mesh?.visible || e.marker?.g?.visible===false ||
        !(e.hp>0) || !(e.maxHp>0) || (lock && e!==lock)) continue;
    const {x,y,z}=e.mesh.position, depth=PLAYER_Z-z;
    if (depth<28 || depth>300 || y<0) continue;
    const offset=Math.hypot(x-g.player.x, y-g.player.y);
    if (offset>14+depth*(lock ? .68 : .32)) continue;
    const score=offset+depth*.12;
    if (score>=best) continue;
    best=score;
    const ratio=e.hp/e.maxHp;
    status=ratio<1/3 ? 'hurt' : e.tier==='heavy' && ratio>=.75 ? 'heavy' : null;
  }
  return status;
}

function nearFinish(g) {
  const b=g.boss;
  return b ? b.alive && b.hp>0 && b.hp<=.20*b.maxHp :
    !g.waveSpec.boss && g.waveTimer>=g.waveSpec.length-9;
}

function splitAhead(g) {
  const chunk=g.terrain.passChunkAt?.(PLAYER_Z,150);
  const pass=chunk?.userData.pass;
  if (!pass || pass.crossed) return false;
  const distance=PLAYER_Z-chunk.position.z-pass.z;
  return distance<=295 && distance>CRUISE*(g.player.speedFactor||1)*2.6;
}

// This layer can replace ONE already admitted transmission. It has no
// access to the queue, no timers that emit speech and no admission rolls.
export class FieldComms {
  constructor(game, random=Math.random) {
    this.game=game;
    this.random=random;
    this.line={};
    this.recent=[];
  }

  begin() {
    this.strayedAt=null;
    this.calledBack=false;
    this.lastConcern=this.lastRecall=-Infinity;
    this.reply=null;
    if (this.game.wave===1) this.recent.length=0;
  }

  observe() {
    const g=this.game;
    if (!farFromRoute(g,this.line)) {
      this.strayedAt=null;
      this.calledBack=false;
    } else this.strayedAt??=g.waveTimer;
  }

  heard(cue) {
    this.reply=replies[cue.id];
    this.heardAt=this.game.waveTimer;
    if (!cue.id) return;
    if (concern.has(cue.event)) this.lastConcern=this.game.waveTimer;
    if (cue.event==='lost' || cue.event==='rolllost') {
      this.calledBack=this.strayedAt!==null;
      this.lastRecall=this.game.waveTimer;
    }
    if (cue.event==='back') this.lastRecall=-Infinity;
    this.recent.push(cue.id);
    if (this.recent.length>12) this.recent.shift();
  }

  pick(pool) {
    const fresh=pool.filter(c=>!this.recent.includes(c.id));
    if (fresh.length===1) return fresh[0];
    if (fresh.length) return fresh[Math.floor(this.random()*fresh.length)];
    // If every take was heard, use the least recent one.
    return pool.reduce((a,b)=>this.recent.lastIndexOf(a.id)<this.recent.lastIndexOf(b.id) ? a : b);
  }

  briefing(base) {
    return this.pick([base,routeCalls[this.game.wave]]);
  }

  health() {
    const g=this.game;
    if (nearFinish(g)) return 'close';
    return g.hp<=g.maxHp*.15 ? 'red' : 'critical';
  }

  needsRecall() {
    const g=this.game;
    return this.strayedAt!==null && !this.calledBack && g.waveTimer-this.strayedAt>=4 &&
      g.waveTimer-this.lastRecall>=24 && farFromRoute(g,this.line);
  }

  // The first hit can be queued behind a briefing. Check the pilot's
  // current position and shield only once the channel actually opens.
  roll(base) {
    if (this.game.hp<=this.game.maxHp*.30) return this.pick(fieldCalls.rolllow.KIT);
    if (this.needsRecall()) return this.pick(fieldCalls.rolllost.KIT);
    return this.pick([base,...fieldCalls.roll.KIT]);
  }

  context(who) {
    const g=this.game, now=g.waveTimer;
    const line=topic=>{
      const pool=fieldCalls[topic][who];
      // A long boss phase or a succession of heavies should not produce
      // the very same remark on every available slot.
      if (pool.length===1 && this.recent.slice(-6).includes(pool[0].id)) return null;
      return this.pick(pool);
    };
    if (g.hp<=g.maxHp*.30) {
      if (g.hp>0 && now-this.lastConcern>=14) return line(this.health()) ?? line('critical');
      return null;
    }
    if (g.hazards?.imminent) return null;
    if (this.needsRecall()) return line('lost');
    const b=g.boss;
    if (b) {
      if (!b.alive || b.offscreen || b.arsenal.plan || b.hp<=0) return null;
      if (b.hp<.20*b.maxHp) return line('finish');
      if (b.hp<.50*b.maxHp && b.hp>.20*b.maxHp) return line('half');
      return null;
    }
    if (splitAhead(g)) return line('fork');
    const status=targetStatus(g);
    return status ? line(status) : null;
  }

  // The ordinary chatter caller has already picked an available speaker.
  chatter(category,who,original) {
    const g=this.game;
    const base=radio.get(original);
    if (category==='rejoin') {
      if (g.hp>0 && g.hp<=g.maxHp*.30 && g.waveTimer-this.lastConcern>10)
        return this.pick(fieldCalls.pilot[who]);
      if (g.hp>g.maxHp*.30 && this.needsRecall()) return this.pick(fieldCalls.lost[who]);
      return base;
    }
    const situational=this.context(who);
    if (situational) return situational;
    if (!g.boss && !g.hazards?.imminent && g.hp>g.maxHp*.30 &&
        g.waveTimer-this.lastRecall<24 && Math.abs(g.player.x)<60)
      return this.pick(fieldCalls.back[who]);
    const calm=!g.boss && !g.hazards?.imminent && g.hp>g.maxHp*.55 &&
      !g.wingmates.list.some(p=>p.danger>0 || p.hidden>0) &&
      !g.terrain.courseAt(PLAYER_Z,110) &&
      !g.enemies.list.some(e=>e.alive && !e.dying && !e.screened && e.mesh?.visible &&
        e.hp>0 && e.mesh.position.z> -175 && e.mesh.position.z<PLAYER_Z);
    if (!calm) return base;
    const reply=fieldCalls[this.reply]?.[who];
    if (reply && g.waveTimer-this.heardAt<=24) return this.pick(reply);
    if (category==='ambient' || this.random()<.25)
      return this.pick([base,...fieldCalls.banter[who]]);
    return base;
  }

  reaction(base,ready) {
    const g=this.game, {who,event}=base;
    if (event==='critical') {
      const topic=this.health();
      if (topic!=='critical') return this.pick(fieldCalls[topic][who]);
    }
    if (flexible.has(event)) {
      const context=this.context(who);
      if (context && (event!=='drift' || context.event==='lost')) return context;
    }
    if (event==='clean' && g.wave<=2) return this.pick([base,routeCalls[g.wave]]);
    if (event==='swarm') {
      return this.pick([base,...Object.values(fieldCalls.crowd).flat().filter(c=>ready(c.who))]);
    }
    if (event==='finish' && g.boss.hp>=.20*g.boss.maxHp) return base;
    const extra=fieldCalls[event]?.[who];
    return extra ? this.pick([base,...extra]) : base;
  }
}
