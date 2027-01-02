// Reaction-limited Air Duel playtest. The observer reads radar contacts only
// with line of sight. It uses its own last sightings, never rival velocity,
// control inputs, planned routes or hidden positions. Times are simulation time.
import { Vector3 } from 'three';
import { DuelMatch } from '../src/duel/match.mjs';
import { trace } from '../src/duel/flight.mjs';
import { atoll, arenas, levels } from '../src/duel/arenas.mjs';
import { paidArena } from '../server/arenas.mjs';

const fps=30;
const clamp=(x,n=1)=>Math.max(-n,Math.min(n,x));
const round=n=>Math.round(n*100)/100;
const quant=(x,n)=>Math.round(x/n)*n;
const bearings=[[0,1],[1,0],[-1,0],[0,-1],[.7,.7],[-.7,.7]];
function pilot(seed){
  let state=seed;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  let seen=-100,next=0,roll=0,previousHit=100,latest=0,lockUntil=0;
  let stickX=0,stickY=0,bank=1,biasX=0,biasY=0;
  const last=new Vector3(),rate=new Vector3(),aim=new Vector3(),v=new Vector3();
  const queue=[];
  const neutral=[0,0,0];
  let held=neutral;
  return (m,frame)=>{
    const p=m.pilot;
    if(frame>=next){
      next=frame+3+Math.floor(3*random());
      const delay=6+Math.floor(random()*4);
      const t=frame/fps;
      const visible=m.sight;
      if(visible){
        v.subVectors(m.ace.pos,p.pos);
        const dist=v.length();
        const direct=v.dot(p.forward)>.8*dist;
        const resolution=direct?Math.max(.8,dist*.007):8;
        aim.copy(p.pos);
        for(const axis of [p.forward,p.right,p.up])aim.addScaledVector(axis,quant(v.dot(axis),resolution));
        if(t-seen<.45 && direct){
          v.subVectors(aim,last).multiplyScalar(1/(t-seen)).clampLength(0,95);
          rate.lerp(v,.52);
        }else rate.set(0,0,0);
        last.copy(aim);seen=t;
      }
      const age=t-seen,d=last.distanceTo(p.pos);
      aim.copy(last).addScaledVector(rate,Math.min(.85,age+delay/fps+d/520)*.83);
      v.subVectors(aim,p.pos).normalize();
      const front=v.dot(p.forward),right=v.dot(p.right),up=v.dot(p.up);
      // Smoothly compensate for the turn already commanded. Approximate
      // stick travel and imprecise tracking, including sustained bias.
      biasX=biasX*.77+.019*(random()-.5);
      biasY=biasY*.77+.019*(random()-.5);
      let x=right+biasX,y=up+biasY;
      if(front<-.1&&Math.hypot(x,y)<.18){x=.6*bank;y=.3;}
      if(age>2.6){x=bank*.38;y=p.up.y>=0?.58:-.58;}
      if(Math.abs(x)>.3)bank=Math.sign(x);
      const gain=1/Math.max(.245,Math.hypot(x,y));
      x*=gain;y*=gain;
      if(front>.7){
        x-=stickX*.67;y-=stickY*.67;
      }
      let boost=(age>.8||d>360)&&front>.55&&p.meter>18;
      let brake=!boost&&front<.18&&d<208&&p.meter>25;
      let evade=0;
      // Coarse visual test of the runway ahead and open quadrants.
      const range=61+32*p.speedFactor;
      const probe=(u,w)=>{
        v.copy(p.pos).addScaledVector(p.forward,range)
          .addScaledVector(p.right,range*u*.76).addScaledVector(p.up,range*w*.76);
        return Math.min(1,trace(m.map,p.pos,v,9));
      };
      if(probe(0,0)<.92){
        let best=-10,climb=y;
        for(const [u,w] of bearings){
          const score=quant(probe(u,w),.2)*4+.38*(u*x+w*y)+.14*(u*p.right.y+w*p.up.y);
          if(score>best){evade=u;best=score;climb=w;}
        }
        x=evade;y=climb;boost=false;brake=p.meter>6;
      }
      const threat=m.lance.committed||m.rounds.some(b=>b.live&&b.owner!==p&&b.kind==='rocket');
      // An amber mine in the sight picture calls for a lateral break.
      const hazard=m.rounds.some(b=>b.live&&b.kind==='mine'&&
        v.subVectors(b.pos,p.pos).length()<150 && v.normalize().dot(p.forward)>.9 &&
        trace(m.map,p.pos,b.pos)>1);
      if(hazard&&!evade){x=bank;boost=false;}
      let buttons=1;
      if(t>=roll && (threat||p.hp<previousHit||visible&&front<-.8&&d<125) && random()<.78){
        buttons|=random()>.5?16:32;roll=t+1.6+random()*1.7;
      }
      previousHit=p.hp;
      if(p.lock===1)lockUntil=t+.52;
      if(visible&&front>.88&&d>45&&d<445&&t>=lockUntil)buttons|=4;
      if(p.bomb&&visible&&front>.95&&d<121&&t>6)buttons|=2;
      if(boost)buttons|=8;
      if(brake)buttons|=1024;
      const size=Math.max(1,Math.hypot(x,y));
      x/=size;y/=size;
      stickX+=.69*(x-stickX);stickY+=.69*(y-stickY);
      // Emulate a thumbstick, including the 16% dead zone.
      const radius=Math.hypot(stickX,stickY);
      const scale=radius<.038?0:(.16+.84*radius)/radius;
      const axes=[stickX,stickY].map(n=>Math.round(clamp(n*scale)*16));
      latest=Math.max(latest+1,frame+delay);
      queue.push([latest,...axes,buttons]);
    }
    if(queue.length && queue[0][0]<=frame)held=queue.shift().slice(1);
    return held;
  };
}

// Mirrors Input.pollGamepad for deterministic, display-free comparisons.
// --replay emits raw stick and button changes for replay through the browser.
function control([ax,ay,mask],before){
  const x=ax/16,y=ay/16,r=Math.hypot(x,y);
  const travel=Math.max(0,Math.min(1,(r-.16)/.84));
  const gain=travel*(.65+.35*travel)/(r||1);
  const edge=mask&~before;
  return {x:x*gain,y:y*gain,shoot:!!(mask&1),lock:!!(mask&4),bomb:!!(edge&2),
    boosting:!!(mask&8),braking:!!(mask&1024),roll:edge&16?-1:edge&32?1:0};
}

function stats(){
  return {flyover:0,shower:0,contacts:0,laser:0,lance:0,lanceHit:0,lanceRoll:0,rocket:0,bomb:0,mine:0,roll:0,reflections:0,boost:0,brake:0};
}
function run(map,level,seed,ship){
  const input=pilot(seed),moves=[],player=stats(),rival=stats(),modes={};
  const match=new DuelMatch(map,ship,level,(kind,s,b)=>{
    const team=s===match.pilot?player:rival;
    if(kind==='flyover'||kind==='shower')team[kind]++;
    if(kind==='contact'||kind==='monster'||kind==='meteor')team.contacts++;
    if(kind==='lane')team[b.meteor?'shower':'flyover']++;
    if(kind==='fire')team[b.kind]++;
    if(kind==='discharge')team.lance++;
    if(kind==='strike'&&b.kind==='lance')rival.lanceHit++;
    if(kind==='reflect'&&b===match.lance)player.lanceRoll++;
    if(kind==='roll')team.roll++;
    if(kind==='reflect')team.reflections++;
  });
  const {pilot:p,ace:e}=match;
  let firstHit=null,quiet=0,lost=0,maxQuiet=0,maxLost=0,prev=[0,0,0];
  for(let frame=0;!match.result&&frame<211*fps;frame++){
    const raw=input(match,frame);
    if(raw.some((n,i)=>n!==prev[i]))moves.push([frame,...raw]);
    const before=p.hp+e.hp;
    match.advance(1/fps,control(raw,prev[2]));
    prev=raw;
    const mode=match.ai.mode;
    modes[mode]=(modes[mode]||0)+1;
    if(p.hp+e.hp<before&&firstHit===null)firstHit=round(match.time);
    quiet=before===p.hp+e.hp?quiet+1:0;
    lost=match.sight?0:lost+1;
    maxQuiet=Math.max(maxQuiet,quiet);maxLost=Math.max(maxLost,lost);
    for(const s of [p,e]){
      const team=s===p?player:rival;
      if(s.drive===1)team.boost++;
      if(s.drive===-1)team.brake++;
      if(!Number.isFinite(s.pos.lengthSq()+s.hp+s.meter))throw Error('Invalid flight state');
    }
  }
  for(const s of [p,e]){
    const team=s===p?player:rival;
    team.boost=round(team.boost/fps);team.brake=round(team.brake/fps);
    Object.assign(team,{hp:round(s.hp),hits:s.hits,crashes:s.crashes});
  }
  if(!match.result)throw Error('Match did not finish');
  for(const key in modes)modes[key]=round(modes[key]/fps);
  return {arena:map.id,level:levels[level],seed,ship,result:match.result,seconds:round(match.time),firstHit,
    quiet:round(maxQuiet/fps),lost:round(maxLost/fps),player,rival,modes,...(process.argv.includes('--replay')?{moves}:{})};
}

const option=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??fallback;
const rows=[];
for(const a of arenas){
  if(option('arena',a.id)!==a.id)continue;
  const map=a.id==='atoll'?atoll():paidArena(a.id);
  for(const level of levels.keys())for(const seed of option('seeds','34,79,156,228').split(',').map(Number))
    rows.push(run(map,level,seed,option('ship','skyblazer')));
}
if(process.argv.includes('--json')||process.argv.includes('--replay'))console.log(JSON.stringify(rows));
else console.table(rows.map(({player:p,rival:r,result,seconds,arena,seed,level,quiet,lost})=>
  ({arena,level,seed,result,seconds,quiet,lost,hp:p.hp,vs:r.hp,crashes:p.crashes,rivalCrashes:r.crashes,
    rockets:r.rocket,bombs:r.bomb,rolls:r.roll,lances:r.lance,lanceHits:r.lanceHit})));
