import * as THREE from 'three';

// Impact colours and ballistic response follow the struck surface. In
// particular ice, basalt and orbital rock should not shed desert sand.
export const strata={
  sea:    {core:0xe3fbff,edge:0x6298bb,gravity:-36},
  gorge:  {core:0xf9dfab,edge:0x915547,gravity:-44},
  ember:  {core:0xffde82,edge:0xfa4017,gravity:-50,hot:true},
  dune:   {core:0xf7d491,edge:0xa56837,gravity:-32},
  ice:    {core:0xf0ffff,edge:0x54caf4,gravity:-23},
  jade:   {core:0xa6ffdc,edge:0x3c836d,gravity:-39},
  mesa:   {core:0xffce86,edge:0xc15636,gravity:-45},
  rift:   {core:0xff9651,edge:0xa23529,gravity:-53,hot:true},
  belt:   {core:0xb5eeff,edge:0x64799c,gravity:-3},
  syzygy: {core:0xf7b5ff,edge:0x8e55b7,gravity:-1}
};
export const alloy={core:0xffefb1,edge:0xf67725,gravity:-48};
const capacity=128;
const up=new THREE.Vector3(0,1,0);

// A fixed pool of tumbling, tapered chips. Elongated metal spall follows
// the tangent of its arc. Each batch is one draw regardless of hit count.
export class Fragments extends THREE.InstancedMesh {
  constructor() {
    const shape=new THREE.OctahedronGeometry(1);
    const pos=shape.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const y=pos.getY(i);
      pos.setXYZ(i,pos.getX(i)+.18*y,.74*y+.23*Math.abs(y),pos.getZ(i)*.53);
    }
    shape.computeVertexNormals();
    super(shape,new THREE.MeshBasicMaterial({toneMapped:false}),capacity);
    this.name='Impact fragments';
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count=this.head=0;
    this.visible=this.frustumCulled=false;
    this.pieces=Array.from({length:capacity},()=>({
      pos:new THREE.Vector3(),vel:new THREE.Vector3(),age:1,life:0,color:new THREE.Color()
    }));
    this.pose=new THREE.Object3D();
    this.axis=new THREE.Vector3();
    this.tint=new THREE.Color();
  }

  burst(x,y,z,surface,scale,scrolling=true) {
    const metal=surface===alloy;
    const count=metal?7:5;
    for (let i=0;i<count;i++) {
      const n=this.head++, p=this.pieces[n%capacity];
      // Local sequence keeps particle density independent from AI random rolls.
      const k=(n*.618033989)%1, a=n*2.399963, speed=(metal?46:29)*(.6+.6*k)*scale;
      p.pos.set(x,y,z);
      p.vel.set(Math.cos(a)*speed,(.49+Math.sin(a))*speed,(k-.26)*speed);
      p.color.set(surface.core).lerp(this.tint.set(surface.edge),k);
      p.gravity=surface.gravity;
      p.age=0; p.life=(metal?.24:.42)+.17*k;
      p.size=scale*(.63+.52*k);
      p.rolling=metal?0:8+11*k;
      p.scrolling=scrolling;
    }
  }

  resetBursts() {
    for (const piece of this.pieces) piece.life=0;
    this.head=this.count=0;
    this.visible=false;
  }

  advance(dt,scroll) {
    const o=this.pose;
    this.count=0;
    for (const p of this.pieces) {
      if (p.age>=p.life || (p.age+=dt)>=p.life) continue;
      const fade=1-p.age/p.life;
      p.pos.addScaledVector(p.vel,dt);
      p.pos.y+=.5*p.gravity*dt*dt;
      p.vel.y+=p.gravity*dt;
      if (p.scrolling) p.pos.z+=scroll*dt;
      if (p.pos.z> -8) continue;
      o.position.copy(p.pos);
      const r=p.size*Math.sqrt(fade);
      if (p.rolling) {
        const angle=p.rolling*p.age;
        o.rotation.set(angle,angle*.62,angle*1.7);
        o.scale.set(.68*r,1.36*r,r);
      } else {
        o.quaternion.setFromUnitVectors(up,this.axis.copy(p.vel).normalize());
        o.scale.set(.18*r,2.18*r,.26*r);
      }
      o.updateMatrix();
      this.setMatrixAt(this.count,o.matrix);
      this.setColorAt(this.count++,this.tint.copy(p.color).multiplyScalar(.38+fade*1.36));
    }
    this.visible=this.count>0;
    if (this.visible) this.instanceMatrix.needsUpdate=this.instanceColor.needsUpdate=true;
  }
}
