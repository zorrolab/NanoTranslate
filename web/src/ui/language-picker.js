import { byId, setText, placePopup } from './dom.js';
import * as languages from '../translation/languages.js';

const source = byId('source'),
  target = byId('target');

const availableCodes = [
  'zh',
  'en',
  'ja',
  'zh-Hant',
  ...languages.codes.filter((c) => !['en', 'ja', 'zh', 'zh-Hant'].includes(c)),
];
for (const id of ['source', 'target', 'from', 'to']) {
  if (id === 'source') source.add(new Option('自动识别', 'auto'));
  for (const code of availableCodes) byId(id).add(new Option(languages.label(code), code));
}
source.value = 'auto';
target.value = 'zh';
byId('from').value = 'en';
byId('to').value = 'zh';

const picker = byId('picker'),
  search = byId('search'),
  list = byId('matches');

const english = new Intl.DisplayNames('en', { type: 'language' });
let openFor,
  activeLang = -1,
  visibleLangs = [];
const words = {
  zh: 'zh-cn zhongwen 中文 汉语 simplified chinese',
  'zh-Hant': 'zh-tw 繁中 中文 traditional chinese',
  auto: 'detect auto 自动',
  ja: 'japanese riyu 日文',
  en: 'english yingyu 英文',
  ko: '韩文 korean',
};

export function languageLabels(detected) {
  for (const b of document.querySelectorAll('[data-lang]')) {
    const field = byId(b.dataset.lang),
      a = field === source;
    const code = field.value,
      label = a && code === 'auto' && detected ? languages.label(detected) : languages.label(code);
    b.querySelector('span').textContent = label;
    const desc =
      (a ? '原文语言，' : '目标语言，') +
      label +
      (a && code === 'auto' && detected ? '，已自动识别' : '');
    b.title = desc;
    b.setAttribute('aria-label', desc);
  }
}

function highlight(i, scroll = true) {
  if (!visibleLangs.length) {
    activeLang = -1;
    search.removeAttribute('aria-activedescendant');
    return;
  }
  activeLang = (i + visibleLangs.length) % visibleLangs.length;
  for (const [j, node] of Array.from(list.children).entries())
    node.classList.toggle('highlight', j === activeLang);
  const selected = list.children[activeLang];
  search.setAttribute('aria-activedescendant', selected.id);
  if (scroll) selected.scrollIntoView({ block: 'nearest' });
}

function pick(code) {
  const field = byId(openFor.dataset.lang);
  if (field.value !== code) {
    field.value = code;
    field.dispatchEvent(new Event('change'));
  }
  picker.hidePopover();
  openFor.focus({ preventScroll: true });
}

function filterLanguages() {
  const field = byId(openFor.dataset.lang),
    term = search.value.toLowerCase().trim();
  visibleLangs = Array.from(field.options, (x) => x.value).filter((c) => {
    const langs = c === 'auto' ? '' : english.of(c);
    return [c, langs, words[c], languages.label(c)].join(' ').toLowerCase().includes(term);
  });
  if (term)
    visibleLangs.sort(
      (a, b) => Number(b.toLowerCase() === term) - Number(a.toLowerCase() === term),
    );
  list.replaceChildren();
  byId('noMatch').hidden = visibleLangs.length > 0;
  for (const [i, code] of visibleLangs.entries()) {
    const row = document.createElement('div'),
      name = document.createElement('span'),
      abbr = document.createElement('span');
    row.id = 'lang-' + code;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(code === field.value));
    name.textContent = languages.label(code);
    abbr.className = 'key';
    abbr.textContent =
      code === 'auto' ? '' : code === 'zh' ? 'zh-CN' : code === 'zh-Hant' ? 'zh-TW' : code;
    row.append(name, abbr);
    if (code === field.value)
      row.append(document.querySelector('#copyText .i-check').cloneNode(true));
    row.onclick = () => pick(code);
    row.onpointermove = () => {
      if (activeLang !== i) highlight(i, false);
    };
    list.append(row);
  }
  highlight(term ? 0 : Math.max(0, visibleLangs.indexOf(field.value)));
}

for (const b of document.querySelectorAll('[data-lang]')) {
  b.onclick = () => {
    if (picker.matches(':popover-open')) picker.hidePopover();
    openFor = b;
    search.value = '';
    setText('langTitle', b.dataset.lang === 'source' ? '原文语言' : '目标语言');
    picker.showPopover({ source: b });
    b.setAttribute('aria-expanded', 'true');
    filterLanguages();
    placePopup(picker, b);
    search.focus({ preventScroll: true });
  };
}
picker.addEventListener('toggle', (e) => {
  for (const b of document.querySelectorAll('[data-lang]'))
    b.setAttribute('aria-expanded', String(b === openFor && e.newState === 'open'));
});
search.oninput = filterLanguages;
search.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    highlight(activeLang + (e.key === 'ArrowDown' ? 1 : -1));
  }
  if (e.key === 'Enter' && activeLang !== -1) {
    e.preventDefault();
    pick(visibleLangs[activeLang]);
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    picker.hidePopover();
    openFor.focus({ preventScroll: true });
  }
  if (e.key === 'Tab') picker.hidePopover();
};

for (const ev of ['scroll', 'resize'])
  window.addEventListener(
    ev,
    () => {
      if (picker.matches(':popover-open')) placePopup(picker, openFor);
    },
    { passive: true },
  );
