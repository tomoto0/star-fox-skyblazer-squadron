// An animal crosses a single open stretch of the rail. Distance controls
// its trajectory. Beating wings and undulating fins have their own clock.
const species={
  Marlin:    ['SAILFIN',   'breach',0x68fff3,16,22],
  Crestwing: ['CRESTWING', 'dive',  0xffc97b,36,14],
  Caldera:   ['LAVA WYRM', 'breach',0xff934b,18,24],
};
fullGame: Object.assign(species,{
  Frostveil: ['FROSTVEIL','glide', 0x9bf5ff,34,13],
  Umbra:     ['VOID EYE', 'drift', 0xcbacff,23,24],
});

// First and return pass, crossing coordinates, size and direction. The
// optional second flight uses the opposite shoulder, at another altitude.
const paths=[null,
  ['Marlin','Marlin',       -12,21,.82, 1],
  ['Marlin','Crestwing',     11,26,.94,-1],
  ['Marlin',null,             4,32,1,   1],
  ['Crestwing','Marlin',    -16,41,.86,-1],
  ['Marlin','Crestwing',     12,31,.96, 1],
  ['Crestwing',null,         -8,39,.92, 1],
  ['Caldera','Crestwing',   -12,26,.87,-1],
  ['Caldera','Caldera',       7,38,.96, 1],
  ['Caldera',null,           13,29,1.04,-1],
  ['Crestwing','Crestwing',  17,32,1.02, 1],
  ['Crestwing','Crestwing', -11,47,1.05,-1],
  ['Crestwing',null,          4,35,1.09, 1],
];
fullGame: paths.push(
  ['Caldera','Crestwing',    12,37,1.09,-1],
  ['Caldera',null,           -8,27,1.05, 1],
  ['Crestwing','Crestwing', -17,31,1.13, 1],
  ['Crestwing',null,         13,46,1.12,-1],
  ['Frostveil','Crestwing', -14,33,.93, 1],
  ['Frostveil',null,          6,43,1,  -1],
  ['Crestwing','Frostveil',  12,37,1.02, 1],
  ['Frostveil','Frostveil',  -3,26,1.05,-1],
  ['Frostveil',null,         -9,34,1.12, 1],
  ['Marlin','Crestwing',     10,29,1.09,-1],
  ['Crestwing','Crestwing', -16,43,1.12, 1],
  ['Caldera','Caldera',       9,33,1.13,-1],
  ['Umbra','Umbra',          -9,36,1.04, 1],
  ['Umbra',null,             13,39,1.13,-1],
);

export function crossing(wave,n,portal){
  const row=paths[wave];
  if(!row)return null;
  const [first,second,lane,alt,size,sign]=row;
  // Short boss approaches have just one gate in section 1. Keep the
  // final approach's meteor in section 2 and cross in open space after it.
  const boss=!second;
  const start=boss ? (wave===26?3:2) : wave<=2||wave>=22?2:4;
  const returning=n===(start===4?6:start+4);
  if(n!==start && (!second||!returning))return null;
  const kind=returning?second:first;
  const [label,motion,tint,w,h]=species[kind];
  const side=returning?-sign:sign;
  const scale=size*(returning?.95:1);
  const x=returning?-lane:lane;
  const y=returning?Math.min(52,Math.max(23,72-alt)):alt;
  // Keep open water either side of the breach. A preceding span has
  // priority over the marker until its rim is behind the player.
  let s=boss?86:148;
  if(portal)s=-portal.z-93;
  return {kind,x,y,s,side,scale,motion,radius:scale*w,height:scale*h,
    shape:{wild:true,label,tint,damage:wave<=3?8:wave<=12?11:14,
      hint:motion==='breach'?'BANK OR CLIMB':'DODGE ONLY'}};
}

const clamp=v=>Math.max(0,Math.min(1,v));
export function crossingPose(a,d,out){
  const {x,y,side,motion}=a;
  const flight=clamp(d/180),rise=clamp(d/141);
  out.z=-20-d;
  out.r=a.radius;
  out.bank=side*.17*Math.sin(d*.026);
  if(motion==='breach'){
    const u=d>0?rise:Math.max(-1,d/65);
    out.x=x+side*.52*d;
    out.y=y-(y+25)*u*u;
    out.yaw=-side*1.13;
    out.pitch=-.99*u;
    out.bank=side*.16;
  }else if(motion==='drift'){
    out.x=x+side*37*Math.sin(d*.014);
    out.y=y+flight*54+7*Math.sin(d*.028);
    out.yaw=-side*.29;out.pitch=.11;out.bank=side*d*.012;
  }else{
    out.x=x+side*(.32*d+11*Math.sin(.019*d));
    out.y=y+flight*flight*(motion==='glide'?58:97)+Math.min(0,d)**2*.007;
    out.yaw=-side*(motion==='glide'?.34:.51);
    out.pitch=.66*flight+Math.min(0,d)*.014;
  }
  return out;
}

export function wildDirection(a,x,y){
  const dx=x-a.x,dy=y-a.y;
  // The far wing can rise above the marker while the creature banks.
  // Include its crest and the sideways sweep of trailing fins/tendrils
  // before announcing a clear lane. Leave a little room above the floor.
  const wing=a.motion==='dive'||a.motion==='glide';
  const above=wing?a.height+12:a.motion==='breach'?17:a.height+5;
  const below=wing?a.height+4:a.motion==='breach'?14:a.height+6;
  if(Math.abs(dx)>a.radius+(wing?10:19)||dy>above||dy< -below)return '◎';
  if(wing)return dy>0 || a.y-below<8?'↑':'↓';
  if(dy>above*.51)return '↑';
  return (dx||a.side)>0?'→':'←';
}

// Ring chains already contract to ±8 horizontally and ±4 vertically
// around a suggested lane. Keep both ends on the same safe shoulder.
export function crossingLane(a,x,y){
  let unsafe=false;
  for(const dx of [-8,0,8])for(const dy of [-4,0,4]){
    if(wildDirection(a,x+dx,y+dy)!=='◎')unsafe=true;
  }
  if(!unsafe)return null;
  if(a.motion==='dive'||a.motion==='glide'){
    const low=a.y-a.height-10,high=a.y+a.height+18;
    return {x,y:low>=8&&y<=a.y?low:high};
  }
  const side=Math.sign(x-a.x)||a.side;
  return {x:a.x+side*(a.radius+29),y};
}

// Swept contact in the moving body's frame, including changes of pose.
// Each capsule endpoint pair is the same tissue at t0 and t1.
export function crossesSphere(from,to,x0,y0,z0,x1,y1,z1,r){
  const x=x0-from.x,y=y0-from.y,z=z0-from.z;
  const dx=x1-to.x-x,dy=y1-to.y-y,dz=z1-to.z-z;
  const t=clamp(-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1));
  return (x+dx*t)**2+(y+dy*t)**2+(z+dz*t)**2<=r*r;
}
