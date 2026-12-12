import { letter } from './letter.js';

const restrict = (value, min, max) => Math.min(max, Math.max(min, value));
const curve = (a, b, t) => {
  const x = restrict((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

// 彩蛋由一条时间轴控制，只有上一轮完整结束后才能再次触发。
export function eggAt(elapsed) {
  const active = elapsed >= 0 && elapsed < 7.45;
  return {
    active,
    elapsed,
    morph: active ? curve(.46, 2.33, elapsed) * (1 - curve(5.03, 7.0, elapsed)) : 0,
    scatter: active ? .91 * (curve(0, .72, elapsed) - curve(.72, 2.25, elapsed) + curve(5.14, 5.84, elapsed) - curve(5.84, 7.26, elapsed)) : 0,
    decoration: active ? 1 - curve(0, .58, elapsed) + curve(6.60, 7.45, elapsed) : 1,
    message: active && elapsed >= 1.82 && elapsed < 5.46,
  };
}

export function bindGestures(canvas, state) {
  const pointers = new Map();
  const interacted = () => { state.pauseUntil = performance.now() + 1350; };
  const distance = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
    state.dragging = true;
    interacted();
  });
  canvas.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const oldSpan = pointers.size === 2 ? distance() : 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (oldSpan > 4) {
      state.zoom = restrict(state.zoom * distance() / oldSpan, .82, 1.20);
    } else if (pointers.size === 1) {
      state.angle += (event.clientX - previous.x) * .008;
      state.tilt = restrict(state.tilt + (event.clientY - previous.y) * .0019, -.025, .33);
    }
    interacted();
  });
  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size === 0) {
      state.dragging = false;
      canvas.classList.remove('dragging');
    }
    interacted();
  };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 14 : event.deltaMode === 2 ? 155 : 1;
    state.zoom = restrict(state.zoom * Math.exp(-event.deltaY * scale * .00082), .82, 1.20);
    interacted();
  }, { passive: false });
}

export function installControls(reduced) {
  const dialog = document.querySelector('#letter-dialog');
  const gift = document.querySelector('#open-letter');
  const text = document.querySelector('#letter-typing');
  const scroller = document.querySelector('#letter-scroll');
  const skip = document.querySelector('#finish-letter');
  const hearts = dialog.querySelector('.letter-hearts');
  const symbols = Array.from(letter);
  let timer;
  let index = 0;
  document.querySelector('#letter-accessible').textContent = letter;
  function finishLetter() {
    clearTimeout(timer);
    text.textContent = letter;
    text.classList.remove('typing');
    if (document.activeElement === skip) scroller.focus();
    skip.disabled = true;
  }
  function type() {
    if (!dialog.open) return;
    if (index >= symbols.length) { finishLetter(); return; }
    const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 14;
    text.textContent += symbols[index++];
    if (nearBottom) scroller.scrollTop = scroller.scrollHeight;
    timer = setTimeout(type, /[\n。！？]/.test(symbols[index - 1]) ? 75 : 25);
  }
  gift.addEventListener('click', () => {
    index = 0;
    text.textContent = '';
    skip.disabled = false;
    dialog.showModal();
    scroller.scrollTop = 0;
    if (reduced.matches) { finishLetter(); return; }
    hearts.replaceChildren(...Array.from({ length: 16 }, (_, i) => {
      const heart = document.createElement('span');
      heart.textContent = i % 3 ? '♡' : '♥';
      heart.style.cssText = `--x:${i % 2 ? 88 + Math.random() * 15 : Math.random() * 11 - 4}%;--size:${9 + Math.random() * 14}px;--time:${3 + Math.random() * 3}s;--delay:${Math.random() * 2}s;--drift:${i % 2 ? 64 : -61}px`;
      return heart;
    }));
    text.classList.add('typing');
    timer = setTimeout(type, 820);
  });
  skip.addEventListener('click', finishLetter);
  dialog.querySelector('.close-letter').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    hearts.replaceChildren();
    gift.focus({ preventScroll: true });
  });

  const full = document.querySelector('#fullscreen');
  const page = document.querySelector('#experience');
  const fullscreenDialog = dialog.parentNode;
  const status = document.querySelector('#action-status');
  let statusTimer;
  function notify(message) {
    clearTimeout(statusTimer);
    status.textContent = message;
    status.hidden = false;
    statusTimer = setTimeout(() => { status.hidden = true; }, 3400);
  }
  if (document.fullscreenEnabled && page.requestFullscreen) {
    full.hidden = false;
    full.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await page.requestFullscreen();
      } catch { notify('当前浏览器未能进入全屏。'); }
    });
    document.addEventListener('fullscreenchange', () => {
      const open = Boolean(document.fullscreenElement);
      (open ? page : fullscreenDialog).append(dialog);
      const label = open ? '退出全屏' : '进入全屏';
      full.setAttribute('aria-label', label);
      full.setAttribute('aria-pressed', String(open));
      full.title = label;
    });
  }
  const audio = document.querySelector('#music');
  const musicButton = document.querySelector('#music-control');
  if (audio) {
    let pending = false;
    audio.volume = .54;
    musicButton.addEventListener('click', async () => {
      if (pending) return;
      if (!audio.paused) { audio.pause(); return; }
      pending = true;
      try { await audio.play(); }
      catch { notify('音乐暂时无法播放，请稍后再试。'); }
      finally { pending = false; }
    });
    const reflectMusic = () => {
      const label = audio.paused ? '播放背景音乐' : '暂停背景音乐';
      musicButton.setAttribute('aria-label', label);
      musicButton.setAttribute('aria-pressed', String(!audio.paused));
      musicButton.title = label;
    };
    audio.addEventListener('play', reflectMusic);
    audio.addEventListener('pause', reflectMusic);
  }
}
