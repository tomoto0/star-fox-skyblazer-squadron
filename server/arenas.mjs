import { field,solid,peak,tunnel } from '../src/duel/arenas.mjs';

// Paid layouts and tunnel dimensions are only sent on authorised launches.
function cascade(){
  const m=field('cascade',925,850,'gorge',5,119);
  for(const side of [-1,1]){
    for(let i=-4;i<=4;i++){
      // Leave a clear western outlet beyond the arch.
      if(side===-1 && !i)continue;
      const x=side*(424+142*Math.cos(.84*i));
      const z=i*137+(side<0&&Math.abs(i)===1?i*28:0);
      solid(m,i%3?'stack':'falls',x,0,z,102,260+156*Math.cos(i*.92+side),117);
      solid(m,'island',x,0,z,138,42,138);
    }
    for(let i=-1;i<=1;i++){
      if(side===-1 && !i)continue;
      solid(m,'stack',side*(205+42*Math.cos(i*2)),0,i*164,78,253-71*i*side,87);
    }
  }
  tunnel(m,'x',-391,72,0,158,58,88,154,353,29);
  peak(m,344,-454,165,475,137,27);
  peak(m,-449,483,123,418,160,13);
  peak(m,619,192,138,385,168,42);
  solid(m,'stack',135,0,-472,65,292,99);
  solid(m,'stack',-115,0,490,67,177,88);
  return m;
}

function ember(){
  const m=field('ember',1025,1150,'ember',9,164);
  for(let i=0;i<22;i++){
    if(!i || i%6===2 || i%6===3)continue;
    const a=i*2*Math.PI/22;
    solid(m,'basalt',497*Math.cos(a),0,497*Math.sin(a),108,
      327+119*Math.sin(5*a),88);
  }
  tunnel(m,'x',296,92,0,168,68,104,199,414,18);
  peak(m,239,-145,175,241,83,24);
  peak(m,300,178,183,306,95,7);
  solid(m,'basalt',-268,0,154,67,261,76);
  solid(m,'basalt',-268,0,-154,64,296,76);
  solid(m,'span',-268,226,0,65,58,201);
  for(const s of [-1,1]){
    solid(m,'basalt',s*120,0,s*334,44,119,62);
    peak(m,s*583,-s*495,228,567,221,33+7*s);
    peak(m,s*425,-s*615,126,361,118,11+5*s);
  }
  return m;
}

function drift(){
  const m=field('drift',1200,2400,'space',25,0);
  tunnel(m,'z',-343,-91,78,162,66,70,162,82,38);
  for(const s of [-1,1])for(let i=0;i<32;i++){
    const a=i*2.4+.91*s,r=340+382*Math.sin(i*.82)**2+153*s;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const y=s*(.66*x+179*Math.cos(i*5.4))+90*Math.sin(i+3);
    if(Math.abs(x)<146 && Math.abs(y)<140)continue;
    const w=24+63*Math.sin(i*1.44)**2;
    if(Math.abs(z-78)<370 && Math.hypot(x+343,y+91)<w*1.38+109)continue;
    solid(m,'meteor',x,y,z,w,w*(1+.38*Math.cos(a)),w*1.17);
  }
  // Radial section (radius, axial offset). The flared edges follow the
  // light rails. Rotating the section closes gaps between service bays.
  m.ridges.push({kind:'dock',seed:141,section:[
    [124,-38],[157,-38],[161,-33],[163,-28],[160,-23],[160,23],[163,28],[161,33],
    [157,38],[124,38],[121,32],[118.65,28],[121,24],[121,-24],[118.65,-28],[121,-32]
  ]});
  return m;
}
const layouts=new Map([['cascade',cascade],['ember',ember],['drift',drift]]);
export const paidArena=id=>layouts.get(id)?.();
