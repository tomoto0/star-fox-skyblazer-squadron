import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceDrive, resetDrive, pursuitDepth, BOOST, BRAKE } from '../../src/game/drive.mjs';

for (const fps of [20,30,60,120]) test('Throttle release and charge at '+fps+' Hz',()=>{
  for (const action of ['boosting','braking']) {
    const p={meter:100}, input={[action]:true}, dt=1/fps;
    resetDrive(p);
    for (let i=0;i<fps*2;i++) advanceDrive(p,input,dt);
    const boosting=action==='boosting';
    assert(Math.abs(p.speedFactor-(boosting?BOOST:BRAKE))<.001);
    assert(Math.abs(p.meter-(boosting?40:54))<.001);
    assert.equal(Math.sign(pursuitDepth(-185,p)+185),boosting?1:-1);
    for(let i=0;!p.releaseDrive && i<fps*3;i++) advanceDrive(p,input,dt);
    assert.equal(p.meter,0); assert.equal(p.speedFactor,1); assert.equal(p.drive,0);
    for(let i=0;i<fps;i++) {
      advanceDrive(p,input,dt);
      assert.equal(p.speedFactor,1);
    }
    assert(Math.abs(p.meter-14)<.001);
    advanceDrive(p,{[boosting?'braking':'boosting']:true},dt);
    assert.equal(p.drive,0);
    advanceDrive(p,{},dt);
    advanceDrive(p,input,dt);
    assert.equal(p.drive,boosting?1:-1);
    p.meter=0;
    for(let i=0;i<fps;i++) advanceDrive(p,{},dt,1.35);
    assert(Math.abs(p.meter-18.9)<.001);
    assert.equal(p.speedFactor,1);
  }
});

test('Station keeping preserves the cruise waypoint and near and far passes',()=>{
  for(let z=-480;z<=24;z++) {
    assert.equal(pursuitDepth(z,{speedFactor:1}),z);
    assert(pursuitDepth(z,{speedFactor:BOOST},-115)<=Math.max(-115,z));
    assert(pursuitDepth(z,{speedFactor:BRAKE})>=Math.min(-395,z));
  }
});
