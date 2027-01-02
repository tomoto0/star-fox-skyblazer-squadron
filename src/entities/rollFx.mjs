import * as THREE from 'three';
import { rollPhase } from '../game/barrelRoll.mjs';

export const DEFLECT_FLASH = 0.28;

// Each scene owns its own meshes and uniforms; only the visual recipe is shared.
export function createRollArcs(parent) {
  const rollArcs = [];
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.TorusGeometry(6.0 + i * 1.25, 0.58 - i * 0.1, 6, 28, Math.PI * 1.28);
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffffff : 0x9ef0ff,
      transparent: true, opacity: 0, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    parent.add(m);
    rollArcs.push(m);
  }
  return rollArcs;
}

export function createShieldFx(parent) {
  const group = new THREE.Group();
  const shellGeo = new THREE.IcosahedronGeometry(4.65, 2);
  const shellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(0x66f0ff) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);
        float scan = 0.72 + 0.28 * sin(vLocalPos.z * 3.8 - uTime * 14.0);
        float alpha = clamp((fresnel * 0.92 + 0.12) * scan * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(uColor * (1.05 + fresnel * 0.55), alpha);
      }
    `,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  group.add(shell);

  const cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(4.72, 1));
  const cageMat = new THREE.LineBasicMaterial({
    color: 0xa6fbff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const cage = new THREE.LineSegments(cageGeo, cageMat);
  group.add(cage);

  group.visible = false;
  parent.add(group);
  return { group, shell, shellMat, cage, cageMat };
}

// Positions are relative to the parent: world coordinates on the campaign rail,
// local coordinates in the rotating flight frame in Air Duel.
export function updateRollFx({ rollArcs, shieldFx }, dt, {
  x = 0, y = 0, z = 0, time, remaining, angle, guard, deflect = 0, damage = 0,
}) {
  const phase = rollPhase(remaining);
  const rollK = Math.sin(phase * Math.PI);
  for (let i = 0; i < rollArcs.length; i++) {
    const arc = rollArcs[i];
    if (remaining > 0) {
        arc.material.opacity = rollK * (0.68 - i * 0.12);
      arc.position.set(x, y, z + 1);
      arc.rotation.z = angle * (1.35 + i * 0.35) + i * 1.7;
      arc.scale.setScalar(0.62 + phase * 0.96);
    } else arc.material.opacity = Math.max(0, arc.material.opacity - dt * 4.5);
  }

  const { group, shellMat, cageMat } = shieldFx;
  const defK = deflect / DEFLECT_FLASH;
  const dmgK = damage / 0.45;
  const opacity = Math.max(rollK * 0.56, defK * 0.95, dmgK * 0.85);
  if (opacity > 0.015) {
    group.visible = true;
    group.position.set(x, y, z);
    group.rotation.set(time * 0.9, time * 1.5, angle * 0.5);
    const sc = 1.0 + defK * 0.18 + dmgK * 0.10;
    // Titan's extended deflector reaches beyond the plated engine pods.
    const radius=sc*(guard?1+.4*Math.max(rollK,defK):1);
    group.scale.set(radius * 1.28, radius * .82, radius * 1.48);
    shellMat.uniforms.uTime.value = time;
    shellMat.uniforms.uOpacity.value = opacity;
    if (dmgK > defK && dmgK > rollK * 0.8) {
      shellMat.uniforms.uColor.value.setHex(0xff526c);
      cageMat.color.setHex(0xffa676);
    } else if (defK > 0.05) {
      shellMat.uniforms.uColor.value.setHex(guard?0xffd465:0xa8fff6);
      cageMat.color.setHex(0xffffff);
    } else {
      shellMat.uniforms.uColor.value.setHex(guard?0xffae42:0x66e8ff);
      cageMat.color.setHex(0xa8f5ff);
    }
    cageMat.opacity = THREE.MathUtils.clamp(opacity * (defK > 0.1 ? 0.85 : 0.42), 0, 0.85);
  } else {
    group.visible = false;
  }
}
