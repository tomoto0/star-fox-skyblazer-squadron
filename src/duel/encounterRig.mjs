import * as T from 'three';
import {releaseTree} from '../core/release.mjs';

const up=new T.Vector3(0,1,0),axis=new T.Vector3(),right=new T.Vector3(),face=new T.Vector3();
const pos=new T.Vector3(),matrix=new T.Matrix4(),scale=new T.Vector3(),along=new T.Vector3();
const lit={toneMapped:false,fog:false};
const molten=0xff6319,teal=0x4dfddd;

// Inset each basalt plate separately so the incandescent inner shell shows
// through the seams. The two meshes turn together, independent of the wake.
function fireball(){
  const root=new T.Group(),crust=new T.IcosahedronGeometry(1,2);
  const p=crust.attributes.position,colors=[],shade=new T.Color(),hot=new T.Color(0xff4814);
  const middle=new T.Vector3();
  for(let i=0;i<p.count;i+=3){
    middle.setScalar(0);
    for(let j=0;j<3;j++)middle.add(pos.fromBufferAttribute(p,i+j));
    middle.divideScalar(3);
    const heat=.5+.5*Math.sin(i*3.43);
    shade.setHex(0x361227).lerp(hot,heat**3);
    for(let j=0;j<3;j++){
      pos.fromBufferAttribute(p,i+j).lerp(middle,.08+.13*heat).multiplyScalar(1.08-.08*heat);
      p.setXYZ(i+j,pos.x,pos.y,pos.z);
      colors.push(shade.r,shade.g,shade.b);
    }
  }
  crust.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const stone=new T.Mesh(crust,new T.MeshStandardMaterial({vertexColors:true,emissive:0x401106,flatShading:true}));
  stone.add(new T.Mesh(new T.IcosahedronGeometry(.978,2),new T.MeshBasicMaterial({...lit,color:0xffeb81})));
  root.add(stone);
  const fire=new T.ShaderMaterial({
    uniforms:{age:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st; uniform float age;
      void main(){
        float v=st.y, a=st.x*6.283185;
        float noise=.5+.25*sin(9.*a-17.*age+v*18.)+.25*sin(5.*a+11.*age-v*27.);
        float f=(1.-v)*(.5+.68*noise);
        vec3 flame=mix(vec3(1.,.048,.002),vec3(1.,.92,.34),pow(f,3.));
        float alpha=smoothstep(.04,.23,f)*smoothstep(0.,.09,v)*(.14+.69*f);
        gl_FragColor=vec4(flame,alpha);
        #include <colorspace_fragment>
      }`,
  });
  fire.forceSinglePass=true;
  const plume=new T.Mesh(new T.ConeGeometry(1.43,8.7,24,1,true).translate(0,4.04,0),fire);
  const chips=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial(lit),16);
  chips.frustumCulled=false;
  for(let i=0;i<16;i++)chips.setColorAt(i,shade.setHex([molten,0xffbc3e,0xffe69b,0xe4340b][i%4]));
  root.add(plume,chips);
  return {root,stone,fire,chips};
}

function burn({root,stone,fire,chips},e,age,low){
  root.position.copy(e.pos);root.scale.setScalar(e.radius);
  root.quaternion.setFromUnitVectors(up,axis.copy(e.vel).normalize().negate());
  stone.rotation.set(1.9*age,.84*age,1.3*age);
  fire.uniforms.age.value=age;
  chips.count=low?7:16;
  for(let i=0;i<chips.count;i++){
    const t=(age*(.92+.12*(i%4))+i*.618)%1;
    const a=i*2.4,spread=.85+t*(1.6+.35*Math.sin(a));
    const r=(.13+.09*Math.cos(i))*(1-t);
    matrix.makeScale(r,r*(1.6+3*t),r).setPosition(Math.sin(a)*spread,7.5*t,Math.cos(a)*spread);
    chips.setMatrixAt(i,matrix);
  }
  chips.instanceMatrix.needsUpdate=true;
}

// A moving train of lights in world space, so rocks occlude the marks too.
// A dark lip in the same batch keeps them distinct against sunlit clouds.
function arrows(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -1.18,-.66,0, 0,.62,0, 1.18,-.66,0, 0,-.14,0,
    -1,-.42,0, 0,.48,0, 1,-.42,0, 0,.03,0,
  ],3));
  g.setAttribute('color',new T.Float32BufferAttribute([...Array(12).fill(.024),...Array(12).fill(1)],3));
  g.setIndex([0,1,3,3,1,2, 4,5,7,7,5,6]);
  const mat=new T.MeshBasicMaterial({...lit,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
  mat.forceSinglePass=true;
  const marks=new T.InstancedMesh(g,mat,10);
  marks.frustumCulled=false;
  const tint=new T.Color();
  for(let i=0;i<10;i++)marks.setColorAt(i,tint.setScalar(i%3===1?1.9:.85));
  return marks;
}

function signal(marks,e,cam,age,low){
  const speed=e.vel.length();
  axis.copy(e.vel).divideScalar(speed);
  face.subVectors(cam.position,e.pos);
  right.crossVectors(axis,face);
  if(right.lengthSq()<1e-5)right.setFromMatrixColumn(cam.matrixWorld,0);
  right.normalize();
  const gap=low?27:20,offset=(age*38)%gap;
  marks.material.color.setHex(e.meteor?0xffad40:teal);
  marks.material.opacity=.77+.21*Math.sin(age*12);
  marks.count=0;
  for(let i=0;i<(low?6:10);i++){
    const ahead=16+offset+gap*i;
    if(ahead>(e.duration-age)*speed)break;
    pos.copy(e.pos).addScaledVector(axis,ahead);
    const distance=cam.position.distanceTo(pos);
    if(distance<63)continue;
    // Foreshortening would flatten a cue on a head-on approach. Keep the
    // arrowhead at a readable angle without moving its centre off the lane.
    face.subVectors(cam.position,pos).normalize();
    along.crossVectors(face,right).normalize();
    const r=T.MathUtils.clamp(distance*.023,2,7.2);
    matrix.makeBasis(right,along,face).scale(scale.set(r,r,1)).setPosition(pos);
    marks.setMatrixAt(marks.count++,matrix);
  }
  marks.instanceMatrix.needsUpdate=true;
}

export class EncounterRig {
  constructor(scene){
    this.root=new T.Group();this.root.name='Air Duel crossings';
    this.marks=arrows();this.rock=fireball();
    this.root.add(this.marks,this.rock.root);scene.add(this.root);
  }
  reset(hazards){
    // Rematches reuse the fire/marker batches but replace the physics rig.
    // Release its material only; animal geometry is shared with the campaign.
    if(this.beast){this.beast.removeFromParent();releaseTree(this.beast);}
    this.beast=hazards.visitor?.parent;
    if(this.beast)this.root.add(this.beast);
    this.root.visible=false;
  }
  update(match,cam,quality){
    const e=match.hazards.active;
    this.root.visible=!!e;
    if(!e)return;
    // Keep the camera clear as the spent hazard passes between it and the
    // fighter. Thorne can still be hit; this is only a near-camera cutaway.
    if(e.hit.has(match.pilot)&&pos.copy(e.pos).applyMatrix4(cam.matrixWorldInverse).z> -24){
      this.root.visible=false;return;
    }
    const age=match.time-e.born,low=quality>1;
    this.rock.root.visible=e.meteor;
    this.beast.visible=!e.meteor;
    if(e.meteor)burn(this.rock,e,age,low);
    signal(this.marks,e,cam,age,low);
  }
}
