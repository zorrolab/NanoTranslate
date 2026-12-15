const byId = (id) => document.getElementById(id);

const setText = (id, text) => {
  byId(id).textContent = text;
};

const duration = (ms) =>
  ms < 1000 ? Math.max(1, Math.round(ms)) + ' ms' : (ms / 1000).toFixed(2) + ' s';
const restore = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const persist = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    toast('当前浏览器只允许本次使用，设置无法保存。');
  }
};

let toastTimer;

function toast(text) {
  clearTimeout(toastTimer);
  setText('toast', text);
  byId('toast').hidden = false;
  toastTimer = setTimeout(() => (byId('toast').hidden = true), 2900);
}

function placePopup(p, anchor) {
  const r = anchor.getBoundingClientRect(),
    w = p.offsetWidth,
    h = p.offsetHeight;
  const x = anchor === byId('type') ? r.left - 6 : r.left + r.width / 2 - w / 2;
  const top =
    r.bottom + 10 + h > innerHeight - 12 && r.top > h + 20 ? r.top - h - 10 : r.bottom + 10;
  p.style.left = Math.max(12, Math.min(innerWidth - w - 12, x)) + 'px';
  p.style.top = Math.max(12, Math.min(innerHeight - h - 12, top)) + 'px';
}

export { byId, setText, duration, restore, persist, toast, placePopup };
