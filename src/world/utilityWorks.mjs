import { machine } from '../refit/machining.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fuse static hardware into its local armour draw. Both meshes have
// position, normal and colour in shell space. Never modify a prototype.
const assemblies=new Map();
export function integrateWorks(shell,part){
  const skin=shell.children[0];
  const key=shell.name+' / '+part.name;
  if(!assemblies.has(key)){
    const merged=mergeGeometries([skin.geometry,part.geometry]);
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

export function gantries(){
  return machine('Launch shelter service level',m=>{
    for(const s of [-1,1]){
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
}

export function opsWorks(){
  return machine('Concourse stair, platform and pressure risers',m=>{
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
    m.hoop(iron,0,0,-.46,1.09,.25,.29,24);
    m.hoop(steel,0,0,-.19,1.76,.11,.12,32);
    for(let j=0;j<12;j++){
      const a=j*tau/12,dx=Math.cos(a),dy=Math.sin(a);
      const hub=[dx*.77,dy*.77,-.66];
      const rim=[dx*2.91,dy*2.91,.89];
      m.pipe(j%3?steel:chrome,hub,rim,.062,6);
      m.pipe(iron,[1.71*dx,1.71*dy,-.21],rim,.063,6);
      m.pipe(steel,[1.71*dx,1.71*dy,-.21],[dx*1.57,dy*1.57,.32],.042,6);
      if(j%3===0)m.pipe(iron,rim,[0,0,2.17],.039,6);
      m.box(j%3?chrome:ochre,dx*2.94,dy*2.94,1,.27,.17,.24,a);
      m.pin(shadow,dx*2.94,dy*2.94,1.12,.047,.074,6);
    }
    for(const s of [-1,1]){
      m.cable(bronze,[[s*.63,0,-.68],[s*1.49,-.45,-.64],[s*1.48,-.87,-.31],[s*1.04,-1.16,.25]],.064);
      m.pipe(iron,[s*.54,0,-.71],[s*1.91,0,-.71],.27,12);
    }
  });
}

// Built in a six metre radius. The same truss cage can be scaled to a
// tower segment without baking a new copy or changing its hit cylinder.
export function serviceDrum(reactor=false){
  return machine(reactor?'Coolant distribution':'External tower access',m=>{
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
