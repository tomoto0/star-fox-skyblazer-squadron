// Cosmetic profiles only. Scoring, HP, hits, timers and loot still belong
// to the combat systems.
const types={};
function define(family, material, light, heat, trail, models) {
  for(const [type,[pitch,power,paint]] of Object.entries(models)) {
    types[type]=Object.freeze({family,material,light,heat,trail,pitch,power,paint});
  }
}
// Playback ratio, yield relative to the hull radius, surviving paint.
define('scout','skin',0xffb96e,0xff872c,.34,{
  drone:[1.26,.83,0xd98734], scout:[1.18,.88,0x91acc6],
});
define('turbine','skin',0xffc082,0xff7327,.62,{
  lancer:[1.06,1.04,0xde4642], seeker:[1.15,.95,0x6789b6],
  strafer:[1.02,1.12,0xb94746], fighter:[.94,1.11,0x707a8b],
  skytalon:[1.11,1.06,0xa6a9bb], harrier:[.99,1.02,0xbc4941],
  valkyrie:[1.12,1.13,0xe7cda0], vanguard:[.91,1.07,0x6a8597],
});
define('capacitor','ceramic',0x89eaff,0x4fcfff,.28,{
  ray:[1.31,.99,0x37abc6], relaydrone:[1.24,.89,0x5d8293],
  sniper:[1.05,1.09,0x9a73b9], saucer:[.98,1.14,0x839bab],
  phantom:[1.15,1.02,0x604f92], wyrm:[.85,1.18,0xc45d46],
  kraken:[.91,1.09,0x498796],
});
define('mine','ceramic',0xff7183,0xff4058,.21,{mine:[1.32,1.37,0x454454]});
define('magazine','plate',0xffa248,0xff4a0a,.83,{
  pod:[1.04,1.29,0x878586], bomber:[.82,1.34,0x7b7267],
  launcher:[.91,1.13,0x626f59], flak:[1.01,1.16,0x707975],
  silo:[.81,1.27,0x907864], aabattery:[.76,1.36,0x65717c],
  scorpion:[.97,1.18,0xa45942], breacher:[1.16,1.08,0xa87147],
});
define('armor','plate',0xffb366,0xff6c20,.77,{
  turret:[1.04,.94,0x859591], cannon:[1.12,1.01,0x83959a],
  shorecannon:[1.08,.99,0x817869], hovertank:[.94,1.09,0x586b59],
  quadtank:[.86,1.2,0x927c5f], trilobite:[.89,1.1,0x6b7360],
  mech:[.79,1.23,0x6e737f],
});
define('carrier','girder',0xffcd91,0xff7025,1.03,{
  gunship:[.92,1.22,0x8591a2], carrier:[.81,1.36,0x7e8592],
  skyraider:[.85,1.29,0x86747c], dreadwing:[.73,1.42,0x564d64],
  siegecarrier:[.67,1.49,0x6d7588],
});
define('ship','girder',0xffcd92,0xff7826,.9,{
  gunboat:[.86,1.10,0x7f8b96], frigate:[.69,1.22,0x64738a],
});
fullGame: {
  define('turbine','skin',0xffba60,0xff772a,.58,{kestrel:[1.17,.97,0xb7875c]});
  define('armor','plate',0xffb87e,0xff6628,.66,{scarab:[.97,1.1,0xa48850]});
  define('capacitor','ceramic',0x95eeff,0x44cdff,.32,{
    nautilus:[.88,1.19,0x4c9caa],skate:[1.21,1.02,0x87cbdb],weaver:[.95,1.13,0x7377ca],
  });
}
export const hulls=Object.freeze(types);

export function surface(zone) {
  switch(zone){
    case 'sea':case 'gorge':case 'jade':return 'water';
    case 'rift':case 'ember':return 'lava';
    case 'ice':return 'ice';
    case 'belt':case 'syzygy':return 'orbit';
    default:return 'rock';
  }
}

// The magnetic aiming sphere is wider than the visible ship. Bring the
// visual strike back onto a flattened hull, while leaving the actual sweep
// and endpoints untouched. Store only numbers, never borrowed vectors.
export function locateStrike(e,point,origin) {
  const p=e.mesh.position, r=e.radius;
  const d=e.strike??={};
  let dx=(point.x-p.x)/r,dy=(point.y-p.y)/r;
  if(origin){
    const dz=point.z-origin.z;
    // Estimate the line at the hull centre, not the first tick that got
    // inside the aim assist volume. Reject near-horizontal extrapolations.
    if(Math.abs(dz)>.25){
      const t=Math.min(1,Math.max(-1,(p.z-point.z)/dz));
      dx+=(point.x-origin.x)*t/r;
      dy+=(point.y-origin.y)*t/r;
    }
  }
  const halfHeight=e.ground?.72:e.tier==='heavy'?.48:.34;
  const stiff=Math.max(1,Math.hypot(dx/.92,dy/halfHeight));
  d.side=Math.abs(dx)>.06?Math.sign(dx):Math.sin(e.phase)<0?-1:1;
  d.x=dx/stiff;d.y=dy/stiff;
  d.graze=Math.min(1,Math.hypot(dx,dy));
  d.z=Math.sqrt(Math.max(.05,1-d.x*d.x-d.y*d.y))*.64;
  return d;
}

export function splitDelay(hull) {
  switch(hull.family){
    case 'carrier':return [.115,.284];
    case 'magazine':return [.065,.164,.27];
    case 'ship':return [.16,.36];
    case 'turbine':return [.115];
    case 'armor':return [.17];
    default:return [];
  }
}

// Boss cores follow their power source. Keep extended encounter details
// in the paid bundle along with the boss constructors.
const cores={
  3: {...hulls.ray,pitch:.92,power:1.12},
  6: {...hulls.frigate,pitch:.79,power:1.21},
  9: {...hulls.bomber,pitch:.87,power:1.34},
  12:{...hulls.carrier,pitch:.71,power:1.38},
};
fullGame: Object.assign(cores,{
  14:{...hulls.mech,pitch:.85,power:1.26},
  16:{...hulls.wyrm,pitch:.74,power:1.33},
  18:{...hulls.vanguard,pitch:.81,power:1.28},
  21:{...hulls.bomber,pitch:.74,power:1.38},
  26:{...hulls.siegecarrier,pitch:.63,power:1.51},
});
export const bossHulls=Object.freeze(cores);
export const rivalHulls=[
  {...hulls.lancer,material:'plate',paint:0xc62c38,heat:0xff4331,light:0xffb177},
  {...hulls.phantom,paint:0x842943,heat:0xff357e,light:0xff82ab,pitch:.89,power:1.37},
];
