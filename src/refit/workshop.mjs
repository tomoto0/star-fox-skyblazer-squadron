import * as T from 'three';
import { parts as spoilers } from './spoilersData.mjs';
import { paintedMesh } from './packedMesh.mjs';
import { parts as skyworks } from './skyworksData.mjs';
import { parts as turbine } from './turbineData.mjs';
import { parts as precision } from './precisionData.mjs';
import { parts as flightworks } from './flightworksData.mjs';
import { machine } from './machining.mjs';
import { parts as mechanisms } from './armatureData.mjs';
import { colors, parts } from './battalionData.mjs';

const tools=new Map();

export function casting(name,paint=0xcd3a2d,hull=0x697988){
  const key=name+'/'+paint+'/'+hull;
  if(!tools.has(key)){
    const palette=colors.map(c=>new T.Color('#'+c));
    palette[7].setHex(paint);
    palette[8].setHex(hull);
    palette[9].setHex(0x212e43);
    tools.set(key,paintedMesh(parts[name]??mechanisms[name]??flightworks[name]??precision[name]??skyworks[name]??turbine[name]??spoilers[name],palette));
  }
  return tools.get(key);
}

// Rigid assemblies are baked once per class and finish. The source parts
// never change when another squadron, turret or relay is constructed.
export function assembly(name,paint,hull,draw){
  return machine(name+' / '+paint+'/'+hull,m=>{
    const fit=(part,...transform)=>m.stamp(casting(part,paint,hull),...transform);
    // Horizontal armour, with independent crown and lower chamfers.
    function deck(c,x,y,z,w,h,d,cut=.19,inset=.84){
      const layer=(height,scale)=>{
        const u=w*.5*scale,v=d*.5*scale;
        return [[-1+cut,-1],[-1,-1+cut],[-1,1-cut],[-1+cut,1],
          [1-cut,1],[1,1-cut],[1,-1+cut],[1-cut,-1]].map(([a,b])=>[x+a*u,y+h*height,z+b*v]);
      };
      const base=layer(-.5,.88),lo=layer(-.29,1),hi=layer(.22,1),top=layer(.5,inset);
      m.cover(base.slice().reverse(),c,.55);
      m.skin(base,lo,c,.65);m.skin(lo,hi,c,.91);m.skin(hi,top,c,1.17);
      m.cover(top,c);
    }
    const drum=(c,x,y,z,r,h,n=24,r2=r)=>m.pipe(c,[x,y-h*.5,z],[x,y+h*.5,z],r,n,r2);
    draw({...m,deck,drum,fit});
  });
}


// The socket and grille remain attached to the skin. Only the swept
// vanes rotate. Use a new transform and the same buffers at every station.
export function liftRotor(x,y,z,r,depth){
  const rotor=assembly('Lift rotor',0xb15327,0x8193a4,({fit})=>fit('Rotor',0,0,0));
  rotor.name='Lift rotor';
  rotor.rotation.x=-Math.PI/2;
  rotor.position.set(x,y,z);
  rotor.scale.set(r,r,depth);
  return rotor;
}
