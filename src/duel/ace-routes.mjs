import {Vector3,MathUtils} from 'three';
import {trace} from './flight.mjs';

// Coordinates in the frame at the decision, not offsets that chase the pilot.
// A feint changes banks; a switchback stays on the same shoulder and turns
// behind the crossing; a wingover crests and comes back down on a diagonal.
const passes=[
  {name:'cross',forward:396,side:94,lift:40},
  {name:'flank',forward:94,side:268,lift:32},
  {name:'climb',forward:143,side:44,lift:265},
  {name:'feint',forward:78,side:126,lift:12,back:[140,-162,34]},
  {name:'switchback',forward:168,side:91,lift:18,back:[-144,140,8]},
  {name:'wingover',forward:52,side:38,lift:164,back:[-106,129,-28]}
];
const lateral=new Vector3(),vertical=new Vector3(),waypoint=new Vector3(),end=new Vector3();
const relative=new Vector3(),velocity=new Vector3();
function frame(s){
  lateral.set(-s.forward.z,0,s.forward.x);
  if(lateral.lengthSq()<.01)lateral.copy(s.right);
  lateral.normalize();vertical.crossVectors(lateral,s.forward).normalize();
}
function point(out,s,forward,side,lift){
  return out.copy(s.pos).addScaledVector(s.forward,forward)
    .addScaledVector(lateral,side).addScaledVector(vertical,lift);
}
function margin(map,p){
  const space=map.base==='space';
  const radius=space?p.length():Math.hypot(p.x,p.z);
  return Math.max(0,radius-map.radius+150,space?0:p.y-map.height+150,space?0:42-p.y);
}

// Score both shoulders and both legs against the flight solver. History is a
// preference, not a rotation: a clear repeated pass beats flying into a wall.
export function choosePass(ai,s,t,d,bearing,meeting){
  frame(s);
  const {map,pass,previous,side,velocity:v}=ai;
  const cross=d>60&&d<155&&s.meter>70;
  const space=map.base==='space';
  const high=space?Math.abs(s.pos.y)>map.radius*.36:s.pos.y>map.height*.62;
  const low=!space&&s.pos.y<map.altitude+55;
  const descend=space?s.pos.y>0:high;
  const rise=descend?-1:1;
  const height=ai.last.y-s.pos.y;
  const closure=s.vel.dot(bearing)-v.dot(bearing);
  const crossing=MathUtils.clamp(d/Math.max(1,closure),.65,1.48);
  const drift=v.dot(lateral),offset=bearing.dot(lateral)*d+drift*(meeting?crossing:1.5);
  const sign=Math.abs(offset)>(meeting?3:8)?-Math.sign(offset):-side;
  let best=-Infinity,choice,shoulder;
  for(const path of passes){
    const {name,back}=path;
    if(meeting&&!back)continue;
    if(!meeting&&(name==='switchback'||(name==='cross'&&!cross)))continue;
    let value;
    switch(name){
      case 'cross':value=13;break;
      case 'climb':value=d>215||(d>160&&s.meter<42)?14:low?10:3;break;
      case 'flank':value=d>155&&d<=215?11:6;break;
      case 'feint':value=(meeting?9:4)+(Math.abs(drift)>21?7:0)+(map.id==='atoll'?3:0);break;
      case 'switchback':value=(s.meter>36?8:2)+(map.id==='cascade'?5:0)+(d<120?4:0);break;
      case 'wingover':value=5+(Math.abs(height)>(meeting?38:75)||high?10:0)+(map.id==='ember'?4:0);break;
    }
    value-=name===pass?12:name===previous?4:0;
    const forward=back?path.forward:Math.max(path.forward,Math.min(d,250));
    for(const dir of [sign,-sign]){
      point(waypoint,s,forward,dir*path.side,path.lift*rise);
      const clearance=trace(map,s.pos,waypoint,name==='cross'?36:12);
      let cost=margin(map,waypoint)+180*(1-Math.min(1,clearance));
      if(back){
        // Turn back after a head-on pass, but keep making ground when
        // rolling down on a pilot who is already moving away.
        const rejoin=!meeting&&name==='wingover'?235:back[0];
        point(end,s,rejoin,dir*back[1],back[2]*rise);
        cost+=margin(map,end)+180*(1-Math.min(1,trace(map,waypoint,end,12)));
      }else if(name!=='cross'){
        // Coming out of a turn, a nominal flank may point straight down
        // the same flight path as the quarry. Prefer real separation.
        relative.subVectors(waypoint,s.pos).normalize();
        if(relative.dot(bearing)>.8&&relative.dot(v)>42)cost+=18;
      }
      if(meeting&&crossing<1.1&&dir*offset>3&&Math.abs(height)<35)cost+=16;
      const score=value-cost;
      if(score>best){
        best=score;choice=name;shoulder=dir;
        ai.corner.copy(waypoint);ai.escape.copy(back?end:waypoint);
      }
    }
  }
  let duration=ai.tactic.extend,turn=0;
  if(choice==='switchback'){
    turn=crossing;
    duration=turn+[1.82,1.5,1.22][ai.level];
  }else if(choice==='wingover'){
    turn=1.31;duration=Math.max(duration,turn+[1.93,1.62,1.37][ai.level]);
  }else if(choice==='feint'){
    turn=meeting?MathUtils.clamp(crossing*.57,.62,.84):.76;
    duration=Math.max(duration,turn+[2.23,1.95,1.68][ai.level]);
  }
  ai.side=shoulder;
  ai.commit(choice,t,duration,turn);
}

// Only a public warning, sampled at the normal observation cadence. Compare
// miss distances against the moving object's track, not just its current side.
// The turn builds up gradually; a late warning can still hit either fighter.
const dodges=[[1,0],[-1,0],[0,1],[0,-1],[.72,.7],[-.72,.7],[.72,-.7],[-.72,-.7]];
export function avoidHazard(ai,s,t,h){
  if(!h||!(h.eta>=0&&h.eta<=2.1))return false;
  frame(s);
  relative.subVectors(h.pos,s.pos);
  velocity.subVectors(h.vel,s.vel);
  const closing=-relative.dot(velocity);
  if(closing<=0)return false;
  const closest=Math.min(closing/velocity.lengthSq(),h.eta+.55);
  const span=MathUtils.clamp(closest,.48,1.6);
  const shift=Math.min(72,29*span*span);
  const run=Math.max(48,s.vel.length()*span);
  let best=-Infinity;
  for(const [x,y] of dodges){
    point(waypoint,s,run*.65,run*x,run*y);
    if(trace(ai.map,s.pos,waypoint,11)<=1)continue;
    // Approximate the curved flight by its displacement at closest approach.
    end.copy(s.vel).multiplyScalar(span).addScaledVector(lateral,shift*x)
      .addScaledVector(vertical,shift*y).add(s.pos);
    if(trace(ai.map,s.pos,end,10)<=1)continue;
    velocity.subVectors(end,s.pos).multiplyScalar(1/span).sub(h.vel);
    const when=MathUtils.clamp(relative.dot(velocity)/Math.max(.01,velocity.lengthSq()),0,h.eta+.55);
    const miss=velocity.multiplyScalar(when).sub(relative).length();
    const score=Math.min(miss,h.radius+36)-margin(ai.map,waypoint)-margin(ai.map,end)
      +.8*x*ai.side+.4*y;
    if(score>best){best=score;ai.escape.copy(waypoint);}
  }
  if(best===-Infinity)return false;
  // Interrupt an earlier exit without shortening its guaranteed quiet time.
  const duration=Math.max(span+.22,ai.resetUntil-t);
  ai.commit('dodge',t,duration);
  ai.nextDodge=t+span+.54;
  return true;
}
