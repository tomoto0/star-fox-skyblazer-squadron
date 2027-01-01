// Only public descriptions and the training atoll travel in the browser
// bundles. The order service returns the other flight volumes on launch.
export const arenas = [
  {id:'atoll', name:'Azure Atoll', art:'sea', tactic:'Skim the water through the sea cave. Brake inside to shake Thorne.', tag:'Open water'},
  {id:'cascade', name:'Cascade Labyrinth', art:'gorge', tactic:'Slip between the falls and break lock inside the mountain.', tag:'Split canyons'},
  {id:'ember', name:'Ember Crown', art:'ember', tactic:'Dive into the lava tube, then climb over the crater rim.', tag:'Vertical pursuit'},
  {id:'drift', name:'Periapsis Drift', art:'dune', tactic:'Cut through the dock or hide in the crystal-lined asteroid.', tag:'Zero horizon'},
];
export const arenaById=id=>arenas.find(arena=>arena.id===id);
export const levels=['Cadet','Pilot','Ace'];

// Terrain descriptions never depend on the camera's draw distance.
// Rocks with a surface seed share the same mesh for flight and rendering.
export function field(id,radius,height,base,stage,altitude) {
  return {id,radius,height,base,stage,altitude,rocks:[],ridges:[]};
}
export function solid(map,kind,x,y,z,w,h,d=w) {
  const r={kind,x,y,z,w,h,d};
  if(w>=16&&['meteor','basalt','span','stack','falls','island'].includes(kind)){
    r.zone=map.base;
    r.seed=map.rocks.length*.64;
  }
  map.rocks.push(r);
}
// Dimensions and positions are world units. The flight solver and the
// renderer build the same closed rock shells from these compact records.
export function tunnel(map,axis,x,y,z,halfLength,width,rise,shoulder,height,seed){
  map.ridges.push({axis,x,y,z,halfLength,width,rise,shoulder,height,seed});
}
export function peak(map,x,z,w,h,d,seed){
  map.ridges.push({x,z,w,h,d,seed});
}
export function atoll() {
  const m=field('atoll',1100,720,'sea',1,84);
  for(let i=0;i<13;i++){
    const a=i*.36-.58;
    const r=655+74*Math.sin(3*a);
    solid(m,'island',r*Math.cos(a),-17,r*Math.sin(a),118+23*Math.sin(i),69+23*Math.cos(i),136);
  }
  tunnel(m,'z',-218,57,-133,157,59,78,145,285,14);
  peak(m,-342,-43,86,173,131,8);
  peak(m,-92,-150,60,189,107,43);
  peak(m,355,-226,130,319,121,25);
  peak(m,464,-303,87,213,107,55);
  peak(m,-629,-233,113,331,151,32);
  for(const [x,z,h,w] of [[235,104,148,56],[-462,247,196,64],[-310,305,85,35],
    [140,367,161,39],[100,-423,124,40],[515,-440,198,46]]){
    solid(m,'stack',x,0,z,w,h,w*.91);
    solid(m,'island',x,0,z,w*1.59,19,w*1.4);
  }
  solid(m,'island',-414,0,-458,138,52);
  solid(m,'tower',-414,83,-458,37,47);
  return m;
}
