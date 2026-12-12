import * as THREE from 'three';
import { createAurora } from './aurora.js';
import { createBloom } from './bloom.js';
import { config } from './config.js';
import { bindGestures } from './interaction.js';
import { createRings, createStars, smooth, TAU, updatePoints } from './particles.js';
import { createSnow } from './snow.js';
import { createTree, updateTree } from './tree.js';

export function createScene(canvas) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || Math.min(innerWidth, innerHeight) < 610;
  const limited = mobile && ((navigator.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 4);
  const quality = config.quality[limited ? 'low' : mobile ? 'mobile' : 'desktop'];
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 150);
  const bloom = createBloom(renderer, mobile);
  const aurora = createAurora();
  const sky = new THREE.Scene();
  const skyCamera = new THREE.Camera();
  const skyTexture = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  sky.add(aurora);
  scene.background = skyTexture.texture;
  const stars = createStars(quality.stars);
  const rings = createRings(quality.ring);
  const snow = createSnow(quality.snow);
  const tree = createTree(quality.particles);
  const state = { angle: .12, tilt: .115, zoom: 1, pauseUntil: 0, dragging: false };
  const projected = new THREE.Vector3();
  let pixel, w, h, zoom = 1, tilt = state.tilt;
  let resolutionScale = 1, slowFrames = 0, monitored = 0;
  let previous = '', skyFrame = -Infinity;

  const key = new THREE.DirectionalLight('#ffdcb4', 2.15);
  key.position.set(-3, 7, 5);
  const fill = new THREE.DirectionalLight('#abc9ff', 1.35);
  fill.position.set(4, 3, -5);
  scene.add(stars, rings, snow, tree.group, key, fill, new THREE.HemisphereLight('#c2d9ff', '#875240', 1.68));
  bindGestures(canvas, state);

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    pixel = Math.min(devicePixelRatio || 1, quality.dpr) * resolutionScale;
    renderer.setPixelRatio(pixel);
    renderer.setSize(w, h, false);
    const drawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    bloom.resize(drawSize.x, drawSize.y, resolutionScale);
    skyTexture.setSize(Math.max(1, Math.round(drawSize.x * .49)), Math.max(1, Math.round(drawSize.y * .49)));
    skyFrame = -Infinity;
    previous = '';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    aurora.material.uniforms.uAspect.value = camera.aspect;
  }

  function placeCamera() {
    const aspect = w / h;
    const short = 1 - smooth(430, 650, h);
    const landscape = short * smooth(1.20, 1.65, aspect);
    const viewHeight = Math.max(12.54 + short * 1.36 + landscape * 2.0, 6.05 / aspect);
    const distance = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / zoom;
    const target = 2.34 - .24 * (1 - smooth(.50, .88, aspect)) + short * .53 - landscape * .27;
    camera.position.set(0, target + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
    camera.lookAt(0, target, 0);
    camera.updateMatrixWorld();
  }

  function adapt(delta, intro, reduced) {
    if (reduced || intro < 2.1 || resolutionScale <= .63) return;
    monitored += 1;
    if (delta > .030) slowFrames += 1;
    if (monitored < 36) return;
    if (slowFrames / monitored > .60) {
      resolutionScale *= .85;
      const floor = mobile ? Math.min(12000, quality.particles) : 30000;
      const count = Math.max(floor, Math.round(quality.particles * resolutionScale));
      tree.needles.geometry.setDrawRange(0, count);
      resize();
    }
    slowFrames = 0;
    monitored = 0;
  }

  return {
    resize,
    draw({ time, intro, delta, egg, reduced }) {
      if (!w || !h) return null;
      const frameKey = `${state.angle}|${state.tilt}|${state.zoom}|${w}|${h}|${egg.morph}|${egg.active}`;
      if (reduced && previous === frameKey) return null;
      previous = frameKey;
      adapt(delta, intro, reduced);
      const ease = reduced ? 1 : 1 - Math.exp(-delta * 11);
      const zoomLimit = 1.08 + .12 * smooth(430, 650, h);
      zoom += (Math.min(zoomLimit, state.zoom) - zoom) * ease;
      tilt += (state.tilt - tilt) * ease;
      if (!reduced && !state.dragging && performance.now() > state.pauseUntil) {
        state.angle += delta * TAU / config.rotationSeconds * smooth(5.53, 6.62, intro);
      }
      placeCamera();
      const animation = reduced ? 0 : time;
      aurora.material.uniforms.uFade.value = smooth(0, 1.25, intro);
      aurora.material.uniforms.uTime.value = animation;
      // 极光变化缓慢，单独以较小纹理和较低频率刷新，保留粒子层的清晰度。
      if (time - skyFrame >= 1 / 20) {
        renderer.setRenderTarget(skyTexture);
        renderer.render(sky, skyCamera);
        skyFrame = time;
      }
      updatePoints(stars, animation, pixel, smooth(.21, 1.62, intro));
      updatePoints(snow, animation, pixel, smooth(.82, 2.79, intro));
      updatePoints(rings, animation, pixel, smooth(2.0, 4.93, intro) * (1 - egg.scatter * .19));
      rings.rotation.y = animation * .072;
      updateTree(tree, animation, pixel, intro, egg, state.angle);
      bloom.render(scene, camera, quality.bloom * (.8 + .2 * resolutionScale));
      tree.crown.getWorldPosition(projected).project(camera);
      return { x: (projected.x + 1) * w * .5, y: (1 - projected.y) * h * .5 };
    },
    dispose() {
      bloom.dispose();
      skyTexture.dispose();
      aurora.geometry.dispose();
      aurora.material.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      renderer.dispose();
    },
  };
}
