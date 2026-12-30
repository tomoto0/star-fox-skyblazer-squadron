import * as T from 'three';

// One small transparent batch for the three possible sources (left gun,
// core, right gun). The geometry stays in the immediate vicinity of a
// muzzle. Only the game's existing dashed guides extend towards the player.
function field(tint){
  const geo=new T.BufferGeometry(),xyz=[],index=[];
  const n=40;
  for(let k=0;k<8;k++) for(let i=0;i<=n;i++){
    const j=xyz.length/3;
    xyz.push(i/n,-1,k,i/n,1,k);
    if(i<n)index.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  geo.setIndex(index);
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array(6),2).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{clock:{value:0},tint:{value:new T.Color(tint)}},
    vertexShader:`
      attribute vec2 phase;
      uniform float clock;
      varying vec4 arc;
      void main(){
        float t=position.x, side=position.y, k=position.z;
        float charge=phase.x, burst=phase.y;
        float petal=sin(3.141593*t);
        float cycle=clock*(2.1+charge*1.5);
        float a=k*.785398+cycle+(t-.5)*(1.6+.49*sin(k*7.2+clock));
        float fissure=.044*sin(39.*t+cycle*6.+k)+.024*sin(71.*t-clock*17.);
        float r=mix(.13+.76*t,.25+1.27*t,burst);
        r+=petal*(.16*sin(k*2.72+cycle)+fissure);
        float v=side*(.027+.042*charge+.073*burst)*(.33+.67*petal);
        vec2 normal=vec2(cos(a),sin(a));
        vec2 xy=normal*r+v*(normal*.7+vec2(-normal.y,normal.x));
        float z=.051+petal*(.36+.19*sin(k*2.4+cycle))+(1.-t)*(.19+.74*burst);
        vec3 p=vec3(xy,z);
        arc=vec4(t,side,k,charge+.7*burst);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 arc;
      uniform vec3 tint;
      uniform float clock;
      void main(){
        float edge=abs(arc.y);
        float pulse=pow(max(0.,cos(arc.x*7.+clock*12.+arc.z*2.8)),6.);
        float hair=exp(-8.*edge);
        float ends=smoothstep(0.,.12,arc.x)*(1.-smoothstep(.83,1.,arc.x));
        vec3 light=tint*(1.21+.72*pulse)+vec3(.72*hair+.42*pulse);
        gl_FragColor=vec4(light,ends*arc.w*(.36+hair+.36*pulse)*(1.-edge*edge));
      }`
  });
  const mesh=new T.InstancedMesh(geo,material,3);
  mesh.renderOrder=4;
  mesh.name='Muzzle discharges';
  mesh.visible=mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}

export class ArcField {
  constructor(tint){
    this.mesh=field(tint);
    this.pose=new T.Matrix4();
    this.slots=Array.from({length:3},()=>({at:new T.Vector3(),charge:0,kick:0}));
    this.reset();
  }
  reset(){
    for(const s of this.slots)s.charge=s.kick=0;
    this.mesh.count=0;
    this.mesh.visible=false;
  }
  begin(dt){
    for(const s of this.slots){
      s.charge=0;
      s.kick=Math.max(0,s.kick-dt*6.2);
    }
  }
  arm(point,port,charge,fired){
    const slot=this.slots[1+Math.sign(port)];
    // All later shells on a barrel share the same lock. Do not stack
    // seven additive effects at exactly the same position.
    if(fired)slot.kick=1;
    if(fired || charge>slot.charge)slot.at.copy(point);
    slot.charge=Math.max(slot.charge,charge);
  }
  flush(time){
    const mesh=this.mesh,phase=mesh.geometry.attributes.phase;
    let n=0;
    for(const s of this.slots){
      if(s.charge<.025 && !s.kick)continue;
      const r=4.6+6.5*s.charge+2.6*s.kick;
      this.pose.makeScale(r,r,r).setPosition(s.at);
      mesh.setMatrixAt(n,this.pose);
      phase.setXY(n++,s.charge,s.kick);
    }
    mesh.count=n;
    mesh.visible=n>0;
    if(n){
      mesh.instanceMatrix.needsUpdate=true;
      phase.needsUpdate=true;
      mesh.material.uniforms.clock.value=time;
    }
  }
}
