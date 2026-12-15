import { post } from '../api.js';
import * as languages from '../translation/languages.js';
import * as policy from '../translation/policy.js';
import { byId, setText, toast, duration } from './dom.js';
import { languageLabels } from './language-picker.js';
import { selectedEngine } from './mode.js';

const input = byId('input'),
  source = byId('source'),
  target = byId('target');

let running = false,
  connected = false,
  detected = null,
  revision = 0,
  errorPair = null;

export { errorPair };

export function setConnected(value) {
  connected = value;
  controls();
}

function controls() {
  const text = input.value;
  setText('length', text.length.toLocaleString('en-US') + ' / 3,000');
  languageLabels(detected);
  byId('translate').dataset.busy = running;
  byId('translate').querySelector('span').textContent = running ? '翻译中' : '翻译';
  byId('clear').hidden = !text;
  byId('sample').hidden = !!text;
  byId('translate').disabled = running || !connected || !text.trim();
  const noDirection = source.value === 'auto' && !detected;
  byId('reverse').disabled = noDirection && !!text.trim();
  byId('reverse').title = byId('reverse').disabled ? '翻译后可交换已识别的语言' : '交换语言和文本';
}

function view(name) {
  byId('result').dataset.view = name;
  for (const id of ['empty', 'translated', 'loading', 'problem']) byId(id).hidden = id !== name;
  byId('copyText').disabled = name !== 'translated';
  if (name !== 'translated') {
    setText('translated', '');
    setText('meta', '');
    byId('copyText').classList.remove('copied');
    byId('copyText').querySelector('span').textContent = '复制译文';
  }
}

function reset() {
  revision++;
  detected = null;
  errorPair = null;
  source.options[0].text = '自动识别';
  view('empty');
  controls();
}

input.addEventListener('input', reset);
input.addEventListener('paste', (e) => {
  const value = e.clipboardData?.getData('text/plain') || '';
  if (value.length + input.value.length - (input.selectionEnd - input.selectionStart) > 3000) {
    e.preventDefault();
    toast('粘贴后会超过 3,000 字符，请分段翻译。');
  }
});
source.onchange = target.onchange = reset;
byId('clear').onclick = () => {
  input.value = '';
  reset();
  input.focus();
};

byId('paste').onclick = async () => {
  try {
    const value = await navigator.clipboard.readText();
    if (!value.trim()) return toast('剪贴板中没有可翻译的文字。');
    if (value.length > 3000) return toast('单次最多 3,000 字符，请分段粘贴。');
    input.value = value;
    reset();
    input.focus();
  } catch {
    input.focus();
    toast('请按 ⌘ V 粘贴文本。');
  }
};

byId('sample').onclick = () => {
  source.value = 'auto';
  target.value = 'zh';
  input.value = 'The best way to predict the future is to create it.';
  reset();
  input.focus();
};

byId('reverse').onclick = () => {
  const previousSource =
    source.value === 'auto' ? detected || (target.value === 'en' ? 'zh' : 'en') : source.value;
  if (!byId('translated').hidden && byId('translated').textContent.length > 3000)
    return toast('译文已超过 3,000 字符，请复制后分段翻译。');
  if (!byId('translated').hidden) input.value = byId('translated').textContent;
  source.value = target.value;
  target.value = previousSource;
  reset();
  input.focus();
};

let copiedTimer;
byId('copyText').onclick = async () => {
  try {
    await navigator.clipboard.writeText(byId('translated').textContent);
    const button = byId('copyText');
    button.classList.add('copied');
    button.querySelector('span').textContent = '已复制';
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      button.classList.remove('copied');
      button.querySelector('span').textContent = '复制译文';
    }, 1700);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(byId('translated'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    toast('译文已选中，请按 ⌘ C 复制。');
  }
};

input.addEventListener('keydown', (e) => {
  if (!e.isComposing && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    byId('translate').click();
  }
});

async function preview() {
  if (running || !connected || !input.value.trim()) return;
  if (input.value.length > 3000) return toast('单次最多 3,000 字符，请分段翻译。');
  // Edits invalidate the pending preview. Never overwrite newer input with a late reply.
  const requestRevision = revision,
    engine = selectedEngine(),
    sourceCode = source.value,
    targetCode = target.value,
    text = input.value;
  running = true;
  controls();
  setText('step', '正在翻译…');
  view('loading');
  const timer = setTimeout(() => {
    if (revision === requestRevision) setText('step', '正在等待本机模型，首次加载可能需要几十秒…');
  }, 4000);
  try {
    const response = await post(
      'preview',
      { source_lang: sourceCode, target_lang: targetCode, text_list: [text], engine },
      70000,
    );
    const data = await response.json();
    if (requestRevision !== revision) return;
    if (!response.ok) throw Error(data.error || '请确认本机翻译服务已连接。');
    const row = data.translations[0],
      model = data.engines[0];
    detected = languages.canonical(row.detected_source_lang);
    if (detected === 'auto') detected = null;
    if (sourceCode === 'auto' && detected)
      source.options[0].text = languages.label(detected) + '（已识别）';
    byId('translated').lang = targetCode;
    setText('translated', row.text);
    setText(
      'meta',
      (model === 'copy' ? '保留原文' : policy.title(model)) +
        ' · ' +
        duration(data.elapsed) +
        (data.fallback ? ' · 已自动切换' : ''),
    );
    view('translated');
    byId('translated').scrollTop = 0;
  } catch (e) {
    if (requestRevision !== revision) return;
    setText('reason', e.name === 'Error' ? e.message : '未能收到本机译文，请检查连接后重试。');
    view('problem');
    const code = sourceCode === 'auto' ? await languages.detect(text) : sourceCode;
    if (requestRevision === revision && code && code !== targetCode) errorPair = [code, targetCode];
  } finally {
    clearTimeout(timer);
    running = false;
    controls();
  }
}

byId('translate').onclick = preview;

controls();
