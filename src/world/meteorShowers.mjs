import * as T from 'three';
import { CRUISE, PLAYER_Z } from '../game/drive.mjs';
import { crossesSphere } from './migration.mjs';

// s is measured along the same 300-unit section as the gate or animal.
// A short approach has a runway before its tunnel and open air after its
// visitor. Leave the intervening passage and the actual boss arena alone.
export function showerPlan(wave, n, boss, portal, traps) {
  const first = traps[0];
  let s, lead;
  if (n === 0 && !first) {
    s = boss ? 270 : 207 + (wave * 13) % 34;
    lead = boss ? 78 : 108;
  } else if (first?.shape.wild && (boss || wave > 2) && !portal) {
    // Start only after the tail (42 units behind the encounter) is clear.
    s = first.s + (boss ? 139 : 126);
    lead = 78;
  } else if (!boss && !first && (n === 4 || n === 8 || n === 10)) {
    s = portal ? 255 : 153 + (wave * 29 + n * 7) % 65;
    lead = portal ? 83 : 102;
  } else if (!boss && n === 8 && first && !portal && traps.length === 1 && wave >= 22) {
    // Even in the dense final waves there is room after a single vent.
    s = 266;
    lead = 82;
  } else return null;
  const damage = wave <= 3 ? 6 : wave <= 12 ? 8 : 10;
  return { kind:'shower', s, lead, radius:wave <= 3 ? 3.8 : 4.6,
    shape:{label:'METEOR SHOWER', hint:'BOOST / BRAKE', damage},
    side:(wave + Math.floor(n / 2)) % 2 === 0 ? 1 : -1, spread:17 + wave % 5 };
}

// The three stones share geometry, material and one clock. Only their solid
// cores collide. The plasma and the amber descent cues are light effects.
export function plasma(clock) {
  return new T.ShaderMaterial({
    uniforms:{clock}, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 st;
      uniform float clock;
      void main() {
        st=uv;
        vec3 p=position;
        p.x+=.06*uv.y*sin(uv.y*12.-clock*11.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform float clock;
      void main() {
        float v=st.y, angle=6.283185*st.x;
        float f=.52+.26*sin(11.*angle+v*22.-clock*21.)
                    +.20*sin(angle*19.-v*31.+clock*17.);
        float heat=(1.-v)*(.48+.74*f);
        vec3 c=mix(vec3(1.,.10,.012),vec3(1.,.94,.54),heat*heat);
        gl_FragColor=vec4(c,heat*smoothstep(.01,.15,v)*(1.-smoothstep(.35,.98,v)));
        #include <colorspace_fragment>
      }`,
  });
}

export class MeteorShower {
  constructor(scene, stone, material) {
    this.root = new T.Group();
    this.root.name = 'Meteor shower';
    scene.add(this.root);
    this.clock = material.uniforms.clock;
    const trail = new T.ConeGeometry(1,1,24,10,true).translate(0,.5,0);
    const fire = plasma(this.clock);
    const chevron = new T.BufferGeometry();
    chevron.setAttribute('position',new T.Float32BufferAttribute([
      -4,2,0, 0,0,0, 0,-1.2,0, -4,2,0, 0,-1.2,0, -4,1,0,
       4,2,0, 4,1,0, 0,-1.2,0, 4,2,0, 0,-1.2,0, 0,0,0,
    ],3));
    this.signal = new T.MeshBasicMaterial({ color:0xffb344, fog:false,
      transparent:true, depthWrite:false, side:T.DoubleSide, toneMapped:false });
    this.stones = [0,-1,1].map(lane => {
      const core = new T.Mesh(stone,material);
      const tail = new T.Mesh(trail,fire);
      const cue = new T.Mesh(chevron,this.signal);
      this.root.add(core,tail,cue);
      return {lane,core,tail,cue,previous:new T.Vector3()};
    });
    this.hide();
  }

  hide() {
    this.root.visible = false;
    this.event = null;
  }

  show(event, ahead, player) {
    this.event = event;
    this.root.visible = true;
    this.struck = 0;
    this.fired = false;
    this.ahead = ahead;
    this.elapsed = 0;
    // Lock the corridor once at the warning. Do not chase changes of
    // altitude, lateral movement or subsequent changes of throttle.
    event.x = player.x;
    event.y = player.y;
    this.duration = ahead / CRUISE;
    for (const rock of this.stones) {
      const lane = rock.lane * event.side;
      rock.radius = event.radius * (lane === 0 ? 1 : .77);
      rock.core.scale.setScalar(rock.radius);
      rock.tail.scale.set(rock.radius*1.17,rock.radius*7.5,rock.radius*1.17);
      rock.tail.rotation.z = -.17 * event.side;
      rock.core.visible = rock.tail.visible = true;
      rock.cue.position.set(event.x + lane * event.spread, event.y + 10, 0);
    }
    this.advance(0,0);
    for (const rock of this.stones) rock.previous.copy(rock.core.position);
  }

  advance(dt, step) {
    const e = this.event;
    // Rail motion is distance based. Gravity continues in simulation
    // seconds even while braking. During pause neither clock advances.
    this.ahead -= step;
    this.elapsed += dt;
    this.clock.value = this.elapsed;
    const remaining = this.duration - this.elapsed;
    const z = PLAYER_Z - this.ahead;
    this.signal.opacity = .7 + .28*Math.cos(this.elapsed*16);
    let live = false;
    for (const rock of this.stones) {
      const {core,tail,cue,lane,radius,previous} = rock;
      previous.copy(core.position);
      const t = remaining + lane * .085;
      const h = t * (37 - 6*t);
      core.position.set(cue.position.x + e.side*.17*h,e.y+h,z - lane*4);
      core.rotation.set(2.1*t + lane,3.8*t - lane,1.6*t);
      tail.position.copy(core.position);
      cue.visible = remaining > .26 && this.ahead > 19;
      cue.position.z = core.position.z;
      // Keep the last sweep through the surface, even on a slow frame.
      core.visible = previous.y >= -radius || core.position.y >= -radius;
      tail.visible = core.visible;
      live ||= core.visible;
    }
    if (!live || this.ahead < -58) this.hide();
  }

  // A braking pilot sees the fragments fall into the landscape ahead.
  // Test the crossing once, without shortening the collision sweep or
  // letting the impact issue damage, loot, or another hazard warning.
  land(particles,zone,floor) {
    if(floor==='orbit')return;
    for(const {core,previous} of this.stones){
      const p=core.position;
      if(previous.y<=0 || p.y>0 || p.z>PLAYER_Z+6)continue;
      const t=previous.y/(previous.y-p.y);
      const x=T.MathUtils.lerp(previous.x,p.x,t);
      if(floor==='water'){
        particles.splash(x,p.z);
        particles.emit(x,.6,p.z,{count:11,life:.72,speed:11,vy:17,gravity:-46,
          size:1.8,color:0xe7fcff,color2:0x65c1ec});
      } else particles.zoneResidue(x,.58,p.z,zone,false);
      particles.wash?.burst(x,p.z,floor,false);
    }
  }

  contact(x0,y0,z0,x,y,z,pad=2.3) {
    if (!this.event) return false;
    for (const {core,previous,radius} of this.stones) {
      if (core.visible && crossesSphere(previous,core.position,x0,y0,z0,x,y,z,radius+pad))
        return true;
    }
    return false;
  }
}
