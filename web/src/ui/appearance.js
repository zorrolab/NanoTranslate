import { byId, setText, persist, restore, placePopup } from './dom.js';

function applyTheme() {
  const theme =
    restore('theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  byId('theme').title = theme === 'dark' ? '切换为浅色' : '切换为深色';
  byId('theme').setAttribute('aria-label', byId('theme').title);
}
applyTheme();
byId('theme').onclick = () => {
  persist('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  applyTheme();
};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', applyTheme);

window.addEventListener('storage', (event) => {
  if (!event.key || event.key === 'theme') applyTheme();
});

const body = document.body,
  root = document.documentElement;
const fonts = byId('fonts');

const compact = matchMedia('(max-width:560px)');
const normalSize = () => (compact.matches ? 18 : 20);
let size = Number(restore('fontSize')) || normalSize();

function setSize(v) {
  size = Math.max(16, Math.min(30, v));
  root.style.setProperty('--size', size + 'px');
  setText('currentSize', size + ' px');
  for (const b of document.querySelectorAll('[data-zoom]'))
    b.disabled = b.dataset.zoom === '1' ? size >= 30 : size <= 16;
  byId('defaultFont').disabled = size === normalSize();
}

for (const b of document.querySelectorAll('[data-zoom]'))
  b.onclick = () => {
    setSize(size + Number(b.dataset.zoom) * 2);
    persist('fontSize', String(size));
  };
byId('defaultFont').onclick = () => {
  setSize(normalSize());
  try {
    localStorage.removeItem('fontSize');
  } catch {}
};
compact.addEventListener('change', () => setSize(Number(restore('fontSize')) || normalSize()));
setSize(size);

function focusMode() {
  const active = body.classList.toggle('focus');
  const b = byId('expand');
  b.setAttribute('aria-pressed', String(active));
  b.title = active ? '退出专注模式 (Esc)' : '专注模式';
  b.setAttribute('aria-label', b.title);
  window.scrollTo({ top: 0 });
}

byId('expand').onclick = focusMode;
window.addEventListener('keydown', (e) => {
  if (
    e.key === 'Escape' &&
    body.classList.contains('focus') &&
    !document.querySelector('dialog[open],:popover-open')
  )
    focusMode();
});

fonts.addEventListener('toggle', () => {
  if (fonts.matches(':popover-open')) placePopup(fonts, byId('type'));
});

for (const event of ['scroll', 'resize'])
  window.addEventListener(
    event,
    () => {
      if (fonts.matches(':popover-open')) placePopup(fonts, byId('type'));
    },
    { passive: true },
  );
