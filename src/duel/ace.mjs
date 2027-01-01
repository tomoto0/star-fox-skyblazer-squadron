import {Vector3} from 'three';
import {pointAt,terrainAhead,trace} from './flight.mjs';

const delta=new Vector3(),test=new Vector3();
const routes=[[0,1],[1,.4],[-1,.4],[1,-.5],[-1,-.5],[0,-1]];
const delays=[.46,.31,.19];
export class Ace {
  constructor(map,level=1){
    this.level=level;
    this.tunnel=map.ridges?.find(r=>r.axis);
    this.map=map;
    this.next=0;this.seen=-10;this.disengage=0;
    this.last=new Vector3(0,map.altitude,200);
    this.velocity=new Vector3();this.aim=this.last.clone();this.escape=new Vector3();
    this.order={x:0,y:0};
    this.mode='merge';this.chase=0;this.evadeUntil=0;this.nextBreak=0;this.lastExchange=0;
  }
  // Weapons and strategic choices see a delayed observation, never the
  // other pilot's controls. Near-field collision avoidance runs separately.
  command(game,s,enemy){
    const t=game.time,out=this.order,map=this.map;
    out.roll=0;out.bomb=false;
    const delay=delays[this.level];
    if(t>=this.next){
      this.next=t+delay;
      const visible=trace(map,s.pos,enemy.pos)>1;
      if(s.flash>0||(visible&&enemy.flash>0))this.lastExchange=t;
      if(visible){
        this.last.copy(enemy.pos);this.velocity.copy(enemy.vel);this.seen=t;
      }
      const age=t-this.seen;
      const d=delta.subVectors(this.last,s.pos).length();
      const facing=delta.normalize().dot(s.forward);
      this.chase=d<212 && facing<.7?this.chase+delay:0;
      const threat=game.rounds.some(b=>b.live&&b.owner!==s&&b.kind==='rocket'&&b.pos.distanceToSquared(s.pos)<170**2);
      // Intercept a visible, inbound volley. Never react to a trigger
      // before the shots exist or to lasers approaching from behind.
      const incoming=this.level===2&&visible&&(s.flash>0 || (facing>.64 &&
        game.rounds.some(b=>b.live&&b.owner!==s&&b.kind==='laser'&&
          test.subVectors(s.pos,b.pos).lengthSq()<150**2&&test.normalize().dot(b.vel)>516)));
      if(threat||incoming||visible&&s.flash>0 && this.level>0 && facing<.58){
        if(!s.rollCd)out.roll=Math.sin(t*3)>0?1:-1;
        if(!incoming||facing<.72)this.evadeUntil=t+.63;
      }
      // Break a tight circle with a lateral pass. The ace makes a
      // shorter extension to avoid offering a steady tail shot.
      const circling=t-this.lastExchange>12 && d<340;
      if(circling || (t>this.nextBreak && (this.chase>3.6 || (d<69&&facing>0 && s.meter>24)))){
        this.disengage=t+[2.8,2.26,1.35][this.level];this.chase=0;
        this.nextBreak=t+7;
        this.escape.copy(s.pos).addScaledVector(s.forward,125);
        const wing=Math.cos(t)>0?1:-1;
        if(circling){
          this.lastExchange=t;
          this.escape.addScaledVector(s.up,180*wing);
          this.disengage=t+2.3;
        }
        else if(map.id==='cascade'&&this.tunnel){
          const {x,y,z,halfLength}=this.tunnel;
          this.escape.set(x-halfLength,y,z);
        }
        else if(map.id==='ember')this.escape.y+=280;
        else if(map.base==='space')this.escape.y+=230*wing;
        else this.escape.addScaledVector(s.right,190*wing);
      }
      const err=[17,7,2][this.level];
      this.aim.copy(this.last).addScaledVector(this.velocity,Math.min(2.2,age)+d/520+delay*.42);
      this.aim.x+=err*Math.sin(t*2.1);
      this.aim.y+=err*Math.cos(t*2.54);
      this.mode='pursuit';
      if(!visible){
        this.mode='intercept';
        if(age>2.4){
          this.aim.multiplyScalar(.6);
          this.aim.y=map.base==='space'?240*Math.sin(t):map.altitude+180;
          // If the contact disappeared at a portal, inspect that portal
          // from outside. Searching the last horizontal coordinates at
          // altitude alone can leave the two pilots circling a solid roof.
          const b=this.tunnel;
          if(b&&Math.abs(this.last[b.axis]-b[b.axis])<b.halfLength+95&&
              Math.abs(this.last[b.axis==='x'?'z':'x']-b[b.axis==='x'?'z':'x'])<b.width*1.7&&
              Math.abs(this.last.y-b.y)<b.rise*1.45){
            const side=s.pos[b.axis]<b[b.axis]?-1:1;
            this.aim.set(b.x,b.y,b.z);
            if(trace(map,s.pos,this.aim,12)<=1)this.aim[b.axis]+=side*(b.halfLength+153);
            else this.aim[b.axis]-=side*b.halfLength;
          }
        } else if(map.id==='cascade'){
          this.aim.y+=75;
          this.aim.x+=Math.sin(t)*72;
        }
      }else if(t<this.disengage){
        this.aim.copy(this.escape);this.mode='extend';
      }else if(d>304){
        this.mode='merge';
        if(map.id==='ember')this.aim.y+=128;
        if(map.id==='drift')this.aim.y+=135*Math.sin(t*.65);
        if(map.id==='cascade')this.aim.x+=47*Math.cos(t*.62);
      }
      out.boosting=((this.mode==='extend'&&d>65)||(d>(map.id==='atoll'?385:480)&&facing>.6))&&s.meter>18;
      out.braking=!out.boosting&&d<182&&facing<[.41,.64,.86][this.level]&&s.meter>25;
      out.shoot=visible&&facing>[.968,.94,.91][this.level]&&d<348&&t%2.7<[1.46,1.97,2.49][this.level];
      out.lock=visible&&d>92&&d<410&&facing>.89&&s.missileCd===0&&s.lock<1;
      out.bomb=visible&&s.bomb&&d<98&&facing>.88&&t>[12,10,4][this.level];
    }
    // A pursuer cannot turn a full circle inside the bore. Keep flying
    // to the clear exit even when the other fighter doubles back.
    const bore=this.tunnel;
    if(bore){
      const axis=bore.axis,lateral=axis==='x'?'z':'x';
      const along=s.forward[axis];
      if(Math.abs(s.pos[axis]-bore[axis])<bore.halfLength+6&&
          Math.hypot((s.pos[lateral]-bore[lateral])/bore.width,(s.pos.y-bore.y)/bore.rise)<.92){
        test.set(bore.x,bore.y,bore.z);
        test[axis]+=Math.sign(along||1)*(bore.halfLength+72);
        if(trace(map,s.pos,test,8)>1){
          this.mode='tunnel';
          out.roll=0;
          out.braking=Math.abs(along)<.82&&s.meter>4;
          out.boosting=!out.braking&&Math.abs(along)>.966&&delta.subVectors(this.aim,s.pos).dot(s.forward)<0&&s.meter>21;
          return pointAt(s,test,out);
        }
      }
    }
    if(terrainAhead(s,map,1.95,14)<=1 || (map.base!=='space' && s.pos.y<32 && s.forward.y<.18)){
      this.mode='avoid';
      let best=-Infinity;
      for(const [x,y] of routes){
        test.copy(s.pos).addScaledVector(s.forward,67).addScaledVector(s.right,112*x).addScaledVector(s.up,115*y);
        const clearance=trace(map,s.pos,test,9);
        const grade=Math.min(1,clearance)*900-test.distanceTo(this.aim)*.1+
          (map.base==='space'?0:Math.min(90,test.y));
        if(grade>best){best=grade;out.x=x;out.y=y;}
      }
      out.boosting=false;out.braking=s.meter>2;out.shoot=false;
    }else if(t<this.evadeUntil){
      out.x=Math.cos(t*3);out.y=.86;out.boosting=s.meter>5;
    }else pointAt(s,this.aim,out);
    return out;
  }
}
