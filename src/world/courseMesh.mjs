import { stoneFinish, reliefMap } from './bedrock.mjs';
import * as THREE from 'three';
import { machineGallery, geology, flowMaterial, finalGallery } from './passageDetail.mjs';
import { bulkheads, outcrops } from './inlays.mjs';
import { polarGallery } from './polar.mjs';
import { revetment, sill, thresholds } from './portals.mjs';
import { portalRelief } from './portalWorks.mjs';
import { bevel, bluffWidth } from './course.mjs';

// Build each surface in a single buffer. Only the moving lock assemblies and
// the individual checkpoint lights need separate transforms at runtime.
class Surface {
  constructor() { this.xyz=[]; this.rgb=[]; this.uv=[]; this.index=[]; }
  quad(a,b,c,d,color,dim=1,plane=0) {
    const first=this.xyz.length/3;
    for (const v of [a,b,c,d]) {
      this.xyz.push(v[0],v[1],v[2]);
      this.rgb.push(color.r*dim,color.g*dim,color.b*dim);
      if(this.breakers)this.uv.push(0,0);
      else this.uv.push((plane===1?v[2]:v[0])/58,(plane===2?v[2]:v[1])/58);
    }
    this.index.push(first,first+1,first+2,first,first+2,first+3);
  }
  // The untextured flow mesh uses UVs for flight time down the fall and
  // layer (1 curtain, 2 spray ribbons). Reserve zero for rockshelf foam.
  curtain(a,b,c,d,color,dim,start,end,layer) {
    const at=this.uv.length;
    this.quad(a,b,c,d,color,dim);
    for(let k=0;k<4;k++){
      this.uv[at+k*2]=k<2?start:end;
      this.uv[at+k*2+1]=layer;
    }
  }
  shoreline(a,b,c,d,color) {
    const base=this.xyz.length/3;
    this.quad(a,b,c,d,color,.96,2);
    this.breakers.push(base);
  }
  attach(group,material,name) {
    if (!this.xyz.length) return;
    const g=new THREE.BufferGeometry();
    for (const [key,data,n] of [['position',this.xyz,3],['color',this.rgb,3],['uv',this.uv,2]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
    if (this.breakers) {
      const swell=new Float32Array(this.xyz.length/3);
      // -1 = free-falling water. Positive values progress from cliff to river.
      swell.fill(-1);
      for (const first of this.breakers) swell.set([0,0,1,1],first);
      g.setAttribute('swell',new THREE.BufferAttribute(swell,1));
    }
    g.setIndex(this.index);
    g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);
    m.name=name;
    group.add(m);
    return m;
  }
}

const steel=new THREE.Color(0x7995ad), dark=new THREE.Color(0x223448);
const ice=new THREE.Color(0x8cfff4), amber=new THREE.Color(0xffa037);
const brass=new THREE.Color(0xe48b38), panel=new THREE.Color(0x435876);
const mint=new THREE.Color(0x39fddd), white=new THREE.Color(0xf2ffff);
const point=(a,b,k)=>a.map((u,i)=>u+(b[i]-u)*k);

// Hide only the section between the chase camera and the tail. A bend or
// a lintel behind the pilot should never fill the viewport for half a second.
function cutaway(mat,clock,rock=false) {
  mat.userData.shared=false;
  mat.side=THREE.DoubleSide;
  mat.customProgramCacheKey=()=>clock?'passage-lights':rock?'passage-mineral':'passage-shell';
  mat.onBeforeCompile = shader => {
    shader.vertexShader='varying float guideDepth,railZ;\n'+shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\n guideDepth=-mvPosition.z; railZ=(modelMatrix*vec4(transformed,1.)).z;');
    shader.fragmentShader='varying float guideDepth,railZ;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(railZ> -19. || guideDepth<20.) discard;');
    if(rock)stoneFinish(shader,mat.userData.wet??0,mat.userData.hot??0);
    if(!rock && !clock) {
      // Abrasion, oil staining and brushed grain are locked to the loft.
      shader.uniforms.patina=reliefMap;
      shader.vertexShader='varying vec2 panelUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n panelUV=uv;');
      shader.fragmentShader='uniform sampler2D patina; varying vec2 panelUV;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`#include <color_fragment>
          vec4 oxide=texture2D(patina,panelUV*1.28);
          vec4 grooves=texture2D(patina,panelUV*vec2(2.3,19.1));
          float worn=smoothstep(.47,.72,oxide.r+.24*(grooves.b-.5));
          float streak=smoothstep(.21,.84,grooves.r+.21*grooves.a);
          diffuseColor.rgb*=.71+.38*streak+.18*oxide.b;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.086,.042),worn*.26);
          diffuseColor.rgb+=vec3(.14,.18,.2)*pow(grooves.b,5.);
          // Recessed access plates. Filter the bevel and fasteners by
          // their screen footprint so distant door frames do not shimmer.
          vec2 cell=panelUV*vec2(6.,11.);
          vec2 edge=.5-abs(fract(cell)-.5);
          float gap=min(edge.x,edge.y);
          float detail=1.-smoothstep(.061,.23,length(fwidth(cell)));
          float seam=1.-smoothstep(.014,.038,gap);
          float bevel=smoothstep(.021,.046,gap)*(1.-smoothstep(.046,.061,gap));
          float rivet=1.-smoothstep(.018,.036,length(edge-vec2(.098,.117)));
          diffuseColor.rgb*=1.+detail*(.54*bevel-.48*seam-.33*rivet);
          diffuseColor.rgb+=vec3(.084,.103,.12)*rivet*detail;
        `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.28*worn-.19*streak+.16*detail*(seam-bevel),.22,.87);
        `);
    }
    if (clock) {
      shader.uniforms.runwayTime=clock;
      shader.fragmentShader='uniform float runwayTime;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
          float chase=pow(max(0.,cos(guideDepth*.15+runwayTime*3.5)),6.);
          diffuseColor.rgb*=.84+.48*chase;
        `);
    }
  };
  return mat;
}

function contour(f,d=0,offset=0) {
  const w=f.w+d,h=f.h+d,k=bevel(w,h);
  const pts=[[-w+k,h],[w-k,h],[w,h-k],[w,-h+k],[w-k,-h],[-w+k,-h],[-w,-h+k],[-w,h-k]];
  return pts.map(([x,y])=>[x+f.x,y+f.y,-f.s+offset]);
}

function band(surface, loop, other, color, dim, longitudinal=false) {
  for (let j=0;j<8;j++) {
    const k=(j+1)%8;
    const plane=longitudinal ? (j%4===0?2:1) : 0;
    surface.quad(loop[j],loop[k],other[k],other[j],color,dim*(j%2?.82:1),plane);
  }
}

// Luminous seams, recessed tile edges and inset honeycomb bulkheads inside
// a steel conduit. The underlying structural surface is continuous.
function conduit(p,solid,lights) {
  for (let i=0;i<=p.n;i++) {
    const f=p.frames[i], inner=contour(f), outer=contour(f,f.edge);
    if (i) {
      const a=p.frames[i-1], prev=contour(a);
      band(solid,prev,inner,i%6===1 ? dark : panel,1.05+.09*Math.sin(i*2),true);
      band(solid,contour(a,a.edge),outer,i%3===0 ? steel : dark,.85,true);
      // Longitudinal power rails are embedded just inside each bevel.
      for (const j of [1,3,5,7]) {
        const k=(j+1)%8;
        const line = (f,t)=>point(f[j],f[k],t);
        const l=contour(a,-.38), r=contour(f,-.38);
        solid.quad(line(l,.28),line(l,.72),line(r,.72),line(r,.28),dark,1,1);
        if (i%4) {
          const m=contour(a,-.44), n=contour(f,-.44);
          lights.quad(line(m,.44),line(m,.56),line(n,.56),line(n,.44),j<4?ice:amber,1.5);
        }
      }
    }
    if (i===0 || i===p.n) {
      const z=i===0 ? 1:-1;
      let prev=inner;
      for (const [depth,dz,color] of [[.7,.6,steel],[1.6,.6,ice],[2.1,1,dark],[5.7,1.25,panel],[6.4,.65,brass],[f.edge,0,steel]]) {
        const next=contour(f,depth,z*dz);
        band(color===ice ? lights : solid,prev,next,color,1);
        prev=next;
      }
      // Stepped heat sinks follow both exterior shoulders. Bevelled
      // blocks sit clear of the aperture and share the portal batches.
      const rim=contour(f,f.edge+.15,z*.42);
      const mount=contour(f,f.edge+1.7,z*.42);
      const fin=contour(f,f.edge+1.32,z*1.23);
      const lip=contour(f,f.edge+.27,z*1.23);
      for(const j of [0,2,4,6]){
        const k=(j+1)%8;
        for(let q=0;q<12;q++){
          const a=.05+q*.075,b=a+.051;
          const l=point(rim[j],rim[k],a),r=point(rim[j],rim[k],b);
          const h=point(mount[j],mount[k],a),i=point(mount[j],mount[k],b);
          const u=point(lip[j],lip[k],a+.006),v=point(lip[j],lip[k],b-.006);
          const m=point(fin[j],fin[k],a+.006),n=point(fin[j],fin[k],b-.006);
          solid.quad(l,r,v,u,dark);solid.quad(u,v,n,m,q%4?steel:brass,.78);
          solid.quad(l,u,m,h,panel);solid.quad(v,r,i,n,panel,.7);
          solid.quad(m,n,i,h,dark);
        }
      }
      // Four banks of slanted hazard stripes around the entrance.
      const m=contour(f,2.35,z*1.4), n=contour(f,5.5,z*1.6);
      for (let j=0;j<8;j++) {
        const k=(j+1)%8, count=j%2===0 ? 13 : 4;
        for (let q=0;q<count;q++) {
          const t=q/count;
          solid.quad(point(m[j],m[k],t),point(m[j],m[k],t+.52/count),
            point(n[j],n[k],t+.88/count),point(n[j],n[k],t+.36/count),q%3===0?brass:dark);
        }
      }
    } else if (i%6===0 && i+1<p.n) {
      const a=contour(f,-.92,.2), b=contour(f,-.92,-.84);
      band(solid,contour(f,0,.7),a,steel,1);
      band(solid,a,b,dark,1);
      band(solid,b,contour(f,0,-1.25),panel,1);
      band(lights,contour(f,-.95,-.1),contour(f,-.95,-.36),ice,.92);
    }
  }
}

// Uneven, interleaved voussoirs on the cave mouth, continuing into the vault.
function vault(p,solid,lights,rock) {
  const low=new THREE.Color(rock.base), high=new THREE.Color(rock.top);
  const rim=new THREE.Color(rock.rim), tint=new THREE.Color();
  const rockEdge=f=>contour(f,f.edge).map(([x,y,z],j)=>[
    x+1.66*Math.sin(j*3.1+f.s*.39)+.88*Math.cos(f.s*.71),
    y+1.47*Math.sin(j*5.06+f.s*.32),z]);
  // Keep the precise inner aperture. Veins in the outer stone continue
  // around the corners and down the length of the arch.
  const countFor=j=>j%2?7:15;
  const margin=(f,loop,j,t)=>{
    const pt=point(loop[j],loop[(j+1)%8],t);
    const a=(j+t)*Math.PI/4;
    const stratum=.92*Math.cos(19*a+f.s*.21)+.53*Math.sin(43*a-f.s*.25);
    const erosion=(stratum+.83*Math.sin(a*7+.13*f.s))*Math.sin(t*Math.PI);
    pt[0]+=(pt[0]-f.x)*erosion/(f.w+f.edge);
    pt[1]+=(pt[1]-f.y)*erosion/(f.h+f.edge);
    return pt;
  };
  const points=(f,j,t)=>point(contour(f)[j],contour(f)[(j+1)%8],t);
  for (let i=0;i<=p.n;i++) {
    const f=p.frames[i],outer=rockEdge(f);
    if (i===0 || i===p.n) {
      const sign=i===0 ? 1:-1;
      for (let j=0;j<8;j++) {
        const count=countFor(j);
        for (let b=0;b<count;b++) {
          const t=b/count,u=(b+1)/count;
          const a=points(f,j,t), c=points(f,j,u);
          const x=margin(f,outer,j,t), y=margin(f,outer,j,u);
          // Erode the exposed cross section in continuous sediment beds.
          // Shared samples keep the lip watertight at every octant. Both
          // edges stay on the authored profile for the collision probes.
          const bed=(start,end,r)=>{
            const q=point(start,end,r);
            const shelf=q[1]*.82+Math.sin(q[0]*.17+f.s*.04)+.22*Math.sin(q[0]*.48);
            const fault=Math.sin(q[0]*.41+q[1]*.24+f.s*.16);
            const depth=1.42+.63*Math.tanh(2.5*Math.sin(shelf))+.64*fault+.46*Math.cos(2.1*shelf);
            q[2]+=sign*depth*Math.sin(Math.PI*r);
            return q;
          };
          let left=a,right=c;
          for(let row=1;row<=7;row++) {
            const r=row/7,s=bed(a,x,r),e=bed(c,y,r);
            const stratum=(s[1]+e[1])*.42+Math.sin((s[0]+e[0])*.08+f.s*.04);
            tint.copy(low).lerp(high,.54+.22*Math.sin(stratum)+.14*Math.cos(stratum*2.1));
            if (row===1) tint.lerp(rim,.48);
            solid.quad(left,right,e,s,tint,.73+.31*Math.sin(Math.PI*r));
            if (row===1 && b===count-1 && j%2===0) lights.quad(a,c,e,s,amber,1.45);
            left=s; right=e;
          }
        }
      }
    }
    if (!i) continue;
    const prev=p.frames[i-1];
    const prior=rockEdge(prev);
    for (let j=0;j<8;j++) {
      const cuts=countFor(j);
      for(let q=0;q<cuts;q++){
        const t=q/cuts,u=(q+1)/cuts;
        const stain=.78+.13*Math.cos(t*18+f.s*.11)+.1*Math.sin(t*45+f.s*.33);
        solid.quad(margin(prev,prior,j,t),margin(prev,prior,j,u),margin(f,outer,j,u),
          margin(f,outer,j,t),high,stain,j%4===0?2:1);
      }
    }
    for (let j=0;j<8;j++) {
      const k=(j+1)%8, count=j%2 ? 3:7;
      const node=(frame,v)=>{
        const q=points(frame,j,v);
        const depth=Math.sin(Math.PI*v)*(.82+.76*Math.cos(frame.s*.21+j+v*29));
        const dst=point(q,[frame.x,frame.y,-frame.s],-depth/frame.w);
        return dst;
      };
      for (let b=0;b<count;b++) {
        tint.copy(low).lerp(high,.38+.12*Math.cos(b*.92+i*.11)+.09*Math.sin(i*2));
        solid.quad(node(prev,b/count),node(prev,(b+1)/count),node(f,(b+1)/count),
          node(f,b/count),tint,1.1,j%4===0?2:1);
      }
      if (i%4!==0 && j%2) {
        const a=contour(prev,-.3),b=contour(f,-.3);
        lights.quad(a[j],point(a[j],a[k],.08),point(b[j],b[k],.08),b[j],amber);
      }
    }
  }
}

// Open slot canyon with sediment shelves, a cut floor and a scalloped rim.
function canyon(p,solid,lights,rock,wave) {
  const base=new THREE.Color(rock.base), top=new THREE.Color(rock.top);
  const crown=new THREE.Color(rock.moss ?? rock.rim),color=new THREE.Color();
  const steps=42;
  const edge=(f,side,j)=>{
    const v=j/steps, ledge=.5+.5*Math.cos(v*34+f.s*.045+side+Math.sin(f.s*.12+v*4)*1.15);
    const fracture=Math.sin(j*41.7+Math.floor(f.s/8)*14.9+side);
    const depth=(.46+2.7*ledge+1.27*Math.sin(f.s*.23+v*23)+.81*fracture)*Math.sin(v*Math.PI);
    const wash=.41*Math.cos(f.s*.12+side)+.31*Math.sin(f.s*.34-side);
    const x=f.x+side*(f.w+Math.max(0,depth+wash));
    const y=f.floor+(f.rim-f.floor)*v+Math.sin(v*Math.PI)*Math.sin(f.s*.063+side+v*12)*1.55;
    return [x,y,-f.s];
  };
  for (let i=0;i<=p.n;i++) {
    const f=p.frames[i], prev=p.frames[Math.max(0,i-1)];
    if (i) {
      // Weathering follows the same bed as the collision samples. Vary
      // surface colour and UVs without moving the navigable surface.
      const hot=wave===9||wave===24;
      const bed=(q,j)=>point(edge(q,-1,0),edge(q,1,0),j/14);
      for(let j=0;j<14;j++) {
        const k=.5+.22*Math.cos(j*.89+f.s*.13)+.12*Math.sin(j*5+f.s*.23);
        color.copy(base).lerp(top,k*.72);
        if(hot)color.lerp(crown,k**4*.54);
        if(wave===17)color.lerp(ice,.26*k);
        solid.quad(bed(prev,j),bed(prev,j+1),bed(f,j+1),bed(f,j),color,1.07,2);
      }
      // Continue raised ledges into a vertical, visible sill.
      for (const side of [-1,1]) {
        const guide=(q,d)=>[q.x+side*(q.w-d),q.floor+.18,-q.s];
        if (i%4!==0 && f.floor>0) lights.quad(guide(prev,3),guide(prev,4),guide(f,4),guide(f,3),amber);
      }
    }
    if (i===0 || i===p.n) {
      const a=edge(f,-1,0),b=edge(f,1,0);
      solid.quad(a,b,[b[0],-6,b[2]],[a[0],-6,a[2]],base,1.35);
    }
    for (const side of [-1,1]) {
      const back=(q,j)=>{
        const y=-6+(q.rim+6)*j/steps;
        return [q.x+side*(q.w+bluffWidth(q,side,y)),y,-q.s];
      };
      for (let j=0;j<steps;j++) {
        const v=j/steps;
        color.copy(base).lerp(top,.14+.79*v);
        if (j>=steps-2) color.lerp(crown,.38);
        if (!i || i===p.n) {
          // Weathered end-grain: a rounded nose, fluted buttresses and
          // ledges that wrap into the banks. Join both contours exactly.
          const pointAt=(k,u)=>{
            const pt=point(edge(f,side,k),back(f,k),u);
            const lip=Math.sin(u*Math.PI), t=k/steps, phase=f.s*.21+side*6;
            const cleft=Math.sin(21*u+1.3*Math.sin(9*t+phase));
            const bed=Math.sin(57*t+phase+Math.cos(u*8));
            pt[1]+=lip*(1.37*Math.sin(8*u+t*9+phase)+.54*bed)*Math.sin(t*Math.PI);
            pt[2]+=(i?-1:1)*lip*(1.12+1.24*cleft+.91*bed+.51*Math.cos(k*2.64+u*15));
            return pt;
          };
          const cuts=15;
          for (let q=0;q<cuts;q++){
            const u=q/cuts,w=(q+1)/cuts;
            const fold=.5+.5*Math.sin(29*u+v*8+side);
            const shade=(.68+.27*fold+.16*Math.cos(39*v+u*2.5)-.14*(j%6===1))*(.69+.31*Math.min(1,v*5));
            solid.quad(pointAt(j,u),pointAt(j+1,u),pointAt(j+1,w),pointAt(j,w),color,shade);
          }
        }
        if (!i) continue;
        solid.quad(edge(prev,side,j),edge(prev,side,j+1),edge(f,side,j+1),edge(f,side,j),
          color,1+.17*Math.sin(32*v+.027*f.s)+.085*Math.cos(73*v),1);
        solid.quad(back(prev,j),back(prev,j+1),back(f,j+1),back(f,j),color,.8,1);
      }
      if (!i) continue;
      solid.quad(edge(prev,side,steps),edge(f,side,steps),back(f,steps),back(prev,steps),crown,.95,2);
      if (i%5!==0) {
        const line=(q,y)=>[q.x+side*(q.w-.32),q.y+y,-q.s];
        lights.quad(line(prev,0),line(prev,1),line(f,1),line(f,0),ice,1.25);
      }
    }
  }
}

// Free-floating airlocks have no ground support. Recessed solar cells,
// heat baffles and paired nav lights fit inside each rim's collision shell.
function orbitalFrame(p,body,lights,eclipse) {
  const lamp=new THREE.Color(eclipse?0xff6a4d:0x94ceff);
  const face=new THREE.Color(eclipse?0x593450:0x33459b);
  for(let i=0;i<=p.n;i++){
    const f=p.frames[i], last=p.frames[i-1];
    if(!i||i===p.n) {
      const sign=i?-1:1;
      const a=contour(f,2.28,1.62*sign), b=contour(f,5.64,1.62*sign);
      const c=contour(f,2.73,1.91*sign), d=contour(f,5.05,1.91*sign);
      const edge=(loop,j,t)=>point(loop[j],loop[(j+1)%8],t);
      for(let j=0;j<8;j++){
        const count=j%2?3:9;
        for(let k=0;k<count;k++){
          const l=(k+.04)/count,r=(k+.96)/count;
          const tile=(s,u,v,color)=>s.quad(edge(u,j,l),edge(u,j,r),edge(v,j,r),edge(v,j,l),color);
          tile(body,a,b,steel);
          tile(k===(count>>1)?lights:body,c,d,k===(count>>1)?lamp:face);
        }
      }
    }
    if(i)for(const j of [0,2,4,6]){
      const a=contour(last,last.edge+.12),b=contour(f,f.edge+.12);
      for(const t of [.12,.21,.70,.79]){
        const edge=(l,r)=>point(l[j],l[j+1],t+r);
        const lit=(i+j)%4===1;
        (lit?lights:body).quad(edge(a,0),edge(b,0),edge(b,.07),edge(a,.07),lit?lamp:brass);
      }
    }
  }
}

// Ground supported sections on a central pier as wide as courseContact's foot.
function plinth(p,body,lights,rock) {
  const color=p.metal ? panel : new THREE.Color(rock.base);
  const post=(f,x,y)=>[f.x+x*f.w,y,-f.s];
  const top=f=>f.y-f.h-f.edge+.1;
  for (let i=0;i<=p.n;i++) {
    const f=p.frames[i],a=p.frames[Math.max(0,i-1)];
    if (Math.max(top(a),top(f))<-14) continue;
    if (i===0 || i===p.n) {
      body.quad(post(f,-.5,-18),post(f,.5,-18),post(f,.5,top(f)),post(f,-.5,top(f)),color);
      if (p.metal) for (const side of [-1,1]) {
        const stripe=(u,v)=>[f.x+side*f.w*u,v,-f.s+(i===0?.15:-.15)];
        lights.quad(stripe(.32,-15),stripe(.36,-15),stripe(.36,top(f)),stripe(.32,top(f)),amber);
      }
    }
    if (i) for (const x of [-.5,.5]) {
      body.quad(post(a,x,-18),post(f,x,-18),post(f,x,top(f)),post(a,x,top(a)),color,.8,1);
    }
  }
}

// Hollow flight-director brackets. Keep the aiming reticle and firing lane
// clear in the middle, even when several checkpoints line up in projection.
function marker(key) {
  const bars=new Surface();
  for (const side of [-1,1]) for (const up of [-1,1]) {
    // Short bevelled light guides keep their silhouette when viewed
    // from the side of a switchback. The far lip tapers along the rail.
    const p=(a,b,z=0)=>[side*a*key.w,up*b*key.h,z];
    const lip=[[.73,.10],[.73,.35],[.39,.70],[.14,.70]];
    const inner=[[.68,.10],[.68,.33],[.37,.65],[.14,.65]];
    for (let i=0;i<3;i++) {
      const a=p(...lip[i]),b=p(...lip[i+1]),c=p(...inner[i+1]),d=p(...inner[i]);
      const e=p(...lip[i],-2.6),f=p(...lip[i+1],-2.6);
      bars.quad(e,f,b,a,ice,.32);
      bars.quad(d,c,f,e,mint,.5);
      bars.quad(a,b,c,d,i===1 ? white:mint,1.27);
    }
    // Tick marks follow the true section transform, including sliders.
    for (const x of [.18,.24,.30]) bars.quad(p(x,.74),p(x+.025,.74),p(x+.025,.8),p(x,.8),ice,.95);
  }
  key.marker=bars.attach(key.section.group,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,toneMapped:false,transparent:true,depthWrite:false,
  }),'Flight director');
  key.marker.position.set(key.x,key.y,-key.s);
}

export function buildCourse(course,rock,stoneMaterial,armorTexture=null) {
  const root=new THREE.Group();
  root.name=course.name;
  root.userData.noCollide=true;
  const mat=cutaway(course.metal ? new THREE.MeshStandardMaterial({
    vertexColors:true,map:armorTexture,metalness:.38,roughness:.45,emissive:0x0a1322,
  }) : stoneMaterial.clone(),null,!course.metal);
  const clock=course.clock={value:0};
  const glow=cutaway(new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),clock);
  const flow=new Surface();
  flow.breakers=[];
  flow.vapour=root.userData.vapour=[];
  for (const p of course.sections) {
    const body=new Surface(), lights=new Surface();
    p.group=new THREE.Group();
    p.group.position.set(p.dx,p.dy,0);
    root.add(p.group);
    if (p.open) canyon(p,body,lights,rock,course.wave);
    else if (p.metal) conduit(p,body,lights);
    else vault(p,body,lights,rock);
    if (p.metal) {
      machineGallery(course,p,body,lights);
      bulkheads(p,body,lights,contour,course.wave);
      revetment(p,body,lights,contour,course.wave);
    } else {
      geology(course,p,body,lights,flow,rock);
      outcrops(course,p,body,lights,rock);
      if(!p.open) sill(p,body,contour,rock,course.wave);
    }
    fullGame: if (course.wave>=17 && course.wave<=21) polarGallery(course,p,body,lights,contour);
    else if (course.wave>=14 && course.wave<=16) finalGallery(course,p,body,lights,contour);
    if(!p.open){
      thresholds(p,body,lights,contour,rock,course.wave);
      portalRelief(course,p,body,lights,contour,rock);
    }
    if (course.wave>=25) orbitalFrame(p,body,lights,course.wave===26);
    else if (!p.open) plinth(p,body,lights,rock);
    body.attach(p.group,mat,'Passage');
    lights.attach(p.group,glow,'Runway lights');
  }
  if (flow.xyz.length) flow.attach(course.sections[0].group,flowMaterial(clock),'Cascades and shoreline');
  for (const key of course.checks) marker(key);
  return root;
}
