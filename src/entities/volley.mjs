// Coordinates in the player's XY plane. The primary burst commits to the
// position advertised during wind-up. Follow-up waves never reacquire it.
export const specials = {
   3: { name:'TIDAL FAN',      cue:'CLIMB OR DIVE',  color:0x32edff, warm:1.32, rest:5.5 },
   6: { name:'SLUICE LOCK',    cue:'SLIP BETWEEN',   color:0xffba49, warm:1.26, rest:5.3 },
   9: { name:'MAGMA BREATH',   cue:'CROSS THE ARC',  color:0xff572f, warm:1.18, rest:5.1 },
  12: { name:'BATTERY SWEEP',  cue:'CHANGE ALTITUDE',color:0xffab58, warm:1.14, rest:4.9 },
};
fullGame: Object.assign(specials,{
  14: { name:'ECLIPSE BLOOM',  cue:'DODGE DIAGONALLY',color:0xeb78ff,warm:1.38, rest:5.1, vent:2.2 },
  16: { name:'RIFT COLLAPSE',  cue:'FIND THE GAP',   color:0x63eaff, warm:1.34, rest:5.18, vent:2.25 },
  18: { name:'SCISSOR CUT',    cue:'BREAK DIAGONALLY',color:0xff557f,warm:1.42, rest:5.25 },
  26: { name:'PENUMBRA',      cue:'BREAK DIAGONALLY', color:0xea92ff,warm:1.69, rest:5.18, vent:2.25 },
  21: { name:'SOLAR TIDE',     cue:'CLIMB OR DIVE',  color:0xffac43, warm:1.60, rest:5.16, vent:2.24 },
});

// A focused beam holds its own against armour even if no laser pickup
// was found during the short approach. Wider spreads still deal more
// total damage per trigger pull, but cannot erase all phases at once.
export function weakDamage(damage,level,vent) {
  const focus=level===1 ? 1.74 : level===2 ? 1.06 : level===3 ? .77 : .60;
  return damage*focus*(vent ? 3.5 : 2);
}

export function makeVolley(wave,phase,index) {
  const shots=[];
  const sign=index%2 ? -1:1;
  const add=(at,x,y,type,speed,port=0)=>shots.push({at,x,y,type,speed,port});
  const late=phase>1, final=phase===3;
  switch (wave) {
    case 3:
      // A broad sheet with two delayed, outside-in torpedoes.
      for (let i=-3;i<=3;i++) add(.055*Math.abs(i),i*14,Math.abs(i)*2*sign,'wave',98,Math.sign(i));
      if (late) for(const s of [-1,1]) add(.62,s*48,sign*23,'torpedo',86,s);
      break;
    case 6:
      // Two vertical shutters close in sequence. A gap remains on the far side.
      for (let j=0;j<2;j++) for(let i=-2;i<=2;i++)
        add(j*.53,sign*(j?26:0),i*16,j?'heavy':'bolt',j?105:125,j?-sign:sign);
      if (late) for(const s of [-1,1]) add(.91,-sign*24,s*17,'rail',161,-sign);
      break;
    case 9:
      // One continuous jaw sweep. The second arc returns above the first.
      for(let i=-4;i<=4;i++) {
        add((i+4)*.09,sign*i*12,4*Math.sin(i),'superwave',119);
        if (late) add(.78+(4-i)*.056,sign*i*11,-sign*18+3*Math.cos(i),'plasma',138);
      }
      break;
    case 12:
      // Port, then starboard. The guns walk across two decks.
      for(let i=-3;i<=3;i++) {
        add(.048*(i+3),sign*i*15,0,'rail',174,-sign);
        add(.58+.048*(3-i),sign*i*15,sign*20,'bolt',148,sign);
      }
      if(late) for(const s of [-1,1]) add(.98,s*32,-sign*20,final?'swarm':'cluster',96,s);
      break;
  }
  fullGame: switch (wave) {
    case 14:
      // Offset the second set of petals by half a sector.
      for(let j=0;j<2;j++) for(let i=0;i<8;i++) {
        const a=(i+j*.5)*Math.PI/4;
        add(.53*j,Math.cos(a)*(j?39:20),Math.sin(a)*(j?32:18),j?'venom':'plasma',126,Math.sign(Math.cos(a)));
      }
      add(0,0,0,'rail',163);
      if(late) for(const s of [-1,1]) add(.94,s*37,sign*16,final?'pursuit':'spiral',85,s);
      break;
    case 16:
      // Two missing spokes form the same escape corridor in both rings.
      for(let j=0;j<2;j++) for(let i=1;i<11;i++) {
        const a=(i+index*3)*Math.PI/6;
        add(.62*j,Math.cos(a)*(j?21:43),Math.sin(a)*(j?18:37),j?'wave':'bolt',j?134:120,Math.sign(Math.cos(a)));
      }
      add(.34,0,0,'rail',166);
      if(late) for(const s of [-1,1]) add(1.04,s*32,-s*22,final?'spiral':'torpedo',99,s);
      break;
    case 18:
      // The exposed interceptor closes the scissors a second time.
      // All three strokes share the original lock and leave diagonals clear.
      for (let i=-3;i<=3;i++) {
        add(.04*(i+3),sign*i*13,0,'plasma',139,sign);
        add((late?.49:.63)+.04*(3-i),0,sign*i*12,'bolt',146,-sign);
      }
      if (late) for (let i=-1;i<=1;i++)
        add(1.08+.06*Math.abs(i),sign*i*16,0,'plasma',135,sign);
      break;
    case 21:
      // Two curved fronts approach the centre from opposite sides. Leave
      // clear space above and below the lock even during the third crest.
      for (let j=0;j<(final?3:2);j++) for (let i=-3;i<=3;i++) {
        const side=j%2 ? -sign : sign;
        const rise=j===2 ? 0 : side*i*i*1.6;
        add(.48*j+.045*(3+side*i),i*(late?14:16),rise,j===1?'superwave':'plasma',j===2?155:132,side);
      }
      break;
    case 26:
      // The horizontal line folds down, then the vertical line closes.
      // The late pair of trailing bolts extends the axes only, leaving
      // all four diagonal escape paths clear throughout.
      for (let i=-4;i<=4;i++) {
        add((i+4)*.038,i*15,0,'plasma',145,sign);
        add(.51+(4-i)*.04,0,i*13,'wave',139,-sign);
      }
      if(late) for(const s of [-1,1])add(.93,s*33,0,'rail',167,-s);
      if(final) for(const s of [-1,1])add(1.19,0,s*29,'bolt',148,s);
      break;
  }
  if (!shots.length) throw new RangeError('No boss volley for wave '+wave);
  return shots.sort((a,b)=>a.at-b.at);
}

// Compensate for forward rail motion so a bolt follows the warning line
// even when the firing ship is substantially off-axis.
export function firingVector(out,from,to,speed,drift) {
  out.subVectors(to,from).normalize();
  const rate=drift*out.z+Math.sqrt(Math.max(0,speed*speed-drift*drift*(1-out.z*out.z)));
  out.multiplyScalar(rate);
  out.z-=drift;
  return out;
}
