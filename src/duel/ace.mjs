import {Vector3} from 'three';
import {pointAt,terrainAhead,trace} from './flight.mjs';
import {choosePass,avoidHazard} from './ace-routes.mjs';

const delta=new Vector3(),test=new Vector3();
const routes=[[0,1],[1,.4],[-1,.4],[1,-.5],[-1,-.5],[0,-1]];
const delays=[.44,.26,.19];
// Seconds of pressure and recovery, independent of the observation rate.
const tactics=[
  {arc:.924,burst:.36,pause:1.90,firstLock:10,lockGap:13,run:.86,extend:3.1,cut:.98,breakTime:8.1,lead:.72},
  {arc:.91,burst:.54,pause:1.32,firstLock:4.5,lockGap:9,run:1.48,extend:2.55,cut:1.58,breakTime:6,lead:1},
  {arc:.88,burst:.85,pause:.76,firstLock:0,lockGap:7,run:2.3,extend:1.95,cut:1.78,breakTime:5,lead:1.05}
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
    this.nextRoll=0;this.dropAt=0;this.next=0;this.seen=-10;this.resetUntil=0;
    this.nextLock=this.tactic.firstLock;
    this.tailSince=0;this.lastTail=-10;this.turnSince=null;this.runUntil=Infinity;
    this.pass='';this.previous='';this.side=-1;this.nextDodge=0;
    this.jink=new Vector3();this.reversal=new Vector3();
    this.reverseAt=0;this.nextFeint=6;this.pursued=0;this.feints=0;this.dodgeUntil=0;
    this.corner=new Vector3();this.switchAt=0;
    this.last=new Vector3(0,map.altitude,200);
    this.velocity=new Vector3();this.aim=this.last.clone();this.escape=new Vector3();
    this.order={x:0,y:0};
    this.mode='merge';this.evadeUntil=0;this.nextBreak=0;this.lastExchange=0;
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
      const turn=scissors?.94:1.24;
      this.corner.copy(first);this.escape.copy(second);
      this.commit(scissors?'scissors':dive?'dive':'zoom',t,
        turn+(scissors?1.16:1.49)-[0,.11,.32][this.level]+[.23,.19,.12][this.level],turn);
      this.reverseAt=this.switchAt;
      this.nextFeint=this.resetUntil+6+this.level*1.45;
      this.pursued=0;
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
  // The match and the Lance use this same deadline. Do not carry an old
  // release edge or a queued drop through the next observation.
  commit(name,t,duration,turn=0){
    this.previous=this.pass;this.pass=name;
    this.switchAt=t+turn;this.resetUntil=t+duration;
    this.cutUntil=0;this.turnSince=null;this.nextBreak=t+7;
  }
  clearAttack(){
    this.burstEnd=this.dropAt=this.fuse=0;
    const out=this.order;
    out.shoot=out.lock=out.bomb=out.mine=false;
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
      const tracked=t-this.seen<delay*1.5;
      if(s.flash>0||(visible&&enemy.flash>0))this.lastExchange=t;
      if(visible){
        this.last.copy(enemy.pos);this.velocity.copy(enemy.vel);this.seen=t;this.dockSide=0;
      }
      const age=t-this.seen;
      const d=delta.subVectors(this.last,s.pos).length();
      const facing=delta.normalize().dot(s.forward);
      // Time the whole run, including a perfect firing solution. A short
      // weave or missed observation doesn't buy a fresh attack window.
      const aspect=visible?enemy.forward.dot(delta):0;
      const following=facing>.52&&aspect>.45;
      // The return bank of an S can line up early. Count that time against
      // the next run even though shooting is still forbidden on the exit.
      const rejoining=this.pass==='feint'&&facing>.8&&aspect>.707&&t>=this.resetUntil-tactic.run*.32;
      const trailing=following&&(t>=this.resetUntil||rejoining)&&d<365;
      if(trailing){
        if(t-this.lastTail>1)this.tailSince=t;
        this.lastTail=t;
      }
      this.runUntil=trailing?this.tailSince+tactic.run:Infinity;
      if(visible&&t>=this.resetUntil&&d<212&&facing<.7)this.turnSince??=t;
      else this.turnSince=null;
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
          s.meter>14 && t>this.resetUntil){
        this.cutUntil=t+tactic.cut;
        this.nextCut=t+3.3;
      }
      const cutting=t<this.cutUntil;
      const circling=t-this.lastExchange>tactic.breakTime && d<308;
      // A merge needs two sightings and opposing courses, not just a target
      // that flashed into view from behind a ridge. Don't waste a wind-up.
      // An Ace under direct fire can keep the roll and take the inside cut.
      const defending=this.level===2&&(incoming||s.rollTime>0);
      const meeting=tracked&&aspect<-.65&&facing>.8&&d<[192,178,114][this.level]&&d>52&&
        !defending&&t>=this.nextBreak&&!game.lance?.active&&this.velocity.dot(delta)<-24;
      const pressured=visible&&d<210&&facing<-.42&&this.velocity.dot(delta)<-19;
      this.pursued=pressured?this.pursued+delay:0;
      const danger=game.encounters?.incoming(s,map,[.82,1.14,1.36][this.level]);
      if(danger&&t>=this.dodgeUntil)this.dodge(s,t,danger,game.encounters.beast);
      if(t>=this.nextDodge&&avoidHazard(this,s,t,game.hazards?.threat?.(s))){
        out.roll=0;this.evadeUntil=0;
      }else if(this.pursued>=.49&&t>this.nextFeint&&t>this.resetUntil&&
          !game.lance?.active&&!this.dropAt&&!s.warning){
        this.feint(s,t,this.velocity.dot(s.forward)-s.vel.length());
      }else if(meeting||(t>=this.resetUntil&&t>=this.runUntil)){
        choosePass(this,s,t,d,delta,meeting);
      }else if(visible&&!cutting&&facing<.53&&t>this.nextBreak&&
          (circling||(this.turnSince!==null&&t-this.turnSince>3.9))){
        // Still open up a stalled turning fight after a missed pass.
        this.commit('separate',t,[2.5,1.4,1.1][this.level]);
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
      if(t<this.resetUntil&&this.pass==='dodge'){
        this.aim.copy(this.escape);this.mode='dodge';out.roll=0;
      }else if(!visible){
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
      }else if(t<this.resetUntil){
        this.aim.copy(t<this.switchAt?this.corner:this.escape);
        this.mode=['scissors','dive','zoom'].includes(this.pass)?this.pass:'extend';
      }else if(cutting && facing<.84){
        this.mode='cut';
      }else if(d>304){
        this.mode='merge';
        if(map.id==='ember')this.aim.y+=128;
        if(map.id==='drift')this.aim.y+=95*Math.sin(t*.65);
        if(map.id==='cascade')this.aim.x+=70*Math.cos(t*.62);
      }
      // Spend the boost on the overtake or closing the gap. A wide arc
      // at full boost would leave no fuel to catch a cruising opponent.
      if(this.mode==='dodge')out.boosting=false;
      else if(this.mode==='extend'){
        out.boosting=this.pass==='cross'?s.meter>12:this.pass==='separate'&&d>68&&s.meter>42;
      }else out.boosting=(d>512||following&&d>245)&&facing>.65&&s.meter>(out.boosting?22:48);
      // Brake only for a real turn. Matching a slowing pilot pins the tail.
      const reversing=this.mode==='extend'&&this.pass==='switchback'&&t>=this.switchAt;
      out.braking=!out.boosting&&(this.mode==='cut'||reversing)&&s.meter>5;
      if(this.mode==='scissors'){
        out.braking=t<this.reverseAt&&s.meter>8;
        out.boosting=t>=this.reverseAt&&s.meter>32;
      }
      out.holdFire=!visible||t<this.resetUntil;
      if(!out.holdFire&&!game.lance?.active)this.attack(s,t,d,facing,delta);
    }
    if(!game.sight||t<this.resetUntil)out.holdFire=true;
    if(out.holdFire||game.lance?.active)this.clearAttack();
    else if(t>=this.burstEnd)out.shoot=false;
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
    // With too little brake left for a full pull-out, look past the nose
    // before committing to a steep dive beside a cliff.
    const dive=map.base!=='space'&&s.meter<14&&s.forward.y<-.85;
    if(terrainAhead(s,map,dive?1.8:1.42,dive?22:14)<=1 || (map.base!=='space' && s.pos.y<32 && s.forward.y<.18)){
      this.mode='avoid';
      let best=-Infinity;
      for(const [x,y] of routes){
        test.copy(s.pos).addScaledVector(s.forward,67).addScaledVector(s.right,112*x).addScaledVector(s.up,115*y);
        const clearance=trace(map,s.pos,test,9);
        // On similarly clear routes, carry the current turn through the gap.
        // Reversing every frame wastes the brake before the wings are clear.
        const continuity=32*(x*s.turn+y*s.lift);
        const grade=Math.min(1,clearance)*900-test.distanceTo(this.aim)*.1+
          continuity+(map.base==='space'?0:Math.min(90,test.y));
        if(grade>best){best=grade;out.x=x;out.y=y;}
      }
      out.boosting=false;out.braking=s.meter>2;out.roll=0;
      out.holdFire=true;this.clearAttack();
    }else if(t<this.dodgeUntil){
      this.mode='sidestep';pointAt(s,this.jink,out);
      out.boosting=false;out.braking=s.meter>12;out.roll=0;
    }else if(t<this.evadeUntil&&this.mode!=='cut'&&this.mode!=='dodge'){
      out.x=Math.cos(t*3);out.y=.86;out.boosting=s.meter>55;out.braking=false;
    }else pointAt(s,this.aim,out);
    return out;
  }
  attack(s,t,d,facing,bearing){
    const {tactic,order:out}=this;
    const firingArc=d<148?.64:tactic.arc;
    if(facing>firingArc&&d<344&&t>=this.rearm){
      this.burstEnd=t+tactic.burst;
      this.rearm=this.burstEnd+tactic.pause;
    }
    out.shoot=facing>firingArc&&d<360&&t<this.burstEnd;
    if(s.lock===1)this.nextLock=t+tactic.lockGap;
    out.lock=t>=this.nextLock&&d>68&&d<425&&facing>.88&&s.missileCd===0;
    // Spend a single bomb either as a head-on proximity charge or a
    // trailing mine. Keep a visible wind-up before releasing either.
    if(!s.bomb||d>196||facing>-.25)this.dropAt=0;
    else if(!this.dropAt&&this.level>0&&t>9&&d>52&&facing<-.65&&
        this.velocity.dot(bearing)<-24&&s.forward.y>-.52)this.dropAt=t+.51;
    if(this.dropAt&&t>=this.dropAt){
      out.mine=true;this.dropAt=0;
    }
    if(!s.bomb||d>184||facing<.68)this.fuse=0;
    else if(s.bomb&&t>[13,9,6][this.level]&&facing>.84&&!this.fuse)this.fuse=t+.52;
    if(this.fuse&&t>=this.fuse&&d<127&&facing>.86){
      out.bomb=true;this.fuse=0;
    }
  }
}
