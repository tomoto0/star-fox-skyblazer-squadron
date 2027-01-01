import * as T from 'three';
import { machine } from './machining.mjs';

const tau=2*Math.PI,steel=0x647990,bright=0xb4c7d1,dark=0x142134,copper=0xbd7649;
const polar=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z];

// All reactor hardware is local to its mount, never the scaled hit radius.
// Destroying a socket darkens just that socket, not the shared mould.
export function coolingJacket(radius){
  const ring=machine('Reactor coolant manifold',({hoop,slab,pin,cable})=>{
    hoop(dark,0,0,-.092,1.03,.306,.24,48);
    hoop(copper,0,0,.051,1.104,.048,.068,48);
    for(let i=0;i<16;i++){
      const a=i*tau/16;
      const cheek=[[a-.172,.942],[a-.138,1.161],[a+.056,1.212],[a+.174,1.018]];
      slab(i%4===0?bright:steel,cheek.map(([u,r])=>polar(u,r).slice(0,2)),.087,.144,.17);
      const [x,y]=polar(a-.032,1.125);
      pin(dark,x,y,.151,.047,.029,6);
      pin(bright,x,y,.18,.023,.017,6);
      if(i%2===0){
        for(const r of [1.028,1.09]){
          cable(copper,[polar(a-.32,r,.075),polar(a-.23,r,.204),polar(a+.16,r,.208),
            polar(a+.28,r,.136),polar(a+.33,r,.068)],.021,5);
        }
      }
    }
  });
  ring.material=ring.material.clone();
  ring.material.userData.shared=false;
  // Outer hoses sit behind the rotating slip ring and charge latches.
  ring.scale.set(1.13*radius,1.13*radius,radius);
  ring.position.z=-.134*radius;
  return ring;
}

// An irregular stepped liner with sheared ceramic tabs. The broken edges
// carry the heat, leaving the interior dark enough to read as a dead target.
export function burntSocket(radius){
  const wreck=machine('Ruptured reactor liner',({skin,cover,slab})=>{
    const rows=[[],[],[],[]];
    for(let i=0;i<48;i++){
      const a=i*tau/48,s=Math.sin(13*a+.5)*.043+Math.cos(19*a)*.037;
      rows[0].push(polar(a,.19+s,.117));
      rows[1].push(polar(a,.391+s,.146+.68*s));
      rows[2].push(polar(a,.554+.64*s,.231+s));
      rows[3].push(polar(a,.763,.127));
      if(i%3===0){
        const pts=[[a-.049,.39+s],[a-.13,.67],[a+.12,.706],[a+.102,.5-s]];
        slab(i%2?0x433540:0x342931,pts.map(([u,r])=>polar(u,r).slice(0,2)),.201+s*.8,.123);
      }
    }
    // Use a radial fan for this concave floor.
    for(let i=0;i<rows[0].length;i++){
      cover([[0,0,.109],rows[0][i],rows[0][(i+1)%rows[0].length]],0x0a0811);
    }
    skin(rows[0],rows[1],0x241822);
    skin(rows[1],rows[2],0x9d3c1c);
    skin(rows[2],rows[3],0x291e22);
  });
  wreck.material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.83,metalness:.24,emissive:0xff4416,emissiveIntensity:.24});
  wreck.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance*=smoothstep(.026,.32,vColor.r)*1.73;');
  };
  wreck.scale.setScalar(radius);
  return wreck;
}

export function plasmaCore(radius,color){
  const material=new T.MeshStandardMaterial({color:0x181324,emissive:color,
    emissiveIntensity:2,metalness:.28,roughness:.18});
  // The rotating local field uses a continuous 3D phase. No seam at the
  // meridian and no animated uniform needed when the game is paused.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 reactorP;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nreactorP=normal;');
    shader.fragmentShader='varying vec3 reactorP;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
        vec3 q=normalize(reactorP);
        vec3 braid=sin(4.7*q+1.3*cos(6.8*q.zxy));
        float line=dot(braid,vec3(.61,.49,.48));
        float width=.054+fwidth(line)*.72;
        float arc=1.-smoothstep(0.,width,abs(line));
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        float field=.34+.58*smoothstep(-.67,.94,line)+.66*rim*rim;
        totalEmissiveRadiance=totalEmissiveRadiance*(field+arc)+
          vec3(.33,.41,.49)*arc*min(1.,length(totalEmissiveRadiance));
      `);
  };
  return new T.Mesh(new T.IcosahedronGeometry(radius*.58,5),material);
}

// The twin elevation bearings move with the head. Neither bearing moves
// with recoil, so the barrel slide still travels freely between the cheeks.
export function turretCheeks(scale){
  const cheeks=machine('Turret traverse and elevation gear',({box,pipe,slab,cable})=>{
    for(const s of [-1,1]){
      slab(steel,[[s*.77,.57],[s*1.39,.37],[s*1.72,-.49],[s*.92,-.69]],.52,2.7,.13);
      pipe(dark,[s*1.18,0,.23],[s*1.79,0,.23],.772,16,.62);
      pipe(bright,[s*1.79,0,.23],[s*1.86,0,.23],.43,12,.37);
      pipe(copper,[s*1.86,0,.23],[s*1.9,0,.23],.21,8,.18);
      for(let i=0;i<5;i++)box(dark,s*1.113,.598,1.27-i*.36,.48,.128,.143,-s*.29);
      cable(copper,[[s*.62,.79,1.49],[s*.86,1.013,.77],[s*.89,1.03,-.97],
        [s*1.28,.15,-1.52]],.079);
    }
  });
  cheeks.scale.setScalar(scale);
  return cheeks;
}
