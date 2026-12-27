import * as THREE from 'three';

// Reuse the same ring pool for the curved pressure front of a smart bomb
// and the twin, much smaller ripples produced by projectiles and deflections.
export const ripple = new THREE.RingGeometry(.63, 1.02, 88, 4);
export const shell = new THREE.SphereGeometry(1, 48, 28);

export function waveMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, blending: THREE.AdditiveBlending,
    uniforms: {
      tint: { value: new THREE.Color() }, age: { value: 0 },
      power: { value: 0 }, globe: { value: false },
    },
    vertexShader: `
      uniform bool globe;
      varying vec3 point, eye, n;
      void main() {
        point = position;
        vec3 p = position;
        if (!globe) p.z += .045 * sin((length(p.xy) - .63) * 8.);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        eye = -v.xyz;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float age, power;
      uniform bool globe;
      varying vec3 point, eye, n;

      float ridge(float x, float width, float aa) {
        return (1. - smoothstep(width, width + aa, abs(x))) * width / (width + .45 * aa);
      }

      void main() {
        float intensity;
        vec3 col = tint;
        if (globe) {
          float rim = 1. - abs(dot(normalize(n), normalize(eye)));
          float filaments = sin(point.y * 42. + sin(point.x * 16. + age * 8.) * 3. - age * 17.);
          intensity = pow(rim, 3.) * (.84 + .36 * filaments) + .023;
          col = mix(vec3(1., .38, .09), tint, smoothstep(.15, .64, age + .3 * rim));
        } else {
          float r = length(point.xy);
          float a = atan(point.y, point.x);
          float arc = .5 + .5 * sin(9. * a + sin(5. * a + age * 4.) - age * 5.);
          float aa = max(.011, fwidth(r));
          float front = ridge(r - .96 + .012 * arc, .022, aa);
          float echo = ridge(r - .84 + .13 * age - .02 * arc, .014, aa);
          float mist = smoothstep(.64, .95, r) * (1. - smoothstep(.95, 1.01, r));
          intensity = 1.42 * front + .72 * echo * arc + .43 * mist;
          col = mix(tint, vec3(1.), .24 * front);
        }
        gl_FragColor = vec4(col, power * intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
