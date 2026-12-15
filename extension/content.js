(() => {
  'use strict';

  const CARD = '[data-images-card],[data-card-hover],[data-masonry-item]';
  const MENU_BUTTON = 'button[aria-haspopup="menu"][aria-controls][id]';
  const IGNORE = [
    'button', 'input', 'label', 'select', 'textarea', 'video[controls]', '[contenteditable]',
    '[role="button"]', '[role="menu"]', '[role="dialog"]', '[role="slider"]', '[role="switch"]',
    '[aria-haspopup]', '[data-status-badge]', '[data-cch-exit]', 'nav', 'header', 'footer',
  ].join(',');
  const MODE = '点击卡片屏蔽作者';
  let session = null;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function contentKey(a) {
    if (!a || a.origin !== location.origin || a.hasAttribute('download')) return null;
    const match = /^\/(posts|images|videos|models)\/([1-9]\d*)(?:\/([^/]+))?\/?$/i.exec(a.pathname);
    if (!match || (match[3] && (match[1] !== 'models' || /^(edit|manage)$/i.test(match[3])))) return null;
    return match[1] + '/' + match[2];
  }

  // A feed row can hold several cards. Never walk up to an arbitrary grid row or
  // find a dropdown by page-wide text. Inline video uses a separate viewer link.
  function identify(target) {
    if (!(target instanceof Element) || target.closest(IGNORE)) return null;
    const direct = target.closest('a[href]');
    const card = target.closest(CARD) || target.closest('div.relative.flex.overflow-hidden.rounded-md');
    if (!card || (direct && !card.contains(direct))) return null;
    if (!direct && !target.closest('video,img,picture,canvas,[class*="linkOrClick"]')) return null;
    const links = [...card.querySelectorAll('a[href]')].filter(contentKey);
    const link = direct || links[0];
    const key = contentKey(link);
    if (!key || links.some(other => contentKey(other) !== key)) return null;
    const buttons = [...card.querySelectorAll(MENU_BUTTON)].filter(b =>
      b.getAttribute('aria-label') === 'More options' || b.querySelector('svg.tabler-icon-dots-vertical')
    );
    return { key, link, card, button: buttons.length === 1 ? buttons[0] : null };
  }

  function sameCard(job) {
    const { card, link, key, button } = job;
    return card.isConnected && card.contains(link) && card.contains(button) &&
      contentKey(link) === key && button.matches(MENU_BUTTON) && !button.disabled &&
      document.getElementById(button.id) === button && location.href === job.url;
  }

  function getMenu(button) {
    // Civitai's lazy Mantine trigger may acquire a different id on its first click.
    if (button.getAttribute('aria-expanded') !== 'true') return null;
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    return menu?.getAttribute('role') === 'menu' && menu.getAttribute('aria-labelledby') === button.id
      ? menu : null;
  }

  function show(state, text) {
    if (state !== session) return;
    clearTimeout(state.reset);
    state.label.textContent = text;
    state.reset = setTimeout(() => { state.label.textContent = MODE; }, 2400);
  }

  function closeOwnedMenu(job) {
    const { button, menu } = job;
    if (!button.isConnected || button.getAttribute('aria-expanded') !== 'true') return;
    // Esc can arrive after the trigger expands but before the first portal poll.
    if (menu && getMenu(button) !== menu) return;
    button.click();
  }

  async function hide(state, job) {
    const { button } = job;
    if (!button || !sameCard(job) || button.getAttribute('aria-expanded') !== 'false') {
      show(state, '未找到唯一的卡片菜单');
      return;
    }
    // Use the site's own Hide action. The site owns the author id, login checks,
    // request, cache update and success notification. Never toggle Unhide.
    button.click();
    const start = performance.now();
    let expanded = false;
    try {
      while (state === session && state.queue[0] === job && chrome.runtime?.id &&
             !document.hidden && sameCard(job)) {
        if (performance.now() - start > 3500) {
          show(state, '菜单加载超时，请重试');
          return;
        }
        if (button.getAttribute('aria-expanded') === 'true') expanded = true;
        else if (expanded) break;
        const menu = getMenu(button);
        if (menu) {
          if (job.menu && job.menu !== menu) break;
          job.menu = menu;
          if (!menu.hasAttribute('data-cch-working')) menu.setAttribute('data-cch-working', '');
          const items = [...menu.querySelectorAll('[role="menuitem"]')]
            .filter(item => item.closest('[role="menu"]') === menu);
          const name = item => item.textContent.replace(/\s+/g, ' ').trim();
          const matches = items.filter(item =>
            name(item) === 'Hide content from this user' &&
            item.matches('button:not(:disabled,[aria-disabled="true"],[data-disabled])') &&
            item.querySelector('svg.tabler-icon-user-off')
          );
          if (items.some(item => name(item) === 'Unhide content from this user')) {
            show(state, '该作者已被屏蔽');
            return;
          }
          if (matches.length === 1) {
            if (state !== session || !sameCard(job) || getMenu(button) !== menu) break;
            matches[0].click();
            job.sent = true;
            return;
          }
          if (matches.length > 1 || (items.length && performance.now() - start > 400)) {
            show(state, '此卡片没有可用的屏蔽选项');
            return;
          }
        }
        await sleep(20);
      }
      show(state, '卡片或菜单已变化，已跳过');
    } finally {
      if (!job.sent) closeOwnedMenu(job);
      if (job.menu) setTimeout(() => job.menu.removeAttribute('data-cch-working'), 220);
    }
  }

  async function drain(state) {
    if (state.busy) return;
    state.busy = true;
    try {
      while (session === state && state.queue.length) {
        const job = state.queue[0];
        try {
          if (document.hidden || !chrome.runtime?.id || performance.now() - job.time > 4000) {
            show(state, '操作已过期，请重新点击');
          } else {
            await hide(state, job);
          }
        } catch {
          show(state, '菜单操作失败，请刷新页面');
        }
        if (state.queue[0] === job) state.queue.shift();
      }
    } finally {
      state.busy = false;
    }
  }

  function plainClick(event) {
    return event.isTrusted && event.button === 0 && !event.altKey && !event.shiftKey &&
      !event.ctrlKey && !event.metaKey;
  }

  function onDown(event) {
    const state = session;
    state.pressed = null;
    if (!plainClick(event)) return;
    state.pressed = identify(event.target);
    // A second pointer press would otherwise dismiss a still-loading first menu.
    if (state.busy && state.pressed) event.stopImmediatePropagation();
  }

  function onClick(event) {
    if (!plainClick(event) || event.detail === 0) return;
    if (!chrome.runtime?.id) return stop();
    const state = session;
    const pressed = state.pressed;
    state.pressed = null;
    const job = identify(event.target);
    if (!job) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!pressed || pressed.key !== job.key || pressed.card !== job.card || pressed.button !== job.button) {
      show(state, '卡片已变化，请重新点击');
      return;
    }
    if (event.detail > 1 || state.queue.some(entry => entry.key === job.key)) return;
    if (!document.querySelector('[aria-label="Account menu"]') &&
        document.querySelector('a[href^="/login"],a[href^="/signin"]')) {
      show(state, '请先登录 Civitai');
      return;
    }
    if (state.queue.length >= 8) return show(state, '请稍后再点');
    clearTimeout(state.reset);
    state.label.textContent = MODE;
    state.queue.push({ ...job, time: performance.now(), url: location.href });
    void drain(state);
  }

  function stop() {
    if (!session) return;
    const old = session;
    session = null;
    old.controller.abort();
    old.queue.length = 0;
    clearTimeout(old.reset);
    old.host.remove();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== old.sheet);
  }

  function start() {
    if (session || !document.body) return;
    const host = document.createElement('div');
    host.setAttribute('data-cch-exit', '');
    const shadow = host.attachShadow({ mode: 'closed' });
    const local = new CSSStyleSheet();
    local.replaceSync(`
      :host { all: initial; position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 2147483646; }
      button { display: flex; align-items: center; gap: 10px; cursor: pointer; white-space: nowrap;
        background: #212225; color: #edeef0; border: .5px solid #43484e; border-radius: 10px;
        padding: 8px 10px 8px 14px; font: 500 13px/20px system-ui,"Microsoft YaHei UI",sans-serif; }
      button::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #ff977d; }
      kbd { font: 12px/18px system-ui; padding: 0 6px; background: #363a3f; color: #edeef0; border-radius: 4px; }
      button:hover kbd { background: #43484e; }
    `);
    shadow.adoptedStyleSheets = [local];
    const exit = document.createElement('button');
    exit.title = '退出屏蔽模式';
    exit.type = 'button';
    const label = document.createElement('span');
    label.textContent = MODE;
    label.setAttribute('aria-live', 'polite');
    const key = document.createElement('kbd');
    key.textContent = 'Esc';
    exit.append(label, key);
    exit.addEventListener('click', stop);
    shadow.append(exit);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      [data-cch-working] { visibility: hidden !important; pointer-events: none !important; }
      :is([data-images-card],[data-card-hover],[data-masonry-item]) a:is([href^="/images/"],[href^="/videos/"],[href^="/posts/"],[href^="/models/"]):hover {
        outline: .5px solid #ff977d !important; outline-offset: -1px;
      }
    `);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    document.body.append(host);
    const controller = new AbortController();
    session = { host, sheet, controller, label, queue: [], busy: false };
    const options = { capture: true, signal: controller.signal };
    window.addEventListener('mousedown', onDown, options);
    window.addEventListener('click', onClick, options);
    window.addEventListener('keydown', event => {
      if (event.isTrusted && event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        stop();
      }
    }, options);
    window.addEventListener('pagehide', stop, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) session.queue.length = 0;
    }, options);
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || message?.type !== 'click-hide') return;
    if (message.enabled === true) start();
    if (message.enabled === false) stop();
    respond({ enabled: Boolean(session), origin: location.origin });
  });
})();
