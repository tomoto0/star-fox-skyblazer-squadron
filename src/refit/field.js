import * as THREE from 'three';

// Each face owns its barycentric coordinates. Normalised edge distances
// keep the shield lines a pixel wide as the boss approaches or retreats.
const panel = new THREE.IcosahedronGeometry(1, 2);
const corners = new Float32Array(panel.attributes.position.count * 3);
for (let i = 0; i < corners.length; i += 9) {
  corners[i] = corners[i + 4] = corners[i + 8] = 1;
}
panel.setAttribute('corner', new THREE.BufferAttribute(corners, 3));
panel.userData.shared = true;

export function reactorField(radius) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute vec3 corner;
      varying vec3 vCorner, vNormal, vEye;
      varying float vHeight;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vEye = -p.xyz;
        vCorner = corner;
        vNormal = normalMatrix * position;
        vHeight = position.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 vCorner, vNormal, vEye;
      varying float vHeight;
      uniform float time;
      void main() {
        vec3 width = max(fwidth(vCorner), vec3(.0001));
        vec3 px = vCorner / width;
        float edge = 1. - smoothstep(.12, 1., min(px.x, min(px.y, px.z)));
        float rim = 1. - max(0., dot(normalize(vNormal), normalize(vEye)));
        float sweep = 1. - smoothstep(0., .22, abs(vHeight - 1.28 * sin(time * 2.1)));
        float intensity = .07 + .64 * rim * rim + .15 * sweep
          + edge * (.24 + .36 * sweep) / (1. + dot(width, vec3(.7)));
        gl_FragColor = vec4(mix(vec3(.035, .58, 1.), vec3(.52, 1., 1.), sweep), intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const field = new THREE.Mesh(panel, material);
  field.scale.setScalar(radius * 1.04);
  return field;
}
