import * as T from 'three';

// Fit the complete orbit once at each viewport size. A vertex traces a circle
// of radius r about Y. For each clip plane the extreme is the dot product
// along Y plus the length of the plane normal in XZ times that radius.
export function aimHangarCamera(camera,model,aspect,elevation=.77,framing=1) {
  const point=new T.Vector3(),focus=.34;
  const dir=new T.Vector3(0,elevation,-1).normalize();
  const up=dir.y,back=-dir.z;
  const v=1/Math.tan(T.MathUtils.degToRad(camera.fov/2));
  const width=Math.hypot(v/(.92*aspect*framing),back);
  const height=v/(.85*framing);
  const top=up+back*height, bottom=up-back*height;
  const front=Math.abs(-back+up*height), near=back+up*height;
  let distance=18;
  model.updateWorldMatrix(true,true);
  model.traverse(part=>{
    if (!part.isMesh || part.material.transparent) return;
    const positions=part.geometry.attributes.position;
    for(let i=0;i<positions.count;i++) {
      point.fromBufferAttribute(positions,i).applyMatrix4(part.matrixWorld);
      const radius=Math.hypot(point.x,point.z);
      const y=point.y-model.position.y-focus;
      distance=Math.max(distance,
        (y+.18)*up+radius*width,
        (y+.18)*top+radius*front,
        (y-.18)*bottom+radius*near);
    }
  });
  camera.aspect=aspect;
  camera.position.copy(dir).multiplyScalar(distance);
  camera.position.y+=focus;
  camera.lookAt(0,focus,0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
