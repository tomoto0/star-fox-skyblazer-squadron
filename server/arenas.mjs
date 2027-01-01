import { field,solid } from '../src/duel/arenas.mjs';

// Authoring stays server-side. Each ring is made of individual spans
// so the dock, arch and tunnel stay open in both directions.
function cascade(){
  const m=field('cascade',925,850,'gorge',5,119);
  for(const side of [-1,1]){
    for(let i=-4;i<=4;i++){
      // Leave a clear western outlet beyond the arch.
      if(side===-1 && !i)continue;
      const x=side*(424+142*Math.cos(.84*i));
      solid(m,i%3?'stack':'falls',x,0,i*137,102,260+156*Math.cos(i*.92+side),117);
      solid(m,'island',x,0,i*137,138,42,138);
    }
    for(let i=-1;i<=1;i++){
      if(side===-1 && !i)continue;
      solid(m,'stack',side*(205+42*Math.cos(i*2)),0,i*164,78,253-71*i*side,87);
    }
  }
  // East-west crosscut beneath a hanging rock shelf on the left loop.
  for(const z of [-108,108])solid(m,'falls',-388,0,z,117,z<0?260:211,72);
  solid(m,'span',-388,189,0,115,51,172);
  solid(m,'falls',-481,0,145,90,292,71);
  solid(m,'stack',135,0,-472,65,292,99);
  solid(m,'stack',-115,0,490,67,177,88);
  return m;
}

function ember(){
  const m=field('ember',1025,1150,'ember',9,164);
  for(let i=0;i<22;i++){
    if(i%6===2 || i%6===3)continue;
    const a=i*2*Math.PI/22;
    solid(m,'basalt',497*Math.cos(a),0,497*Math.sin(a),108,
      327+119*Math.sin(5*a),88);
  }
  for(const s of [-1,1]){
    solid(m,'basalt',s*268,0,154,67,261,76);
    solid(m,'basalt',s*268,0,-154,64,296,76);
    solid(m,'span',s*268,226,0,65,58,201);
    solid(m,'basalt',s*120,0,s*334,44,119,62);
    solid(m,'vent',s*593,0,-s*495,234,430,234);
  }
  return m;
}

function drift(){
  const m=field('drift',1200,2400,'space',25,0);
  for(const s of [-1,1])for(let i=0;i<32;i++){
    const a=i*2.4+.91*s,r=340+382*Math.sin(i*.82)**2+153*s;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const y=s*(.66*x+179*Math.cos(i*5.4))+90*Math.sin(i+3);
    if(Math.abs(x)<146 && Math.abs(y)<140)continue;
    const w=24+63*Math.sin(i*1.44)**2;
    solid(m,'meteor',x,y,z,w,w*(1+.38*Math.cos(a)),w*1.17);
  }
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    solid(m,'dock',141*Math.cos(a),141*Math.sin(a),0,24,24,43);
  }
  return m;
}
const layouts=new Map([['cascade',cascade],['ember',ember],['drift',drift]]);
export const paidArena=id=>layouts.get(id)?.();
