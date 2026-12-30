// The mono PCM bank has 40 ms of silence between cuts. Offsets are in
// milliseconds, relative to decoded time even on 44.1 kHz devices.
export const cuts = {
  tick: [0,142], punch: [182,367], ring: [589,520],
  slam: [1149,640], tear: [1829,644], scrape: [2513,1152],
  arc: [3705,352], roar: [4097,1963], spray: [6100,2788],
};

// Hull crack, fuel ignition and long reactor tail. Times are measured
// against the decoded mono asset, in milliseconds.
export const collapseCuts={fracture:[0,920],fuel:[1690,930],reactor:[3480,3620]};

export function perspective(dx,depth) {
  const range=Math.hypot(dx,depth);
  const far=Math.max(0,Math.min(1,(range-38)/360));
  return {
    pan:Math.max(-.87,Math.min(.87,dx/Math.max(56,range*.68))),
    level:1/(1+far*1.85), cutoff:13800/(1+far*4.8),
    delay:.064*far,
  };
}

// Isolate support fire from the player's feedback. A swarm should never
// consume the slot reserved for a heavy hull or trigger dozens of booms.
export class DamageAudio {
  constructor(engine) {
    this.engine=engine;
    this.sources=new Set();
    this.serial=0;
    this.reset();
  }
  reset() {
    this.next={};
    this.count=this.heavy=0;
    this.end=0;
    for (const s of this.sources) s.stop();
    this.sources.clear();
  }
  async load() {
    const read=name=>this.engine._fetchBuffer('./assets/audio/flight/'+name+'.wav');
    await Promise.all([
      read('damage-30').then(b=>{this.bank=b;}),
      read('collapse-34').then(b=>{this.collapseBank=b;}),
    ]);
  }
  _accept(group,interval) {
    const a=this.engine;
    if (!a.ctx || !a.enabled || a._movie) return false;
    const now=a.ctx.currentTime;
    if(now<(this.next[group]??-1))return false;
    this.next[group]=now+interval;
    return true;
  }
  _start(dx,z,ratio,volume) {
    const p=perspective(dx,z);
    // Stable local variation keeps the combat RNG independent of mute state.
    p.pitch=ratio*(1+.053*Math.sin(++this.serial*2.399963));
    p.level*=volume;
    p.when=this.engine.ctx.currentTime+p.delay;
    return p;
  }
  _cue(name,p,gain,rate=1,delay=0,side=0) {
    const a=this.engine,c=a.ctx;
    const boss=collapseCuts[name],bank=boss?this.collapseBank:this.bank;
    if(!bank && boss){
      this._cue(name==='reactor'?'roar':name==='fuel'?'slam':'tear',p,gain,rate,delay,side);
      return;
    }
    if(!bank){
      const substitute=name==='roar'?'explosionBig':name==='slam'?'explosion':name==='arc'?'shield':'impact';
      a._playSample(substitute,gain*p.level*.65,rate*p.pitch,p.pan,p.delay+delay);
      return;
    }
    // Reserve four slots for the next large hull even under sustained fire.
    if(this.sources.size>=(boss?28:p.priority?24:20))return;
    const [offset,length]=boss??cuts[name],source=c.createBufferSource();
    source.buffer=bank;
    source.playbackRate.value=Math.max(.53,Math.min(2.04,p.pitch*rate));
    const air=c.createBiquadFilter();
    air.type='lowpass';
    air.frequency.value=Math.min(c.sampleRate*.46,p.cutoff);
    air.Q.value=-3;
    const level=c.createGain();
    level.gain.value=gain*p.level;
    let tail=source.connect(air).connect(level);
    if(c.createStereoPanner){
      const pan=c.createStereoPanner();
      pan.pan.value=Math.max(-.94,Math.min(.94,p.pan+side));
      tail=tail.connect(pan);
    }
    tail.connect(a.sfxBus);
    this.sources.add(source);
    source.onended=()=>{this.sources.delete(source);source.disconnect();tail.disconnect();};
    source.start(p.when+delay,offset*.001,length*.001);
  }
  detonate(cue,hull,dx,z,step) {
    if(!this._accept('boss-'+cue,.059))return;
    const core=cue==='reactor';
    const p=this._start(dx,z,.72+.32*hull.pitch,1);
    p.priority=true;
    p.level=Math.max(.66,p.level);
    if(core){
      p.pan*=.46;
      this._cue(cue,p,1.06);
      this.engine._osc('sine',82,p.when,.94,.36,{pan:p.pan,slideTo:27});
    }else{
      p.pan=Math.max(-.92,Math.min(.92,p.pan*1.45));
      this._cue(cue,p,cue==='fuel'?.59:.71,.94+.14*Math.cos(step*2.7));
    }
  }
  hit(hull,dx,z,level,critical,graze,ally=false,core=false) {
    if(!this._accept(ally?'support':'contact',ally?.126:.039))return;
    const a=this.engine;
    const p=this._start(dx,z,hull.pitch*(1+.035*(level-1)),(ally?.42:1)*(.86+level*.095)*(critical?1.19:1));
    const heavy=hull.material==='plate'||hull.material==='girder';
    const edge=graze>.68;
    // Keep the distinct high confirmation of a boss weak point audible
    // over the lower metallic impact.
    if(core)a._osc('triangle',1680,p.when+.012,.103,.21*p.level,{slideTo:920,pan:p.pan});
    if(hull.material==='ceramic'){
      this._cue('arc',p,.46,edge?1.33:1);
      a._osc('sine',1230*p.pitch,p.when,.118,.12*p.level,{slideTo:395,pan:p.pan});
    } else {
      this._cue(edge?'tick':heavy?'ring':'punch',p,edge?.67:.46,edge?1.08:1);
      if(!ally && edge && heavy){
        // A glancing shot excites the whole panel. A ship's long frames
        // ring lower and for longer than the armour of a ground unit.
        this._cue('ring',p,.40,hull.material==='girder'?.85:1.28,.018);
      }else if(!ally && (critical||heavy))this._cue(critical?'tear':'punch',p,.19,1.26,.024);
      const f=edge?3810:heavy?830:2050;
      a._noise(p.when,.089,.20*p.level,'bandpass',f,1.3,{pan:p.pan,freqEnd:f*.53});
      if(edge)a._osc('sine',(heavy?1180:2070)*p.pitch,p.when+.008,.142,.085*p.level,{slideTo:heavy?430:860,pan:p.pan});
    }
    if(!ally)a._osc('sine',(heavy?151:267)*p.pitch,p.when,.13,.17*p.level,{slideTo:64,pan:p.pan});
  }
  rupture(hull,dx,z) {
    if(!this._accept('rupture',.081))return;
    const p=this._start(dx,z,hull.pitch,.91);
    const ion=hull.family==='capacitor';
    this._cue(ion?'arc':'tear',p,.48);
    if(hull.material==='skin'||hull.family==='carrier'){
      this._cue('scrape',p,.24,1.3,.042);
      // The compressor runs down while the burning engine rolls away.
      this.engine._osc('sine',1180*p.pitch,p.when+.028,.48,.082*p.level,
        {slideTo:145,a:.042,pan:p.pan});
    }
  }
  kill(hull,dx,z,heavy,ally,orbit=false) {
    if(!this._accept('kill',0))return;
    const a=this.engine, t=a.ctx.currentTime;
    if(t>=this.end){this.end=t+.11;this.count=this.heavy=0;}
    if(this.count>=3 && (!heavy||this.heavy))return;
    if(heavy)this.heavy++;
    const gain=(ally?.69:1)/(1+this.count++*.55);
    const p=this._start(dx,z,hull.pitch,gain);
    p.priority=heavy;
    const kind=hull.family;
    const ion=kind==='capacitor', short=kind==='scout'||kind==='mine';
    if(orbit)p.cutoff*=.57;
    // First the skin ruptures, then the slower displaced air reaches the
    // cockpit. Most of the energy stays below the radio consonants.
    this._cue(ion?'arc':short?'punch':'slam',p,.59);
    const bass=heavy?83:short?196:122;
    a._osc('sine',bass*p.pitch,p.when,heavy?.88:.43,p.level*(heavy?.48:.34),
      {slideTo:heavy?27:49,pan:p.pan*.67});
    a._noise(p.when+.009,short?.32:heavy?.89:.54,.49*p.level,'lowpass',
      ion?2200:heavy?1340:1850,.8,{pan:p.pan,freqEnd:144});
    if(ion) {
      this._cue('ring',p,.19,1.53,.022);
      this._cue('arc',p,.35,.74,.119,-.14);
      a._osc('sine',1620*p.pitch,p.when+.035,.33,.13*p.level,{slideTo:96,pan:p.pan});
      a._noise(p.when+.031,.34,.29*p.level,'bandpass',4400,2.9,{pan:p.pan,freqEnd:273});
    } else if(short) {
      this._cue(kind==='mine'?'arc':'tear',p,.34,1.15,.034);
      a._playSample('explosion',.27*p.level,p.pitch,p.pan,p.delay+.014);
    } else {
      if(heavy||kind==='ship'||kind==='carrier'||kind==='magazine'){
        this._cue('roar',p,heavy?.82:.54,1.09,.046);
      } else a._playSample('explosion',.43*p.level,.96*p.pitch,p.pan,p.delay+.018);
      if(kind==='armor')this._cue('ring',p,.46,.89,.105);
      if(kind==='ship')this._cue('scrape',p,.55,1.17,.13,-.12);
      if(kind==='carrier'||kind==='turbine')this._cue('tear',p,.4,1.06,.078);
    }
  }
  secondary(hull,dx,z) {
    if(!this._accept('secondary',.071))return;
    const p=this._start(dx,z,hull.pitch,.6);
    if(hull.family==='magazine'){
      this._cue('punch',p,.78,1.17);
      this._cue('tear',p,.37,1.6,.033);
    }else this._cue('slam',p,.55,1.09);
    this.engine._noise(p.when,.26,.46*p.level,'bandpass',860,1,{pan:p.pan,freqEnd:340});
  }
  surface(material,dx,z,major=false) {
    if(material==='orbit'||!this._accept(major?'wreckage':'chip',major?.19:.092))return;
    const p=this._start(dx,z,major?.93:1.16,major?.69:.33);
    const a=this.engine;
    if(material==='water'){
      this._cue('spray',p,major?.99:.72,major?1:1.46,major?.045:0);
    } else if(material==='metal'){
      this._cue('ring',p,.73,1.18);
      this._cue('tick',p,.4,1.52,.024);
    } else if(material==='lava'){
      a._noise(p.when,.54,.61*p.level,'bandpass',1450,1.1,{pan:p.pan,freqEnd:5170,a:.014});
      this._cue('arc',p,.44,.84,.022);
    } else {
      const ice=material==='ice';
      this._cue(ice?'tick':'punch',p,.64,ice?1.4:.78);
      this._cue('tear',p,.37,ice?1.67:.71,.02);
      a._noise(p.when,.23,.62*p.level,'bandpass',ice?2540:612,1.4,{pan:p.pan,freqEnd:ice?943:173});
    }
  }
}
