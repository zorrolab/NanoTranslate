import { post, checkResponse } from '../api.js';
import * as policy from '../translation/policy.js';
import { byId, setText, toast, persist, restore } from './dom.js';

const selectedEngine = () => document.querySelector('input[name=route]:checked').value;
let lastManual = restore('lastService') === 'nano' ? 'nano' : 'native';

let updateMode = Promise.resolve();

function syncMode() {
  const mode = selectedEngine() === 'auto' ? 'auto' : 'manual',
    manual = lastManual;
  updateMode = updateMode
    .catch(() => {})
    .then(async () => {
      const res = await post('mode', { mode, manual });
      checkResponse(res);
    });
  return updateMode;
}

function renderMode() {
  const engine = selectedEngine();
  if (engine !== 'auto') lastManual = engine;
  setText('routeLabel', engine === 'auto' ? '自动路由' : '手动选择');
  setText(
    'policy',
    engine === 'auto'
      ? '当前使用自动路由，插件原地址和本页均按下表选择。'
      : '当前手动指定 ' + policy.title(engine) + '。无法翻译时会直接提示原因。',
  );
}

function readMode() {
  const saved = restore('mode');
  byId(['native', 'nano'].includes(saved) ? saved : 'auto').checked = true;
  renderMode();
}

for (const id of ['auto', 'native', 'nano'])
  byId(id).onchange = () => {
    renderMode();
    persist('lastService', lastManual);
    persist('mode', selectedEngine());
    syncMode().catch(() => {});
    toast(
      selectedEngine() === 'auto'
        ? '已启用自动路由'
        : '已手动选择 ' + policy.title(selectedEngine()),
    );
  };
window.addEventListener('storage', (event) => {
  if (!event.key || event.key === 'mode') {
    readMode();
    syncMode().catch(() => {});
  }
});

export { selectedEngine, syncMode, readMode };
