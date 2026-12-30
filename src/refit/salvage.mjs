import * as T from 'three';
import fan from './fanData.mjs';

// A sheared airfoil, bent armour cover and exposed compressor. Build these
// once alongside the debris pool so they outlive the destroyed ship.
function panel(armor){
  const outline=armor?
    [[-1,-.65],[.71,-.65],[1,-.39],[1,.66],[.23,.66],[.1,.43],[-.18,.65],[-1,.65]]:
    [[-1.4,-.75],[1.29,.27],[1.36,.49],[-1.31,.59],[-1.13,.34],[-1.44,.14],[-1.08,-.2],[-1.35,-.34]];
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(shape,{depth:armor?.29:.11,bevelSegments:2,bevelThickness:.04,bevelSize:.035});
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    p.setZ(i,p.getZ(i)+.11*x*y+(armor?.23:.4)*Math.max(0,x-.53));
  }
  g.center();g.computeVertexNormals();
  return g;
}

export function airframeParts() {
  const rotor=new T.BufferGeometry();
  const xyz=new Float32Array(fan.position.length);
  for(let i=0;i<xyz.length;i++)xyz[i]=fan.position[i]*.000183;
  const indices=[];
  for(let i=0;i<fan.triangles.length;i+=4){
    indices.push(fan.triangles[i],fan.triangles[i+1],fan.triangles[i+2]);
  }
  rotor.setAttribute('position',new T.BufferAttribute(xyz,3));
  rotor.setIndex(indices);
  rotor.computeVertexNormals();rotor.center();
  return {wing:panel(false),armor:panel(true),rotor,pipe:new T.CylinderGeometry(.34,.37,1.96,12,1,true)};
}

export function selectPart(family,ground,i) {
  if(ground||family==='armor'||family==='ship')return i%3===1?'pipe':'armor';
  if(family==='capacitor'||family==='mine')return i%3===1?'rotor':'armor';
  if(family==='magazine')return i%3===1?'pipe':'wing';
  return i%4===1?'rotor':i%4===3?'pipe':'wing';
}
