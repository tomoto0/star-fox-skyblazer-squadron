import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {colors,parts,late} from '../../src/refit/landformsData.mjs';
import {landform} from '../../src/world/landforms.mjs';
import {drift} from '../../src/world/geology.mjs';
import {Landscape,buildFrontier} from '../../src/world/frontier.mjs';
import {iceBank} from '../../src/world/polar.mjs';
import {cataract,scatter} from '../../src/world/ecology.mjs';
import {facility} from '../../src/world/airfield.mjs';
import {Vapour} from '../../src/world/vapour.mjs';
import {WAVES} from '../../src/game/waves.js';

const material=new T.MeshBasicMaterial();
function frontier(wave,ordinal){
  const group=new T.Group();
  buildFrontier(group,WAVES[wave].zone,ordinal,wave,()=>{},material,material);
  return group.children.map(mesh=>mesh.geometry);
}

test('All twelve landforms share indexed Blender masters with intact faces and paint slots',()=>{
  const names=Object.keys({...parts,...late});
  assert.equal(names.length,12);
  const a=new T.Vector3(),b=a.clone(),c=a.clone();
  for(const name of names){
    const geo=landform(name),indices=geo.index.array;
    assert.equal(geo,landform(name));
    const {position,normal,finish}=geo.attributes;
    assert(position.array.every(Number.isFinite));
    assert.equal(finish.count,position.count);
    assert(indices.length>position.count && indices.length%3===0);
    for(let i=0;i<position.count;i++){
      assert(a.fromBufferAttribute(normal,i).lengthSq()>.98,name);
      assert(colors[finish.getX(i)]);
    }
    for(let i=0;i<indices.length;i+=3){
      a.fromBufferAttribute(position,indices[i]);
      b.fromBufferAttribute(position,indices[i+1]);
      c.fromBufferAttribute(position,indices[i+2]);
      assert(b.sub(a).cross(c.sub(a)).lengthSq()>0,name);
    }
  }
});

test('Bridge supports stay clear of the corridor and the old layout sequence is preserved',()=>{
  for(const seed of [76,358,419]){
    const g=new Landscape(seed),layout=scatter(seed);
    g.bridge(-130,WAVES[10].zone.rock);
    assert(g.xyz.every(Number.isFinite));
    assert(g.index.every(i=>i>=0&&i<g.kind.length));
    let peak=0;
    for(let i=0;i<g.xyz.length;i+=3){
      const y=g.xyz[i+1];
      assert(y>=139||Math.abs(g.xyz[i])>225);
      peak=Math.max(y,peak);
    }
    assert(peak>220);
    for(let i=0;i<25*8;i++)layout();
    assert.equal(g.rand(),layout());
  }
});

test('Mesa dunes meet the next tile at the same height and leave the route floor level',()=>{
  const [a]=frontier(23,2),[b]=frontier(23,3);
  const row=a.parameters.widthSegments+1;
  let peak=0;
  for(let i=0;i<row;i++){
    const j=b.attributes.position.count-row+i;
    const z=a.attributes.position.getZ(i);
    assert.equal(z,b.attributes.position.getZ(j));
    assert.equal(a.attributes.uv.getY(i),b.attributes.uv.getY(j));
    peak=Math.max(peak,z);
  }
  assert(peak>4);
  for(const x of [-213,-91,0,91,213])for(let z=-400;z<=920;z+=23)assert.equal(drift(x,z),0);
});

test('A shelf splits the falls and spray into two stages without shifting later scenery',()=>{
  const after=[110,150].map((x,i)=>{
    const g=new Landscape(72),rng=scatter(335);
    cataract(g,rng,x,72,-100,1,15,29);
    assert.equal(g.vapour.length,2-i);
    assert.equal(g.kind.includes(1),i===0);
    assert(g.kind.includes(2)&&g.kind.includes(6));
    assert(g.detailRuns.length && g.index.every(id=>id>=0&&id<g.kind.length));
    assert.equal(g.local.length,2*g.kind.length);
    return rng();
  });
  assert.equal(after[0],after[1]);
});

test('Glacier fronts keep a complete distant mesh when close ice is culled',()=>{
  for(const w of [17,19,20]){
    const geo=iceBank(-1,w,false,()=>{}).geometry;
    const count=geo.userData.distant;
    assert(count>0&&count<geo.index.count&&count%3===0);
    const pos=geo.attributes.position;
    assert(pos.array.every(Number.isFinite));
    assert(geo.index.array.every(i=>i<pos.count));
    for(let i=count;i<geo.index.count;i++)assert(Math.abs(pos.getX(geo.index.getX(i)))>77);
  }
});

test('Lava channels and sparks keep their shader attributes across each triangle',()=>{
  const [,geo]=frontier(24,0),{kind,nature}=geo.attributes;
  const index=geo.index.array;
  let lava=0,sparks=0;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],type=kind.getX(a);
    if(type!==3&&type!==4)continue;
    // The vent beds use a fixed -2 coordinate. Only the chutes carry flow UVs.
    const vent=type===3&&nature.getX(a)===-2;
    if(vent){
      for(let j=i;j<i+3;j++)assert(kind.getX(index[j])===3&&nature.getX(index[j])===-2);
      continue;
    }
    if(type===3)lava++;
    else sparks++;
    for(let j=i;j<i+3;j++){
      const b=index[j];
      assert.equal(kind.getX(b),type);
      assert(Math.abs(nature.getX(b))<=1);
      if(type===4)assert.equal(nature.getX(a),nature.getX(b));
    }
  }
  assert(lava>100&&sparks>0);
});

test('Stations and parked craft retain their footprints and share hull and light geometry',()=>{
  for(const [key,width,height] of [['aero_station_ring',1,3.06/10.23],
    ['craft_speedera',2/2.1,.8/2.1],['craft_miner',1.8/2.6,.7/2.6]]){
    const root=facility(key),box=new T.Box3().setFromObject(root);
    const size=box.getSize(new T.Vector3());
    assert(Math.abs(box.min.y)<.001);
    assert(Math.abs(size.x/size.z-width)<.001 && Math.abs(size.y/size.z-height)<.001);
    const meshes=base=>{
      const list=[];
      base.traverse(o=>{if(o.isMesh)list.push(o.geometry);});
      return list;
    };
    const a=meshes(root),b=meshes(facility(key));
    assert.equal(a.length,2);
    assert(a.every((geo,i)=>geo===b[i]));
  }
});

test('A saturated vapour pool keeps complete nearby plumes regardless of section order',()=>{
  const air=new Vapour(new T.Scene(),{value:0});
  const chunks=[-300,-600,0].map(z=>{
    const chunk=new T.Group();
    chunk.position.z=z;
    chunk.userData.vapour=Array.from({length:24},(_,i)=>[120,12,-50-10*i,10,6,0]);
    return chunk;
  });
  for(const [quality,layers] of [[0,4],[1,3],[2,2]]){
    const expected=chunks.flatMap(c=>c.userData.vapour.map(s=>s[2]+c.position.z))
      .sort((a,b)=>b-a).slice(0,120/layers).reverse();
    for(const order of [chunks,[...chunks].reverse()]){
      air.update(order,quality);
      assert.equal(air.mesh.count,120);
      const data=air.mesh.instanceMatrix.array;
      for(let i=0;i<expected.length;i++){
        for(let j=0;j<layers;j++){
          const z=data[(i*layers+j)*16+14];
          assert(Math.abs(z-expected[i]-3.4*Math.sin(4*j))<.001);
        }
      }
    }
  }
});
