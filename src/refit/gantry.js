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
 const gold=0xf59d28;
 for(const s of [-1,1]){
   const x=s*4;
   beam('post',steel,x,3.55,0,.77,7.1,.91);
   beam('rail',carbon,x,3.32,.46,.43,6.6,.08);
   beam('brace',gold,x,3.32,.51,.12,6.6,.06);
   beam('rail',carbon,x,.29,0,.99,.58,1.18);
   for(let i=0;i<4;i++)beam('brace',gold,x,.88+i*.33,.54,.73,.15,.06,s*.28);
   beam('post',steel,s*3.31,5.86,0,.23,2.24,.47,s*.69);
   for(const y of [6.62,7.52])beam('post',steel,0,y,s*.46,9,.21,.23);
   for(let i=0;i<12;i++)beam('brace',gold,-4.125+i*.75,7.07,s*.46,.13,1.12,.14,i%2?.7:-.7);
   beam('lamp',0x92edff,s*2,6.45,.51,2.78,.1,.12);
   beam('rail',carbon,-1.4+s*.22,5.5,0,.045,1,.045);
 }
 beam('rail',carbon,0,6.55,0,8,.23,.68);
 beam('brace',gold,-1.4,6.1,0,1.7,.59,1.53);
 for(let i=0;i<5;i++)beam('rail',carbon,-2+i*.3,6.1,.77,.12,.49,.04,-.42);
 beam('post',steel,-1.4,5,0,.66,.23,.34);
 return g;
}
