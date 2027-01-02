import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {PerspectiveCamera} from 'three';
import {Input} from '../../src/core/input.js';
import {overlay} from '../../src/duel/hud.mjs';
import {fly} from '../../src/duel/flight.mjs';

// Skip only the browser-only terrain texture and WebGL setup. Run the real
// controller, input manager, HUD, match and drive on a fixed camera.
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    if(id==='./view.mjs' && ctx.parentURL.endsWith('/duel/controller.mjs')){
      return {shortCircuit:true,url:'data:text/javascript,export class DuelView {constructor(g){this.camera=g.camera} update(){} dispose(){}}'};
    }
    return next(id,ctx);
  }
`));
const {AirDuel}=await import('../../src/duel/controller.mjs');

function element(dataset={}){
  return Object.assign(new EventTarget(),{dataset,style:{},classList:{toggle(){},add(){},remove(){}},
    setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},querySelector(){},replaceChildren(){}});
}
const send=(el,type,data={})=>el.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),data));
const press=(button,pointerId=1)=>send(button,'pointerdown',{pointerId,button:0});

async function flight(t,touch=false){
  const root=element(),pad=element(),stick=element(),win=new EventTarget();
  const nodes={'air-duel':root,'ad-modal':element(),'touch-controls':pad,'touch-stick':stick};
  const doc=Object.assign(new EventTarget(),{body:element(),getElementById:id=>nodes[id]});
  for(const [name,value] of Object.entries({document:doc,window:win,navigator:{maxTouchPoints:touch?5:0},innerHeight:720})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
  }
  const touchButtons=['Boost','Brake','RollLeft','RollRight'].map(touch=>element({touch}));
  pad.querySelectorAll=()=>touchButtons;
  root.querySelectorAll=()=>[...root.innerHTML.matchAll(/data-ui="(\w+)"/g)].map(([,ui])=>{
    const node=element({ui});
    if(ui==='throttle')node.children=[...root.innerHTML.matchAll(/data-throttle="(\w+)"/g)].map(([,throttle])=>element({throttle}));
    return node;
  });
  const input=new Input(element());
  const d=new AirDuel({input,settings:{},camera:new PerspectiveCamera(),career:{data:{ships:['skyblazer']}}});
  d.ship='skyblazer';
  await d.start();
  assert.equal(d.phase,'ready');
  d.update(3);
  const tick=(dt=1/30)=>{d.update(dt);input.endFrame();};
  const key=(code,down)=>send(win,down?'keydown':'keyup',{code});
  const [boost,brake,left,right]=touch?touchButtons:d.hud.throttle.children;
  return {d,input,tick,key,boost,brake,left,right,p:d.match.pilot,hud:d.hud};
}

test('Air Duel uses the same throttle keys as the campaign and keeps pad controls',async t=>{
  const {input,key,p,hud,boost,brake,tick,d}=await flight(t);
  assert.match(d.root.innerHTML,/<kbd>⌘ CMD<\/kbd>/);
  assert.match(d.root.innerHTML,/<kbd>⌥ OPT<\/kbd>/);
  assert.equal(hud.mode.textContent,'CRUISE');
  assert.equal(hud.charge.textContent,'100%');
  assert.equal(hud.factor.textContent,'1.00×');
  for(const code of ['ShiftLeft','ShiftRight','KeyX']){
    key(code,true);tick();
    assert(!input.boosting&&!input.braking);
    assert.equal(p.drive,0,code);
    assert.equal(p.meter,100);
    assert.equal(hud.mode.textContent,'CRUISE');
    key(code,false);tick();
  }
  for(const code of ['MetaLeft','MetaRight','AltLeft','AltRight']){
    const accelerating=code.startsWith('Meta');
    key(code,true);tick();
    assert.equal(input.boosting,accelerating);
    assert.equal(input.braking,!accelerating);
    assert.equal(p.drive,accelerating?1:-1,code);
    assert.equal((accelerating?boost:brake)['aria-pressed'],'true');
    assert.equal(hud.mode.textContent,accelerating?'BOOST':'BRAKE');
    assert.equal(hud.factor.textContent,p.speedFactor.toFixed(2)+'×');
    assert.equal(hud.charge.textContent,Math.round(p.meter)+'%');
    key(code,false);tick();
    assert.equal(p.drive,0);
    assert.equal(hud.mode.textContent,'CRUISE');
  }
  input.gamepad.boosting=true;tick();assert.equal(p.drive,1);
  input.gamepad.boosting=false;input.gamepad.braking=true;tick();assert.equal(p.drive,-1);
  input.gamepad.braking=false;tick();assert.equal(p.drive,0);
  const guide=overlay({phase:'guide',g:d.g});
  assert.match(guide,/⌘ COMMAND · BOOST/);
  assert.match(guide,/⌥ OPTION · BRAKE/);
  assert.doesNotMatch(guide,/SHIFT|X \/ ⌥/);
});

test('Overlapping sources respect drive priority and cannot leak past match end',async t=>{
  const {d,boost,brake,p,input,key,tick}=await flight(t);
  press(brake);key('MetaRight',true);tick();
  assert.equal(p.drive,1);assert.equal(boost['aria-pressed'],'true');
  key('MetaRight',false);tick();
  assert.equal(p.drive,-1);assert.equal(brake['aria-pressed'],'true');
  key('AltLeft',true);send(window,'pointerup',{pointerId:1});tick();assert.equal(p.drive,-1);
  press(boost);d.match.ace.hp=0;tick();
  assert.equal(d.phase,'finish');assert(!input.down('AltLeft'));
  assert(d.hud.throttle.hidden);assert.equal(boost['aria-pressed'],'false');
  await d.start();d.update(3);tick();
  assert.equal(d.match.pilot.drive,0);
});

test('Holding a HUD button leaves steering neutral; outside release, cancellation and capture loss clear it',async t=>{
  const {boost,brake,p,input,key,tick}=await flight(t);
  Object.assign(input.mouse,{active:true,nx:1,ny:-1});
  send(boost,'pointerenter');tick();
  assert.equal(p.turn,0);assert.equal(p.lift,0);
  assert.equal(press(boost),false);
  input.mouse.active=true;tick();
  assert.equal(p.drive,1);assert.equal(p.turn,0);assert.equal(p.lift,0);assert.equal(p.shots,0);
  send(window,'pointerup',{pointerId:2});tick();assert.equal(p.drive,1);
  key('KeyD',true);tick();assert(p.turn>0);
  key('KeyD',false);send(window,'pointerup',{pointerId:1});tick();
  assert.equal(p.drive,0);assert.equal(boost['aria-pressed'],'false');
  for(const type of ['pointercancel','lostpointercapture']){
    press(brake);tick();assert.equal(p.drive,-1);
    send(type==='pointercancel'?window:brake,type,{pointerId:1});tick();
    assert.equal(p.drive,0);assert.equal(brake['aria-pressed'],'false');
  }
});

test('Empty drive waits for neutral; pause, tab blur and exit never latch a held input',async t=>{
  const {boost,brake,p,hud,d,key,tick}=await flight(t);
  p.meter=.5;press(boost);tick();tick();
  assert.equal(hud.mode.textContent,'RELEASE');assert.equal(p.drive,0);
  send(window,'pointerup',{pointerId:1});tick();
  assert.equal(hud.mode.textContent,'CRUISE');assert(p.meter>0);
  window.addEventListener('blur',()=>d.pause()); // same path as Game.onTabHidden
  for(const pause of [()=>d.pause(),()=>send(window,'blur'),()=>d.action('quit')]){
    p.meter=100;press(brake);key('AltRight',true);tick();assert.equal(p.drive,-1);
    pause();assert(hud.throttle.hidden);assert.equal(brake['aria-pressed'],'false');
    key('MetaRight',true);
    d.action(d.phase==='leave'?'cancel':'resume');tick();
    assert(!hud.throttle.hidden);assert.equal(p.drive,0);assert.equal(hud.mode.textContent,'CRUISE');
  }
});

test('Touch uses the original pad, no duplicate throttle buttons or desktop hints',async t=>{
  const {d,input,hud,p,boost,brake,tick}=await flight(t,true);
  assert(input.touch.enabled&&input.firing);
  assert(!hud.throttle);
  assert.doesNotMatch(d.root.innerHTML,/data-throttle|<kbd>/);
  const guide=overlay({phase:'guide',g:d.g});
  assert.doesNotMatch(guide,/SHIFT|WASD|⌘|⌥|X · BRAKE|C · LOCK/);
  assert.match(guide,/BOOST/);assert.match(guide,/BRAKE/);
  press(boost);tick();assert.equal(p.drive,1);
  send(boost,'pointerup',{pointerId:1});tick();assert.equal(p.drive,0);
  press(brake);tick();assert.equal(p.drive,-1);
  d.pause();d.resume();tick();assert.equal(p.drive,0);
});

const tap=(key,code)=>{key(code,true);key(code,false);};

test('Q/E turn once per press, with one fresh direction accepted in the last 75 ms',async t=>{
  const {d,p,input,key,tick}=await flight(t);
  const rolls=[];
  d.match.fx=(event,s)=>{if(event==='roll'&&s===p)rolls.push(s.roll);};
  key('KeyQ',true);tick(.01);
  assert.equal(p.roll,-1);assert.equal(p.rollTime,.62);assert.equal(p.rollCd,.62);
  tick(.544);tap(key,'KeyE');tick(.01); // 76 ms left when sampled, not 66 ms.
  send(window,'keydown',{code:'KeyQ',repeat:true});tick(.07);
  assert.equal(p.rollTime,0);assert.equal(p.rollCd,0);assert(input.down('KeyQ'));
  assert.deepEqual(rolls,[-1]);
  key('KeyQ',false);tap(key,'KeyE');tick(.01);
  assert.equal(p.rollTime,.62);assert.equal(p.roll,1);
  tick(.55);tap(key,'KeyE');tick(.01);tap(key,'KeyQ');tick(.01);
  assert.equal(p.roll,1);assert(p.rollTime>0);
  tick(.06); // The edge must survive multiple physics steps, not a whole extra cooldown.
  assert.equal(p.roll,-1);assert(p.rollTime>.59);
  tick(.66);assert.equal(p.rollTime,0);
  assert.deepEqual(rolls,[-1,1,-1]);
});

test('A/D and arrows require two taps in the same direction within 250 ms',async t=>{
  const {p,key,tick}=await flight(t);
  let now=1000;
  t.mock.method(performance,'now',()=>now);
  const at=(code,delay)=>{now+=delay;tap(key,code);tick(.01);};
  at('KeyA',0);at('KeyD',50);at('KeyD',251);
  assert.equal(p.rollTime,0);
  for(const [code,dir] of [['KeyA',-1],['KeyD',1],['ArrowLeft',-1],['ArrowRight',1]]){
    at(code,800);assert.equal(p.rollTime,0);
    at(code,250);assert.equal(p.rollTime,.62);assert.equal(p.roll,dir);
    tick(.65);assert.equal(p.rollTime,0);
  }
  at('KeyA',800);at('ArrowLeft',100);assert.equal(p.roll,-1);assert.equal(p.rollTime,.62);
});

test('LB/RB are rising edges and holding either bumper never chains a second roll',async t=>{
  const {p,input,tick}=await flight(t);
  const pad={connected:true,buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0]};
  navigator.getGamepads=()=>[pad];
  for(const [index,dir] of [[4,-1],[5,1]]){
    pad.buttons[index].pressed=true;input.pollGamepad();tick(.01);
    assert.equal(p.rollTime,.62);assert.equal(p.roll,dir);
    for(let i=0;i<22;i++){input.pollGamepad();tick();}
    assert.equal(p.rollTime,0);
    pad.buttons[index].pressed=false;input.pollGamepad();tick();
  }
});

test('Touch ROLL buttons work in either direction, including while holding Boost',async t=>{
  const {p,left,right,boost,tick}=await flight(t,true);
  press(boost,1);
  for(const [button,dir] of [[left,-1],[right,1]]){
    press(button,2);tick(.01);
    assert.equal(p.drive,1);assert.equal(p.roll,dir);assert.equal(p.rollTime,.62);
    tick(.56);tick(.09);assert.equal(p.rollTime,0);
    send(button,'pointerup',{pointerId:2});
  }
});

test('No pending roll or half double tap crosses pause, exit confirmation, countdown or a new match',async t=>{
  const {d,key,tick}=await flight(t);
  t.mock.method(performance,'now',()=>1000);
  for(const action of ['pause','quit']){
    const p=d.match.pilot;
    tap(key,'KeyE');tick(.01);tick(.56);
    tap(key,'KeyQ');tap(key,'KeyA');tick(.01);
    assert.equal(p.queuedRoll,-1);
    d.action(action);tap(key,'KeyD');d.action(action==='pause'?'resume':'cancel');
    assert.equal(p.queuedRoll,0);assert(p.rollTime>0);
    tap(key,action==='pause'?'KeyA':'KeyD');tick(.08);assert.equal(p.rollTime,0);
  }
  tap(key,'ArrowLeft');await d.start();
  tap(key,'ArrowLeft');tick(3);
  tap(key,'ArrowLeft');tick(.01);assert.equal(d.match.pilot.rollTime,0);
});

test('Thorne retains a 1.16 s cooldown and cannot queue a player-style follow-up',async t=>{
  const {d}=await flight(t);
  const m=d.match,e=m.ace;
  fly(e,{roll:1},.01,m);assert.equal(e.rollCd,1.16);assert.equal(e.rollTime,.62);
  fly(e,{},.56,m);fly(e,{roll:-1},.07,m);
  assert.equal(e.rollTime,0);assert(e.rollCd>.5);
  fly(e,{},.55,m);assert.equal(e.rollTime,0);
  fly(e,{roll:-1},.01,m);assert.equal(e.roll,-1);assert.equal(e.rollTime,.62);
});

test('Only a pilot deflection uses the callout; terrain warnings keep their own slot',async t=>{
  const {d,hud,p}=await flight(t);
  d.match.time=1;d.match.ace.deflectTime=.45;p.warning=true;
  hud.update(d);assert.equal(hud.call.textContent,'');
  p.deflectTime=.45;hud.update(d);
  assert.equal(hud.call.textContent,'DEFLECT!');assert.equal(hud.warning.textContent,'RETURN TO AIRSPACE');
  p.deflectTime=0;hud.update(d);assert.equal(hud.call.textContent,'');
  const guide=overlay({phase:'guide',g:d.g});
  assert.match(guide,/Q \/ E · ROLL/);assert.match(guide,/LB \/ RB/);
  assert.match(guide,/double-tap A\/D or ←\/→ in the same direction/i);
  assert.match(guide,/reflect lasers and missiles/i);
  const touch=overlay({phase:'guide',g:{input:{touch:{capable:true}}}});
  assert.match(touch,/ROLL/);assert.match(touch,/reflect lasers and missiles/i);
  assert.doesNotMatch(touch,/Q \/ E|LB \/ RB|A\/D|←|→|double-tap/i);
});
