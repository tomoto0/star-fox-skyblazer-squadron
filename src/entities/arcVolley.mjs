import * as T from 'three';
import { BOOST, CRUISE } from '../game/drive.mjs';
import { DRIFT } from '../game/ordnance.mjs';

const WINDUP=.56, SAMPLES=10;

function flightTime(depth,lateral,drift) {
  return Math.max(.84,depth/(103+drift),Math.abs(lateral)/80);
}

// A distant warning can last much longer than the pass itself. Reserve
// the actual encounter window and the pilot's steering time on either
// side, including an event that has not started flashing yet.
export function clearArrival(field,seconds) {
  if (!field) return true;
  const speed=field.scroll??0;
  for (const {event,ahead} of field.slots) {
    if (!event) continue;
    const clearance=event.radius+(event.shape.wild?16:5);
    if (ahead< -clearance) continue;
    if (ahead<clearance+.31*speed ||
        Math.abs(ahead-speed*seconds)<clearance+.43*speed) return false;
  }
  return true;
}

const muzzle=e=>e.mesh.userData.gunnery?.sight()??e.mesh.position;

// Artillery lays a horizontal row over a ridge. The air patrol curls a
// vertical row into place from alternating sides. A constant rail speed
// gives exactly the advertised arrival plane. Boost/brake can upset it.
export function solveArc(origin,lock,ground,lane,drift,velocity,accel) {
  const depth=lock.z-origin.z;
  const duration=flightTime(depth,lock.x-origin.x,drift);
  const spread=ground ? lane*15 : 0;
  const rise=ground ? 0 : lane*Math.min(13,lock.y-3,116-lock.y);
  const arch=ground ? 18+10*(1-Math.abs(lane)) : 2;
  const curl=ground ? lane*8 : (lane ? -15:15);
  accel.curveX=-8*curl/duration**2;
  accel.gravity=-8*arch/duration**2;
  velocity.set((lock.x+spread-origin.x+4*curl)/duration,
    (lock.y+rise-origin.y+4*arch)/duration,depth/duration-drift);
  return duration;
}

// One reusable three-dimensional sight for the entire patrol. Each dash
// samples the same parabola as the live pooled shot, including rail drift.
export class ArcVolley {
  constructor(scene) {
    this.velocity=new T.Vector3();
    this.accel={};
    this.lock=new T.Vector3();
    const geometry=new T.BufferGeometry();
    const vertices=3*(SAMPLES+8)*6;
    this.points=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',this.points);
    // Dark keyline under each luminous diamond stays visible against both
    // whitewater and lava. All three markers share the trajectory draw.
    const colors=new Float32Array(vertices*3).fill(1);
    for(let i=0;i<3;i++){
      const offset=18*(i*(SAMPLES+8)+SAMPLES);
      colors.fill(.032,offset,offset+72);
      colors.fill(2.2,offset+72,offset+144);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    this.sight=new T.Mesh(geometry,new T.MeshBasicMaterial({
      transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,
      vertexColors:true,forceSinglePass:true
    }));
    this.sight.name='Ballistic sight';
    this.sight.frustumCulled=false;
    scene.add(this.sight);
    this.clear();
  }

  clear() {
    this.sight.visible=false;
    this.owner=null;
    this.cooldown=0;
  }

  begin(e,player,wave,permitted,game) {
    if (!permitted || this.owner || this.cooldown>0 || wave<(e.ground?4:6) || e.allyTarget) return false;
    const from=muzzle(e);
    if (from.z> -151 || from.z< -288 || Math.abs(from.x-player.x)>140) return false;
    if (!e.ground && (player.y<13 || player.y>105)) return false;
    this.lock.set(player.x,player.y,-20);
    const speed=game.hazards?.scroll??0;
    const estimate=flightTime(this.lock.z-from.z-speed*WINDUP,this.lock.x-from.x,speed*DRIFT);
    if (!clearArrival(game.hazards,WINDUP+estimate) || game.terrain.traceCourse(from,this.lock,1)) return false;
    this.owner=e;
    this.time=0;
    this.cooldown=wave>=12?4.1:5.4;
    const color=e.ground?0xff8d21:0xff45b1;
    this.sight.material.color.setHex(color);
    game.particles.weaponTelegraph(from.x,from.y,from.z+1,color,1.26);
    return true;
  }

  update(dt,permitted,drift,game,proj) {
    this.cooldown=Math.max(0,this.cooldown-dt);
    const e=this.owner;
    if (!e) return;
    this.time+=dt;
    const release=this.time>=WINDUP;
    this.sight.visible=false;
    if (!permitted || !e.alive || e.dying) { this.owner=null; return; }
    const from=muzzle(e), depth=this.lock.z-from.z;
    const v=this.velocity, a=this.accel;
    // Recheck a fast dive at the actual muzzle. Allow >0.5 s even if
    // the pilot switches to full boost immediately after the warning.
    const flight=flightTime(depth,this.lock.x-from.x,drift);
    if (depth<78 || game.terrain.traceCourse(from,this.lock,1) ||
        (release && !clearArrival(game.hazards,flight))) {
      this.owner=null;
      return;
    }
    let index=0, fired=false;
    for (let lane=-1;lane<=1;lane++) {
      const duration=solveArc(from,this.lock,e.ground,lane,drift,v,a);
      if (release) {
        if ((depth-5)/(v.z+BOOST*CRUISE*DRIFT)>.50 &&
            proj.fireEnemy(from,v,e.ground?'mortar':'boomerang',v.length(),null,a)) fired=true;
        continue;
      }
      const progress=this.time/WINDUP;
      for (let i=0;i<SAMPLES;i++) {
        const u=(i+.9*progress)/SAMPLES;
        const width=(.64-.41*u)*(.5+progress);
        for (let j=0;j<6;j++) {
          const t=(u+((j===1||j===2||j===4) ? .056 : 0))*duration*.77;
          const offset=j===2||j>=4 ? width:-width;
          this.points.setXYZ(index++,from.x+t*(v.x+.5*a.curveX*t)+(e.ground?offset:0),
            from.y+t*(v.y+.5*a.gravity*t)+(e.ground?0:offset),from.z+t*(v.z+drift));
        }
      }
      // Project the row onto a plane in front of the cockpit. Showing the
      // final spacing explicitly prevents foreshortening from concealing
      // the intended escape axis in the dashes above the gun.
      const x=from.x+(v.x+.5*a.curveX*duration)*duration;
      const y=from.y+(v.y+.5*a.gravity*duration)*duration;
      const z=this.lock.z-33;
      const r=1.95-.74*progress;
      for (let layer=0;layer<2;layer++) {
        const w=layer ? .22 : .46;
        for (let side=0;side<4;side++) {
          const dx=side===0?1:side===2?-1:0,dy=side===1?1:side===3?-1:0;
          this.points.setXYZ(index++,x+dx*(r-w),y+dy*(r-w),z);
          this.points.setXYZ(index++,x+dx*(r+w),y+dy*(r+w),z);
          this.points.setXYZ(index++,x-dy*(r+w),y+dx*(r+w),z);
          this.points.setXYZ(index++,x+dx*(r-w),y+dy*(r-w),z);
          this.points.setXYZ(index++,x-dy*(r+w),y+dx*(r+w),z);
          this.points.setXYZ(index++,x-dy*(r-w),y+dx*(r-w),z);
        }
      }
    }
    if (release) {
      if (fired) e.mesh.userData.gunnery?.recoil();
      this.owner=null;
    } else {
      this.points.needsUpdate=true;
      this.sight.material.opacity=.46+.44*this.time/WINDUP;
      this.sight.visible=true;
    }
  }
}
