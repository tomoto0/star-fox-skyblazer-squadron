import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { parts as precision } from '../../src/refit/precisionData.mjs';
import { parts as turbine } from '../../src/refit/turbineData.mjs';
import { casting } from '../../src/refit/workshop.mjs';
import { flightKit, wingHardware, fuseSkin } from '../../src/refit/flightkit.mjs';
import { makeCourse, courseSlice } from '../../src/world/course.mjs';
import { relayBay } from '../../src/world/portalWorks.mjs';

test('Each Blender master round-trips without a name collision or open edge',async()=>{
  assert.equal(Object.keys(precision).length,24);
  assert.equal(Object.keys(turbine).length,3);
  const parts={...precision,...turbine};
  const names=Object.keys(parts);
  assert.equal(names.length,27);
  for(const key of ['armature','battalion','skyworks','flightworks','flightkit']){
    const other=await import(`../../src/refit/${key}Data.mjs`);
    assert.deepEqual(names.filter(name=>Object.hasOwn(other.parts,name)),[]);
  }
  const v=new T.Vector3();
  for(const name of names){
    const g=casting(name);
    const {position,normal,color}=g.attributes;
    assert(g.userData.shared && g===casting(name));
    assert(position.count>0 && position.count%3===0);
    for(const a of [position,normal,color]){
      assert.equal(a.count,position.count);
      assert(a.array.every(Number.isFinite),name);
    }
    const packed=Buffer.from(parts[name],'base64');
    const start=2+packed.readUInt16LE()*6, edges=new Map();
    assert.equal((packed.length-start)*3,position.count*7);
    for(let i=start;i<packed.length;i+=7){
      assert(packed[i+6]<12);
      for(let j=0;j<3;j++){
        const a=packed.readUInt16LE(i+2*j), b=packed.readUInt16LE(i+2*((j+1)%3));
        const edge=a*65536+b;
        assert(a!==b && !edges.has(edge),name);
        edges.set(edge,b*65536+a);
      }
    }
    for(const reverse of edges.values())assert(edges.has(reverse),name);
    for(let i=0;i<normal.count;i++)assert(v.fromBufferAttribute(normal,i).lengthSq()>.98,name);
  }
});

test('The wing kit follows sweep and camber without moving the template or the tip',()=>{
  const mount=flightKit(0xe32233,0xf7f8f3,0x731828);
  const template=mount(new T.Group(),'Wing gill',0,0,0).geometry.attributes.position;
  const before=template.array.slice(),ids=new Set();
  for(const [variant,span,sweep,chord] of [
    ['hero',5.4,2.38,1.98],['hunter',5.4,-1.75,1.98],['escort',5.05,2.38,2.4],['ace',5.85,2.38,1.98]
  ]){
    const wing=new T.Group(),part=wingHardware(wing,mount,span,sweep,chord,variant);
    ids.add(part.name);
    const gill=wing.getObjectByName('Wing gill');
    assert.equal(!!gill,variant!=='escort');
    if(gill){
      const p=gill.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)/span,v=(p.getZ(i)-sweep*u)/(chord*(1-.54*u));
        assert(u>.46 && u<.67 && Math.abs(v)<.28,variant);
        assert(p.getY(i)>0 && p.getY(i)<.27);
      }
    }
    fuseSkin(wing);
    assert.equal(wing.children.length,1);
    const bb=new T.Box3().setFromObject(wing);
    assert(bb.min.x>0 && bb.max.x<span-.24 && bb.max.y<.52);
    assert.deepEqual(template.array,before);
  }
  assert.equal(ids.size,4);
});

test('Engine petals and recoil rails leave a continuous clear bore',()=>{
  const ray=new T.Raycaster(),origin=new T.Vector3(),dir=new T.Vector3(0,0,-1);
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  for(const [part,r] of [['Reheat sleeve',.29],['Recoil guide',.46],['Azimuth gear',.5]]){
    const mesh=new T.Mesh(casting(part),mat);
    for(let i=0;i<=48;i++){
      const a=i*Math.PI/24,R=i===48?0:r;
      ray.set(origin.set(R*Math.sin(a),R*Math.cos(a),2),dir);
      assert.equal(ray.intersectObject(mesh).length,0,part);
    }
  }
});

test('Relay cabinets follow both tunnel walls and stay within the existing relief',()=>{
  let bays=0;
  const f={};
  for(let wave=1;wave<=26;wave++){
    for(const p of makeCourse(wave).sections){
      if(!p.metal)continue;
      for(let i=9;i<=p.n;i+=12)for(const side of [-1,1]){
        const a=p.frames[i-1],b=p.frames[i];
        const surface={xyz:[],rgb:[],uv:[],index:[]};
        relayBay(surface,a,b,wave,side);
        assert.equal(surface.index.length,casting('Relay recess').attributes.position.count);
        assert.equal(surface.index.length*2,surface.uv.length);
        assert.equal(surface.xyz.length,surface.rgb.length);
        for(let j=0;j<surface.xyz.length;j+=3){
          const s=-surface.xyz[j+2];
          assert(a.s<=s && s<=b.s);
          courseSlice(p,s,f);
          const depth=f.w-side*(surface.xyz[j]+p.dx-f.x);
          assert(depth>=0 && depth<=.68,`Wave ${wave}, depth ${depth}`);
          assert(Math.abs(surface.xyz[j+1]+p.dy-f.y)<.32*f.h);
        }
        bays++;
      }
    }
  }
  assert(bays>0);
});
