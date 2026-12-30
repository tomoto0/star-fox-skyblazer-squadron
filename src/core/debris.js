import { airframeParts, selectPart, TornAlloy } from '../refit/salvage.mjs';
import * as THREE from 'three';
import { rand, TAU } from './util.js';

// Share the eight Blender geometries across the pool. Each fragment can
// retain a separate hull colour and temperature as it tumbles away.
const POOL = 96;

export class Debris {
  constructor(scene) {
    this.scene = scene;
    this.budgetScale = 1.0;
    this._head = 0;
    this.parts=airframeParts();
    this.active = [];
    this.pool = [];

    for (let i=0;i<POOL;i++) {
      const m=new THREE.Mesh(this.parts.armor,new TornAlloy());
      m.visible = false;
      m.frustumCulled = false;
      m.userData = { vel: new THREE.Vector3(), ang: new THREE.Vector3(), life: 0, maxLife: 1, drag: 0.7, grav: -46, base: 1 };
      scene.add(m);
      this.pool.push(m);
    }
  }

  setBudget(scale = 1.0) {
    this.budgetScale = Math.max(0.25, Math.min(1.0, scale));
  }

  /** spray fragments from a destroyed target */
  burst(x, y, z, opts = {}) {
    const count = Math.max(2, Math.round((opts.count ?? 6) * this.budgetScale));
    const maxActive = Math.max(16, Math.round(POOL * this.budgetScale));
    const scale = opts.scale ?? 1;
    const spd = opts.speed ?? 1;
    const color = opts.color ?? 0x9aa0ac;
    for (let i = 0; i < count; i++) {
      if (this.active.length >= maxActive) break;
      let m = null;
      for (let k = 0; k < POOL; k++) {
        const cand = this.pool[(this._head + k) % POOL];
        if (!cand.visible) { m = cand; this._head = (this._head + k + 1) % POOL; break; }
      }
      if (!m) break;
      const hull=opts.hull;
      const part=selectPart(hull?.family,opts.ground,i);
      m.geometry=this.parts[part];
      m.visible = true;
      m.position.set(x + rand(-2.2, 2.2), y + rand(-2.0, 2.0), z + rand(-2.0, 2.0));
      const fragile=part==='glass'||part==='board';
      const base=scale*rand(.73,1.29)*(i===0?1.2:fragile?.66:i>=6?.61:.94);
      m.scale.setScalar(base);
      m.rotation.set(rand(TAU), rand(TAU), rand(TAU));
      m.material.color.set(hull?.paint??color);
      m.material.emissive.setHex(hull?.heat??0xff7224);
      m.material.emissiveIntensity=1.39;
      const a = rand(TAU), el = rand(-0.35, 1.05), s = rand(30, 74) * spd;
      const u = m.userData;
      // Forward +Z bias lets burning wreckage fly dramatically past the cockpit!
      u.vel.set(Math.cos(a) * Math.cos(el) * s, Math.sin(el) * s + rand(8, 30), Math.sin(a) * Math.cos(el) * s + (opts.vzBias ?? 22));
      u.ang.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
      u.life = u.maxLife = rand(0.95, 1.85);
      u.base = base;
      u.grav=-46; u.drag=.7; u.surface=null;
      // Spindles keep spinning while light glazing flutters and slows.
      if(part==='rotor')u.ang.set(1.2,-1.6,17);
      else if(part==='wing'||part==='spar')u.ang.multiplyScalar(.61);
      if (hull) {
        const orbit=opts.surface==='orbit';
        const side=(i%2?-1:1)*(opts.side??1);
        const span=(opts.radius??0)*(opts.ground?.34:.57);
        const v=opts.motion;
        m.position.x+=span*side;
        m.position.y=Math.max(1,m.position.y);
        u.vel.x=side*s*(.49+.36*Math.cos(a)**2)+(v?.x??0)*.68;
        u.vel.z=u.vel.z*.55+(v?.z??0)*.69;
        if(opts.ground)u.vel.y=18+Math.abs(Math.sin(a))*23;
        else u.vel.y=(i%3===0?-1:1)*s*.43+(v?.y??0)*.72;
        u.ang.z*=part==='rotor'?2.7:.86;
        u.grav=orbit?-1:-54;
        u.drag=orbit?.055:part==='wing'?.91:.39;
        u.surface=orbit?null:opts.surface;
        u.primary=!opts.ground && i===0;
        u.life=u.maxLife=1.26+.63*Math.sin(a)**2;
      }
      if(fragile && u.surface)u.drag=1.37;
      this.active.push(m);
    }
  }

  clear() {
    for (const mesh of this.active) mesh.visible = false;
    this.active.length = 0;
  }

  update(dt,damageFX) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const m = this.active[i], u = m.userData;
      u.life -= dt;
      if (u.life <= 0) { m.visible = false; this.active.splice(i, 1); continue; }
      const dr = Math.exp(-u.drag * dt);
      u.vel.x *= dr; u.vel.z *= dr;
      u.vel.y = u.vel.y * dr + u.grav * dt;
      const oldY=m.position.y;
      m.position.addScaledVector(u.vel, dt);
      if(u.surface && m.position.y<=0) {
        // The leading piece makes a single secondary splash at the swept
        // intersection. Smaller parts submerge quietly.
        if(u.primary && m.position.z< -8) {
          m.position.addScaledVector(u.vel,-dt*(-m.position.y)/(oldY-m.position.y||1));
          m.position.y=0;
          damageFX?.contact(m.position,u.surface,false);
        }
        m.visible=false;this.active.splice(i,1);continue;
      }
      m.rotation.x += u.ang.x * dt;
      m.rotation.y += u.ang.y * dt;
      m.rotation.z += u.ang.z * dt;
      const k = u.life / u.maxLife;                  // 1 -> 0
      m.material.emissiveIntensity = 1.39*k**5;
      if (k < 0.3) m.scale.setScalar(u.base * (k / 0.3));   // shrink out (keeps depth-correct, no alpha)
    }
  }
}
