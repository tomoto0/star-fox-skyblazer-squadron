import { bankLimit, clearWingProbe } from '../game/contact.mjs';
import { COMMS } from '../core/radio.mjs';
import * as THREE from 'three';
import { buildArwing } from './shipFactory.js';
import { chooseBreak, leadContact, bombGroup, targetCost, restoreShield, underPursuit } from '../game/support.mjs';
import { SUPPORT_SPEED, supportLane, coverLane, coverPoint, coverCandidate } from '../game/ordnance.mjs';
import { squadLane } from '../world/passes.mjs';
import { routeAt } from '../world/route.mjs';
import { audio } from '../core/audio.js';
import { dotTexture, rand, pick, clamp, damp, TAU, _v1 } from '../core/util.js';
import { PLAYER_Z } from './player.js';

/* Star Fox-style wingmates — each with a distinct airframe variant, contrails,
 * and self-driving patrol AI flying visibly alongside the player in formation. */

const TRAIL_LEN = 18;

const TEAM = [
  { // VEGA — cobalt forward-swept hunter: low, fast, sweeps close across the front
    name: 'VEGA', variant: 'hunter', wing: 0x2b74e8, darkWing: 0x183c82, engine: 0x5ae0ff, color: 0x66d9ff, role: 'point',
    yBand: [10, 48], zBand: [-86, -34], xStyle: 'sweep', wpInt: [1.3, 2.4], pace: 2.8,
    weaveX: 12, weaveY: 5, weaveFx: 1.9, weaveFy: 2.3,
    engageChance: 0.80, fireGap: [0.42, 0.78], burstChance: 0.55,
    bombCd: [15, 24], special: 'barrage', specialCd: [12, 19],
  },
  { // NOVA — emerald twin-boom guardian: mid altitude, disciplined flank cover
    name: 'NOVA', variant: 'escort', wing: 0x2eb864, darkWing: 0x196838, engine: 0x7affb2, color: 0x8bffb0, role: 'escort',
    yBand: [12, 42], zBand: [-58, -20], xStyle: 'weave', wpInt: [1.8, 3.0], pace: 2.2,
    weaveX: 14, weaveY: 4, weaveFx: 1.1, weaveFy: 1.4,
    engageChance: 0.48, fireGap: [0.58, 1.05], burstChance: 0.34,
    bombCd: [20, 32], special: 'volley', specialCd: [15, 24],
  },
  { // KIT — golden gull-wing ace: high agile sweeps, dives & barrel-loop bomb runs
    name: 'KIT', variant: 'ace', wing: 0xebaa2c, darkWing: 0x996412, engine: 0xffe06b, color: 0xffd66b, role: 'cover',
    yBand: [26, 74], zBand: [-94, -40], xStyle: 'rove', wpInt: [1.2, 2.3], pace: 2.5,
    weaveX: 18, weaveY: 10, weaveFx: 1.2, weaveFy: 1.5,
    engageChance: 0.62, fireGap: [0.52, 0.95], burstChance: 0.52,
    bombCd: [10, 16], special: 'loopbomb', specialCd: [12, 18],
  },
];

// Compact IFF pennant. The squad panel retains the full pilot portraits.
function squadBadge(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(6,15,38,0.84)';
  ctx.beginPath();
  ctx.roundRect(5, 4, 182, 63, 16);
  ctx.fill();
  ctx.strokeStyle = '#' + color.toString(16).padStart(6,'0');
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath(); ctx.moveTo(68,71); ctx.lineTo(124,71); ctx.lineTo(96,94); ctx.fill();
  ctx.fillStyle = 'white'; ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center'; ctx.fillText(name,96,52);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent:true, depthTest:false, depthWrite:false, fog:false,
    toneMapped:false, sizeAttenuation:false
  }));
  sprite.scale.set(0.095,0.0475,1);
  sprite.renderOrder = 90;
  return sprite;
}

class Wingmate {
  constructor(scene, def) {
    this.scene = scene;
    this.def = def;
    this._courseLine = {};
    this._forkLane = {};
    this._aim = new THREE.Vector3();
    this._bombPoint = new THREE.Vector3();
    this._muzzle = new THREE.Vector3();
    this._barrel = 0;
    this.recharge = 0;
    this.previous = new THREE.Vector3();
    this.bossStation=def.role==='point' ? -57 : def.role==='escort' ? -39 : -75;
    this.station = def.role==='point' ? -79 : def.role==='escort' ? -52 : -105;
    this._slot=this.station;
    this._spread=7;
    this.name = def.name;
    this.color = def.color;
    this.mesh = buildArwing({ wing: def.wing, darkWing: def.darkWing, engine: def.engine, variant: def.variant });
    // Peer-sized squadron fighters so ally craft read boldly alongside the player!
    this.mesh.scale.setScalar(0.96);
    const {tipL,tipR,noseAnchor}=this.mesh.userData;
    this._probes=[tipL,tipR,noseAnchor].map(anchor=>({anchor,offset:new THREE.Vector3()}));
    scene.add(this.mesh);

    this.badge = squadBadge(this.name, this.color);
    this.badge.position.set(0, 7.7, 0);
    this.mesh.add(this.badge);

    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTexture(), color: 0xff3b52, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.marker.scale.setScalar(7.5);
    this.mesh.add(this.marker);
    this.marker.position.set(0, 4.8, 0);

    this._buildTrails();

    this.phase = rand(TAU);
    this.danger = 0; this.hidden = 0; this.requestedCover=false;
    this.state = 'form'; this.engageT = 0; this.fireCd = 0;
    this.x = rand(-65, 65);
    this.y = clamp((def.yBand[0] + def.yBand[1]) / 2, 10, 72);
    this.z = PLAYER_Z + (def.zBand[0] + def.zBand[1]) / 2;
    this.wp = new THREE.Vector3(this.x, this.y, this.z);
    this.wpT = rand(0, 1.2);
    this.bombCd = this.specialCd = 0;
    this._loopT = 0;
    this.hp = 100; this.maxHp = 100;
    this.damageCooldown = 0;
    this.damageFlash = 0;
    this.targetedBy = 0;
    this.lastDamage = '';
    this.lastComms = {};
    this.vx = 0; this.vy = 0; this.vz = 0;
    this._avoidBank = 0;
    this._burst=null;
    this._break={remaining:0,cooldown:0,x:0,y:0};
    this._salvoTargets=new Set();
    this.coverCd=0;
  }

  _buildTrails() {
    this.trails = [];
    for (const tip of [this.mesh.userData.tipL, this.mesh.userData.tipR]) {
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(TRAIL_LEN * 2 * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const alphaArr = new Float32Array(TRAIL_LEN * 2);
      geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));
      const idx = [];
      for (let i = 0; i < TRAIL_LEN - 1; i++) {
        const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
        idx.push(a, b, c, b, d, c);
      }
      geo.setIndex(idx);
      const col = new THREE.Color(this.color).lerp(new THREE.Color(0xffffff), 0.68);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uColor: { value: col }, uOpacity: { value: 0.42 } },
        vertexShader: `attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA * uOpacity); }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.trails.push({ tip, mesh, hist: [] });
    }
  }

  _setTrailsVisible(v) {
    for (const tr of this.trails) {
      tr.mesh.visible = v;
      if (!v) tr.hist.length = 0;
    }
  }

  _updateTrails() {
    for (const tr of this.trails) {
      tr.mesh.visible = this.mesh.visible;
      if (!this.mesh.visible) continue;
      tr.tip.getWorldPosition(_v1);
      tr.hist.unshift({ x: _v1.x, y: _v1.y, z: _v1.z });
      if (tr.hist.length > TRAIL_LEN) tr.hist.pop();
      const pa = tr.mesh.geometry.attributes.position.array;
      const aa = tr.mesh.geometry.attributes.aAlpha.array;
      for (let i = 0; i < TRAIL_LEN; i++) {
        const p = tr.hist[Math.min(i, tr.hist.length - 1)];
        const w = 0.08 + (i / TRAIL_LEN) * 0.65;
        pa[i * 6] = p.x; pa[i * 6 + 1] = p.y - w / 2; pa[i * 6 + 2] = p.z + i * 1.15;
        pa[i * 6 + 3] = p.x; pa[i * 6 + 4] = p.y + w / 2; pa[i * 6 + 5] = p.z + i * 1.15;
        const a = 1 - i / TRAIL_LEN;
        aa[i * 2] = aa[i * 2 + 1] = a * a;
      }
      tr.mesh.geometry.attributes.position.needsUpdate = true;
      tr.mesh.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }

  get pos() { return this.mesh.position; }

  comms(game, category, dur = 2.4) {
    if (game.state!=='playing') return '';
    // Never queue stale combat chatter over a rescue or a route hint.
    const urgent=['danger','rescued','retreat'].includes(category);
    if (!urgent && !game.flightRadio.offerChat(category)) return '';
    const options = COMMS[category]?.[this.name] ?? [];
    if (!options.length) return '';
    const fresh = options.filter((line) => line !== this.lastComms[category]);
    const original = pick(fresh.length ? fresh : options);
    const text = category==='ambient' || category==='kill' || category==='rejoin'
      ? game.flightRadio.field.chatter(category,this.name,original).text
      : original;
    this.lastComms[category] = text;
    game.hud.say(this.name, text, dur, urgent);
    return text;
  }

  shotDown(game) {
    if (this.hidden > 0) return;
    this.danger = 0;
    this._burst=null;
    this.engaged=null;
    this.targetedBy=0;
    this.mesh.visible=false;
    this._setTrailsVisible(false);
    this.marker.material.opacity = 0;
    this.hidden = rand(8, 12);
    this.hp = 6;
    game.particles.explosion(this.x, this.y, this.z, false);
    this.comms(game, 'retreat', 2.8);
  }

  get statusState() {
    return this.hidden > 0 ? 'down' : this.danger > 0 ? 'danger' : this.targetedBy > 0 ? 'targeted' : 'ok';
  }

  takeDamage(amount, game, source = 'enemy') {
    if (this.hidden > 0 || this.damageCooldown > 0 || this.hp <= 0) return false;
    const wasHealthy=this.hp>this.maxHp*.35;
    this.hp = Math.max(0, this.hp - Math.max(1, amount));
    this.damageCooldown = 0.22;
    this.recharge = 4;
    this.damageFlash = 0.28;
    this.lastDamage = source;
    if (this.hp <= 0) this.shotDown(game);
    else if (wasHealthy && this.hp<=this.maxHp*.35) game.flightRadio.signal('wounded',this.name);
    return true;
  }

  // Hold the same channel until the tail has cleared the last spur.
  _fork(game,lead=0) {
    const chunk=game.terrain.passChunkAt(this.z-lead);
    const pass=chunk?.userData.pass;
    if (!pass || chunk.position.z+pass.z-this.z>56) return null;
    return squadLane(pass,this.def.role,this._forkLane);
  }

  _gun() {
    return this.mesh.userData.weaponPods[this._barrel].muzzle.getWorldPosition(this._muzzle);
  }

  _fire(proj,game,size,cover=false) {
    const from=this._muzzle;
    if (!proj.fireAlly(from,this._aim,this.color,cover)) return false;
    this._barrel^=1;
    this.gunKick=1;
    if (size>0) {
      game.particles.muzzle(from.x,from.y,from.z,size,this.color);
      audio.allyLaser();
    }
    return true;
  }

  _clearShot(game,point) {
    const from=this._muzzle;
    return supportLane(game,from,point,from.distanceTo(point)/SUPPORT_SPEED,this._scroll);
  }

  _track(e,game) {
    return leadContact(this._gun(),e,this._dt,this._aim) && this._clearShot(game,this._aim);
  }

  _target(enemies,game,exclude=null) {
    let best=null, cost=this.def.role==='cover'?280:230;
    for (const e of enemies.list) {
      if (!e.alive || e.dying || exclude?.has(e)) continue;
      const p=e.mesh.position;
      if (p.z>this.z-10 || p.z< -360) continue;
      let score=targetCost(this,e);
      if (e===this.engaged) score-=14;
      for (const w of game.wingmates.list) {
        if (w!==this && w.hidden<=0 && (w.engaged===e || w._burst?.target===e)) score+=24;
      }
      if (score<cost && this._track(e,game)) { best=e; cost=score; }
    }
    return best;
  }

  // Prioritise an ally under missile lock. At the HUD's red shield
  // threshold NOVA can also cover the pilot on the approach to a boss.
  _cover(game,proj,scroll) {
    if (this.def.role!=='escort' || this.danger>0 || this.coverCd>0) return false;
    // Scan independently of ordinary bursts. Do not spend every frame
    // rescanning the entire pool when the sky is empty.
    this.coverCd=.09;
    const origin=this._gun();
    const alert=game.hp<game.maxHp*.30;
    let best=Infinity;
    for (const b of proj.ebullets) {
      if (!coverCandidate(b,game.boss?.alive,alert)) continue;
      const t=coverPoint(origin,b,scroll,_v1);
      const priority=b.targetWingmate?t:t+.32;
      if (priority>=best || !coverLane(game,origin,_v1,b,t,scroll)) continue;
      best=priority;
      this._aim.copy(_v1);
    }
    if (!Number.isFinite(best) || !this._fire(proj,game,.58,true)) return false;
    this.coverCd=game.boss?.alive ? .78 : 2.4;
    this._burst=null;
    this.fireCd=Math.max(this.fireCd,.46);
    return true;
  }

  _bossSupport(game,proj) {
    const b=game.boss;
    if (!b?.alive || this.danger>0 || b.offscreen) return false;
    const aim=this._aim, origin=this._gun();
    let best=Infinity;
    const side=this.def.role==='point' ? -1:1;
    for (const w of b.weakpoints) {
      if (!w.alive || !w.active) continue;
      const v=w.worldPos(_v1);
      if (v.z>this.z-24 || v.z<-355 || v.y<0) continue;
      const bias=this.def.role==='cover' ? (v.y-b.pos().y)*.85 : side*(v.x-b.pos().x)*.65;
      const cost=origin.distanceTo(v)-bias;
      if (cost<best && this._clearShot(game,v)) {best=cost;aim.copy(v);}
    }
    if (!Number.isFinite(best) || !this._fire(proj,game,.58)) return false;
    this.fireCd=rand(.78,1.22);
    return true;
  }

  update(dt, player, enemies, proj, game) {
    this.previous.set(this.x,this.y,this.z);
    this._dt=dt;
    this._scroll=game.terrain._scrollStep/Math.max(dt,.001);
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt);
    if (this.danger>0 && !underPursuit(this,enemies.list)) this.danger=0;
    this.recharge = Math.max(0,this.recharge-dt);
    restoreShield(this,dt);

    if (this.hidden > 0) {
      this.hidden -= dt;
      this.mesh.visible = false;
      this._setTrailsVisible(false);
      if (this.hidden > 0) return;
      // A repair may finish inside a different tunnel. Rejoin at a safe
      // station before showing the aircraft or restarting the trail.
      this.formUp(game);
      this._setTrailsVisible(true);
      this.comms(game, 'rejoin', 2.4);
    }
    this.mesh.visible = true;
    const t = game.terrain.time;
    const d = this.def;

    const defensive=this.danger>0 || this.hp<=this.maxHp*.35;
    if (this.state === 'form') {
      this.engageT -= dt;
      if (this.engageT <= 0) {
        this.engageT = rand(1.3, 3.0);
        if (!defensive && Math.random() < d.engageChance) {
          this.engaged = this._target(enemies, game);
          if (this.engaged) { this.state = 'engage'; this.engageDur = rand(2.2, 3.8); }
        }
      }
    } else {
      this.engageDur -= dt;
      if (!this.engaged || !this.engaged.alive || this.engaged.dying || this.engaged.mesh.position.z>this.z-10 || this.engageDur <= 0 || defensive) {
        this.state = 'form'; this.engaged = null;
      }
    }

    let tx, ty, tz, lag;
    const floorMin = Math.max(8.5, (game?.zone?.floorY ?? 0) + 8.5);
    if (this.state === 'engage' && this.engaged) {
      const ep = this.engaged.mesh.position;
      tx = clamp(ep.x + Math.sin(t * 3 + this.phase) * 14, -155, 155);
      ty = clamp(ep.y + (d.role === 'cover' ? 9 : 2+4*Math.sin(t*2.2+this.phase)), floorMin, 92);
      tz = clamp(ep.z + 32, PLAYER_Z + d.zBand[0] - 20, PLAYER_Z - 8);
      lag = d.pace * 1.75;
    } else {
      this.wpT -= dt;
      if (this.wpT <= 0) { this.wpT = rand(d.wpInt[0], d.wpInt[1]); this._pickWaypoint(player, game); }
      tx = this.wp.x + Math.sin(t * d.weaveFx + this.phase) * d.weaveX;
      ty = clamp(this.wp.y + Math.sin(t * d.weaveFy + this.phase * 1.7) * d.weaveY, floorMin, 92);
      tz = this.wp.z + Math.sin(t * 0.7 + this.phase) * 6;
      lag = d.pace;
    }

    // Shift the escort screen towards the threatened flank.
    if (d.role==='escort') {
      const ally=game.wingmates.list.find(w=>w!==this && w.hidden<=0 && w.danger>0);
      const anchor=ally ? .58*player.x+.42*ally.x : player.x;
      const side=ally ? Math.sign(ally.x-player.x)||1 : player.x>114 ? -1 : 1;
      const flank=clamp(anchor+side*(ally?16:34),-156,156);
      const weight=ally ? .78 : this.state==='engage' ? .48 : .74;
      tx+=(flank-tx)*weight;
      ty+=((ally?ally.y:player.y)+7-ty)*weight;
      lag=Math.max(lag,3.8);
    } else if (d.role==='point') {
      ty=Math.min(ty,this.state==='engage'?51:36);
    } else {
      ty=Math.max(ty,this.state==='engage'?38:44);
    }
    if (defensive) {
      const side=d.role==='point'?-1:1;
      tx=clamp(player.x+side*36+18*Math.sin(3*t+this.phase),-144,144);
      ty=clamp(player.y+(d.role==='cover'?29:9)+10*Math.sin(t*2.7+this.phase),floorMin+6,84);
      lag=4.5;
    }

    if (!defensive && game.boss?.alive && this.state==='form' && !game.boss.offscreen) {
      const hull=game.boss.segs?.[0]?.position ?? game.boss.pos();
      const escort=d.role==='escort';
      const side=d.role==='point' || (escort && player.x>114) ? -1 : 1;
      const range=escort ? 34 : 70+14*Math.cos(t*1.7+this.phase);
      const anchor=escort ? player.x : hull.x*.52;
      tx=clamp(anchor+side*range,-148,148);
      ty=clamp((escort ? player.y:hull.y)+(d.role==='cover'?26:6)+10*Math.sin(t*1.9+this.phase),16,99);
      tz=this.station;
      lag=4.8;
    }

    // ---- Predictive 3D obstacle avoidance (rocks, cliffs, arches, towers & artificial structures) ----
    let avoidX = 0, avoidY = 0, avoidWeight = 0;
    let leftBank=-188, rightBank=188;
    const polar=game.zone.id==='ice';
    const route = routeAt(game, this.z);
    if (game?.forEachWorldObstacle) {
      game.forEachWorldObstacle((cx, cy, cz, rh, hy, damage, obstacle) => {
        const dzAhead = this.z - cz;
        if (obstacle?.userData.collide?.bank) {
          // A lower shelf is not a safe perch under the next ice layer.
          const edge=bankLimit(cx,rh,dzAhead);
          if (cx<0) leftBank=Math.max(leftBank,-edge);
          else rightBank=Math.min(rightBank,edge);
          return;
        }
        // Check the upcoming bank, including the nose of a diving jet.
        const look=clamp((dzAhead-rh-9)/90,0,.19);
        const px=this.x+this.vx*look, py=this.y+this.vy*look;
        if (dzAhead < -rh-11 || dzAhead > rh+80) return;
        const padH = rh + 19;
        const dx = px - cx;
        const absDx = Math.abs(dx);
        if (absDx >= padH) return;
        const minY = cy - hy - 8.5;
        const maxY = cy + hy + 11.5;
        if (py < minY || py > maxY) return;

        const zUrg = dzAhead >= 0 ? clamp(1 - dzAhead / 76, 0.14, 1) : clamp(1 + dzAhead / 20, 0.08, 1);
        const xUrg = clamp(1 - absDx / padH, 0.10, 1);
        const w = zUrg * (0.45 + 0.55 * xUrg);
        const topClearY = cy + hy + 10.5;
        // Climb gracefully over low rocks/decks; bank sharply toward the open route around tall cliffs/towers.
        if (topClearY <= 92 && (this.y >= cy + hy * 0.22 || (topClearY - this.y) < 17)) {
          avoidY += (topClearY - this.y + 9.5) * w * 2.3;
          const slipDir = absDx > 2.5 ? Math.sign(dx) : (Math.sign(route.center - cx) || (this.phase > Math.PI ? 1 : -1));
          avoidX += slipDir * 14 * w;
        } else {
          const dir = absDx > 3.2 ? Math.sign(dx) : (Math.sign(route.center - cx) || (this.phase > Math.PI ? 1 : -1));
          avoidX += dir * (padH - absDx + 20) * w * 2.7;
          if (this.y < floorMin + 9) avoidY += 15 * w;
        }
        if (w > avoidWeight) avoidWeight = w;
      },polar ? this.z-185 : undefined);
    }
    avoidX = clamp(avoidX, -145, 145);
    avoidY = clamp(avoidY, -46, 84);

    const closing = clamp(game.terrain._scrollStep/Math.max(dt,.001)-this.vz,0,130);
    const line=game.terrain.wingLine(this.z,this._courseLine,closing*.12);
    const fork=this._fork(game);
    // An escort can be far out over a bank on entry. Start the turn
    // before the first shoulder, while still steering around local props.
    const approach=!fork && !line && this._fork(game,clamp(closing*1.25,54,135));
    const evade=this._break;
    evade.cooldown-=dt;
    evade.remaining-=dt;
    if (fork || line || approach || avoidWeight>.12) evade.remaining=0;
    else {
      // The shooter may have flown past while its missile is still live.
      if (evade.cooldown<=0) {
        evade.cooldown=chooseBreak(this,proj.ebullets,this._scroll,floorMin,evade)?1.6:.09;
      }
      if (evade.remaining>0) {
        tx=evade.x; ty=evade.y; lag=8;
      }
    }
    if (fork) {
      tx=fork.x;
      ty=fork.y;
      tz=this.station;
      lag=7.5;
      avoidWeight=1;
      // Both channels have pre-cleared wingspans. The adjacent stack of
      // rock slices must not steer a fighter back across the centre ridge.
      avoidX=avoidY=0;
    } else if (line) {
      // Compress to a staggered flight at the mouth. Leave wingtip and
      // banking room at the tightest bend, then resume the pilot's patrol.
      const side=d.role==='cover' ? 0 : d.role==='point' ? -1 : 1;
      if (line!==this._courseLine) avoidX=avoidY=0;
      tx=line.x + side*Math.min(16,(line.w-13)*.50);
      ty=line.y + (side ? -.11 : .24)*line.h;
      tz=this.station;
      lag=10;
      avoidWeight=1;
    } else {
      if (approach) {
        tx=approach.x;
        ty=approach.y;
        tz=this.station;
        lag=5.5;
        avoidWeight=Math.max(avoidWeight,.56);
      } else if (defensive || d.role==='escort') {
        // Returning to a pilot exploring a side base must not drag the
        // whole escort onto the outer face of a cliff.
        const edge=route.halfWidth+12;
        tx=clamp(tx,route.center-edge,route.center+edge);
      }
      // Keep separation during converging attacks outside the corridor.
      for (const other of game.wingmates.list) {
        if (other===this || other.hidden>0) continue;
        if (Math.abs(this.x-other.x)<32 && Math.abs(this.y-other.y)<14 &&
            Math.abs(this.z-other.z)<23) {
          tz=this.station;
          ty+=Math.sign(other.station-this.station)*9;
          lag=Math.max(lag,5);
        }
      }
    }
    const lane=game.hazards.evade(this.x,this.z,d.role==='point'?-1:1,tx,
      !!(fork || line && game.terrain.courseAt(this.z)));
    if(lane!==tx){tx=lane;avoidWeight=1;lag=Math.max(lag,8);}
    if (polar) {
      // Limit the desired track before integrating velocity. Even an
      // engaged hunter has to turn back short of the cliff face.
      const goal=clamp(tx,leftBank,rightBank);
      if (goal!==tx || this.x<leftBank+8 || this.x>rightBank-8) {
        tx=goal;
        lag=Math.max(6,lag);
        avoidWeight=1;
        avoidX=clamp(avoidX,(leftBank-tx)*lag/1.45,(rightBank-tx)*lag/1.45);
      }
    }
    const baseMaxV = (52 + d.pace * 16) * (this.state === 'engage' ? 1.12 : 1);
    const maxV = baseMaxV * (1 + avoidWeight * 0.52);
    let resp = line || fork ? 23 : 5 + avoidWeight * 8.5;
    let aimX=clamp((tx-this.x)*lag+avoidX*1.45,-maxV,maxV);
    let aimY=clamp((ty-this.y)*lag+avoidY*1.45,-maxV*.82,maxV*.85);
    if (polar && !fork && line===this._courseLine && line.entryDistance>24) {
      // Guide the turn progressively. Applying maximum horizontal AND
      // vertical speed on the first tick of capture snapped the bank.
      const blend=clamp((line.entryDistance-24)/92,0,1);
      const scale=Math.min(1,(maxV*(1-.28*blend))/Math.max(1,Math.hypot(aimX,aimY)));
      aimX*=scale; aimY*=scale;
      resp-=15*blend;
    }
    this.vx=damp(this.vx,aimX,resp,dt);
    this.vy=damp(this.vy,aimY,resp,dt);
    // Each pilot gets depth to surge or brake without entering a peer's
    // tail during a crossing. Lateral and altitude patrols remain independent.
    // Tighten the formation before the boss emerges. The serpent can
    // surge to -82 on boost, closer than the other hulls.
    const inbound=game.waveSpec.boss && !game.bossSpawned && game.waveTimer>=game.waveSpec.bossAt-1;
    const compact=game.boss?.alive || inbound;
    const station=compact ? this._battleDepth(game) : this.station;
    this._slot=damp(this._slot,station,4,dt);
    this._spread=damp(this._spread,compact?2:7,5,dt);
    const spread=this._spread;
    tz=clamp(tz,this._slot-spread,this._slot+spread);
    this.vz = damp(this.vz, clamp((tz - this.z) * lag, -baseMaxV * 0.6, baseMaxV * 0.6), 12, dt);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.z=clamp(this.z+this.vz*dt,this._slot-spread,this._slot+spread);

    this.x = clamp(this.x, -188, 188);
    this.y = clamp(this.y, floorMin, 96);
    this.mesh.position.set(this.x, this.y, this.z);

    this._avoidBank = damp(this._avoidBank, clamp(-avoidX * 0.0095, -0.72, 0.72), 8, dt);
    const bank = clamp(-this.vx * 0.0075 + this._avoidBank, -1.18, 1.18) + Math.sin(t * 0.7 + this.phase) * 0.05;
    if (this._loopT > 0) this._loopT -= dt;
    const loop = this._loopT > 0 ? (1 - this._loopT / 0.9) * TAU : (d.role === 'cover' ? Math.sin(t * 0.4 + this.phase) * 0.35 : 0);
    this.mesh.rotation.set(clamp(this.vy * 0.0048, -0.48, 0.48), 0, bank + loop, 'ZYX');

    // Read the animated anchors just once, and only near a solid.
    let sampled=false;
    game.forEachWorldObstacle((cx,cy,cz,rh,hy,damage,obstacle)=>{
      const dx=this.x-cx, dz=this.z-cz;
      if (Math.abs(dz)>rh+13 || Math.abs(dx)>rh+14 || Math.abs(this.y-cy)>hy+14) return;
      if (!sampled) {
        for (const {anchor,offset} of this._probes)
          anchor.getWorldPosition(offset).sub(this.mesh.position);
        sampled=true;
      }
      const padY=hy+3.8, padR=rh+5.2;
      if (Math.abs(this.y-cy)<padY && dx*dx+dz*dz<padR*padR) {
        if (!obstacle?.userData.collide?.bank && this.y>=cy+hy*.42 && cy+padY<=95.4) {
          this.y=cy+padY+.6;
          this.vy=Math.max(this.vy,20);
        } else {
          const dirX=Math.abs(dx)>.4 ? Math.sign(dx) : Math.sign(route.center-cx)||1;
          const needX=Math.sqrt(Math.max(1,padR*padR-dz*dz))+1.4;
          this.x=clamp(cx+dirX*needX,-188,188);
          this.vx=dirX*Math.max(Math.abs(this.vx),48);
        }
      }
      for (const probe of this._probes)
        clearWingProbe(this,probe.offset,floorMin,cx,cy,cz,rh,hy);
    },this.z-13,this.z+13);
    if (sampled) this.mesh.position.set(this.x,this.y,this.z);
    // A fuselage correction can leave the high wing in a sloping roof.
    // Resolve one contact at a time, recomputing the actual anchors only
    // after movement. Bound the passes even if two surfaces oppose.
    game.terrain.avoidCourse(this,this.z,8);
    const ud = this.mesh.userData;
    const gg = ud.engineGlow;
    if (gg) for (const flare of gg.children) flare.scale.setScalar(flare.userData.glowSize * (0.88 + Math.sin(t * 8 + this.phase) * 0.1 + (this.state === 'engage' ? 0.14 : 0)));
    const plumes = ud.enginePlumes;
    if (plumes) {
      const pLen = 0.88 + Math.sin(t * 44 + this.phase) * 0.15 + (this.state === 'engage' ? 0.32 : 0);
      for (const pl of plumes) pl.scale.set(0.92, 0.92, pLen);
    }
    if (ud.turbineRing) ud.turbineRing.rotation.z += dt * (this.state === 'engage' ? 11.5 : 5.5);
    if (ud.enginePetals) for (const rig of ud.enginePetals) {
      for (const hinge of rig.children) {
        hinge.rotation.order = 'ZYX';
        hinge.rotation.y = damp(hinge.rotation.y, this.state === 'engage' ? .17 : -.04, 9, dt);
      }
    }
    for (const fin of ud.tailplanes) {
      const deflection = clamp(this.vy * .004 + this.vx * .003 * Math.sign(fin.scale.x), -.48, .48);
      fin.rotation.x = damp(fin.rotation.x, deflection, 11, dt);
    }
    if (ud.flapL && ud.flapR) {
      const rIn = clamp(this.vx / 95, -1, 1), pIn = clamp(this.vy / 80, -1, 1);
      ud.flapL.rotation.x = damp(ud.flapL.rotation.x, -pIn * 0.42 - rIn * 0.46, 12, dt);
      ud.flapR.rotation.x = damp(ud.flapR.rotation.x, -pIn * 0.42 + rIn * 0.46, 12, dt);
    }
    if (ud.radar) ud.radar.rotation.y+=dt*(this.coverCd>.12 ? 8.5 : 2.8);
    for (const plane of ud.canards) {
      const pitch=clamp(.0034*this.vy+.0018*this.vx*plane.scale.x,-.34,.34);
      plane.rotation.x=damp(plane.rotation.x,pitch,12,dt);
    }
    const brake=clamp(this.vz/32,0,1);
    for (const flap of ud.airBrakes) {
      flap.rotation.x=damp(flap.rotation.x,-.76*brake,10,dt);
      flap.userData.glowMat.emissiveIntensity=.12+brake*1.6;
    }
    if (ud.weaponPods) {
      this.gunKick = Math.max(0, (this.gunKick || 0) - dt * 11);
      for (const wp of ud.weaponPods) {
        const recoil=wp===ud.weaponPods[this._barrel] ? 0 : this.gunKick;
        wp.slide.position.z = recoil * 0.17;
        wp.muzzle.scale.setScalar(0.48 + 0.65 * recoil);
        wp.coilMat.emissive.setHex(this.color);
        wp.muzzle.material.color.setHex(this.color);
      }
    }

    this._updateTrails();

    this.fireCd -= dt;
    this.coverCd -= dt;
    // Use the current muzzle after steering, even for follow-up rounds.
    const covering=this._cover(game,proj,this._scroll);
    const burst=this._burst;
    if (burst && (burst.delay-=dt)<=0) {
      burst.delay+=burst.gap;
      if (!this._pulse(burst.target,game,proj,.68) || --burst.left<=0) this._burst=null;
    }
    if (this.fireCd<=0 && !this._burst && !covering) {
      const tgt=this._target(enemies,game);
      if (tgt && this._pulse(tgt,game,proj)) {
        if (Math.random()<d.burstChance) {
          this.fireCd=rand(1.6,2.5);
          this._burst={target:tgt,left:2+(Math.random()*2|0),delay:.08,gap:.08};
        } else {
          this.fireCd=rand(...d.fireGap)*(this.state==='engage' ? .72 : 1);
        }
      } else if (!this._bossSupport(game,proj)) this.fireCd=rand(.6,1.1);
    }

    this.bombCd -= dt;
    if (this.bombCd<=0 && !defensive && game.wingmates.bombDelay<=0) {
      const cluster = this._cluster(enemies);
      if (cluster && supportLane(game,this.mesh.position,cluster,0,0,2)) {
        this.bombCd = rand(d.bombCd[0], d.bombCd[1]);
        this.comms(game, 'bombRun', 2.0);
        game.wingmates.bombDelay=3;
        game.allyBomb(cluster);
      } else this.bombCd = rand(2, 4);
    }

    if (!covering && !defensive) this._trySpecial(dt,enemies,proj,game);

    if (this.danger > 0) {
      this.danger -= dt;
      // The HUD marks a pursuer instantly. Ask for help only if it
      // survives the first pass. Never queue a call behind a long briefing.
      if (!this.requestedCover && this.danger<5.95 && this.danger>2.6 &&
          !game.hud.radioBusy && (this.danger<5 || game.flightRadio.canChat())) {
        this.requestedCover=!!this.comms(game,'danger',3);
      }
      this.marker.material.color.setHex(0xff3b52);
      this.marker.material.opacity = 0.65 + Math.sin(performance.now() * 0.02) * 0.35;
      // A pressure window expires harmlessly. Only actual impacts can
      // force a withdrawal, even if the player left the chase unanswered.
      if (this.danger<=0) { this.danger=0; this.marker.material.opacity=0; }
    } else if (this.targetedBy > 0) {
      this.marker.material.color.setHex(0xffc55a);
      this.marker.material.opacity = 0.25 + Math.sin(performance.now() * 0.018) * 0.14;
    } else {
      this.marker.material.opacity = 0;
    }
    this.badge.visible = !game.terrain.traceCourse(player.mesh.position,this.mesh.position);
    this.badge.material.opacity = this.damageFlash > 0 || this.danger > 0 ? 1 : 0.78;
  }

  _battleDepth(game) {
    return game.wave===9 ? (this.def.role==='cover' ? -62 : this.def.role==='point' ? -47 : -32) : this.bossStation;
  }

  formUp(game) {
    this._spread=game.boss?.alive ? 2:7;
    this.z=this._slot=game.boss?.alive ? this._battleDepth(game):this.station;
    this.x=this.def.role==='point' ? -23 : this.def.role==='escort' ? 23 : 0;
    this.y=this.def.role==='cover' ? 39 : 21;
    const line=this._fork(game) ?? game.terrain.wingLine(this.z,this._courseLine);
    if (line) { this.x=line.x; this.y=line.y; }
    this.danger=0;
    this.targetedBy=0;
    this.marker.material.opacity=0;
    this.wp.set(this.x,this.y,this.z);
    this.coverCd=0;
    this._barrel=0;
    this.gunKick=0;
    this._avoidBank=0;
    this.engageT=0;
    this.requestedCover=false;
    this.wpT=.35;
    this.vx=this.vy=this.vz=0;
    this._loopT=0;
    this.engaged=null;
    this.state='form';
    this._burst=null;
    this._break.remaining=this._break.cooldown=0;
    this.previous.set(this.x,this.y,this.z);
    this.mesh.position.copy(this.previous);
    for (const tr of this.trails) tr.hist.length=0;
  }

  _pickWaypoint(player, game) {
    const d = this.def;
    const tz = PLAYER_Z + rand(d.zBand[0], d.zBand[1]);
    const route = routeAt(game, tz);
    const playerAnchor = player ? clamp(player.x * 0.55, -80, 80) : route.center;
    const anchorX = playerAnchor * 0.62 + route.center * 0.38;
    let x;
    if (d.xStyle === 'sweep') x = anchorX + (this.wp.x >= anchorX ? -1 : 1) * rand(42, 92);
    else if (d.xStyle === 'rove') x = anchorX + rand(-96, 96);
    else x = clamp(this.wp.x + rand(-68, 68), anchorX - 84, anchorX + 84);
    const corridorHalf = Math.max(46, route.halfWidth + 14);
    x = clamp(x, route.center - corridorHalf, route.center + corridorHalf);
    x = clamp(x, -150, 150);
    const minY = Math.max(d.yBand[0], (game?.zone?.floorY ?? 0) + 9.5);
    this.wp.set(x, rand(minY, Math.max(minY + 8, d.yBand[1])), tz);
  }

  _pulse(target,game,proj,size=.72) {
    return this._track(target,game) && this._fire(proj,game,size);
  }

  _trySpecial(dt,enemies,proj,game) {
    this.specialCd-=dt;
    if (this.specialCd>0 || this.danger>0 || this.hidden>0 || this._burst) return;
    const d=this.def;
    // Brief retry if the pass is empty or occluded, without a radio call.
    this.specialCd=1.2;
    if (d.special==='loopbomb') {
      if (game.wingmates.bombDelay>0 || this.bombCd>=d.bombCd[0] || game.terrain.courseAt(this.z,52)) return;
      const target=this._cluster(enemies);
      if (!target || !supportLane(game,this.mesh.position,target,0,0,2)) return;
      this._loopT=.9;
      this.bombCd=Math.max(this.bombCd,4);
      game.wingmates.bombDelay=3;
      game.allyBomb(target);
    } else {
      const target=this._target(enemies,game);
      if (!target) return;
      if (d.special==='barrage') {
        if (!this._pulse(target,game,proj)) return;
        this._burst={target,left:6,gap:.062,delay:.062};
      } else {
        // NOVA splits the volley between separate visible threats.
        const seen=this._salvoTargets;
        seen.clear();
        let next=target;
        while (next && seen.size<5) {
          if (!this._pulse(next,game,proj,seen.size?0:.95)) break;
          seen.add(next);
          next=this._target(enemies,game,seen);
        }
        if (!seen.size) return;
        seen.clear();
      }
      this.fireCd=Math.max(this.fireCd,.82);
    }
    this.specialCd=rand(...d.specialCd);
    this.comms(game,d.special,2.2);
  }

  _cluster(enemies) {
    return bombGroup(enemies.list,this.mesh.position,this._bombPoint);
  }
}

export class Wingmates {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.list = TEAM.map((d) => new Wingmate(scene, d));
    this.reset();
  }

  reset() {
    this._killLineT=0;
    this.bombDelay=0;
    this.chatTimer = rand(5, 9);
    this.eventTimer = rand(9, 14);
    for (const w of this.list) {
      w.danger = 0; w.hidden = 0; w.hp = w.maxHp; w._burst=null;
      w.recharge=0;
      w.fireCd=rand(.4,1.1);
      w.bombCd=rand(...w.def.bombCd);
      w.specialCd=rand(...w.def.specialCd)*.6;
      w._break.remaining=w._break.cooldown=0;
      w.damageCooldown = 0; w.damageFlash = 0; w.targetedBy = 0; w.lastDamage = ''; w.lastComms = {};
      w.marker.material.opacity = 0; w.mesh.visible = true; w.state = 'form'; w.engaged = null;
      w._setTrailsVisible(true);
    }
  }

  setVisible(v) {
    this._visible = v;
    for (const w of this.list) {
      const show = v && w.hidden <= 0;
      w.mesh.visible = show;
      w._setTrailsVisible(show);
    }
  }

  reportKill() {
    if (this._killLineT <= 0 && Math.random() < 0.5) {
      this._killLineT = rand(3, 6);
      const available = this.list.filter((w) => w.hidden <= 0 && w.danger <= 0);
      if (available.length) pick(available).comms(this.game, 'kill', 2.2);
    }
  }

  onEnemyKilled(enemy,fromPlayer) {
    const w=enemy?.forcedWingmate;
    if (!w || w.danger<=0 || w.hidden>0) return;
    w.danger=0;
    w.marker.material.opacity=0;
    if (!fromPlayer) return;
    w.hp=Math.min(w.maxHp,w.hp+12);
    this.game.addScore(300);
    if (this.game.mission) this.game.mission.rescues++;
    this.game.hud.callout('WINGMATE SAVED', '✈', '#8bffb0');
    if (w.requestedCover) w.comms(this.game,'rescued',2.8);
  }

  update(dt, player, enemies, proj) {
    this.bombDelay=Math.max(0,this.bombDelay-dt);
    for (const w of this.list) w.update(dt, player, enemies, proj, this.game);

    this.game.hud.setWingStatus(this._visible
      ? this.list.map((w) => ({ name: w.name, color: w.color, hp: w.hp, maxHp: w.maxHp, state: w.statusState, targetedBy: w.targetedBy }))
      : null);

    if (this.game.state!=='playing') return;
    this._killLineT=Math.max(0,this._killLineT-dt);
    this.chatTimer -= dt;
    if (this.chatTimer <= 0) {
      this.chatTimer = rand(10, 17);
      const available = this.list.filter((w) => w.hidden <= 0 && w.danger <= 0);
      if (available.length) pick(available).comms(this.game, 'ambient', 2.8);
    }

    this.eventTimer -= dt;
    const remaining=this.game.waveSpec.length-this.game.waveTimer;
    if (this.eventTimer<=0 && remaining>9 && !this.game.boss &&
        !this.game.rival?.active && !this.game.terrain.courseAt(PLAYER_Z,150)) {
      this.eventTimer = rand(10, 16);
      const avail = this.list.filter((w) => w.danger <= 0 && w.hidden <= 0);
      if (avail.length) {
        const w = pick(avail);
        w.danger = 7; w.state = 'form'; w.engaged = null;
        w.marker.material.opacity = 1;
        for (let i = 0; i < 2; i++) {
          // Leave room for the 48-unit muzzle safety limit and for the
          // pilot to see and break the attack before the first volley.
          const side=i?1:-1;
          enemies.spawn('lancer', {
            side, x:clamp(w.x+side*27,-140,140), y:clamp(w.y+side*8,12,76),
            z:w.z-122-i*23, speed:.72, fireCd:.82+i*.68,
            forcedWingmate:w, allyTarget:w,
          });
        }
        w.requestedCover=false;
        this.game.hud.alert(`⚠ COVER ${w.name} · AMBER CHEVRONS`, 1.8);
      }
    }
  }
}
