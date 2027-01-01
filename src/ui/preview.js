import * as T from 'three';
import { buildFighter, spinRotors } from '../refit/advancedFleet.mjs';
import { releaseTree } from '../core/release.mjs';

// Only one preview context, separate from the suspended cockpit renderer.
export class Preview {
  constructor() {
    this.renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    this.renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio || 1));
    this.canvas=this.renderer.domElement;
    this.camera=new T.PerspectiveCamera(33,1,.1,180);
    this.scene=new T.Scene();
    const key=new T.DirectionalLight(0xfffcf0,2.1);
    const rim=new T.DirectionalLight(0x7acbff,3.1);
    key.position.set(5,9,-7);
    rim.position.set(-3,2,5);
    this.scene.add(new T.HemisphereLight(0xf0f7ff,0x8ca3de,1.5),key,rim);
    this.resize=new ResizeObserver(()=>this.fit());
    this.yaw=.72;
    this.canvas.onpointerdown=e=>{
      this.canvas.setPointerCapture(e.pointerId);
      this.grab=e.clientX;
      this.interacted=true;
    };
    this.canvas.onpointermove=e=>{
      if (!this.canvas.hasPointerCapture(e.pointerId)) return;
      this.yaw+=(e.clientX-this.grab)*.014;
      this.grab=e.clientX;
      this.draw(performance.now());
    };
    this.motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate=time=>{
      if (!document.hidden && time-this.last>40 && !this.interacted && this.motion) this.draw(time);
      this.frame=requestAnimationFrame(animate);
    };
    this.frame=requestAnimationFrame(animate);
  }
  show(container,ship,extras) {
    this.resize.disconnect();
    this.retire();
    this.model=buildFighter(ship.id,extras);
    this.canvas.setAttribute('aria-label',ship.name+' 3D model. Drag to rotate.');
    this.scene.add(this.model);
    container.prepend(this.canvas);
    this.fit();
    this.resize.observe(container);
  }
  fit() {
    const {clientWidth:w,clientHeight:h}=this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    this.camera.position.set(0,.64,-1).setLength(Math.max(22,31/this.camera.aspect));
    this.camera.lookAt(0,0,-.5);
    this.camera.updateProjectionMatrix();
    this.draw(performance.now());
  }
  draw(time) {
    const t=this.motion&&!this.interacted?time/1000:0;
    this.model.rotation.y=this.yaw+Math.sin(t*.51)*.21;
    this.model.position.y=.18*Math.sin(t*1.3);
    spinRotors(this.model.userData,t*1.15);
    this.renderer.render(this.scene,this.camera);
    this.last=time;
  }
  retire() {
    if (!this.model) return;
    this.scene.remove(this.model);
    releaseTree(this.model);
    this.model=null;
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.retire();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
