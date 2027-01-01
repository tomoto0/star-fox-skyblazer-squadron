import * as T from 'three';
import { CRUISE } from '../game/drive.mjs';

const step=1/60;
const makePoint=()=>new T.Vector3();

// A fixed-rate strip rather than a new point per rendered frame. Sample zero
// follows the live tip. Older knots move back with the air passing the ship.
export class FlightWake {
  constructor(scene,tip,side,colour=0xf4fbff,escort=false){
    this.tip=tip;
    this.side=side;
    this.escort=escort;
    const count=escort?18:27;
    this.knots=Array.from({length:count},makePoint);
    this.pos=makePoint();
    this.previous=makePoint();
    this.points=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
    const geo=new T.BufferGeometry(),uv=[],index=[];
    geo.setAttribute('position',this.points);
    for(let i=0;i<count;i++){
      const j=i*2,f=i/(count-1);
      uv.push(-1,f,1,f);
      if(i)index.push(j-2,j-1,j,j-1,j+1,j);
    }
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(index);
    const tint=new T.Color(colour);
    if(escort)tint.lerp(new T.Color(0xffffff),.57);
    this.uniforms={uColor:{value:tint},uOpacity:{value:.25},phase:{value:0}};
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      uniforms:this.uniforms,
      vertexShader:`varying vec2 wake;
        void main(){
          wake=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`uniform vec3 uColor;
        uniform float uOpacity,phase;
        varying vec2 wake;
        void main(){
          float f=wake.y;
          float offset=sin(22.*f-phase)*.31*f;
          float d=abs(wake.x+offset);
          float haze=1.-smoothstep(.02,1.,d);
          float thread=1.-smoothstep(.01,.26,d);
          float gust=1.-f*(.53+.42*sin(28.*f-phase+1.4*wake.x));
          float opacity=(1.-f)*(1.-f)*gust*(.57*haze+.43*thread)*uOpacity;
          gl_FragColor=vec4(mix(uColor,vec3(1.),thread*.33),opacity);
        }`
    });
    this.mesh=new T.Mesh(geo,mat);
    this.mesh.name='Wingtip slipstream';
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
    this.reset();
  }

  reset(){
    this.live=0;
    this.remainder=0;
    this.mesh.geometry.setDrawRange(0,0);
  }

  update(dt,speed,load){
    const {knots,points,pos,previous,side,uniforms}=this;
    this.tip.getWorldPosition(pos);
    if(!this.live || dt>.15 || previous.distanceToSquared(pos)>32*32){
      previous.copy(pos);
      this.reset();
      this.live=1;
    }
    const air=CRUISE*speed;
    for(let i=1;i<this.live;i++)knots[i].z+=dt*air;
    this.remainder+=dt;
    while(this.remainder>=step){
      this.remainder-=step;
      this.live=Math.min(this.live+1,knots.length);
      for(let i=this.live-1;i>1;i--)knots[i].copy(knots[i-1]);
      knots[1].lerpVectors(previous,pos,1-this.remainder/dt);
      knots[1].z+=air*this.remainder;
    }
    previous.copy(pos);
    knots[0].copy(pos);
    uniforms.phase.value=(uniforms.phase.value+dt*(6+speed*3))%(Math.PI*2);
    const spread=(this.escort?.71:1)*(.83+.64*load);
    for(let i=0;i<this.live;i++){
      const k=knots[i],f=i/(knots.length-1);
      const w=spread*(.107+.51*f)*(1-.64*f*f);
      const curl=uniforms.phase.value-f*14;
      const x=k.x+side*(.51+.43*Math.cos(curl))*f*f;
      const y=k.y+(.18+.35*Math.sin(curl))*f*f;
      points.setXYZ(2*i,x-side*w*.34,y-w,k.z);
      points.setXYZ(2*i+1,x+side*w*.34,y+w,k.z);
    }
    points.needsUpdate=true;
    this.mesh.geometry.setDrawRange(0,(this.live-1)*6);
  }
}
