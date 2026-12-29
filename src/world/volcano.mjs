import { Color } from 'three';

const TAU = 2*Math.PI;
const dark = new Color(0x211b2b), clinker = new Color(0x965043);
const vent = new Color(0xff6829), hot = new Color(0xffba3d);

// One eroded cone, a broken crater with inner walls, and incandescent channels.
// Each channel uses the exact vertices of the valley it occupies.
export function stratovolcano(g, rng, x,z,r,h,wave) {
  const spin=rng()*TAU, sides=72, steps=28;
  const breach=(wave===14 || wave===24) ? .23 : .13;
  const channels=[4,17,26,39,55,66];
  let previous;
  for(let j=0;j<=steps;j++) {
    const t=j/steps, start=g.kind.length;
    const radius=.18+.82*Math.pow(1-t,1.42);
    const shift=.064*Math.sin(t*9+spin)+.024*Math.cos(t*19);
    for(let i=0;i<sides;i++) {
      const bank=channels.includes((i+sides-1)%sides);
      const a=(i-(bank ? .34+.23*Math.sin(21*t+i) : 0))*TAU/sides+spin+shift;
      const groove=Math.abs(Math.sin(7*a+t*.91+Math.cos(a*6+t*5)));
      const fault=.71*Math.sin(3*a+spin)+.23*Math.cos(8*a+spin)+.12*Math.sin(17*a);
      const slope=Math.sin(t*Math.PI);
      const notch=Math.pow(Math.max(0,Math.sin(a*3+spin)),6);
      const summit=1+.053*fault-breach*notch;
      const erosion=.054*groove+.11*fault+.035*rng();
      const channel=bank || channels.includes(i);
      const d=r*radius*(1+erosion+.1*slope*groove-(channel?.028:0));
      const y=-10+(h+10)*t*(1+(summit-1)*t**4)+slope*h*(erosion*.27+.018*rng());
      const col=dark.clone().lerp(clinker,.08+.16*t+.23*groove+.19*rng());
      if(t>.84)col.lerp(vent,Math.pow((t-.84)/.16,3)*.53);
      g.add(x+d*Math.cos(a),y,z+d*Math.sin(a),col,0,.56+.53*groove);
    }
    if(j)for(let i=0;i<sides;i++){
      const next=(i+1)%sides;
      const a=previous+i,b=start+i,c=start+next,d=previous+next;
      const k=channels.indexOf(i);
      if(k>=0 && t>.08*(k%4)){
        // Duplicate the seam for flat material ids across the triangle.
        const begin=g.kind.length;
        for(const p of [a,b,c,d])g.add(g.xyz[3*p],g.xyz[3*p+1],g.xyz[3*p+2],hot,3,.65+.55*rng());
        g.index.push(begin,begin+1,begin+2,begin,begin+2,begin+3);
      }else g.index.push(a,b,c,a,c,d);
    }
    previous=start;
  }
  const core=g.add(x,h*.71,z,hot,0);
  for(let i=0;i<sides;i++){
    const b=previous+i,c=previous+(i+1)%sides;
    g.index.push(b,c,core);
  }
  // Animated, lobed ash column with a glowing throat and wind shear.
  for(let i=0;i<17;i++) {
    const t=i/16,w=r*(.047+.196*t);
    const plume=new Color(0xe86c3c).lerp(new Color(0x4f3945),Math.min(t*4.8,1));
    g.put('boulder',x+r*t*t*.57+w*.58*Math.cos(i*2.4),h*(.91+t*.72),
      z+w*.56*Math.sin(i*2.4),w*1.22,w,w,plume,7,.28,i*.88);
  }
}
