import * as THREE from 'three';
import { FlightAlloy } from './alloy.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Build one shaded shell and one emissive circuit per moving assembly.
// Front is +Z. Paired installations share both buffers and pivot at the root.
function assembly(tint) {
  const shell=[], lamps=[];
  const group=new THREE.Group();
  function add(geometry,x,y,z,paint,angle=0) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateZ(angle).translate(x,y,z);
    if (paint==null) lamps.push(g);
    else {
      const c=new THREE.Color(paint), rgb=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      shell.push(g);
    }
  }
  function box(x,y,z,w,h,d,c,a=0) {
    const geo=c==null ? new THREE.BoxGeometry(w,h,d)
      : new RoundedBoxGeometry(w,h,d,1,Math.min(.38,w*.18,h*.18,d*.18));
    add(geo,x,y,z,c,a);
  }
  function hub(x,y,z,r,h,c) {
    add(new THREE.CylinderGeometry(.91*r,r,h,20).rotateX(Math.PI/2),x,y,z,c);
  }
  function rim(x,y,z,r,d,c,span=Math.PI*2,start=0) {
    add(new THREE.TorusGeometry(r,d,7,Math.max(8,Math.ceil(span*9)),span),x,y,z,c,start);
  }
  function blade(x,y,z,length,width,curl,angle,paint) {
    const s=new THREE.Shape();
    s.moveTo(0,-width*.45);
    s.bezierCurveTo(.35*length,-width*.6,.72*length,curl-width*.74,length,curl);
    s.quadraticCurveTo(.56*length,width*.58+curl*.3,0,width*.45);
    s.closePath();
    const d=width*.15;
    add(new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelThickness:d*.26,
      bevelSize:d*.22,bevelSegments:2,curveSegments:10}),x,y,z,paint,angle);
    if(paint==null || width<3 || length<8)return;
    // The lip and the fasteners follow the Bezier leading edge even
    // on the opposing scissor blades. Bake them into the moving shell.
    const edge=s.curves[0], root=new THREE.Vector2(), tip=new THREE.Vector2();
    const ca=Math.cos(angle),sa=Math.sin(angle);
    for(let i=0;i<5;i++){
      edge.getPoint(.08+.146*i,root);
      edge.getPoint(.21+.146*i,tip);
      const u=tip.x-root.x,v=tip.y-root.y,l=Math.hypot(u,v);
      const a=angle+Math.atan2(v,u);
      const px=x+root.x*ca-root.y*sa-.058*width*Math.sin(a);
      const py=y+root.y*ca+root.x*sa+.058*width*Math.cos(a);
      add(new THREE.BoxGeometry(l,.071*width,.058*width),
        px+Math.cos(a)*l*.5,py+Math.sin(a)*l*.5,z+d*1.31,i===0?bronze:steel,a);
      add(new THREE.CylinderGeometry(.043*width,.056*width,.072*width,6).rotateX(Math.PI/2),
        px+.17*l*Math.cos(a),py+.17*l*Math.sin(a),z+d*1.5,i===0?navy:silver,a);
    }
  }
  function finish() {
    const armor=new FlightAlloy(.62);
    const light=new THREE.MeshBasicMaterial({color:tint});
    group.add(new THREE.Mesh(mergeGeometries(shell),armor),new THREE.Mesh(mergeGeometries(lamps),light));
    return {group,light};
  }
  return {box,hub,rim,blade,finish};
}

const navy=0x172738, steel=0x668ba1, silver=0xb4d5da, bronze=0xb56832;
const mounts={
  3:[28,1,6],6:[33,37,10],9:[4.2,2.9,1],12:[42,4,18],14:[37,1,7],16:[0,10,7],
  18:[25,2,-.5],21:[48,0,2],26:[49,0,1.6],
};

export function buildBattery(wave,tint) {
  const {box,hub,rim,blade,finish}=assembly(tint);
  const port=new THREE.Vector3();
  if(wave===3) {
    // Split swept hydrofoils and articulated luminous flight feathers.
    blade(-2,0,0,24,5,4,.08,0x264d72);
    for(let i=0;i<5;i++) {
      const x=i*3.7, y=i*i*.21;
      blade(x,y,1.1,12-i,3.4,1.4,-.61+i*.08,i%2?steel:silver);
      blade(x+.6,y-.45,1.86,9-i,1,1.35,-.61+i*.08,null);
    }
    hub(0,0,1.4,2.8,3,navy); rim(0,0,3,2,.38,silver);hub(0,0,3,1.35,.6,null);
    port.set(0,0,3.5);
  } else if(wave===6) {
    // A copper Kaplan runner on each stone pier, with angled blades
    // and a segmented gear track. The entire wheel turns on its shaft.
    hub(0,0,0,10,4,navy);
    rim(0,0,2,9.5,.72,bronze);rim(0,0,2.4,8.6,.25,null);
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6,x=Math.cos(a),y=Math.sin(a);
      blade(x*2,y*2,2,6.2,2.35,1.8,a,i%2?0x8bb9bc:0x417784);
      box(x*9.5,y*9.5,2.9,2,1.2,1.4,steel,a);
      box(x*9.5,y*9.5,3.7,1.4,.4,.1,null,a);
    }
    hub(0,0,3,3.6,3,bronze);rim(0,0,4.5,2.9,.26,silver);hub(0,0,4.5,2,.5,null);
    port.set(0,0,5);
  } else if(wave===9) {
    // Layered, spreading throat frill. Both halves follow the skull joint.
    for(let i=0;i<6;i++){
      const a=-.68+i*.34;
      const len=9+5*Math.sin((i+1)*Math.PI/7);
      blade(0,0,-2+.47*i,len,3.6,1.9,a,i%2?0x541f32:0x9b3d32);
      blade(.2,0,-1.33+.47*i,len*.91,1.2,1.85,a,null);
      blade(.15,0,-1.06+.47*i,len*.65,.66,1.1,a,0xffc36b);
    }
    hub(0,0,1.8,2.2,3,0x4a2633); rim(0,0,3.3,1.68,.32,bronze);
    port.set(0,0,4);
  } else if(wave===12) {
    // Four recessed magnetic accelerator tubes on each broadside.
    box(3,1,-1,8,7,14,navy);
    box(4.3,3.8,.2,8,2.2,15,steel);
    for(let i=0;i<6;i++) box(8.4,2,6-i*2.35,.64,4,1.2,i%2?steel:bronze);
    for(const x of [2,5.6])for(const y of [0,3.2]){
      hub(x,y,7,1.58,7,0x394862);
      for(let j=0;j<3;j++)rim(x,y,8+j*1.15,1.48,.21,j===1?null:bronze);
      hub(x,y,10.5,1.14,.18,navy);hub(x,y,10.64,.8,.18,null);
    }
    port.set(3.8,1.6,11);
  } else if(wave===14) {
    // Paired scorpion pincers with crystalline inlays along the cutting edge.
    for(const side of [-1,1]){
      blade(0,0,1,26,7,-side*9,side*.87,0x44335e);
      blade(0,0,2.3,25,4,-side*8.6,side*.87,0x97539c);
      blade(0,0,3.15,24,1,-side*8.4,side*.87,null);
      for(let j=0;j<3;j++)blade(5+4*j,side*(4+j*2),1.6,8-j,2.7,side*2.8,side*.95,0x724086);
    }
    hub(0,0,2,4,4,0x271830);rim(0,0,4.5,3.25,.49,0xb886c4);rim(0,0,4.7,2.34,.42,null);
    port.set(0,0,5);
  } else if(wave===18) {
    // Split railgun cowl and linear heat sink.
    hub(0,0,0,2.7,10,navy);
    for(const side of [-1,1]) {
      box(0,side*2.14,4,3.4,1.4,15,0xb42246);
      box(0,side*1.64,6,2.1,.52,11,null);
      for(let i=0;i<5;i++) box(0,side*2.91,2+i*1.64,2.86,.38,.78,silver);
    }
    rim(0,0,5,2.34,.4,bronze);
    hub(0,0,5.3,1.37,.42,null);
    port.set(0,0,11.5);
  } else if(wave===26) {
    hub(0,0,0,6.8,9,navy);
    rim(0,0,4,6.5,.78,bronze);
    rim(0,0,4.9,4.8,.54,null);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4,x=Math.cos(a),y=Math.sin(a);
      blade(4*x,4*y,1,13,3.6,2,a+.32,i%2?steel:silver);
      blade(4*x,4*y,2.33,12,1,1.6,a+.32,null);
      box(4*x,4*y,6,2.5,1.42,6,steel,a);
      box(4*x,4*y,9.12,1.95,.91,.39,null,a);
    }
    hub(0,0,6,2.38,6,bronze);hub(0,0,9.42,1.93,.86,null);
    port.set(0,0,10.1);
  } else if(wave===21) {
    hub(0,0,0,7.4,11,navy);
    rim(0,0,5.1,7.25,.98,bronze);
    rim(0,0,5.35,5.73,.44,null);
    for(let i=0;i<9;i++) {
      const a=i*Math.PI*2/9,x=Math.cos(a),y=Math.sin(a);
      blade(x*4,y*4,5.4,7,3.1,3,a,i%3?steel:bronze);
      blade(x*4,y*4,6.18,6.2,.84,2.7,a,null);
    }
    hub(0,0,5.4,3,6,steel);
    hub(0,0,8.47,2.54,.4,null);
    port.set(0,0,9);
  } else {
    // Bearing track with overlapping ceramic eclipse shutters and
    // individual conducting rails. Keep the pylon faces unobstructed.
    rim(0,0,0,46,1.65,navy);rim(0,0,.8,47.9,.37,null);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,x=46*Math.cos(a),y=46*Math.sin(a);
      blade(x,y,0,16,6.5,-5,a+.75,i%2?steel:0x435075);
      blade(x,y,1.2,14,1.8,-4.5,a+.75,null);
      box(x,y,1.8,5.4,6.2,2.4,i%2?0x847457:0xc4965f,a);
      box(x,y,3.2,4.2,1.6,.5,navy,a);
      box(x,y,3.6,3,.66,.26,null,a);
    }
    port.set(0,0,4);
  }
  const {group,light}=finish(),pair=[group];
  if(wave!==16)pair.push(group.clone());
  const [x,y,z]=mounts[wave];
  for(const [i,g] of pair.entries()){
    g.name='Articulated battery '+wave+'-'+i;
    g.position.set(i?-x:x,y,z);
    g.scale.x=i?-1:1;
  }
  const color=new THREE.Color(tint);
  function animate(t,wind,recoil) {
    light.color.copy(color).multiplyScalar(1.03+wind*1.8+recoil*2.1);
    for (let i=0;i<pair.length;i++) {
      const s=i?-1:1,g=pair[i];
      if(wave===3)g.rotation.z=s*(.12*Math.sin(t*2.8)+.4*wind-.16*recoil);
      if(wave===6)g.rotation.z=s*(t*1.25+wind*wind*1.6);
      if(wave===9)g.rotation.y=s*(.76+.09*Math.sin(t*4)-wind*.65);
      if(wave===12)g.position.z=z+wind*2.3-recoil*3.5;
      if(wave===14)g.rotation.z=s*(.27*Math.sin(t*2.3)+wind*.46-.38*recoil);
      if(wave===18){g.rotation.z=s*(.35+wind*.95);g.position.z=z+2*wind-3*recoil;}
      if(wave===26){g.rotation.z=s*(wind*2.46+.3*t);g.position.z=z+4*wind-5*recoil;}
      if(wave===21){g.rotation.z=s*(.68*t+wind*wind*3);g.position.z=z+3*wind-3*recoil;}
      if(wave===16)g.rotation.z=t*.18+wind*.28+recoil*.04;
    }
  }
  return {pair,port,animate,tint};
}
