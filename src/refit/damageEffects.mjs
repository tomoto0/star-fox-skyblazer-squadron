import {Vector3} from 'three';
import {bossHulls,hulls,locateStrike,splitDelay,surface} from '../game/breakup.mjs';
import {alloy} from './fragments.mjs';

// Effects observe an already resolved hit. Keep this path completely
// separate from hit testing, squad accounting, drops and score changes.
export class DamageEffects {
  constructor(game,mixer,playerZ) {
    this.game=game;
    this.sound=mixer;
    this.playerZ=playerZ;
    this.trail=new Vector3();
  }

  strike(e,point,origin,level,critical,ally=false) {
    const g=this.game, fx=g.particles, p=e.mesh.position;
    const h=e.hull??hulls[e.type],d=locateStrike(e,point,origin);
    const x=p.x+d.x*e.radius, y=p.y+d.y*e.radius, z=p.z+d.z*e.radius;
    const hard=h.material==='plate'||h.material==='girder';
    const size=(ally?.63:1)*(.75+.11*level)*(critical?1.28:1);
    const ion=h.material==='ceramic';
    const col=ion?h.light:hard?0xffbf72:0xffecb6;
    fx.flash(x,y,z,size*.52,col);
    g._flashLight({x,y,z},col,28*size,19,18);
    fx.ejecta.launch(x,y,z,ion?2:0,hard?13:7,ion?45:68+35*d.graze,
      size*(ion?.41:.28),ion?.14:.24,col,fx.budgetScale,-37,d.side*(.28+.87*d.graze),.16);
    fx.emit(x,y,z,{count:critical?13:6,speed:26,vx:d.x*26,vz:24,gravity:-26,
      color:0xfff4d4,color2:h.heat,life:.26,size:2.1*size,drag:1.8});
    if(hard && critical)fx.fragments.burst(x,y,z,alloy,.84,false);
    this.sound.hit(h,x-g.player.x,z-this.playerZ,level,critical,d.graze,ally);
  }

  rupture(e) {
    const g=this.game, fx=g.particles, p=e.mesh.position, h=hulls[e.type];
    const side=e.strike?.side??1;
    const x=p.x+side*e.radius*.49,z=p.z+e.radius*.14;
    fx.flash(x,p.y,z,h.power*.81,h.light);
    fx.ejecta.launch(x,p.y,z,0,14,59,.41,.32,h.heat,fx.budgetScale,-32,side*.7);
    this.sound.rupture(h,x-g.player.x,z-this.playerZ);
    this.trailEngine(e);
  }

  trailEngine(e) {
    const g=this.game, fx=g.particles, p=e.mesh.position, h=hulls[e.type];
    // Follow the damaged side through the roll. Preserve that side in
    // local coordinates even for a fighter facing away from the camera.
    const q=this.trail.copy(e.leak).applyQuaternion(e.mesh.quaternion).add(p);
    const ion=h.family==='capacitor';
    e.smokeCd=.049+(1-fx.budgetScale)*.055;
    if(ion){
      fx.ejecta.launch(q.x,q.y,q.z,2,4,47,.34,.115,h.heat,fx.budgetScale,0);
      fx.emit(q.x,q.y,q.z,{count:6,color:h.light,color2:0x317aff,life:.26,speed:11,size:3.1});
    }else{
      const k=.63+.51*Math.sin(e.deathT*43+e.phase)**2;
      fx.fireball(q.x,q.y,q.z,h.trail*k,h.heat);
      if(surface(g.zone.id)!=='orbit')fx.smoke(q.x,q.y,q.z,h.trail*.91,0x302c2e);
    }
  }

  // Wrecks in flight do not kick up foam or sand. Emit floor effects at
  // the wreck's first physical contact, or at the base of a ground target.
  contact(p,material,large) {
    if(material==='orbit')return;
    const g=this.game, fx=g.particles, {x,z}=p, size=large?1.24:.76;
    this.sound.surface(material,x-g.player.x,z-this.playerZ,true);
    if(material==='water'){
      fx.splash(x,z);
      for(const side of [-1,1]){
        fx.ejecta.launch(x+side*(large?11:1),.35,z+(large?9:0),3,15,
          34*size,2.85*size,1.18,0xdeffff,fx.budgetScale,-63,side*.87,.72);
      }
      fx.ring(x,.82,z,{radius:large?54:16,from:2,dur:1.16,horizontal:true,opacity:.48,color:0xcfedff});
      fx.emit(x,1,z,{count:25,speed:21,vy:18,gravity:-56,life:1.1,
        size:2.9*size,color:0xe2ffff,color2:0x77b2d9,drag:.94});
    }else{
      fx.terrainChip(x,.8,z,g.zone.id,size);
      if(large)fx.zoneResidue(x,.75,z,g.zone.id,true);
      if(material==='lava')fx.ejecta.launch(x,1,z,0,15,31,.64,.52,0xff9525,fx.budgetScale,-49,0,.72);
    }
    g.terrain.impactMark(p,large,{groundLimit:10,markScale:size*.77});
  }

  bossHit(point,weak) {
    const g=this.game,fx=g.particles,{x,y,z}=point;
    const core=bossHulls[g.wave];
    this.sound.hit(weak?core:hulls.frigate,x-g.player.x,z-this.playerZ,3,weak,weak?0:.81,false,weak);
    fx.ejecta.launch(x,y,z,weak?2:0,weak?9:6,weak?64:89,.43,weak?.17:.25,
      weak?core.light:0xffcd88,fx.budgetScale,-22,Math.sign(x-g.player.x)*.46);
  }

  collapse(boss) {
    const g=this.game,fx=g.particles, h=bossHulls[g.wave];
    const p=boss.pos().clone(),orbit=surface(g.zone.id)==='orbit';
    const ion=h.family==='capacitor';
    // Snapshot actual sockets before the boss is disposed. Run all bursts
    // on the simulation clock so pause and wave cleanup also apply here.
    const sockets=boss.weakpoints.map(w=>w.worldPos(new Vector3()))
      .sort((a,b)=>b.distanceToSquared(p)-a.distanceToSquared(p));
    const count=Math.min(fx.budgetScale<.7?3:6,sockets.length);
    this.destroy({hull:h,mesh:{position:p},radius:17,tier:'heavy'});
    for(let i=0;i<count;i++){
      const {x,y,z}=sockets[i];
      const side=x<p.x?-1:1;
      fx._after(.11+i*.123,()=>{
        fx.combustion.ignite(x,y,z,11,.66,fx.budgetScale,{charged:ion,orbit,vx:side*19});
        fx.ejecta.launch(x,y,z,ion?2:0,18,93,.66,.35,h.light,fx.budgetScale,orbit?0:-48,side*.62);
        g.debris.burst(x,y,z,{hull:h,radius:6,count:4,scale:1.55,speed:1.24,side,surface:surface(g.zone.id)});
        this.sound.secondary(h,x-g.player.x,z-this.playerZ);
      });
    }
    fx._after(.79,()=>{
      fx.combustion.ignite(p.x,p.y,p.z,26,.86,fx.budgetScale,{charged:ion,orbit,stretch:1.36});
      fx.ring(p.x,p.y,p.z,{radius:88,from:6,dur:.59,color:h.light,horizontal:true,opacity:.58});
      fx.flash(p.x,p.y,p.z,2.1,h.light);
      g._flashLight(p,h.light,184,310,6.2);
      this.sound.kill(h,p.x-g.player.x,p.z-this.playerZ,true,false,orbit);
    });
  }

  destroy(e,ally=false) {
    const g=this.game, fx=g.particles, p=e.mesh.position;
    const h=e.hull??hulls[e.type], kind=h.family, floor=surface(g.zone.id);
    const orbit=floor==='orbit',charged=kind==='capacitor';
    const side=e.strike?.side??1, heavy=e.tier==='heavy', scale=h.power;
    const ground=e.ground||(!orbit && p.y<=1.5);
    const {x,z}=p,y=ground?Math.max(p.y,e.radius*.35):p.y;
    const r=e.radius*scale, velocity=e.deathVel;
    const vx=(velocity?.x??0)*.68, vz=(velocity?.z??0)*.59;
    const fan=kind==='turbine'||kind==='carrier'||kind==='ship';
    const strength=fx.budgetScale;
    fx.flash(x,y,z,Math.min(1.46,r*.106),h.light);
    fx.combustion.ignite(x,y,z,r*.87,charged?.49:heavy?1.12:.68,strength,
      {charged,orbit,vx,vz,stretch:fan?1.31:ground?.83:1,rise:ground?1.34:.84});
    fx.ejecta.launch(x,y,z,0,heavy?29:18,76*scale,.46*scale,.44,h.light,strength,orbit?0:-42,side*.24,ground?.38:.02);
    // Distinct silhouettes: crackling arcs, a compact radial mine flare,
    // armour spall, or dark streamers trailing ejected fuel and metal.
    if(charged||kind==='mine'){
      fx.ejecta.launch(x,y,z,2,charged?15:8,r*11,.72,.28,h.heat,strength,0);
      fx.ring(x,y,z,{radius:2.7*r,dur:.29,from:1.5,shell:true,color:h.light,opacity:.46});
      if(charged)fx.ring(x,y,z,{radius:3.1*r,dur:.35,horizontal:true,color:h.light,opacity:.48});
    }else{
      if(!orbit) {
        fx.ejecta.launch(x,y,z,1,heavy?14:8,65*scale,4.09*h.trail+.73,
          .83+h.trail*.42,h.heat,strength,-41,side*.21,ground?.73:.13);
        fx.smoke(x,y,z,.68+1.32*h.trail,ground?0x49392f:0x433737);
      }
      if(kind==='armor')fx.fragments.burst(x,y,z,alloy,1.43,false);
      if(heavy||kind==='magazine')fx.ring(x,y,z,{radius:Math.min(63,3.4*r),dur:.41,
        shell:true,opacity:.18,color:h.light});
      fx.fireball(x,y,z,.41*scale,h.heat);
    }
    fx.emit(x,y,z,{count:heavy?45:22,speed:41*scale,color:h.light,color2:h.heat,
      life:charged?.47:1.05,size:3.6,drag:orbit?.16:1.24,gravity:orbit?0:-19,spread:r*.34});
    g.debris.burst(x,y,z,{count:heavy?12:kind==='scout'?5:8,scale:Math.min(2.4,r*.149),
      speed:scale,vzBias:20,hull:h,radius:e.radius,ground,side,motion:velocity,surface:floor});
    this.sound.kill(h,x-g.player.x,z-this.playerZ,heavy,ally,orbit);
    if(ground && !orbit && p.y<=e.radius*.65)this.contact(p,floor,heavy);
    const close=z> -120?1.35:1;
    g._flashLight(p,h.light,(heavy?107:56)*close,heavy?249:156,heavy?7.1:10.1);
    g.shake=Math.min(g.shake+(heavy?1.05:.48)*close,2);
    g.camKick=Math.min(g.camKick+(heavy?.85:.32)*close,1.4);

    // Delayed fuel-cell and ammunition bursts live in the particle queue.
    // Only scalar snapshots survive the removal of the original mesh.
    const delays=splitDelay(h);
    const steps=strength<.55?Math.min(1,delays.length):delays.length;
    for(let i=0;i<steps;i++){
      const wait=delays[i], sign=(i%2?1:-1)*side;
      const sx=x+sign*r*(fan?.87:.47)+vx*wait;
      const sy=y+r*(kind==='magazine'?.3+i*.47:.23+i*.31);
      const sz=z+vz*wait+(kind==='ship'?sign*r*.87:0);
      fx._after(wait,()=>{
        fx.combustion.ignite(sx,sy,sz,r*(.46-.059*i),.57,strength*.62,{orbit,vx,vz});
        fx.ejecta.launch(sx,sy,sz,0,9,64,.43,.29,h.light,strength,orbit?0:-35,sign*.76,.25);
        if(!orbit)fx.smoke(sx,sy,sz,h.trail,0x443330);
        this.sound.secondary(h,sx-g.player.x,sz-this.playerZ);
      });
    }
  }
}
