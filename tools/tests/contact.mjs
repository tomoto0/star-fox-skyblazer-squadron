// Run from the project directory using node tools/tests/contact.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { runInNewContext } from 'node:vm';

// The game uses native browser modules while package.json selects CommonJS.
const source = readFileSync(new URL('../../src/core/util.js',import.meta.url),'utf8');
const code = source.slice(source.indexOf('export function sweptContact('),source.indexOf('\n}',source.indexOf('export function sweptContact('))+2);
const sweep = runInNewContext('('+code.replace('export ','')+')', {clamp:(n,l,h)=>Math.min(h,Math.max(l,n))});
for(const rate of [20,30,60,120]) {
  const step = 520/rate;
  for(const sign of [1,-1]){
    const start = new Vector3(2,3,sign*step/2);
    const end = new Vector3(2,3,-sign*step/2);
    const pos = new Vector3(2,3,0);
    const out = new Vector3();
    assert(!sweep(start,end,new Vector3(10,3,0),1,out));
    assert(!sweep(start,end,new Vector3(2,3,sign*step),1,out));
    assert(sweep(start,end,pos,1,end));
    assert(end.distanceTo(pos)<1e-8);
    assert(sweep(end,end,pos,1,out));
    assert(!sweep(end,end,start,1,out));
  }
}
console.log('Passed collision checks at 20, 30, 60 and 120 Hz');
