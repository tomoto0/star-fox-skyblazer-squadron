import * as T from 'three';

// The shape vocabulary follows the local geology. All samples are in the
// rock's own coordinate frame, including the duplicate vertex at 2*pi.
export const formations={
  sea:['slate','stack','granite','basalt','chalk','gneiss'],
  gorge:['karst','travertine','granite','cuesta','breccia','gneiss'],
  ember:['basalt','dyke','scoria','stack','tuff','breccia'],
  dune:['cuesta','hoodoo','sandstone','travertine','chalk','tuff']
};
export function formation(zone,seed) {
  const province={rift:'ember',jade:'gorge',mesa:'dune'}[zone]||zone;
  const set=formations[province]||formations.sea;
  return set[Math.floor(Math.abs(seed)*3.736)%set.length];
}

// Return the signed radial departure. No per-vertex RNG, including on
// the cylinder cap. Consume exactly the same layout stream on every LOD.
export function weathering(type,seed,a,t) {
  const u=a+seed, s=Math.sin, c=Math.cos;
  const v=t+.036*s(a*2-seed)+.017*s(5*a+seed+t*4);
  const cleft=Math.max(0,1-4.4*Math.abs(s(3*u+.34*s(5*a)+t*.48)));
  const slab=2*(v*5.6+seed-Math.floor(v*5.6+seed)) - 1;
  const strata=.75*s(v*31+seed)+.25*s(v*71+seed);
  const spine=Math.abs(s(4*a+seed+t*.77+.34*c(3*u)));
  const shoulder=.07*s(2*u+.87*t)+.052*c(3*a+seed+t*2);
  let cut=0;
  switch(type) {
    case 'chalk': { // surf notch under a nearly vertical fluted face
      const notch=Math.exp(-((v-.12)**2)*153);
      cut=.12*c(3*u)-.24*notch-.09*cleft+.042*s(12*a+v)+.048*strata;break;
    }
    case 'gneiss': { // folded bands wrap back around the main slab
      const fold=v*16+3.9*s(2*u+v*3)+.63*c(5*a);
      cut=.125*s(fold)+.057*c(fold*2.4)+.119*c(2*a+v*5)-.135*cleft;break;
    }
    case 'tuff': {
      const pits=s(6*a+v*2.2)*c(13*v+u);
      cut=.126*c(2*u-v*3.4)-.19*Math.max(0,pits)**2+.06*strata-.104*v;break;
    }
    case 'breccia': {
      const clasts=c(4*a+v*13)*.63+s(9*a-v*7.6)*.34;
      cut=.153*Math.tanh(3*clasts)-.15*cleft+.047*s(17*a+v*8);break;
    }
    case 'slate': cut=.098*strata-.19*cleft+.063*s(2*u+v*4)-.105*s(v*5);break;
    case 'stack': cut=.12*c(u*2.0)-.14*cleft-.14*s(v*6.1)+.045*strata;break;
    case 'granite': cut=.153*s(2*a+seed+v*4)+.065*s(4*u-8*v)-.16*cleft+.085*s(7*v);break;
    case 'karst': cut=.24*(spine-.58)-.19*cleft+.073*s(4*u)+.15*v;break;
    case 'cuesta': cut=.15*s(2*u)+.094*slab+.087*c(4*v+u)-.065*cleft;break;
    case 'hoodoo': cut=.24*Math.tanh((v-.76)*14)-.089*s(17*v)+.097*strata;break;
    case 'travertine': cut=.066*slab+.085*strata+.097*s(8*v)-.09*cleft;break;
    case 'sandstone': cut=.185*s(2*u+v*4.7)+.089*s(13*v+seed)-.16*cleft;break;
    case 'basalt': cut=.083*Math.sign(c(7*u+.16*v))+.068*c(3*u)-.23*cleft+.09*t;break;
    case 'dyke': cut=.209*c(2*u)-.155*cleft+.086*c(6*u)-.112*v;break;
    case 'scoria': cut=.085*c(6*a-7*v)+.062*s(12*u+15*v)+.09*strata-.23*cleft;break;
  }
  return Math.min(.29,Math.max(-.32,cut+shoulder));
}

// One tile of periodic noise for rock faces, leaves, river spray and lava.
// R fractured planes, G the distance to the boundary between cells,
// B fine broken mineral layers, A grit. A mip chain filters distant flecks.
function makeRelief() {
  const size=256, pixels=new Uint8Array(size*size*4);
  const rand=(x,y,n,k=0)=>{
    let i=((x+n)%n)+((y+n)%n)*n+k*6571;
    i=Math.imul(i^(i>>>16),0x7feb352d);
    i=Math.imul(i^(i>>>15),0x846ca68b);
    return ((i^(i>>>16))>>>0)/4294967296;
  };
  function field(x,y,n) {
    x*=n;y*=n;
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    const f=u*u*(3-2*u),g=v*v*(3-2*v);
    const ab=(1-f)*rand(a,b,n)+f*rand(a+1,b,n);
    const cd=(1-f)*rand(a,b+1,n)+f*rand(a+1,b+1,n);
    return (1-g)*ab+g*cd;
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const id=4*(i+size*j),u=i/size,v=j/size;
    const b=field(u,v,16),c=field(u,v,32),d=field(u,v,64),e=field(u,v,128);
    const x=u*9+.28*b+.13*c+.069*d,y=v*9+.33*field(v,u,16)+.08*e;
    let m=10,l=10;
    for(let yy=Math.floor(y)-1;yy<=Math.floor(y)+1;yy++)
      for(let xx=Math.floor(x)-1;xx<=Math.floor(x)+1;xx++) {
        const dx=xx+.13+.74*rand(xx,yy,9,1)-x,dy=yy+.13+.74*rand(xx,yy,9,2)-y;
        const dist=dx*dx+dy*dy;
        if(dist<m){l=m;m=dist;}else if(dist<l)l=dist;
      }
    pixels[id]=255*(.42*field(u,v,8)+.31*b+.16*c+.08*d+.03*e);
    pixels[id+1]=255*Math.min(1,Math.sqrt(l)-Math.sqrt(m));
    pixels[id+2]=255*(.41*c+.29*d+.18*e+.12*rand(i,j,size));
    pixels[id+3]=255*rand(i,j,size,3);
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipMapLinearFilter;
  texture.name='Mineral grain';
  texture.userData.shared=true;
  texture.needsUpdate=true;
  return texture;
}

export const reliefMap={value:makeRelief()};

// Use the dominant plane pair, in metres. Filtering the fissures by
// projected width keeps them from flickering on rapidly receding faces.
export const mineralGLSL=`
uniform sampler2D mineral;
vec3 bedColour(vec3 albedo,vec3 p,vec3 normal,float wet,float heat,float depth){
  vec3 weights=normal*normal;
  weights/=max(.0001,dot(weights,vec3(1.)));
  vec2 slope=vec2(p.x*.77+p.z*.61,p.y+p.x*.075-p.z*.12);
  vec4 erosion=texture2D(mineral,slope*vec2(.009,.013));
  vec3 s=p+vec3(erosion.b,erosion.r,erosion.a*.22)*1.38;
  vec4 m=texture2D(mineral,s.zy*vec2(.021,.033))*weights.x
        +texture2D(mineral,s.xz*.028)*weights.y
        +texture2D(mineral,s.xy*vec2(.021,.033))*weights.z;
  float age=smoothstep(.28,.69,erosion.r+.29*(m.b-.5));
  float strata=slope.y+.66*erosion.r+1.84*m.r;
  vec4 grit=texture2D(mineral,vec2(slope.x*.058,strata*.21));
  float seam=smoothstep(.008,.08,m.g+.026*(grit.r-.5));
  float lip=smoothstep(.05,.12,m.g)*(1.-smoothstep(.12,.26,m.g));
  float ao=.61+.38*seam+.16*lip;
  float lamina=smoothstep(.20,.84,grit.r+.21*(grit.a-.5));
  // A shallow relief gradient, evaluated on the same continuous bedding as
  // the albedo. Clamp at grazing angles where the footprint spans a ledge.
  vec2 bedUV=vec2(slope.x*.058,strata*.21);
  vec2 delta=vec2(.0024,.0);
  vec4 along=texture2D(mineral,bedUV+delta);
  vec4 up=texture2D(mineral,bedUV+delta.yx);
  vec2 ridges=vec2(grit.r-along.r,grit.r-up.r);
  ridges+=.45*vec2(grit.b-along.b,grit.b-up.b);
  float relief=clamp(dot(vec2(-1.6,2.2),ridges),-.35,.31);
  float fracture=1.-smoothstep(.022,.086,erosion.g+.044*(m.b-.5));
  ao*=1.+relief*(1.-smoothstep(55.,295.,depth))-.29*fracture;
  float wear=(.49+.49*m.r+.32*m.b+.24*lamina+.096*grit.b)*ao;
  vec3 col=albedo*mix(vec3(.81,.85,.91),vec3(1.16,1.075,.95),age)*wear;
  col+=vec3(.077,.062,.045)*smoothstep(.65,.89,m.b)*seam;
  float shore=1.-smoothstep(1.,8.,p.y+2.2*(m.r-.5));
  float moss=smoothstep(.5,.75,.55*erosion.r+.29*m.r+.18*grit.b+.21*normal.y);
  vec3 turf=mix(vec3(.027,.09,.025),vec3(.153,.27,.046),lamina)*(.56+.74*m.r)*ao;
  // Fine deposits sit on the damp side of fissures. Use a second scale
  // for granular lichen, a darker cushion and exposed calcite stringers.
  vec4 crust=texture2D(mineral,vec2(slope.x*.16,strata*.19)+erosion.gb*.31);
  float joint=abs(erosion.g-.06+.069*(crust.r-.5));
  float vein=(1.-smoothstep(.002,.017,joint)) * smoothstep(.31,.72,grit.b);
  col+=vec3(.071,.064,.053)*vein*ao;
  vec3 slate=mix(vec3(.064,.066,.087),vec3(.33,.284,.232),age);
  float rubble=smoothstep(.38,.72,.57*erosion.b+.28*m.r+.27*lamina);
  col=mix(col,slate*wear,heat*(.12+.28*rubble));
  col+=heat*vec3(.29,.041,.002)*exp(-max(p.y,0.)*.104)*(.21+age);
  float colony=smoothstep(.49,.59,crust.r+.23*(crust.b-.4)+.18*(crust.a-.5));
  float fringe=smoothstep(.07,.32,moss)*(1.-smoothstep(.38,.94,moss))*colony;
  turf*=.65+.47*crust.b+.46*colony;
  // A hanging seep follows the fall line. Mineral wash accumulates beneath
  // a horizontal shelf while the split underneath stays dark.
  vec2 channel=vec2(slope.x*.069+erosion.r*.088,p.y*.009);
  vec4 seep=texture2D(mineral,channel+.028*m.rb);
  float trickle=smoothstep(.46,.74,seep.b+.19*seep.r-.08*grit.r);
  float scarp=smoothstep(.12,.78,1.-abs(normal.y));
  float drape=wet*scarp*trickle;
  col*=1.-.31*drape;
  col+=vec3(.055,.061,.058)*smoothstep(.47,.79,seep.r)*lip*scarp;
  float edgeAsh=fract(strata*.134+erosion.r*.39);
  float crustLip=smoothstep(.08,.27,edgeAsh)*(1.-smoothstep(.27,.44,edgeAsh));
  col*=1.-.24*scarp*crustLip*(.45+grit.b);
  float moisture=wet*(1.-shore);
  moss=clamp(moss+.41*drape*colony,0.,1.);
  col=mix(col,mix(vec3(.023,.055,.014),turf,.45+.51*colony),moisture*moss*.79);
  col=mix(col,vec3(.168,.21,.059)*(.57+.87*crust.a)*ao,fringe*moisture*.69);
  // Capillary moisture follows the porous beds up from the water.
  // Reuse the relief map channels for fine lichen and shaded moss lips.
  float rim=smoothstep(.23,.67,normal.y+.19*lamina+.21*(grit.r-.5));
  float gritDetail=1.-smoothstep(87.,325.,depth);
  float sod=moisture*rim*smoothstep(.28,.73,moss+.27*seep.r+.22*colony);
  float undercut=1.-smoothstep(.042,.173,seep.g+.094*(crust.r-.5));
  vec3 matColour=mix(vec3(.024,.058,.029),vec3(.17,.25,.048),colony)*(.43+.66*crust.b);
  col=mix(col,matColour*ao,.61*sod);
  col*=1.-.29*undercut*scarp*moisture*(.31+.69*gritDetail);
  float speck=smoothstep(.58,.88,crust.a+.37*(grit.b-.5));
  float bloom=fringe*gritDetail*speck*(.36+.64*rim);
  col+=vec3(.15,.139,.056)*bloom*moisture;
  float wrack=1.-smoothstep(.16,1.87,abs(p.y-1.8+1.58*(erosion.r-.4)+.77*crust.b));
  col=mix(col,col*vec3(.41,.53,.64)+.025*vec3(.4,.83,1.),shore*wet);
  col+=vec3(.079,.094,.087)*wrack*wet*gritDetail*(.43+.74*speck);
  col*=.94+.09*ao-.078*fracture*gritDetail;
  col+=heat*vec3(.73,.097,.012)*(1.-seam)*smoothstep(.49,.8,erosion.b)*(.38+shore);
  // The downthrown side of a mineral seam exposes a pale lip. Narrow
  // scratches fade into the albedo when their projected width shrinks.
  float edge=1.-smoothstep(.014,.106,abs(m.g-.081-.02*seep.b));
  float ledge=smoothstep(.18,.69,grit.b+.13*crust.a);
  float face=scarp*(1.-smoothstep(81.,335.,depth));
  float mica=smoothstep(.69,.89,grit.r+.15*erosion.b);
  col*=1.+face*(.21*edge*ledge-.17*fracture+.062*lamina);
  col+=face*vec3(.085,.073,.059)*mica*ledge*lip;
  // Thrust faults slice through the original bedding. Use erosion and the
  // local surface gradient already sampled above for the displaced lips.
  float slant=dot(p,vec3(.082,.171,-.097))+.36*erosion.b+.22*grit.b;
  float offset=abs(fract(slant)-.51);
  float plane=1.-smoothstep(.012,.077+.049*crust.a,offset);
  float bank=smoothstep(.36,.79,erosion.a+.21*crust.b)*scarp;
  float fault=bank*gritDetail*plane;
  float pockets=smoothstep(.67,.92,m.a+.21*erosion.a)*fracture;
  col*=1.-.32*fault-.21*pockets*face;
  col+=vec3(.109,.091,.079)*fault*(.23+lamina)*step(.51,fract(slant));
  // Small pools caught in the rock and a cold, glancing reflection on
  // rain-streaked walls. Keep dry scree and magma free of this sheen.
  float streak=smoothstep(.43,.86,seep.b+.21*trickle)*drape;
  float glaze=wet*gritDetail*(.58*streak+.37*shore)*max(0.,.44+relief);
  col+=vec3(.08,.136,.17)*glaze*(1.-.69*moss);
  return mix(albedo,col,1.-smoothstep(180.,720.,depth));
}`;

export function stoneFinish(shader,wet,hot) {
  shader.uniforms.mineral=reliefMap;
  shader.uniforms.wetCliff={value:wet};
  shader.uniforms.hotCliff={value:hot};
  shader.vertexShader='varying vec3 wallP,wallN;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n wallP=position;wallN=normal;');
  shader.fragmentShader=mineralGLSL+'\nvarying vec3 wallP,wallN;uniform float wetCliff,hotCliff;\n'+
    shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 cliffN=wallN*inversesqrt(max(.0001,dot(wallN,wallN)));
      diffuseColor.rgb=bedColour(diffuseColor.rgb,wallP,cliffN,wetCliff,hotCliff,gl_FragCoord.z/gl_FragCoord.w);
    `);
}
