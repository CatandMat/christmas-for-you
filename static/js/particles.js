import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const smooth = (left, right, value) => {
  const t = clamp((value - left) / (right - left));
  return t * t * (3 - 2 * t);
};

// 固定种子方便调整场景时进行前后对照。
export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// 这些颜色直接用于发光着色器，在合成时保留明亮的色相。
export function rgb(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
}

export function pointArray(count) {
  return {
    position: new Float32Array(count * 3),
    tint: new Float32Array(count * 3),
    style: new Float32Array(count * 4),
  };
}

export function setPoint(data, i, position, tint, style) {
  data.position.set(position, 3 * i);
  data.tint.set(tint, 3 * i);
  data.style.set(style, 4 * i);
}

export function pointCloud(data, { transform = '', extras = {}, uniforms = {} } = {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(data.tint, 3));
  geometry.setAttribute('aStyle', new THREE.BufferAttribute(data.style, 4));
  for (const [name, { array, size }] of Object.entries(extras)) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  const extraDeclarations = Object.entries(extras).map(([name, { size }]) =>
    `attribute ${size === 1 ? 'float' : `vec${size}`} ${name};`).join('\n');
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uOpacity: { value: 1 }, ...uniforms },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aTint;
      attribute vec4 aStyle;
      ${extraDeclarations}
      uniform float uTime, uPixel, uOpacity;
      uniform float uGather, uMorph, uScatter, uReveal, uHeartAngle;
      varying vec3 vTint;
      varying float vOpacity, vSpark;
      void main() {
        vec3 p = position;
        vec3 tint = aTint;
        float opacity = aStyle.y;
        float phase = aStyle.z;
        float flicker = .55 + .45 * sin(uTime * (0.8 + 2.9 * fract(phase * 9.31)) + phase * 31.4);
        float sparkle = pow(flicker, 11.0);
        float size = aStyle.x * (0.83 + .21 * flicker + .24 * sparkle * aStyle.w);
        ${transform}
        vec4 view = modelViewMatrix * vec4(p, 1.);
        float magnification = 17.0 / max(4.0, -view.z);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(size * uPixel * magnification, 1.0, 88.0);
        vTint = tint;
        vOpacity = opacity * uOpacity * (.54 + .37 * flicker + .32 * sparkle);
        vSpark = aStyle.w;
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying float vOpacity, vSpark;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float halo = exp(-r * r * 4.0) * .29;
        float core = exp(-r * r * 24.0) * .88;
        vec2 q = abs(p);
        float rays = exp(-q.x * 45.0 - q.y * 3.8) + exp(-q.y * 45.0 - q.x * 3.8);
        float edge = 1.0 - smoothstep(.71, 1.0, r);
        gl_FragColor = vec4(vTint, (halo + core + rays * vSpark * .48) * vOpacity * edge);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function updatePoints(points, time, pixel, opacity = 1) {
  const { uniforms } = points.material;
  uniforms.uTime.value = time;
  uniforms.uPixel.value = pixel;
  uniforms.uOpacity.value = opacity;
}

export function createStars(count) {
  const random = randomSource(196);
  const data = pointArray(count);
  for (let i = 0; i < count; i++) {
    const hero = random() > .958;
    const pale = random() > .76 ? [1, .83, .66] : [.72, .83, 1];
    setPoint(data, i, [(random() - .5) * 101, (random() - .46) * 54, -22 - random() * 33], pale,
      [hero ? 12 + random() * 12 : 3.7 + random() ** 2.3 * 10, hero ? .91 : .25 + random() ** 1.35 * .61, random(), hero ? .83 : .06]);
  }
  return pointCloud(data);
}

export function createRings(count) {
  const random = randomSource(1395);
  const data = pointArray(count);
  const rings = [2.64, 3.24, 3.9, 4.75, 5.67];
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const band = Math.floor(random() * rings.length);
    const dust = random() < .36;
    const spread = (.05 + band * .019) * (dust ? 11.5 : 1.8);
    const drift = (random() + random() - 1) * spread;
    const radius = rings[band] + drift + .06 * Math.sin(angle * (3 + band));
    const streak = .51 + .49 * Math.sin(3 * angle + band * 1.7) ** 2;
    const bright = random() > .983;
    const y = -.06 + .026 * Math.sin(angle * 7) + (dust ? random() ** 2 * .33 : random() * .025);
    const gold = random() > .21 ? [1, .74, .39] : [.68, .77, 1];
    setPoint(data, i, [Math.cos(angle) * radius, y, Math.sin(angle) * radius], gold,
      [bright ? 6 + random() * 4 : 1.27 + random() * 2.12, (dust ? .56 : 1.04) * streak, random(), bright ? 1 : 0]);
  }
  return pointCloud(data, { transform: 'p.y += .024 * sin(uTime * .6 + phase * 25.);' });
}
