// Only public descriptions and the training atoll travel in the browser
// bundles. The order service returns the other flight volumes on launch.
export const arenas = [
  {id:'atoll', name:'Azure Atoll', art:'sea', tactic:'Brake behind a sea stack and let Thorne overshoot.', tag:'Open water'},
  {id:'cascade', name:'Cascade Labyrinth', art:'gorge', tactic:'Break lock in the ravine. Turn back through the waterfall.', tag:'Split canyons'},
  {id:'ember', name:'Ember Crown', art:'ember', tactic:'Slip under the arch, then climb onto his tail.', tag:'Vertical pursuit'},
  {id:'drift', name:'Periapsis Drift', art:'dune', tactic:'Fly through the orbital dock. Use the lower belt to disappear.', tag:'Zero horizon'},
];
export const arenaById=id=>arenas.find(arena=>arena.id===id);
export const levels=['Cadet','Pilot','Ace'];

// Half axes are also the collision volumes. GPU detail never defines
// line of sight, so distance culling cannot reveal a hidden opponent.
export function field(id,radius,height,base,stage,altitude) {
  return {id,radius,height,base,stage,altitude,rocks:[]};
}
export function solid(map,kind,x,y,z,w,h,d=w) {
  map.rocks.push({kind,x,y,z,w,h,d});
}
export function atoll() {
  const m=field('atoll',1100,720,'sea',1,84);
  for(let i=0;i<13;i++){
    const a=i*.36-.58;
    const r=655+74*Math.sin(3*a);
    solid(m,'island',r*Math.cos(a),-17,r*Math.sin(a),118+23*Math.sin(i),69+23*Math.cos(i),136);
  }
  for(const [x,z,h,w] of [[-172,-120,166,46],[-301,-163,213,65],[235,104,148,56],
    [337,-236,247,68],[-462,247,196,64],[-310,305,85,35],[140,367,161,39],
    [100,-423,124,40],[-623,-256,244,84],[515,-440,198,46]]){
    solid(m,'stack',x,0,z,w,h,w*.91);
    solid(m,'island',x,0,z,w*1.59,19,w*1.4);
  }
  solid(m,'island',-414,0,-458,138,52);
  solid(m,'tower',-414,83,-458,37,47);
  return m;
}
