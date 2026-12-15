const toggle = document.querySelector('#switch');
const hint = document.querySelector('#hint');
const manage = document.querySelector('#manage');
const sites = new Set(['https://civitai.red', 'https://civitai.com']);

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('No active page');
  async function update(enabled) {
    toggle.disabled = true;
    const state = await chrome.tabs.sendMessage(tab.id, { type: 'click-hide', enabled }, { frameId: 0 });
    if (!sites.has(state?.origin)) throw new Error('Unsupported page');
    toggle.setAttribute('aria-checked', String(state.enabled));
    toggle.disabled = false;
    manage.href = state.origin + '/user/account/content?setting=hidden-users';
    manage.hidden = false;
  }
  await update();
  toggle.addEventListener('click', () => {
    update(toggle.getAttribute('aria-checked') !== 'true').catch(unavailable);
  });
}

function unavailable() {
  toggle.setAttribute('aria-checked', 'false');
  toggle.disabled = true;
  hint.textContent = '请打开或刷新 Civitai 页面';
  manage.hidden = true;
}

init().catch(unavailable);
