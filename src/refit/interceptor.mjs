import * as T from 'three';
import fan from './fanData.mjs';
import { FlightAlloy, plantClock } from './alloy.mjs';

// Normalised around the existing combat mount. Z runs from nose to tail.
// Each cross-section gives longitudinal station, half span, height,
// and vertical offset. The sockets stay put when planforms change.
const designs={
  drone:{paint:0xd38336,metal:0x72859b,glass:0x56d6ef,
    nose:[[-.48,.017,.014,0],[-.40,.053,.047,.002],[-.30,.076,.062,.004],[-.17,.13,.09,0]],
    stations:[[.056,-.205,.323,.002,.058],[.20,-.11,.302,-.006,.05],[.357,-.062,.18,.018,.035],[.435,-.044,.13,.04,.02],[.51,.092,.152,.113,.008]]},
  lancer:{paint:0xe43e46,metal:0x996775,glass:0xffba69,
    nose:[[-.57,.004,.007,-.012],[-.44,.032,.026,0],[-.32,.064,.048,.003],[-.17,.102,.067,0]],
    stations:[[.049,-.21,.28,.018,.04],[.19,-.09,.24,0,.042],[.275,-.051,.126,.017,.025],[.434,-.19,.094,.026,.021],[.485,-.30,-.19,.061,.006]]},
  ray:{paint:0x37abc6,metal:0x417897,glass:0x9affdd,
    nose:[[-.432,.032,.013,-.013],[-.40,.081,.033,-.012],[-.31,.099,.051,-.01],[-.17,.135,.063,0]],
    stations:[[.04,-.197,.29,.004,.049],[.194,-.172,.23,.017,.044],[.325,-.16,.142,.04,.032],[.415,-.074,.137,.028,.023],[.526,.04,.22,-.03,.013],[.562,.16,.241,-.066,.006]]}
};

// The outer stations are measured on the wing, so a moving tip can
// mount on each real edge without a second, overlapping pair of wings.
const variants={
  fighter: ['drone',0xc03531,0x8b929d,0xffb963,[[.33,-.16,.22,.014,.047],[.442,.106,.248,.048,.022],[.512,.214,.34,.122,.009]]],
  harrier: ['lancer',0xbd223c,0x615065,0xff9473,[[.316,-.218,.08,.02,.034],[.448,-.275,.045,.038,.02],[.476,-.433,-.201,.115,.008]]],
  skytalon:['drone',0xed6626,0x564751,0xffdf81,[[.301,.01,.199,-.04,.037],[.432,.086,.137,.05,.023],[.51,-.086,.02,.16,.009]]],
  strafer: ['ray',0xc65336,0x796177,0xffbf81,[[.347,-.087,.294,.036,.036],[.398,-.106,.157,.021,.024],[.548,-.098,-.015,.03,.011]]],
  seeker:  ['drone',0x39bea3,0x44647a,0x82ffd5,[[.317,.043,.298,.003,.05],[.457,.219,.341,-.033,.028],[.512,.332,.421,-.087,.008]]],
  sniper:  ['lancer',0x537ecd,0x41506d,0x90dcff,[[.246,-.218,.145,.012,.041],[.306,-.297,-.031,.021,.029],[.414,-.125,.014,.137,.009]]],
  bomber:  ['ray',0xc3712d,0x687288,0xffb578,[[.303,-.187,.246,.027,.052],[.414,-.064,.284,.032,.048],[.503,.026,.25,.096,.023]]],
  phantom: ['ray',0x8f6cde,0x47415e,0xa4b1ff,[[.308,-.21,.081,.058,.037],[.461,-.028,.113,.025,.024],[.541,.217,.299,-.077,.01]]],

};
for(const [id,[base,paint,metal,glass,outer]] of Object.entries(variants)){
  const origin=designs[base];
  designs[id]={paint,metal,glass,nose:origin.nose,stations:[...origin.stations.slice(0,2),...outer]};
}
export const wingDesign=type=>Object.hasOwn(designs,type)?designs[type]:null;

// Keep a single pressure-hull draw. Windows sit on a smooth, tinted
// substrate. The canopy reflects the sky as the fighter banks. Deriving
// from FlightAlloy preserves the material when hit flashes clone the skin.
class GlazedHull extends FlightAlloy {
  onBeforeCompile(shader){
    super.onBeforeCompile(shader);
    shader.uniforms.rotorTime=plantClock;
    shader.vertexShader=`attribute float glassMask, spindle;
      uniform float rotorTime;
      varying float glazing;
      vec2 spinFan(vec2 p) {
        float a=spindle*rotorTime*18.;
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c)*p;
      }
    `+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        if(spindle!=0.) {
          vec2 blade=spinFan(objectNormal.xy*vec2(1.,.87));
          objectNormal.xy=blade*vec2(1.,1./.87);
        }`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        glazing=glassMask;
        if(spindle!=0.) {
          vec2 pivot=vec2(.165*spindle,.007);
          vec2 p=spinFan((position.xy-pivot)*vec2(1.,1./.87));
          transformed.xy=pivot+p*vec2(1.,.87);
        }`);
    shader.fragmentShader='varying float glazing;\n'+shader.fragmentShader
      .replace('float panel=max(gap.x,gap.y);','float panel=max(gap.x,gap.y)*(1.-glazing);')
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.135,glazing);
        metalnessFactor=mix(metalnessFactor,.55,glazing);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        vec3 glassEye=normalize(vViewPosition);
        vec3 ray=reflect(-glassEye,normal);
        float highlight=pow(clamp(dot(ray,vec3(-.46,.79,.40)),0.,1.),16.);
        float horizon=smoothstep(-.08,.17,ray.y);
        float glassRim=pow(1.-clamp(abs(dot(glassEye,normal)),0.,1.),3.);
        float band=1.-smoothstep(.0,.08,abs(ray.y+.08));
        vec3 sky=mix(vec3(.005,.016,.048),vec3(.048,.17,.29),horizon);
        float dash=smoothstep(.61,.86,cos(skinP.x*11.))*smoothstep(.58,1.,-ray.y);
        totalEmissiveRadiance+=glazing*(sky+vec3(.26,.52,.74)*(glassRim+.38*band)
          +vec3(1.22,1.08,.91)*highlight+vec3(.044,.49,.39)*dash);
      `);
  }
}

export function interceptor(type,size) {
  const spec=designs[type], paint=new T.Color(spec.paint),metal=new T.Color(spec.metal);
  const dark=new T.Color(0x192333), seam=new T.Color(0x0b1420), silver=new T.Color(0xcad7dc);
  const lens=new T.Color(spec.glass), glass=new T.Color(0x123951);
  const xyz=[],rgb=[],idx=[],windows=[],blades=[];
  function face(p,q,r,s,c,l=1){
    const j=xyz.length/3;
    if(c===glass || c===lens)windows.push(j);
    for(const v of [p,q,r,s]){
      xyz.push(...v);
      rgb.push(c.r*l,c.g*l,c.b*l);
    }
    idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  function shell(stations,tint,cx=0,rays=16,power=.78){
    let last;
    const shape=a=>Math.sign(a)*Math.abs(a)**power;
    for (const [z,w,h,y] of stations) {
      const ring=[];
      for(let i=0;i<=rays;i++) {
        const a=2*Math.PI*i/rays;
        ring.push([cx+w*shape(Math.cos(a)),y+h*shape(Math.sin(a)),z]);
        if(last&&i)face(last[i-1],last[i],ring[i],ring[i-1],tint(i,z),.82+.19*Math.sin(a));
      }
      if (!last) {
        const start=xyz.length/3;
        for (let j=0;j<rays;j++) {
          xyz.push(...ring[j]);
          rgb.push(seam.r,seam.g,seam.b);
          if (j>=2) idx.push(start,start+j,start+j-1);
        }
      }
      last=ring;
    }
  }
  shell([...spec.nose,[-.067,.134,.101,0],[.045,.118,.089,0],[.194,.10,.066,-.006],
    [.29,.082,.05,0],[.34,.061,.032,0],[.375,.002,.003,0]],
    (i,z)=>z<-.40?silver:z<-.22?paint:i%12===1?seam:i%6===0?dark:metal,0,24);
  // Recessed cockpit, two sill beams and a curved segmented windscreen.
  shell([[-.285,.018,.012,.045],[-.196,.062,.038,.067],[-.092,.082,.061,.084],
    [-.02,.089,.065,.083],[.048,.074,.053,.08],[.113,.044,.016,.079],[.146,.003,.002,.07]],
    (i,z)=>i>16||i<=2||i>=15?dark:z>.10?metal:i===5||i===11?lens:glass,0,32,1);
  for(const side of [-1,1]) {
    // Three skin panels per rib. Raised spar caps and a tapered leading
    // edge wrap around the wing rather than floating above it.
    const rib=([x,front,back,y,h],v,thickness,offset=0)=>[
      side*x,y+h*thickness+offset,front+(back-front)*v
    ];
    const cuts=[0,.067,.093,.15,.21,.50,.523,.78,.81,.965,1];
    const heights=[0,.62,.68,.87,.98,.86,.83,.5,.44,.16,0];
    for(let i=1;i<spec.stations.length;i++){
      const a=spec.stations[i-1],b=spec.stations[i];
      for(let j=1;j<cuts.length;j++){
        const material=[null,silver,seam,paint,paint,metal,dark,i===2?paint:dark,seam,metal,silver][j];
        for(const sign of [-1,1]){
          const P=(k,v)=>rib(k,cuts[v],heights[v]*sign);
          face(P(a,j-1),P(a,j),P(b,j),P(b,j-1),material,sign===1?1.07:.75);
        }
      }
    }
    const end=spec.stations.at(-1);
    for(let j=1;j<cuts.length;j++){
      const a=cuts[j-1],b=cuts[j],h=heights[j-1],k=heights[j];
      // A very narrow bevel at the two knife edges avoids zero-area faces.
      face(rib(end,a,h,.00004),rib(end,b,k,.00004),rib(end,b,-k,-.00004),rib(end,a,-h,-.00004),metal);
    }
    // Service panels follow the wing taper, including the underside bevel.
    const inner=spec.stations[1],outer=spec.stations[2];
    const panelAt=(u,v,h)=>{
      const ribAt=inner.map((n,k)=>n+(outer[k]-n)*u);
      const f=(v-.21)/.29;
      return rib(ribAt,v,.98-.12*f,h);
    };
    for(let j=0;j<8;j++){
      const u=.194+j*.084,lo=.264+j*.007,hi=.453-j*.003;
      const p=(x,t)=>panelAt(u+x,t+.011*x,.0014);
      face(p(0,lo),p(.053,lo),p(.053,hi),p(0,hi),seam);
      face(p(.053,lo),p(.064,lo),p(.064,hi),p(.053,hi),silver);
    }
    // Squadron flash inlaid along the real tapered surface, not a
    // billboard. Bias away from the two rows of ventilation slots.
    const flash=(u,v)=>{
      const row=inner.map((n,k)=>n+(outer[k]-n)*u);
      return rib(row,v,.83-(v-.523)*.33/.257,.002);
    };
    for(const u of [.16,.37]){
      face(flash(u,.546),flash(u+.12,.546),flash(u+.29,.758),flash(u+.17,.758),u<.3?silver:paint,1.18);
    }
    // Turbine fairing, ceramic leading lip, compressor ribs, inset baffles.
    const x=.165*side;
    // Bake the rolled lip and swept fan into the same draw as the hull.
    const colours=[silver,metal,seam,dark,lens,new T.Color(0x596a85)];
    for(let i=0;i<fan.triangles.length;i+=4){
      const slot=fan.triangles[i+3],colour=colours[slot];
      // Only the swept vanes rotate. Their roots are inside the lip
      // and use the dark leading edge or the blue steel of the blade.
      if(slot===5 || (slot===0 && [0,1,2].some(j=>{
        const p=fan.triangles[i+j]*3;
        return Math.hypot(fan.position[p],fan.position[p+1]/.87)<2700;
      })))blades.push([xyz.length/3,side]);
      for(let j=0;j<3;j++){
        const p=fan.triangles[i+(side>0?j:2-j)]*3;
        idx.push(xyz.length/3);
        xyz.push(x+side*fan.position[p]*1e-5,.007+fan.position[p+1]*1e-5,-.263+fan.position[p+2]*1e-5);
        rgb.push(colour.r,colour.g,colour.b);
      }
    }
    const duct=[[-.225,.051,.043,.007],[-.217,.051,.043,.007],
      [-.18,.053,.046,.006],[-.161,.054,.047,.006],[-.146,.055,.046,.005],
      [.041,.071,.068,-.002],[.174,.073,.067,-.01],[.216,.069,.063,-.016],[.244,.071,.067,-.016],
      [.32,.056,.057,-.016],[.367,.053,.051,-.016],[.367,.044,.039,-.016]];
    shell(duct,(i,z)=>z<-.23?seam:z===-.217||z===.244?silver:z===-.146||z===.216?dark:
      (i%12===4||i%12===5||i%12===6)?paint:metal,x,24);
    for(let j=0;j<6;j++){
      const z=.006+j*.028;
      const a=x-.031,b=x+.031;
      face([a,.061,z],[b,.061,z],[b,.063,z+.021],[a,.063,z+.021],seam);
      face([a,.063,z+.021],[b,.063,z+.021],[b,.069,z+.027],[a,.069,z+.027],silver);
    }
    // Canted, double-skinned tail planes with contrasting recognition marks.
    const tip=spec.nose===designs.lancer.nose ? .225 : spec.nose===designs.ray.nose ? .109 : .159;
    const fin=(h,v,s)=>[x+side*(.053*h+s*.009*(1-.8*h)),.018+tip*h,.043+.209*h+(.24-.159*h)*v];
    for (const sign of [-1,1]){
      let lo=0;
      for (const [hi,color] of [[.52,dark],[.61,silver],[.81,paint],[.86,seam],[1,paint]]){
        face(fin(lo,0,sign),fin(lo,1,sign),fin(hi,1,sign),fin(hi,0,sign),color);
        lo=hi;
      }
      const v=sign===1?0:1;
      face(fin(0,v,-1),fin(0,v,1),fin(1,v,1),fin(1,v,-1),silver);
    }
    face(fin(1,0,-1),fin(1,0,1),fin(1,1,1),fin(1,1,-1),paint);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  const panes=new Uint8Array(xyz.length/3);
  for(const start of windows)panes.fill(1,start,start+4);
  geometry.setAttribute('glassMask',new T.BufferAttribute(panes,1));
  const spindle=new Int8Array(panes.length);
  for(const [at,side] of blades)spindle.fill(side,at,at+3);
  geometry.setAttribute('spindle',new T.BufferAttribute(spindle,1));
  const finish=new GlazedHull(size);
  finish.side=T.DoubleSide;
  const hull=new T.Mesh(geometry,finish);
  hull.scale.setScalar(size);
  hull.name=type+' • pressure hull';
  return hull;
}
