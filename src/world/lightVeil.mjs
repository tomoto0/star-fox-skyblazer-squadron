import * as T from 'three';
import {reliefMap} from './bedrock.mjs';

// Curved ribbons at several depths let cliffs occlude the light and give
// the player parallax. One draw, no screen-space blur or camera sprites.
export function lightVeil(){
  const xyz=[],index=[];
  for(let i=0;i<8;i++){
    const base=xyz.length/3;
    for(let j=0;j<=10;j++)for(let k=0;k<=24;k++){
      const n=base+j*25+k;
      xyz.push(k/24,j/10,i);
      if(j&&k)index.push(n-26,n-25,n,n-26,n,n-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(index);
  const uniforms={mineral:reliefMap,clock:{value:0},distanceFlown:{value:0},
    mist:{value:new T.Color()},light:{value:new T.Color()},stage:{value:1},kind:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float clock,distanceFlown,stage,kind;
      varying vec3 flow;
      varying float strength;
      void main(){
        float i=position.z,u=position.x,v=position.y;
        float side=mod(i,2.)*2.-1.;
        float seed=stage*1.71+8.3*i;
        float depth=fract(.382*i-distanceFlown*.00038+stage*.31);
        float z=-190.-depth*760.;
        float drift=sin(clock*.13+seed+depth*1.8);
        float mid=.48+.21*sin(seed)+.09*drift;
        float x=-z*side*mid;
        float wave=sin(seed+u*4.7+drift)+.42*cos(u*9.1-clock*.19);
        float y;
        if(kind>1.5){
          // High, folded curtains of polar light or sunlit orbital dust.
          x+=-z*(u-.5)*.96+v*43.;
          y=-z*(.128+.215*v+.073*wave+.12*drift)+89.*v;
          z+=78.*wave;
        }else if(kind>.5){
          // The rising ash column fans out and shears as it cools.
          x+=((u-.5)*(.33+.22*v)+.13*v*drift)*(-z)+v*wave*23.;
          y=-8.+v*(150.+depth*91.);
          z+=wave*24.;
        }else{
          x+=(u-.5)*(-z)*(.089+.21*(1.-v))-side*v*124.;
          y=-18.+v*(245.+depth*153.);
          z+=33.*wave-117.*v;
        }
        flow=vec3(u,v,seed);
        strength=smoothstep(0.,.23,depth)*(1.-smoothstep(.77,1.,depth));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z,1.);
      }`,
    fragmentShader:`
      uniform float clock,kind;
      uniform vec3 mist,light;
      uniform sampler2D mineral;
      varying vec3 flow;
      varying float strength;
      void main(){
        vec2 p=flow.xy;
        float u=p.x,v=p.y,s=flow.z;
        vec4 a=texture2D(mineral,vec2(u*.51+s-clock*.009,v*.19-clock*.022));
        vec4 b=texture2D(mineral,vec2(u*1.44+s+clock*.011,v*.038+.01*a.b));
        float edge=sin(3.141593*u)*sin(3.141593*v);
        float alpha;
        vec3 tint=mix(mist,light,.36+.57*a.r);
        if(kind>1.5){
          float crest=exp(-abs(v-.22-.084*a.r)*13.);
          alpha=(.094+crest*.36)*smoothstep(.24,.71,.59*a.r+.41*b.b);
          tint=mix(light,mist,smoothstep(.17,.63,v));
        }else if(kind>.5){
          alpha=.23*smoothstep(.23,.68,.62*a.b+.38*b.r)*(1.-v*v);
          tint=mix(light,mist,smoothstep(.13,.72,v));
        }else{
          float slit=1.-smoothstep(.02,.12,b.g);
          alpha=(.052+.079*slit+.044*b.r)*smoothstep(.16,.61,a.r+.27*b.b);
        }
        gl_FragColor=vec4(tint,alpha*max(0.,edge)*strength);
      }`
  });
  const mesh=new T.Mesh(g,material);
  mesh.frustumCulled=false;
  mesh.name='Scattered light';
  mesh.renderOrder=-7;
  return {
    mesh,
    reset(wave,id,p){
      uniforms.stage.value=wave;
      uniforms.kind.value=['ice','belt','syzygy'].includes(id)?2:['ember','rift'].includes(id)?1:0;
      uniforms.light.value.setHex(p.flare);
      uniforms.mist.value.setHex(p.haze);
      uniforms.distanceFlown.value=0;
    },
    update(dt,scroll){
      uniforms.clock.value+=dt;
      uniforms.distanceFlown.value=(uniforms.distanceFlown.value+dt*scroll)%100000;
    }
  };
}
