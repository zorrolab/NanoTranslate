import * as languages from './languages.js';

const pairs = new Map();
const pendingPairs = new Set();
const nanoCodes = new Set(['en', 'zh', 'zh-Hant', 'ja', 'de', 'fr', 'es']);
const key = (from, to) => from + '→' + to;
const marks = (text) => (text.match(/\{[\w.:~-]+\}|<\/?[a-z]+\d+\s*\/?>/gi) || []).join('|');
const valid = (source, text) => !!text.trim() && marks(source) === marks(text);
const nanoAllowed = (from, to) => nanoCodes.has(from) && nanoCodes.has(to);

async function nanoStatus() {
  try {
    return (await globalThis.LanguageModel?.availability()) || 'unavailable';
  } catch {
    return 'unavailable';
  }
}

async function status(from, to) {
  if (pendingPairs.has(key(from, to))) return 'downloading';
  if (pairs.has(key(from, to))) return 'available';
  if (from === to) return 'same';
  try {
    return (
      (await globalThis.Translator?.availability({ sourceLanguage: from, targetLanguage: to })) ||
      'unavailable'
    );
  } catch {
    return 'unavailable';
  }
}

async function prepare(from, to, onProgress, timeout = 150000) {
  const pairKey = key(from, to);
  if (!pairs.has(pairKey)) {
    // Chrome keeps the create() signal attached for the life of the translator.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    pendingPairs.add(pairKey);
    const pending = Promise.resolve()
      .then(() =>
        Translator.create({
          sourceLanguage: from,
          targetLanguage: to,
          signal: controller.signal,
          monitor(progress) {
            progress.addEventListener('downloadprogress', (e) => onProgress?.(e.loaded));
          },
        }),
      )
      .finally(() => {
        clearTimeout(timer);
        pendingPairs.delete(pairKey);
      });
    pairs.set(pairKey, pending);
    try {
      await pending;
    } catch (err) {
      pairs.delete(pairKey);
      throw err;
    }
    // Keep only a small number of active translation directions.
    if (pairs.size > 6) {
      const oldest = pairs.keys().next().value,
        evicted = pairs.get(oldest);
      pairs.delete(oldest);
      evicted.then(
        (instance) => instance.destroy(),
        () => {},
      );
    }
  }
  return pairs.get(pairKey);
}

async function native(from, to, text) {
  const state = await status(from, to);
  if (state === 'unavailable') throw Error('Chrome 不提供该翻译方向。');
  if (state !== 'available' && !navigator.userActivation.isActive) {
    // Without a user gesture Chrome can reopen a hidden installed pack, but cannot download one.
    try {
      await prepare(from, to, undefined, 4500);
    } catch {
      const pair = languages.label(from) + ' → ' + languages.label(to);
      throw Error('请点击「准备此方向」启用' + pair + '。');
    }
  }

  const translator = await prepare(from, to, undefined, 15000);
  try {
    return (await translator.translate(text, { signal: AbortSignal.timeout(25000) })).trim();
  } catch (e) {
    pairs.delete(key(from, to));
    translator.destroy();
    throw e;
  }
}

async function nano(from, to, text) {
  if ((await nanoStatus()) !== 'available') throw Error('本机 Gemini Nano 未就绪。');
  const label = (c) => (c === 'en' ? '英文' : c === 'zh' ? '简体中文' : languages.label(c));
  const title = label(from) === '简体中文' ? '中文' : label(from);
  const task =
    '请将下面的' +
    title +
    '翻译成' +
    label(to) +
    '。保留原意、语气、数字和占位符，只输出译文，不要解释。';
  const keep = marks(text) ? '按原顺序完整保留所有占位符和标签。' : '';
  const signal = AbortSignal.timeout(43000);
  const session = await LanguageModel.create({ signal });
  try {
    return (await session.prompt(task + keep + '\n\n' + text, { signal })).trim();
  } finally {
    session.destroy();
  }
}

export { valid, nanoAllowed, nanoStatus, status, prepare, native, nano, key };
