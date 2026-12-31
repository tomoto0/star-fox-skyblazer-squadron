import { machine } from './machining.mjs';

const graphite=0x121c30, steel=0x50657b, trim=0xb5ccd8, brass=0xeeb55c;
const tau=2*Math.PI;

// Elliptical ceramic nose with stepped access joints, a recessed seeker
// band, side vanes and a replaceable pitot. The datum is the forward chine.
export function noseAssembly(length,body,paint,glass){
  return machine('Seeker '+[length,body,paint,glass].join('/'),({skin,cover,pipe})=>{
    const ring=(u,a,b)=>Array.from({length:24},(_,i)=>{
      const t=i*tau/24;
      return [a*Math.sin(t),b*Math.cos(t),-length*u];
    });
    let rim=ring(0,.413,.245);
    cover(rim.slice().reverse(),steel);
    for(const [u,x,y,c] of [
      [.045,.419,.254,trim],[.07,.407,.25,graphite],[.1,.401,.238,paint],
      [.36,.322,.21,body],[.53,.253,.178,body],[.55,.242,.169,steel],
      [.57,.229,.15,graphite],[.635,.194,.146,glass],[.66,.198,.151,graphite],
      [.69,.187,.141,trim],[.82,.116,.103,paint],[.91,.058,.064,paint],
      [.94,.045,.046,graphite],[1,.013,.013,trim]
    ]){
      const next=ring(u,x,y);
      skin(rim,next,c);
      rim=next;
    }
    cover(rim,trim);
    for(const side of [-1,1]){
      pipe(paint,[.367*side,.08,-length*.12],[.266*side,.047,-length*.52],.057,7,.023);
      pipe(steel,[.264*side,-.08,-length*.39],[.347*side,-.11,-length*.57],.032,6,.015);
    }
  });
}

// VEGA's foreplanes hinge on the shoulder bearings. XY is the planform,
// so the fixed transform maps the short trailing tabs towards positive Z.
export function foreplane(paint){
  const blade=machine('Hunter foreplane '+paint,({slab,pipe,box})=>{
    slab(graphite,[[0,-.46],[.46,-.46],[1.97,.3],[1.85,.64],[1.42,.71],[0,.43]],0,.128);
    slab(paint,[[.12,-.42],[.41,-.42],[1.93,.31],[1.81,.58],[1.36,.6],[.11,.31]],0,.154);
    slab(trim,[[.34,-.45],[.49,-.43],[1.95,.28],[1.89,.33]],0,.164);
    slab(steel,[[.42,.42],[1.42,.62],[1.31,.77],[.49,.72]],0,.082);
    for(let j=0;j<3;j++)box(j===2?brass:graphite,.57+j*.128,.057+j*.039,0,.067,.46,.16,-.21);
    box(trim,1.58,.388,0,.088,.45,.17,.32);
    pipe(steel,[0,0,0],[.32,0,0],.136,14,.107);
    pipe(brass,[.23,0,0],[.28,0,0],.14,14);
  });
  blade.rotation.x=Math.PI/2;
  return blade;
}

// NOVA's early warning array, seen from above. The antenna face and
// its counterweight turn as one while the fairing stays on the fuselage.
export function scanner(paint){
  return machine('Escort radar '+paint,({pipe,box,slab})=>{
    pipe(graphite,[0,0,0],[0,.128,0],.34,24,.256);
    pipe(trim,[0,.122,0],[0,.188,0],.221,20,.165);
    slab(steel,[[-1,.08],[-.85,.021],[.85,.021],[1,.08],[.85,.248],[-.85,.248]],0,.31);
    for(const side of [-1,1]){
      box(paint,side*.916,.156,0,.18,.284,.362,side*.3);
      for(let i=0;i<5;i++){
        const x=side*(.09+.158*i);
        box(graphite,x,.162,.164,.135,.146,.05);
        box(i===4?brass:trim,x,.173,.196,.102,.079,.024);
        box(graphite,x,.272,0,.068,.064,.259);
      }
    }
  });
}

// KIT's paired ventral feathers wrap under the wing and taper aft.
// Independent steps along the trailing edge expose the internal spar.
export function splitFin(paint,shadow) {
  return machine('Diving fin '+[paint,shadow].join('/'),({skin,cover,pipe})=>{
    function section(x,y,front,back,w){
      const d=back-front;
      return [[x-w*.25,y,front],[x-w,y,front+.22*d],[x-w*.51,y,back],
        [x+w*.51,y,back],[x+w,y,front+.22*d],[x+w*.25,y,front]];
    }
    let prev=section(0,.07,-.46,.61,.152);
    cover(prev,steel);
    for(const [x,y,f,b,w,c] of [
      [.10,-.24,-.34,.72,.14,graphite],[.31,-.62,-.07,.89,.104,shadow],
      [.43,-.82,.11,.98,.083,paint],[.49,-.91,.22,1.02,.073,trim],
      [.55,-1,.34,1.06,.067,graphite],[.695,-1.24,.69,1.14,.036,paint]
    ]){
      const next=section(x,y,f,b,w);
      skin(prev,next,c);
      prev=next;
    }
    cover(prev,trim);
    pipe(steel,[.05,-.04,.58],[.31,-.64,.93],.061,8,.037);
    pipe(brass,[.31,-.64,.93],[.41,-.81,.984],.041,8,.028);
  });
}
