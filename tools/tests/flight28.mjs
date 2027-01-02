import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { routeCalls } from '../../src/core/radio.mjs';
import { createFlightServer } from '../../server.mjs';
import { WAVES, FREE_THROUGH, FINAL_WAVE } from '../../src/game/waves.js';
import { courseName } from '../../src/world/course.mjs';
import { captureFlight, validCheckpoint, isCheckpoint, restoreCheckpoint, LocalCheckpointRepository } from '../../src/game/checkpoints.js';
import { closestSquared, coverLane, intercepts, clipWorldShot } from '../../src/game/ordnance.mjs';
import { approachDirection, hazardPlan, clearRailWindow } from '../../src/world/hazardPath.mjs';
import { formationDue } from '../../src/game/balance.mjs';
import { fronts, escapeCue, touchesFront } from '../../src/entities/pressureWave.mjs';
import { specials } from '../../src/entities/volley.mjs';

const vec=(x,y,z)=>new Vector3(x,y,z);
test('Clipped weapons and moving ships share only the time before wall contact',()=>{
  const a=vec(0,0,0), b=vec(10,0,0);
  const shot={previous:a,mesh:{position:b}};
  const game={terrain:{_scrollStep:0,traceCourse:()=>null},forEachWorldObstacle(cb){cb(3,0,0,1,1);}};
  assert.equal(clipWorldShot(game,shot),1);
  assert.equal(shot.until,.2);
  assert.equal(b.x,2);
  assert(!intercepts(a,b,vec(2,9,0),vec(2,0,0),1,shot.until));
  assert(intercepts(a,b,vec(1,1,0),vec(1,-9,0),.05,shot.until));
  assert.equal(closestSquared(a,a,vec(0,6,0),a,0),36);
  game.forEachWorldObstacle=()=>{};
  assert.equal(clipWorldShot(game,shot),0);
  assert.equal(shot.until,1);
});

test('NOVA keeps her shot for a clear lane ahead of a live target',()=>{
  const origin=vec(0,40,-40),aim=vec(0,40,-85);
  const ally={z:-75,hidden:0,hp:90,mesh:{visible:true}};
  const b={targetWingmate:ally};
  const g={terrain:{traceCourse:()=>null},forEachWorldObstacle(){}};
  assert(coverLane(g,origin,aim,b,.1,46));
  ally.z=-110;
  assert(!coverLane(g,origin,aim,b,.1,46));
  ally.z=-75;
  ally.hidden=1;
  assert(!coverLane(g,origin,aim,b,.1,46));
  ally.hidden=0;
  g.forEachWorldObstacle=cb=>cb(0,40,-65,5,12);
  assert(!coverLane(g,origin,aim,b,.1,46));
  g.forEachWorldObstacle=()=>{};
  g.terrain.traceCourse=()=>({});
  assert(!coverLane(g,origin,aim,b,.1,46));
});

test('Jet warnings consider lateral drift and the remaining time to cross',()=>{
  const [event]=hazardPlan(22,0);
  const slot={event,scroll:100,ahead:50};
  const pilot={x:30,y:20,vx:-100,vy:0};
  assert.equal(approachDirection(slot,pilot),'→');
  assert.equal(approachDirection(slot,{...pilot,x:-30,vx:100}),'←');
  assert.equal(approachDirection(slot,{...pilot,vx:0}),'◎');
  assert.equal(approachDirection(slot,{...pilot,x:0,y:70,vx:0,vy:-50}),'↑');
  // A simultaneous bank takes this descent clear of the jet.
  assert.equal(approachDirection(slot,{...pilot,x:0,y:70,vx:-100,vy:-50}),'◎');
  assert.equal(approachDirection({...slot,ahead:2},pilot),'◎');
});

test('Close rail shots leave time to react even at full boost',()=>{
  assert(!clearRailWindow([],75,0,101.2,192));
  assert(clearRailWindow([],92,0,101.2,192));
  assert(clearRailWindow([],75,0,19.3,192));
});

test('Radio and supplies cannot mask an imminent formation from the ambush director',()=>{
  const events=['say','rings','pick','taskforce'].map((kind,i)=>({kind,t:10+i*.3}));
  assert(formationDue(events,1,10));
  assert(!formationDue(events,0,9));
  assert(!formationDue(events,4,10));
});

test('Late boss cues select a reachable gap within the flight envelope',()=>{
  const bounds={x:155,yMin:3.4,yMax:118};
  for (const wave of [6,12,21,26]) {
    const {paths,radius}=fronts[wave];
    const shape=paths();
    for (const x of [-155,-62,0,76,155]) for(const y of [3.4,18,68,118]) {
      const cue=escapeCue(wave,{x,y},bounds);
      const dx=cue.includes('LEFT')?-18:cue.includes('RIGHT')?18:0;
      const dy=cue.includes('CLIMB')?16:cue.includes('DIVE')?-16:0;
      assert(Math.abs(x+dx)<=bounds.x && y+dy>=bounds.yMin && y+dy<=bounds.yMax);
      assert(!touchesFront(shape,dx,dy,radius+2.3+3));
    }
    if (wave>=21) assert(specials[wave].warm>=1.6 && specials[wave].rest>=5.15);
  }
});

test('Wave 12 handoff preserves the boss bonus and pre-upgrade state across reload',async()=>{
  const storage=new Map();
  const repo=new LocalCheckpointRepository({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)});
  const game={state:'waveclear',runMode:'standard',wave:12,hp:37,score:122300,lives:1,
    _rollHinted:true,_siphonKills:3,maxCombo:19,ringMaxHpBonus:0,upgradeRanks:{},
    stats:{kills:2,shots:10,hits:7,rings:1},player:{meter:30,bombs:2},
    wingmates:{list:['VEGA','KIT','NOVA'].map(name=>({name,hp:81,hidden:0,fireCd:1,bombCd:2,specialCd:3}))},
    _recomputeBuild(){}};
  assert(!isCheckpoint(game.runMode,12));
  const record=captureFlight(game);
  assert(record.pendingArmory && validCheckpoint(record));
  assert(!validCheckpoint({...record,clearedWave:15}));
  await repo.write(record);
  game.hp=100;
  game.score=0;
  restoreCheckpoint(game,(await repo.readAll())[0]);
  assert.equal(game.hp,37);
  assert.equal(game.score,122300);
  assert.equal(game.wave,13);
  repo.clear();
  assert.deepEqual(await repo.readAll(),[]);
});

test('Guest distribution excludes all paid scripts, landmarks, bosses, movie and private files',async t=>{
  assert.equal(FREE_THROUGH,12);
  assert.equal(FINAL_WAVE,26);
  const server=await createFlightServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const bundle=await fetch(origin+'/api/play.js');
  assert.match(bundle.headers.get('cache-control'),/private.*no-store/);
  assert.match(bundle.headers.get('vary'),/Cookie/);
  const code=await bundle.text();
  for(const encoding of ['gzip','deflate','identity']){
    const response=await fetch(origin+'/api/play.js',{headers:{'Accept-Encoding':encoding}});
    assert.equal(response.headers.get('content-encoding'),encoding==='identity'?null:encoding);
    assert.match(response.headers.get('vary'),/Accept-Encoding/);
    assert.equal(await response.text(),code);
  }
  const html=await (await fetch(origin+'/')).text();
  assert.match(html,/id="opening-skip">SKIP/);
  assert.match(html,/Add to Home Screen/);
  assert.match(html,/id="btn-hud-exit"/);
  const opening=await (await fetch(origin+'/opening.js')).text();
  assert.match(opening,/squadron-flight[.]mp4/);
  // A 60 fps track has a larger sample table. Check both codecs in the
  // front-loaded metadata, before the first media payload.
  const teaser=await fetch(origin+'/assets/video/squadron-flight.mp4',{headers:{Range:'bytes=0-262143'}});
  assert.equal(teaser.status,206);
  assert.equal(teaser.headers.get('content-type'),'video/mp4');
  const mp4=Buffer.from(await teaser.arrayBuffer());
  assert.equal(mp4.length,262144);
  const moov=mp4.indexOf('moov'),mdat=mp4.indexOf('mdat');
  assert(moov>0 && mdat>moov);
  const metadata=mp4.subarray(moov,mdat);
  assert(metadata.includes('avc1') && metadata.includes('mp4a'));
  assert.equal((await fetch(origin+'/assets/video/squadron-flight.jpg',{method:'HEAD'})).status,200);
  assert.equal((await fetch(origin+'/dist/play.js')).status,404);
  for (const secret of ['ZENITH ARK DOWN','RIFT SIGNATURE COLLAPSED','skyblazer_ending_movie.mp4','ending_majestic.mp3']) {
    assert(!code.includes(secret) && !html.includes(secret),secret);
  }
  for (let i=1;i<=26;i++) {
    assert.equal(code.includes(courseName(i)),i<=12);
    const cue=routeCalls[i];
    assert.equal(code.includes(cue.text),i<=12);
    assert.equal(code.includes(cue.id),i<=12);
    const response=await fetch(origin+'/assets/audio/squad/'+cue.id+'.mp3');
    assert.equal(response.status,i<=12?200:401,cue.id);
    await response.arrayBuffer();
  }
  for (const wave of [14,16,18,21,26]) {
    for (const text of [WAVES[wave].boss,specials[wave].name,fronts[wave].name]) assert(!code.includes(text),text);
  }
  for(const path of ['/src/game/waves.js','/src/main.js','/assets/../server/schema.sql','/server.mjs','/.env',
      '/tools/tests/flight28.mjs','/assets/video/Skyblazer_ending_movie.mp4','/node_modules/stripe/package.json']) {
    assert.equal((await fetch(origin+path)).status,404,path);
  }
  for(const path of ['/api/media','/assets/video/skyblazer_ending_movie.mp4','/assets/concept/zone_ice.jpg',
      '/assets/audio/music/umbra.mp3','/assets/audio/squad/nova-wave13.mp3','/api/waves/13','/api/waves/26']) {
    assert.equal((await fetch(origin+path,{headers:{Range:'bytes=0-3'}})).status,401,path);
  }
  for (const path of ['/','/css/access.css','/assets/concept/menu_sortie.jpg','/assets/audio/squad/vega-wave12.mp3']) {
    assert.equal((await fetch(origin+path)).status,200,path);
  }
});
