import { Color } from 'three';

const TAU = 2*Math.PI;
const dark = new Color(0x211b2b), clinker = new Color(0x965043);
const vent = new Color(0xff6829), hot = new Color(0xffba3d);

// One eroded cone, a broken crater with inner walls, and incandescent channels.
// Each channel uses the exact vertices of the valley it occupies.
export function stratovolcano(g, rng, x,z,r,h,wave) {
  const spin=rng()*TAU, sides=96, steps=38;
  const breach=(wave===14 || wave===24) ? .23 : .13;
  const channels=[4,13,23,35,52,67,73,88];
  let previous;
  for(let j=0;j<=steps;j++) {
    const t=j/steps, start=g.kind.length;
    const radius=.18+.82*Math.pow(1-t,1.42);
    const shift=.064*Math.sin(t*9+spin)+.024*Math.cos(t*19);
    for(let i=0;i<sides;i++) {
      const bank=channels.includes((i+sides-1)%sides);
      const a=(i-(bank ? .34+.23*Math.sin(21*t+i) : 0))*TAU/sides+spin+shift;
      const groove=Math.abs(Math.sin(7*a+t*.91+Math.cos(a*6+t*5)));
      const ribs=Math.abs(Math.cos(21*a+3*t+groove))*Math.sin(t*2.9);
      const fault=.71*Math.sin(3*a+spin)+.23*Math.cos(8*a+spin)+.12*Math.sin(17*a);
      const slope=Math.sin(t*Math.PI);
      const notch=Math.pow(Math.max(0,Math.sin(a*3+spin)),6);
      const summit=1+.053*fault-breach*notch;
      const erosion=.079*groove+.14*fault+.035*rng()-.057*ribs;
      const channel=bank || channels.includes(i);
      const d=r*radius*(1+erosion+.1*slope*groove-(channel?.028:0));
      const y=-10+(h+10)*t*(1+(summit-1)*t**4)+slope*h*(erosion*.27+.018*rng());
      const col=dark.clone().lerp(clinker,.08+.16*t+.23*groove+.19*rng());
      if(t>.84)col.lerp(vent,Math.pow((t-.84)/.16,3)*.53);
      if(channel)col.lerp(vent,.44);
      else if(channels.includes((i+1)%sides)||channels.includes((i+sides-2)%sides))col.lerp(vent,.09);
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
  // Successive, overlapping cross-sections widen as the wind carries ash
  // away. The smoke is transparent, so the mountains can show through gaps.
  for(let i=0;i<9;i++){
    const t=i/8;
    (g.vapour??=[]).push([x+r*t*t*.64,h*(.95+.68*t),z+r*.076*Math.sin(t*7),
      r*(.146+.223*t),h*(.167+.166*t),2+t]);
  }
  // Recessed crater. Each bench follows the exact breached rim and
  // slopes into the incandescent rock pool, including the last seam.
  const crest=previous;
  for(const [inset,depth,paint] of [[.85,.017,clinker],[.79,.097,dark],[.67,.196,vent],[.57,.216,hot]]){
    const start=g.kind.length;
    for(let i=0;i<sides;i++){
      const j=3*(crest+i), scallop=.027*Math.sin(i*1.16+depth);
      const slant=1.-inset;
      const y=g.xyz[j+1]*(1.-slant)+slant*h*.82-depth*h;
      g.add(x+(g.xyz[j]-x)*(inset+scallop),y,z+(g.xyz[j+2]-z)*(inset+scallop),paint,
        depth>.19?4:0,.8+.31*Math.sin(i*1.93));
    }
    for(let i=0;i<sides;i++){
      const k=(i+1)%sides;
      g.index.push(previous+i,start+i,start+k,previous+i,start+k,previous+k);
    }
    previous=start;
  }
  const core=g.add(x,h*.61,z,hot,4);
  for(let i=0;i<sides;i++){
    const b=previous+i,c=previous+(i+1)%sides;
    g.index.push(b,c,core);
  }
  // Keep only a hot, dense throat at the vent, visible even on Lite.
  for(let i=0;i<5;i++) {
    const t=i/24,w=r*(.036+.14*t);
    const plume=new Color(0xe86c3c).lerp(new Color(0x4f3945),Math.min(t*4.8,1));
    g.put('boulder',x+r*t*t*.57+w*.58*Math.cos(i*2.4),h*(.91+t*.72),
      z+w*.56*Math.sin(i*2.4),w*1.22,w,w,plume,7,.28,i*.88);
    for (let q=0;q<3;q++) {
      const a=i*2.4+q*2.07;
      const s=w*(.39+.18*Math.cos(5*i+q));
      g.put('bush',x+r*t*t*.57+w*1.21*Math.cos(a),h*(.9+t*.72)+Math.cos(a*2)*w*.39,
        z+w*1.15*Math.sin(a),s*1.37,s*.98,s,plume,7,.11,a);
    }
  }
  // Glints in the ejecta use one phase per triangle. Ash follows the wind
  // while denser particles arc back down into the crater.
  for(let j=0;j<156;j++) {
    const phase=(j+.5)/156, a=TAU*phase*13;
    const cx=x+.143*r*Math.cos(a),cy=h*.96,cz=z+.143*r*Math.sin(a);
    const e=.26+.86*Math.sin(phase*371)**4;
    const tint=j%4?vent:hot;
    const b=g.add(cx-e,cy,cz,tint,4,2.35,phase,Math.sin(a));
    g.add(cx+e,cy,cz+e,tint,4,2.35,phase,Math.sin(a));
    g.add(cx,cy+e*3.2,cz,tint,4,3,phase,Math.sin(a));
    g.index.push(b,b+1,b+2);
  }
}

// Multi-tiered rafts of scoria. Their top remains below the flight floor
// and their skirts penetrate the lava even as the fractured crust rocks.
export function clinkerField(g,rand,level) {
  const start=g.index.length;
  for(let j=0;j<23;j++){
    const cx=(j%2?1:-1)*(42+145*rand()),cz=-18-264*rand();
    for(let i=0;i<3;i++){
      const a=rand()*TAU;
      const x=cx+i*6*Math.cos(a),z=cz+i*5*Math.sin(a);
      const r=(4.1+6*rand())/(1+i*.67), n=7+Math.floor(5*rand());
      const spin=rand()*TAU;
      const phase=rand()*TAU;
      const base=g.kind.length;
      for(let row=0;row<3;row++){
        for(let k=0;k<n;k++){
          const u=spin+TAU*k/n;
          const d=r*(.89+.15*Math.cos(3*u)+.08*Math.sin(7*u+spin))*[.99,1,.74][row];
          const y=level+(row===0?-2:row===1?.01:.18+.05*r*(.65+.31*Math.sin(4*u)));
          g.add(x+d*Math.cos(u),y,z+d*Math.sin(u)*1.34,row===1?vent:dark,
            8,row===1?.68:1,phase,row===1?1:0);
          if(row) {
            const b=base+row*n+k,c=base+row*n+(k+1)%n;
            g.index.push(b-n,b,c,c,c-n,b-n);
          }
        }
      }
      const top=g.add(x,level+.24+.086*r,z,clinker,8,.39,phase,0);
      for(let k=0;k<n;k++)g.index.push(base+2*n+k,top,base+2*n+(k+1)%n);
    }
  }
  g.nearOnly(start);
}

// Cooling plates ride the stream. Two advection speeds split the hotter
// centre from its crust. Both ground shaders pass continuous rail coordinates.
export const lavaGLSL=`
vec3 meltField(vec2 p,float time,vec3 basalt) {
  vec4 broad=texture2D(mineral,p*.056);
  vec2 back=p+vec2(.68*broad.b,.92*broad.r);
  // Viscous shear between the hot central channel and cooled shelves.
  vec2 current=vec2(time*.0024,-time*.012);
  float pulse=.45*sin(time*.94+.78*p.x)+.46*sin(.82*p.y-time*.64+3.2*broad.g);
  back+=vec2(.106*pulse,.139*sin(time*.41+1.77*p.x+broad.r));
  vec4 plates=texture2D(mineral,back*.204+current);
  vec4 folds=texture2D(mineral,back*vec2(.57,.24)+.28*plates.r+current*2.8);
  vec4 beads=texture2D(mineral,back*.93+folds.r*.05+current*2.37);
  float lava=smoothstep(.34,.64,broad.r*.63+plates.r*.25+folds.r*.22);
  float molten=1.-smoothstep(.004,.047+.14*lava,plates.g*(1.4-folds.b));
  float border=1.-smoothstep(.005,.06,folds.g);
  // The viscous skin bunches as adjacent rafts move past each other.
  vec2 shear=back*vec2(.72,1.17)+current*3.04+.14*vec2(plates.r,folds.b);
  vec4 plates2=texture2D(mineral,shear*.51);
  float slip=smoothstep(.29,.72,.42*plates2.r+.44*broad.b+.27*beads.b);
  float crease=1.-smoothstep(.024,.16,abs(plates2.r-.45+.059*plates.b));
  float heat=clamp(.13+.61*molten+.44*lava+.48*border*molten+.23*(beads.r-.5),0.,1.);
  float vents=smoothstep(.76,.93,heat);
  vec4 rope=texture2D(mineral,back*vec2(.31,1.22)+folds.r*.14+current*2.4);
  float wrinkle=1.-smoothstep(.025,.114,abs(rope.r-.46+.16*(beads.b-.5)));
  float cinder=smoothstep(.34,.72,.63*plates.b+.37*rope.b);
  vec3 cooling=basalt*(.29+.68*plates.b+.29*beads.a+.34*wrinkle);
  cooling=mix(cooling,vec3(.043,.039,.055)*(.45+.78*wrinkle),.7*cinder);
  heat=clamp(heat+.24*(rope.r-.51)-.21*cinder,0.,1.);
  cooling+=vec3(.084,.028,.027)*smoothstep(.37,.71,beads.b)*plates.r;
  vec3 glow=mix(vec3(.51,.021,.002),vec3(1.62,.21,.006),smoothstep(.42,.93,heat));
  glow+=vec3(.73,.67,.09)*vents*smoothstep(.25,.68,beads.b);
  float moving=smoothstep(.49,.72,broad.r+plates.r*.17)*(1.-.63*cinder);
  glow+=vec3(1.03,.33,.008)*wrinkle*moving;
  float shelf=smoothstep(.27,.72,slip+.22*crease)*smoothstep(.025,.26,plates.g);
  float fracture=1.-smoothstep(.003,.043,plates2.g+.023*(beads.r-.5));
  cooling*=.53+.51*slip+.39*crease;
  cooling+=vec3(.044,.041,.058)*shelf*(.68+rope.b);
  glow=mix(glow,vec3(1.64,.53,.026),crease*vents*.49);
  float liquid=clamp(.68*molten*lava+.36*border*lava*lava+.19*vents+.47*moving,0.,1.);
  liquid*=1.-.77*shelf;
  vec2 lane=back*vec2(.306,.093)+current*1.71+folds.r*.038;
  vec4 stream=texture2D(mineral,lane);
  float flow=smoothstep(.36,.71,.72*stream.b+.34*broad.r+.058*pulse);
  float buckle=sin(19.*lane.y+11.*stream.r+4.9*beads.r-time*.73);
  float moltenLip=smoothstep(.32,.85,buckle)*flow*molten;
  float cell=smoothstep(.45,.79,.68*plates.b+.41*rope.r);
  cooling*=.81+.28*cell+.28*wrinkle;
  glow*=.76+.43*flow+.19*buckle*moving;
  glow+=vec3(.82,.46,.08)*moltenLip;
  liquid=clamp(liquid*(.68+.44*flow)+.24*flow*wrinkle,0.,1.);
  // Curling crust catches the light on its upstream edge. The opposite
  // side falls into shadow and a moving seam opens beneath the lip.
  float ridge=plates2.r+.17*(beads.b-.5)-.49;
  float bank=smoothstep(.12,.79,shelf+.34*cinder)*(.28+.72*flow);
  float lip=(1.-smoothstep(.014,.098,abs(ridge)))*bank;
  float soft=smoothstep(.12,.45,ridge+.26);
  cooling*=1.+lip*(soft*1.31-.84);
  float split=(1.-smoothstep(.004,.038,abs(ridge+.061)))*bank;
  float pulseLight=.44+.56*smoothstep(.02,.96,buckle+.43*pulse);
  vec3 underglow=vec3(1.62,.34,.026)*split*pulseLight*(.42+.58*heat);
  return mix(cooling,glow,liquid)+underglow
    +vec3(1.37,.214,.008)*fracture*slip*(.21+.96*molten);
}
`;
