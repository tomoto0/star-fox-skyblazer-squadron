import { aimHangarCamera } from './hangarCamera.mjs';
import { buildBay } from './hangarBay.mjs';
import * as T from 'three';
import { buildFighter } from '../refit/advancedFleet.mjs';
import { animateAirframe } from '../refit/vectorFleet.mjs';
import { releaseTree } from '../core/release.mjs';

const cameras={orbit:[-.79,.56],plan:[0,150],rear:[Math.PI+.43,.38]};

// Use one context while the cockpit is suspended. Reuse the fighter across
// price, status and confirmation changes, even if the DOM was rebuilt.
export class Preview {
  constructor() {
    this.renderer=new T.WebGLRenderer({alpha:true,antialias:true});
    this.renderer.setPixelRatio(Math.min(1.75,window.devicePixelRatio || 1));
    this.canvas=this.renderer.domElement;
    this.camera=new T.PerspectiveCamera(33,1,.1,180);
    this.scene=new T.Scene();
    this.bay=buildBay(this.scene);
    const key=new T.DirectionalLight(0xfff1d7,2.08);
    const rim=new T.DirectionalLight(0x8adaff,3.55);
    key.position.set(6,8,-5);
    rim.position.set(-3,3,5);
    this.scene.add(new T.HemisphereLight(0xe1efff,0x8593c9,1.12),key,rim);
    this.resize=new ResizeObserver(()=>this.fit());
    this.angle='orbit';
    this.yaw=cameras.orbit[0];
    const rotate=delta=>{
      if (!this.interacted) this.yaw=this.model.rotation.y;
      this.interacted=true;
      this.yaw+=delta;
      this.draw(performance.now());
    };
    this.canvas.onpointerdown=e=>{
      if (!e.isPrimary) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.grab=e.clientX;
      rotate(0);
    };
    this.canvas.onpointermove=e=>{
      if (!this.canvas.hasPointerCapture(e.pointerId)) return;
      rotate((e.clientX-this.grab)*.014);
      this.grab=e.clientX;
    };
    this.canvas.tabIndex=0;
    this.canvas.onkeydown=e=>{
      if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
        e.preventDefault();
        rotate(e.key==='ArrowLeft'?-.16:.16);
      }
    };
    this.motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate=time=>{
      if (!document.hidden && this.model && time-this.last>40 && this.motion) this.draw(time);
      this.frame=requestAnimationFrame(animate);
    };
    if(this.motion) this.frame=requestAnimationFrame(animate);
  }
  setAngle(angle){
    if (!Object.hasOwn(cameras,angle)) return;
    this.angle=angle;
    this.yaw=cameras[angle][0];
    this.interacted=false;
    this.fit();
  }
  show(container,ship,extras) {
    this.resize.disconnect();
    const key=ship.id+':'+extras.join(',');
    if (this.key!==key) {
      this.retire();
      this.model=buildFighter(ship.id,extras);
      this.scene.add(this.model);
      this.key=key;
      this.bay.uniforms.signal.value.set(ship.color);
      this.canvas.setAttribute('aria-label',ship.name+' 3D model. Drag or use the left and right arrows to rotate.');
    }
    container.prepend(this.canvas);
    this.fit();
    this.resize.observe(container);
  }
  fit() {
    const {clientWidth:w,clientHeight:h}=this.canvas;
    if (!w || !h || !this.model) return;
    this.renderer.setSize(w,h,false);
    aimHangarCamera(this.camera,this.model,w/h,cameras[this.angle][1],this.angle==='plan' ? .89 : .99);
    this.draw(performance.now());
  }
  draw(time) {
    const t=this.motion?time/1000:0;
    const idle=this.angle==='orbit'&&!this.interacted;
    this.model.rotation.y=this.yaw+(idle?Math.sin(t*.61)*.16:0);
    this.model.position.y=idle ? .125*Math.sin(t*1.3):0;
    this.bay.uniforms.yaw.value=this.model.rotation.y;
    const drive=this.angle==='rear' ? .52+.31*Math.sin(t*2.6):.06;
    const d=this.model.userData;
    animateAirframe(d,this.angle==='rear' ? t*2.4 : t*1.4,.35+.35*Math.sin(t),drive);
    for(const plume of d.enginePlumes||[]) plume.scale.z=.48+drive;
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
    this.bay.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
