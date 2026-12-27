export const mount='floor';
export const params={};
export default function build({THREE}){
 const g=new THREE.Group(), mats={};
 function beam(slot,color,x,y,z,w,h,d,a=0){
   if(!mats[slot]){
     const m=new THREE.MeshStandardMaterial({color,metalness:.44,roughness:.39});
     m.name='slot_'+slot;
     if(slot==='lamp'){m.emissive.setHex(color);m.emissiveIntensity=1.3;}
     mats[slot]=m;
   }
   const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mats[slot]);
   b.name='part:'+slot+'_'+g.children.length;b.position.set(x,y,z);b.rotation.z=a;g.add(b);return b;
 }
 const steel=0x536e86,carbon=0x142032;
 for(const s of [-1,1]){
   const x=1.77*s;
   beam('core',carbon,x,0,0,.5,1.12,1.23);
   for(const t of [-1,1]){
     beam('case',steel,x,t*.54,.06,.64,.16,1.38,s*t*.18);
     beam('case',steel,x+s*.28,t*.28,.09,.13,.58,1.32,s*t*.13);
     beam('lamp',0xff5123,x,t*.42,-.632,.38,.06,.08);
   }
   for(let i=-2;i<=2;i++)beam('case',steel,x,.145*i,-.66,.42,.047,.13).rotation.x=-.38;
   beam('lamp',0xff5123,x+s*.36,0,.08,.047,.075,1.08);
 }
 return g;
}
