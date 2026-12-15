import { post } from '../api.js';
import * as languages from '../translation/languages.js';
import * as engines from '../translation/engines.js';
import { byId, setText } from './dom.js';

const ready = new Set();
const selectedPair = () => [byId('from').value, byId('to').value];
const stateLabels = {
  available: '已就绪',
  downloadable: '可下载',
  downloading: '下载中',
  unavailable: '不可用',
};

let detectorReady = false,
  preparing = false,
  checkId = 0;

const reportModels = () =>
  post('state', { ready: [...ready], detector: detectorReady }).catch(() => {});

function setPair(source, target) {
  if (preparing || !source || source === 'auto' || source === target) return;
  byId('from').value = source;
  byId('to').value = target;
}

async function checkPair() {
  if (preparing) return;
  // Ignore stale availability results if the user switches languages during the check.
  const [source, target] = selectedPair();
  const id = ++checkId;
  byId('prepare').disabled = true;
  byId('prepare').textContent = '准备此方向';
  if (source === target) return setText('pack', '请选择两种不同的语言。');
  setText('pack', '正在检查语言包…');
  const states = await Promise.all([
    engines.status(source, target),
    engines.status(target, source),
  ]);
  if (id !== checkId || preparing) return;
  setText(
    'pack',
    states
      .map((state, i) => (i ? '反向' : '正向') + ' · ' + (stateLabels[state] || '未就绪'))
      .join('　'),
  );
  for (const [i, pairKey] of [engines.key(source, target), engines.key(target, source)].entries()) {
    if (states[i] === 'available') ready.add(pairKey);
    else ready.delete(pairKey);
  }
  byId('prepare').disabled = ['available', 'unavailable', 'downloading'].includes(states[0]);
  if (states[0] === 'available') setText('prepare', '此方向已就绪');
  reportModels();
}

byId('from').onchange = byId('to').onchange = checkPair;
byId('swap').onclick = () => {
  const [source, target] = selectedPair();
  setPair(target, source);
  checkPair();
};

byId('prepare').onclick = async () => {
  if (preparing) return;
  const [source, target] = selectedPair(),
    progressBar = byId('progress'),
    pair = languages.label(source) + ' → ' + languages.label(target);
  preparing = true;
  checkId++;
  for (const id of ['prepare', 'swap', 'from', 'to']) byId(id).disabled = true;
  progressBar.hidden = false;
  progressBar.value = 0;
  setText('pack', '正在准备 ' + pair + '…');
  try {
    await engines.prepare(source, target, (p) => (progressBar.value = p));
    ready.add(engines.key(source, target));
    setText('pack', pair + ' 已就绪。可点击交换按钮准备反向翻译。');
    setText('prepare', '此方向已就绪');
    reportModels();
  } catch {
    ready.delete(engines.key(source, target));
    setText('pack', '未能准备 ' + pair + '。请检查网络与 Chrome 支持情况后重试。');
    byId('prepare').disabled = false;
  } finally {
    progressBar.hidden = true;
    preparing = false;
    for (const id of ['swap', 'from', 'to']) byId(id).disabled = false;
  }
};

async function checkModels() {
  const nano = await engines.nanoStatus();
  byId('getNano').hidden = nano !== 'downloadable';
  if (!byId('getNano').disabled) {
    byId('nanoNote').hidden = nano !== 'downloadable';
    setText('nanoNote', '准备模型可能需要下载数 GB 的文件。请在网络和存储空间充足时操作。');
  }
  setText('modelState', stateLabels[nano] || '未就绪');
  let detector = 'unavailable';
  try {
    detector = (await globalThis.LanguageDetector?.availability()) || 'unavailable';
  } catch {}
  detectorReady = detector === 'available';
  setText('detector', stateLabels[detector] || '未就绪');
  byId('detect').hidden = detectorReady || detector === 'unavailable';
  byId('availability').parentElement.title = 'Gemini Nano · ' + (stateLabels[nano] || '检查中');
  setText(
    'availability',
    nano === 'available' ? 'Nano 已就绪' : 'Nano ' + (stateLabels[nano] || '未就绪'),
  );
  reportModels();
}

byId('getNano').onclick = async () => {
  byId('getNano').disabled = true;
  setText('modelState', '准备中…');
  try {
    const session = await LanguageModel.create({
      monitor(m) {
        m.addEventListener('downloadprogress', (ev) =>
          setText('modelState', '准备中 ' + Math.round(ev.loaded * 100) + '%'),
        );
      },
    });
    session.destroy();
    byId('getNano').disabled = false;
    await checkModels();
  } catch {
    setText('modelState', '未就绪');
    setText('nanoNote', '未能准备 Gemini Nano，请检查网络或稍后重试。');
    byId('nanoNote').hidden = false;
  } finally {
    byId('getNano').disabled = false;
  }
};

byId('detect').onclick = async () => {
  byId('detect').disabled = true;
  setText('detector', '正在准备…');
  try {
    const detector = await LanguageDetector.create();
    detector.destroy();
    await checkModels();
  } catch {
    setText('detector', '启用失败，请重试');
  } finally {
    byId('detect').disabled = false;
  }
};

function markReady(source, target) {
  ready.add(engines.key(source, target));
}

export { setPair, checkPair, checkModels, markReady, reportModels };
