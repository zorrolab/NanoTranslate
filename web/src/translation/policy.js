import * as languages from './languages.js';
import * as engines from './engines.js';

const preferNano = new Set(['zh→en', 'ja→zh', 'zh→ja']);
const engineNames = { native: 'Chrome Translator', nano: 'Gemini Nano' };
const pluginCodes = { zh: 'zh-CN', 'zh-Hant': 'zh-TW' };
const errorMessages = {
  NotAllowedError: '需要手动准备语言包。',
  TimeoutError: '翻译超时。',
  NotSupportedError: '模型或语言包尚不可用。',
};

export function title(engine) {
  return engineNames[engine] || '原文';
}

// Only automatic routing may try another engine after a failure.

export function plan(source, target, engine = 'auto') {
  if (source === target) return ['copy'];
  const nanoAllowed = engines.nanoAllowed(source, target);
  if (engine === 'nano') return nanoAllowed ? ['nano'] : [];
  if (engine === 'native' || engine === 'translator' || !nanoAllowed) return ['native'];
  return preferNano.has(engines.key(source, target)) ? ['nano', 'native'] : ['native', 'nano'];
}

function unsupported(message) {
  return Object.assign(new Error(message), { code: 'unsupported' });
}

async function resolveRoute(job, text) {
  let source = languages.canonical(job.source || 'auto');
  const target = languages.canonical(job.target);
  if (!source || !target || target === 'auto') {
    throw unsupported('暂不支持所选语言，请检查插件的语言代码。');
  }

  // Ignore markup and placeholders when deciding whether there is text to translate.
  const body = text.replace(/<[^>]{1,160}>|\{[\w.:~-]+\}/g, '');
  if (!/\p{L}/u.test(body) || /^\s*https?:\/\/\S+\s*$/i.test(body)) {
    return { source, target, options: ['copy'] };
  }

  if (source === 'auto') source = await languages.detect(body);
  if (!source) {
    throw unsupported('无法确认原文语言。请在插件中指定源语言，或在翻译页启用自动识别。');
  }
  const options = plan(source, target, job.engine);
  if (!options.length) {
    throw unsupported('该语言组合超出本服务的 Gemini Nano 范围，请选择自动模式。');
  }
  return { source, target, options };
}

async function runEngine(engine, source, target, text) {
  if (engine === 'copy') return text;

  const translate = engine === 'nano' ? engines.nano : engines.native;
  const output = await translate(source, target, text);
  if (!engines.valid(text, output)) throw Error('译文为空或占位符有变化。');

  // Restore the spaces around each segment so adjacent text nodes still read correctly.
  const leading = text.match(/^\s*/u)[0];
  const trailing = text.match(/\s*$/u)[0];
  return leading + output.trim() + trailing;
}

export async function translate(job, text, progress = () => {}) {
  const { source, target, options } = await resolveRoute(job, text);
  const errors = [];
  for (const engine of options) {
    if (job.expires && Date.now() > job.expires - 350) {
      throw Error('请求等待时间过长，请减少每批段数。');
    }
    progress({ source, target, engine });
    try {
      const translated = await runEngine(engine, source, target, text);
      return {
        row: { detected_source_lang: pluginCodes[source] || source, text: translated },
        engine,
        source,
        target,
        fallback: errors.join(' '),
      };
    } catch (error) {
      const reason =
        error.name === 'Error' ? error.message : errorMessages[error.name] || '本机处理失败。';
      errors.push(title(engine) + ' · ' + reason);
    }
  }
  throw Error(errors.join(' '));
}
