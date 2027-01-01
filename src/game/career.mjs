// Shared catalogue and deterministic rules. Only the authenticated server grants account rewards.
export const PRICE = 5000;
export const SHIPS = [
  {id:'skyblazer', name:'Skyblazer', code:'SB-01', role:'Multirole', color:'#ff675a', engine:0x70dfff,
    description:'The original squadron fighter. Balanced handling and a familiar gunsight.', perks:['Standard equipment'], mods:{}},
  {id:'phantom', name:'Phantom X', code:'PX-02', role:'Interceptor', color:'#82bcff', engine:0x60afff,
    description:'Forward-swept wings and quick steering for tight gaps and canyon turns.',
    perks:['+16% steering speed','+12% laser rate','10% smaller hit radius against enemy fire'],mods:{steering:1.16,fireRateMul:1.12,shotRadiusMul:.90}},
  {id:'titan', name:'Titan', code:'TN-03', role:'Heavy guard', color:'#ffb454', engine:0xffa347,
    description:'Broad armor plates protect the reactor. A reinforced emitter widens the range of a roll counter.',
    perks:['+35 shield','+20% deflection radius'],mods:{maxHp:35,reflectRadMul:1.2}},
  {id:'viper', name:'Viper', code:'VP-04', role:'Missile striker', color:'#96ef73', engine:0x8aff58,
    description:'Twin missile racks lock onto a formation before it breaks apart.',
    perks:['+30% missile damage','+25% lock charge speed','1 extra lock'],mods:{chargeDmgMul:1.3,chargeSpeedMul:1.25,maxChargeLocks:1}},
  {id:'aurora', name:'Aurora', code:'AU-05', role:'Energy runner', color:'#51efd9', engine:0x4bffdd,
    description:'Annular turbines recover thrust between obstacles. A secondary shield keeps the cockpit safe.',
    perks:['+50% boost recovery','+12 shield'],mods:{boostRegenMul:1.5,maxHp:12}},
  {id:'eclipse', name:'Eclipse', code:'EC-06', role:'Siege fighter', color:'#ce9aff', engine:0xad68ff,
    description:'Long-range focusing rails punch through heavy formations and strike exposed boss cores.',
    perks:['+14% laser damage','+15% boss weak-point damage'],mods:{laserDmgMul:1.14,bossWeakMul:1.15}},
];
export const shipById = id => SHIPS.find(ship=>ship.id===id);
export function fitShip(build, id) {
  for (const [stat,bonus] of Object.entries(shipById(id)?.mods ?? {})) {
    if (stat==='maxHp' || stat==='maxChargeLocks') build[stat]+=bonus;
    else build[stat]=(build[stat] ?? 1)*bonus;
  }
  return build;
}

export const EXTRAS = [
  {day:3, id:'violet', name:'Violet lasers'},
  {day:7, id:'solar', name:'Solar gold paint'},
  {day:14, id:'ion', name:'Ion blue exhaust'},
];
export const untilReset = now => 86400000 - now%86400000;
export const dayKey = now => new Date(now).toISOString().slice(0,10);
export function weekKey(now) {
  return dayKey(now - ((new Date(now).getUTCDay()+6)%7)*86400000);
}
export function reward(day) {
  if (day===30) return {label:'Fighter choice', ticket:true};
  const extra=EXTRAS.find(x=>x.day===day);
  if (extra) return {label:extra.name, extra:extra.id};
  const sc=[100,150,150,200,300,400,500][(day-1)%7];
  return {sc,label:sc+' SC'};
}
export function freshCareer() {
  return {days:0,date:null,sc:0,spent:[],ships:['skyblazer'],selected:'skyblazer',extras:[],
    medals:{},counts:{kills:0,clean:0,deflect:0,rings:0,rescues:0,bosses:0,clears:0,score:0,
      combo:0,furthest:0,home:0,fullCrew:0}};
}
export function checkIn(career, now) {
  const today=dayKey(now);
  if (career.date && career.date>=today) return false;
  career.date=today;
  const prize=reward(++career.days);
  career.sc+=prize.sc ?? 0;
  // The Hangar checks days for access. Only an explicit choice changes a finish.
  return true;
}
export function choices(career, paid) {
  return ['purchase','day30'].filter(id=>!career.spent.includes(id) && (id==='purchase'?paid:career.days>=30));
}
export function configure(career, paid, {action, id, payment}) {
  if (action==='extra') {
    if (!EXTRAS.some(x=>x.id===id && x.day<=career.days)) return 'This finish is locked.';
    career.extras=career.extras.includes(id)?career.extras.filter(x=>x!==id):[...career.extras,id];
    return;
  }
  if (!shipById(id)) return 'Unknown fighter.';
  if (action==='equip') {
    if (!career.ships.includes(id)) return 'Unlock this fighter first.';
  } else if (action==='unlock') {
    if (career.ships.includes(id)) return 'This fighter is already in your hangar.';
    if (payment==='credits') {
      if (career.sc<PRICE) return 'You need 5,000 SC.';
      career.sc-=PRICE;
    } else {
      if (!choices(career,paid).includes(payment)) return 'This fighter choice is unavailable.';
      career.spent.push(payment);
    }
    career.ships.push(id);
  } else return 'Unknown operation.';
  career.selected=id;
}

export const MEDALS=[
  ['first','First Blood','Destroy an enemy','kills',1,100,'cross'],
  ['ace','Fighter Ace','Destroy 250 enemies','kills',250,400,'wings'],
  ['untouched','Untouchable','Clear a wave without a hit','clean',1,250,'guard'],
  ['guardian','Guardian Angel','Rescue 10 wingmates','rescues',10,400,'heart'],
  ['savior','Guardian Elite','Rescue 50 wingmates','rescues',50,800,'heart'],
  ['counter','Return Fire','Deflect 25 shots','deflect',25,200,'roll'],
  ['master','Barrel Roll Master','Deflect 1,000 shots','deflect',1000,800,'roll'],
  ['rings','Ring Runner','Collect 50 rings','rings',50,250,'ring'],
  ['chain','Chain Reaction','Build a 15-hit combo','combo',15,250,'bolt'],
  ['breaker','Giant Breaker','Defeat a boss','bosses',1,200,'crown'],
  ['squad','Tight Formation','Beat a boss with every wingmate in flight','fullCrew',1,300,'wings'],
  ['horizon','Beyond the Dunes','Clear Wave 12','furthest',12,500,'star'],
  ['million','Millionaire','Earn 1,000,000 total points','score',1000000,750,'bolt'],
  ['legend','Legendary Ace','Clear the final wave','clears',1,1000,'crown'],
  ['home','No One Left Behind','Finish the campaign with all three wingmates in flight','home',1,750,'star'],
].map(([id,name,description,stat,goal,sc,icon])=>({id,name,description,stat,goal,sc,icon}));

export function recordWave(career, report, now) {
  const c=career.counts;
  for (const key of ['kills','rings','rescues','deflect','score']) c[key]+=report[key];
  c.combo=Math.max(c.combo,report.combo);
  if (report.clear) {
    c.furthest=Math.max(c.furthest,report.wave);
    if (report.clean) c.clean++;
    if (report.bossMs) {
      c.bosses++;
      if (report.crew) c.fullCrew++;
    }
    if (report.wave===26) {
      c.clears++;
      if (report.crew) c.home++;
    }
  }
  const earned=[];
  for (const medal of MEDALS) {
    if (career.medals[medal.id] || c[medal.stat]<medal.goal) continue;
    career.medals[medal.id]=dayKey(now);
    career.sc+=medal.sc;
    earned.push(medal.id);
  }
  return earned;
}
export const BOARDS={
  score:'Best score',kills:'Most kills',rescues:'Most rescues',boss:'Fastest boss',clears:'Campaign clears',
};
export const BOSS_WAVES=[3,6,9,12,14,16,18,21,26];
