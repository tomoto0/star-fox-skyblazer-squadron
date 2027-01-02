import * as T from 'three';

// The formation is beyond the combat boundary. Hull, recessed bays and
// watch towers share one indexed draw. Engine wakes and windows share another.
function shape(){
  const positions=[],colours=[],index=[];
  function loft(x,y,z,sections,shade,roll=0){
    const start=positions.length/3;
    for(let i=0;i<sections.length;i++){
      const [dx,w,h,dy=0,power=1]=sections[i];
      for(let j=0;j<8;j++){
        const a=(j+.5)*Math.PI/4+roll;
        const up=Math.sin(a),out=Math.cos(a);
        const v=power*(.65+.31*up+.13*(j%2));
        positions.push(x+dx,y+dy+h*up,z+w*out);
        colours.push(shade*v,shade*v*(1+up*.09),shade*v*(1.09-up*.11));
        const p=start+i*8+j,q=start+i*8+(j+1)%8;
        if(i)index.push(p-8,q-8,p,p,q-8,q);
      }
    }
    const tip=start+8*(sections.length-1);
    for(let j=1;j<7;j++)index.push(start,start+j,start+j+1,tip,tip+j+1,tip+j);
  }
  function finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geo.setIndex(index);
    return geo;
  }
  return {loft,finish};
}

export function convoy(clock){
  const hull=shape(),lights=shape();
  // Off-centre keel, faceted forward armour and a swept command island.
  hull.loft(0,0,0,[[-49,10,6],[-44,14,8],[-19,17,10],[9,14,8],[35,8,5,1],[56,2,.8,2]],1);
  hull.loft(0,-6,0,[[-31,6,1],[-23,9,6],[4,7,7],[28,2,1]],.55);
  hull.loft(-18,9,0,[[-15,3,2],[-11,6,5],[1,5,7],[18,3,1]],1.24);
  hull.loft(-20,15,0,[[-6,4,1],[-4,8,2],[4,7,2],[7,3,.65]],.83);
  for(const sign of [-1,1]){
    hull.loft(-21,15,sign*3,[[-3,.75,.5],[-1,.62,7,1],[1,.5,.85]],1.45);
    lights.loft(-20,15,sign*7,[[-4,.33,.58,0,2],[4,.33,.58,0,2]],1.4);
    hull.loft(0,-1,sign*14,[[-43,10,2],[-24,15,3],[14,4,1]],.86);
    hull.loft(0,0,sign*24,[[-55,3,3],[-47,5,5],[-31,5,5],[-16,4,3],[5,.77,.9]],1.28);
    for(let i=0;i<7;i++){
      const x=-30+8.3*i;
      const z=sign*(15-Math.max(x,0)*.18);
      hull.loft(x,1,z,[[-3,1,3.2],[-1,2.2,4.4],[2,2.2,4.2],[3,1,3.1]],i%3===0?1.43:.98);
      lights.loft(x,-.24,z+sign*2.2,[[-2,.4,.61],[1.7,.4,.61]],i%3?.77:1.5);
    }
    for(const outer of [false,true]){
      const x=outer?-54:-49,z=sign*(outer?24:5);
      hull.loft(x,0,z,[[-3,3.6,3.6],[0,3.2,3.2],[4,4.6,4.6]],.46);
      lights.loft(x,0,z,[[-28,.16,.16,0,0],[-11,1.25,1.25,0,.25],[-4,2.5,2.5,0,1.9],[-2,2.85,2.85,0,2.2]],1.36);
    }
  }
  const root=new T.Group();
  root.name='Stratospheric carrier group';
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.72,side:T.DoubleSide,
    forceSinglePass:true,depthWrite:false,fog:false});
  const jet=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.AdditiveBlending,vertexColors:true,
    vertexShader:`
      varying float glow;
      uniform float clock;
      void main(){
        glow=color.r*(.71+.16*sin(position.x*.65+clock*32.+position.z));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float glow;
      void main(){
        gl_FragColor=vec4(.31,.73,.95,min(.8,glow*.62));
      }`
  });
  const ships=new T.InstancedMesh(hull.finish(),material,3);
  const engines=new T.InstancedMesh(lights.finish(),jet,3);
  const pose=new T.Object3D();
  const echelon=[[-354,274,-1240,1],[-472,232,-1260,.57],[-265,220,-1300,.48]];
  for(const [i,[x,y,z,size]] of echelon.entries()){
    pose.position.set(x,y,z);
    pose.rotation.set(-.28+.09*i,-.28+.09*i,.036*i);
    pose.scale.setScalar(size);pose.updateMatrix();
    ships.setMatrixAt(i,pose.matrix);engines.setMatrixAt(i,pose.matrix);
  }
  root.add(ships,engines);
  return {root,material};
}
