import { radiators } from './induction.mjs';
import { Group } from 'three';
import { casting } from './workshop.mjs';
import { machine } from './machining.mjs';

const ink=0x142130,steel=0x627688,edge=0xc0d3db,brass=0xd59453,chrome=0x8eacbc,
  carbon=0x283846,ceramic=0xe9e2ce,amber=0xff8729,red=0xb33628;
const tau=2*Math.PI;
const paint={3:0x317291,6:0x96714d,9:0xa8412a,12:0x545974};
fullGame: Object.assign(paint,{14:0x813d66,16:0x599cb0,18:0xbb2943,21:0xa36131,26:0x764182});

function bearing(name,r,n,c,teeth){
  return machine(name,({box,hoop,pin,stamp})=>{
    if(name.startsWith('Drive collar')){
      // Leave the bore unobstructed. This race follows the original
      // recoil and rotation pivot, even on the four-port batteries.
      stamp(casting('Raceway',c,steel),0,0,r*.143,r,r,r*.579);
    }
    hoop(ink,0,0,0,r,.32*r,.24*r,40);
    hoop(edge,0,0,.12*r,r*1.14,.033*r,.07*r,40);
    hoop(brass,0,0,.13*r,r*.87,.051*r,.063*r,40);
    for(let i=0;i<n;i++){
      const a=tau*i/n,x=r*Math.cos(a),y=r*Math.sin(a);
      hoop(i%3?c:steel,0,0,.152*r,r,.21*r,.09*r,4,a-.42*tau/n,.84*tau/n);
      box(i%2?steel:edge,x,y,.186*r,r*.23,r*.135,r*.088,a);
      pin(ink,x,y,.215*r,r*.046,.036*r,6);
      if(teeth){
        box(i%2?brass:carbon,x*1.18,y*1.18,.065*r,.219*r,.112*r,.138*r,a+.18);
        box(chrome,x*1.24,y*1.24,.125*r,.07*r,.088*r,.071*r,a+.18);
      }
    }
  });
}

// Shadowed plenum, diagonal vanes, armour shoulders, seam and fasteners.
function intake(m,x,y,z,w,h,a,c){
  const {box,pin}=m, cs=Math.cos(a),sn=Math.sin(a);
  const pt=(u,v)=>[x+u*w*cs-v*h*sn,y+v*h*cs+u*w*sn];
  box(c,x,y,z,w,h,1.68,a);
  box(ink,x,y,z+.84,w*.91,h*.78,.24,a);
  for(let i=0;i<7;i++){
    const [u,v]=pt((i-3)*.118,0);
    box(i%3?steel:chrome,u,v,z+1.01,w*.046,h*.71,.47,a-.19);
  }
  for(const s of [-1,1]){
    box(steel,...pt(0,s*.43),z+.82,w*.96,h*.06,.52,a);
    for(const k of [-1,1])pin(edge,...pt(k*.451,s*.414),z+1,h*.038,.23,6);
  }
}
function strut(m,p,q,r){
  const at=t=>p.map((x,j)=>x+t*(q[j]-x));
  m.pipe(chrome,p,q,r*.54,8);
  m.pipe(ink,p,at(.62),r,9);
  for(const t of [.08,.43,.57,.94])m.pipe(t===.57?brass:steel,at(t),at(t+.06),r*1.09,8);
}

// One mounting face per shoulder. Each location is in local chassis
// coordinates and follows the bank of its intake or the ring tangent.
const fittings={
  3:[11,3.26,7.35,2.63,.16],6:[32,18,12.19,3.91,0],
  9:[5.82,.35,5.18,1.18,.26],12:[15.6,4,10.15,3.44,.14],
};
fullGame: Object.assign(fittings,{
  14:[18,7.7,13.84,3.56,-.24],16:[30,10,7.18,2.62,Math.PI/2],
  18:[8.4,3.2,8.06,2.66,.31],21:[36,0,4.03,2.98,Math.PI/2],
  26:[18,1,14.11,4.07,-.18],
});

// Shared yoke and two independently faced reflectors. Their motion
// comes from the crown pivot already used by the Wave 6 fortress.
export function spillwayArray(){
  return machine('Spillway radar crown',({stamp,pipe,box})=>{
    for(const sign of [-1,1]){
      stamp(casting('Petal',paint[6],chrome),sign*12,10.2,0,3.25,3.25,3.25,0,sign*Math.PI/2);
      pipe(steel,[0,3,0],[sign*10.93,10.2,0],.39,8);
      pipe(brass,[sign*1.42,4.93,0],[sign*1.42,9.3,0],.32,7);
      box(ink,sign*9.9,10.2,0,1.12,2.54,3.1);
    }
  });
}

// Both halves are stamped into the existing port and starboard draws.
// Run the drive housings back to the backbone. Keep the space between
// them open for the exposed reactor at z=26 and the four firing points.
function sternTruss(m,c,engineX,engineZ){
  const {box,pipe,slab,cable,hoop}=m;
  const x=engineX;
  slab(c,[[3,-2],[x+1,-3],[x+4,1],[x-1,5],[8,8],[3,6]],15.4,14.6,.12);
  slab(steel,[[0,-2.6],[4,-4],[11,-2],[9,6.3],[4,9],[0,8]],17.7,10.7,.18);
  pipe(carbon,[x,0,9],[x,0,engineZ-2],4.2,16,2.86);
  for(let j=0;j<4;j++){
    const z=engineZ-3.6-j*2.5;
    hoop(j===1?brass:steel,x,0,z,3.04+j*.22,.52,.83,16);
  }
  for(const side of [-1,1]){
    cable(brass,[[x+.94*side,2.7,engineZ-2],[x+1.41*side,4.2,engineZ-6],
      [x+1.41*side,5,15],[x*.61,6.7,10]],.266,7);
  }
  for(let i=0;i<5;i++){
    const u=x-3.4+i*1.9;
    box(i===2?c:steel,u,3.64,17-i*.32,1.61,.81,7.4,-.31);
  }
  strut(m,[4.5,-2.2,21],[x-1.6,-2.1,engineZ-4],.77);
  intake(m,x+5.5,1.76,18.2,6,4.1,-.15,c);
  strut(m,[x+3,1.7,16],[x+9,1.7,10],.84);
}

function body(w,c){
  return machine('Bilateral service frame '+w,m=>{
    const {slab,box,pin,pipe,cable,hoop,stamp}=m;
    const [x,y,z,r,tilt]=fittings[w];
    const turbine=w!==9&&w!==16&&w!==21;
    stamp(casting(turbine?'Recuperator':'Trunnion',c,chrome),x,y,z,r,r,.87*r,0,0,tilt);
    if(turbine){
      // A pressure ram below the inlet and a pair of copper feed lines.
      const cs=Math.cos(tilt),sn=Math.sin(tilt);
      const local=(u,v,k)=>[x+(cs*u-sn*v)*r,y+(sn*u+cs*v)*r,z+k*r];
      stamp(casting('Trunnion',c,steel),...local(.1,-.77,-.064),r*.72,r*.74,r*.79,0,0,tilt);
      for(const u of [-.96,1.06])
        cable(brass,[local(u,-.43,.1),local(u,-.72,.21),local(u*.9,-.99,.18),local(u*.56,-1.04,-.46)],.063*r);
    }
    if(w===3){
      // Intake fairing with a scalloped upper lip and three separate fuel hoses.
      slab(c,[[3,3],[9,-1],[24,.3],[32,6],[29,9],[16,7],[9,8]],1.3,4.8);
      for(let j=0;j<4;j++){
        const x=7.5+j*1.64;
        slab(j===3?ceramic:steel,[[x,5.2],[x+3,6.2],[x+6,10.4+j*.46],[x+2.2,9]],2-j*.38,1.45);
      }
      intake(m,11,3.26,6.3,7.55,4.35,.16,c);
      strut(m,[6,-1,7],[20,1,3],.78);
      for(let i=0;i<3;i++)cable(i===1?brass:steel,[[5,1,6+i*.54],[7,6.3+i*.44,7],[12,6.5+i*.5,5],[17,5,3]],.197);
      hoop(steel,12,-1,7.6,2.96,.52,1.72,24);
      for(let j=0;j<6;j++)pin(ink,12+2.99*Math.cos(j*tau/6),-1+2.99*Math.sin(j*tau/6),8.4,.17);
    }else if(w===6){
      // Spillway towers: riveted gantry, hydraulic pumps and service catwalk.
      // Bridge mullions stand proud of the illuminated gallery.
      box(ink,9.5,57,10,18.96,3.95,.4);
      for(let i=0;i<8;i++){
        const x=1.17+2.355*i;
        box(i%3?chrome:brass,x,57.2,10.245,1.91,1.34,.165);
        box(edge,x,56.1,10.245,1.91,.34,.165);
      }
      for(const y of [54.87,59.13])box(steel,9.5,y,10.09,19,.64,.8);
      for(const x of [4.7,9.4,14.1,18.8]){
        box(carbon,x,57,10.26,.3,6.98,1);
        strut(m,[x,60.33,10.32],[x+1.91,62,3.8],.256);
      }
      box(steel,18,22,6,7.5,38,5.9);
      for(let i=0;i<3;i++){
        const x=15.6+i*2.1;
        cable(i===1?brass:chrome,[[x,2,8],[x,28,10],[x+3,33,10],[28,33+i*1.6,8]],.78,9);
        for(let j=0;j<5;j++)pipe(carbon,[x,4+5*j,8],[x,4.58+5*j,8],1,9);
      }
      for(const y of [8,27,48]){
        box(carbon,27,y,10,21,1.18,4.7);
        box(brass,27,y+2,12.15,21,.24,.23);
        for(let i=0;i<8;i++)box(steel,16.7+i*2.9,y+1,12.17,.21,2.3,.25);
      }
      for(let j=0;j<4;j++)strut(m,[16,30+j*5,6],[25,36+j*5,6],.73);
      intake(m,32,18,11,11,7,0,c);
      intake(m,7.7,41,6,13.9,5.6,0,c);
      hoop(steel,33,37,10,11.5,.64,3.84,40);
    }else if(w===9){
      // Mandible folded around the cheek and a pair of hydraulic tendons.
      slab(c,[[1.9,-4.8],[5,-2.1],[5.8,2],[8.6,.87],[7.2,-4.9],[2,-7.6]],2.76,4);
      for(let i=0;i<4;i++){
        const x=2.45+i*1.21;
        slab(i%2?brass:ceramic,[[x,-5.24+i*.39],[x+.61,-6.89+i*.31],[x+1.08,-4.28+i*.31]],5.1,1.82);
      }
      // Split the nose around the throat so the glowing reactor reads
      // through the opening as the jaw extends during a lunge.
      slab(c,[[.04,7.23],[2.6,7.08],[6.7,4.1],[6.7,6.8],[3.3,9.3],[.04,9]],6.3,4.4);
      strut(m,[.74,8.3,8.64],[6.2,5.18,8.37],.46);
      for(let j=0;j<3;j++)pin(steel,1.14+j*1.96,7.76-j*.98,8.4,.28,.32);
      hoop(brass,5.8,.35,4.5,1.39,.32,.86,16);
      pin(ink,5.8,.35,4.25,1.12,.87);
      pin(chrome,5.8,.35,5.09,.51,.31);
      strut(m,[6.6,.12,4],[4.6,-5,6],.39);
      strut(m,[7.25,.7,3],[5.7,5.2,-3],.45);
    }else if(w===12){
      sternTruss(m,c,16.5,34);
      slab(c,[[5,2],[16,1],[36,4],[33,9],[17,10],[9,8]],3,5.3);
      slab(steel,[[6,5],[12,8],[16,14],[12,17],[7,13]],1,5);
      for(let j=0;j<4;j++){
        const x=5.2+j*2.9;
        box(j===1?brass:chrome,x,10,j+.58,1.7,8.4-j*.57,3.6,-.34);
        box(ink,x+.4,10,2.56+j,.84,3.92,.4,-.34);
      }
      intake(m,15.6,4,9,9,5,.14,c);
      intake(m,31.8,4.4,11,7.6,4.66,-.04,steel);
      for(let j=0;j<3;j++)cable(j?steel:brass,[[4,-2,18],[11,-1-j*.68,15],[16,-.6-j*.68,12],[20,4,6]],.38);
      strut(m,[8,1,14],[18,5,6],.91);
      strut(m,[30,3,7],[42,2,15],.85);
      for(let j=0;j<4;j++)box(j===1?amber:steel,36.4+j*.94,5,12,1.21,4.75,1.73,-.36);
    }
    fullGame: if(w===14){
      sternTruss(m,c,14,36.5);
      strut(m,[18,-.82,17],[28,.2,27],1.81);
      pipe(carbon,[28,.2,12],[28,.2,26],3.6,14,3.27);
      for(let j=0;j<4;j++)hoop(j%2?steel:c,28,.2,16+j*2.62,3.56,.68,1.18,14);
      // Folded pincer shoulders. Cylinders rise out of the carapace,
      // clear of the dorsal turrets and the rotating blade pivots.
      slab(c,[[6,2],[12,1],[37,2],[35,7],[22,10],[16,17],[8,15]],5,6);
      for(let j=0;j<5;j++){
        const x=8+4.1*j,h=16-j*1.49;
        slab(j===2?brass:c,[[x,5],[x+4,4],[x+6,h-.8],[x+1,h]],9+j*.39,2.5);
        box(ink,x+3,h-2.68,10.31+j*.39,2.1,1.1,.65,-.14);
        pin(chrome,x+2,h-.76,10.35+j*.39,.36,.42);
      }
      strut(m,[10,4,12],[32,5,13],1.07);
      strut(m,[14,13,10],[36,2,10],.77);
      for(let i=0;i<3;i++)
        cable(i?steel:brass,[[8,3-i,10],[15,1-i,14],[22,2-i,14],[33,4-i,11]],.42);
      intake(m,18,7.7,12.8,9.1,4.8,-.24,c);
      hoop(chrome,36,2,9,4.2,.6,1.9,24);
    }else if(w===16){
      for(const s of [-1,1]){
        strut(m,[5,10+s*5,6],[17,10+s*17,4],.9);
        cable(brass,[[3,10+s*6,8],[7,10+s*11,7],[15,10+s*18,5]],.53);
      }
      hoop(steel,0,10,4,30,2,3.4,32,-1.56,3.12);
      for(let j=-5;j<=5;j++){
        const a=j*.255;
        box(j%3?c:brass,30*Math.cos(a),10+30*Math.sin(a),6.31,4,3.5,2,a);
        pin(ink,30*Math.cos(a),10+30*Math.sin(a),7.3,.89,.35);
      }
    }else if(w===18){
      slab(c,[[2,2],[11,1],[23,4],[30,7.5],[15,6],[9,9]],1,3.41);
      intake(m,8.4,3.2,7,6.9,3.4,.31,c);
      for(let j=0;j<4;j++)box(j===1?red:edge,11+j*2.3,5.1,4.5,1.15,3,3.8,-.53);
      strut(m,[16,-.8,3],[26,1.3,1],.61);
      cable(brass,[[3,4,7],[5,6,5],[13,6.9,2],[17,5,2]],.36);
    }else if(w===21){
      hoop(steel,0,0,2,36,1.2,2.6,32,-Math.PI*.5,Math.PI);
      for(let j=-5;j<=5;j++){
        const a=j*.286;
        box(c,36*Math.cos(a),36*Math.sin(a),3,5.7,2.31,1.91,a);
        pin(brass,36*Math.cos(a),36*Math.sin(a),4,.81,.5,6);
      }
      strut(m,[34,0,1],[49,0,1],1.72);
    }else if(w===26){
      slab(c,[[3,6],[7,11],[16,13],[32,3],[28,-3],[16,3],[9,2]],8,7.5);
      for(let j=0;j<5;j++){
        const x=9+j*3.7,y=11-j*1.34;
        box(j%2?brass:c,x,y,9,3.21,8.5,6,-.48);
        box(ink,x+.56,y,12.22,1.1,4.1,1,-.48);
        pin(chrome,x,y-1,12.56,.44);
      }
      intake(m,18,1,13,10.5,6.4,-.18,c);
      strut(m,[7,-2,14],[27,-4,8],1.43);
      strut(m,[12,9,12],[32,2,9],.92);
      cable(brass,[[6,6,14],[13,9,14],[26,6,12],[32,3,9]],.57);
    }
  });
}

// The collars sit on the existing barrel pivots. Port coordinates are
// untouched so warning lines, muzzle flashes and the shot remain aligned.
const mounts={3:[2.53,3.11],6:[8,4.1],9:[2.09,3.22],12:[1.29,10.66]};
fullGame: Object.assign(mounts,{14:[3.08,4.65],16:[43.3,2.7],18:[2.1,5.16],21:[3.23,8.17],26:[3,9.44]});

export function fitMechanisms(boss,rig,w){
  const paintwork=paint[w];
  const parent=boss.segs?.[0]??boss.group;
  const root=new Group();
  root.name='Armoured chassis';
  parent.add(root);
  const right=body(w,paintwork),left=right.clone();
  left.scale.x=-1;
  root.add(right,left);
  const openShutters=radiators(rig,w,paintwork);
  const flywheels=[];
  const [radius,z]=mounts[w];
  for(const part of rig.pair){
    const sockets=w===12?[[2,0],[2,3.2],[5.6,0],[5.6,3.2]]:[[0,0]];
    for(const [x,y] of sockets){
      const bearingRing=bearing('Drive collar '+w,radius,w===16?32:w===6?20:w===12?6:10,paintwork,w!==12);
      bearingRing.position.set(x,y,z);
      part.add(bearingRing);
      flywheels.push(bearingRing);
    }
  }
  // A broken core retains its mounting lugs. Only live sockets rotate.
  const sockets=[];
  for(const point of boss.weakpoints){
    if(!point.obj)continue;
    const primary=point===(boss.headWeak??boss.core);
    const ring=bearing(primary?'Core slip ring':'Auxiliary slip ring',1.067,primary?14:9,primary?brass:chrome,primary);
    ring.position.z=point.mountRadius*.011;
    ring.scale.setScalar(point.mountRadius);
    point.obj.add(ring);
    sockets.push([point,ring]);
  }
  if(w===9 && boss.segs)for(let i=1;i<boss.segs.length;i++){
    const band=machine('Articulated heat shield',({box,hoop,pin})=>{
      hoop(steel,0,0,0,5.45,.54,1.25,24);
      for(let j=0;j<8;j++){
        const a=tau*j/8,x=5.52*Math.cos(a),y=5.52*Math.sin(a);
        box(j%2?red:brass,x,y,.32,1.5,1.91,2.6,a);
        pin(ink,x,y,1.61,.45,.22,6);
      }
    });
    band.scale.setScalar(Math.max(.49,1-i*.033));
    boss.segs[i].add(band);
  }
  return function articulate(t,wind,recoil){
    openShutters(t,wind,recoil);
    for(let i=0;i<flywheels.length;i++){
      const wheel=flywheels[i];
      wheel.rotation.z=(i%2?1:-1)*(t*(w===16?.09:w===6?.61:.31)+wind*.61);
      wheel.position.z=z+Math.min(radius*.19,.59)*(wind-recoil);
    }
    for(const [point,ring] of sockets){
      if(!point.alive)continue;
      ring.rotation.z=-(point.rotor?.rotation.z??0)*.37;
      ring.position.z=point.mountRadius*(point.active?.044:-.055);
    }
  };
}
