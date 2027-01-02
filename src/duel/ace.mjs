import {Vector3} from 'three';
import {pointAt,terrainAhead,trace} from './flight.mjs';

const delta=new Vector3(),test=new Vector3();
const routes=[[0,1],[1,.4],[-1,.4],[1,-.5],[-1,-.5],[0,-1]];
const delays=[.44,.26,.19];
const reversals=new Set(['scissors','zoom','dive']);
// Cadet pauses to line up each volley. Veterans brake into a crossing
// and conserve fuel for a second turn instead of chasing a tail forever.
const tactics=[
  {tail:1.45,rest:2.95,arc:.938,burst:.50,pause:1.23,cut:.98,breakTime:8.1,lead:.72},
  {tail:1.95,rest:2.45,arc:.925,burst:.72,pause:.91,cut:1.58,breakTime:6,lead:1},
  {tail:2.42,rest:2.1,arc:.90,burst:1.01,pause:.66,cut:1.78,breakTime:5,lead:1.05}
];
export class Ace {
  constructor(map,level=1){
    this.level=level;
    this.tunnel=map.ridges?.find(r=>r.axis);
    this.dock=map.ridges?.find(r=>r.kind==='dock');
    this.dockSide=0;
    this.map=map;
    this.tactic=tactics[level];
    this.burstEnd=0;this.rearm=0;this.cutUntil=0;this.nextCut=0;this.fuse=0;
    this.nextRoll=0;this.dropAt=0;this.next=0;this.seen=-10;this.disengage=0;
    this.last=new Vector3(0,map.altitude,200);
    this.velocity=new Vector3();this.aim=this.last.clone();this.escape=new Vector3();
    this.order={x:0,y:0};
    this.pressure=0;this.pass=0;this.flyBy='';this.resetUntil=0;this.nextPass=0;this.closingUntil=0;
    this.jink=new Vector3();this.reversal=new Vector3();
    this.reverseAt=0;this.nextFeint=6;this.pursued=0;this.feints=0;this.dodgeUntil=0;
    this.mode='merge';this.chase=0;this.evadeUntil=0;this.nextBreak=0;this.lastExchange=0;
  }
  // Commit to an exit in world space. A moving target here would keep
  // bending the break back onto the player's six. Probe both banks and
  // a climb, keeping the terrain pilot in charge of immediate avoidance.
  breakAway(s,t){
    const map=this.map,side=this.pass%2?1:-1;
    const pattern=this.pass++%3;
    let best=-Infinity;
    for(let i=0;i<4;i++){
      const bank=side*(i%2?-1:1),high=(pattern===1)!==(i>=2);
      const distance=high?105:pattern===0?142:65;
      test.copy(s.pos).addScaledVector(s.forward,distance)
        .addScaledVector(s.right,bank*(high?58:pattern===0?180:201));
      test.y+=high?185:pattern===0?30:-62;
      if(map.base!=='space')test.y=Math.min(map.height-95,Math.max(test.y,70));
      const radius=map.base==='space'?test.length():Math.hypot(test.x,test.z);
      const score=Math.min(1,trace(map,s.pos,test,13))*500-Math.max(0,radius-map.radius+120)-i*9;
      if(score>best){
        best=score;
        this.escape.copy(test);
        this.flyBy=high?'climb':pattern===0?'cross':'flank';
      }
    }
    this.disengage=t+this.tactic.rest;
    this.resetUntil=this.disengage+.42;
    this.nextPass=this.resetUntil+4+this.level*1.5;
    this.chase=this.pressure=this.cutUntil=this.fuse=this.dropAt=this.burstEnd=0;
    this.rearm=Math.max(this.rearm,this.resetUntil);
  }
  // Two committed legs. If a tail is closing, force an overshoot with
  // opposite banks. At range trade altitude for separation, then curl
  // back across the pursuer's flight line. Neither leg homes on the pilot.
  feint(s,t,closing){
    const map=this.map,space=map.base==='space';
    const scissors=closing>9 || (this.feints%2===0 && s.meter>26);
    const sign=this.velocity.dot(s.right)>0?-1:1;
    const dive=(space||s.pos.y>150)&&this.last.y<s.pos.y+36;
    const vertical=dive?-1:1;
    for(const bank of [sign,-sign]){
      const first=this.escape.copy(s.pos).addScaledVector(s.forward,scissors?55:66)
        .addScaledVector(s.right,bank*(scissors?103:52));
      first.y+=vertical*(scissors?16:116);
      const second=this.reversal.copy(s.pos).addScaledVector(s.forward,scissors?84:-22)
        .addScaledVector(s.right,bank*(scissors?-87:136));
      second.y+=vertical*(scissors?36:50);
      if(!space&&(Math.min(first.y,second.y)<34||Math.max(first.y,second.y)>map.height-62))continue;
      if(trace(map,s.pos,first,14)<=1||trace(map,s.pos,second,14)<=1||
         trace(map,first,second,14)<=1)continue;
      this.feints++;
      this.flyBy=scissors?'scissors':dive?'dive':'zoom';
      this.reverseAt=t+(scissors?.94:1.24);
      this.disengage=this.reverseAt+(scissors?1.16:1.49)-[0,.11,.32][this.level];
      this.resetUntil=this.disengage+[.23,.19,.12][this.level];
      this.nextFeint=this.resetUntil+6+this.level*1.45;
      this.nextPass=this.resetUntil+3;
      this.chase=this.pursued=this.burstEnd=this.fuse=this.cutUntil=0;
      this.rearm=this.resetUntil;
      return;
    }
  }

  dodge(s,t,o,beast){
    // Break perpendicular to the crossing, away from its current path.
    // A vertical break clears wings; a lateral bank clears falling rocks.
    const bank=o.vel.dot(s.right)>0?-1:1;
    const lift=o.vel.dot(s.up)>0?-1:1;
    for(let i=0;i<4;i++){
      const vertical=beast===(i<2),sign=i%2?-1:1;
      test.copy(s.pos).addScaledVector(s.forward,55)
        .addScaledVector(vertical?s.up:s.right,sign*(vertical?lift:bank)*92);
      if(trace(this.map,s.pos,test,12)>1){
        this.jink.copy(test);this.dodgeUntil=t+.81;
        this.resetUntil=Math.max(this.resetUntil,this.dodgeUntil+.16);
        return;
      }
    }
  }

  // Weapons and strategic choices see a delayed observation, never the
  // other pilot's controls. Near-field collision avoidance runs separately.
  command(game,s,enemy){
    const t=game.time,out=this.order,map=this.map;
    out.roll=0;out.bomb=false;out.mine=false;
    const delay=delays[this.level],tactic=this.tactic;
    if(t>=this.next){
      this.next=t+delay;
      const visible=trace(map,s.pos,enemy.pos)>1;
      if(s.flash>0||(visible&&enemy.flash>0))this.lastExchange=t;
      if(visible){
        this.last.copy(enemy.pos);this.velocity.copy(enemy.vel);this.seen=t;this.dockSide=0;
      }
      const age=t-this.seen;
      const d=delta.subVectors(this.last,s.pos).length();
      const facing=delta.normalize().dot(s.forward);
      this.chase=d<212 && facing<.7?this.chase+delay:0;
      // Count sustained rear pressure even if a quick jink briefly breaks
      // the firing arc. Also alternate close merges and climbing fly-bys.
      const pursuing=visible&&d<322&&facing>.64&&this.velocity.dot(delta)>12;
      this.pressure=t<this.resetUntil?0:pursuing?this.pressure+delay:Math.max(0,this.pressure-delay*1.35);
      if(visible&&d<204&&facing>.72&&this.velocity.dot(delta)<0)this.closingUntil=t+1.3;
      const merge=t<this.closingUntil&&d<122;
      const stalemate=this.pass>0&&t>this.nextPass+2.6&&d<226;
      const pass=visible&&facing<.41&&t>this.nextPass&&!this.dropAt&&(merge||stalemate);
      if(t>=this.disengage&&!game.lance?.active&&
          (this.pressure>=tactic.tail||pass)){
        this.breakAway(s,t);
      }
      // Only break for ordnance on an approach, in unobstructed air.
      const threat=game.rounds.find(b=>{
        if(!b.live||b.owner===s||b.jammed||b.kind==='laser')return false;
        if(b.kind==='bomb'&&this.level<2)return false;
        test.subVectors(s.pos,b.pos);
        return test.lengthSq()<(b.kind==='bomb'?123:170)**2 &&
          test.dot(b.vel)>0&&trace(map,s.pos,b.pos)>1;
      });
      // Intercept a visible, inbound volley. Never react to a trigger
      // before the shots exist or to lasers approaching from behind.
      const incoming=this.level>0&&visible&&((this.level===2&&s.flash>0) || (facing>.64 &&
        game.rounds.some(b=>b.live&&b.owner!==s&&b.kind==='laser'&&
          test.subVectors(s.pos,b.pos).lengthSq()<(this.level===2?150:109)**2&&test.normalize().dot(b.vel)>516)));
      if(threat||incoming||visible&&s.flash>0 && this.level>0 && facing<.58){
        if(!s.rollCd&&t>=this.nextRoll){
          out.roll=Math.sin(t*3)>0?1:-1;
          this.nextRoll=t+[3.6,1.85,1.5][this.level];
        }
        if(threat?.kind==='bomb')this.evadeUntil=t+.72;
        else if(!incoming||facing<.72)this.evadeUntil=t+[.68,.32,.24][this.level];
      }
      // Spend the brake on a tight inside turn. Once committed, keep
      // turning even if the target crosses the tail for a moment.
      if(visible && t>=this.nextCut && d<145 && facing<.31 &&
          s.meter>14 && t>this.disengage){
        this.cutUntil=t+tactic.cut;
        this.nextCut=t+3.3;
      }
      const tail=visible&&d<210&&facing<-.42&&this.velocity.dot(delta)<-19;
      this.pursued=tail?this.pursued+delay:0;
      const danger=game.encounters?.incoming(s,map,[.82,1.14,1.36][this.level]);
      if(danger&&t>=this.dodgeUntil)this.dodge(s,t,danger,game.encounters.beast);
      if(this.pursued>=.49&&t>this.nextFeint&&t>this.disengage&&t>this.resetUntil&&
        !game.lance?.active&&!this.dropAt&&!s.warning){
        this.feint(s,t,this.velocity.dot(s.forward)-s.vel.length());
      }
      const cutting=t<this.cutUntil;
      // Follow a missed pass with a short escape, choosing the side
      // with more runway. Do not extend out of a firing opportunity.
      const circling=t-this.lastExchange>tactic.breakTime && d<308;
      if(visible&&!cutting&&facing<.53&&t>this.nextBreak&&t>this.disengage&&
          (circling||this.chase>3.9)){
        this.flyBy='extend';
        this.disengage=t+[2.5,1.4,1.1][this.level];
        this.nextBreak=t+7;this.chase=0;
        if(circling)this.lastExchange=t;
        const side=Math.sin(t*1.31)>0?1:-1;
        const climb=map.base==='space'?side:1;
        this.escape.copy(s.pos).addScaledVector(s.forward,162);
        if(map.id==='cascade'&&this.tunnel&&s.pos.x>-195&&Math.abs(s.pos.z)<96&&s.forward.x<-.52){
          const {x,y,z,halfLength}=this.tunnel;
          this.escape.set(x+halfLength,y,z);
        }else if(map.id==='ember')this.escape.y+=196;
        else this.escape.addScaledVector(s.right,116*side).addScaledVector(s.up,96*climb);
        if(trace(map,s.pos,this.escape,12)<=1){
          this.escape.copy(s.pos).addScaledVector(s.forward,105).addScaledVector(s.right,-105*side);
          if(map.base!=='space')this.escape.y+=118;
        }
      }
      const err=[17,7,2][this.level];
      const corner=visible&&d<210&&facing<.8;
      const lead=corner?tactic.lead*(1-facing*.75):delay*.42;
      this.aim.copy(this.last).addScaledVector(this.velocity,Math.min(2.2,age)+d/520+lead);
      this.aim.x+=err*Math.sin(t*2.1);
      this.aim.y+=err*Math.cos(t*2.54);
      this.mode='pursuit';
      if(!visible){
        this.mode='intercept';
        if(age>2.4){
          this.aim.multiplyScalar(.6);
          this.aim.y=map.base==='space'?240*Math.sin(t):map.altitude+180;
          // Clear the near face of the orbital ring before crossing its
          // rim. Otherwise the search can keep circling inside the bore
          // while the contact stays on the outside of the same wall.
          if(this.dock&&age>4&&Math.abs(this.last.z)<150){
            const r=Math.hypot(this.last.x,this.last.y);
            if(r>72&&r<238){
              if(!this.dockSide)this.dockSide=Math.sign(s.pos.z||s.forward.z||1);
              const side=this.dockSide;
              const inside=Math.hypot(s.pos.x,s.pos.y)<142;
              const radius=inside&&s.pos.z*side<92?54:246;
              this.aim.set(this.last.x*radius/r,this.last.y*radius/r,side*164);
            }
          }
          // If the contact disappeared at a portal, inspect that portal
          // from outside. Searching the last horizontal coordinates at
          // altitude alone can leave the two pilots circling a solid roof.
          const b=this.tunnel;
          if(b&&Math.abs(this.last[b.axis]-b[b.axis])<b.halfLength+95&&
              Math.abs(this.last[b.axis==='x'?'z':'x']-b[b.axis==='x'?'z':'x'])<b.width*1.7&&
              Math.abs(this.last.y-b.y)<b.rise*1.45){
            const side=s.pos[b.axis]<b[b.axis]?-1:1;
            this.aim.set(b.x,b.y,b.z);
            if(age>5.4){
              // One empty pass is enough. Climb outside the nearest
              // entrance, then look over the ridge instead of shuttling.
              this.aim.y=map.base==='space'?b.y+278:Math.min(map.height-85,b.height+95);
              if(s.pos.y<this.aim.y-44)this.aim[b.axis]+=side*(b.halfLength+123);
            }else if(trace(map,s.pos,this.aim,12)<=1)this.aim[b.axis]+=side*(b.halfLength+153);
            else this.aim[b.axis]-=side*b.halfLength;
          }
        } else if(map.id==='cascade'){
          this.aim.y+=75;
          this.aim.x+=Math.sin(t)*72;
        }
      }else if(t<this.disengage){
        const twoLegs=reversals.has(this.flyBy);
        this.aim.copy(twoLegs&&t>=this.reverseAt?this.reversal:this.escape);
        this.mode=this.flyBy;
      }else if(cutting && facing<.84){
        this.mode='cut';
      }else if(d>304){
        this.mode='merge';
        if(map.id==='ember')this.aim.y+=128;
        if(map.id==='drift')this.aim.y+=95*Math.sin(t*.65);
        if(map.id==='cascade')this.aim.x+=70*Math.cos(t*.62);
      }
      out.boosting=(t<this.disengage&&d>68&&s.meter>42)||(d>512&&facing>.65&&s.meter>44);
      out.braking=!out.boosting&&s.meter>5&&
        (this.mode==='cut'||(t>=this.disengage&&d<117&&visible&&facing>.72&&this.velocity.dot(s.forward)>20&&s.meter>29));
      if(this.mode==='scissors'){
        out.braking=t<this.reverseAt&&s.meter>8;
        out.boosting=t>=this.reverseAt&&s.meter>32;
      }
      // A burst starts on contact, never on a global timer. A short
      // window around the nose allows fire during a crossing pass.
      const firingArc=d<148?.64:tactic.arc;
      if(visible && facing>firingArc && d<344 && t>=this.rearm){
        this.burstEnd=t+tactic.burst;
        this.rearm=this.burstEnd+tactic.pause;
      }
      out.shoot=visible&&facing>firingArc&&d<360&&t<this.burstEnd;
      out.lock=visible&&d>68&&d<425&&facing>.88&&s.missileCd===0&&s.lock<1;
      // Spend a single bomb either as a head-on proximity charge or a
      // trailing mine. Keep a visible wind-up before releasing either.
      if(!visible||!s.bomb||d>196||facing>-.25)this.dropAt=0;
      else if(!this.dropAt&&this.level>0&&t>9&&d>52&&facing<-.65&&
          this.velocity.dot(delta)<-24&&s.forward.y>-.52)this.dropAt=t+.51;
      if(this.dropAt&&t>=this.dropAt){
        out.mine=true;this.dropAt=0;
      }
      if(!s.bomb||!visible||d>184||facing<.68)this.fuse=0;
      else if(s.bomb&&t>[13,9,6][this.level]&&facing>.84&&!this.fuse)this.fuse=t+.52;
      if(this.fuse&&t>=this.fuse&&d<127&&facing>.86){
        out.bomb=true;this.fuse=0;
      }
    }
    if(t<this.resetUntil){
      out.shoot=out.lock=out.mine=out.bomb=false;
      this.fuse=this.dropAt=0;
    }
    if(t>=this.burstEnd||!game.sight)out.shoot=false;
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
          out.roll=0;out.mine=false;this.dropAt=0;
          out.braking=Math.abs(along)<.82&&s.meter>4;
          out.boosting=!out.braking&&Math.abs(along)>.966&&delta.subVectors(this.aim,s.pos).dot(s.forward)<0&&s.meter>21;
          return pointAt(s,test,out);
        }
      }
    }
    if(terrainAhead(s,map,1.42,14)<=1 || (map.base!=='space' && s.pos.y<32 && s.forward.y<.18)){
      this.mode='avoid';
      let best=-Infinity;
      for(const [x,y] of routes){
        test.copy(s.pos).addScaledVector(s.forward,67).addScaledVector(s.right,112*x).addScaledVector(s.up,115*y);
        const clearance=trace(map,s.pos,test,9);
        const grade=Math.min(1,clearance)*900-test.distanceTo(this.aim)*.1+
          (map.base==='space'?0:Math.min(90,test.y));
        if(grade>best){best=grade;out.x=x;out.y=y;}
      }
      out.boosting=false;out.braking=s.meter>2;out.shoot=false;out.roll=0;out.mine=false;out.bomb=false;
    }else if(t<this.dodgeUntil){
      this.mode='sidestep';
      pointAt(s,this.jink,out);
      out.boosting=false;out.braking=s.meter>12;out.roll=0;
    }else if(t<this.evadeUntil&&this.mode!=='cut'){
      out.x=Math.cos(t*3);out.y=.86;out.boosting=s.meter>55;out.braking=false;
    }else pointAt(s,this.aim,out);
    return out;
  }
}
