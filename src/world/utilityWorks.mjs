import { BufferAttribute } from 'three';
import { assembly, casting } from '../refit/workshop.mjs';
import { machine } from '../refit/machining.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fuse static hardware into its local armour draw. Both meshes have
// position, normal and colour in shell space. Never modify a prototype.
const assemblies=new Map();
export function integrateWorks(shell,part){
  const skin=shell.children[0];
  const key=shell.name+' / '+part.name;
  if(!assemblies.has(key)){
    let body=skin.geometry;
    if (part.geometry.attributes.drive) {
      // The source shell is shared with unpowered versions of this site.
      body=body.clone();
      body.setAttribute('drive',new BufferAttribute(new Float32Array(body.attributes.position.count*3),3));
    }
    const merged=mergeGeometries([body,part.geometry]);
    merged.userData.shared=true;
    assemblies.set(key,merged);
  }
  skin.geometry=assemblies.get(key);
  skin.material=part.material;
  skin.name=part.name;
}

const iron=0x344653,steel=0x83969d,chrome=0xc3c9c3,shadow=0x101f2b,
  ochre=0xde863a,bronze=0x925e40;
const tau=2*Math.PI;

function cooler(m,x,y,z,r,h,speed) {
  m.stamp(casting('Intake shroud',ochre,steel),x,y,z,r,r,h,-Math.PI/2);
  m.drive(x,z,speed,()=>{
    m.stamp(casting('Swept impeller',ochre,chrome),x,y,z,r,r,h,-Math.PI/2);
  });
}

function rail(m,x,y,z,width,count){
  for(const h of [.17,.58])m.box(steel,x,y+h,z,width,.059,.071);
  for(let i=0;i<=count;i++)m.box(i%3?iron:ochre,x+width*(i/count-.5),y+.23,z,.074,.78,.095);
}

function condenser(m,x,y,z){
  m.box(iron,x,y,z,1.91,1.48,.75);
  m.box(shadow,x,y,z+.39,1.69,1.28,.24);
  for(let i=0;i<6;i++)m.box(i%3?steel:chrome,x,y-.53+i*.201,z+.51,1.54,.056,.27);
  for(const side of [-1,1])m.box(steel,x+side*.88,y,z+.47,.16,1.36,.35);
}

export function gantries(round=false){
  const name='Launch shelter service level';
  const part=machine(name+(round?' arched':' flat'),m=>{
    // The cylindrical hangar has transverse hoops and a longitudinal
    // ridge. Its flat-roof counterpart vents through two sunken wells.
    if(round){
      m.stamp(casting('Truss spine',ochre,steel),0,10.604,0,1.601,7.047,1.78,-Math.PI/2);
      for(const z of [-6.43,-3.21,0,3.21,6.43]){
        m.hoop(z===0?ochre:iron,0,5.16,z,5.693,.291,.26,22,.39,Math.PI-.78);
        m.hoop(steel,0,5.16,z+.082,5.84,.079,.172,22,.39,Math.PI-.78);
      }
      for(const s of [-1,1]){
        m.pipe(iron,[s*1.82,10.52,-6.49],[s*1.82,10.52,6.49],.164);
        m.stamp(casting('Manifold',ochre,steel),0,9.037,s*7.23,2.07,1.06,s*.961);
      }
    }else for(const z of [-3.21,3.21]){
      m.box(shadow,0,8.44,z,4.76,.336,4.75);
      cooler(m,0,8.771,z,2.139,1.51,z<0?-4.8:5.3);
    }
    for(const s of [-1,1]){
      m.stamp(casting('Airlock',ochre,steel),s*8.12,2.174,0,1.23,1.246,.88,0,s*Math.PI/2);
      m.stamp(casting('Hoist',ochre,steel),0,6.313,s*8.106,1.12,.918,s*.888);
      // The round shelter has a single feed from the apron. Preserve
      // the opposite side for the access ladder and its service lane.
      if(!round || s>0)m.stamp(casting('Switchboard',ochre,chrome),s*8.017,2.353,4.312,1.413,1.44,1.284,0,s*Math.PI/2);
      const z=s*7.43;
      rail(m,0,6.58,z,9,8);
      for(let i=0;i<3;i++){
        const x=-1.49+i*1.53;
        m.box(iron,x,7.31,s*6.89,1.42,1.26,.99);
        m.hoop(steel,x,7.31,s*7.42,.48,.109,.17,16);
        for(let j=0;j<4;j++){
          m.box(shadow,x,7.31,s*7.52,.89,.078,.04,j*.785);
        }
      }
      for(const k of [-1,1]){
        for(let i=0;i<2;i++){
          const x=k*(6.73-i*.285);
          m.cable(i?bronze:steel,[[x,1,z],[x,5.39,z],[x-k*1.01,6.31,z],[k*3,6.43,z]],.106);
          for(let j=0;j<4;j++)m.pipe(iron,[x,1+j,z],[x,1.15+j,z],.142,7);
        }
        for(let i=0;i<4;i++)m.box(i%2?shadow:ochre,k*5.63,1.3+i*.31,z,.84,.223,.27,.21);
      }
    }
  });
  // Keep the lookup name stable while caching each roof separately.
  part.name=name;
  return part;
}

export function opsWorks(){
  return machine('Concourse stair, platform and pressure risers',m=>{
    m.stamp(casting('Watch deck',ochre,chrome),-3.083,10.478,2.728,4.482,1.519,2.466);
    m.stamp(casting('Truss spine',ochre,steel),-3.073,11.477,0,3.117,2.525,1.253,-Math.PI/2);
    m.stamp(casting('Switchboard',ochre,steel),5.828,3.974,2.784,1.289,1.769,1.27);
    // A sheltered crew entrance and rooftop air handlers.
    m.stamp(casting('Lantern',iron,chrome),-3.063,10.497,-2.697,4.464,1.083,-.978);
    m.stamp(casting('Airlock',ochre,steel),-5.86,3.97,2.719,1.31,1.435,1);
    m.box(iron,-5.86,2.166,3.33,3.84,.31,2.94);
    m.box(iron,-5.86,4.28,2.3,3.1,4.16,1.12);
    cooler(m,4.44,9.894,.77,1.657,1.24,-4.27);
    // A rotating array sits above a cross-braced tower. Fixed side
    // extractors exhaust into the gap below the bridge wings.
    for(const side of [-1,1]){
      m.stamp(casting('Extractor',ochre,steel),side*6.53,4.615,-2.725,1.15,1.15,-.74);
      for(const z of [-.68,.68]){
        m.pipe(steel,[-3+side*.89,11.66,z],[-3+side*.39,13.27,z*.55],.091);
        m.pipe(iron,[-3+side*.89,11.68,z],[-3-side*.39,13.14,z*.55],.052);
      }
    }
    m.box(iron,-3,13.06,0,1.67,.29,1.33);
    m.drive(-3,0,1.38,()=>m.stamp(casting('Sector array',ochre,steel),-3,13.792,0,1.51,1.17,1.3));
    for (const s of [-1,1]) {
      m.cable(ochre,[[s*8.7,6.17,3.13],[s*8.71,9.67,3.13],[s*8.17,9.9,3.13],[s*6.73,9.9,3.13]],.082);
      for(let j=-3;j<=3;j++) m.box(steel,s*8.39,8.22,j,1.21,.18,.6,.08*s);
    }
    rail(m,7.87,9.85,3.51,2.92,5);
    for (let i=0;i<3;i++) condenser(m,-6.06+2.38*i,4.11,-3.24);
    for(const s of [-1,1]){
      m.stamp(casting('Manifold',ochre,chrome),s*9.56,7.827,.06,2.259,1.24,.91,0,s*Math.PI/2);
      m.stamp(casting('Baffle',ochre,steel),s*5.79,1.181,4.084,1.84,.963,.911);
      m.box(shadow,s*6.225,9.76,-1.912,2.714,.259,1.46);
    }
    m.box(iron,0,6.41,4,17.8,.43,.81);
    rail(m,0,6.61,4.39,17.7,16);
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const x=s*(3.26+j*.34);
        m.cable(j===1?ochre:steel,[[x,2,3.17],[x,5.14,3.21],[x+s*.55,6.4,3.36]],.133);
      }
      m.box(iron,s*6.61,6.21,3.24,3.28,.21,1.7);
      for(let i=0;i<5;i++)m.box(i%2?steel:iron,s*(5.59+.55*i),6,3.66,.27,1,.29,.33*s);
    }
    for(let i=0;i<3;i++)condenser(m,-.25+2.24*i,10.48,3.19);
    m.box(iron,-4.56,10.21,3.33,4.5,.65,1.02);
    rail(m,-4.56,10.52,3.8,4.42,5);
    for(let j=0;j<12;j++){
      const y=2.45+j*.3,x=-3.15+j*.48;
      m.box(steel,x,y,3.37,.49,.13,.94);
      if(j%3===0)m.box(iron,x,y+.39,3.86,.082,.82,.081);
    }
    m.box(ochre,-.51,4.92,3.86,6.76,.09,.1,.56);
  });
}

// Reversible drive on the back, tensioned spokes on the face and bolted
// lugs at the rim. The assembly rotates about the existing azimuth axis.
export function dishRig(){
  return machine('Parabolic array feed and drive',m=>{
    m.stamp(casting('Receiver'),0,0,2.175);
    m.stamp(casting('Feed coupling',ochre,chrome),0,0,-.944,1.296,1.296,-1.442);
    m.hoop(iron,0,0,-.46,1.09,.25,.29,32);
    m.hoop(steel,0,0,-.19,1.76,.11,.12,48);
    m.hoop(iron,0,0,.921,3.003,.079,.139,96);
    m.hoop(chrome,0,0,.996,3.024,.055,.054,96);
    const at=(a,r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
    // Spokes end inside the hub, the circumferential rails or the
    // reflector. Leave their buried cross-sections open.
    const spoke=(c,a,b,r,n)=>m.pipe(c,a,b,r,n,r,false);
    for(let j=0;j<24;j++){
      const a=j*tau/24,b=a+tau/24;
      const rim=at(a,2.988,.932),seat=at(a,1.72,-.185);
      spoke(iron,at(a,.653,-.471),rim,.048,6);
      spoke(steel,at(a,.917,-.515),seat,.066,6);
      spoke(j%2?iron:steel,seat,rim,.048,6);
      spoke(iron,seat,at(b,2.42,.403),.037,5);
      spoke(steel,at(b,2.42,.403),at(b,2.42,.639),.039,5);
      if(j%6===0){
        m.pipe(iron,rim,at(a,.269,2.095),.041,7);
        m.pipe(steel,at(a,2.995,.928),at(a,2.537,1.119),.061,8);
        m.pipe(chrome,at(a,2.578,1.106),at(a,.261,2.093),.019,6);
      }
      m.box(j%3?chrome:ochre,rim[0],rim[1],.965,.233,.141,.142,a);
      m.pin(shadow,rim[0],rim[1],1.031,.041,.046,6);
    }
    for(const s of [-1,1]){
      m.cable(bronze,[[s*.63,0,-.68],[s*1.49,-.45,-.64],[s*1.48,-.87,-.31],[s*1.04,-1.16,.25]],.064);
      m.pipe(iron,[s*.54,0,-.71],[s*1.91,0,-.71],.27,12);
      m.stamp(casting('Hub'),s*1.912,0,-.71,.409,.409,.423,0,s*Math.PI/2);
    }
  });
}

export function forkMount(){
  return assembly('Elevation yoke',ochre,steel,({pipe,drum,box,fit,cable})=>{
    drum(iron,0,.325,0,2.241,.723,24,1.892);
    drum(ochre,0,.754,0,1.928,.136);
    for(const s of [-1,1]){
      const seat=[s*2.953,4.654,-1.004];
      pipe(steel,[s*.82,.468,0],seat,.584,8,.358);
      pipe(iron,[s*1.471,.379,-.155],[s*3.12,4.562,-1.062],.318,8,.274);
      fit('Hub',s*3.179,4.667,-1,.667,.667,.92,0,s*Math.PI/2);
      box(ochre,s*2.181,3.22,-.764,.623,.532,.764,-s*.56);
      cable(shadow,[[s*1.13,.584,.451],[s*2.328,2.02,-.088],[s*2.952,4.203,-.871]],.114);
    }
  });
}

// Built in a six metre radius. The same truss cage can be scaled to a
// tower segment without baking a new copy or changing its hit cylinder.
export function serviceDrum(reactor=false){
  return machine(reactor?'Coolant distribution':'External tower access',m=>{
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2;
      m.stamp(casting(j===0?'Airlock':'Manifold',ochre,steel),
        5.573*Math.sin(a),3.687,5.573*Math.cos(a),1.236,1.342,1.126,0,a);
    }
    m.stamp(casting('Traverse',ochre,steel),0,9.39,0,5.185,5.185,1.376,-Math.PI/2);
    if(reactor){
      for(const angle of [Math.PI/8,Math.PI*9/8]){
        m.stamp(casting('Capacitor bay',ochre,steel),3.16*Math.sin(angle),11.85,3.16*Math.cos(angle),
          1.117,2.32,1.263,0,angle);
      }
      cooler(m,0,15.8,0,2.957,1.508,3.41);
      for(let j=0;j<4;j++){
        const a=Math.PI/4+j*Math.PI/2;
        m.stamp(casting('Greave',ochre,steel),3.531*Math.sin(a),11.763,3.531*Math.cos(a),
          1.149,2.406,1.55,0,a);
      }
    }
    for(let j=0;j<16;j++){
      const u=j*tau/16,v=u+tau/16;
      const p=(a,r,y)=>[r*Math.sin(a),y,r*Math.cos(a)];
      const r0=5.82,r1=5.34;
      for(const y of [1.26,5.84,6.38]){
        const r=y<2?r0:r1;
        m.pipe(y===5.84?steel:iron,p(u,r,y),p(v,r,y),y<6?.137:.063,6);
      }
      m.pipe(j%4?steel:ochre,p(u,r0,1.24),p(u,r1,6.52),.107,7);
      if(j%4===0||reactor){
        const x=p(u,r0,1.8),q=p(u,r1,5.58);
        m.pipe(bronze,x,q,.21,10);
        for(const t of [.11,.63,.87]){
          const at=k=>x.map((z,i)=>z+k*(q[i]-z));
          m.pipe(steel,at(t),at(t+.042),.26,8);
        }
      }else{
        m.pipe(iron,p(u,r0,1.47),p(v,r1,4.98),.073,6);
      }
    }
  });
}

export function relayDeck(){
  return machine('Relay generator and escape ladder',m=>{
    rail(m,0,6.54,5.57,8.7,8);
    m.box(iron,0,14.674,-4.498,9.94,2.989,1.083);
    m.stamp(casting('Watch deck',ochre,steel),0,14.813,-4.948,4.817,1.746,-1.188);
    m.stamp(casting('Switchboard',ochre,chrome),0,3.638,4.895,2.338,1.541,1.674);
    for(const s of [-1,1]){
      m.box(iron,4.44*s,9.77,5.24,.28,6.73,.34);
      m.box(steel,3.46*s,8.1,5.61,.178,3.28,.2);
      for(let j=0;j<3;j++)condenser(m,2.21*s,8.16+j*1.67,5.39);
      m.cable(bronze,[[4.26*s,6.48,5.62],[4.26*s,11.84,5.62],[3.8*s,12.4,5.5],[2.29*s,12.44,5.32]],.125);
      m.box(steel,.45*s,10.17,5.44,.095,7.43,.136);
    }
    for(let j=0;j<17;j++)m.box(j%4?chrome:ochre,0,6.87+j*.4,5.44,.92,.082,.14);
    m.box(shadow,0,13.9,5.27,9.2,.32,1.75);
    rail(m,0,14.07,6.03,9.06,9);
  });
}

export function loadingApron(){
  return assembly('Offshore ground equipment',ochre,steel,({fit,pipe,deck})=>{
    // The travelling hoist hangs from the existing recovery crane.
    fit('Watch deck',28,21.364,20.062,4.75,1.877,2.29);
    fit('Hoist',28,16.884,35.978,2.283,3.443,2.139);
    for(const side of [-1,1]){
      for(const i of [-3,-1,1,3]){
        const x=8.7*i;
        fit('Manifold',x,1.726,side*25.755,2.311,2.331,side*1.87);
      }
      // Landing deck at Y=5.37. Low wheel stops are clear of the crane.
      for(let i=0;i<3;i++){
        const x=side*(9.48+5.76*i),z=22.324;
        deck(iron,x,5.662,z,4.879,.596,1.066,.19);
        pipe(ochre,[x-1.94,6.035,z],[x+1.94,6.035,z],.215,7);
      }
    }
  });
}

// The harbour hoist used to pass through the control room. Run the jib
// fore and aft instead. A moving cage stays inside the fixed tower legs.
export function dockHoist() {
  return machine('Harbour derrick',m=>{
    m.box(iron,0,1.4,0,3.43,.81,3.45);
    m.box(ochre,0,1.99,0,3.16,.39,3.12);
    for(const side of [-1,1]){
      for(const z of [-1.21,1.21]){
        m.pipe(steel,[side*1.21,1.83,z],[side*1.21,15.42,z],.168,8);
        for(let j=0;j<5;j++){
          const y=2.21+j*2.58;
          m.pipe(j%2?iron:ochre,[side*1.21,y,z],[-side*1.21,y+2.58,z],.082,5);
          m.pipe(iron,[side*1.21,y,z],[side*1.21,y+2.58,-z],.085,5);
          m.box(steel,side*1.21,y,z,.38,.34,.4);
        }
      }
      for(const x of [-.88,.88]){
        m.pipe(iron,[x,15.46,0],[x,18.88,0],.129);
        m.pipe(steel,[x,18.83,0],[x,16.27,side*3.6],.068);
        m.pipe(shadow,[x,18.85,0],[x,16.32,side>0?7:-3.69],.048);
      }
      const x=side*.89;
      for(const y of [15.06,16.26]) m.box(iron,x,y,1.67,.22,.233,11.05);
      for(let i=0;i<9;i++){
        const z=-3.73+1.2*i;
        m.pipe(i%3?steel:ochre,[x,15.09,z],[x,16.25,z+1.2],.123,6);
        m.pipe(iron,[x,16.25,z],[x,15.09,z+1.2],.096,5);
        m.pipe(iron,[x,16.27,z],[-x,16.27,z],.082,5);
      }
    }
    m.driveY(8.91,()=>{
      m.box(ochre,0,3.54,0,1.94,2.43,1.81);
      m.box(shadow,0,3.75,0,2,1.02,1.88);
      for(const side of [-1,1]){
        m.box(0x89e2fc,0,3.86,.95*side,1.59,.69,.048);
        m.box(0x81cddc,side*1.01,3.86,0,.048,.69,1.5);
        m.box(iron,0,3.88,1.01*side,.099,.91,.09);
      }
      for(let j=0;j<4;j++) m.box(shadow,j*.419-.62,2.88,.928,.18,.4,.08,-.42);
    });
    m.box(ochre,0,15.71,-3.13,2.69,1.88,1.42);
    m.stamp(casting('Switchboard',ochre,steel),0,15.79,-3.85,.91,.72,-.57);
    m.stamp(casting('Hoist',ochre,steel),0,15.28,6.95,.82,.81,.85);
    m.box(ochre,0,18.83,0,2.19,.29,.51);
    m.box(0xffdf81,0,19.16,0,.38,.48,.36);
  });
}

// Split band clamps, fluted insulation, expansion joints and hot lips
// follow each stack. The radiator fins are fixed outside the hot throat.
export function heatExchanger() {
  return machine('Geothermal heat exchanger',m=>{
    m.pipe(shadow,[0,1,0],[0,18.65,0],2.09,32,1.51);
    for(let i=0;i<12;i++) {
      const a=i*tau/12, s=Math.sin(a), c=Math.cos(a);
      m.pipe(i%3?iron:bronze,[s*2.12,1.1,c*2.12],[s*1.56,18,c*1.56],.114,6);
      if(i%3===0) m.stamp(casting('Greave',ochre,steel),s*1.93,6.77,c*1.93,1.11,3.17,.85,0,a);
    }
    for(const y of [2.28,10.47,14.72,17.79]){
      const r=2.27-.031*y;
      m.pipe(iron,[0,y-.38,0],[0,y+.26,0],r+.112,24,r);
      m.pipe(steel,[0,y-.13,0],[0,y+.045,0],r+.165,24);
    }
    cooler(m,0,18.65,0,1.63,1.2,3.85);
  });
}
