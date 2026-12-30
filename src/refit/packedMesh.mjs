import * as T from 'three';

// Blender workbench format. Signed local positions at 0.1 mm, followed
// by three little-endian vertex IDs and one paint slot per triangle.
export function paintedMesh(data, palette, finish) {
  const bytes=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
  const buffer=new DataView(bytes.buffer);
  const base=2+buffer.getUint16(0,true)*6;
  const count=(bytes.length-base)*3/7;
  const xyz=new Float32Array(3*count),rgb=new Float32Array(3*count);
  const zones=finish && new Float32Array(2*count);
  for(let p=base,i=0;p<bytes.length;p+=7){
    const m=bytes[p+6],c=palette[m];
    for(let k=0;k<3;k++,i++){
      const v=2+6*buffer.getUint16(p+k*2,true);
      for(let a=0;a<3;a++)xyz[3*i+a]=buffer.getInt16(v+2*a,true)*.0001;
      c.toArray(rgb,3*i);
      if(zones)finish(zones,i*2,m);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  if(zones)g.setAttribute('finish',new T.BufferAttribute(zones,2));
  g.computeVertexNormals();
  g.userData.shared=true;
  return g;
}
