import { Color } from 'three';

const tau=Math.PI*2;
const shoots=[0x315731,0x688731,0x699348,0xadc055].map(c=>new Color(c));
const petals=[0xffc249,0xf8e7ba,0xe67d5e,0xd5c6f5].map(c=>new Color(c));
const pollen=new Color(0xe79832);

// Interpolate the actual triangles emitted by meadow(). A radius of one
// reaches the second ring, two reaches the lip of the sloping outer bank.
export function soilPoint(g,start,n,angle,radius) {
  const sector=(angle/tau%1+1)%1*n;
  const j=Math.floor(sector),next=(j+1)%n,f=sector-j;
  const a=start+2*n+j,b=start+2*n+next;
  let i,k,l,u,v;
  if(radius<=1) {
    i=start+3*n;k=a;l=b;
    u=radius*(1-f);v=radius*f;
  } else {
    const t=radius-1;
    // The diagonal runs from the first low vertex to the second high one.
    if(f+t<=1){i=a;k=b;l=a-n;u=f;v=t;}
    else{i=b-n;k=a-n;l=b;u=1-f;v=1-t;}
  }
  const at=d=>g.xyz[3*i+d]*(1-u-v)+g.xyz[3*k+d]*u+g.xyz[3*l+d]*v;
  return [at(0),at(1),at(2)];
}

// A curved pinnate frond. Texture channel 3 contains the paired leaflets.
// The middle row gives the frond a real arch when seen edge-on.
export function frond(g,x,y,z,angle,size,lift,tint) {
  const c=Math.cos(angle),s=Math.sin(angle);
  const first=g.kind.length;
  for(let row=0;row<=3;row++){
    const t=row/3;
    const run=size*(.57*t+.38*t*t);
    const dy=size*t*(lift+1.54*(1-t));
    const curve=size*.081*Math.sin(t*2.9);
    for(const edge of [-1,1]){
      const w=edge*size*(.26+.09*t);
      g.add(x+c*run-s*(w+curve),y+dy+w*.28*Math.cos(2*angle),
        z+s*run+c*(w+curve),tint,1,.46+.65*t+.09*edge,9+edge,t);
    }
    if(row){
      const i=first+2*row;
      g.index.push(i-2,i-1,i,i,i-1,i+1);
    }
  }
}

// Several small racemes bloom together in open patches. The stalk and
// corolla share the same wind weight at the calyx.
export function flower(g,x,y,z,height,az,index) {
  const px=x+height*.21*Math.cos(az),py=y+height,pz=z+height*.21*Math.sin(az);
  const w=height*.018;
  const n=g.add(x-w,y,z,shoots[0],1,.58,-2,0);
  g.add(x+w,y,z,shoots[0],1,.58,-2,0);
  g.add(px+w*.51,py,pz,shoots[1],1,.97,-2,1);
  g.add(px-w*.51,py,pz,shoots[1],1,.97,-2,1);
  g.index.push(n,n+1,n+2,n,n+2,n+3);
  const r=Math.min(.48,height*.174),bloom=petals[index%4];
  const centre=g.add(px,py,pz,pollen,1,.91,12,1);
  for(let k=0;k<5;k++){
    const a=az+k*tau/5,dx=r*Math.cos(a),dz=r*Math.sin(a);
    const rise=py+.22*dx-.49*dz;
    const j=g.add(px+.63*dx-.33*dz,rise+.22*r,pz+.63*dz+.33*dx,bloom,1,.93,12,1);
    g.add(px+dx,rise+.37*r,pz+dz,bloom,1,1.23,12,1);
    g.add(px+.63*dx+.33*dz,rise+.18*r,pz+.63*dz-.33*dx,bloom,1,1.06,12,1);
    g.index.push(centre,j,j+1,centre,j+1,j+2);
  }
}

// Swept curtains of grass break up the polygon outline. Each end of a
// ribbon follows the sampled grade, including where the bank faces away.
export function sward(g,start,n,r,offset,rand,wet,detailed) {
  const rows=detailed?4:2, ht=Math.min(2.9,r*.18)*(wet?1.41:1);
  const inside=g.index.length;
  for(let row=0;row<rows;row++){
    if(row===rows-1)g.nearOnly(inside);
    const radius=rows===2?.81+row*.64:.51+.394*row;
    const count=Math.max(9,Math.ceil(n*(.53+.27*row)));
    for(let j=0;j<count;j++){
      const a=offset+tau*(j+.13*row)/count;
      const drift=.52+.41*Math.sin(3*a+offset)+.21*Math.cos(7*a);
      const size=ht*(.63+.46*rand()+.48*drift);
      const colour=shoots[(j+row)%3+1];
      const spread=(.57+.24*rand())*tau/count;
      const i=g.kind.length;
      for(const side of [-1,1]){
        const p=a+side*spread;
        const [x,y,z]=soilPoint(g,start,n,p,radius+.16*(rand()-.5));
        g.add(x,y-.31,z,colour,1,.31,6+side,0);
        g.add(x+.28+size*.23*Math.cos(a),y+size,z+size*.31*Math.sin(a),
          colour,1,.9+.26*drift,6+side,1);
      }
      g.index.push(i,i+1,i+2,i+1,i+3,i+2);
    }
  }
}

// The folded leaf shares the wind weight of its stem node. Width is
// perpendicular to the midrib with a small curl at the outer shoulder.
export function ivyLeaf(g,x,y,z,dx,dz,t,tint,light=1) {
  const length=Math.hypot(dx,dz);
  const i=g.add(x,y,z,shoots[0],1,.61,-4,t);
  g.add(x+dx*.42-dz*.38,y-length*.23,z+dz*.42+dx*.38,tint,1,.84*light,-5,t);
  g.add(x+dx,y-length*.82,z+dz,tint,1,1.14*light,-4,t);
  g.add(x+dx*.33+dz*.41,y-length*.1,z+dz*.33-dx*.41,tint,1,light,-3,t);
  g.index.push(i,i+1,i+2,i,i+2,i+3);
}

// A ledge garden grows from a sampled lip, spilling away from the face.
// Everything stays in the terrain batch and out of the flight colliders.
export function cliffGarden(g,x,y,z,az,size,wet) {
  const first=g.index.length;
  const dx=Math.cos(az),dz=Math.sin(az);
  const phase=x*.66+z*.38;
  const shade=shoots[0],light=shoots[wet?2:1];
  const spread=size*(wet?1.16:1);
  const root=g.add(x,y+.28*size,z,light,1,.84,-7);
  for(let i=0;i<10;i++){
    const a=i*tau/10,s=Math.sin(a),c=Math.cos(a);
    const width=.36+.17*Math.cos(3*a+phase);
    const b=g.add(x+spread*(dx*c*width-dz*s),y-size*(.17+.31*s*s+.11*Math.sin(phase+a*3)),
      z+spread*(dz*c*width+dx*s),shade,1,.53+.44*s*s,-7,1);
    g.index.push(root,b,root+1+(i+1)%10);
  }
  for(let i=-2;i<=2;i++){
    const angle=az+i*.78+.25*Math.sin(phase+i);
    const len=size*(.73+.39*Math.sin(i*1.38+phase)**2);
    frond(g,x,y,z,angle,len,wet?.31+.47*Math.cos(i):.55-.21*Math.abs(i),shoots[1+(i+2)%3]);
  }
  // Loosely crossing ivy stems carry alternating sprays of leaves.
  for(const sign of [-1,1]){
    const len=size*(1.04+(wet?1.85:1.04)*Math.sin(phase+sign*.73)**2);
    let previous;
    for(let k=0;k<=4;k++){
      const t=k/4,out=spread*(.18+.63*Math.sin(t*2.11)),cross=spread*(.33*sign+.12*Math.sin(t*5));
      const u=x+out*dx-cross*dz,v=y+.12-t*len,w=z+out*dz+cross*dx;
      const a=g.add(u-.07*dz,v,w+.07*dx,shade,1,.67,-2,t);
      g.add(u+.07*dz,v,w-.07*dx,shade,1,.82,-2,t);
      if(k)g.index.push(previous,previous+1,a,a,previous+1,a+1);
      previous=a;
      const width=size*(.47-.054*k);
      const left=k%2===0?sign:-sign;
      ivyLeaf(g,u,v,w,(dx-left*dz)*width,(dz+left*dx)*width,t,light);
    }
  }
  g.nearOnly(first);
}
