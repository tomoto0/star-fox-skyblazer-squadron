import { assembly } from '../refit/workshop.mjs';
import * as T from 'three';
import { dishRig, relayDeck, integrateWorks } from './utilityWorks.mjs';
import { shell } from '../refit/polarFleet.mjs';

const recess=0x0b1727, steel=0x34485b, alloy=0x738695, ceramic=0xc6d3d4;
const red=0xb73c29, amber=0xff8c2a, white=0xb5faff;
const tau=Math.PI*2;
const sides=[-1,1];

// A low-profile rotating passive scan bar, including its tapered stalk.
export function scanBar(){
  const bar=assembly('Slotted search antenna',0xdd7137,alloy,({pipe,box,fit})=>{
    pipe(recess,[0,-.102,0],[0,1.691,0],.257,10,.148);
    pipe(ceramic,[0,.172,0],[0,.462,0],.331,12,.29);
    box(steel,0,1.63,0,3.419,.747,.453);
    for(let i=-5;i<=5;i++){
      box(i%5===0?amber:ceramic,i*.285,1.65,.232,.188,.486,.11);
      box(steel,i*.285,1.65,-.231,.116,.59,.127);
    }
    fit('Hub',0,1.634,-.34,.379,.379,.384,0,Math.PI);
  });
  bar.name='combatRadar';
  return bar;
}


// Elevation sweeps independently around the bearing axis on large towers.
// The short search bars and stationary base hardware do not nod.
export function turnArray(mount,step){
  mount.rotation.y+=step;
  if(mount.name==='Relay azimuth'){
    const dish=mount.getObjectByName('Tracking array');
    if(dish)dish.rotation.x=-.46+.125*Math.sin(2*mount.rotation.y);
  }
}

// One reusable parabolic reflector. Coordinates are measured from the
// mounting pivot, with the receiving horn at the focus of the paraboloid.
let reflector;
function bowl() {
  if (!reflector) {
    // A shallow groove separates each of the seventy-two panels. Keep
    // the optical surface on z = (x² + y²)/9, even at the cut edges.
    const geometry=new T.BufferGeometry(),vertices=[],colors=[],indices=[];
    const normal=[],c=new T.Color();
    for(let panel=0;panel<24;panel++)for(let tier=0;tier<3;tier++){
      const base=vertices.length/3;
      const start=[.228,1.24,2.214][tier],end=[1.219,2.191,2.969][tier];
      for(let j=0;j<=6;j++)for(let k=0;k<=6;k++){
        const a=tau*(panel+.012+.976*k/6)/24,r=start+(end-start)*j/6;
        const x=r*Math.cos(a),y=r*Math.sin(a);
        vertices.push(x,y,r*r/9);
        const v=new T.Vector3(-2*x,-2*y,9).normalize();
        normal.push(v.x,v.y,v.z);
        c.setHex(tier===2 && panel%6===0 ? 0xd56b39 : panel%3===1 ? 0x98aebc : 0xc4cdce);
        const shade=(j===0||k===0 ? .62 : 1)*(.93+.06*Math.sin(4*a+tier));
        colors.push(c.r*shade,c.g*shade,c.b*shade);
        if(k && j){
          const n=base+7*j+k;
          indices.push(n-8,n-1,n,n-8,n,n-7);
        }
      }
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.53,roughness:.33,side:T.DoubleSide});
    mat.userData.shared=geometry.userData.shared=true;
    reflector=new T.Mesh(geometry,mat);
    reflector.name='Segmented parabolic reflector';
  }
  return reflector.clone();
}

export function radarDish() {
  const dish=shell('Tracking array',({port,trim,panel,neon})=>{
    port(steel,0,0,-.36,.915,.79);
    port(recess,0,0,-.04,.326,.413);
    trim(alloy,0,0,-.57,.87,.55);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      if(i%3===0)neon(amber,3.024*Math.cos(a),3.024*Math.sin(a),1.027,.117,.163,.098,a);
    }
    neon(white,0,0,2.665,.093,.093,.093);
  });
  integrateWorks(dish,dishRig());
  dish.add(bowl());
  dish.rotation.x=-.46;
  return dish;
}

// Fit around the existing 9.6 x 8.8 metre relay. The roof and turret
// remain independent of this static two-draw facade when the tower turns.
export function controlBlock() {
  const block=shell('Breakwater control block',({panel,neon,port,trim})=>{
    for(const side of sides) {
      panel(steel,side*4.35,9,4.52,1.23,16.4,1.36);
      panel(alloy,side*4.35,10,5.21,.67,12.2,.18);
      panel(red,side*4.35,9.1,5.36,.72,2.7,.19);
      // Armoured ribs and an access balcony on both flanks.
      for(const z of [-3.7,-1.22,1.22,3.7]){
        panel(steel,side*4.96,8,z,.7,14.3,.44);
        panel(alloy,side*5.34,9,z,.14,7.56,.18);
        neon(amber,side*5.48,11.9,z,.17,.42,.26);
      }
      panel(recess,side*5.33,6.12,0,1.64,.41,8.91);
      panel(alloy,side*6.06,7.27,0,.11,.1,8.77);
      for(let i=-4;i<=4;i+=2) panel(steel,side*6.06,6.68,i,.1,1.25,.1);
      for(let i=-2;i<=2;i++){
        panel(recess,side*5.04,14.93,i*1.69,.73,1.48,1.6);
        neon(i===-1?amber:white,side*5.42,15.03,i*1.69,.04,.66,1.36);
      }
      panel(alloy,side*5.24,16.01,0,1.3,.36,9.26);
      panel(red,side*3.34,3.66,5.14,.45,5.32,.49);
      for(let i=0;i<7;i++)panel(i%2?amber:recess,side*3.36,1.63+.28*i,5.4,.41,.19,.066,.38);
    }
    panel(recess,0,3.76,4.55,6.51,5.84,.53);
    for(let i=0;i<11;i++)panel(i%2?steel:alloy,0,1.49+.41*i,4.86,5.47,.32,.16);
    panel(steel,0,6.25,5.08,7.93,.52,1.54);
    neon(amber,0,5.99,5.66,4.88,.13,.2);
    // Shuttered turbine intake below a faceted bridge.
    port(recess,0,9.25,4.58,2.49,.71);
    trim(alloy,0,9.25,4.92,2.33,.93);
    for(let i=0;i<14;i++){
      const a=tau*i/14;
      panel(steel,1.32*Math.cos(a),9.25+1.32*Math.sin(a),4.98,1.52,.29,.33,a+.36);
    }
    port(alloy,0,9.25,5.02,.72,.59);
    port(amber,0,9.25,5.33,.31,.14,true);
    panel(recess,0,14.67,4.74,9.73,2.86,1.64);
    for(let i=-4;i<=4;i++) {
      neon(Math.abs(i)===3?amber:white,i*1.057,14.79,5.61,.89,.68,.09);
      panel(alloy,i*1.057,13.81,5.64,.93,.33,.25);
    }
    panel(alloy,0,16.12,4.97,10.5,.53,2.41);
    panel(steel,0,17.36,0,10.63,.81,9.3);
    panel(recess,0,18.6,0,1.69,2.08,2.33);
    for(const x of [-4,4]){
      panel(steel,x,19,-2.88,.26,3.5,.26);
      neon(amber,x,20.82,-2.88,.32,.35,.32);
    }
  });
  integrateWorks(block,relayDeck());
  return block;
}

export function shieldBattery() {
  const block=shell('Battery casemate',({panel,port,trim,neon})=>{
    panel(steel,0,0,0,6.68,3.37,4.68);
    panel(recess,0,.23,2.33,5.19,2.24,.48);
    panel(ceramic,0,1.68,0,6.44,.52,5.1);
    for(const side of sides){
      panel(alloy,side*2.79,.39,1.83,1.28,2.33,1.94,-side*.24);
      panel(red,side*2.1,1.97,.18,.66,.12,4.83);
      port(steel,side*1.17,.23,2.81,.89,1.47);
      port(recess,side*1.17,.23,4.55,.48,2.62);
      for(let i=0;i<4;i++)trim(alloy,side*1.17,.23,3.63+i*.38,.51,.78);
      port(alloy,side*1.17,.23,5.91,.57,.67);
      port(recess,side*1.17,.23,6.26,.39,.05);
      neon(amber,side*2.86,.66,2.84,.46,.16,.09);
    }
    for(let i=-2;i<=2;i++)panel(steel,i*.56,1.98,-1.17,.32,.21,1.41);
  });
  integrateWorks(block,assembly('Bunker shields',red,alloy,({fit,box,pipe})=>{
    for(const s of sides){
      fit('Muzzle',s*1.17,.23,6.31,1.2);
      fit('Jacket',s*1.17,.23,4.469,1.211,1.211,1.228);
      fit('Recoil guide',s*1.17,.23,4.469,1.211,1.211,1.228);
      fit('Skirt',s*3.307,.467,-1.381,.906,1.729,.94,0,s*Math.PI/2);
      fit('Louvre',s*1.92,1.989,-.31,1.42,.7,1.35);
      fit('Hub',s*3.32,0,0,1.21,1.21,.91,0,s*Math.PI/2);
      pipe(steel,[s*2.61,.87,2.16],[s*1.31,.38,4.72],.135);
      box(red,s*2.75,.26,-2.21,.226,2.36,.72);
    }
    fit('Rangefinder',0,1.231,2.426,.927,.902,1.097);
    fit('Glacis',0,2.016,.918,.882,.86,.987,-Math.PI/2);
  }));
  return block;
}

// Static AA foundations stay independent of the servo, muzzle and target sensor.
export function perimeter() {
  return shell('Battery perimeter',({panel,neon})=>{
    for(let j=0;j<8;j++) {
      const a=tau*(j+.5)/8, c=Math.cos(a),s=Math.sin(a);
      function at(x,y,z,w,h,d,colour,lit=false,tilt=0) {
        (lit?neon:panel)(colour,s*z+c*x,y,c*z-s*x,w,h,d,0,tilt,a);
      }
      at(0,1.56,9.72,6.88,2.48,.41,steel,false,-.58);
      at(0,1.6,10,4.32,1.88,.32,recess,false,-.58);
      for(let k=-2;k<=2;k++)
        at(0,1.65+k*.28,10.31-k*.185,3.99,.112,.27,alloy,false,-.39);
      for(const side of sides){
        at(side*2.78,1.61,10.13,.68,2.92,.45,alloy,false,-.58);
        at(side*2.78,1.63,10.42,.46,1.46,.18,red,false,-.58);
        at(side*2.07,4.41,8.21,.46,2.66,.49,steel,false,-.4);
        at(side*2.04,5.56,7.96,.34,.22,.31,amber,true);
      }
      at(0,3.46,8.79,5.36,.27,.67,ceramic);
      at(0,4.69,8.19,2.72,.88,.31,recess,false,-.45);
      at(0,4.7,8.4,2.41,.22,.12,white,true,-.45);
    }
  });
}
