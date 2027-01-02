import {ThorneLance} from './lance.mjs';
import {Vector3} from 'three';
import {aircraft,cross,fly,trace} from './flight.mjs';
import {CRUISE} from '../game/drive.mjs';
import {Encounters} from './encounters.mjs';
import {Ace} from './ace.mjs';

const target=new Vector3(),delta=new Vector3(),rel=new Vector3(),aim=new Vector3();
const blank=()=>{};
const round=()=>({live:false,pos:new Vector3(),prev:new Vector3(),vel:new Vector3()});
const other=(game,s)=>s===game.pilot?game.ace:game.pilot;
const fraction=s=>s.hp/s.build.maxHp;

// Fixed world coordinates throughout. No rail scroll, checkpoint, campaign
// damage modifiers, item rewards or global leaderboard in this simulation.
export class DuelMatch {
  constructor(map,ship='skyblazer',level=1,fx=blank){
    this.map=map;this.fx=fx;
    this.pilot=aircraft(ship,1,map);
    this.ace=aircraft('skyblazer',-1,map);
    this.ai=new Ace(map,level);
    this.encounters=new Encounters(map);
    this.lance=new ThorneLance(level);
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
    b.vel.multiplyScalar(laser?520:rocket?284:mine?7:145);
    // The muzzle can protrude through an obstacle at point-blank range.
    if(trace(this.map,s.pos,b.pos)<=1){b.live=false;return;}
    s.shots++;
    this.fx('fire',s,b);
  }
  weapons(s,e,input,dt){
    const d=delta.subVectors(e.pos,s.pos).length();
    const f=s.forward.dot(delta.normalize());
    if(this.sight&&d<364&&f>.8&&e.forward.dot(delta)>.707)s.tail+=dt;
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
  moveRound(b,dt){
    const targetShip=other(this,b.owner);
    const rocket=b.kind==='rocket',laser=b.kind==='laser';
    // A timely barrel roll can spoil the seeker on final approach.
    // The rocket still travels along its last heading and can hit.
    if(rocket && !b.jammed && targetShip.rollTime>.33 &&
        b.pos.distanceToSquared(targetShip.pos)<126**2)b.jammed=true;
    if(rocket && !b.jammed && trace(this.map,b.pos,targetShip.pos)>1){
      target.subVectors(targetShip.pos,b.pos).normalize();
      aim.copy(b.vel).normalize();
      const angle=aim.angleTo(target);
      // Limit angular velocity independent of speed or frame rate.
      if(angle>dt*2.65){
        rel.crossVectors(aim,target);
        if(rel.lengthSq()>.0000001)b.vel.applyAxisAngle(rel.normalize(),dt*2.65);
      }else b.vel.copy(target).multiplyScalar(284);
    }
    // The pilot can reach 161 m/s even after launching a 145 m/s bomb.
    // Increase thrust along its original bearing, never home or pull it back.
    if(b.kind==='bomb' && b.owner===this.pilot){
      const minimum=CRUISE*(b.owner.speedFactor+.6);
      if(b.vel.lengthSq()<minimum*minimum)b.vel.setLength(minimum);
    }
    b.prev.copy(b.pos);b.pos.addScaledVector(b.vel,dt);b.life-=dt;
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
    const reflect=laser&&!b.reflected&&targetShip.rollTime>0;
    const radius=reflect?10*targetShip.build.reflectRadMul:(rocket?6.7:5.75)*(targetShip.build.shotRadiusMul||1);
    // Relative sweep avoids skipping a target crossing the path of a fast bolt.
    rel.subVectors(b.prev,targetShip.prev).multiplyScalar(1/radius);
    delta.subVectors(b.pos,targetShip.pos).multiplyScalar(1/radius).sub(rel);
    let hit=cross(rel.x,rel.y,rel.z,delta.x,delta.y,delta.z);
    // Near cover the expanded hit sphere may protrude through a wall.
    // Require a clear path from the contact to the actual hull.
    if(hit<=1&&hit<wall){
      target.lerpVectors(targetShip.prev,targetShip.pos,hit);
      aim.lerpVectors(b.prev,b.pos,hit);
      if(trace(this.map,aim,target)<=1)hit=Infinity;
    }
    if(wall<=1 && wall<=hit){
      b.pos.lerpVectors(b.prev,b.pos,Math.max(0,wall-.012));b.live=false;
      if(b.kind==='bomb')this.blast(b);
      else this.fx('rock',b.owner,b);
    }else if(hit<=1){
      b.pos.lerpVectors(b.prev,b.pos,hit);
      if(reflect){
        b.vel.subVectors(b.owner.pos,b.pos).normalize().multiplyScalar(520);
        b.owner=targetShip;b.reflected=true;b.owner.shots++;
        this.fx('reflect',targetShip,b);
      }else if(b.kind==='bomb')this.blast(b);
      else{
        b.live=false;b.owner.hits++;
        this.hurt(targetShip,b.damage,'hit');
        this.fx('strike',targetShip,b);
      }
    }else if(b.kind==='bomb'&&(b.life<=0 || (b.owner===this.ace&&b.pos.distanceToSquared(targetShip.pos)<41**2)))this.blast(b);
    else if(b.life<=0)b.live=false;
  }
  step(dt,input){
    if(this.result)return;
    const p=this.pilot,e=this.ace;
    const hp=p.hp,enemyHp=e.hp;
    this.time+=dt;this.left=Math.max(0,this.left-dt);
    const cmd=this.ai.command(this,e,p);
    fly(p,input,dt,this);fly(e,cmd,dt,this);
    this.sight=trace(this.map,p.pos,e.pos)>1;
    if(this.sight&&p.pos.distanceToSquared(e.pos)<8**2){
      for(const s of [p,e])if(!s.damageCd){s.damageCd=.85;this.hurt(s,10,'impact');}
    }
    this.encounters.tick(this);
    this.weapons(p,e,input,dt);
    this.lance.tick(this);
    if(this.lance.active||this.time<this.ai.resetUntil){
      e.lock=0;
      this.ai.dropAt=this.ai.fuse=this.ai.burstEnd=0;
    }else this.weapons(e,p,cmd,dt);
    for(const b of this.rounds)if(b.live)this.moveRound(b,dt);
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
