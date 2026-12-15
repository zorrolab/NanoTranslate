import { byId, setText } from './dom.js';
import { missingPair } from './activity.js';
import { errorPair } from './editor.js';
import { setPair, checkPair, checkModels } from './models.js';

for (const modal of document.querySelectorAll('dialog')) {
  modal.querySelector('[data-close]').onclick = () => modal.close();
  modal.addEventListener('click', (e) => {
    if (e.target !== modal) return;
    const b = modal.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal.close();
  });
}

for (const opener of document.querySelectorAll('[data-open]'))
  opener.onclick = () => {
    document.querySelector('dialog[open]')?.close();
    const dialog = byId(opener.dataset.open);
    byId('toast').hidden = true;
    if (dialog.id === 'models') {
      if (opener === byId('suggest') && missingPair) setPair(...missingPair);
      if (opener.closest('#problem') && errorPair) setPair(...errorPair);
      checkPair();
      checkModels();
    }
    if (dialog.id === 'plugin') refreshAddress();
    dialog.showModal();
  };
const field = byId('url'),
  baseUrl = field.value,
  address = byId('routeAddress');

function refreshAddress() {
  field.type = 'password';
  field.value = baseUrl + address.value;
  setText(
    'addressHint',
    address.value
      ? '此地址固定使用「' + address.selectedOptions[0].text + '」，不受首页选择影响。'
      : '沿用原地址即可。首页切换服务后，下一批插件请求会随之切换。',
  );
  setText('copied', '地址包含本机密钥，请勿分享。');
}
address.onchange = refreshAddress;
byId('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(field.value);
    setText('copied', '地址已复制，请粘贴到插件的自定义接口。');
  } catch {
    field.type = 'text';
    field.select();
    setText('copied', '无法直接写入剪贴板，请按 ⌘ C 复制。');
  }
};
field.onblur = () => (field.type = 'password');
byId('plugin').onclose = () => (field.type = 'password');
refreshAddress();
