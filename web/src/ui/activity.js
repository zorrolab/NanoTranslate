import * as languages from '../translation/languages.js';
import * as policy from '../translation/policy.js';
import { byId, setText, duration } from './dom.js';

let total = 0,
  missingPair = null;

const toggle = byId('historyToggle');

function showActivity() {
  const empty = byId('records').childElementCount === 0;
  toggle.disabled = empty;
  byId('discard').hidden = empty;
  byId('blank').hidden = !empty;
  if (empty) toggle.setAttribute('aria-expanded', 'true');
  byId('records').hidden = empty || toggle.getAttribute('aria-expanded') === 'false';
}
toggle.onclick = () => {
  toggle.setAttribute(
    'aria-expanded',
    toggle.getAttribute('aria-expanded') === 'true' ? 'false' : 'true',
  );
  showActivity();
};
showActivity();

const records = byId('records');
byId('discard').onclick = () => {
  records.replaceChildren();
  showActivity();
};

byId('dismiss').onclick = () => (byId('jobNotice').hidden = true);

function record(job, result, answers) {
  const failed = !!result.error;
  const via =
    { preview: '本页', page: '原地址', endpoint: '固定地址', request: '请求参数' }[
      job.routeSource
    ] || '插件';
  const route =
    job.engine === 'auto'
      ? '自动路由'
      : policy.title(job.engine === 'translator' ? 'native' : job.engine);
  if (!failed) {
    total += answers.length;
    setText('count', '本页 ' + total.toLocaleString('zh-CN') + ' 段');
  }
  const newRows = failed
    ? [
        {
          source: languages.canonical(job.source),
          target: languages.canonical(job.target),
          elapsed: result.elapsed,
        },
      ]
    : answers;
  const items = document.createDocumentFragment();
  for (const row of newRows) {
    const item = document.createElement('div');
    item.className = 'record' + (failed ? ' fail' : '');
    item.setAttribute('role', 'listitem');
    const viaLabel = document.createElement('span');
    viaLabel.className = 'via';
    viaLabel.textContent = via;
    const time = document.createElement('time'),
      pair = document.createElement('span'),
      model = document.createElement('strong'),
      delay = document.createElement('small');
    time.dataset.via = via;
    time.textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    pair.textContent =
      (languages.label(row.source) || '未知') + ' → ' + (languages.label(row.target) || '未知');
    model.textContent = failed
      ? '未完成'
      : row.engine === 'copy'
        ? '保留原文'
        : policy.title(row.engine);
    if (!failed && ['native', 'nano'].includes(row.engine)) {
      model.className = 'service';
      model.prepend(byId(row.engine).nextElementSibling.querySelector('svg').cloneNode(true));
    }
    delay.textContent = duration(row.elapsed);
    item.title = [via, route, pair.textContent, model.textContent, row.fallback || result.error]
      .filter(Boolean)
      .join(' · ');
    item.setAttribute('aria-label', item.title + ' · ' + delay.textContent);
    item.append(time, viaLabel, pair, model, delay);
    items.append(item);
  }
  records.prepend(items);
  records.scrollTop = 0;
  while (records.childElementCount > 40) records.lastChild.remove();
  showActivity();
  if (job.routeSource !== 'preview') {
    byId('jobNotice').hidden = !(result.error || result.fallback);
    if (!byId('jobNotice').hidden) {
      const first = answers.find((x) => x.fallback),
        cause = result.error || first?.fallback;
      setText(
        'jobMessage',
        failed
          ? '插件翻译未完成。' + cause
          : '已改用 ' + policy.title(first.engine) + ' 完成翻译。' + cause,
      );
      missingPair = first ? [first.source, first.target] : result.pair;
      byId('suggest').hidden =
        !missingPair || missingPair[0] === 'auto' || !cause?.includes('Chrome');
    }
  }
}

export { record, missingPair };
