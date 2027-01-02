// Local to the reactor, +Z towards the pilot. Each row is a centre and a
// half-span in 3D. `fire` is the opening stroke, `run` follows the attack
// itself and `cool` only advances once the real counterattack window opens.
const {PI, sin, cos, abs} = Math;
const tau = 2*PI;

export const crests = {
  // Tempest Ray: overlapping wave crests roll down both wings. The leading
  // edge hooks back over the spray, then the whole fan falls away.
  3(f) {
    const {n, charge, fire, run, cool, clock} = f;
    for (let side=-1; side<=1; side+=2) for (let k=0; k<(f.lite?3:4); k++) {
      const span=43+6*charge+12*fire-4*k;
      const lift=13+10*charge+8*fire-9*cool;
      for (let i=0; i<=n; i++) {
        const t=i/n, crest=sin(PI*t), curl=t**4;
        const roll=sin(6*t-3*clock+.68*k-4*run);
        const x=12+span*t+12*crest-12*curl+cool*(9+3*k);
        const y=lift*t*t+(10+5*roll-9*k)*crest+9*curl-19*cool*t;
        const z=2+6*k+crest*(7+11*fire)-curl*(7+6*charge);
        const w=(5.8-.48*k)*crest;
        f.row(t,side*x,y,z,-side*w*t,w*(1-1.35*t*t),-w,.98-.11*k);
      }
    }
  },

  // Cascade Warden: sluice leaves pack together, then step down in opposite
  // pairs. The spill turns through a right angle out of the dam face.
  6(f) {
    const {n, charge, fire, run, cool} = f;
    for (let side=-1; side<=1; side+=2) for (let k=0; k<(f.lite?3:4); k++) {
      const gate=sin(4*run+side*.7+k*.65);
      const drop=fire*(16+7*gate)+cool*(8+5*k);
      const x=16+7*k+11*(1-charge)+6*cool;
      for (let i=0; i<=n; i++) {
        const t=i/n, lip=Math.max(0,2.5*t-1.5), crown=Math.max(0,1-6*t);
        const y=25+12*charge+4*k-(53+drop)*t+lip**3*(13+7*fire);
        const z=6+1.6*k+lip*lip*(14+13*fire)-8*crown*crown;
        const w=3.6*(1-.15*lip);
        f.row(t,side*(x+lip*lip*(12+11*fire)),y,z,side*w*(1-lip),w*(.25+1.4*lip),w*(.6-lip),1-.09*k);
      }
    }
  },

  // Ember Serpent: hinged upper and lower fangs. The bite drives the tips
  // forward, then the teeth curl back up into tongues of rising slag.
  9(f) {
    const {n, charge, fire, run, cool, clock} = f;
    for (let jaw=-1; jaw<=1; jaw+=2) for (let side=-1; side<=1; side+=2) {
      for (let k=0; k<(f.lite?2:3); k++) for (let i=0; i<=n; i++) {
        const t=i/n, arc=sin(PI*t), bend=sin(t*7-clock*4+k+side*run*4);
        const x=11+9*k+(6+2*k)*arc+t*(-4-4*fire+8*cool)+cool*5*bend;
        const y=jaw*((19+13*charge-3*k)*(1-t)+t*(11+3*k-8*fire))+cool*(18*t+3*k);
        const z=3+3*k+arc*6+(8*charge+14*fire)*t*(1-cool);
        const w=(1-t)*(5+3*arc);
        f.row(t,side*x,y,z,side*w,jaw*w*(.9-2*t),w*bend,1-.12*k);
      }
    }
  },

  // Dread Sovereign: rail accelerator shoes compress along the barrel.
  // Each bank kicks out in turn, ejecting open, squared-off braces.
  12(f) {
    const {n, charge, fire, run, cool} = f;
    for (let side=-1; side<=1; side+=2) for (let k=0; k<(f.lite?3:4); k++) {
      const kick=fire*(.5+.5*cos(6*run-1.4*k+side*1.4));
      const x=14+10*k+12*(1-charge)+9*kick+cool*(8+3*k);
      const y=13+charge*5+fire*7-1.4*k;
      for (let i=0; i<=n; i++) {
        const t=i/n, a=2*t-1, bevel=Math.min(1,1.5*(1-abs(a)));
        const z=4+5*k*(1-.7*charge)+15*kick+bevel*7-8*cool;
        f.row(t,side*(x+13*bevel),a*y+cool*side*(k-2)*4,z,side*2.9,a*3.3,3,1-.09*k);
      }
    }
  }
};

// The browser trial drops the following choreography with the late bosses.
fullGame: Object.assign(crests, {
  // Matriarch: alternating long and short crystal petals turn inside out,
  // revealing the second whorl before their tips break away and droop.
  14(f) {
    const {n, charge, fire, run, cool} = f;
    for (let k=0; k<8; k++) {
      const odd=k%2, spread=fire*(1-.22*odd)+.15*sin(5*run+k);
      for (let i=0; i<=n; i++) {
        const t=i/n, vein=sin(t*PI);
        const a=k*PI/4+.24*charge+.36*run+t*(.56-.43*fire)+cool*odd*.46;
        const r=13+t*(29-6*charge+23*spread-5*odd)+12*cool;
        const z=3+7*odd+vein*8+t*(15+15*charge-29*spread)-cool*8;
        const w=vein*(5+3*spread);
        f.row(t,r*cos(a),r*sin(a)-cool*t*(9+odd*6),z,-sin(a)*w,cos(a)*w,w*(1-2*t),1-.16*odd);
      }
    }
  },

  // Rift Harbinger: three arms screw down into a deep throat. The winding
  // reverses and the tips unwind from the centre as gravity releases.
  16(f) {
    const {n, charge, fire, run, cool, clock} = f;
    for (let k=0; k<(f.lite?3:6); k++) for (let i=0; i<=n; i++) {
      const t=i/n, echo=k>=3, r=13+36*t+9*fire*t+cool*13;
      const a=k*tau/3+clock+charge*2.2+t*(3.5+1.9*charge-2*fire-3*cool)-run*4+(echo?.32:0);
      const z=2+25*t*(1-cool)+6*sin(a+run*4)+(echo?-5:0);
      const w=sin(PI*t)*(echo?1.55:5);
      f.row(t,r*cos(a),r*sin(a),z,w*cos(a),w*sin(a),-2*w,echo?.47:1);
    }
  },

  // Nightjar: two long cutting edges pivot past one another at different
  // depths. The inner bevel lags the cut and peels off on recovery.
  18(f) {
    const {n, charge, fire, run, cool} = f;
    for (let side=-1; side<=1; side+=2) for (let jaw=-1; jaw<=1; jaw+=2) {
      for (let k=0; k<(f.lite?1:2); k++) {
        const a=jaw*(.34+.54*charge-1.34*fire-.33*sin(PI*run)-.18*k-.75*cool);
        for (let i=0; i<=n; i++) {
          const t=i/n, x=10+t*(36+14*fire-6*k-18*cool);
          const y=jaw*(8*t*t+cool*(9+11*k));
          const z=9+jaw*6+fire*t*10+3*k-6*t*t;
          const w=(1-t*t)*(k?1.8:5);
          f.row(t,side*(x*cos(a)-y*sin(a)),x*sin(a)+y*cos(a),z,-side*w*sin(a),w*cos(a),w,k?.55:1);
        }
      }
    }
  },

  // Corona Engine: looping solar prominences with both feet on the sun.
  // Release throws alternate loops out of plane; the arcs rain back down.
  21(f) {
    const {n, charge, fire, run, cool, clock} = f;
    for (let k=0; k<6; k++) {
      const a=k*tau/6+.3*charge-.21*run;
      const rise=14+9*charge+fire*(10+6*sin(5*run+2*k))-16*cool;
      for (let i=0; i<=n; i++) {
        const t=i/n, arc=sin(t*PI), curl=sin(t*tau);
        const r=17+arc*(rise+3*cos(t*10-clock*4+k));
        const b=a+.13*(2*t-1)-.27*curl+arc*.24;
        const z=5+17*arc+curl*(7+5*fire)-12*cool;
        const w=1.9+2.8*arc, normal=b+PI*(t-.5);
        f.row(t,r*cos(b),r*sin(b),z,w*cos(normal),w*sin(normal),-w,1);
      }
      if (!f.lite) for (let i=0; i<=n; i++) {
        const t=i/n, r=17+t*(14+charge*6+fire*17)+cool*10;
        const b=a+PI/6+.09*sin(6*t-3*clock+k), w=3.5*(1-t);
        f.row(t,r*cos(b),r*sin(b),4+14*t,-w*sin(b),w*cos(b),w,.81);
      }
    }
  },

  // Zenith Ark: inclined eclipse crescents turn against each other around
  // an empty pupil. Four cardinal spires extend, then separate into orbit.
  26(f) {
    const {n, charge, fire, run, cool} = f;
    for (let k=0; k<4; k++) {
      const side=k%2?1:-1, tier=k<2?1:-1;
      const tilt=tier*(.79-.54*charge+.43*run+.46*cool);
      for (let i=0; i<=n; i++) {
        const t=i/n, a=(t-.5)*2.89+tier*(.37*charge-.45*run);
        const r=36+5*tier-10*charge+9*fire+cool*12;
        const x=side*r*cos(a), y=side*r*sin(a)*(.72+.23*charge);
        const z=10+tier*side*14*sin(a)+5*fire;
        const w=sin(t*PI)*(4.3+fire);
        f.row(t,x*cos(tilt)-y*sin(tilt),x*sin(tilt)+y*cos(tilt),z,w*cos(a+tilt),w*sin(a+tilt),-w,.84);
      }
      const a=k*PI/2+cool*.65;
      for (let i=0; i<=n; i++) {
        const t=i/n, r=15+t*(12+7*charge+22*fire-15*cool)+14*cool;
        const z=4+18*(1-t)*fire+9*t*charge;
        const w=(1-abs(2*t-1))**2*6;
        f.row(t,r*cos(a),r*sin(a),z,-w*sin(a),w*cos(a),w,1);
      }
    }
  }
});
