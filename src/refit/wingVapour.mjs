import * as T from 'three';

// Short condensation trails in hard turns. Both tips of every nearby
// fighter share one streaming draw. Never keep a retired enemy alive.
const limit=6, samples=13, life=.36;
const vector=()=>new T.Vector3();
function strand(){
  return {path:Array.from({length:samples},vector),tip:vector(),strength:0};
}

export class WingVapour {
  constructor(scene){
    this.slots=Array.from({length:limit},()=>({left:strand(),right:strand(),axis:vector()}));
    const vertices=limit*2*samples*2;
    this.points=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
    this.rgba=new T.BufferAttribute(new Float32Array(vertices*4),4).setUsage(T.DynamicDrawUsage);
    const geo=new T.BufferGeometry(),index=[];
    geo.setAttribute('position',this.points);
    geo.setAttribute('color',this.rgba);
    for(let i=0;i<vertices;i+=samples*2)for(let j=i;j<i+2*(samples-1);j+=2)
      index.push(j,j+1,j+2,j+2,j+1,j+3);
    geo.setIndex(index);
    this.mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
    }));
    this.mesh.name='Wingtip condensation';
    this.mesh.frustumCulled=false;
    scene.add(this.mesh);
    this.clear();
  }

  clear(){
    this.count=0;
    this.mesh.visible=false;
    this.mesh.geometry.setDrawRange(0,0);
    for(const slot of this.slots)slot.owner=null;
  }

  update(list,dt,scroll,low){
    for(const slot of this.slots) {
      const e=slot.owner;
      if(e && (e.dying || e.mesh.position.z> -30 || e.mesh.position.z< -240 || !list.includes(e)))
        slot.owner=null;
    }
    const budget=low?3:limit;
    for(const e of list){
      if(!e.visual?.wingL || !e.visual.wingR || e.dying || e.mesh.position.z> -30 || e.mesh.position.z< -220)continue;
      const roll=Math.abs(Math.sin(e.mesh.rotation.z));
      if(roll<.39 && !(e.evadeT>0 || e.rollBurst>0))continue;
      let slot=null;
      for(let i=0;i<budget;i++){
        const s=this.slots[i];
        if(s.owner===e){slot=s;break;}
        if(!s.owner && !slot)slot=s;
      }
      if(slot && !slot.owner){
        slot.owner=e;
        slot.elapsed=0;
        slot.left.strength=slot.right.strength=0;
      }
    }
    this.count=0;
    for(let i=0;i<limit;i++){
      const slot=this.slots[i],e=slot.owner;
      if(i>=budget){slot.owner=null;continue;}
      if(!e)continue;
      const bank=Math.abs(Math.sin(e.mesh.rotation.z));
      const lift=e.rollBurst>0||e.evadeT>0?1:T.MathUtils.smoothstep(bank,.33,.89);
      const amount=T.MathUtils.damp(slot.left.strength,lift,12,dt);
      if(amount<.015 && lift<.015){slot.owner=null;continue;}
      e.mesh.updateWorldMatrix(true,false);
      slot.axis.setFromMatrixColumn(e.mesh.matrixWorld,2).normalize().multiplyScalar(-34*dt);
      slot.axis.z+=scroll*dt;
      slot.elapsed+=dt;
      const sample=slot.elapsed>=life/(samples-1);
      if(sample)slot.elapsed%=life/(samples-1);
      this.write(slot.left,e.visual.wingL,amount,slot.axis,sample);
      this.write(slot.right,e.visual.wingR,amount,slot.axis,sample);
    }
    this.mesh.visible=this.count>0;
    this.mesh.geometry.setDrawRange(0,this.count*(samples-1)*6);
    if(this.count)this.points.needsUpdate=this.rgba.needsUpdate=true;
  }

  write(strand,wing,strength,wind,sample){
    const {path,tip}=strand;
    // Use the tip's own moving hinge, including roll and evasive motion.
    wing.getWorldPosition(tip);
    if(!strand.strength || path[0].distanceToSquared(tip)>36*36){
      for(const point of path)point.copy(tip);
    }
    strand.strength=strength;
    for(let i=samples-1;i>0;i--){
      if(sample)path[i].copy(path[i-1]);
      path[i].add(wind);
    }
    path[0].copy(tip);
    const first=this.count++ * samples*2;
    for(let i=0;i<samples;i++){
      const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(samples-1,i+1)];
      const f=i/(samples-1);
      // A fighter can bank before it moves sideways. Keep a narrow
      // vertical cross-section on a path flying directly at the camera.
      let dx=b.x-a.x,dy=b.y-a.y;
      if(dx*dx+dy*dy<.0036){dx=1;dy=0;}
      const w=(.086+.33*f)*(.44+.72*strength)/Math.hypot(dx,dy);
      const alpha=.57*strength*(1-f)**1.7;
      const k=first+2*i;
      this.points.setXYZ(k,p.x-dy*w,p.y+dx*w,p.z);
      this.points.setXYZ(k+1,p.x+dy*w,p.y-dx*w,p.z);
      this.rgba.setXYZW(k,.86,.97,1,alpha);
      this.rgba.setXYZW(k+1,.41,.75,.95,alpha*.34);
    }
  }
}
