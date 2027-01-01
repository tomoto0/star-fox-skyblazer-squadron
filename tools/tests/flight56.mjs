import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshBasicMaterial, Triangle, Vector3 } from 'three';
import { soilPoint, cliffGarden } from '../../src/world/botany.mjs';
import { cataract, meadow, scatter, tree } from '../../src/world/ecology.mjs';
import { Landscape, frontierFloor } from '../../src/world/frontier.mjs';
import { WAVE_ZONE } from '../../src/world/palettes.js';
import { passPlan, carvePass } from '../../src/world/passes.mjs';
import { sprigAtlas } from '../../src/world/sprigs.mjs';

test('Grass roots follow both halves of every meadow face, even at the angular seam',()=>{
  const g=new Landscape(9007);
  meadow(g,g.detail,163,8,-151,17,22,0);
  const n=20,faces=[];
  const point=i=>new Vector3().fromArray(g.xyz,3*g.index[i]);
  // The first band is below the lip. The next band and the cap form
  // the entire planting surface, including the last sector back to zero.
  for(let i=n*6;i<n*15;i+=3)faces.push(new Triangle(point(i),point(i+1),point(i+2)));
  const closest=new Vector3();
  for(let i=-1;i<=20;i++)for(const f of [.03,.51,.93]){
    for(const radius of [0,.84,1,1.19,1.86,2]){
      const p=new Vector3(...soilPoint(g,0,n,(i+f)*Math.PI*2/n,radius));
      assert(faces.some(face=>face.closestPointToPoint(p,closest).distanceTo(p)<1e-6));
    }
  }
});

test('Leaf, needle, grass and pinnate fern masks share one deterministic mip chain',()=>{
  const a=sprigAtlas(256),b=sprigAtlas(256);
  assert(a.generateMipmaps && a.userData.shared);
  assert.deepEqual(a.image.data,b.image.data);
  const counts=[];
  for(let ch=0;ch<4;ch++){
    let cover=0;
    for(let i=ch;i<a.image.data.length;i+=4)if(a.image.data[i]>60)cover++;
    assert(cover>7500 && cover<35000);
    counts.push(cover);
  }
  assert.equal(new Set(counts).size,4);
  a.dispose();b.dispose();
});

test('Coastal trees lean downwind, firs have a narrower footprint, and shade stays local',()=>{
  const sample=wave=>{
    const g=new Landscape(123),group=new Group(),material=new MeshBasicMaterial();
    tree(g,scatter(900),0,7,0,27,wave);
    const original=g.rgb.slice();
    g.finish(group,material);
    const geo=group.children[0].geometry, {nature,position,bend}=geo.attributes;
    assert.deepEqual(g.rgb,original);
    assert(geo.userData.distant<geo.index.count);
    let width=0,peak=0;
    for(let i=0;i<nature.count;i++){
      if(position.getY(i)<7)assert.equal(bend.getX(i),0);
      if(nature.getX(i)===-9 && position.getY(i)>14)peak=Math.max(peak,position.getX(i));
      width=Math.max(width,Math.abs(position.getZ(i)));
    }
    const result={width,peak,pine:g.trees[0].pine};
    geo.dispose();material.dispose();
    return result;
  };
  const coast=sample(1),fir=sample(6),forest=sample(22);
  assert(!coast.pine && fir.pine && !forest.pine);
  assert(coast.peak>forest.peak);
  assert(fir.width<forest.width);
});

test('Ledge gardens grow from the ridge, stay in one near-only batch and consume no route RNG',()=>{
  for(const w of [1,5,22]){
    const zone=WAVE_ZONE[w],g=new Landscape(79),control=new Landscape(79);
    const pass=carvePass(passPlan(zone.id,w,2,0),zone.rock);
    const positions=pass.geo.attributes.position;
    const anchors=pass.ledges.flatMap(ledge=>ledge.gardens);
    if(w===22)assert.equal(anchors.length,0); // Jade grows on the separate limestone pillars.
    else assert(anchors.length>0);
    for(const [x,y,z,az,size] of anchors) {
      assert(Math.abs(x)>85 && y>7 && size<=4.1);
      let rooted=false;
      for(let i=0;i<positions.count;i++){
        if(Math.hypot(positions.getX(i)-x,positions.getY(i)-y,positions.getZ(i)-z)<.0001){
          rooted=true;break;
        }
      }
      assert(rooted);
      cliffGarden(g,x,y,z,az,size,w>3);
    }
    if(w===22)cliffGarden(g,144,46,-32,Math.PI,4,true);
    assert.equal(g.rand(),control.rand());
    assert.equal(g.detail(),control.detail());
    const parent=new Group(),material=new MeshBasicMaterial();
    g.finish(parent,material);
    assert.equal(parent.children.length,1);
    const mesh=parent.children[0],geo=mesh.geometry;
    assert(mesh.userData.noCollide);
    assert.equal(geo.userData.distant,0);
    assert(geo.attributes.kind.array instanceof Uint8Array);
    assert.deepEqual(Array.from(geo.attributes.kind.array),g.kind);
    assert(geo.index.array.every(i=>i<geo.attributes.position.count));
    assert(geo.attributes.nature.array.includes(10));
    assert(geo.attributes.position.array.every(Number.isFinite));
    geo.dispose();pass.geo.dispose();material.dispose();
  }
});

test('Single and twin cascades land on the same bank line with room for the crests',()=>{
  for(const side of [-1,1]){
    const drops=new Set();
    for(const z of [-43,-29,-12])for(const seed of [439,1927,5913]){
      const g=new Landscape(seed);
      cataract(g,g.detail,side*162,90,z,side,24,41);
      drops.add(g.vapour.length);
      const [x,y]=g.vapour.at(-1);
      assert.equal(y,2);
      assert(Math.abs(x*side-101.525)<1e-5);
      assert(g.kind.every((_,i)=>g.xyz[i*3]*side>85));
    }
    assert.deepEqual(drops,new Set([1,2]));
  }
});

test('Caldera reflections follow the same live sun as the foliage',()=>{
  const sun={value:new Vector3(.1,.32,-1).normalize()};
  const mat=frontierFloor(WAVE_ZONE[22],{value:0},sun);
  assert.equal(mat.uniforms.sun,sun);
  assert.equal(mat.defines.LAND,1);
  mat.dispose();
});
