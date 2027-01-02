import { weathering } from './bedrock.mjs';

const tau = Math.PI*2;
// Surface channels in the shared skyline shader. No mesh or material is
// allocated by an individual landmark, including on a course restart.
const ROCK=0, FOAM=1, WATER=2, MELT=3, LIGHT=4, VANE=5, WIND=6, METAL=7, CONE=8, PANEL=9;

// Loft a set of eccentric, differently coloured horizontal cross sections.
// The inland side can flare out, but the shoulder facing the rail stays put.
// The same mineral profile that shapes the course also cuts the skyline.
function loft(g, x, z, rows, sides, kind, seed, formation=null) {
  let prev;
  for (const [j,[y,r,color,shift=0,aspect=.82]] of rows.entries()) {
    const t = j/(rows.length-1);
    let first;
    for (let k=0;k<sides;k++) {
      const a = tau*k/sides + seed;
      const cut = formation ? weathering(formation,seed,a,t) : 0;
      const radius = r*(1+.68*cut);
      const lean = formation ? r*.13*Math.sin(a*3+seed+1.8*t) : 0;
      const light = .94+.28*cut+.09*Math.cos(3*a+.7*t);
      const v = g.vertex(x+shift+radius*Math.cos(a), y+lean, z+aspect*radius*Math.sin(a),
        color,kind,light,Math.cos(a),t);
      if (!k) first=v;
    }
    for (let k=0;k<sides;k++) {
      const n=(k+1)%sides;
      if (j) g.quad(prev+k,first+k,first+n,prev+n);
      if (k>0 && k<sides-1 && (j===0 || j===rows.length-1))
        g.indices.push(first,first+k,first+n);
    }
    prev=first;
  }
}

function windFarm(g, h, r, seed) {
  const foot = h*.57;
  loft(g,0,0,[[-9,r,0x213e57],[.49*foot,.68*r,0x325062],[foot*.89,.55*r,0x75867d],
    [foot,.48*r,0x83a85d]],10,ROCK,seed,'chalk');
  // Stacked, striped ceramic collars support a swept three-sail rotor. All
  // three leading edges and the shaded trailing facets turn on one spindle.
  const blade = Math.min(.343*h,Math.abs(g.blocks[g.block].x)-244,98);
  const stem = .105*blade;
  loft(g,0,0,[[foot-r*.15,stem*1.8,0x314662],[foot+5,stem*1.5,0xb7bab2],
    [.71*h,stem,0xe4e1cb],[.72*h,stem,0xc45345],[.78*h,.87*stem,0xc45345],
    [.79*h,.87*stem,0xffe5c4],[h,.57*stem,0xd8dfdf]],7,METAL,.21);
  loft(g,0,0,[[h-stem,stem*1.32,0x354264,0,1.42],[h+.36*stem,1.38*stem,0xe78355,0,1.55],
    [h+stem,stem*.76,0xffe6b2,0,1.37]],8,METAL,.18);
  for (let j=0;j<3;j++) {
    const angle=j*tau/3+seed, c=Math.cos(angle),s=Math.sin(angle);
    let prev;
    for (const [v,width,sweep,color] of [[.02,.036,0,0x243c5b],[.26,.088,.039,0xada99d],
      [.68,.058,.012,0xfff0cb],[.82,.047,-.026,0xffeaba],[.84,.045,-.032,0xd9503b],
      [.94,.034,-.068,0xea7441],[1,.009,-.104,0xffe4c2]]) {
      let first;
      for (let k=-1;k<=1;k++) {
        const a=blade*v,b=blade*(sweep+width*k);
        const n=g.vertex(0,h,stem*(1.17+(1-k*k)*.35),color,VANE,
          k<0 ? .54 : 1,a*c-b*s,a*s+b*c);
        if (k===-1) first=n;
      }
      if (prev!==undefined) for (let k=0;k<2;k++) g.quad(prev+k,prev+k+1,first+k+1,first+k);
      prev=first;
    }
  }
  g.detail(1);
  loft(g,0,stem*1.27,[[h-.64*stem,stem*.5,0x213855],[h,stem,0xf09352],
    [h+.66*stem,.61*stem,0xffebc4]],7,METAL,seed);
  g.detail(2);
  loft(g,g.side*r*.76,-r*.11,[[-6,.61*r,0x254356],[foot*.45,.37*r,0x567473],
    [foot*.76,.3*r,0x9bb76c]],7,ROCK,seed+2,'stack');
}

// A three-column strip with a raised spine keeps a cascade
// readable as it turns away from the sun. Coordinates progress downstream.
function chute(g,path) {
  let prev;
  for (const [i,[x,y,z,w]] of path.entries()) {
    let first;
    for (let k=-1;k<=1;k++) {
      const edge=k!==0;
      const color=edge ? 0x7abfd2 : 0xb5f3ff;
      const v=g.vertex(x+k*w,y,z+(edge?0:w*.36),color,WATER,
        edge?.76:1.28,k*.5,i/(path.length-1));
      if (k===-1) first=v;
    }
    if (prev!==undefined) for(let k=0;k<2;k++) g.quad(prev+k,prev+k+1,first+k+1,first+k);
    prev=first;
  }
}

function hangingGardens(g,h,r,seed,jade) {
  const s=g.side, high=jade?.71*h:h;
  loft(g,0,0,[[-9,r,0x244743],[high*.38,r*.73,0x5e7265],[high*.42,r*.94,0x7c9459],
    [high*.49,.49*r,0x455a50],[high*.84,.51*r,0x998564],[high*.93,.76*r,0x607341],
    [high,.84*r,0x9abe61]],11,ROCK,seed,'karst');
  const w=r*.116;
  chute(g,[[0,high+.9,.25*r,w],[0,high,.81*r,w],[-s*w,high*.93,r,w],
    [-s*w*1.9,.51*high,r*1.14,w*1.13],[-s*w*2,.39*high,r*1.22,1.5*w],
    [-s*w*2.5,.17*high,r*1.42,1.35*w],[-s*w*3,-3,r*1.51,1.8*w]]);
  if (jade) {
    // Great umbrella trees grow out of the broken rim, not the flight lane.
    for (let i=0;i<3;i++) {
      const x=r*s*(i-.46)*.58, top=h*(1-.054*i);
      loft(g,0,0,[[high-8,w*1.24,0x294339],[top-h*.09,w*.43,0x423837,x*.47],
        [top,w*.65,0xbba262,x]],5,ROCK,seed+i);
      loft(g,x,0,[[top-h*.066,r*.37,0x154f42],[top,r*.78,0x47994d],
        [top+.16*r,r*.41,0x95d64b]],8,WIND,seed+i,'karst');
      g.detail(1);
      for (let j=0;j<3;j++) {
        const y=top+r*(.2-.076*j), b=seed+j*2.4;
        loft(g,x+.42*r*Math.cos(b),.39*r*Math.sin(b),[[y-.26*r,r*.18,0x164e32],
          [y,r*.37,0x72ae40],[y+.09*r,r*.16,0xc9e56b]],6,WIND,b,'karst');
      }
      g.detail(0);
    }
  }
  g.detail(1);
  for (const k of [1,2]) {
    const y=high*(.84-.2*k),x=s*r*.66*k;
    loft(g,x,-r*.19,[[-8,r*.51,0x193650],[y*.87,r*.43,0x626d58],
      [y,r*.54,0x82aa48]],7,ROCK,seed+2*k,'travertine');
  }
  g.detail(2);
  chute(g,[[s*r*.34,high,r*.45,w*.42],[s*r*.36,high*.95,r*.81,w*.6],
    [s*r*.14,high*.56,r*1.08,w*.5],[s*r*.06,high*.22,r*1.37,w*.77]]);
}

function caldera(g,h,r,seed,rift) {
  const s=g.side, crown=.79*h;
  const dark=rift?0x19112e:0x39203a;
  loft(g,0,0,[[-11,r*1.12,dark],[.27*crown,.89*r,0x582735],[.39*crown,.84*r,0x652e35],
    [.61*crown,.51*r,dark],[.71*crown,.48*r,0x542132],[.94*crown,.31*r,0x932925],
    [crown,.29*r,0xff6b17],[crown-5,.21*r,0xffae38]],14,CONE,seed,'dyke');
  // Smoke shears away from the corridor. Its texture drifts independently
  // of both the vent's rail position and the animated molten seams.
  loft(g,0,0,[[crown-6,r*.11,0xff672a],[crown+12,r*.17,0xa4412e,s*r*.09],
    [h*.95,r*.36,0x623744,s*r*.52],[h,r*.32,0x865661,s*r*.93],
    [h+8,r*.04,0x955862,s*r*1.41]],8,WIND,seed,'scoria');
  g.detail(1);
  for (let j=0;j<4;j++) {
    const x=s*r*(.16+.31*j),y=crown+(.05+.046*j)*h;
    const w=r*(.19+.059*j);
    loft(g,x,.1*r,[[y-w,w*.38,0x542538],[y,w,0x582c3e],
      [y+w*.78,w*.56,0xbb7570]],6,WIND,seed+j,'scoria');
  }
  for (let j=0;j<3;j++) {
    g.detail(rift?0:j+1);
    const x=s*r*(.61+.32*j), top=h*(.84-.16*j+.08*Math.sin(seed+j));
    loft(g,x,-r*.26,[[-9,r*.36,dark],[top*.86,r*.14,0x481f31],
      [top,r*.08,0xe54e26,s*r*.15]],6,ROCK,seed+j,'basalt');
  }
}

function sunNeedles(g,h,r,seed,mesa) {
  const s=g.side;
  // An ochre bench cut through by a pair of leaning, gold-capped fins.
  // Stagger the sunward faces so they separate during a bank.
  loft(g,0,0,[[-11,r,0x763732],[h*.31,r*.77,0xc47740],[h*.51,r*.52,0x953934],
    [h*.56,r*.81,0xe8a457],[h*.59,r*.7,0xffd590]],9,ROCK,seed,'hoodoo');
  for (let j=0;j<(mesa?4:3);j++) {
    g.detail(j===2 ? 1 : 0);
    const x=s*r*(.47*j-.33), top=h*(1-.112*j+.056*Math.sin(seed*2+j));
    const w=r*(mesa?.24:.22), lean=s*r*(mesa?.49:.17);
    // Only the two innermost fins stand on the shelf; the others reach the sand.
    const base=j<2 ? h*.46 : -11;
    loft(g,x,-r*.15*j,[[base,1.31*w,0x6e3642],[top*.83,w,0xbd6846,lean*.69],
      [top*.866,w*.92,0x63303a,lean*.74],[top*.889,w,0xffcc54,lean*.76],
      [top*.91,w*.91,0x883e30,lean*.8],[top,w*.045,0xffdf8b,lean]],
      mesa?6:4,METAL,.61);
    g.detail(2);
    loft(g,x+lean*.76,r*.04-r*.15*j,[[top*.866,1.055*w,0xe7812c],
      [top*.892,1.036*w,0xffea95]],mesa?6:4,LIGHT,.61);
  }
  g.detail(1);
  // Wind peels a thin curling crest off the leeward lip.
  for (let i=0;i<=10;i++) {
    const f=i/10,x=s*r*(.38+1.42*f),y=h*.58+r*.22*Math.sin(f*4);
    const a=g.vertex(x,y,0,0xc57e50,WIND,.91,0,f);
    g.vertex(x,y+1+r*.14*(1-f),f*r*.64,0xffd899,WIND,1.1,1,f);
    if (i) g.quad(a-2,a-1,a+1,a);
  }
}

function glacier(g,h,r,seed) {
  for (let i=0;i<6;i++) {
    const tier=Math.max(0,i-2);
    g.detail(tier);
    const k=i%2===0?1:-1;
    const x=r*g.side*(i*.225-.21), y=h*(1-.094*i+.07*Math.sin(seed+i));
    const shift=r*g.side*(.81+.38*k), z=.15*r*i;
    const w=r*(.45-.04*i);
    loft(g,x,z,[[-9,w,0x163b73],[y*.56,w*.93,0x3279ac,shift*.48],
      [y*.85,w*.62,0x69dbef,shift*.78],[y*.86,w*.64,0xd8ffff,shift*.8],
      [y,w*.04,0xb8ecff,shift]],5,METAL,seed+i);
    g.detail(Math.max(2,tier));
    loft(g,x,z,[[y*.82,w*.72,0x61c4ed,shift*.74],
      [y*.85,w*.68,0xc6ffff,shift*.78]],5,LIGHT,seed+i);
  }
}

// A broken orbital shipyard, not a gate: the arc has no opposite rim and
// even the innermost panel stays outside the reachable column. Each section
// has thickness, a recessed light track and a different span of solar fins.
function drydock(g,h,r,eclipse,i) {
  const s=g.side, span=eclipse?1.29:1.09;
  const light=eclipse?0xff813b:0x44e5ff;
  const panel=eclipse?0x893a38:0x24418c;
  const tilt=(eclipse?.18:.105)*(i%3===1?-1:1);
  function segment(t0,t1,inner,outer,d,color,kind) {
    let first;
    for (const t of [t0,t1]) {
      const a=Math.cos(t),b=Math.sin(t);
      for (const [rho,dz] of [[inner,d],[outer,d],[outer,-d],[inner,-d]]) {
        const v=g.vertex(s*(r*(.72+rho-a)+b*h*tilt),h*(.59+.66*b),
          r*(.72*a+dz)+.16*h*b,color,kind,.82+1.29*dz);
        first??=v;
      }
    }
    g.quad(first,first+1,first+2,first+3);
    g.quad(first+4,first+5,first+6,first+7);
    for(let k=0;k<4;k++) {
      const j=(k+1)%4;
      g.quad(first+k,first+j,first+4+j,first+4+k);
    }
  }
  for (let i=0;i<12;i++) {
    const a=span*(i/6-1),b=a+span/6;
    if (i===(eclipse?4:8)) continue;
    g.detail(0);
    segment(a,b,-.08,.21,.19,i%3===0?0x718099:0x352f51,PANEL);
    segment(a+.017,b-.017,-.095,-.058,.188,light,LIGHT);
    if (i%3===0) segment(a+.014,b-.014,.14,.53,.27,0x333149,PANEL);
    g.detail(1);
    segment(a+.024,b-.024,.18,i%3?.48:1.18,.075,panel,PANEL);
    g.detail(2);
    segment(a+.052,b-.052,.09,.12,.205,light,LIGHT);
    g.detail(3);
    segment(a,b,-.16,-.11,.22,0x464960,PANEL);
  }
}

export function buildSkyline(g,zone,wave,i,h) {
  const seed = wave*.84+i*2.399;
  const r = Math.min(.39*h,(Math.abs(g.blocks[g.block].x)-240)*.71,118);
  fullGame: {
    if (zone.id==='belt'||zone.id==='syzygy') return drydock(g,h,r,zone.id==='syzygy',i);
    if (zone.id==='ice') return glacier(g,h*1.39,r,seed);
    if (zone.id==='jade') return hangingGardens(g,h*1.16,r,seed,true);
    if (zone.id==='rift') return caldera(g,h*1.44,r,seed,true);
    if (zone.id==='mesa') return sunNeedles(g,h*1.28,r,seed,true);
  }
  switch (zone.id) {
    case 'sea': return windFarm(g,h,r,seed);
    case 'gorge': return hangingGardens(g,h*1.12,r,seed,false);
    case 'ember': return caldera(g,h,r,seed,false);
    case 'dune': return sunNeedles(g,h*1.08,r,seed,false);
  }
}

// Broken combs of foam, drifting sand and seams in the ice skim well below
// the 3.4-unit flight floor. The edges sink into the existing moving surface.
export function buildForecourt(g,zone,wave) {
  const id=zone.id;
  const wet=id==='sea'||id==='gorge'||id==='jade';
  const hot=id==='ember'||id==='rift';
  const orbit=id==='belt'||id==='syzygy';
  const color=wet?0x84dcec:hot?0xe56231:0xeeb365;
  const base=wet?0x218fa2:zone.rock.top;
  const kind=wet?FOAM:hot?MELT:ROCK;
  for(let i=0;i<10;i++) {
    const s=i%2===0?-1:1, seed=i*2.97+wave*1.72;
    const x=s*(orbit?91+29*Math.sin(seed):27+10*Math.cos(seed*.67));
    const z=-38-((i*97)%248);
    g.start('surface',x,orbit?-64:0,z,i<4?0:i<6?1:i<8?2:3);
    if (orbit || id==='ice') {
      fullGame: for(let j=0;j<3;j++) {
        const w=(orbit ? 13+5*Math.cos(seed) : 5.6)/(1+j);
        const h=orbit?w*.84:1.04/(1+j);
        const c=orbit?0x322947:0x437598,cap=orbit?zone.rock.top:0xd5fbff;
        const mid=orbit?0x494360:0x79cddd;
        loft(g,w*j*1.6*s,w*.97*j,[[h*-1.24,.51*w,c,-.25*w],[.05*h,.92*w,c],
          [.46*h,.82*w,mid,.21*w],[h,.32*w,cap,.48*w]],5,ROCK,seed+j,orbit?'breccia':null);
      }
      continue;
    }
    const span=wet?25+4*Math.sin(seed):32;
    const n=wet?18:9;
    for(let j=0;j<=n;j++) {
      const t=j/n, width=Math.sin(t*Math.PI), dx=(t-.5)*span;
      const chop=wet?.35*Math.cos(t*32+seed)+.28*Math.sin(t*53-seed):0;
      const dz=.39*s*dx+.024*dx*dx+Math.sin(seed+t*8)*.78+chop;
      const height=width*(1.01+chop*.69)*(id==='sea'?1:.73)-1.45*(1-width)**2;
      const foot=wet?-1.8:-5.8;
      const a=g.vertex(dx,foot,dz-(wet?4:11)*width,base,kind,.65,t,0);
      g.vertex(dx,height*.44-.23,dz-(wet?1.3:4.8)*width,base,kind,.89,t,.41);
      g.vertex(dx,height,dz,color,kind,.96,t,1);
      g.vertex(dx,height*.57,dz+.44*width,color,kind,.71,t,.63);
      g.vertex(dx,foot,dz+(wet?1.8:5.5)*width,base,kind,.56,t,0);
      if (j) for(let k=0;k<4;k++) g.quad(a+k-5,a+k-4,a+k+1,a+k);
    }
  }
}
