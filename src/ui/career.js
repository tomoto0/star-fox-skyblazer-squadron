import { checkIn, choices, configure, dayKey, untilReset, freshCareer, MEDALS, recordWave, reward, shipById } from '../game/career.mjs';
import { request } from './access.js';
import { PilotDesk } from './pilotDesk.js';

const deviceKey='skyblazer.device-career.v1';
const messageOf=error=>error.status ? error.message : 'Pilot network unavailable. Please retry.';

export class PilotCareer {
  constructor(access) {
    this.access=access;
    this.pilot=access?.account.pilot;
    this.device=__SKY_SITES__ || access?.account.accounts===false;
    this.enabled=this.device || !!this.pilot;
    this.data=freshCareer();
    this.pending=Promise.resolve();
    this.offset=0;
    this.paid=false;
    this.orders={};
    this.callsign=null;
  }
  static async connect(access) {
    const account=new PilotCareer(access);
    if (account.enabled) await account.refresh().catch(()=>{});
    return account;
  }
  get gifts() { return choices(this.data,this.paid); }
  get time() { return Date.now()+this.offset; }
  attach(game) {
    this.game=game;
    game.career=this;
    game.sortie.fighter=this.data.selected;
    this.ui=new PilotDesk(this);
    if (this.granted) this.notify('Day '+this.data.days+'  ·  '+reward(this.data.days).label+' received');
    if (this.problem) this.notify(this.problem);
    const refresh=()=>{
      clearTimeout(this.dailyTimer);
      if (document.hidden || !this.enabled) return;
      const now=this.time;
      if (!this.data.date || dayKey(now)>this.data.date) {
        this.refresh().then(refresh,()=>{this.dailyTimer=setTimeout(refresh,60000);});
        return;
      }
      // Wake just past the UTC boundary indicated by the visible countdown.
      this.dailyTimer=setTimeout(refresh,untilReset(now)+100);
    };
    document.addEventListener('visibilitychange',refresh);
    refresh();
  }
  notify(message) {
    const toast=document.getElementById('pilot-toast');
    toast.textContent=message;
    toast.hidden=false;
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>{toast.hidden=true;},4300);
  }
  refresh() {
    if (!this.refreshing) this.refreshing=this.send({action:'check-in'}).finally(()=>{this.refreshing=null;});
    return this.refreshing;
  }
  // Device-only editions never import progress into account balances or the world board.
  local(input) {
    const now=Date.now();
    let career=this.data;
    try {
      const saved=JSON.parse(localStorage.getItem(deviceKey));
      if (saved?.ships?.includes(saved.selected) && shipById(saved.selected) && Array.isArray(saved.extras)) career=saved;
    } catch {}
    const result={career,now,earned:[],granted:checkIn(career,now),run:'local'};
    if (input.action==='report') result.earned=recordWave(career,input,now);
    else if (input.action!=='check-in' && input.action!=='start') {
      const error=configure(career,false,input);
      if (error) throw Object.assign(new Error(error),{status:409});
    }
    try { localStorage.setItem(deviceKey,JSON.stringify(career)); }
    catch { this.notify('Device storage unavailable. Rewards last for this session.'); }
    return result;
  }
  send(input) {
    const work=async()=>{
      const payload={...input,pilotId:this.pilot?.id};
      let reply;
      try {
        if (this.device) reply=this.local(payload);
        else {
          try { reply=await request('career',payload); }
          catch (e) {
            if (e.status || input.action!=='report') throw e;
            reply=await request('career',payload); // same flight and wave receipt
          }
        }
      } catch (error) {
        const message=messageOf(error);
        if (input.action==='check-in') this.problem=message;
        this.ui?.summary();
        throw new Error(message);
      }
      const ordersChanged=reply.orders && JSON.stringify(this.orders)!==JSON.stringify(reply.orders);
      if (reply.orders) this.orders=reply.orders;
      const changed=ordersChanged || this.problem || this.callsign!==(reply.callsign??null) || this.paid!==!!reply.paid ||
        reply.granted || JSON.stringify(this.data)!==JSON.stringify(reply.career);
      this.problem=null;
      this.data=reply.career;
      this.paid=!!reply.paid;
      this.callsign=reply.callsign??null;
      this.offset=reply.now-Date.now();
      this.granted=reply.granted;
      if (reply.granted && this.ui) this.notify('Day '+this.data.days+'  ·  '+reward(this.data.days).label+' received');
      if (reply.earned.length) {
        const medals=MEDALS.filter(m=>reply.earned.includes(m.id));
        this.notify('✦  '+medals[0].name+(medals.length>1?' +'+(medals.length-1)+' more':'')+'  ·  +'+medals.reduce((n,m)=>n+m.sc,0)+' SC');
      }
      if (this.game) {
        const menu=this.game.sortie;
        menu.fighter=this.data.selected;
        if (this.ui?.open && menu.selected) menu.describeSave(menu.selected);
      }
      this.ui?.summary();
      if (changed && input.action==='check-in' && this.ui?.open && !this.ui.confirm &&
          !document.activeElement.closest('.hq-name')) this.ui.draw();
      return reply;
    };
    const result=this.pending.then(work);
    this.pending=result.catch(()=>{});
    return result;
  }
  start(game,checkpoint) {
    if (!this.enabled) return;
    const flight=this.flight={base:game.score};
    flight.ready=this.send({action:'start',ship:game.fighter,mode:game.runMode,resume:checkpoint?.savedAt})
      .then(reply=>flight.id=reply.run).catch(()=>this.notify('Unranked flight  ·  Pilot sync unavailable'));
  }
  report(game,clear) {
    const flight=this.flight, m=game.mission;
    if (!flight || !m || m.sent) return;
    m.sent=true;
    const input={action:'report',wave:game.wave,clear,score:game.score-flight.base,
      kills:m.kills,combo:m.combo,rescues:m.rescues,deflect:m.deflect,rings:game.waveStats.rings,
      durationMs:Math.round(game.waveTimer*1000),bossMs:clear ? m.bossMs : 0,clean:m.clean,
      crew:game.wingmates.list.every(w=>w.hp>0 && w.hidden<=0)};
    flight.base=game.score;
    flight.ready.then(()=>{
      if (!flight.id || flight.failed) return;
      this.send({...input,run:flight.id}).catch(error=>{
        flight.failed=true;
        this.notify('Rank sync stopped  ·  '+error.message);
      });
    });
  }
}
