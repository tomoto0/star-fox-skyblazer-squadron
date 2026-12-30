import * as T from 'three';
import { machine } from './machining.mjs';

const tau=Math.PI*2;
const graphite=0x172033, tungsten=0x505c70, silver=0xc3d3dc, enamel=0xf1eee1;
const rust=0xa53430, brass=0xd99447, wine=0x562438;
const red=0xff183a, ember=0xff7434;
const signal=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
signal.userData.shared=true;

function lamp(name,build){
  const light=machine(name,build);
  light.material=signal;
  return light;
}

// Leave dark grooves between the stamped shells. Six axial rangefinders
// fit inside both moving tracks. Only the diagonal feelers pass through.
function casing({skin,cover,pipe}){
  const point=(a,b,r)=>[r*Math.cos(a)*Math.cos(b),r*Math.sin(b),r*Math.sin(a)*Math.cos(b)];
  for(let i=0;i<12;i++){
    const a=i*tau/12,da=tau/12;
    for(const s of [-1,1]){
      const latitudes=[.026,.35,.75,1.09,1.46];
      for(let j=1;j<latitudes.length;j++){
        const band=(b,r)=>[point(a+.017,b*s,r),point(a+da*.5,b*s,r+.042),point(a+da-.017,b*s,r)];
        const b=latitudes[j-1]+.016, end=latitudes[j]-.016;
        const p=band(b,2.84),q=band(end,2.84);
        const outer=[...p,q[2],q[1],q[0]];
        const inner=outer.map(v=>v.map(x=>x*.923));
        skin(inner,outer,tungsten,.8);
        const paint=(i+j)%4===0?rust:(j===2?graphite:wine);
        for(let k=0;k<2;k++)cover([p[k],p[k+1],q[k+1],q[k]],paint);
      }
    }
  }
  // Recessed base under the panels.
  const rim=b=>Array.from({length:24},(_,i)=>point(tau*i/24,b,2.69));
  let lo=rim(-1.37);
  for(let j=1;j<=10;j++){
    const hi=rim(-1.37+2.74*j/10);
    skin(lo,hi,graphite);
    lo=hi;
  }
  for(const {at,diagonal} of feelers){
    if(diagonal){
      pipe(graphite,at(2.45),at(3.03),.57,10,.51);
      pipe(brass,at(3.02),at(3.18),.46,10,.4);
      pipe(tungsten,at(3.17),at(4.06),.39,8,.167);
      pipe(wine,at(3.93),at(4.14),.225,8,.199);
    }else{
      pipe(graphite,at(2.56),at(2.88),.893,16,.78);
      pipe(brass,at(2.86),at(2.943),.688,16,.64);
      pipe(wine,at(2.936),at(3.002),.553,16,.524);
    }
  }
}
const feelers=[];
for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
  const n=Math.hypot(x,y,z);
  if(n!==1 && !(x && y && z))continue;
  feelers.push({at:r=>[x*r/n,y*r/n,z*r/n],diagonal:n>1});
}

function track(outer){
  const group=new T.Group(),r=outer?3.691:3.269;
  const label=outer?'Guard':'Detonator';
  const metal=machine(label+' track',({hoop,box})=>{
    hoop(graphite,0,0,0,r,.17,.384,48);
    hoop(outer?rust:brass,0,0,.158,r,.197,.115,48);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      box(i%2===0?brass:tungsten,r*Math.cos(a),r*Math.sin(a),0,.31,.54,.573,a);
    }
  });
  const arcs=lamp(label+' indicators',({hoop})=>{
    for(let i=0;i<8;i++)hoop(i%2===0?red:ember,0,0,0,r+.092,.056,.202,5,i*tau/8+.1,tau/8-.2);
  });
  if(!outer)metal.rotation.x=arcs.rotation.x=Math.PI/2;
  group.add(metal,arcs);
  return group;
}

export function proximityMine(){
  const mine=new T.Group();
  const bandA=track(true),bandB=track(false);
  const lights=lamp('Proximity optics',({pipe})=>{
    for(const {at,diagonal} of feelers){
      if(diagonal){
        pipe(red,at(4.11),at(4.49),.199,8,.085);
        pipe(ember,at(3.45),at(3.58),.35,8,.318);
      }else{
        pipe(red,at(2.99),at(3.08),.466,16,.386);
        pipe(0xffb085,at(3.073),at(3.108),.222,12,.187);
      }
    }
  });
  mine.add(machine('Pressure shell',casing),lights,bandA,bandB);
  Object.assign(mine.userData,{bandA,bandB,meshScale:1.32});
  return mine;
}

// Object3D.lookAt for a round points local +Z along its velocity.
// All four motors end at the same datum so the pool can share one plume.
export const nozzleZ=-2.08;
const profiles={
  missile:{color:0xf16627,r:.385,tip:.175,span:1.01,fins:4},
  torpedo:{color:0x1389be,r:.544,tip:.346,span:1.17,fins:4},
  homing: {color:0x28b782,r:.337,tip:.215,span:.85,fins:4},
  swarm:  {color:0xee2651,r:.292,tip:.155,span:.885,fins:3}
};
const rounds=new Map();

export function guidedRound(type){
  if(rounds.has(type))return rounds.get(type);
  const {color,r,tip,span,fins}=profiles[type];
  const dart=type==='swarm',heavy=type==='torpedo';
  const round=machine('Guided '+type,({pipe,skin,cover})=>{
    const lathe=(paint,z,end,a,b=a)=>pipe(paint,[0,0,z],[0,0,end],r*a,12,r*b);
    lathe(tungsten,nozzleZ,-1.77,1,.74);
    lathe(graphite,-1.77,-1.41,.74,1.08);
    lathe(silver,-1.41,-1.24,1.081);
    lathe(color,-1.24,-.883,1.04);
    lathe(dart?graphite:enamel,-.883,.634,1);
    lathe(tungsten,.634,.76,1.03);
    lathe(color,.76,1.193,1,.937);
    lathe(enamel,1.193,heavy?1.87:1.56,.937,heavy?.94:.789);
    lathe(graphite,heavy?1.87:1.56,2.246,heavy?.94:.789,tip/r);
    lathe(silver,2.246,2.304,tip/r,(tip+.025)/r);

    for(let i=0;i<fins;i++){
      const a=(i+.5)*tau/fins,c=Math.cos(a),s=Math.sin(a);
      function foil(paint,outline,w){
        const points=k=>outline.map(([u,z])=>[u*c-k*s*w,u*s+k*c*w,z]);
        const left=points(-1),right=points(1);
        skin(left,right,paint,.76);
        cover(left,paint);cover(right.reverse(),paint);
      }
      const root=r*.78, aft=heavy?-1.51:-1.97;
      const shoulder=heavy?.56:dart?1.04:-.18;
      foil(color,[[root,-1.39],[span,aft],[span*.954,aft+(heavy?.78:.405)],[root,shoulder]],.057);
      foil(heavy?enamel:tungsten,[[r,-1.417],[span*.81,aft+.149],[span*.755,aft+.341],[r,shoulder-.215]],.063);
      pipe(tungsten,[c*r,s*r,-1.234],[c*r,s*r,.354],.055,6,.038);
      if(type==='homing')foil(color,[[root,.615],[.677,.453],[.65,.812],[root,1.36]],.043);
      if(heavy)pipe(graphite,[c*.927,s*.927,-1.678],[c*.927,s*.927,-.379],.122,8,.069);
    }
  });
  const result={geometry:round.geometry,material:round.material,nose:tip+.052,collar:r*1.846};
  rounds.set(type,result);
  return result;
}
