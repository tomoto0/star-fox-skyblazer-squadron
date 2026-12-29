import { CRUISE, BOOST, BRAKE } from '../../src/game/drive.mjs';
import assert from 'node:assert/strict';
import { MeshBasicMaterial } from 'three';
import {
  makeCourse, sectionType, animateCourse, advanceCourse,
  flightLine, courseContact, markScrape, bluffWidth,
} from '../../src/world/course.mjs';
import { buildCourse } from '../../src/world/courseMesh.mjs';

const names = new Set();
const rock = {base:0x363646,top:0xb78153,rim:0xf1ce83};
const bosses = [3,6,9,12,14,16,18,21,26];
const contact = {}, line = {};
let traversals = 0, contacts = 0;
for (let wave=1; wave<=26; wave++) {
  const boss = bosses.includes(wave);
  const course = makeCourse(wave,0,boss);
  names.add(course.name);
  for(const section of course.sections) if(section.open) {
    const frames=section.frames;
    assert.equal(frames[0].floor,-4,course.name+' entry must meet the ground');
    assert.equal(frames.at(-1).floor,-4,course.name+' exit must meet the ground');
    if([9,10,17,24].includes(wave)) {
      assert(frames.some(f=>f.floor>0));
      for(const f of [frames[1],frames[2],frames.at(-2)]) {
        assert(Math.abs(flightLine(course,f.s,{}).floor-f.floor)<1e-7);
      }
    }
  }
  assert.equal(sectionType(0,boss),'runway');
  assert.equal(sectionType(1,boss),'course');
  for (let i=2;i<32;i++) {
    if (boss || !(i%2)) assert.equal(sectionType(i,boss),'scenery');
    else assert.equal(sectionType(i,boss),i%6===3?'fork':'course');
  }
  const root = buildCourse(course,rock,new MeshBasicMaterial({vertexColors:true}));
  assert.equal(root.children.length,course.sections.length);
  if(wave>=14){
    for(const section of course.sections){
      // Narrower mesh sampling on the final approach. Trim, warning
      // lights and collision profiles still share a single transform.
      assert((section.b-section.a)/section.n<=2.75);
      // Static arches and lava cliffs batch their animated surface once.
      const flow=(wave===22 || wave===24) && section===course.sections[0];
      assert.equal(!!section.group.getObjectByName('Cascades and shoreline'),flow);
      assert.equal(section.group.children.length,2+Number(flow)+course.checks.filter(k=>k.section===section).length);
      for(const name of ['Passage','Runway lights']){
        const mesh=section.group.getObjectByName(name);
        assert(mesh && mesh.geometry.attributes.normal.array.every(Number.isFinite));
      }
    }
  }
  if (!course.metal) for (const p of course.sections) {
    assert.ok(p.peaks.length);
    const peak=p.peaks[0];
    assert.ok(courseContact(course,peak.s,peak.x+p.dx,peak.y+p.dy+peak.h-.25,.6,contact));
  }
  root.traverse(node=>{
    if (!node.isMesh) return;
    const g=node.geometry;
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  });
  for (const time of [0,.8,2.55,4.9]) {
    animateCourse(course,time);
    for (const p of course.sections) {
      assert.equal(p.group.position.x,p.dx);
      assert.equal(p.group.position.y,p.dy);
      for (let s=p.a;s<=p.b;s+=3) {
        const {x,y,w,h,rim,floor,edge}=flightLine(course,s,line);
        assert.ok(y>=9 && y<=100 && w>=20 && h>=16);
        // Clear both wingtips and the full control surface at the centre.
        for (const tip of [-10,0,10]) {
          assert.ok(!courseContact(course,s,x+tip,y,2.3,contact),course.name);
        }
        for (const sign of [-1,1]) {
          assert.ok(courseContact(course,s,x+sign*(w+3),y,0,contact));
          assert.ok(!courseContact(course,s,x+sign*(w+edge+10),y,0,contact));
        }
        assert.ok(courseContact(course,s,x,floor-2,0,contact));
        if (!p.open) assert.ok(courseContact(course,s,x,y+h+2,0,contact));
        assert.ok(!courseContact(course,s,x,rim+6,0,contact));
      }
    }
  }
  // At cruise speed, follow the line perceived 250 ms ago while
  // looking 250 ms ahead. Include lateral drift of the moving locks.
  if (wave>=13) {
    const delay=.25, cruise=46, turn=makeCourse(wave,0,boss);
    for(let i=0;i<4;i++){
      for(let s=turn.first;s<turn.last;s+=2){
        const now=2*i+(s-turn.first)/cruise;
        animateCourse(turn,now-delay);
        const target=flightLine(turn,s,{}); // lookahead cancels the distance travelled
        animateCourse(turn,now);
        for (const tip of [-10,0,10])
          assert.ok(!courseContact(turn,s,target.x+tip,target.y,2.3,contact),turn.name+' late wing strike');
      }
    }
  }
  // Hit the wall repeatedly, damage only once per physical section.
  assert.equal(markScrape(course,course.sections[0]),true);
  assert.equal(markScrape(course,course.sections[0]),false);
  assert.equal(course.scrapes,1);
  const first=course.checks[0];
  advanceCourse(course,first.s-1,first.s+1,first.x,first.y,first.x,first.y);
  assert.equal(course.hits,0);
  assert.equal(first.marker.visible,false);

  // Include the ground-level join between an elevated gate and its support.
  // After one push the pilot must be outside the wall, not stuck in a corner.
  const sweep=makeCourse(wave);
  if (sweep.open) {
    const f=sweep.sections[0].frames[4];
    for(const sign of [-1,1]) for (const height of [.14,.35,.73,.88]) {
      const y=f.floor+(f.rim-f.floor)*height;
      const offset=f.w+bluffWidth(f,sign,y);
      assert(courseContact(sweep,f.s,f.x+sign*(offset-.1),y,0,contact));
      assert(!courseContact(sweep,f.s,f.x+sign*(offset+.1),y,0,contact));
    }
  }
  for (const p of sweep.sections) {
    for (let s=p.a;s<=p.b;s+=6) {
      for (let x=-80;x<=80;x+=7) for (let y=4;y<=116;y+=5) {
        if (!courseContact(sweep,s,x,y,2.3,contact)) continue;
        const px=contact.x+.5*Math.sign(contact.x-x);
        const py=Math.max(3.4,contact.y+.5*Math.sign(contact.y-y));
        assert.ok(!courseContact(sweep,s,px,py,2.3,contact),sweep.name+' trapped the pilot');
        contacts++;
      }
    }
  }

  for (const sequence of (boss ? [0] : [0,1,2])) {
    for (const [fps,speed] of [[20,CRUISE*BOOST],[60,46],[120,CRUISE*BRAKE]]) {
      const c=makeCourse(wave,sequence,boss);
      const step=speed/fps;
      let s=c.first-3,score=0,finish=0;
      let {x,y}=flightLine(c,s,line);
      for (let tick=1;s<c.last+step;tick++) {
        const prev=s;
        s+=step;
        animateCourse(c,tick/fps);
        const q=flightLine(c,s,line);
        assert.ok(!courseContact(c,s,q.x,q.y,2.3,contact));
        const reward=advanceCourse(c,prev,s,x,y,q.x,q.y);
        score+=reward?.points??0;
        if (reward?.clean) finish++;
        x=q.x;y=q.y;
      }
      assert.equal(finish,1);
      assert.equal(score,100*c.checks.length+300);
      assert.equal(advanceCourse(c,c.last-5,c.last+1,x,y,x,y),null);
      traversals++;
    }
  }
}
assert.equal(names.size,26);
console.log(`Verified ${names.size} unique wave courses, ${contacts} wall contacts and ${traversals} clean runs at brake, cruise and boost speeds.`);
