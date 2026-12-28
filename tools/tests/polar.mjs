import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3} from 'three';
import {buildSkate, buildWeaver, nightjar, coronaEngine} from '../../src/refit/polarFleet.mjs';
import {iceBank, polarFloor} from '../../src/world/polar.mjs';
import {WAVES, FINAL_WAVE} from '../../src/game/waves.js';
import {WAVE_ZONE, ZONES} from '../../src/world/palettes.js';
import {makeVolley} from '../../src/entities/volley.mjs';
import {Input} from '../../src/core/input.js';
import {lessonHint} from '../../src/core/radio.mjs';

test('the polar sector follows the citadel and ends at the Corona Engine',()=>{
  assert.equal(FINAL_WAVE,21);
  assert.equal(WAVES[16].boss,'RiftHarbinger');
  assert.equal(WAVES[18].boss,'Nightjar');
  assert.equal(WAVES[FINAL_WAVE].boss,'CoronaEngine');
  assert.equal(WAVES.filter(w=>w?.boss).length,8);
  for (let w=17;w<=21;w++) {
    const spec=WAVES[w];
    assert.equal(spec.zone,ZONES.ice);
    assert.equal(spec.zone,WAVE_ZONE[w]);
    assert(spec.events.every((e,i)=>e.t<(spec.bossAt??spec.length) && (!i||spec.events[i-1].t<e.t)));
    assert(spec.events.some(e=>e.kind==='form' && ['skate','weaver'].includes(e.args[0])));
  }
});

test('nightjar and solar attack warnings leave their promised exit',()=>{
  for(let turn=0;turn<4;turn++) for(let phase=1;phase<=3;phase++){
    const cut=makeVolley(18,phase,turn);
    assert(cut.every(s=>s.x===0||s.y===0));
    for(const side of [-1,1]) {
      assert(cut.every(s=>Math.hypot(s.x-side*24,s.y-24)>=20));
      const tide=makeVolley(21,phase,turn);
      assert(tide.every(s=>Math.hypot(s.x,s.y-side*30)>=24));
      assert.equal(tide.length,phase===3?21:14);
    }
  }
});

test('ice volumes stay outside the flight path and match repeat visits',()=>{
  assert.equal(polarFloor().geometry,polarFloor().geometry);
  for(let w=17;w<=21;w++) {
    for(const idx of [0,-1,-4,-13]){
      const volumes=[];
      const arena=!!WAVES[w].boss;
      const bank=iceBank(idx,w,arena,(...v)=>volumes.push(v));
      const {position,normal}=bank.geometry.attributes;
      assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
      assert(volumes.length>0);
      for(const [x,y,z,r,h,d] of volumes) {
        assert(Number.isFinite(x+y+z+r+h+d) && r>0 && h>0 && d>0);
        assert(Math.abs(x)-r>(arena?155:77));
      }
      const repeat=[];
      iceBank(idx,w,arena,(...v)=>repeat.push(v)).geometry.dispose();
      assert.deepEqual(repeat,volumes);
      bank.geometry.dispose();
    }
  }
});

test('each hull has a distinct silhouette and moves its own articulated parts',()=>{
  const extents=[];
  for(const build of [buildSkate,buildWeaver,nightjar,coronaEngine]) {
    const rig=build(),root=rig.body??rig;
    const original=new Box3().setFromObject(root).getSize(new Vector3());
    assert(original.x>15 && original.z>4 && original.y>3);
    extents.push(original.toArray().map(Math.round).join('/'));
    let triangles=0,calls=0;
    root.traverse(o=>{
      if(!o.isMesh)return;
      const g=o.geometry;
      for(const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite));
      assert(g.userData.shared && o.material.userData.shared);
      calls++;
      triangles+=g.attributes.position.count/3;
    });
    assert(triangles>4500 && calls<=18);
    if (rig.rotor) {
      rig.animate(1.5,.67,1);
      assert.equal(rig.rotor.rotation.z,.67);
      assert(rig.carriage.position.length()>6);
    } else {
      const wing=root.children.at(-1);
      (rig.animate??root.userData.articulate)(1,.88);
      assert.notEqual(wing.rotation.z,0);
    }
  }
  assert.equal(new Set(extents).size,4);
});

test('Nightjar airbrakes stay clear of both exhausts through the braking cycle',()=>{
  const {body,animate}=nightjar();
  const fins=body.children.filter(o=>o.name==='Nightjar • airbrake');
  assert.equal(fins.length,2);
  const a=new Vector3(),b=new Vector3();
  // Test both the mesh and the edges that cross the nozzle face between
  // vertices. Sample the extremes of the flutter on top of the brake.
  for (const t of [Math.PI/6,Math.PI/2]) for(let i=0;i<=8;i++) {
    animate(t,i/8);
    body.updateMatrixWorld(true);
    for (const fin of fins) {
      const mesh=fin.children[0], pos=mesh.geometry.attributes.position;
      let trailing=false;
      for (let j=0;j<pos.count;j++) {
        a.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld);
        if(a.z> -17)continue;
        trailing=true;
        for(const k of [1,2]) {
          b.fromBufferAttribute(pos,j-j%3+(j+k)%3).applyMatrix4(mesh.matrixWorld);
          if(b.z> -17)b.lerp(a,(b.z+17)/(b.z-a.z));
          assert(Math.hypot(Math.abs(b.x)-16,b.y-1.4)>4.7);
        }
      }
      assert(trailing);
    }
  }
});

test('both Command and Option keys steer without a roll, respect key release and keep touch and pad controls',t=>{
  const win=new EventTarget();
  const doc=Object.assign(new EventTarget(),{
    getElementById:()=>null,body:{classList:{toggle(){}}},
  });
  for(const [key,value] of Object.entries({window:win,document:doc,navigator:{maxTouchPoints:0}})) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key];});
  }
  const input=new Input(new EventTarget());
  const press=(code,opts={})=>win.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,...opts}));
  const up=code=>win.dispatchEvent(Object.assign(new Event('keyup'),{code}));
  input.setTouchEnabled(true);
  for(const side of ['Left','Right']){
    assert(!press('Meta'+side));
    assert(input.boosting&&!input.braking);
    assert(!press('ArrowRight',{metaKey:true}));
    assert(!press('ArrowRight',{metaKey:true,repeat:true}));
    assert(input.moveX===1&&!input.justPressed('RollRight'));
    up('Meta'+side);
    assert(!input.boosting&&input.moveX===0);
    press('Alt'+side);
    assert(input.braking&&!input.boosting);
    up('Alt'+side);assert(!input.braking);
  }
  press('MetaLeft');press('AltRight');win.dispatchEvent(new Event('blur'));
  assert(!input.braking&&!input.boosting);
  input._pressVirtual('Boost',7);assert(input.boosting);input._releaseVirtual('Boost',7);
  input._pressVirtual('Brake',8);assert(input.braking);input._releaseVirtual('Brake',8);
  assert(!input.boosting&&!input.braking);
  assert.match(lessonHint('boost',input),/COMMAND/);
  assert.match(lessonHint('brake',input),/OPTION/);
  input.gamepad.boosting=true;
  assert(input.boosting);
  input.gamepad.braking=true;
  assert(input.braking);
  press('ArrowLeft');up('ArrowLeft');press('ArrowLeft');
  assert(input.justPressed('RollLeft'));
});
