import test from 'node:test';
import assert from 'node:assert/strict';
import {Triangle,Vector3} from 'three';
import {atoll} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {trace,fly} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {landforms} from '../../src/duel/relief.mjs';
import {coastMask} from '../../src/duel/shore.mjs';
import {FighterShop,fighterPrice} from '../../src/ui/fighterShop.mjs';
import {ArenaShop} from '../../src/ui/arenaShop.mjs';
import {arenaPrices,fighterPrices} from '../../server/products.mjs';

test('The catalogue stays in USD when the pilot changes checkout currency',()=>{
  const expected={usd:'US$1.49',jpy:'¥150',eur:'€1.19',gbp:'£1.19'};
  const ship={id:'phantom',name:'Phantom X'};
  const desk={account:{orders:{},pilot:{}}};
  const access={account:{fighterPrices,arenaPrices},game:{career:{ui:desk}}};
  const arenas=new ArenaShop(access);
  for(const [currency,amount] of Object.entries(expected)){
    access.currency=currency;
    assert.equal(arenas.quote(),expected.usd);
    assert.equal(fighterPrice(currency,arenaPrices[currency]),amount);
    const shop=new FighterShop(access);
    desk.confirm=null;
    assert.ok(shop.controls(ship,'').includes(expected.usd));
    desk.confirm='stripe';
    const form=shop.controls(ship,'');
    assert.equal(form.match(/type="radio"/g).length,4);
    assert.ok(form.includes('value="'+currency+'" checked'));
    assert.ok(form.includes('Pay '+amount+' with Stripe'));
  }
});

for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
  const t=map.ridges.find(r=>r.axis);
  const center=new Vector3(t.x,t.y,t.z);
  const side=t.axis==='x'?'z':'x';
  test(map.id+' has a closed rock mesh. Walls block fire and hulls at the visible surface',()=>{
    const shapes=landforms(map);
    for(const {index} of shapes){
      const counts=new Map();
      for(let i=0;i<index.length;i+=3){
        for(let j=0;j<3;j++){
          const a=index[i+j],b=index[i+(j+1)%3];
          const key=Math.min(a,b)+'/'+Math.max(a,b);
          counts.set(key,(counts.get(key)||0)+1);
        }
      }
      for(const n of counts.values())assert.equal(n,2);
    }
    const {vertices,index}=shapes.find(s=>s.spec===t);
    for(const sign of [-1,1]){
      const end=center.clone();
      end[side]+=sign*t.width*1.4;
      const hit={point:new Vector3(),normal:new Vector3()};
      const shot=trace(map,center,end,0,hit);
      const hull=trace(map,center,end,3.2);
      assert.ok(0<hull && hull<shot && shot<1);
      assert.ok(hit.normal[side]*sign<0);
      const tri=new Triangle(),nearest=new Vector3();
      let distance=Infinity;
      for(let i=0;i<index.length;i+=3){
        tri.set(vertices[index[i]].p,vertices[index[i+1]].p,vertices[index[i+2]].p);
        distance=Math.min(distance,tri.closestPointToPoint(hit.point,nearest).distanceTo(hit.point));
      }
      assert.ok(distance<1e-6);
    }
  });
  test(map.id+' allows boosted passes in both directions and guides a rival through the exit',()=>{
    for(const sign of [-1,1]){
      const m=new DuelMatch(map),p=m.pilot,dir=new Vector3();
      dir[t.axis]=sign;
      p.pos.copy(center).addScaledVector(dir,-t.halfLength-80);
      const end=center.clone().addScaledVector(dir,t.halfLength+80);
      assert.equal(trace(map,p.pos,end,20),Infinity);
      p.q.setFromUnitVectors(p.forward,dir);
      // Stop 80 units past the exit, before distant rocks or boundary assistance.
      const clear=()=>(p.pos[t.axis]-end[t.axis])*sign>=0;
      for(let i=0;i<290&&!clear();i++)fly(p,{boosting:true},1/90,m);
      assert.ok(clear());
      assert.equal(p.crashes,0);
      const rival=m.ace;
      rival.pos.copy(center);
      rival.q.setFromUnitVectors(rival.forward,dir);
      fly(rival,{},0,m);
      p.pos.copy(center).addScaledVector(dir,-70);
      const command=m.ai.command(m,rival,p);
      assert.equal(m.ai.mode,'tunnel');
      assert.ok(Math.hypot(command.x,command.y)<1e-5);
    }
  });
  if(map.base!=='space')test(map.id+' casts shade inside the tunnel without foaming across the channel',()=>{
    const tex=coastMask(map,[.25,0,-1]);
    const {width,data}=tex.image;
    const px=v=>Math.floor(width*(.5+v/(map.radius*2.4)));
    const i=(px(t.x)+px(t.z)*width)*4;
    assert.deepEqual([...data.slice(i,i+3)],[255,0,255]);
    tex.dispose();
  });
}
