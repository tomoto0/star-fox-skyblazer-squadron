import * as T from 'three';
import { LanceRig } from '../refit/lance.mjs';
import { audio } from '../core/audio.js';
import { PLAYER_Z } from '../game/drive.mjs';

const {sin,cos,PI}=Math;
const samples=80;
const define=(name,color,warm,duration,radius,axis,...paths)=>({
  name,color,warm,duration,radius,axis,
  paths:paths.map(path=>Array.from({length:samples+1},(_,i)=>path(i/samples*2-1)))
});

// All paths are expressed relative to a single locked point in the flight
// plane. The indicated axis always has an exit within 30 m of that point.
export const sweeps={
  3:define('STORM SKIMMER',0x2eefff,1.65,1.33,2.7,'y',
    u=>[68*u,-14*u*u]),
  6:define('TWIN CASCADES',0xffba4c,1.57,1.36,2.8,'x',
    u=>[14*u*u,-51*u],u=>[-14*u*u,-51*u]),
  9:define('CINDER WHIP',0xff5221,1.5,1.4,3,'y',
    u=>[69*u,15*sin(1.55*PI*u)]),
  12:define('SIEGE PINCER',0xffad45,1.56,1.31,3.1,'y',
    u=>[67*u,24*u],u=>[-67*u,24*u]),
  thorne:define('REDLINE',0xff3758,1.54,1.05,2.5,'y',
    u=>[52*u,9*u]),
  phantom:define('GHOST TALONS',0xff4aab,1.45,1.18,2.65,'x',
    u=>[12*sin(PI*u),52*u],u=>[-12*sin(PI*u),-52*u])
};
fullGame: Object.assign(sweeps,{
  14:define('ORCHID STING',0xe567ff,1.62,1.72,3.1,'x',
    u=>[17*sin(2*PI*u),47*sin(PI*u)],u=>[-17*sin(2*PI*u),47*sin(PI*u)]),
  16:define('GRAVITY WELL',0x58adff,1.59,1.55,3,'y',
    u=>[60*u*cos(4*u),19*u*sin(4*u)],u=>[-60*u*cos(4*u),-19*u*sin(4*u)]),
  18:define('NIGHT STITCH',0xff3069,1.41,1.19,2.85,'x',
    u=>[14*sin(2.5*PI*u),55*u],u=>[-14*sin(2.5*PI*u),-55*u]),
  21:define('HELIOS RISE',0xff8130,1.67,1.65,3.2,'x',
    u=>[16*(cos(u*PI)-1),-54*u],u=>[-16*(cos(u*PI)-1),-54*u]),
  26:define('TOTALITY',0xd68aff,1.79,1.81,3.25,'y',
    u=>[66*u,19*sin(PI*u)],u=>[-66*u,19*sin(PI*u)],u=>[49*sin(PI*u),-18*u])
});

// A ribbon with moving flecks marks the entire plane of impact. Its
// vertices are sampled from the actual collision path, including turns.
function forecast(paths,color){
  const xyz=[],uv=[],faces=[];
  for(const points of paths){
    let d=0;
    for(let i=0;i<=samples;i++){
      const [x,y]=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(samples,i+1)];
      d+=Math.hypot(x-a[0],y-a[1]);
      const dx=b[0]-a[0],dy=b[1]-a[1],k=.69/(Math.hypot(dx,dy)||1),n=xyz.length/3;
      for(const side of [-1,1]){
        xyz.push(x-side*dy*k,y+side*dx*k,-.24);
        uv.push(d,side,i/samples);
      }
      if(i)faces.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('route',new T.Float32BufferAttribute(uv,3));
  g.setIndex(faces);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{clock:{value:0},phase:{value:0},charge:{value:0},tint:{value:new T.Color(color)}},
    vertexShader:`
      attribute vec3 route;
      varying vec3 ribbon;
      void main(){
        ribbon=route;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ribbon;
      uniform vec3 tint;
      uniform float clock,phase,charge;
      void main(){
        float edge=abs(ribbon.y);
        float unit=fract(.132*ribbon.x-1.23*clock+.18*edge);
        float dash=smoothstep(.35,.48,unit);
        float crest=exp(-abs(ribbon.z-phase)*39.);
        // The warning runs back to the first contact point, then burns
        // away behind the shot. Keep the far end visible against bloom.
        float countdown=exp(-abs(ribbon.z+charge-1.)*26.)*step(phase,0.);
        float alpha=(.054+.45*dash+.29*crest+.4*countdown)*(1.-edge*edge);
        alpha*=phase>0. ? (.45+.37*step(phase,ribbon.z)) : 1.;
        gl_FragColor=vec4(tint*1.38+vec3(.57*crest+countdown),alpha);
      }`
  });
  const mesh=new T.Mesh(g,material);
  mesh.renderOrder=4;
  return mesh;
}

const mix=T.MathUtils.lerp;

// Sweep the moving hull against every segment crossed this tick. Sample
// only the part of the tick after ignition and before cutoff.
function contact(path,lo,hi,u0,dt,span,lock,game,radius){
  const p=game.player;
  const x0=game._startX??p.x,y0=game._startY??p.y;
  let x,y;
  for(let u=lo;;u=Math.min(hi,Math.floor(u)+1)){
    const i=Math.min(samples-1,Math.floor(u)),a=path[i],b=path[i+1];
    const f=T.MathUtils.clamp((u*span/samples-u0)/(dt||1),0,1);
    const px=mix(x0,p.x,f)-lock.x-mix(a[0],b[0],u-i);
    const py=mix(y0,p.y,f)-lock.y-mix(a[1],b[1],u-i);
    if(u===lo){x=px;y=py;}
    const dx=px-x,dy=py-y;
    const t=T.MathUtils.clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
    if((x+dx*t)**2+(y+dy*t)**2<=radius**2)return true;
    if(u>=hi)return false;
    x=px;y=py;
  }
}

export class Sweep {
  constructor(id){
    this.spec={...sweeps[id]};
    const guns=this.spec.paths.length;
    const twist=(this.spec.axis==='y'?1:-1)*(.67+.35*guns);
    this.rig=new LanceRig(this.spec.color,guns,15,twist);
    this.guide=forecast(this.spec.paths,this.spec.color);
    this.rig.root.add(this.guide);
    this.target=new T.Vector3();
    this.lock=new T.Vector3();
    this.reset();
  }
  reset(){
    this.rig.root.visible=false;
    this.live=false;this.resolved=false;this.progress=0;
  }
  start(pilot){
    this.reset();
    this.lock.set(pilot.x,pilot.y,PLAYER_Z);
    const {yMin=3,yMax=123}=pilot.bounds??{};
    this.spec.cue=this.spec.axis==='x' ? (pilot.x>0?'BANK LEFT':'BANK RIGHT') :
      (pilot.y-yMin>yMax-pilot.y?'DIVE':'CLIMB');
    this.guide.position.copy(this.lock);
    audio.induction(this.spec.warm,this.spec.radius);
  }
  update(dt,game,origin,elapsed,clock,aperture){
    const {paths,duration,radius,warm,color}=this.spec;
    const live=elapsed>=0;
    const fire=live&&!this.live;
    this.live=live;
    const t=T.MathUtils.clamp(elapsed/duration,0,1);
    const charge=T.MathUtils.clamp(1+elapsed/warm,0,1);
    this.progress=live?1-t:charge;
    const u=this.guide.material.uniforms;
    u.clock.value=clock;u.phase.value=t;u.charge.value=charge;
    this.rig.begin(clock,charge,live,t);
    if(fire)audio.lance(duration,radius);
    const hi=t*samples,lo=Math.max(0,(elapsed-dt)*samples/duration);
    const i=Math.min(samples-1,Math.floor(hi));
    for(let j=0;j<paths.length;j++){
      const path=paths[j],a=path[i],b=path[i+1];
      const port=paths.length===1||j===2?0:j===0?-1:1;
      const start=origin(port);
      this.target.set(this.lock.x+mix(a[0],b[0],hi-i),this.lock.y+mix(a[1],b[1],hi-i),PLAYER_Z);
      this.rig.ray(start,this.target,radius,aperture);
      if(fire)game.particles.muzzle?.(start.x,start.y,start.z,1.32,color);
      if(j===0)game._flashLight?.(live?this.target:start,color,live?81:42*charge,live?73:106,12);
      const p=game.player;
      if(live&&!this.resolved&&contact(path,lo,hi,elapsed-dt,dt,duration,this.lock,game,radius+p.radius)){
        this.resolved=true;
        if(p.rolling)game.particles.deflectBurst(p.x,p.y,PLAYER_Z);
        else game.damagePlayer(game._enemyDamage('rail'),'bullet',{btype:'rail',special:this.spec.name});
      }
    }
    this.rig.flush();
    if(t<1)return false;
    this.reset();
    return true;
  }
}
