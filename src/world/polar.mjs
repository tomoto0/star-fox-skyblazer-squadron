import * as THREE from 'three';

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
        vec2 nuclei(vec2 p){
          p.y=mod(p.y,12.);
          return .13+.74*fract(sin(vec2(dot(p,vec2(13.3,71.5)), dot(p,vec2(51.1,17.3))))*4183.34);
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        vec2 q=floe+.06*sin(floe.yx*3.14159265)+.022*cos(floe.xy*12.56637);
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
        diffuseColor.rgb=mix(vec3(.031,.10,.24),vec3(.085,.35,.48),.48*facet+.45*veil);
        diffuseColor.rgb+=vec3(.14,.42,.46)*fade*(line+.24*exp(-edge*12.));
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
  let seed=((index+11)*17713+wave*131)>>>0;
  const unit=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const blue=new THREE.Color(0x122854), aqua=new THREE.Color(0x44bee2);
  const snow=new THREE.Color(0xddfbff), vein=new THREE.Color(0x75fff8);
  const color=new THREE.Color();
  const quad=(a,b,c,d,col,lum)=>{
    const offset=xyz.length/3;
    xyz.push(...a,...b,...c,...d);
    for(let k=0;k<4;k++) rgb.push(col.r*lum,col.g*lum,col.b*lum);
    faces.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  };
  function shard(x,z,r,h,lean) {
    const n=6+Math.floor(unit()*3), spin=unit(), twist=.28*unit();
    const rays=Array.from({length:n},(_,i)=>[i*2*Math.PI/n+spin,.89+unit()*.16,unit()*.11]);
    const ledge=.38+.20*unit(), cap=.71+unit()*.12;
    const profile=[[0,1],[.19,.96],[ledge-.02,.83],[ledge,.85],[ledge+.016,.81],
      [cap-.025,.68],[cap,.72],[cap+.04,.68],[.94,.24],[1,.015]];
    let prev;
    for(const [j,[u,w]] of profile.entries()) {
      const ring=rays.map(([a,scale,crown])=>[
        x+u*lean+Math.cos(a+twist*u)*r*w*scale,
        -4+h*(u-crown*Math.sin(u*Math.PI)),
        z+Math.sin(a+twist*u)*r*w*scale,
      ]);
      if(prev){
        for(let k=0;k<n;k++){
          const next=(k+1)%n;
          color.copy(blue).lerp(aqua,u*u);
          if(j===3 || j===6) color.lerp(vein,.75);
          if(j>=7) color.lerp(snow,j===7?.82:.46);
          quad(prev[k],ring[k],ring[next],prev[next],color,.73+.47*unit());
        }
      }
      prev=ring;
    }
    if(Math.abs(x)-r-Math.abs(lean)>310) return;
    for(let k=0;k<6;k++) {
      const u=(k+.5)/6;
      collider(x+lean*u,u*h-4,z,r*(u<cap ? .93-.32*u : Math.max(.18,(1-u)*2.9)),h/12,13);
    }
  }
  const bank=arena ? 213 : wave===19 ? 131 : 143;
  for(const s of [-1,1]){
    for(let i=0;i<8;i++) {
      const z=-19-i*37-unit()*7;
      const x=s*(bank+unit()*43+18*Math.cos((i+8*index)*.54));
      const r=12+unit()*17;
      const h=(wave===19?86:26)+unit()*(arena?135:93);
      shard(x,z,r,h,s*(unit()-.38)*h*.26);
      shard(x+s*r*.45,z-12,r*.65,h*.61,s*h*.24);
      if (unit()>.4) shard(x+s*r*.3,z+12,r*.41,h*(.4+unit()*.41),s*h*(unit()-.48)*.62);
      shard(x+s*(92+unit()*96),z,44+unit()*32,104+unit()*166,s*(unit()-.5)*65);
      shard(x+s*(335+unit()*140),z,86+unit()*75,110+unit()*245,s*unit()*117);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  if (!ice) {
    ice=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      roughness:.41,metalness:.17,emissive:0x091938});
    ice.userData.shared=true;
    // Embedded glacial layers and irregular refraction through the faces.
    // Object space keeps the veins pinned while the world scrolls.
    ice.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 polarPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npolarPoint=position;');
      shader.fragmentShader='varying vec3 polarPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=polarPoint;
        float u=dot(p.xz,vec2(.7,.38))+.13*p.y;
        float warp=sin(p.y*.13+sin(u*.14))+sin(u*.32+p.y*.17)*.43;
        float v=p.y*.53+warp+.09*u;
        float veins=pow(abs(sin(v)),22.)*.26+pow(abs(sin(v*2.81)),18.)*.12;
        float cracks=pow(abs(sin(u*.38+.75*warp+sin(p.y*.13))),55.);
        float frost=.64+.26*sin(u*.32+warp)+.10*sin(v*3.47);
        float detail=1.-smoothstep(195.,700.,vViewPosition.z);
        diffuseColor.rgb*=.87+.33*frost;
        diffuseColor.rgb+=detail*(vec3(.09,.24,.28)*veins+vec3(.10,.24,.29)*cracks*frost);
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
