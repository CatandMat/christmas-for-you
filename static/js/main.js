import { config } from './config.js';
import { createFallback } from './fallback.js';
import { eggAt, installControls } from './interaction.js';

const page = document.querySelector('#experience');
const canvas = document.querySelector('#scene');
const fallback = document.querySelector('#fallback-scene');
const star = document.querySelector('#tree-star');
const hint = document.querySelector('#star-hint');
const skip = document.querySelector('#skip');
const message = document.querySelector('#love-message');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let intro = reduced.matches ? config.introSeconds : 0;
let startedEgg = -Infinity;
let time = 0;
let previous = 0;
let frameId = 0;
let stage;
let showingMessage = false;

document.querySelector('#greeting-title').textContent = config.title;
document.querySelector('#greeting-subtitle').textContent = config.subtitle;
document.querySelector('#gift-label').textContent = config.giftLabel;
installControls(reduced);
if (!reduced.matches) page.classList.add('opening');

function finishIntro() {
  intro = config.introSeconds;
  page.classList.remove('opening');
  if (document.activeElement === skip) document.querySelector('#open-letter').focus({ preventScroll: true });
  skip.hidden = true;
}

function activateEgg() {
  if (intro < config.introSeconds || eggAt(time - startedEgg).active) return;
  startedEgg = time;
  hint.disabled = true;
}

star.addEventListener('click', activateEgg);
hint.addEventListener('click', activateEgg);
skip.addEventListener('click', finishIntro);
reduced.addEventListener('change', () => { if (reduced.matches) finishIntro(); });

function useFallback() {
  stage?.dispose?.();
  canvas.hidden = true;
  fallback.hidden = false;
  page.classList.add('fallback');
  document.querySelector('#fallback-note').hidden = false;
  stage = createFallback(fallback);
  stage.resize();
  finishIntro();
}

function frame(now) {
  const delta = previous ? Math.min((now - previous) / 1000, .25) : 0;
  previous = now;
  time += delta;
  intro = Math.min(config.introSeconds, intro + delta);
  if (intro >= config.introSeconds && !skip.hidden) finishIntro();
  const egg = eggAt(time - startedEgg);
  if (reduced.matches && egg.active) {
    egg.morph = egg.message ? 1 : 0;
    egg.scatter = 0;
    egg.decoration = 1 - egg.morph;
  }
  const position = stage.draw({ time, intro, delta, egg, reduced: reduced.matches });
  if (position) star.style.transform = `translate(${position.x}px, ${position.y}px) translate(-50%, -50%)`;
  star.hidden = intro < config.introSeconds || egg.active;
  hint.disabled = egg.active;
  if (showingMessage !== egg.message) {
    showingMessage = egg.message;
    message.textContent = egg.message ? config.loveMessage : '';
    message.classList.toggle('visible', egg.message);
    page.classList.toggle('showing-love', egg.message);
  }
  frameId = requestAnimationFrame(frame);
}

// 切到后台时停止提交帧，恢复时不补算离开期间的动画。
function pauseOrResume() {
  cancelAnimationFrame(frameId);
  previous = 0;
  if (!document.hidden) frameId = requestAnimationFrame(frame);
}

async function start() {
  try {
    const { createScene } = await import('./scene.js');
    stage = createScene(canvas);
  } catch (error) {
    console.warn('三维场景初始化失败，已切换到星光预览。', error);
  }
  if (stage) stage.resize(); else useFallback();
  const observer = new ResizeObserver(() => stage.resize());
  observer.observe(page);
  document.addEventListener('visibilitychange', pauseOrResume);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (!canvas.hidden) useFallback();
  });
  pauseOrResume();
}

start();
