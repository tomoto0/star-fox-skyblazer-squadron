import { interceptor } from '../../src/refit/interceptor.mjs';
import { fitMechanisms } from '../../src/refit/bossWorks.mjs';
import { buildBattery } from '../../src/refit/bossBattery.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { SHIPS } from '../../src/game/career.mjs';
import { fighterImage, fighterReadout } from '../../src/ui/aircraftCard.mjs';
import { buildBay } from '../../src/ui/hangarBay.mjs';
import { aimHangarCamera } from '../../src/ui/hangarCamera.mjs';
import { assembleAirframe } from '../../src/refit/vectorFleet.mjs';
import { coolingJacket, burntSocket, plasmaCore, turretCheeks } from '../../src/refit/reactor.mjs';
import { cloudBank } from '../../src/world/skyMeshes.mjs';
import { releaseTree } from '../../src/core/release.mjs';

test('Hangar cards show distinct English tactics and real starting bonuses with correct units',async()=>{
  const values={
    skyblazer:['100 HP','3','5'], phantom:['+16%','+12%','−10%'], titan:['+35 HP','+20%'],
    viper:['+30%','+25%','+1'], aurora:['+50%','+12 HP'], eclipse:['+14%','+15%'],
  };
  const copy=new Set(),images=new Set();
  for(const ship of SHIPS){
    assert.match(ship.description,/^[A-Z].{50,}\.$/);
    copy.add(ship.description);
    const readout=fighterReadout(ship);
    assert.ok(readout.every(([icon,title])=>icon && title.length>4));
    assert.deepEqual(readout.map(row=>row[2]),values[ship.id]);
    const png=await readFile(new URL('../../'+fighterImage(ship.id),import.meta.url));
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16),288);
    assert.equal(png.readUInt32BE(20),168);
    assert.equal(png[25],6,'Transparent RGBA image');
    images.add(png.toString('base64'));
  }
  assert.equal(copy.size,SHIPS.length);
  assert.equal(images.size,SHIPS.length);
});

test('New hangar camera keeps all five fighters within the stage from the top, rear and orbit',()=>{
  const cam=new T.PerspectiveCamera(33,1,.1,180);
  const proj=new T.Matrix4(),pt=new T.Vector3();
  for(const ship of SHIPS.slice(1)){
    const root=assembleAirframe(ship);
    for(const [elevation,framing] of [[150,.89],[.38,.99],[.56,.99]]){
      for(const aspect of [.94,1.53,2.4]){
        aimHangarCamera(cam,root,aspect,elevation,framing);
        for(let i=0;i<8;i++){
          root.rotation.y=i*Math.PI/4+.17;
          root.position.y=i%2?.125:-.125;
          root.updateMatrixWorld(true);
          root.traverse(mesh=>{
            if(!mesh.isMesh || mesh.material.transparent)return;
            const pos=mesh.geometry.attributes.position;
            proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(mesh.matrixWorld);
            for(let j=0;j<pos.count;j++){
              pt.fromBufferAttribute(pos,j).applyMatrix4(proj);
              if(!(Math.abs(pt.x)<.93 && Math.abs(pt.y)<.86 && Math.abs(pt.z)<1))
                assert.fail(ship.name+' at '+elevation+' / '+aspect);
            }
          });
        }
      }
    }
    releaseTree(root);
  }
});

test('Closing the hangar retires the environment and both studio meshes exactly once',()=>{
  const scene=new T.Scene(),bay=buildBay(scene);
  let disposed=0;
  const count=()=>disposed++;
  scene.environment.addEventListener('dispose',count);
  assert.equal(bay.group.children.length,2);
  for(const mesh of bay.group.children){
    mesh.geometry.addEventListener('dispose',count);
    mesh.material.addEventListener('dispose',count);
  }
  bay.dispose();
  assert.equal(disposed,5);
  assert.equal(scene.environment,null);
  assert.equal(scene.children.length,0);
});

test('Reactor damage stays local and cooling hardware uses shared geometry',()=>{
  const a=coolingJacket(4),b=coolingJacket(6);
  assert.equal(a.geometry,b.geometry);
  assert.notEqual(a.material,b.material);
  a.material.color.multiplyScalar(.42);
  assert.equal(b.material.color.getHex(),0xffffff);
  const wreck=burntSocket(4);
  wreck.geometry.computeBoundingBox();
  const {min,max}=wreck.geometry.boundingBox;
  assert.ok(min.z>0 && max.z-min.z>.11);
  const core=plasmaCore(4,0xe38214);
  assert.equal(core.material.emissive.getHex(),0xe38214);
  for(const part of [a,b,wreck,core,turretCheeks(1.2)]){
    const {normal,position}=part.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(normal.array.every(Number.isFinite));
    assert.ok(position.count>600 && position.count<12000);
    releaseTree(part);
  }
});

test('Directional cloud depth is continuous across shared surface vertices',()=>{
  const g=cloudBank(2.4),{position,thickness}=g.attributes;
  assert.equal(thickness.count,position.count);
  assert.ok(thickness.normalized && new Set(thickness.array).size>90);
  const seen=new Map();
  for(let i=0;i<position.count;i++){
    const key=[position.getX(i),position.getY(i),position.getZ(i)].join('/');
    if(seen.has(key))assert.equal(seen.get(key),thickness.getX(i));
    seen.set(key,thickness.getX(i));
  }
  g.dispose();
});

test('Enemy canopy finish survives the clone used for a hit flash',()=>{
  const m=interceptor('fighter',20),mask=m.geometry.attributes.glassMask;
  assert.equal(mask.count,m.geometry.attributes.position.count);
  assert.equal(new Set(mask.array).size,2);
  const instance=m.material.clone();
  const shader={...T.ShaderLib.standard,uniforms:{}};
  instance.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/glazing=glassMask/);
  assert.match(shader.fragmentShader,/roughnessFactor=mix\(roughnessFactor,.135,glazing\)/);
  instance.dispose();
  releaseTree(m);
});

test('Carrier and dreadnought engine supports clear the central weak point',()=>{
  for(const [wave,y] of [[12,2.5],[14,3.8]]){
    const group=new T.Group(),battery=buildBattery(wave,0xffc840);
    fitMechanisms({group,weakpoints:[]},battery,wave);
    group.updateMatrixWorld(true);
    const frame=group.getObjectByName('Armoured chassis');
    for(const x of [-3,0,3]){
      const ray=new T.Raycaster(new T.Vector3(x,y,60),new T.Vector3(0,0,-1),0,60-26.2);
      assert.equal(ray.intersectObject(frame).length,0);
    }
    releaseTree(group);
  }
});
