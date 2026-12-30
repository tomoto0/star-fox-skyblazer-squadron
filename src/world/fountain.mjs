import * as T from 'three';
import { reliefMap } from './bedrock.mjs';

// Each strand is a tapered tube. Material flows upward through its
// continuous trajectory, rolls over the crown, and breaks into droplets.
let branches;
function stems(){
  if(branches)return branches;
  const xyz=[],index=[],ids=[];
  for(let i=0;i<19;i++){
    const start=xyz.length/3;
    for(let j=0;j<=28;j++){
      for(let k=0;k<7;k++){
        const a=2*Math.PI*k/7;
        xyz.push(Math.cos(a),j/28,Math.sin(a));ids.push(i);
        const v=start+j*7+k,w=start+j*7+(k+1)%7;
        if(j)index.push(v-7,w-7,v,v,w-7,w);
      }
    }
  }
  branches=new T.BufferGeometry();
  branches.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  branches.setAttribute('jetID',new T.Float32BufferAttribute(ids,1));
  branches.setIndex(index);
  return branches;
}

export function cascade(uniforms){
  const root=new T.Group();
  const u={...uniforms,grainMap:reliefMap};
  const jets=new T.Mesh(stems(),new T.ShaderMaterial({
    uniforms:u,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    vertexShader:`
      attribute float jetID;uniform float clock,hot;
      varying vec3 path;
      void main(){
        float s=position.y,seed=jetID*2.39996,phase=clock*3.87+seed;
        float spray=fract(jetID*.61);
        float a=seed+.14*sin(phase*.83+s*7.);
        float h=.65+.29*spray+.055*sin(phase);
        float y=4.*s*(1.-s)*h;
        float r=.12+.57*spray+.7*s+.94*s*s;
        float w=(.096+.134*spray)*(1.-.86*s)*(.88+.201*cos(phase*2.-s*43.));
        vec2 center=r*vec2(cos(a),sin(a));
        vec3 p=vec3(center.x,y,center.y);
        p.xz+=position.xz*w;
        p.y+=.022*position.x*s;
        path=vec3(s,seed,position.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 path;
      uniform float clock,hot;
      uniform sampler2D grainMap;
      void main(){
        vec3 g=texture2D(grainMap,vec2(path.y+.042*path.z,3.5*path.x-1.43*clock)).rgb;
        float l=smoothstep(.18,.84,g.g+.18*path.z);
        vec3 water=mix(vec3(.075,.43,.61),vec3(.91,1.76,2.),l);
        vec3 rock=mix(vec3(.47,.021,.002),vec3(3.,1.11,.088),l);
        float gaps=smoothstep(.04,.58,g.b+.29-path.x*.44);
        float alpha=(1.-smoothstep(.39,.87,path.x))*(.4+.43*hot)*gaps;
        gl_FragColor=vec4(mix(water,rock,hot),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  jets.frustumCulled=false;
  // The lower eight puffs curl away from the vent. The crown disperses
  // into wind-blown mist, or soot in the volcanic basins.
  const mist=new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,activeHeight;
      varying vec2 local;varying float alpha,seed;
      void main(){
        float id=float(gl_InstanceID);
        seed=id*2.39996;
        float t=fract(.6123*id+clock*(.47+.139*sin(seed)));
        float high=step(7.5,id);
        float r=mix(9.+18.*t,6.+16.*t,high);
        float y=mix(1.+10.*t,activeHeight*(.69+.4*t+.083*sin(seed)),high);
        vec3 p=vec3(cos(seed)*r+11.*t*t,y,sin(seed)*r);
        vec4 v=viewMatrix*vec4(modelMatrix[3].xyz+p,1.);
        v.xy+=position.xy*(4.+8.*t)*vec2(1.27,.92);
        gl_Position=projectionMatrix*v;
        local=position.xy;alpha=sin(t*3.14159)*smoothstep(4.,30.,activeHeight)*smoothstep(9.,46.,-v.z);
      }`,
    fragmentShader:`
      varying vec2 local;varying float alpha,seed;
      uniform float clock,hot;
      uniform sampler2D grainMap;
      void main(){
        vec2 uv=vec2(local.x+seed,local.y-clock*.49);
        float w=texture2D(grainMap,uv*.32).b+.49*texture2D(grainMap,uv*.71).r;
        float d=(1.-smoothstep(.24,1.,length(local)+.36*(w-.73)))*alpha;
        vec3 col=mix(vec3(.76,1.45,1.64),vec3(.67,.179,.047),hot)*(.6+.58*w);
        gl_FragColor=vec4(col,d*.37*smoothstep(.34,1.,w));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }),28);
  mist.frustumCulled=false;
  root.name='Crown and drifting mist';
  root.add(jets,mist);
  return root;
}
