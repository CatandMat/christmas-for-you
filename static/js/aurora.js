import * as THREE from 'three';

// 全屏着色器生成天幕、具有纵向纹理的流动极光和远处层叠山脊。
export function createAurora() {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, .999, 1.); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime, uFade, uAspect;
      float hash(float p) { return fract(sin(p * 127.1 + 63.7) * 43758.5453); }
      float noise(float p) {
        float i = floor(p), f = fract(p);
        return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f));
      }
      float curtain(float d, float width, float x, float t) {
        float rays = .40 + .40 * noise(x * 153. + t * 1.1) + .24 * noise(x * 362. - t * .76);
        float broad = exp(-pow(d / width, 2.));
        float folds = .56 + .44 * noise(x * 37. - t * 1.7);
        float rim = exp(-pow(d / (width * .29), 2.));
        return broad * folds * (.54 + rays * .64) + rim * .24;
      }
      float ridge(float x, float seed) {
        return .026 * noise(x * 8. + seed) + .016 * noise(x * 23. + seed) + .009 * noise(x * 65. + seed);
      }
      void main() {
        vec2 uv = vUv;
        float x = uv.x, y = uv.y, t = uTime * .052;
        float horizon = .321;
        float mid = exp(-pow((y - horizon) / .25, 2.));
        vec3 color = mix(vec3(.015,.019,.039), vec3(.035,.071,.118), mid);
        color += vec3(.023,.034,.073) * exp(-pow((x - .47) * 2.7, 2.) - pow((y - .61) * 2.1, 2.));
        float auroraX = (x - .5) * mix(.75, 1., clamp(uAspect, .0, 1.)) + .5;
        float w = .766 + .077 * sin(auroraX * 8.9 + .8 + t) + .022 * sin(auroraX * 19.5 - t * .66);
        float w2 = .839 + .056 * sin(auroraX * 10.3 - .92 - t * .65) + .018 * sin(auroraX * 25. + t);
        float w3 = .82 + .067 * sin(auroraX * 9.7 + 2.55 + t) + .019 * sin(auroraX * 26. + t);
        float left = .79 * exp(-pow((x - .055) / .31, 2.));
        float right = .90 * exp(-pow((x - .9) / .30, 2.));
        float teal = curtain(y - w, .026 + .024 * noise(auroraX * 14. + t), auroraX, t);
        float violet = curtain(y - w2, .047, auroraX + .21, t);
        float blue = curtain(y - w3, .034, auroraX + .49, t);
        color += teal * vec3(.051,.303,.250) * (right + left * .17);
        color += violet * vec3(.224,.092,.258) * (left + right * .44);
        color += blue * vec3(.089,.171,.304) * (left * .60 + right * .54);
        float h1 = horizon + ridge(x, 4.1) * (.37 + abs(x - .5) * 2.2);
        float h2 = horizon - .014 + ridge(x, 9.9) * (.49 + abs(x - .49) * 1.65);
        float fadeBelow = smoothstep(horizon - .045, horizon, y);
        color = mix(color, vec3(.048,.083,.136), (1. - smoothstep(h1, h1 + .002, y)) * fadeBelow * .77);
        color = mix(color, vec3(.030,.055,.091), (1. - smoothstep(h2, h2 + .002, y)) * fadeBelow * .88);
        float water = (1. - smoothstep(horizon - .015, horizon + .015, y)) * smoothstep(.03,.27,y);
        float ripples = pow(.5 + .5 * sin(y * 1240. + noise(x * 22. + y * 140.) * 12. + t * 3.), 10.);
        float reflection = exp(-pow((x - .5) * 4.2, 2.)) * (.25 + .75 * noise(x * 49. - y * 3. + t));
        color += water * ripples * reflection * vec3(.045,.051,.07);
        float vignette = 1. - .43 * pow(length((uv - vec2(.5,.53)) * vec2(1.12,1.)), 1.65);
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - .5;
        gl_FragColor = vec4((color * vignette + grain * .012) * uFade, 1.);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
