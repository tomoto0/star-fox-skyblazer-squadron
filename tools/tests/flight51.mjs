import { aimHangarCamera } from '../../src/ui/hangarCamera.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { SHIPS } from '../../src/game/career.mjs';
import { WingSweep } from '../../src/game/contact.mjs';
import { releaseTree } from '../../src/core/release.mjs';
import { assembleAirframe, animateAirframe } from '../../src/refit/vectorFleet.mjs';
import { frames } from '../../src/refit/vectorFleetData.mjs';

const pilots=SHIPS.slice(1);
const world=o=>o.getWorldPosition(new T.Vector3());
const sizeOf=mesh=>mesh.geometry.index.count/3;
test('Blender fleet has five independent hulls and closed painted surfaces at flight precision',()=>{
  assert.deepEqual(Object.keys(frames).sort(),pilots.map(s=>s.id).sort());
  const hulls=new Set();
  const v=new T.Vector3(),u=new T.Vector3(),p=new T.Vector3();
  for(const ship of pilots){
    const model=assembleAirframe(ship);
    const visited=new Set();
    let triangles=0, draws=0;
    hulls.add(frames[ship.id].parts.Keel[2]);
    model.traverse(mesh=>{
      if(!mesh.isMesh || mesh.material.transparent) return;
      triangles+=sizeOf(mesh);
      draws++;
      const g=mesh.geometry;
      if(visited.has(g)) return;
      visited.add(g);
      const {position,normal,color,finish,uv}=g.attributes;
      for(const a of [position,normal,color,finish,uv]){
        assert.equal(a.count,position.count,mesh.name);
        assert.ok(a.array.every(Number.isFinite),mesh.name);
      }
      // Stitch the split normals and paint seams by position just for topology checks.
      const ids=[], unique=new Map(), edges=new Map();
      for(let i=0;i<position.count;i++){
        assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<.01);
        const key=v.fromBufferAttribute(position,i).toArray().join('/');
        if(!unique.has(key)) unique.set(key,unique.size);
        ids.push(unique.get(key));
      }
      const ix=g.index.array;
      for(let j=0;j<ix.length;j+=3){
        p.fromBufferAttribute(position,ix[j]);
        v.fromBufferAttribute(position,ix[j+1]).sub(p);
        u.fromBufferAttribute(position,ix[j+2]).sub(p);
        assert.ok(v.cross(u).lengthSq()>1e-17,mesh.name);
        for(let k=0;k<3;k++){
          const a=ids[ix[j+k]], b=ids[ix[j+(k+1)%3]];
          assert.ok(a!==undefined && b!==undefined && a!==b);
          const key=Math.min(a,b)*65536+Math.max(a,b);
          edges.set(key,(edges.get(key)??0)+(a<b?1:-1));
        }
      }
      for(const dir of edges.values()) assert.equal(dir,0,mesh.name);
    });
    assert.ok(triangles>=10000 && triangles<20000,ship.id);
    assert.ok(draws<=28,ship.id);
    assert.equal(visited.size,Object.keys(frames[ship.id].parts).length);
    releaseTree(model);
  }
  assert.equal(hulls.size,5);
});

test('Mirrored sockets, movable controls and wing contacts follow the replacement aircraft',()=>{
  for(const ship of pilots){
    const model=assembleAirframe(ship);
    const d=model.userData;
    assert.equal(d.wingL.geometry,d.wingR.geometry);
    assert.equal(d.flapL.parent,d.wingL);
    assert.equal(d.flapR.parent,d.wingR);
    assert.equal(d.tipL.parent,d.wingL.userData.fin);
    assert.equal(d.tipR.parent,d.wingR.userData.fin);
    assert.ok(world(d.tipL).distanceTo(new T.Vector3(...frames[ship.id].tip))<.001);
    assert.ok(world(d.tipL).multiply(new T.Vector3(-1,1,1)).distanceTo(world(d.tipR))<.001);
    assert.equal(d.noseAnchor.position.z,frames[ship.id].nose);
    assert.equal(d.engineGlows.length,({phantom:2,titan:4,viper:3,aurora:2,eclipse:3})[ship.id]);
    assert.equal(d.enginePlumes.length,d.engineGlows.length);
    assert.equal(d.racks.length,ship.id==='viper'?2:0);
    assert.equal(d.rotors.length,ship.id==='aurora'?2:0);
    animateAirframe(d,1.2,1);
    for(const parts of [d.racks,d.rotors]) if(parts.length) {
      assert.ok(parts[0].rotation.z>0);
      assert.equal(parts[0].rotation.z,-parts[1].rotation.z);
    }
    const sweep=new WingSweep(d);
    model.scale.setScalar(1.16);
    sweep.start(.016);
    const before=world(d.tipL);
    d.wingL.rotation.z=.14;
    d.wingR.rotation.z=-.14;
    d.wingL.userData.fin.rotation.z=-.11;
    sweep.end();
    assert.ok(before.distanceTo(world(d.tipL))>.2,ship.id);
    assert.ok(sweep.tips[0].b.distanceTo(world(d.tipL))<1e-6);
    assert.ok(sweep.tips[1].b.distanceTo(world(d.tipR))<1e-6);
    releaseTree(model);
  }
});

test('Finishes and materials remain local to each rig. Swapping disposes every owned buffer once',()=>{
  for(const ship of pilots) {
    const ordinary=assembleAirframe(ship);
    const gold=assembleAirframe(ship,['solar','ion','violet']);
    assert.notEqual(ordinary.userData.engineTint.getHex(),gold.userData.engineTint.getHex());
    assert.notDeepEqual(ordinary.userData.wingL.geometry.attributes.color.array,
      gold.userData.wingL.geometry.attributes.color.array);
    const shader={...T.ShaderLib.standard};
    gold.userData.wingL.material.onBeforeCompile(shader);
    assert.match(shader.vertexShader,/coating=finish/);
    assert.match(shader.fragmentShader,/roughnessFactor=coating.x/);
    const visited=new Set();
    let released=0;
    gold.traverse(o=>{
      for(const r of [!o.isSprite && o.geometry,o.material]){
        if(!r || visited.has(r) || r.userData.shared) continue;
        r.addEventListener('dispose',()=>released++);
        visited.add(r);
      }
    });
    releaseTree(ordinary);
    assert.equal(released,0);
    releaseTree(gold);
    assert.equal(released,visited.size);
  }
});

test('Full hangar turntable keeps hard surfaces in frame in portrait and landscape',()=>{
  const point=new T.Vector3();
  for(const aspect of [.94,1.25,1.6,2.18]){
    const cam=new T.PerspectiveCamera(33,aspect,.1,180);
    for(const ship of pilots){
      const root=assembleAirframe(ship);
      aimHangarCamera(cam,root,aspect);
      const m=new T.Matrix4();
      for(let step=0;step<24;step++){
        root.rotation.y=step*Math.PI/12;
        root.position.y=step%2?.18:-.18;
        root.updateMatrixWorld(true);
        root.traverse(o=>{
          if(!o.isMesh || o.material.transparent) return;
          const pts=o.geometry.attributes.position;
          m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(o.matrixWorld);
          for(let i=0;i<pts.count;i++){
            point.fromBufferAttribute(pts,i).applyMatrix4(m);
            if(Math.abs(point.x)>=.921 || Math.abs(point.y)>=.851) assert.fail(ship.id+' '+aspect+' '+point.toArray());
          }
        });
      }
      releaseTree(root);
    }
  }
});
