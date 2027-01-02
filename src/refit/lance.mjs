import * as T from 'three';

// All guns share the jaws, corona and column. Campaign batteries add
// one batch for the induction stream and travelling pressure fronts.
const axis=new T.Vector3(0,0,1);
const tau=2*Math.PI;
function batch(root,name,geometry,material,count){
  const obj=new T.InstancedMesh(geometry,material,count);
  obj.name=name;
  obj.frustumCulled=false;
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(obj);
  return obj;
}

// Cross sections of the eight retracting jaws, including the ceramic
// insulator, slotted rails and the bright strip on each inner bevel.
function collimator(){
  const pts=[],shades=[],tri=[];
  const rows=[
    [-.63,.84,1.06,.205],[-.31,.74,1.12,.24],[-.23,.71,1.12,.24],
    [-.18,.71,1.02,.205],[-.12,.71,1.02,.205],[-.06,.72,1.11,.24],
    [.28,.67,.99,.19],[.82,.54,.84,.135],[.98,.53,.76,.10],[1.04,.54,.69,.082]
  ];
  for(let k=0;k<8;k++){
    const a=k*tau/8;
    for(let i=0;i<rows.length;i++){
      const [z,lo,hi,w]=rows[i],b=pts.length/3;
      for(const [r,s,c] of [[lo,-w,.23],[lo,0,2],[lo,w,.23],[hi-.058,w,.55],[hi,w*.68,.84],[hi,-w*.68,.42],[hi-.058,-w,.19]]){
        pts.push(Math.cos(a)*r-s*Math.sin(a),Math.sin(a)*r+s*Math.cos(a),z);
        shades.push(i===3||i===4?.075:c,i===8?1:0);
      }
      for(let j=0;j<7&&i;j++){
        const m=b+j,n=b+(j+1)%7;
        tri.push(m-7,n-7,m,m,n-7,n);
      }
      if(i===0||i===rows.length-1)for(let j=1;j<6;j++)tri.push(b,b+j,b+j+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setAttribute('panel',new T.Float32BufferAttribute(shades,2));
  g.setIndex(tri);
  return g;
}

function plasma(u,corona){
  return new T.ShaderMaterial({
    uniforms:u,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:corona?`
      uniform float clock,power,live;
      varying vec2 coord;
      void main(){
        coord=uv;
        float f=uv.y,a=uv.x*6.283185+clock*1.6+f*(2.+power*2.7);
        float r=(1.04-f)*2.45*(.7+power*.45)+.1;
        float z=.7+f*.44+live*.6+(1.-f)*(.52*sin(a*7.+clock*5.)-.53);
        vec3 p=vec3(r*cos(a),r*sin(a),z);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`:`
      uniform float clock,live,overrun;
      varying vec2 coord;
      varying float beyond;
      void main(){
        float a=uv.x*6.283185;
        float t=uv.y;
        float span=length(instanceMatrix[2].xyz);
        t*=1.+live*overrun/span;
        beyond=(t-1.)*span;
        coord=vec2(a,t*span);
        float pulse=sin(t*span*.35-clock*18.);
        float taper=1.-smoothstep(.0,1.,beyond/max(1.,overrun));
        float r=mix(.20,.78+.054*pulse+.039*sin(a*7.+clock*9.+t*span),live)*taper;
        vec3 p=vec3(r*cos(a),r*sin(a),t);
        p.xy+=live*.08*vec2(sin(coord.y*.72+clock*13.),cos(coord.y*.59-clock*16.));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:corona?`
      uniform vec3 tint;
      uniform float clock,power,live;
      varying vec2 coord;
      void main(){
        float r=1.-coord.y,a=coord.x*6.283185;
        float fil=cos(11.*a+1.3*sin(3.*a+clock)+r*2.9);
        float rays=pow(max(0.,fil),15.);
        float mote=pow(max(0.,cos(27.*r+clock*12.+sin(17.*a))),8.);
        float ring=exp(-abs(r-.36-.035*sin(clock*9.))*84.);
        float hot=exp(-r*9.);
        float flux=hot+ring*.48+(.6*rays+mote*.3)*(1.-r)*(1.-r);
        gl_FragColor=vec4(tint*(1.2+live)+vec3(.95*hot),flux*(.22+power*.78));
      }`:`
      uniform vec3 tint;
      uniform float clock,power,live;
      uniform float overrun;
      varying vec2 coord;
      varying float beyond;
      void main(){
        float a=coord.x,d=coord.y;
        float coil=a*3.+d*.28-clock*13.+sin(d*.19-clock*5.);
        float hot=pow(max(0.,cos(coil)),8.);
        float wire=pow(max(0.,cos(a*5.-d*.59+clock*17.)),17.);
        float ripple=.5+.5*sin(d*.66-clock*23.);
        float grit=pow(max(0.,sin(d*2.3-a*8.+sin(d*.76-clock*14.))),12.);
        float streamer=hot*.39+wire*.24+pow(ripple,7.)*.105+.16*grit*ripple;
        float intensity=mix((.15+power*.24)*step(.38,fract(d*.104-clock*1.4)),.21+streamer,live);
        intensity*=1.-smoothstep(-1.,max(.1,overrun*.91),beyond);
        gl_FragColor=vec4(tint*1.34+vec3((.28+hot*.67)*live),intensity);
      }`
  });
}

// Three broken annular fronts and 36 streaks share a single indexed
// surface. While charging, particles spiral *into* the emitter. On ignition
// they peel off downrange at different speeds, leaving the aiming line clear.
function wake(u){
  const pos=[],ix=[];
  for(let k=0;k<39;k++){
    const steps=k<3?80:6;
    for(let i=0;i<=steps;i++){
      const n=pos.length/3;
      pos.push(i/steps,-1,k,i/steps,1,k);
      if(i)ix.push(n-2,n-1,n,n-1,n+1,n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(ix);
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,uniforms:u,
    vertexShader:`
      uniform float clock,live,power,travel,twist;
      varying vec3 flux;
      void main(){
        float t=position.x,w=position.y,k=position.z;
        float seed=fract(k*.618034),spin=clock*twist;
        float span=length(instanceMatrix[2].xyz);
        float unit=length(instanceMatrix[0].xyz);
        float r,a,z,light;
        if(k<3.){
          float phase=fract((live>.5?travel*1.82:clock*.68)+k/3.);
          a=t*6.283185+spin+k*1.7;
          float bend=sin(5.*a+spin)+.44*cos(11.*a-2.*spin);
          float front=1.16+phase*1.18;
          r=mix(1.3+(1.-phase)*4.8,front,live)+.068*bend+w*.102;
          z=mix(unit*(1.35+phase*2.)/span,.022+.857*phase,live)+
            (.31*bend-.25*w)*unit/span;
          light=sin(phase*3.14159)*smoothstep(-.57,.4,sin(3.*a+spin)+.37*bend);
          light*=mix(.39*power,.67*smoothstep(.0,.055,travel),live);
        }else{
          float rate=.62+.85*seed;
          float phase=fract((live>.5?travel*1.54:clock)*rate+k*.371);
          float f=clamp(phase-.116*(1.-t),0.,1.);
          a=k*2.4+twist*f*2.77+sin(k)*.25+spin*.31;
          r=mix(1.1+(1.-f)*(4.3+4.1*seed),1.02+seed*.91+f*.42,live)+.037*w;
          z=mix((.4+4.3*(1.-f))*unit/span,f*.92,live);
          light=t*sin(phase*3.14159)*mix(.47+.52*power,.8,live);
        }
        flux=vec3(w,light,seed);
        vec3 p=vec3(r*cos(a),r*sin(a),clamp(z,0.,.985));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying vec3 flux;
      void main(){
        float thin=1.-abs(flux.x);
        vec3 hot=mix(tint*1.95,vec3(1.3,1.42,1.5),.36*flux.z*thin);
        gl_FragColor=vec4(hot,flux.y*thin);
      }`
  });
  return {geometry:g,material};
}

export class LanceRig {
  constructor(color,count=1,overrun=0,twist=0){
    this.root=new T.Group();
    this.u={overrun:{value:overrun},clock:{value:0},power:{value:0},live:{value:0},tint:{value:new T.Color(color)}};
    this.collar=batch(this.root,'Induction jaws',collimator(),new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:this.u,
      vertexShader:`
        attribute vec2 panel;
        varying vec2 v;
        uniform float power,live;
        void main(){
          v=panel;
          vec3 p=position;
          float travel=smoothstep(-.27,1.,p.z);
          p.xy*=1.+travel*(.62*power+.24*live);
          p.z+=travel*power*.38-live*.27;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec2 v;
        uniform vec3 tint;
        uniform float power,live;
        void main(){
          vec3 alloy=vec3(.47,.58,.7)*min(v.x,.88);
          vec3 hot=tint*(.26+power+live*.63);
          gl_FragColor=vec4(mix(alloy,hot,max(v.y,smoothstep(.9,1.6,v.x))),1.);
        }`
    }),count);
    this.halo=batch(this.root,'Pinch discharge',new T.PlaneGeometry(1,1,88,12),plasma(this.u,true),count);
    this.beam=batch(this.root,'Ion lance',new T.PlaneGeometry(1,1,16,48),plasma(this.u,false),count);
    if(twist){
      this.u.twist={value:twist};this.u.travel={value:0};
      const w=wake(this.u);
      this.wake=batch(this.root,'Induction stream',w.geometry,w.material,count);
      this.wake.renderOrder=5;
    }
    this.beam.renderOrder=4;this.halo.renderOrder=5;
    this.pose=new T.Object3D();
    this.dir=new T.Vector3();
    this.root.visible=false;
  }
  begin(clock,power,live,travel=0){
    this.root.visible=true;
    this.u.clock.value=clock;this.u.power.value=power;this.u.live.value=live?1:0;
    this.collar.count=this.halo.count=this.beam.count=0;
    if(this.wake){this.wake.count=0;this.u.travel.value=travel;}
  }
  ray(from,to,radius,aperture){
    const pose=this.pose,v=this.dir.subVectors(to,from);
    const span=v.length();
    if(span<.1)return;
    pose.position.copy(from);
    pose.quaternion.setFromUnitVectors(axis,v.normalize());
    pose.scale.set(radius,radius,span);
    pose.updateMatrix();
    this.beam.setMatrixAt(this.beam.count++,pose.matrix);
    if(this.wake)this.wake.setMatrixAt(this.wake.count++,pose.matrix);
    pose.scale.setScalar(aperture);
    pose.rotateZ(this.u.clock.value*(.56+this.u.power.value*.9));
    pose.updateMatrix();
    this.collar.setMatrixAt(this.collar.count++,pose.matrix);
    this.halo.setMatrixAt(this.halo.count++,pose.matrix);
  }
  flush(){
    for(const m of this.root.children)if(m.isInstancedMesh)m.instanceMatrix.needsUpdate=true;
  }
}
