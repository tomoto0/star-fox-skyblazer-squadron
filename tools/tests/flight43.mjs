import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../../src/ui/hud.js';
import { audio } from '../../src/core/audio.js';
import { radio, lossCall } from '../../src/core/radio.mjs';
import { cloudBank } from '../../src/world/skyMeshes.mjs';
import { landform, wrapScarp } from '../../src/world/landforms.mjs';
import { parts } from '../../src/refit/escarpmentsData.mjs';

test('Game Over interrupts chatter, allows exactly one pilot and cancels cleanly on restart', t=>{
  const panel=new Map();
  const previous=globalThis.document;
  globalThis.document={getElementById(id){
    if(!panel.has(id))panel.set(id,{dataset:{},classList:{add(){},remove(){}}});
    return panel.get(id);
  }};
  t.after(()=>{ if(previous)globalThis.document=previous; else delete globalThis.document; });
  const started=[],ended=[];
  t.mock.method(audio,'speak',line=>started.push(line.cue.id));
  const hud=Object.assign(Object.create(Hud.prototype),{
    el:{dlg:document.getElementById('dialogue')}, _dlgQueue:[],
    onTransmissionEnd:cue=>ended.push(cue.id),
  });
  const cues=[...radio.values()].filter(c=>c.event==='loss');
  for(const cue of cues) {
    hud.clearDialogue();
    hud.say('KIT','Battle chatter',2);
    hud.lastTransmission(cue);
    hud.say('NOVA','A late warning',1,true);
    assert.equal(hud._dlgQueue.length,1);
    assert.equal(panel.get('go-pilot').textContent,cue.who);
    assert.equal(panel.get('go-line').textContent,cue.text);
    assert(panel.get('go-portrait').src.includes(cue.who.toLowerCase()));
    hud.update(.26);
    hud.update(.01);
    hud.update(cue.duration-.03);
    assert.equal(hud._dlgActive.cue,cue);
    assert(!ended.includes(cue.id));
    for(let i=0;i<6;i++)hud.update(.75);
    assert.equal(hud.radioBusy,false);
  }
  assert.equal(started.length,9);
  assert.deepEqual(started,cues.map(c=>c.id));
  assert.deepEqual(ended,started);

  hud.lastTransmission(lossCall());
  hud.update(.06);
  hud.clearDialogue();
  hud.update(4);
  assert.equal(started.length,9);
  hud.lastTransmission(lossCall());
  hud.update(.26);
  hud.update(.01);
  hud.clearDialogue();
  hud.update(4);
  assert.equal(started.length,10);
  assert.equal(ended.length,9);
  hud.say('KIT','New flight',2);
  assert.equal(hud._dlgQueue.length,1);
});

test('Rock relief follows both sides of a cylinder, including its UV seam',()=>{
  const slices=35,levels=26,r=38,h=85;
  const surface={xyz:[],rgb:[],uv:[],index:[]};
  for(let i=0;i<=levels;i++)for(let j=0;j<=slices;j++){
    const a=j*2*Math.PI/slices;
    surface.xyz.push(r*Math.cos(a),h*i/levels,r*Math.sin(a));
    surface.rgb.push(.4,.3,.2);
    surface.uv.push(j/slices,i/levels);
  }
  const base=surface.xyz.length/3;
  assert.equal(Object.keys(parts).length,4);
  for(const name of Object.keys(parts))for(const right of [true,false]){
    const g=structuredClone(surface);
    wrapScarp(g,name,'river',0,slices,levels,r,h,0,right);
    const geo=landform(name);
    assert.equal(geo,landform(name));
    assert.equal(g.index.length,geo.index.count);
    assert(g.index.every(i=>i>=base && i<g.xyz.length/3));
    assert.equal(g.uv.length,g.xyz.length*2/3);
    assert.equal(g.rgb.length,g.xyz.length);
    assert(g.rgb.every(Number.isFinite) && g.uv.every(Number.isFinite));
    let behind=0,front=0;
    for(let i=base*3;i<g.xyz.length;i+=3){
      const x=g.xyz[i],y=g.xyz[i+1],z=g.xyz[i+2];
      const offset=Math.hypot(x,z)-r;
      assert(offset>-2.25 && offset<3.58);
      assert(y>0 && y<h);
      assert(right?x<0:x>0);
      if(offset<0)behind++;else front++;
    }
    assert(behind && front);
  }
});

test('Sunlight across each cloud varies with lobe thickness and direction',()=>{
  for (const type of ['tower','cumulus','streets','lens']){
    const g=cloudBank(2.4,38,type);
    const {transmission,position}=g.attributes;
    assert.equal(transmission.count,position.count);
    assert(transmission.normalized);
    assert(transmission.array.some(v=>v<60));
    assert(transmission.array.some(v=>v>240));
    assert(transmission.array.some((v,i)=>i%3===0 && Math.abs(v-transmission.array[i+2])>90));
    g.dispose();
  }
});
