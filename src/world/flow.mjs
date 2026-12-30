import { Color } from 'three';

const tau=2*Math.PI;
const water=new Color(0x61e7ef), white=new Color(0xe1faff);
const foliage=[0x84b636,0x3e812e,0xcfdd53,0x6da536].map(v=>new Color(v));

// A transverse section curls over itself, then sinks back into the water.
// The fall sends fronts outwards. Ocean breakers travel back to the rock.
export function breakers(g,x,z,side,r,phase,coast=false) {
  const count=coast?2:3, n=24;
  const profile=[[-1.42,-.7],[-.43,.44],[.14,.89],[.68,1.04],[1.11,.79],[1.28,.36]];
  for (let j=0;j<count;j++) {
    const seed=(phase+j/count)%1;
    for(let i=0;i<=n;i++) {
      const t=i/n, a=(t-.5)*(coast?2.42:2.86);
      const u=side>0 ? Math.PI-a : a;
      const b=u+(coast?Math.PI:0);
      const chop=Math.cos(7*a+seed*27)+.6*Math.sin(13*a+phase);
      const swell=Math.max(.32,Math.min(coast?2.56:3.12,r*.093))*
        Math.sin(Math.PI*t)*(.92+.16*chop);
      for(let k=0;k<profile.length;k++) {
        const [dx,h]=profile[k];
        const d=r*(coast?1.08:.44)+.41*chop+dx*swell*(coast?-1:1);
        const f=g.add(x+d*Math.cos(u),h*swell+.11,z+d*Math.sin(u),
          k>=2?white:water,13,1,b,k+seed);
        if (k&&i) g.index.push(f-7,f-6,f,f-7,f,f-1);
      }
    }
  }
}

// Flowering racemes at the lip of the cliff. A pair of folded leaves
// emerges from each node. All vertices on a node share a wind phase.
export function trailingPlants(g,x,y,z,r,rand) {
  const bloom=new Color(rand()>.48?0xffcc76:0xf4e5bf);
  for(let j=0;j<7;j++) {
    const angle=j*2.4+rand()*.6;
    const c=Math.cos(angle),s=Math.sin(angle),phase=rand()*tau;
    const length=Math.min(r*1.21,y+1)*(rand()*.51+.4);
    let base;
    for(let k=0;k<=8;k++) {
      const t=k/8;
      const reach=r*(.78+.34*Math.sin(t*1.93));
      const px=x+c*reach+.64*Math.sin(phase+t*7),py=y+.42-length*t*t,pz=z+s*reach;
      const w=.15-.09*t;
      const a=g.add(px-s*w,py,pz+c*w,foliage[1],14,.79,phase,t);
      g.add(px+s*w,py,pz-c*w,foliage[1],14,.65,phase,t);
      if(k)g.index.push(base,base+1,a,a,base+1,a+1);
      base=a;
      if(!k)continue;
      for(const m of [-1,1]) {
        const d=1.72*(1.4-t*.81)*(.55+.63*rand());
        const tip=foliage[(k+j)%4];
        const leaf=(l,v,h,tint,col=tip)=>g.add(px+d*(c*(.46*l+v)-s*l*m),
          py+d*h,pz+d*(s*(.46*l+v)+c*l*m),col,14,tint,phase,t);
        const f=leaf(.49,-.29,-.24,.7);
        leaf(.51,0,-.08,1.3);
        leaf(.51,.27,-.21,1);
        leaf(1,0,-.46,1.17);
        g.index.push(a,f,f+1,a,f+1,f+2,f,f+3,f+1,f+1,f+3,f+2);
        if(k>5&&rand()<.51) {
          const v=leaf(.15,0,-.21,1.34,bloom);
          leaf(.34,-.13,-.45,.81,bloom);
          leaf(.36,.14,-.44,1.15,bloom);
          leaf(.42,.03,-.71,.94,bloom);
          g.index.push(v,v+1,v+2,v+1,v+3,v+2);
        }
      }
    }
  }
}

// Wind carries a thin spiral of sand or powder, with independent torn
// ribbons. The centreline bows downwind, well outside the playable lanes.
export function squall(g,x,y,z,ice,phase) {
  const tint=new Color(ice?0xbee0f3:0xd8a66c);
  // Put the soft body behind a few sharp windward streamers. Both use
  // the same bent centreline. The existing vapour pool handles culling.
  for (let k=0;k<6;k++) {
    const t=k/6;
    (g.vapour??=[]).push([x+t*t*(ice?62:28),y+t*(ice?46:102),z,
      11+24*t*t,ice?11:21,ice?5:4]);
  }
  for (let j=0;j<9;j++) {
    const top=.51+.46*Math.sin(j*2.4+phase)**2;
    for(let k=0;k<=28;k++) {
      const v=top*k/28;
      for(const edge of [-1,1]) {
        const a=phase+j*2.4+v*(9+j*.38)+edge*(.072+.127*v);
        const d=(ice?4:6)+v*v*24;
        const i=g.add(x+Math.cos(a)*d+v*v*(ice?62:28),
          y-3+v*(ice?46:102),z+Math.sin(a)*d,tint,15,.78+.24*v,a,ice?-v-.01:v);
        if (edge===1 && k)g.index.push(i-3,i-2,i,i-3,i,i-1);
      }
    }
  }
}

// Coherent jets of molten rock. The middle of a stream rises higher
// than the rim, separates into airborne beads and drops into the pool.
export function lavaFountain(g,x,z,seed) {
  const hot=new Color(0xffce52), ash=new Color(0xf64b08);
  (g.vapour??=[]).push([x,2,z,17,12,1]);
  for(let lane=0;lane<8;lane++) {
    const a=seed+lane*2.4+.59*Math.sin(lane+seed), s=Math.sin(a), c=Math.cos(a);
    const size=.58+.42*Math.sin(lane*5.71+seed)**2;
    const n=6;
    for(let k=0;k<=21;k++) {
      const t=k/21;
      const r=(.11+2.3*(1-t)**3)*size*(1+.26*Math.sin(26*t+a));
      const d=2+t*(7+11*size);
      const h=4*t*(1-t)*size*(lane%3===0?29:14)-1.62;
      for(let l=0;l<n;l++){
        const p=tau*l/n;
        const b=g.add(x+d*c-r*s*Math.cos(p),h+r*Math.sin(p),z+d*s+r*c*Math.cos(p),
          l%3?ash:hot,16,1,a,t);
        if(k) {
          const m=l===n-1?b-l:b+1;
          g.index.push(b-n,m-n,m,b-n,m,b);
        }
      }
    }
  }
  // Every droplet uses a single clock over its entire closed mesh.
  // Spawn below the surface so the reset cannot flash in mid-air.
  for(let i=0;i<61;i++){
    const a=seed+i*2.4, phase=(i*.61803)%1;
    const x0=x+Math.sin(a)*3, z0=z+Math.cos(a)*3;
    const size=.12+.55*Math.sin(i*3.7)**4;
    const b=g.kind.length;
    for(const [u,v,w] of [[0,1.65,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,-1,0]])
      g.add(x0+size*u,size*v,z0+size*w,i%3?hot:ash,16,1,-a-1,phase);
    for(let j=0;j<4;j++){
      const p=b+1+j,q=b+1+(j+1)%4;
      g.index.push(b,p,q,b+5,q,p);
    }
  }
}

// High dust trains stay above the obstacle field and fade at both ends
// of their orbit. Their long tapered tails travel with the leading shard.
export function meteorTrains(g,side,rand) {
  const cold=new Color(0x8edfff), core=new Color(0xfff1c7);
  for (let j=0;j<12;j++){
    const x=side*(277+rand()*256),y=205+rand()*127,z=-260*rand();
    const phase=rand(), length=44+rand()*89;
    for (let i=0;i<6;i++){
      const t=i/5, h=(1.84-1.79*t)*(.55+phase);
      for(const up of [-1,1]) {
        const b=g.add(x+side*length*t,y+t*length*.26+up*h,z-t*length*.56,
          i?cold:core,17,1,phase,side*(t+.01));
        if(i&&up>0)g.index.push(b-3,b-2,b,b-3,b,b-1);
      }
    }
  }
}

// Local coordinates share the existing two floats per vertex. No CPU
// particle updates, extra transparent passes or per-chunk time sources.
export const flowVertex=`
  if (kind==13.) {
    float crest=floor(nature.y+.00001);
    float t=fract(nature.y-crest+clock*.34);
    float surge=sin(3.141593*t);
    float roll=sin(5.*nature.x-3.*t+clock*.34);
    float d=t*10.4-.94+.51*roll+max(0.,crest-2.)*surge*.28;
    pos.xz+=vec2(cos(nature.x),sin(nature.x))*d;
    pos.y=(pos.y+.21*roll)*surge-1.36*(1.-surge);
    coord=vec2(crest,t);
  } else if(kind==14.) {
    float breeze=clock*1.52+nature.x;
    float w=nature.y*nature.y;
    pos.xz+=w*vec2(1.39*sin(breeze)+.33*sin(clock*3.73+w),.83*cos(breeze*1.31));
    pos.y+=w*.34*sin(breeze*2.12+w*5.);
  } else if(kind==15.) {
    float h=abs(nature.y);
    float r=(nature.y<0.?4.:6.)+24.*h*h;
    float spin=nature.x+clock*1.13+sin(h*6.+clock*.83);
    pos.xz+=r*(vec2(cos(spin),sin(spin))-vec2(cos(nature.x),sin(nature.x)));
    pos.xz+=h*vec2(11.*sin(clock*.61+h*5.),13.*cos(3.*h-clock*.74));
  } else if(kind==16.) {
    if(nature.x<0.) {
      float a=-nature.x-1.;
      float t=fract(nature.y+clock*(.62+.21*sin(a)));
      float force=.64+.32*sin(clock*.82-a*.011);
      pos.xz+=vec2(cos(a),sin(a))*t*(6.+12.*nature.y);
      pos.y+=t*(1.-t)*(31.+126.*nature.y)*force-1.52;
      coord.y=t;
    } else {
      float t=nature.y;
      float jet=sin(.82*clock-.82*t+nature.x*.17);
      pos.y=(pos.y+1.62)*(.61+.38*jet+.063*sin(clock*7.+nature.x-12.*t))-1.62;
      pos.xz+=vec2(cos(nature.x),sin(nature.x))*t*(4.*jet+sin(clock*6.-t*22.));
    }
  } else if(kind==17.) {
    float t=fract(clock*(.106+.052*nature.x)+nature.x);
    pos+=vec3(-sign(nature.y)*246.,-63.96,137.76)*t;
    coord.x=t;
  }`;

export const flowFragment=`
  if(type>16.5) {
    float glow=smoothstep(.0,.13,coord.x)*(1.-smoothstep(.64,1.,coord.x));
    float train=1.-abs(coord.y);
    if(glow*train<.1+.13*warp.x) discard;
    col=c*glow*train*train*(1.2+1.57*train);
  } else if(type>15.5) {
    vec4 slag=texture2D(mineral,vec2(coord.x*.32,coord.y*2.1-clock*1.57)+.11*warp);
    if (coord.x>0. && slag.b+.21*fine<.69*smoothstep(.12,.58,coord.y)) discard;
    float heat=smoothstep(.18,.91,slag.r+.27*slag.b+.14*fine);
    col=mix(vec3(.27,.018,.002),vec3(1.99,.62,.028),heat);
    col*=.68+.23*c.g+.17*diff;
    if(coord.x<0.) col*=1.6-.9*coord.y;
  } else if(type>14.5) {
    float height=abs(coord.y);
    vec4 dust=texture2D(mineral,vec2(coord.x*.14-clock*.065,height*1.28-clock*.34)+.18*warp);
    float billow=dust.r*.54+dust.b*.32+.18*fine+.16*warp.y;
    if(billow<.61+.12*height+.18*smoothstep(.63,.97,height)) discard;
    col=c*(.53+.32*billow+.15*diff);
  } else if(type>13.5) {
    col=c*(.64+.46*diff+.31*fine);
    col+=vec3(.073,.064,.015)*pow(max(0.,dot(N,normalize(toEye))),4.);
  } else if(type>12.5) {
    vec4 foam=texture2D(mineral,pos.xz*.21+warp*.27+vec2(-.12,.21)*clock);
    float edge=smoothstep(.29,2.71,coord.x);
    float bubbles=.42*foam.r+.37*foam.b+.32*fine+.16*edge;
    if (bubbles<.27+.33*smoothstep(2.42,5.,coord.x)) discard;
    col=mix(vec3(.025,.24,.29),vec3(.88,1.24,1.26),smoothstep(.29,.82,bubbles));
    col*=.77+.16*diff+.18*c.b;
  } else `;
