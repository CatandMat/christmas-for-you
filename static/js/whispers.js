const byId = (name) => document.getElementById(`whisper-${name}`);
const launch = byId('launch');
const dialog = byId('dialog');
const close = byId('close');
const lock = byId('lock');
const unlock = byId('unlock');
const key = byId('key');
const history = byId('history');
const list = byId('list');
const empty = byId('empty');
const more = byId('more');
const compose = byId('compose');
const sender = byId('sender');
const body = byId('body');
const file = byId('file');
const preview = byId('preview');
const previewImage = byId('preview-image');
const emoji = byId('emoji');
const emojiToggle = byId('emoji-toggle');
const send = byId('send');
const status = byId('status');
const retry = byId('retry');

const people = { me: { name: '我', avatar: '🦌' }, baby: { name: '宝宝', avatar: '🐻' } };
const emojiChoices = [
  ['❤️', '爱心'], ['😘', '亲亲'], ['🫂', '拥抱'], ['🥰', '喜欢'],
  ['🎄', '圣诞树'], ['🎁', '礼物'], ['❄️', '雪花'], ['✨', '闪光'],
];
const timeFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fileLimit = 5 * 1024 * 1024;
const textLimit = 2000;
const blank = /^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufe0e\ufe0f]*$/u;
const rendered = new Map();
let latestCursor = null;
let oldestCursor = null;
let syncTask;
let generation = 0;
let poll;
let ready = false;
let locked = false;
let posting = false;
let attachment;
let previewUrl;

function showStatus(message, busy = false) {
  status.textContent = message;
  status.setAttribute('aria-busy', String(busy));
}

async function api(url, payload) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const options = { cache: 'no-store', signal: controller.signal };
    if (payload !== undefined) {
      options.method = 'POST';
      options.headers = { 'X-Whispers-Request': '1' };
      if (payload instanceof FormData) options.body = payload;
      else {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(payload);
      }
    }
    const response = await fetch(url, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error(result.error || '连接暂时不可用，请稍后再试。'), { status: response.status });
    }
    return result;
  } catch (error) {
    if (error.status) throw error;
    throw new Error('连接暂时不可用，请稍后再试。');
  } finally {
    clearTimeout(timeout);
  }
}

function messagePage(direction, cursor) {
  const url = new URL(dialog.dataset.messages, location.href);
  if (cursor !== null) url.searchParams.set(direction, cursor);
  return api(url);
}

function formatTime(iso) {
  const parts = Object.fromEntries(timeFormat.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function messageNode(message) {
  const item = document.createElement('li');
  item.className = 'whisper-message';
  item.dataset.sender = message.sender;
  const person = people[message.sender];
  const avatar = document.createElement('span');
  avatar.className = 'whisper-avatar';
  avatar.textContent = person.avatar;
  avatar.setAttribute('aria-hidden', 'true');

  const card = document.createElement('div');
  card.className = 'whisper-card';
  const meta = document.createElement('div');
  meta.className = 'whisper-meta';
  const nickname = document.createElement('strong');
  nickname.textContent = person.name;
  const time = document.createElement('time');
  time.dateTime = message.created_at;
  time.textContent = formatTime(message.created_at);
  time.title = '北京时间';
  meta.append(nickname, time);
  card.append(meta);

  if (message.body) {
    const text = document.createElement('p');
    text.className = 'whisper-copy';
    text.textContent = message.body;
    card.append(text);
  }
  if (message.image_url) {
    const image = document.createElement('img');
    image.className = 'whisper-image';
    image.alt = `${person.name}发送的表情包`;
    image.loading = 'lazy';
    image.decoding = 'async';
    const scale = Math.min(1, 190 / message.image_width, 150 / message.image_height);
    image.width = Math.max(1, Math.round(message.image_width * scale));
    image.height = Math.max(1, Math.round(message.image_height * scale));
    image.style.width = `${image.width}px`;
    image.src = message.image_url;
    card.append(image);
  }
  item.append(avatar, card);
  return item;
}

function appendMessages(messages) {
  // Walk descending rows from the end so each insertion only scans as far as its successor.
  for (const message of [...messages].reverse()) {
    if (rendered.has(message.id)) continue;
    const node = messageNode(message);
    const sortKey = `${message.created_at}/${String(message.id).padStart(18, '0')}`;
    node.dataset.order = sortKey;
    let next = list.firstElementChild;
    while (next && next.dataset.order > sortKey) next = next.nextElementSibling;
    list.insertBefore(node, next);
    rendered.set(message.id, node);
  }
  empty.hidden = rendered.size !== 0;
}

function showLocked() {
  generation += 1;
  ready = false;
  locked = true;
  latestCursor = null;
  oldestCursor = null;
  rendered.clear();
  list.replaceChildren();
  dialog.classList.remove('is-ready');
  compose.hidden = history.hidden = lock.hidden = retry.hidden = more.hidden = true;
  unlock.hidden = false;
}

function showReady() {
  ready = true;
  locked = false;
  lock.hidden = history.hidden = compose.hidden = false;
  unlock.hidden = retry.hidden = true;
  dialog.classList.add('is-ready');
}

async function refresh() {
  if (syncTask) return syncTask;
  const current = generation;
  syncTask = (async () => {
    try {
      let page;
      do {
        const wasInitial = latestCursor === null;
        page = await messagePage('after', latestCursor);
        if (generation !== current) return;
        if (wasInitial) {
          oldestCursor = page.messages.at(-1)?.id ?? null;
          more.hidden = !page.more;
        }
        latestCursor = page.messages[0]?.id ?? latestCursor;
        showReady();
        appendMessages(page.messages);
        if (wasInitial) break;
      } while (page.more && dialog.open);
      if (status.getAttribute('aria-busy') === 'true') showStatus('');
    } catch (error) {
      if (generation !== current) return;
      if (error.status === 401) {
        showLocked();
        showStatus('');
      } else if (!ready) {
        unlock.hidden = true;
        retry.hidden = error.status === 503;
        showStatus(error.message);
      }
    }
  })().finally(() => { syncTask = undefined; });
  return syncTask;
}

function setViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
  dialog.style.setProperty('--whisper-viewport', `${viewport.height}px`);
  dialog.style.setProperty('--whisper-keyboard-bottom', `${bottom}px`);
  dialog.classList.toggle('has-keyboard', viewport.height < innerHeight - 100);
}

function closeBoard() {
  if (!dialog.open || dialog.classList.contains('is-closing')) return;
  if (reducedMotion.matches) {
    dialog.close();
    return;
  }
  dialog.classList.add('is-closing');
  setTimeout(() => dialog.close(), 170);
}

launch.addEventListener('click', () => {
  dialog.showModal();
  setViewport();
  if (!ready && !locked) showStatus('正在连接留言板…', true);
  refresh();
  poll = setInterval(() => {
    if (!document.hidden && !locked) refresh();
  }, 5000);
});

close.addEventListener('click', closeBoard);
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeBoard();
});
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeBoard();
});
dialog.addEventListener('close', () => {
  clearInterval(poll);
  dialog.classList.remove('is-closing');
  setEmoji(false);
  key.value = '';
  launch.focus({ preventScroll: true });
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dialog.open && !locked) refresh();
});
window.visualViewport?.addEventListener('resize', () => { if (dialog.open) setViewport(); });
window.visualViewport?.addEventListener('scroll', () => { if (dialog.open) setViewport(); });

retry.addEventListener('click', () => {
  retry.hidden = true;
  showStatus('正在连接留言板…', true);
  refresh();
});

unlock.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = unlock.querySelector('button');
  button.disabled = true;
  showStatus('正在验证口令…', true);
  try {
    await api(dialog.dataset.unlock, { key: key.value });
    await syncTask;
    locked = false;
    key.value = '';
    key.blur();
    await refresh();
    if (dialog.open && ready) close.focus();
  } catch (error) {
    showStatus(error.message);
  } finally {
    button.disabled = false;
  }
});

lock.addEventListener('click', async () => {
  lock.disabled = true;
  try {
    await api(dialog.dataset.lock, {});
    showLocked();
    body.value = '';
    setAttachment();
    setEmoji(false);
    showStatus('留言板已锁定。');
    if (dialog.open) close.focus();
  } catch (error) {
    if (error.status === 401) showLocked();
    showStatus(error.message);
  } finally {
    lock.disabled = posting;
  }
});

more.addEventListener('click', async () => {
  const current = generation;
  more.disabled = true;
  try {
    const page = await messagePage('before', oldestCursor);
    if (generation !== current) return;
    oldestCursor = page.messages.at(-1)?.id ?? oldestCursor;
    appendMessages(page.messages);
    more.hidden = !page.more;
    if (!page.more) history.focus({ preventScroll: true });
    showStatus('');
  } catch (error) {
    if (generation !== current) return;
    if (error.status === 401) showLocked();
    showStatus(error.message);
  } finally {
    more.disabled = false;
  }
});

function updateSend() {
  send.disabled = posting || [...body.value].length > textLimit || (blank.test(body.value) && !attachment);
}

function setAttachment(selected) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  attachment = selected;
  previewUrl = selected ? URL.createObjectURL(selected) : undefined;
  previewImage.removeAttribute('src');
  preview.hidden = !selected;
  file.value = '';
  if (selected) {
    previewImage.src = previewUrl;
    byId('file-name').textContent = selected.name;
  }
  updateSend();
}

function setEmoji(open) {
  emoji.hidden = !open;
  emojiToggle.setAttribute('aria-expanded', String(open));
}

for (const [symbol, name] of emojiChoices) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = symbol;
  button.setAttribute('aria-label', name);
  button.addEventListener('click', () => {
    const { selectionStart: start, selectionEnd: end, value } = body;
    if ([...value.slice(0, start), ...symbol, ...value.slice(end)].length > textLimit) {
      showStatus('每条留言最多 2000 个字符。');
      return;
    }
    body.setRangeText(symbol, start, end, 'end');
    setEmoji(false);
    body.focus();
    showStatus('');
    updateSend();
  });
  emoji.append(button);
}

emojiToggle.addEventListener('click', () => setEmoji(emoji.hidden));
byId('attach').addEventListener('click', () => file.click());
byId('remove').addEventListener('click', () => {
  setAttachment();
  showStatus('');
  byId('attach').focus();
});
file.addEventListener('change', () => {
  const selected = file.files[0];
  if (!selected) return;
  const allowed = /^image\/(png|jpeg|webp|gif)$/i.test(selected.type) ||
    (!selected.type && /\.(png|jpe?g|webp|gif)$/i.test(selected.name));
  if (!allowed || selected.size > fileLimit || selected.size === 0) {
    file.value = '';
    showStatus('请选择不超过 5 MiB 的 PNG、JPG、WebP 或 GIF 图片。');
    return;
  }
  setAttachment(selected);
  showStatus('');
});
previewImage.addEventListener('error', () => {
  if (!attachment) return;
  setAttachment();
  showStatus('无法预览这张图片，请选择其他表情包。');
});

body.addEventListener('input', () => {
  showStatus([...body.value].length > textLimit ? '每条留言最多 2000 个字符。' : '');
  updateSend();
});

compose.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const payload = new FormData(compose);
  if (attachment) payload.set('image', attachment);
  posting = true;
  const controls = [lock, sender, body, emojiToggle, byId('attach'), byId('remove')];
  for (const control of controls) control.disabled = true;
  setEmoji(false);
  updateSend();
  showStatus('正在发送…');
  try {
    const message = await api(dialog.dataset.messages, payload);
    if (ready) {
      appendMessages([message]);
      history.scrollTop = 0;
    }
    body.value = '';
    setAttachment();
    showStatus('');
    if (dialog.open && !locked) refresh();
  } catch (error) {
    if (error.status === 401) showLocked();
    showStatus(error.message);
  } finally {
    posting = false;
    for (const control of controls) control.disabled = false;
    updateSend();
  }
});

launch.hidden = false;
