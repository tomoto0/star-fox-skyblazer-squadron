import { surface } from '../game/breakup.mjs';
import * as T from 'three';
import { MeteorShower, showerPlan } from './meteorShowers.mjs';
import { specimen } from './outcrops.mjs';
import { cascade } from './fountain.mjs';
import { crossing, crossingPose } from './migration.mjs';
import { Visitor } from './wildlife.mjs';
import { hazardContact,hazardPlan,hazardPose } from './hazardPath.mjs';

const tint=c=>new T.MeshBasicMaterial({color:c,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
function jet(uniforms) {
  const geo=new T.CylinderGeometry(.99,1,1,56,42,true);
  geo.translate(0,.5,0);
  return new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying vec2 st;
      varying float edge;
      void main(){
        vec3 p=position;
        st=uv;
        float a=atan(p.z,p.x);
        float rip=.06*sin(a*5.+p.y*12.-clock*9.)+.04*sin(a*9.-clock*7.-p.y*26.);
        float crown=smoothstep(.63,1.,p.y);
        p.xz*=.87+rip+.16*abs(cos(p.y*11.-clock*5.))+.24*crown-.14*sin(3.14*p.y);
        p.xz+=.10*vec2(sin(clock*6.+p.y*8.),cos(clock*7.+p.y*7.))*p.y;
        p.y+=crown*(.043*sin(a*6.+clock*8.)+.058*cos(a*11.-clock*4.));
        edge=abs((normalMatrix*normal).z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float clock,hot;
      varying vec2 st;varying float edge;
      void main(){
        float v=st.y-clock*.83, a=st.x*6.283185;
        float sheet=.54+.19*sin(a*17.+v*7.+sin(3.*a+v*27.))+.17*sin(31.*a-v*11.)+.10*cos(a*57.+v*56.);
        float streak=sin(a*47.+sin(v*52.+a*4.)+v*17.);
        float light=sheet+.29*(1.-edge)+.26*pow(1.-st.y,3.)+.09*streak;
        float foam=smoothstep(.63,1.,st.y);
        vec3 water=mix(vec3(.007,.12,.21),vec3(.46,1.27,1.59),smoothstep(.28,.99,light));
        water+=smoothstep(.82,1.,sheet+.12*streak+.33*foam)*.73;
        vec3 lava=mix(vec3(.19,.003,.002),vec3(1.91,.54,.033),smoothstep(.34,.8,light));
        lava+=vec3(1.,.84,.31)*smoothstep(.82,1.12,light);
        float breakup=smoothstep(.18,.64,sheet+.16*streak+.3-.5*st.y);
        float alpha=(.54+.38*hot)*(.65+.38*sheet)*(1.-foam)*breakup;
        gl_FragColor=vec4(mix(water,lava,hot),alpha);
        #include <colorspace_fragment>
      }`
  }));
}

// One GPU stream per encounter. Every droplet has a reproducible
// launch phase, azimuth, terminal speed and lifetime.
function spray(uniforms) {
  const geo=new T.BufferGeometry();
  const pos=[];
  for(let i=0;i<390;i++)pos.push((i*.61803399)%1,(i*.41421356)%1,(i*.75487767)%1);
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const points=new T.Points(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,mode,activeHeight,hot,hand;
      varying float fade;
      void main(){
        float t=fract(position.x+clock*(.47+.39*position.y));
        float a=position.z*6.28318;
        vec2 dir=vec2(cos(a),sin(a));
        vec3 p=vec3(0.);
        if(mode<.5) {
          float h=activeHeight*(.81+.49*position.y);
          p.xz=dir*(6.+t*(6.+22.*position.y));
          p.y=4.*t*(1.-t)*h;
        } else {
          p.xz=dir*(6.+14.*t)+vec2(mode>1.5?hand*80.*t:0.,-40.*t);
          p.y=(mode>1.5?68.:28.)*t+sin(a*4.)*9.-(mode>1.5?0.:48.*t*t);
        }
        fade=sin(t*3.14159);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((1.2+4.*position.z)*194./max(12.,-mv.z),1.,17.);
      }`,
    fragmentShader:`
      varying float fade;
      uniform float hot;
      void main(){
        float r=length(gl_PointCoord-.5);
        float f=(1.-smoothstep(.12,.49,r))*fade;
        gl_FragColor=vec4(mix(vec3(.85,1.,1.),vec3(1.,.91-r,.42-r*.72),hot),f);
      }`
  }));
  points.frustumCulled=false;
  return points;
}

// Animate heat underneath an iron crust in object coordinates so each vein
// tumbles with the meteor. Ordinary rockfall shares the same stone geometry.
export function mineral(uniforms) {
  return new T.ShaderMaterial({
    uniforms,vertexColors:true,
    vertexShader:`varying vec3 p,n,tint;
      void main(){
        p=position;n=normalMatrix*normal;tint=color;
        #ifdef USE_INSTANCING
          n=normalMatrix*mat3(instanceMatrix)*normal;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        #else
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        #endif
      }`,
    fragmentShader:`varying vec3 p,n,tint;
      uniform float clock,mode;
      void main(){
        vec3 N=normalize(n);
        float rim=pow(1.-clamp(N.z,0.,1.),2.);
        float facing=max(0.,dot(N,vec3(-.47,.69,.54)));
        vec3 w=p*9.;
        float f=sin(w.x+sin(w.z))*.63+cos(1.14*w.y-w.z*.6)+.27*sin(1.91*w.z+1.7*w.x);
        float speck=sin(w.z*7.+w.y*5.)*cos(w.x*5.-w.z*2.);
        float seam=abs(f+.086*speck);
        float crust=smoothstep(.04,.26,seam);
        vec3 stone=tint*(.48+1.53*facing+.27*rim)*(.48+.77*crust+.17*speck);
        if(mode>1.5) {
          float heat=.8+.19*sin(clock*8.+w.x+w.z);
          vec3 molten=mix(vec3(.95,.057,.002),vec3(2.,1.22,.48),1.-smoothstep(.012,.082,seam));
          stone=stone*vec3(.41,.52,.74)+molten*heat*(1.-crust)+vec3(1.8,.28,.007)*rim;
        }
        gl_FragColor=vec4(stone,1.);
        #include <colorspace_fragment>
      }`
  });
}

function lip() {
  const rim=new T.TorusGeometry(1,.24,9,56), p=rim.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getY(i),p.getX(i));
    const dr=1+.077*Math.sin(9*a)+.043*Math.cos(13*a);
    p.setXYZ(i,p.getX(i)*dr,p.getY(i)*dr,p.getZ(i)+.098*Math.sin(16*a));
  }
  rim.computeVertexNormals();
  return rim;
}

export function shard() {
  const g=new T.IcosahedronGeometry(1,6), p=g.attributes.position;
  const palette=new T.Color(), colors=[];
  for(let k=0;k<p.count;k++){
    const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
    const a=Math.sin(7*x+2*z)*Math.sin(y*6-3*z)+.44*Math.cos(13*z+7*y);
    const m=.957+.085*a;
    p.setXYZ(k,x*m,y*m,z*m);
    palette.setHex(a>.81?0xd4a579:a<-.51?0x4b3044:0x92605a);
    palette.multiplyScalar(.8+.19*Math.sin(28*y+3*x+4*a));
    colors.push(...palette.toArray());
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  return g;
}

class Warning {
  constructor(scene,stone) {
    this.root=new T.Group();
    this.root.name='Natural hazard';
    scene.add(this.root);
    const add=(g,m)=>{const o=new T.Mesh(g,m);this.root.add(o);return o;};
    const u=this.u={clock:{value:0},mode:{value:0},hot:{value:0},activeHeight:{value:0},hand:{value:1}};
    this.stream=jet(u);
    this.drops=spray(u);
    this.crown=cascade(u);
    this.root.add(this.stream,this.drops,this.crown);
    this.stone=stone;
    this.boulder=add(stone,mineral(u));
    this.chips=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),mineral(u),15);
    this.chips.geometry.setAttribute('color',new T.Float32BufferAttribute(
      Array.from({length:this.chips.geometry.attributes.position.count},()=>[.32,.16,.11]).flat(),3));
    this.chips.frustumCulled=false;
    this.chips.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.temp=new T.Object3D();
    this.root.add(this.chips);
    this.marker=add(new T.RingGeometry(.91,1,40,1,.22,Math.PI-.44),tint(0xffbe4c));
    this.other=add(this.marker.geometry,this.marker.material);
    this.base=add(new T.RingGeometry(.76,1,56),tint(0xffbe4c));
    this.base.rotation.x=-Math.PI/2;
    this.vent=add(lip(),new T.MeshStandardMaterial({color:0x4e4251,roughness:.91}));
    this.vent.rotation.x=-Math.PI/2;
    this.tail=add(new T.ConeGeometry(1,1,36,9,true),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:u,
      vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;uniform float clock;void main(){
        float angle=6.28318*v.x;
        float turbulence=sin(15.*angle-21.*v.y+clock*12.+sin(21.*angle+clock*5.));
        float f=smoothstep(.04,.22,v.y)*pow(1.-v.y,1.58)*(.76+.4*turbulence);
        gl_FragColor=vec4(1.,.18+.51*f,.1+.24*f,f);
      }`
    }));
    this.visitor=new Visitor(this.root);
    this.pose={};this.hide();
  }
  hide(){this.visitor.hide();this.root.visible=false;this.event=null;}
  contact(x0,y0,z0,x,y,z,pad){
    if(!this.root.visible||!this.event)return false;
    return this.event.shape.wild
      ?this.visitor.contact(x0,y0,z0,x,y,z,pad)
      :hazardContact(this.event,this.before,this.ahead,x0,y0,z0,x,y,z,pad);
  }
  show(a){
    this.event=a;
    this.root.visible=true;
    this.root.name=a.shape.label;
    this.u.mode.value=a.shape.jet||a.motion==='breach'?0:a.kind==='rock'?1:2;
    this.u.hot.value=a.kind==='geyser'||a.kind==='Marlin'?0:1;
    this.u.hand.value=a.side;
    this.crown.visible=this.stream.visible=this.vent.visible=!!a.shape.jet;
    this.boulder.visible=this.chips.visible=!a.shape.jet && !a.shape.wild;
    this.drops.visible=!a.shape.wild;
    if(a.shape.wild)this.visitor.show(a);
    this.tail.visible=a.kind==='meteor';
    fullGame: this.boulder.geometry=this.tail.visible?specimen('Iron'):this.stone;
    this.base.material.color.setHex(a.shape.tint);
    // Jets already telegraph through the ground ripple, spray and HUD.
    // Re-enable both arcs when this pooled slot next holds a falling rock.
    this.marker.visible=this.other.visible=!a.shape.jet;
    this.marker.material.color.setHex(a.shape.tint);
    this.vent.material.emissive.setHex(a.kind==='magma'?0xc53805:0x07526d);
    this.vent.position.set(a.x,.45,0);this.vent.scale.setScalar(a.radius);
    this.tail.rotation.z=-a.side*.9;
    this.tail.rotation.x=-.28;
    this.struck=0;
    this.signal=false;
    this.fired=false;
  }
  draw(d,t){
    const a=this.event,p=hazardPose(a,d,this.pose);
    // Retire visuals only after the whole damaging radius is behind the
    // ship. Keeping the column until the camera crosses it blinds the pilot.
    this.root.visible=d>=(a.shape.wild?-42:-22);
    this.root.position.z=p.z;
    this.u.clock.value=t;
    this.u.activeHeight.value=Math.max(4,p.y);
    const pulse=.5+.5*Math.cos(10*t);
    if (this.marker.visible) {
      const size=a.radius*(1.16+.1*pulse);
      this.marker.material.opacity=.88*Math.max(0,Math.min(1,(d-26)/64));
      for(const marker of [this.marker,this.other]){
        marker.position.set(a.x,a.y,1);
        marker.scale.set(size,a.shape.wild?a.height:size,1);
        marker.rotation.z=(marker===this.marker?0:Math.PI)+(a.shape.wild?0:t*1.8);
      }
    }
    this.base.position.set(a.x,1.2,0);
    this.base.scale.setScalar(a.radius*(1.18+.36*pulse));
    this.base.material.opacity=.39+.22*pulse;
    this.base.visible=a.kind!=='meteor';
    if(a.shape.wild){
      this.visitor.animate(a,p,t);
      this.base.visible=a.motion==='breach'&&d>18;
      // The launch plume trails the tail, including at low approach
      // speeds after the first short-lived burst of foam has subsided.
      if(a.motion==='breach'){
        const wake=Math.max(0,Math.min(1,(117-d)/29,(d+8)/87));
        this.drops.visible=wake>0;
        this.u.activeHeight.value=(8+Math.max(0,p.y)*.63)*wake;
        this.drops.position.set(p.x+a.side*(13+9*wake),.8,-6);
      }
      this.base.position.x=p.x;
      this.base.scale.setScalar(a.scale*(11+3*pulse));
      this.marker.material.opacity*=.71;
      return;
    }
    if (a.shape.jet) {
      this.stream.position.x=p.x;
      this.stream.scale.set(p.r,Math.max(.01,p.y),p.r);
      this.stream.visible=p.y>1;
      this.crown.visible=p.y>3;
      this.crown.position.copy(this.stream.position);
      this.crown.scale.copy(this.stream.scale);
      this.drops.position.set(p.x,.75,0);
    } else {
      this.boulder.position.set(p.x,p.y,0);
      this.boulder.scale.setScalar(p.r);
      this.boulder.rotation.set(.77*t,.9*t,t*.27);
      const chip=this.temp;
      const meteor=this.tail.visible;
      for(let i=0;i<this.chips.count;i++){
        const u=(i*.618034+t*(.63+i%4*.1))%1;
        const theta=i*2.4, w=(.93+.71*u)*p.r;
        chip.position.set(p.x+w*Math.cos(theta)+(meteor?a.side*54*u:0),
          p.y+(meteor?46*u:15*u-27*u*u)+w*Math.sin(theta),-8-24*u);
        chip.rotation.set(theta+t*3,theta-t*2,theta+u*4);
        chip.scale.setScalar(.01+Math.sin(u*Math.PI)*(1+i%4*.58));
        chip.updateMatrix();
        this.chips.setMatrixAt(i,chip.matrix);
      }
      this.chips.instanceMatrix.needsUpdate=true;
      this.tail.position.set(p.x+34*a.side,p.y+26,-8);
      this.tail.scale.set(p.r*1.16,87,p.r*1.16);
      this.drops.position.copy(this.boulder.position);
    }
  }
}

export class HazardField {
  constructor(scene) {
    const stone=shard();
    this.slots=Array.from({length:3},()=>new Warning(scene,stone));
    this.shower=new MeteorShower(scene,stone,mineral({clock:{value:0},mode:{value:2}}));
    this.contacts=[...this.slots,this.shower];
    this.generation=0;
    this.intercept={};
    this.clear();
  }
  clear(){
    this.generation++;
    for (const slot of this.contacts)slot.hide();
    this.imminent=false;
    this.warning=null;
  }
  // The hazard belongs to the very same chunk as the visible geology.
  // Recycle the child records whenever Terrain changes its virtual index.
  update(game,sound,scroll=46,dt=0) {
    this.scroll=scroll;
    const {terrain,player,particles,wave}=game;
    this.imminent=false;
    this.warning=null;
    const step=terrain._scrollStep;
    const shower=this.shower;
    if(shower.event){
      shower.advance(dt,step);
      if(game.zone)shower.land(particles,game.zone.id,surface(game.zone.id));
    }
    for(const slot of this.slots) {
      if(!slot.event)continue;
      slot.before=slot.ahead;
      slot.ahead-=step;
      if(slot.ahead< -65)slot.hide();
    }
    for(const chunk of terrain.chunks) {
      if(chunk.position.z< -250 || chunk.position.z>310) continue;
      const data=chunk.userData;
      if(data.trapWave!==wave || data.trapZ!==data.virtualZ || data.trapGeneration!==this.generation){
        data.trapWave=wave;data.trapZ=data.virtualZ;
        data.trapGeneration=this.generation;
        const n=Math.abs(data.virtualZ/300);
        const visitor=crossing(wave,n,data.portal);
        // Animals replace ground traps. A later shower can only start
        // after the last wing or tentacle has cleared the rail.
        data.traps=visitor ? [visitor] : hazardPlan(wave,n,data.portal);
        data.shower=game.waveSpec && showerPlan(wave,n,!!game.waveSpec.boss,data.portal,data.traps);
      }
      const rain=data.shower;
      if(rain && !rain.released){
        const d=rain.s-chunk.position.z-20;
        if(d<=rain.lead && d>rain.lead-10 && !shower.event){
          rain.released=true;
          shower.show(rain,d,player);
          sound.hazard('meteor',false,0);
        }
      }
      for(const a of data.traps){
        const d=a.s-chunk.position.z-20;
        if(a.released || d>264 || d<108)continue;
        a.released=true;
        const slot=this.slots.find(s=>!s.event);
        if(!slot)continue;
        slot.show(a);slot.ahead=slot.before=d;
      }
    }
    for(const slot of this.slots){
      const a=slot.event;
      if(!a)continue;
      const d=slot.ahead;
      slot.scroll=scroll;
      slot.draw(d,game.waveTimer);
      const wild=a.shape.wild,lead=wild?182:153;
      if(d<lead && d>(wild?-42:-22)){
        this.imminent=true;
        const inside=wild && terrain.courseAt?.(-20);
        if(!inside && (!this.warning||this.warning.ahead>d))this.warning=slot;
      }
      if(d<lead && !slot.signal){
        slot.signal=true;
        sound.hazard(a.motion??a.kind,false,(a.x-player.x)/95);
      }
      if(wild){
        const p=slot.pose;
        if(!slot.fired && (a.motion==='breach'?p.y>=-7:d<104)){
          slot.fired=true;
          sound.hazard(a.motion,true,(p.x-player.x)/95);
          if(a.motion==='breach'){
            const hot=a.kind==='Caldera';
            particles.ring(p.x,1,p.z,{horizontal:true,radius:39,dur:.86,color:a.shape.tint});
            particles.emit(p.x,1,p.z,{count:52,life:1.16,speed:27,vy:31,gravity:-78,size:3.7,
              color:hot?0xff913a:0xe2fcff,color2:hot?0xff5b19:0x6acdfe});
            particles.wash?.burst(p.x,p.z,hot?'lava':'water',true);
            if(hot)particles.fireball(p.x,4,p.z,1.12,0xff913a);
            else particles.splash(p.x,p.z);
          }
        }
        continue;
      }
      if(d<93 && !slot.fired){
        slot.fired=true;
        sound.hazard(a.kind,true,(a.x-player.x)/95);
        const p=slot.pose;
        if(a.shape.jet){
          particles.ring(p.x,1,p.z,{horizontal:true,radius:43,dur:.88,color:a.shape.tint});
          if(a.kind==='geyser')particles.splash(p.x,p.z);
          else particles.fireball(p.x,9,p.z,1.34,0xff9c30);
        }else{
          particles.emit(p.x,p.y,p.z,{count:21,color:a.shape.tint,life:.93,size:2.6,gravity:-38,speed:17});
          particles.smoke(p.x,p.y,p.z,1.96,0xac7353);
        }
      }
    }
    if(shower.event && shower.ahead>-14 && shower.elapsed<shower.duration+.4){
      this.imminent=true;
      if(!this.warning)this.warning=shower;
      if(!shower.fired && shower.duration-shower.elapsed<=.85){
        shower.fired=true;
        sound.hazard('meteor',true,(shower.event.x-player.x)/95);
      }
    }
  }
  // Don't let the approach to the next gate pull a wingman back across
  // an eruption. Pick the near side from the craft's actual flight path
  // and hold that side until its tail has cleared the danger plane.
  evade(x,z,side,target,inPassage=false) {
    for(const {event:a,ahead} of this.contacts){
      if(!a)continue;
      const travel=ahead+20+z;
      if(inPassage && (a.shape.wild || a.kind==='shower'))continue;
      if(travel< (a.shape.wild?-42:-23) || travel>(a.shape.wild?133:a.lead??104))continue;
      // The animal is still on its way across the rail when the forward
      // pilots reach it. Aim around the crossing at this pilot's depth.
      const center=a.shape.wild ? crossingPose(a,-20-z,this.intercept).x : a.x;
      const sign=Math.abs(x-center)>4 ? Math.sign(x-center) : side;
      const clearance=a.radius+(a.shape.wild?20:a.kind==='meteor'?23:(a.spread??0)+12);
      if((target-center)*sign<clearance || (x-center)*sign<clearance)
        return center+sign*clearance;
    }
    return target;
  }
  collide(game) {
    for(const slot of this.contacts) {
      const a=slot.event;
      if(!a)continue;
      const p=game.player;
      const timed=slot===this.shower;
      const fromZ=timed ? game._startZ??-20 : -20;
      const toZ=timed ? -20+(p.zShift??0) : -20;
      if(!(slot.struck&1) && slot.contact(game._startX,game._startY,fromZ,p.x,p.y,toZ,timed?p.radius:undefined)){
        slot.struck|=1;
        const old=game.hp;
        game.damagePlayer(a.shape.damage,a.kind,{pan:Math.max(-1,Math.min(1,(a.x-p.x)/24))});
        if(!slot.event)return; // A lethal hit clears the whole field.
        if(old>game.hp) {
          game.particles.impact(p.x,p.y,toZ,'heavy',1.2);
          game.hud.callout(a.shape.label+'  −'+a.shape.damage,'!', '#ff9864');
        }
      }
      for(let i=0;i<game.wingmates.list.length;i++){
        const w=game.wingmates.list[i],b=w.previous,bit=2<<i;
        if(w.hidden>0 || (slot.struck&bit))continue;
        if(slot.contact(b.x,b.y,b.z,w.x,w.y,w.z,2.5)){
          slot.struck|=bit;
          if(w.takeDamage(Math.ceil(a.shape.damage*.52),game,a.kind))game.particles.impact(w.x,w.y,w.z,'heavy',.79);
        }
      }
    }
  }
}
