import * as THREE from 'three';
import { deposit } from './landforms.mjs';
import { reliefMap } from './bedrock.mjs';
import { scatter } from './ecology.mjs';
import { skyNoise } from './skyMeshes.mjs';

// The ice sheet follows the scrolling chunks. Use a periodic field in Z so
// the pressure ridges line up across the join even when a section recycles.
let sheet, ice;
export function polarFloor() {
  if (!sheet) {
    const plane = new THREE.PlaneGeometry(1800,300).rotateX(-Math.PI/2);
    plane.userData.shared = true;
    const mat = new THREE.MeshStandardMaterial({
      color:0xffffff, metalness:.30, roughness:.37, emissive:0x05172e,
    });
    mat.userData.shared = true;
    mat.onBeforeCompile = shader => {
      shader.vertexShader='varying vec2 floe;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloe=position.xz/25.;');
      shader.fragmentShader=`
        varying vec2 floe;
        ${skyNoise}
        // Integer octave periods meet at both ends of each 300-unit tile.
        float frostField(vec2 point, float scale) {
          vec2 q=point*scale,a=floor(q),f=fract(q);
          f=f*f*(3.-2.*f);
          float period=12.*scale;
          vec2 lo=vec2(a.x,mod(a.y,period));
          vec2 hi=vec2(a.x,mod(a.y+1.,period));
          return mix(mix(hash21(lo),hash21(lo+vec2(1,0)),f.x),
                     mix(hash21(hi),hash21(hi+vec2(1,0)),f.x),f.y);
        }
        vec2 nuclei(vec2 p){
          p.y=mod(p.y,12.);
          return .13+.74*fract(sin(vec2(dot(p,vec2(13.3,71.5)), dot(p,vec2(51.1,17.3))))*4183.34);
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        float drift=.63*frostField(floe,.5)+.37*frostField(floe,2.);
        float dust=.54*frostField(floe+.67*drift,3.)+.46*frostField(floe,6.);
        float pressure=frostField(floe+.19*dust,13.);
        float scrub=frostField(floe+vec2(.14*pressure,.047*drift),28.);
        float grain=frostField(floe+.034*scrub,70.);
        vec2 q=floe+vec2(drift,dust)*vec2(.38,.26)+.026*pressure+.013*scrub;
        vec2 local=fract(q);
        vec2 dist=vec2(5.);
        float facet=0.;
        for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
          vec2 cell=vec2(float(i),float(j));
          vec2 center=nuclei(cell+floor(q));
          vec2 d=cell+center-local;
          float d2=dot(d,d);
          if(d2<dist.x) { dist.y=dist.x;dist.x=d2;facet=center.x; }
          else dist.y=min(dist.y,d2);
        }
        float edge=dist.y-dist.x;
        float fade=1.-smoothstep(85.,340.,vViewPosition.z);
        float line=1.-smoothstep(.004,.02+min(.03,fwidth(edge)),edge);
        float veil=.5+.5*sin(q.x*3.+sin(q.y*1.5707963)+q.y*3.141593);
        vec3 layer=mix(vec3(.008,.052,.133),vec3(.031,.36,.48),.29*facet+.16*veil+.74*drift);
        float pack=smoothstep(.55,.73,.53*drift+.33*dust+.16*pressure+.13*(scrub-.5)+.054*(grain-.5));
        float scales=1.-smoothstep(.018,.10,edge);
        layer+=vec3(.05,.21,.28)*scales*scrub;
        layer*=1.-.73*exp(-edge*12.);
        layer+=vec3(.12,.35,.42)*line*smoothstep(.24,.51,dust);
        diffuseColor.rgb=mix(layer,vec3(.58,.81,.93),pack*.84)*(.87+fade*(.29*(pressure-.15)+.16*(grain-.5)));
        diffuseColor.rgb+=vec3(.041,.13,.18)*pow(1.-abs(normalize(vViewPosition).y),4.);
      `);
    };
    sheet = new THREE.Mesh(plane,mat);
    sheet.position.set(0,-.55,-150);
    sheet.name='Aurora • pressure ice';
  }
  return sheet.clone();
}

// Irregular crystal columns with a cant, fractured tips, exposed blue bands
// and a snow cornice. Batch the full bank into one draw. Cylinder centres
// follow the leaning spine, including the narrow top of each foreground shard.
export function iceBank(index,wave,arena,collider) {
  const xyz=[], rgb=[], faces=[];
  const details=[];
  const bankMesh={xyz,rgb,index:details};
  const seed=((index+11)*17713+wave*131)>>>0;
  const unit=scatter(seed);
  const blue=new THREE.Color(0x122854), aqua=new THREE.Color(0x44bee2);
  const snow=new THREE.Color(0xddfbff), vein=new THREE.Color(0x75fff8);
  const color=new THREE.Color();
  const quad=(a,b,c,d,col,lum)=>{
    const offset=xyz.length/3;
    xyz.push(...a,...b,...c,...d);
    for(let k=0;k<4;k++) rgb.push(col.r*lum,col.g*lum,col.b*lum);
    faces.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  };
  const facet=scatter((index+161)*923+wave*9533);
  // Broad, wind-scoured tables in the foreland, serrated ridges farther up.
  // A separate stream means changing an ice face cannot move its neighbour.
  const profiles=[
    [.80,.91,.85,.77,.69], [.93,.84,.74,.66,.52], [.97,.94,.98,.92,.88],
    [.89,.77,.68,.52,.40], [.84,.69,.58,.41,.23],
  ];
  function serac(x,z,r,h,lean,far=false) {
    const floe=h<21;
    const spin=facet()*Math.PI, rays=floe?7:far?9:14;
    const layout=profiles[wave-17]??profiles[0];
    const broken=floe && far && Math.sin(11*spin+x)>.03;
    const seam=far?.17:.145;
    const buttress=facet()*.12, tilt=facet()*.09;
    const spire=far && !floe && facet()<.57;
    const levels=[0,.12,.25,.39,.48,.51,.66,.79,.87,.925,.958,.98,1];
    const radial=[1,.95,.93,layout[0],layout[1],layout[1]+.028,layout[2],layout[2]-.03,
      layout[3],layout[3]+.025,layout[4]+buttress,layout[4]+.032,layout[4]*.86];
    const safe=arena?157:79;
    const sign=Math.sign(x);
    const spine=(u,w)=>sign*Math.max(safe+r*w,Math.abs(x)+u*lean*sign);
    const dirs=Array.from({length:rays},(_,i)=>{
      const a=i*2*Math.PI/rays+spin;
      return [Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.73,
        Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.73,.86+facet()*.13,facet()];
    });
    // Recess the ice along a fault line shared by every level. The two
    // lips meet the old face at the same endpoints, including the snow.
    const incision=(ring,k,t,level)=>{
      const a=ring[k],b=ring[(k+1)%rays];
      const u=levels[level];
      const along=.43+.13*Math.sin(k*3+spin+u*5)+.07*Math.sin(spin*7+u*13);
      const l=t===0?.036:t===1?.11:-.10;
      const v=along+l;
      const groove=t===0?.15+.14*Math.sin(u*2.84+spin)**2:t===1?.035:.009;
      const depth=groove*(.26+.74*Math.sin(u*2.46))*(u===1?0:1);
      const px=a[0]+(b[0]-a[0])*v,pz=a[2]+(b[2]-a[2])*v;
      return [px+(x-px)*depth,a[1]+(b[1]-a[1])*v,pz+(z-pz)*depth];
    };
    let prev, lastWidth=1, lastHeight=0;
    const cuts=floe?[0,7,10,12]:far?[0,2,4,6,8,10,12]:[0,1,2,3,4,5,6,7,8,9,10,11,12];
    for(const j of cuts) {
      const u=levels[j];
      const width=radial[j]*(spire ? 1-.82*u**3:1), cx=spine(u,width);
      const ring=dirs.map(([dx,dz,w,notch],k)=>{
        // Intersecting vertical joints open toward the crown. Keep the
        // teeth recessed inside the measured radius and the safe channel.
        const cleft=Math.max(0,Math.cos((k+spin)*2.53+u*1.35))**4;
        const cut=1-(k%4===1?.12:0)*Math.sin(u*Math.PI)
          -(floe?.04:.15)*cleft*(.28+.72*u);
        const d=r*width*w*cut*(.966+.034*facet());
        const dip=tilt*(.48+.51*dx)+.07*notch+(floe?.066:seam)*cleft*u
          +.076*Math.cos(3*spin+dx*3.9-dz)*u*u;
        return [cx+dx*d,-4+h*(u-dip*u**3+.015*Math.sin(u*7+spin+dz)*Math.sin(u*Math.PI)),z+dz*d*.98];
      });
      if(prev){
        for(let k=0;k<rays;k++){
          const next=(k+1)%rays;
          color.copy(blue).lerp(aqua,.18+.75*u);
          if(j===5) color.lerp(vein,.27);
          if(j>=9) color.lerp(snow,[.19,.42,.75,.98][j-9]*(.77+.23*Math.cos(k*1.43+spin)));
          const shade=(.82+.13*Math.sin(k+spin)+.17*facet())*(k%4===1?.69:1);
          if(broken)continue;
          if(!far && !floe && (k+Math.floor(spin*4))%3===0){
            let lo=prev[k],hi=ring[k];
            for(let f=-1;f<=1;f++){
              const lower=incision(prev,k,f,j-1),upper=incision(ring,k,f,j);
              quad(lo,hi,upper,lower,color,shade*(f===0?.44:f===1?.69:1.16));
              lo=lower;hi=upper;
            }
            quad(lo,hi,ring[next],prev[next],color,shade*1.07);
          }else quad(prev[k],ring[k],ring[next],prev[next],color,shade);
        }
        if(j===levels.length-1 && !broken){
          const cap=[cx,-4+h*(1-tilt*.43),z];
          for(let k=0;k<rays;k++){
            const m=xyz.length/3;
            xyz.push(...ring[k],...cap,...ring[(k+1)%rays]);
            for(let l=0;l<3;l++)rgb.push(snow.r*.93,snow.g*.96,snow.b);
            faces.push(m,m+1,m+2);
          }
        }
      }
      if(j===0 || (floe ? j===12 : far ? j%4===0 : j%2===0)) {
        const lo=lastHeight, middle=(lo+u)*.5;
        const radius=(lastWidth+width)*.465;
        const height=v=>h*(v-(tilt*.48+.017)*v**3);
        if(j && height(lo)<137 && Math.abs(x)-r-Math.abs(lean)<251) {
          collider(spine(middle,radius),(height(lo)+height(u))*.5-4,z,r*radius,(height(u)-height(lo))*.5,13);
        }
        lastHeight=u;
        lastWidth=width;
      }
      prev=ring;
    }
    // Keep the bases buried in the calving front. A separate placement
    // rule leaves the seeded bank layout and every collider untouched.
    const size=r*layout[4];
    if(!far && !floe && h>49 && Math.cos(spin*7)<.26){
      const centre=spine(1,layout[4]*.86);
      const lift=Math.min(12,h*.111);
      deposit(bankMesh,Math.sin(spin*5)>.48?'Fins':'Seracs','ice',
        centre,h*(.863-tilt*.49)-4,z,size*.89,lift,size*.62,spin);
    }
    if(far && !spire && !floe && h>116 && Math.cos(spin*7.4)<-.13){
      const centre=spine(1,layout[4]*.86);
      // Distant pinnacles can break the skyline above the cockpit ceiling.
      const rise=Math.min(56,h*(.16+.085*Math.cos(spin*2)));
      deposit({xyz,rgb,index:faces},'Seracs','ice',centre,h*(.865-tilt*.4),z,
        size*1.13,rise,size*.93,spin*.57);
    }
    if(broken){
      const fins=Math.cos(spin*6.3)>.61;
      deposit({xyz,rgb,index:faces},fins?'Fins':'Growlers','ice',x,-.48,z,
        (fins?.77:1.02)*r,(h-3.8)*(fins?.78:1.11),r*.91,spin);
    }
  }
  const bank=arena ? 213 : wave===19 ? 131 : 143;
  for(const s of [-1,1]){
    for(let i=0;i<8;i++) {
      const z=-19-i*37-unit()*7;
      const x=s*(bank+unit()*43+18*Math.cos((i+8*index)*.54));
      const r=16+unit()*17;
      const h=(wave===19?86:24)+unit()*(arena?107:79);
      serac(x,z,r,h,s*(unit()-.38)*h*.19);
      serac(x+s*r*.47,z-15,r*.7,h*(.39+unit()*.31),s*h*.15);
      // Narrow fractures at the toe lead to small ice rafts, outside the course.
      for(let k=0;k<3;k++){
        const offset=(arena?174:92)+unit()*27;
        serac(s*offset,z+k*11,3+unit()*9,5+unit()**3*15,s*1.5,true);
      }
      serac(x+s*(92+unit()*96),z,49+unit()*39,91+unit()*139,s*(unit()-.5)*54,true);
      serac(x+s*(335+unit()*140),z,86+unit()*75,123+unit()*211,s*unit()*117,true);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  // Ice rafts and close calving fins recede first. The underlying
  // channel and all far skyline silhouettes are always drawn.
  geo.userData.distant=faces.length;
  geo.setIndex(faces.concat(details));
  geo.computeVertexNormals();
  if (!ice) {
    ice=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      roughness:.33,metalness:.06,emissive:0x05102a});
    ice.userData.shared=true;
    // Embedded glacial layers and irregular refraction through the faces.
    // Object space keeps the veins pinned while the world scrolls.
    ice.onBeforeCompile=shader=>{
      shader.uniforms.iceGrain=reliefMap;
      shader.vertexShader='varying vec3 polarPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npolarPoint=position;');
      shader.fragmentShader=skyNoise+'uniform sampler2D iceGrain; varying vec3 polarPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=polarPoint;
        vec2 face=vec2(.52*p.x+.867*p.z,.31*p.x+.976*p.y);
        vec2 crossFace=vec2(.84*p.x-.54*p.z,p.y+.39*p.z);
        // Blend two different projections so a face parallel to the
        // direction of compression never becomes a vertical streak.
        vec4 grains=texture2D(iceGrain,face*.097+vec2(.012,.02)*p.xz);
        vec4 inclusions=texture2D(iceGrain,crossFace*vec2(.213,.067)+.21*grains.rb);
        float breakUp=noise2(crossFace*vec2(.42,.11));
        float warp=.52*cloudField(face*vec2(.081,.054))+.29*breakUp+.19*inclusions.a;
        float glint=noise2(face*vec2(.53,.23)+warp*1.46);
        float powder=.37*noise2(face*1.37+warp)+.33*grains.b+.3*inclusions.r;
        float v=p.y*.35+.046*face.x+1.72*warp+.26*glint;
        float veins=pow(abs(sin(v)),17.)*(.07+.19*glint);
        float joint=face.x*.72+face.y*.12+1.77*warp+.16*powder;
        float seam=abs(fract(joint*.24)-.5);
        float crack=(1.-smoothstep(.002,.021+fwidth(seam)*.45,seam))*smoothstep(.34,.74,breakUp);
        float snowDust=smoothstep(.54,.84,.47*warp+.38*glint+.31*powder);
        float detail=1.-smoothstep(195.,700.,vViewPosition.z);
        float edge=1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
        float melt=smoothstep(.1,.76,.5*breakUp+.37*warp+.13*grains.g);
        float cold=max(0.,1.-vColor.r*1.56);
        float vein=abs(fract(.087*crossFace.x+.025*p.y+.26*warp+.034*powder)-.5);
        float seamIce=(1.-smoothstep(.003,.015+fwidth(vein),vein))*detail
                     * smoothstep(.42,.75,.6*glint+.4*inclusions.b);
        diffuseColor.rgb*=.56+.48*warp+.23*powder+.16*glint-.39*crack*detail;
        diffuseColor.rgb*=mix(vec3(.58,.77,.97),vec3(1.0,1.09,1.01),melt);
        diffuseColor.rgb+=vec3(.047,.154,.162)*melt*cold*detail*(.21+grains.b+.37*inclusions.g);
        diffuseColor.rgb+=vec3(.18,.29,.32)*seamIce*(.32+grains.a)*cold;
        float firn=smoothstep(.18,.65,vColor.r+.13*(grains.b-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.91,1.)*(.74+.35*powder),.67*firn);
        diffuseColor.rgb*=.73+.27*smoothstep(0.,7.,p.y+2.*glint);
        diffuseColor.rgb+=vec3(.15,.21,.24)*snowDust*detail*(.23+.52*glint);
        diffuseColor.rgb+=detail*vec3(.067,.27,.34)*veins;
        diffuseColor.rgb+=vec3(.021,.12,.17)*pow(edge,3.)*(.61+glint);
      `);
    };
  }
  const mesh=new THREE.Mesh(geo,ice);
  mesh.name='Aurora • broken seracs';
  return mesh;
}

// Fine relief stays on the solid side of the exact collision contour.
// The open gorge has no roof. The vault has blue laminae, the locks
// have gold split actuators, the chimney has rising cyan power rails.
export function polarGallery(course,p,body,lights,contour) {
  const aqua=new THREE.Color(0x54efe9), violet=new THREE.Color(0xb59aff);
  const gold=new THREE.Color(0xffb455), deep=new THREE.Color(0x1d4367);
  const snow=new THREE.Color(0xc8faff);
  const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  if (p.open) {
    for(let j=1;j<=p.n;j++) for(const sign of [-1,1]) {
      const a=p.frames[j-1],b=p.frames[j];
      const at=(f,u,d)=>[f.x+sign*(f.w-.37), f.floor+(f.rim-f.floor)*u+d,-f.s];
      for(let i=0;i<7;i++) {
        const u=.03+i*.139+.026*Math.sin(j*.21+i);
        const v=.03+i*.139+.026*Math.sin((j+1)*.21+i);
        const t=i===0?1.2:.48;
        const target=i===0 ? lights:body;
        target.quad(at(a,u,0),at(a,u,t),at(b,v,t),at(b,v,0),i===0?aqua:snow,.9);
      }
    }
    return;
  }
  const tint=course.wave===18 ? violet : course.wave===20 ? gold : aqua;
  let before;
  for (const [j,f] of p.frames.entries()) {
    const edge=contour(f,-.34);
    if(before) for(let k=0;k<8;k++){
      const next=(k+1)%8;
      const rail=(u,v,width,col,buffer)=>{
        buffer.quad(lerp(before[k],before[next],u),lerp(before[k],before[next],u+width),
          lerp(edge[k],edge[next],v+width),lerp(edge[k],edge[next],v),col);
      };
      if (course.wave===19) {
        for(let i=0;i<3;i++) {
          const vein=t=>.1+i*.295+.061*Math.sin(t*.23+i*9+k)+.013*Math.cos(t*1.3+i);
          rail(vein(j-1),vein(j),.022,i===1?aqua:snow,i===1?lights:body);
        }
      } else if(k%2 || course.wave===21) {
        rail(.34,.34,.29,deep,body);
        rail(.36,.36,.04,tint,lights);
        if(j%5!==0) rail(.54,.54,.065,snow,lights);
      }
    }
    if(j===0 || j===p.n) {
      const front=contour(f,.16,j===0?.43:-.43);
      const back=contour(f,f.edge*.86,j===0?.43:-.43);
      for(let k=0;k<8;k++) {
        const n=(k+1)%8, count=k%2?5:14;
        for(let i=0;i<count;i++) {
          const span=(u,v)=>lerp(lerp(front[k],front[n],u/count),lerp(back[k],back[n],u/count),v);
          body.quad(span(i,.22),span(i+.85,.22),span(i+.7,.94),span(i-.05,.94),i%3?deep:snow);
          lights.quad(span(i,.04),span(i+.81,.04),span(i+.81,.18),span(i,.18),tint,1.45);
        }
      }
    }
    before=edge;
  }
}
