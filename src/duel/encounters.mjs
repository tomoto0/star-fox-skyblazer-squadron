import {Euler,Matrix4,Quaternion,Vector3} from 'three';
import {trace} from './flight.mjs';
import {animalProbes,poseProbes} from '../world/wildlife.mjs';
import {crossesSphere} from '../world/migration.mjs';

const routes={
  atoll:{kind:'Crestwing',name:'CRESTWING',scale:12.5,speed:61,beat:3.8,climb:-6},
  cascade:{kind:'Crestwing',name:'CRESTWING',scale:10,speed:76,beat:4.7,climb:-6},
  ember:{kind:'Caldera',name:'LAVA WYRM',scale:17,speed:62,beat:5.4,climb:18},
  drift:{kind:'Crestwing',name:'STARWING',scale:15,speed:69,beat:2.8,climb:21}
};
const up=new Vector3(0,1,0),right=new Vector3(),forward=new Vector3(),turn=new Vector3();
const a=new Vector3(),b=new Vector3(),rel=new Vector3(),speed=new Vector3(),angles=new Euler();
const lane=()=>({pos:new Vector3(),prev:new Vector3(),center:new Vector3(),
  tangent:new Vector3(),vel:new Vector3(),live:false});

// Time is relative to the crossing. Commit the entire parabola on the
// warning tick so that a turn, climb, boost or brake can beat it.
function point(o,t,p){
  p.copy(o.center).addScaledVector(o.tangent,t);
  p.y+=o.bend*t*t;
  return p;
}
function clear(map,o,pad){
  point(o,-o.eta,a);
  for(let i=1;i<=12;i++){
    point(o,-o.eta+(o.eta+o.exit)*i/12,b);
    if(trace(map,a,b,pad)<=1)return false;
    a.copy(b);
  }
  return true;
}
// Keep both aircraft clear of the entry path, including the one that
// did not seed this pass. Do not drop a hazard on a pilot already there.
function clearEntry(ship,o,r){
  const p=ship.pos;
  point(o,-o.eta,a);
  point(o,.95-o.eta,b);
  speed.copy(p).addScaledVector(ship.vel,.95);
  return !crossesSphere(a,b,p.x,p.y,p.z,speed.x,speed.y,speed.z,r+11);
}
function contact(s,from,to,r){
  for(let wing=-1;wing<=1;wing++){
    a.copy(s.prev).addScaledVector(s.oldSpan,wing);
    b.copy(s.pos).addScaledVector(s.span,wing);
    if(crossesSphere(from,to,a.x,a.y,a.z,b.x,b.y,b.z,r+(wing?1.15:3.2)))return true;
  }
  return false;
}

export class Encounters {
  constructor(map){
    this.route=routes[map.id];
    this.next=this.route?3.65:Infinity;
    this.serial=0;this.active=false;
    this.beast=map.id!=='ember'&&map.id!=='drift';
    this.lanes=[lane(),lane(),lane()];
    this.rotation=new Quaternion();this.matrix=new Matrix4();
    this.size=new Vector3().setScalar(this.route?.scale||1);
    this.probes=this.route?animalProbes(this.route.kind):[];
  }

  schedule(m){
    const {map,time:t}=m;
    const n=this.serial,beast=this.beast,side=(n%4<2?1:-1)*(map.id==='cascade'?-1:1);
    const ship=n%4<2?m.pilot:m.ace;
    this.next=t+.6;
    if(ship.warning||m.lance.active||ship.damageCd>0)return;
    const eta=beast?2.32:1.96;
    // Integrate the observed bank once. Never read future inputs or
    // reposition a crossing after it has appeared on either radar.
    turn.copy(ship.right).multiplyScalar(ship.turn).addScaledVector(ship.up,ship.lift);
    const angle=Math.min(1.9,turn.length()*eta);
    const center=this.lanes[0].center.copy(ship.pos);
    if(angle>.001){
      const arc=ship.vel.length()*eta/angle;
      center.addScaledVector(ship.forward,arc*Math.sin(angle))
        .addScaledVector(turn.normalize(),arc*(1-Math.cos(angle)));
    }else center.addScaledVector(ship.vel,eta);
    right.crossVectors(ship.forward,up);
    if(right.lengthSq()<.001)right.copy(ship.right);
    right.normalize().multiplyScalar(side);
    forward.copy(ship.forward).setY(0).normalize();
    if((map.base!=='space'&&center.y<22)||trace(map,ship.pos,center,10)<=1)return;
    // A tunnel roof is shelter even when the bore itself is clear.
    for(const r of map.ridges){
      if(!r.axis)continue;
      const across=r.axis==='x'?'z':'x';
      if(Math.abs(center[r.axis]-r[r.axis])<r.halfLength+25&&
         Math.abs(center[across]-r[across])<r.shoulder&&center.y<r.height+22)return;
    }
    for(let i=0;i<3;i++){
      const o=this.lanes[i];
      o.live=false;
      if(beast&&i)continue;
      const j=i===1?-1:i===2?1:0;
      o.eta=eta+j*.27;
      o.center.copy(center).addScaledVector(right,j*24).addScaledVector(forward,j*13);
      o.tangent.copy(right).multiplyScalar(beast?this.route.speed:16+j*9)
        .addScaledVector(forward,beast?-43:-78+j*8);
      o.tangent.y=beast?this.route.climb:map.base==='space'?-65:-78;
      o.bend=beast?14:map.base==='space'?0:-12;
      o.radius=beast?this.size.x*.44:i?4.4:5.8;
      o.exit=beast?2.25:0;
      // Protect the entire beating wingspan or the length of the dragon.
      // Fragments may strike the surface after the promised crossing.
      const pad=beast?this.size.x*2.7:o.radius;
      if(!clearEntry(m.pilot,o,pad)||!clearEntry(m.ace,o,pad)||!clear(map,o,pad)){
        if(!i)return;
        continue;
      }
      o.live=true;
      point(o,-o.eta,o.pos);
      o.vel.copy(o.tangent);o.vel.y-=2*o.bend*o.eta;
    }
    this.serial++;this.side=side;this.start=t;this.active=true;this.struck=0;
    this.next=t+8.8+(n*7%5)*.74;
    this.pose(0,true);
    m.fx(beast?'flyover':'shower',ship,this.lanes[0]);
  }

  pose(age,fresh){
    if(!this.beast)return;
    const o=this.lanes[0],v=o.vel;
    const pitch=-Math.atan2(v.y,Math.hypot(v.x,v.z));
    const bank=.44*this.side*Math.sin(age*1.77+.5);
    this.rotation.setFromEuler(angles.set(pitch,Math.atan2(v.x,v.z),bank,'YXZ'));
    this.matrix.compose(o.pos,this.rotation,this.size);
    const phase=age*this.route.beat+this.side;
    this.sin=Math.sin(phase);this.cos=Math.cos(phase);
    poseProbes(this.probes,this.matrix,this.sin,this.cos,fresh);
  }

  strike(m,s,o){
    const bit=s.side>0?1:2;
    if(s.damageCd||(this.struck&bit))return;
    if(this.beast){
      if(s.pos.distanceToSquared(o.pos)>60**2)return;
      let hit=false;
      for(const v of this.probes){
        if(contact(s,v.old,v.now,v.r*this.size.x)){hit=true;break;}
      }
      if(!hit)return;
    }else if(!contact(s,o.prev,o.pos,o.radius))return;
    if(trace(m.map,s.pos,o.pos)<=1)return;
    this.struck|=bit;s.damageCd=.85;
    m.fx('contact',s,o);
    m.hurt(s,this.beast?7:9,'impact');
  }

  tick(m){
    if(!this.active){
      if(m.time>=this.next)this.schedule(m);
      return;
    }
    const age=m.time-this.start;
    let live=false;
    for(const o of this.lanes){
      if(!o.live)continue;
      const u=age-o.eta;
      if(u>2.25){o.live=false;continue;}
      o.prev.copy(o.pos);
      point(o,u,o.pos);
      o.vel.copy(o.tangent);o.vel.y+=2*o.bend*u;
      if(!this.beast){
        const hit=trace(m.map,o.prev,o.pos,o.radius);
        if(hit<=1){
          o.pos.lerpVectors(o.prev,o.pos,hit);
          o.live=false;m.fx('airburst',m.pilot,o);
        }
      }else this.pose(age,false);
      this.strike(m,m.pilot,o);this.strike(m,m.ace,o);
      live||=o.live;
    }
    if(!live){this.active=false;this.beast=!this.beast;}
  }

  // A short extrapolation from visible movement, shared by the HUD and
  // Thorne's delayed decision loop. Radar never exposes a hidden opponent.
  incoming(s,map,horizon){
    if(!this.active||(this.struck&(s.side>0?1:2)))return null;
    let closest=null,best=horizon;
    for(const o of this.lanes){
      if(!o.live)continue;
      rel.subVectors(o.pos,s.pos);
      speed.subVectors(o.vel,s.vel);
      const t=-rel.dot(speed)/(speed.lengthSq()||1);
      if(t<0||t>best)continue;
      rel.addScaledVector(speed,t);rel.y+=o.bend*t*t;
      const margin=(this.beast?this.size.x*2.65:16)+t*t*24;
      if(rel.lengthSq()>margin*margin||trace(map,s.pos,o.pos)<=1)continue;
      best=t;closest=o;
    }
    return closest;
  }
}
