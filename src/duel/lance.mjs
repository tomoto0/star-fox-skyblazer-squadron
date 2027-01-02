import {Vector3,MathUtils} from 'three';
import {rollAngle,trace} from './flight.mjs';

// A gimballed dorsal mount. Only the charging stage can acquire a contact.
// Once committed, the gun follows a fixed line across the predicted pass.
const reach=455;
const timing=[
  {first:9.4,rest:16,warm:1.53,commit:.74,damage:7,lead:.15},
  {first:7.2,rest:13,warm:1.31,commit:.59,damage:10,lead:.21},
  {first:5.8,rest:10.8,warm:1.18,commit:.49,damage:13,lead:.26}
];

export class ThorneLance {
  constructor(level){
    this.spec=timing[level];
    this.next=this.spec.first;
    this.active=false;
    this.from=new Vector3();this.end=new Vector3();
    this.aim=new Vector3();this.across=new Vector3();
    this.ray=new Vector3();this.near=new Vector3();
    this.firing=false;this.committed=false;
    this.radius=2.65;this.duration=.54;
  }
  stop(t,delay){
    // Cutting a sweep short is not a cancelled wind-up. Once discharged,
    // even the last frame of an interrupted sweep owes the normal cooldown.
    this.next=t+(this.firing?Math.max(delay,this.spec.rest):delay);
    this.active=this.firing=this.committed=false;
  }
  tick(m){
    const {ace:e,pilot:p,map,time:t}=m;
    const {warm,commit,rest,damage,lead}=this.spec;
    if(t<m.ai.resetUntil||m.ai.order.holdFire){
      if(this.active)this.stop(t,3);
      return;
    }
    // Never start a second urgent warning on top of a collision course.
    if(!this.active&&(t<this.next||m.encounters?.incoming(p,map,2.6)||
      m.hazards?.threat?.(p)||m.hazards?.next-t<warm+this.duration&&m.hazards?.next>=t))return;
    const bank=e.bank+rollAngle(e);
    this.from.copy(e.pos).addScaledVector(e.up,1.62*Math.cos(bank)).addScaledVector(e.right,-1.62*Math.sin(bank));
    if(!this.active){
      const d=this.ray.subVectors(p.pos,e.pos).length();
      // A tail run has a hard time budget. Save the telegraph for an
      // approach that can finish rather than extending pursuit to fire.
      if(t+warm>m.ai.runUntil)return;
      // Never compete with a pending conventional attack or start behind cover.
      // At first wait for a clean pass. In long turning fights slew the
      // gimbal across the flank instead of waiting for a head-on merge.
      const delay=t-this.next;
      const minCos=delay<2?.28:delay<5?-.43:-1;
      if(!m.sight||d<(delay<2?52:34)||d>365||e.rollTime||e.lock>.3||m.ai.dropAt||m.ai.fuse||
        this.ray.dot(e.forward)<minCos*d||trace(map,e.pos,this.from)<=1||
        m.rounds.some(b=>b.live&&b.owner===e&&b.kind!=='laser'))return;
      this.active=true;this.resolved=false;this.ignition=t+warm;
      this.blocked=false;
      this.across.copy(e.right);
      m.fx('windup',e,this);
    }
    const elapsed=t-this.ignition;
    if(e.hp<=0||p.hp<=0||trace(map,e.pos,this.from)<=1||(!this.committed&&!m.sight)){
      this.stop(t,3);
      return;
    }
    if(!this.committed){
      this.aim.copy(p.pos).addScaledVector(p.vel,lead);
      this.committed=elapsed>=-commit;
    }
    this.power=Math.min(1,1+elapsed/warm);
    const s=MathUtils.clamp(elapsed/this.duration,0,1);
    // Project 455 m or to the nearest physical obstacle. Rendering, sparks
    // and hit detection all use this same clipped segment.
    this.ray.subVectors(this.aim,this.from).addScaledVector(this.across,17*(2*s-1)).normalize();
    this.end.copy(this.from).addScaledVector(this.ray,reach);
    const wall=trace(map,this.from,this.end,.32);
    const span=Math.min(1,wall)*reach;
    this.end.copy(this.from).addScaledVector(this.ray,span);
    if(elapsed<0)return;
    if(!this.firing){
      this.firing=true;
      e.shots++;
      m.fx('discharge',e,this);
    }
    if(wall<=1&&!this.blocked)m.fx('scorch',e,this);
    this.blocked=wall<=1;
    if(!this.resolved){
      const d=this.near.subVectors(p.pos,this.from).dot(this.ray);
      this.near.copy(this.from).addScaledVector(this.ray,MathUtils.clamp(d,0,span));
      const r=this.radius+3.55*(p.build.shotRadiusMul||1);
      if(d>0&&this.near.distanceToSquared(p.pos)<=r*r&&trace(map,this.near,p.pos)>1){
        this.resolved=true;
        if(p.rollTime>0)m.fx('reflect',p,this);
        else{
          e.hits++;
          m.hurt(p,damage,'hit');
          m.fx('strike',p,{pos:this.near,kind:'lance'});
        }
      }
    }
    if(elapsed+1e-7>=this.duration){
      e.fireCd=Math.max(e.fireCd,.64);
      this.stop(t,rest);
    }
  }
}
