export const mount = 'floor';
export const params = {
 span:{default:5.4,min:4.5,max:6.2,step:0.05,unit:'m',label:'Half span'},
 sweep:{default:2.38,min:-2.5,max:3,step:0.01,unit:'m',label:'Tip offset'},
 chord:{default:1.98,min:1.6,max:2.6,step:0.01,unit:'m',label:'Root chord'}
};
export default function build({params,THREE}){
 const {span,sweep,chord}=params;
 const g=new THREE.Group();
 function skin(name,color,rough,metal){
   const mat=new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,side:THREE.DoubleSide});
   mat.name='slot_'+name;return mat;
 }
 const white=skin('titanium',0xd6e2e9,.34,.4), trim=skin('livery',0xc32432,.29,.32), dark=skin('graphite',0x192f47,.46,.55),sil=skin('inconel',0x7894a8,.29,.68);
 const cells=new Map();
 function pt(u,v,y){
   const camber=.014*(1-4*v*v);
   const thick=.112*(1-.45*u)*(.38+.62*Math.sqrt(Math.max(0,1-4*v*v)));
   return [span*u,camber+thick*y,sweep*u+chord*(1-.54*u)*v];
 }
 function panel(mat,a,b,c,d){
   if(!cells.has(mat))cells.set(mat,[]);
   const buf=cells.get(mat); for(const p of [a,b,c,a,c,d])buf.push(...p);
 }
 function sheet(mat,u,r,v,t,h,slant=0){
   if(Math.abs(t-v)>.15){const m=(v+t)/2,s=slant/2;sheet(mat,u,r,v,m,h,s);sheet(mat,u+s,r+s,m,t,h,s);return;}
   const a=pt(u,v,h),b=pt(u+slant,t,h),c=pt(r+slant,t,h),d=pt(r,v,h);
   panel(mat,a,b,c,d);
 }
 const stations=[0,.09,.22,.39,.53,.71,.84,.94,1];
 const ribs=[-.5,-.47,-.385,-.31,-.21,-.09,.05,.16,.23,.34,.435,.50];
 for(let i=1;i<stations.length;i++){
   const u=stations[i-1],r=stations[i];
   for(let j=1;j<ribs.length;j++){
     const v=ribs[j-1],t=ribs[j];
     const mat=j<3?dark:j>=9||i===8?trim:white;
     sheet(mat,u,r,v,t,1);sheet(mat,u,r,t,v,-1);
     if(i===1||i===8){
       const x=i===1?u:r;
       panel(dark,pt(x,v,1),pt(x,t,1),pt(x,t,-1),pt(x,v,-1));
     }
     if(i<8)sheet(sil,r-.003,r,v,t,1.018);
   }
   for(const v of [-.5,.5])panel(v<0?dark:trim,pt(u,v,1),pt(r,v,1),pt(r,v,-1),pt(u,v,-1));
 }
 for(const y of [-1.045,1.045]){
   sheet(trim,.66,.716,-.355,.19,y,.12);
   sheet(trim,.735,.752,-.355,.19,y,.12);
   sheet(dark,.245,.464,-.21,.123,y);
   for(let n=0;n<8;n++)sheet(sil,.257+n*.025,.269+n*.025,-.195,.105,y*1.04);
 }
 for(const [mat,buf] of cells){
   const geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(buf,3));
   geo.computeVertexNormals();
   const part=new THREE.Mesh(geo,mat);part.name='part:'+mat.name.slice(5);g.add(part);
 }
 return g;
}
