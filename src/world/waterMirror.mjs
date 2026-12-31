import * as T from 'three';

// A small, linear-colour terrain reflection. Reflect the actual vertices in
// y=0, including moving passage sections. Open sky stays transparent so the
// analytic sky and sun can still respond to each individual water normal.
export const mirrorGLSL=`
uniform sampler2D riverImage;
uniform mat4 riverProjection;
uniform float riverStrength;
vec3 banksInWater(vec3 water,vec3 point,vec3 N,float angle,float ripple,float foam){
  if (riverStrength<.01) return water;
  vec4 clip=riverProjection*vec4(point.x,0.,point.z,1.);
  vec2 uv=.5+.5*clip.xy/max(.01,clip.w);
  vec2 slope=vec2(N.x,N.z);
  float visibility=(1.-smoothstep(265.,590.,clip.w))*smoothstep(0.,6.,clip.w);
  vec2 drift=(.39+.61*ripple)*slope*vec2(.091,.158);
  vec2 edge=min(uv,1.-uv);
  vec2 spread=vec2(.002,.002+.009*ripple);
  vec4 mirror=.52*texture2D(riverImage,uv+drift);
  mirror+=.26*texture2D(riverImage,uv+drift*.88+spread);
  mirror+=.22*texture2D(riverImage,uv+drift*1.21-spread);
  float amount=visibility*riverStrength*smoothstep(.0,.06,min(edge.x,edge.y));
  amount*=clamp(.35+.64*angle,.0,.94)*(1.-.69*foam);
  return water*(1.-mirror.a*amount)+mirror.rgb*amount*vec3(.69,.84,.89);
}`;

export function waterBindings(){
  return {riverImage:{value:null},riverProjection:{value:new T.Matrix4()},riverStrength:{value:0}};
}

function terrainMeshes(chunk) {
  if (chunk.userData.bankMeshes) return chunk.userData.bankMeshes;
  const meshes=[];
  chunk.traverse(o=>{
    if(!o.isMesh || o.isInstancedMesh || o.material.transparent || o.material.isMeshBasicMaterial) return;
    const g=o.geometry;
    if (!g.attributes.normal || g.type==='PlaneGeometry' || g.attributes.position.count<46) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if(g.boundingSphere.radius*Math.max(o.scale.x,o.scale.y,o.scale.z)<6) return;
    meshes.push(o);
  });
  return chunk.userData.bankMeshes=meshes;
}

export class WaterMirror {
  constructor(){
    this.scene=new T.Scene();
    this.solid=new T.ShaderMaterial({
      side:T.DoubleSide,vertexColors:true,
      vertexShader:`
        varying vec3 base;
        varying float altitude;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          altitude=p.y;
          vec3 n=normalize(mat3(modelMatrix)*normal);
          float light=.42+.47*max(0.,dot(n,vec3(-.45,.71,.51)));
          base=min(color,vec3(.8))*light;
          gl_Position=projectionMatrix*viewMatrix*vec4(p.x,-p.y,p.z,1.);
        }`,
      fragmentShader:`
        varying vec3 base;
        varying float altitude;
        void main(){
          if(altitude<0.) discard;
          gl_FragColor=vec4(base*(.53+.47*smoothstep(0.,42.,altitude)),1.);
        }`,
    });
    this.clear=new T.Color();
    this.unpainted=this.solid.clone();
    this.unpainted.defaultAttributeValues={...this.solid.defaultAttributeValues,color:[.14,.17,.21]};
    this.pool=[];
    this.view=new T.Frustum();
    this.reflection=new T.Matrix4();
    this.flip=new T.Matrix4().makeScale(1,-1,1);
    this.sphere=new T.Sphere();
    this.active=0;
  }

  // Chunks own their geometry. A retired proxy must not keep an old bank
  // (and its vertex buffers) alive for the rest of a dry route.
  _release(start){
    for(let i=start;i<this.active;i++){
      this.pool[i].visible=false;
      this.pool[i].geometry=null;
    }
    this.active=start;
  }

  draw(renderer,camera,terrain,tier){
    const material=terrain.zone.water?terrain.water.material:terrain.frontierTiles.get(terrain.zone.id);
    const u=material?.uniforms;
    if(!u?.riverStrength) return this._release(0);
    u.riverStrength.value=0;
    if(tier>1 || camera.position.y<1 || material.defines?.LAND>1) return this._release(0);
    if(!this.target){
      this.target=new T.WebGLRenderTarget(384,216,{depthBuffer:true});
      this.target.texture.name='Bank reflections';
    }
    // The reflection shader flips world Y. Cull against that same view
    // before taking a slot in the fixed pool, including during camera rolls.
    camera.updateWorldMatrix(true,false);
    this.reflection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.flip);
    this.view.setFromProjectionMatrix(this.reflection);
    let count=0;
    for (const chunk of terrain.chunks) {
      if(count>=64) break;
      if(!chunk.visible || chunk.position.z < -555) continue;
      chunk.updateWorldMatrix(true,true);
      for (const obj of terrainMeshes(chunk)) {
        if (count>=64) break;
        if (!obj.visible || !this.view.intersectsSphere(
          this.sphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld))) continue;
        let proxy=this.pool[count++];
        if (!proxy) {
          proxy=new T.Mesh(obj.geometry,this.solid);
          proxy.matrixAutoUpdate=false;
          proxy.frustumCulled=false;
          this.scene.add(proxy);
          this.pool.push(proxy);
        }
        proxy.visible=true;
        proxy.geometry=obj.geometry;
        proxy.material=obj.geometry.attributes.color?this.solid:this.unpainted;
        proxy.matrix.copy(obj.matrixWorld);
        proxy.matrixWorldNeedsUpdate=true;
      }
    }
    this._release(count);
    const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    let saved=0;
    try {
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0,0);
      // At 384x216, use the existing distant index range for reflections.
      // Save just the count. Restore in reverse order for shared geometries.
      for(let i=0;i<count;i++){
        const proxy=this.pool[i],g=proxy.geometry;
        proxy.userData.count=g.drawRange.count;
        saved++;
        if(g.drawRange.start===0 && g.userData.distant!==undefined)
          g.drawRange.count=Math.min(g.drawRange.count,g.userData.distant);
      }
      renderer.render(this.scene,camera);
    } finally {
      for(let i=saved-1;i>=0;i--){
        const proxy=this.pool[i];
        proxy.geometry.drawRange.count=proxy.userData.count;
      }
      renderer.setRenderTarget(prev);
      renderer.setClearColor(this.clear,alpha);
    }
    this.bindings=u;
    u.riverImage.value=this.target.texture;
    u.riverProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.riverStrength.value=1;
  }
  reset() {
    this._release(0);
    if(this.bindings){
      this.bindings.riverImage.value=null;
      this.bindings.riverStrength.value=0;
      this.bindings=null;
    }
  }
  releaseTarget() {
    this.reset();
    this.target?.dispose();
    this.target = null;
  }
  dispose() {
    this.releaseTarget();
    this.scene.clear();
    this.pool.length=0;
    this.solid.dispose();
    this.unpainted.dispose();
  }
}
