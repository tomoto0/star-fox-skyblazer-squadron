import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {parts} from '../../src/refit/flightworksData.mjs';
import {casting} from '../../src/refit/workshop.mjs';
import {flightKit,leadingEdge} from '../../src/refit/flightkit.mjs';
import {facility,coastalStation} from '../../src/world/airfield.mjs';
import {makeCourse,courseContact,courseSlice} from '../../src/world/course.mjs';
import {buildCourse} from '../../src/world/courseMesh.mjs';
import {ventBay} from '../../src/world/portalWorks.mjs';

const V=T.Vector3;
test('All 30 flightworks masters retain paint and valid triangles after packing',()=>{
  assert.equal(Object.keys(parts).length,30);
  const v=new V();
  for(const name in parts){
    const g=casting(name);
    assert.equal(casting(name),g);
    const {position:p,normal:n,color:c}=g.attributes;
    assert(g.userData.shared && p.count>0 && p.count%3===0);
    for(const a of [p,n,c]){
      assert.equal(a.count,p.count);
      assert(a.array.every(Number.isFinite),name);
    }
    for(let i=0;i<n.count;i++)assert(v.fromBufferAttribute(n,i).lengthSq()>.98,name);
  }
});

test('Spars fit the sweep and taper of all four wings without deforming the source',()=>{
  const mount=flightKit(0xe32233,0xf5f5ef,0x701818);
  const source=mount(new T.Group(),'Spar',0,0,0).geometry.attributes.position;
  const copy=source.array.slice();
  for(const [span,sweep,chord] of [[5.4,2.38,1.98],[5.4,-1.75,1.98],[5.05,2.38,2.4],[5.85,2.38,1.98]]){
    const strip=leadingEdge(new T.Group(),mount,span,sweep,chord);
    const p=strip.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)/span,v=(p.getZ(i)-u*sweep)/(chord*(1-.54*u));
      assert(u>.09 && u<.96 && Math.abs(v)<.5);
      assert(Math.abs(v-source.getZ(i))<1e-6);
      assert(p.getY(i)>0 && p.getY(i)<.21);
    }
    assert.deepEqual(source.array,copy);
  }
});

test('Inner edges clear the projectile path and the moving nozzle clears its core',()=>{
  const ray=new T.Raycaster(new V(0,0,2),new V(0,0,-1));
  for(const [key,r] of [['Jacket',.44],['Dog',.49],['Traverse',.74],['Feather',.23]]){
    const mesh=new T.Mesh(casting(key),new T.MeshBasicMaterial({side:T.DoubleSide}));
    for(let j=0;j<=24;j++){
      const angle=j*Math.PI/12,offset=j===24?0:r;
      ray.ray.origin.set(offset*Math.sin(angle),offset*Math.cos(angle),2);
      assert.equal(ray.intersectObject(mesh).length,0,key);
    }
  }
  const p=casting('Vector').attributes.position,v=new V();
  const axis=new V(0,1,0);
  for(const pitch of [-.105,0,.17])for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyAxisAngle(axis,pitch);
    assert(Math.hypot(v.x+.78,v.y)>.62);
  }
});

test('Static base equipment shares buffers and leaves no extra draw per fitting',()=>{
  const checks=[['hangar_rounda',2],['hangar_largea',2],['scifi_bridge',2],
    ['scifi_machine',2],['scifi_antenna',6],['turret_heavy',4],['offshore',10]];
  for(const [id,limit] of checks){
    const make=()=>id==='offshore'?coastalStation(1):facility(id);
    const a=make(),b=make();
    const surfaces=root=>root.getObjectsByProperty('isMesh',true);
    const meshes=surfaces(a),copies=surfaces(b);
    assert(meshes.length<=limit);
    assert.equal(meshes[0].geometry,copies[0].geometry);
    let n=0;
    for(const {geometry:g} of meshes){
      const p=g.attributes.position;
      assert(p.array.every(Number.isFinite));
      n+=(g.index?.count??p.count)/3;
    }
    assert(n>7000 && n<=(id==='offshore'?55000:25000),id);
  }
  const service=id=>facility(id).getObjectByName('Launch shelter service level').geometry;
  assert.notEqual(service('hangar_largea'),service('hangar_rounda'));
});

test('Recessed louvres stay within the existing wall relief on both sides of a turn',()=>{
  for(const wave of [2,8,15,20,26]){
    const p=makeCourse(wave).sections[0];
    for(const sign of [-1,1]){
      const surface={xyz:[],rgb:[],uv:[],index:[]};
      const i=Math.floor(p.n/2);
      const a=p.frames[i],b=p.frames[i+1];
      ventBay(surface,a,b,wave,sign);
      assert.equal(surface.index.length,casting('Baffle').attributes.position.count);
      assert.equal(surface.uv.length*3,surface.xyz.length*2);
      const f={};
      for(let j=0;j<surface.xyz.length;j+=3){
        const s=-surface.xyz[j+2];
        assert(s>=a.s && s<=b.s);
        courseSlice(p,s,f);
        const d=f.w-sign*(surface.xyz[j]+p.dx-f.x);
        assert(d>=0 && d<=.68);
        assert(Math.abs(surface.xyz[j+1]+p.dy-f.y)<f.h*.32);
      }
    }
  }
});

test('Cave spires are solid but leave a clear central lane above the roof',()=>{
  const rock={base:0x363646,top:0xb78153,rim:0xf1ce83};
  for(const wave of [1,5,6,12,19,22]){
    const course=makeCourse(wave,1,wave===6||wave===12);
    buildCourse(course,rock,new T.MeshBasicMaterial({vertexColors:true}));
    for(const section of course.sections){
      const crown=section.peaks.slice(-6);
      assert.equal(crown.length,6);
      for(const peak of crown){
        const {s,x,y,h,r}=peak;
        assert(s-r>=section.a && s+r<=section.b);
        assert(courseContact(course,s,x+section.dx,y+section.dy+h-.1,0,{}));
      }
      for(let s=section.a;s<=section.b;s++){
        const {x,rim}=courseSlice(section,s,{});
        for(const offset of [-12,0,12])assert(!courseContact(course,s,x+offset,rim+1,0,{}),course.name);
      }
    }
  }
});
