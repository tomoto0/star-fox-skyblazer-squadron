import * as T from 'three';
import { PLAYER_Z } from '../game/drive.mjs';
import { facilities, locateOutpost, outpostPlan, clearSight } from './outpostPlan.mjs';
import { buildOutpost } from './outpostMesh.mjs';

const muzzle=new T.Vector3(), direction=new T.Vector3();

function battery(site,game,dt,audio) {
  const {head,hull,mesh}=site,p=mesh.position,player=game.player;
  const dz=PLAYER_Z-p.z,dx=player.x-p.x,dy=player.y-p.y-2.4;
  const yaw=Math.atan2(dx,Math.max(22,dz));
  head.position.z=T.MathUtils.damp(head.position.z,0,9,dt);
  // Raise the barrels and slew inboard for the reload. This also reveals
  // the recoiling sleeves as the pilot flies past the battery.
  if(site.fired){
    head.rotation.y=T.MathUtils.damp(head.rotation.y,-site.side*.52,3,dt);
    head.rotation.x=T.MathUtils.damp(head.rotation.x,-.32,3,dt);
    return;
  }
  head.rotation.y=yaw-hull.rotation.y;
  head.rotation.x=-Math.atan2(dy,Math.hypot(dx,dz));
  // A single telegraphed salvo, with a safe minimum range even under boost.
  if(dz>220 || dz<85)return;
  if(site.screened){
    site.warning=site.warnAt=0;
    return;
  }
  if(!dt)return;
  site.warning+=dt;
  head.updateWorldMatrix(true,false);
  for(const barrel of [-1,1]){
    muzzle.set(barrel*3.37,0,15.4).applyMatrix4(head.matrixWorld);
    if(site.warning<.68){
      if(site.warnAt<=site.warning)game.particles.weaponTelegraph(muzzle.x,muzzle.y,muzzle.z,0xff6330,.87);
    }else{
      direction.set(player.x+barrel*3.8,player.y,PLAYER_Z).sub(muzzle).normalize();
      game.proj.fireEnemy(muzzle,direction,'heavy',100);
      game.particles.muzzle(muzzle.x,muzzle.y,muzzle.z,1.9,0xff853c);
    }
  }
  if(site.warning>=site.warnAt)site.warnAt=site.warning+.18;
  if(site.warning>=.68){
    site.fired=true;
    head.position.z=-1.17;
    audio.enemyFire('heavy');
  }
}

function cookOff(site,game,dt) {
  const {x,y,z}=site.mesh.position;
  site.elapsed+=dt;
  const depot=site.type==='depot';
  const count=depot?5:3;
  while(site.blast<count && site.elapsed>=(site.blast+1)*.115){
    const i=site.blast++,side=i%2?-1:1;
    const u=x+side*(i===count-1?0:8),v=y+2.7*i;
    const tint=facilities[site.type].tint;
    game.particles.fireball(u,v,z,depot?2.35:1.82,i===0?tint:0xffae57);
    game.particles.sparks(u,v,z,1.65,tint);
    game.particles.smoke(u,v+4,z,2.3);
    if(i===count-1){
      game.particles.ring(x,v,z,{radius:depot?104:80,dur:.62,opacity:.58,color:tint,from:6});
      game.debris.burst(x,v,z,{count:7,scale:1.55,speed:1.58,vzBias:13,profile:game.zone.id});
    }
  }
}

// Optional ground objectives never enter the enemy queue, wingmate AI or
// wave-clear condition. Only a pilot's attack can cash out their bounty.
export class Outposts {
  constructor(){
    this.active=[];
    this.plan=[];
    this.next=0;
    this.focus=null;
  }
  begin(wave,spec) {
    this.clear();
    this.plan=outpostPlan(wave,spec);
  }
  clear(){
    for(const site of this.active){
      site.alive=false;
      site.dispose();
    }
    this.active.length=0;
    this.plan.length=0;
    this.next=0;
    this.focus=null;
  }
  update(game,dt,audio){
    const ref=game.terrain.chunks[0];
    const travel=ref.position.z-ref.userData.virtualZ;
    const player=game.player;
    this.focus=null;
    while(this.next<this.plan.length){
      const slot=this.plan[this.next], origin=travel-300*slot.section;
      if(origin-slot.s < -640)break;
      this.next++;
      const pos=locateOutpost(game,slot,origin);
      const site={...slot,...buildOutpost(slot,game.zone,game.terrain.vistaMat),alive:true,screened:true,
        isOutpost:true,userData:{},maxHp:slot.hp,depth:travel-pos.z,warning:0,warnAt:0,
        elapsed:0,blast:0,flash:0};
      site.mesh.position.copy(pos);
      site.target={ref:site,pos:()=>site.mesh.position,get alive(){return site.alive;}};
      game.scene.add(site.mesh);
      this.active.push(site);
    }
    for(let i=this.active.length-1;i>=0;i--){
      const site=this.active[i],p=site.mesh.position;
      p.z=travel-site.depth;
      if(p.z>72){
        site.alive=false;
        site.dispose();
        this.active.splice(i,1);
        continue;
      }
      if(!site.alive){ cookOff(site,game,dt); continue; }
      const terrain=site.rock.geometry;
      const limit=p.z< -280?terrain.userData.distant:terrain.index.count;
      if(limit!==terrain.drawRange.count)terrain.setDrawRange(0,limit);
      if(p.z < -380)continue;
      const distance=PLAYER_Z-p.z;
      player.muzzle(muzzle);
      site.screened=distance<6 || distance>300 || !clearSight(game,muzzle,site);
      site.flash=Math.max(0,site.flash-dt);
      site.lamp.material.color.setScalar(site.flash>0?4:1.05+.33*Math.sin(game.waveTimer*6));
      if(site.type==='relay') site.head.rotation.y=1.14*Math.sin(game.waveTimer*1.91);
      if(site.type==='battery') battery(site,game,dt,audio);
      if(!site.screened && distance>35 && distance<225 &&
          (site.hp<site.maxHp || (player.x*site.side>30 && Math.abs(p.x-player.x)<57))) this.focus=site;
    }
  }
  targets(out,player){
    for(const site of this.active){
      if(!site.alive || site.screened)continue;
      // The centre route must not auto-harvest side objectives on a phone.
      const p=site.mesh.position;
      if(Math.abs(p.x-player.x)<67 && Math.abs(p.y-player.y)<54)out.push(site.target);
    }
  }
  forEachObstacle(cb,near=-175,far=55){
    for(const site of this.active){
      const {x,y,z}=site.mesh.position;
      if(z<near-31 || z>far+44)continue;
      for(const c of site.solids){
        const wz=z+c.z;
        if(wz>=near-c.r && wz<=far+c.r)cb(x+c.x,y+c.y,wz,c.r,c.h,14,site.mesh,false);
      }
      if(z<near-12 || z>far+12)continue;
      cb(x,y-9,z,11.7,1.52,14,site.mesh,true);
      if(!site.alive)continue;
      cb(x,y-4.5,z,10.6,3.5,15,site,true);
      if(site.type==='relay'){
        cb(x,y+1.5,z,4.55,2.5,15,site,true);
        cb(x,y+6.7,z,6.6,6.6,15,site,true);
      }else cb(x,y+2.6,z,site.type==='depot'?10.1:7.7,4.0,15,site,true);
    }
  }
  blast(game,center,radius,damage){
    for(const site of this.active){
      if(!site.alive || center.distanceTo(site.mesh.position)>Math.min(84,radius+11))continue;
      if(clearSight(game,center,site))this.hit(game,site,damage*2,center);
    }
  }
  hit(game,site,damage,at){
    if(!site.alive || damage<=0)return;
    site.hp=Math.max(0,site.hp-damage);
    game.hud.hitConfirm(site.hp===0);
    if(site.hp){
      site.flash=.085;
      game.particles.structureHit(at.x,at.y,at.z,1.17);
      return;
    }
    site.alive=false;
    site.hull.visible=false;
    if(this.focus===site)this.focus=null;
    const p=site.mesh.position,profile=facilities[site.type];
    const points=Math.round(site.score*(game.build?.scoreMul??1));
    game.addScore(points);
    game.waveStats.kills++;
    game.stats.kills++;
    game._onKill(p);
    game.hud.killPop(game._toScreen(p),points,profile.name,'outpost-pop');
    game.explodeAt(p,true,{scaleMul:site.type==='depot'?1.72:1.48,count:17,
      speed:1.71,lightColor:profile.tint,color:0x778498});
    game.particles.ring(p.x,p.y,p.z,{horizontal:true,radius:112,from:8,dur:.82,color:profile.tint,opacity:.54});
  }
}
