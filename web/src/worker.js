import { post, checkResponse, SessionExpired } from './api.js';
import * as languages from './translation/languages.js';
import * as policy from './translation/policy.js';
import { byId, setText } from './ui/dom.js';
import { selectedEngine, syncMode } from './ui/mode.js';
import { record } from './ui/activity.js';
import { setConnected } from './ui/editor.js';
import { markReady, reportModels } from './ui/models.js';

function status(text, state) {
  setText('status', text);
  byId('status').dataset.state = state;
}

async function processJob(job) {
  if (job.routeSource === 'page') job.engine = selectedEngine();
  const result = { id: job.id, route: job.engine },
    answers = [],
    start = performance.now();
  let pair;
  try {
    for (const [i, text] of job.items.entries()) {
      const tick = performance.now();
      const answer = await policy.translate(job, text, ({ source, target, engine }) => {
        pair = [source, target];
        status(
          '翻译中' + (job.items.length > 1 ? ' ' + (i + 1) + '/' + job.items.length : ''),
          'on',
        );
        byId('status').title =
          (languages.label(source) || '原文') +
          ' → ' +
          languages.label(target) +
          ' · ' +
          policy.title(engine);
      });
      if (answer.engine === 'native') markReady(answer.source, answer.target);
      answers.push({ ...answer, elapsed: performance.now() - tick });
    }
    result.translations = answers.map((x) => x.row);
    result.engines = answers.map((x) => x.engine);
    result.fallback = answers.some((x) => x.fallback);
  } catch (e) {
    result.error = e.message;
    result.code = e.code;
    result.pair = pair;
  }
  result.elapsed = performance.now() - start;
  const reply = await post('reply', result);
  checkResponse(reply);
  const ack = await reply.json();
  if (!ack.ok) result.error = '请求已超时，请减少每批段数后重试。';
  record(job, result, answers);
  reportModels();
}

let wake = null;
byId('retry').onclick = () => wake?.();
window.addEventListener('online', () => wake?.());

function pause(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, ms);
    function finish() {
      clearTimeout(timer);
      wake = null;
      resolve();
    }
    wake = finish;
  });
}

export async function start() {
  if (!globalThis.LanguageModel && !globalThis.Translator) {
    status('未就绪', 'error');
    byId('connection').hidden = false;
    byId('retry').hidden = true;
    return setText('notice', '当前 Chrome 未提供本机翻译接口，请使用具有内置翻译功能的 Chrome。');
  }
  let delay = 1000;
  for (;;) {
    try {
      await syncMode();
      setConnected(true);
      byId('connection').hidden = true;
      for (;;) {
        status('本机在线', 'on');
        byId('status').title = '本机翻译服务已连接';
        const res = await fetch('next', { cache: 'no-store', signal: AbortSignal.timeout(26000) });
        checkResponse(res);
        const job = await res.json();
        delay = 1000;
        if (job.id) await processJob(job);
      }
    } catch (e) {
      setConnected(false);
      status('已断开', 'error');
      byId('connection').hidden = false;
      const retired = e instanceof SessionExpired;
      byId('retry').hidden = retired;
      if (retired) return setText('notice', '服务已重新启动。请使用新打开的翻译页，可以关闭此页。');
      setText(
        'notice',
        '暂时无法连接本机服务，' + delay / 1000 + ' 秒后重试。请确认终端仍在运行。',
      );
      await pause(delay);
      delay = Math.min(15000, delay * 2);
    }
  }
}
