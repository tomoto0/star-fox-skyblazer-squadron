import {ThorneLance} from './lance.mjs';
import {Vector3} from 'three';
import {DEFLECTION} from '../game/deflection.mjs';
import {aircraft,cross,fly,PILOT_MAX_SPEED,trace} from './flight.mjs';
import {Ace} from './ace.mjs';
import {Encounters} from './formations.mjs';
import {DuelHazards} from './encounters.mjs';

const target=new Vector3(),delta=new Vector3(),rel=new Vector3(),aim=new Vector3();
const clipped=new Vector3();
const blank=()=>{};
const round=()=>({live:false,pos:new Vector3(),prev:new Vector3(),vel:new Vector3()});
const other=(game,s)=>s===game.pilot?game.ace:game.pilot;
const fraction=s=>s.hp/s.build.maxHp;

// Lead Thorne once at contact. Solve |offset + velocity*t| = speed*t
// for straight flight; changing course afterwards can dodge the return.
function aimCounter(b){
  const {pos,vel}=b.owner;
  const speed=Math.max(DEFLECTION.minSpeed,b.vel.length()*DEFLECTION.speedMul);
  aim.subVectors(pos,b.pos);
  const a=speed*speed-vel.lengthSq(),dot=aim.dot(vel);
  if(a>0){
    const t=(dot+Math.sqrt(dot*dot+a*aim.lengthSq()))/a;
    aim.addScaledVector(vel,t);
  }
  if(!aim.lengthSq())aim.copy(b.owner.forward).negate();
  b.vel.copy(aim).setLength(speed);
}

// Fixed world coordinates throughout. No rail scroll, checkpoint, campaign
// damage modifiers, item rewards or global leaderboard in this simulation.
export class DuelMatch {
  constructor(map,ship='skyblazer',level=1,fx=blank){
    this.map=map;this.fx=fx;
    this.pilot=aircraft(ship,1,map);
    this.pilot.deflectTime=0;
    this.ace=aircraft('skyblazer',-1,map);
    this.ai=new Ace(map,level);
    this.lance=new ThorneLance(level);
    this.hazards=new DuelHazards(map);
    this.encounters=new Encounters(map);
    this.rounds=Array.from({length:56},round);
    this.time=0;this.left=180;this.extra=false;this.result=null;
    this.sight=true;
  }
  hurt(s,amount,kind){
    s.hp=Math.max(0,s.hp-amount);s.flash=.38;
    this.fx(kind,s,amount);
  }
  launch(s,kind){
    const b=this.rounds.find(b=>!b.live);
    if(!b)return;
    const e=other(this,s);
    const laser=kind==='laser',rocket=kind==='rocket',mine=kind==='mine';
    b.live=true;b.owner=s;b.kind=kind;b.reflected=false;b.jammed=false;
    b.life=laser?.7:rocket?2.5:mine?4:2.1;
    b.damage=laser?1.65*s.build.laserDmgMul:rocket?12*s.build.chargeDmgMul:mine?16:22;
    b.pos.copy(s.pos).addScaledVector(s.forward,mine?-5:5);
    if(laser)b.pos.addScaledVector(s.right,s.shots%2?2.82:-2.82);
    b.prev.copy(b.pos);
    b.vel.copy(s.forward);
    if(laser && this.sight){
      const d=e.pos.distanceTo(b.pos);
      aim.copy(e.pos).addScaledVector(e.vel,d/520).sub(b.pos).normalize();
      const angle=b.vel.angleTo(aim);
      const cone=s===this.pilot?.143:[.064,.108,.143][this.ai.level];
      if(angle<cone)b.vel.lerp(aim,1-.052*angle/cone).normalize();
    }
    let speed=laser?520:rocket?284:mine?7:145;
    if(kind==='bomb'&&s===this.pilot){
      // Keep the old ~8 units/s lead even when fired on the first boost frame.
      const forward=s.drive>0?PILOT_MAX_SPEED:s.vel.dot(s.forward);
      speed=Math.max(speed,forward+8);
    }
    b.vel.multiplyScalar(speed);
    // The muzzle can protrude through an obstacle at point-blank range.
    if(trace(this.map,s.pos,b.pos)<=1){b.live=false;return;}
    s.shots++;
    this.fx('fire',s,b);
  }
  weapons(s,e,input,dt){
    const d=delta.subVectors(e.pos,s.pos).length();
    const f=s.forward.dot(delta.normalize());
    if(this.sight&&d<364&&f>.8&&e.forward.dot(delta)>.707)s.tail+=dt;
    // Breaking off cancels even a full lock; releasing it normally fires.
    if(s===this.ace&&(input.holdFire||!this.sight)){s.lock=0;return;}
    if(input.shoot&&!s.fireCd){
      this.launch(s,'laser');
      s.fireCd=.13/s.build.fireRateMul;
    }
    const eligible=this.sight&&f>.924&&d<455&&!s.missileCd;
    if(!eligible)s.lock=0;
    else if(input.lock){
      const previous=s.lock;
      s.lock=Math.min(1,s.lock+dt*1.64*s.build.chargeSpeedMul);
      if(previous<1&&s.lock===1)this.fx('lock',s);
    }else{
      if(s.lock===1){
        this.launch(s,'rocket');
        s.missileCd=5.6;
      }
      s.lock=0;
    }
    if(input.mine&&s===this.ace&&s.bomb){
      s.bomb=0;
      this.launch(s,'mine');
    }else if(input.bomb){
      const active=this.rounds.find(b=>b.live&&b.kind==='bomb'&&b.owner===s);
      if(active)this.blast(active);
      else if(s.bomb){s.bomb=0;this.launch(s,'bomb');}
    }
  }
  blast(b){
    const e=other(this,b.owner);
    b.live=false;
    const d=b.pos.distanceTo(e.pos),range=b.kind==='mine'?31:61;
    if(d<range&&trace(this.map,b.pos,e.pos)>1){
      b.owner.hits++;
      this.hurt(e,Math.round(b.damage*(1-.65*d/range)),'hit');
    }
    this.fx('blast',b.owner,b);
  }
  reflect(b,s){
    if(s===this.pilot){
      aimCounter(b);
      b.life=DEFLECTION.life;
      b.damage=DEFLECTION.damage*s.build.reflectDmgMul;
      if(b.kind==='rocket')b.jammed=true;
      s.deflectTime=.45;
    }else{
      // Thorne still redirects lasers at their original strength and speed.
      b.vel.subVectors(b.owner.pos,b.pos).normalize().multiplyScalar(520);
    }
    b.owner=s;b.reflected=true;s.shots++;
    this.fx('reflect',s,b);
  }
  moveRound(b,dt){
    const targetShip=other(this,b.owner);
    const rocket=b.kind==='rocket',laser=b.kind==='laser';
    // A final partial tick must not extend the shot's range. Shorten both
    // sweeps equally, leaving bomb and mine fuses on their original clock.
    if((laser||rocket)&&b.life<=0){b.live=false;return;}
    const travel=laser||rocket?Math.min(dt,b.life):dt;
    const end=travel<dt?clipped.lerpVectors(targetShip.prev,targetShip.pos,travel/dt):targetShip.pos;
    // Jamming breaks the lock, not the physical contact with a roll shield.
    const seeking=rocket&&!b.reflected&&!b.jammed;
    if(seeking && targetShip.rollTime>.33 && b.pos.distanceToSquared(end)<126**2)b.jammed=true;
    else if(seeking && trace(this.map,b.pos,end)>1){
      target.subVectors(end,b.pos).normalize();
      aim.copy(b.vel).normalize();
      const angle=aim.angleTo(target);
      // Limit angular velocity independent of speed or frame rate.
      if(angle>travel*2.65){
        rel.crossVectors(aim,target);
        if(rel.lengthSq()>.0000001)b.vel.applyAxisAngle(rel.normalize(),travel*2.65);
      }else b.vel.copy(target).multiplyScalar(284);
    }
    // Preserve the forward lead if the pilot boosts *after* release.
    if(b.kind==='bomb'&&b.owner===this.pilot){
      const minimum=b.owner.vel.dot(b.owner.forward)+8;
      if(b.vel.lengthSq()<minimum*minimum)b.vel.setLength(minimum);
    }
    b.prev.copy(b.pos);b.pos.addScaledVector(b.vel,travel);b.life-=travel;
    const wall=trace(this.map,b.prev,b.pos,laser?.12:.45);
    // A dropped charge coasts forward. No contact damage during its
    // visible arming phase, and cover shields both fuse and explosion.
    if(b.kind==='mine'){
      if(wall<=1){
        b.pos.lerpVectors(b.prev,b.pos,wall);
        b.live=false;this.fx('rock',b.owner,b);
      }else if(b.life<=3.2 && b.pos.distanceToSquared(targetShip.pos)<23**2 &&
          trace(this.map,b.pos,targetShip.pos)>1)this.blast(b);
      else if(b.life<=0)b.live=false;
      return;
    }
    const pilot=targetShip===this.pilot;
    const reflect=!b.reflected&&targetShip.rollTime>0&&(laser||(pilot&&rocket));
    const radius=reflect?(pilot?DEFLECTION.radius:10)*targetShip.build.reflectRadMul:
      (rocket?6.7:5.75)*(targetShip.build.shotRadiusMul||1);
    // Relative sweep avoids skipping a target crossing the path of a fast bolt.
    rel.subVectors(b.prev,targetShip.prev).multiplyScalar(1/radius);
    delta.subVectors(b.pos,end).multiplyScalar(1/radius).sub(rel);
    let hit=cross(rel.x,rel.y,rel.z,delta.x,delta.y,delta.z);
    // Near cover the expanded hit sphere may protrude through a wall.
    // Require a clear path from the contact to the actual hull.
    if(hit<=1&&hit<wall){
      target.lerpVectors(targetShip.prev,end,hit);
      aim.lerpVectors(b.prev,b.pos,hit);
      if(trace(this.map,aim,target)<=1)hit=Infinity;
    }
    if(wall<=1 && wall<=hit){
      b.pos.lerpVectors(b.prev,b.pos,Math.max(0,wall-.012));b.live=false;
      if(b.kind==='bomb')this.blast(b);
      else this.fx('rock',b.owner,b);
    }else if(hit<=1){
      b.pos.lerpVectors(b.prev,b.pos,hit);
      if(reflect)this.reflect(b,targetShip);
      else if(b.kind==='bomb')this.blast(b);
      else{
        b.live=false;b.owner.hits++;
        this.hurt(targetShip,b.damage,'hit');
        this.fx('strike',targetShip,b);
      }
    }else if(b.kind==='bomb'&&(b.life<=0 || (b.owner===this.ace&&b.pos.distanceToSquared(targetShip.pos)<41**2)))this.blast(b);
    else if(b.life<=0)b.live=false;
  }
  // Take turns on one airspace clock: first learn the two marked crossings,
  // then mix in the banking flocks and the three-lane showers. A delayed
  // route must never catch up by spawning on top of another approach.
  traffic(){
    const h=this.hazards,f=this.encounters,t=this.time;
    if(!h.sky)return;
    if(h.active){h.tick(this);return;}
    h.time=t;
    if(f.active){f.tick(this);return;}
    if(t<h.next-1e-8||this.lance.active)return;
    if(h.serial>=2 && f.serial<h.serial){
      f.schedule(this);
      h.next=f.next;
    }else h.announce(this);
  }
  step(dt,input){
    if(this.result)return;
    const p=this.pilot,e=this.ace;
    const hp=p.hp,enemyHp=e.hp;
    p.deflectTime=Math.max(0,p.deflectTime-dt);
    this.time+=dt;this.left=Math.max(0,this.left-dt);
    const cmd=this.ai.command(this,e,p);
    fly(p,input,dt,this);fly(e,cmd,dt,this);
    this.sight=trace(this.map,p.pos,e.pos)>1;
    if(this.sight&&p.pos.distanceToSquared(e.pos)<8**2){
      for(const s of [p,e])if(!s.damageCd){s.damageCd=.85;this.hurt(s,10,'impact');}
    }
    this.weapons(p,e,input,dt);
    if(cmd.holdFire&&this.lance.active)this.lance.stop(this.time,3);
    if(!cmd.holdFire)this.lance.tick(this);
    if(this.lance.active||this.time<this.ai.resetUntil){
      e.lock=0;
      this.ai.dropAt=this.ai.fuse=this.ai.burstEnd=0;
    }else this.weapons(e,p,cmd,dt);
    for(const b of this.rounds)if(b.live)this.moveRound(b,dt);
    this.traffic();
    if(p.hp<=0||e.hp<=0)this.result=p.hp===e.hp?'DRAW':p.hp<=0?'DEFEAT':'VICTORY';
    else if(this.extra && (p.hp<hp||e.hp<enemyHp))this.result=p.hp<hp&&e.hp<enemyHp?'DRAW':p.hp<hp?'DEFEAT':'VICTORY';
    else if(this.left<1e-7){
      const gap=fraction(p)-fraction(e);
      if(Math.abs(gap)>.000001)this.result=gap>0?'VICTORY':'DEFEAT';
      else if(this.extra)this.result='DRAW';
      else {this.extra=true;this.left=30;this.fx('extra',p);}
    }
    if(this.result){
      this.lance.stop(this.time,0);
      this.hazards.stop();
      this.encounters.active=false;
      this.fx('end',this.result==='VICTORY'?e:p);
    }
  }
  advance(dt,input){
    // Button edges apply once per display frame even when substepping.
    const n=Math.max(1,Math.ceil(dt*90));
    for(let j=0;j<n&&!this.result;j++){
      this.step(dt/n,input);
      if(j===0&&(input.roll||input.bomb))input={...input,roll:0,bomb:false};
    }
  }
}
