/* A local design preview. Every pane runs the same player page. */
(() => {
  'use strict';
  if (window.parent !== window) return;
  const labels = {sun:'日', moon:'月', star:'星'};
  const roles = Object.keys(labels);
  const panes = new Map();
  let desk, match, timer, focusMode;

  function deliver(role, error, now = Date.now()) {
    const pane = panes.get(role);
    if (!pane?.ready) return;
    const view = match.view(role, now);
    pane.frame.contentWindow.postMessage({type:'astral-view', view, error}, '*');
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    roles.forEach(role => deliver(role, undefined, now));
    const end = match.view('sun', now).roll?.endsAt;
    if (end) timer = setTimeout(refresh, Math.max(1, end - Date.now() + 12));
  }

  window.addEventListener('message', event => {
    if (!desk || !event.data) return;
    const role = roles.find(seat => panes.get(seat)?.frame.contentWindow === event.source);
    if (!role) return;
    if (event.data.type === 'astral-ready') {
      panes.get(role).ready = true;
      deliver(role);
    } else if (event.data.type === 'astral-action') {
      try {
        match.act(role, event.data.action);
        refresh();
      } catch (error) {
        deliver(role, error.message);
      }
    }
  });

  function select(mode) {
    focusMode = mode;
    desk.dataset.mode = mode;
    desk.querySelectorAll('[data-focus]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.focus === mode));
    });
    for (const [role, pane] of panes) {
      pane.frame.hidden = mode !== 'all' && mode !== role;
      if (!pane.frame.hidden) deliver(role);
    }
  }

  function open() {
    if (desk) return;
    match ||= window.PreviewMatch.create();
    desk = document.createElement('section');
    desk.id = 'player-desk';
    desk.setAttribute('aria-label', '本机玩家视角对照');
    desk.innerHTML = '<header class="desk-tools"><h1>玩家视角</h1>'+
      '<nav class="desk-layout" aria-label="查看席位">'+
      Object.entries({all:'三席并排',sun:'日席',moon:'月席',star:'星席'}).map(([id,name]) =>
        '<button type="button" data-focus="'+id+'" aria-pressed="false">'+name+'</button>').join('')+
      '</nav><button type="button" class="desk-return">返回牌桌</button></header>'+
      '<div class="desk-panes"></div>';
    document.body.classList.add('comparing-players');
    document.body.append(desk);
    for (const role of roles) {
      const frame = document.createElement('iframe');
      frame.title = labels[role] + '席完整玩家页面';
      frame.name = 'astral-player-' + role;
      const url = new URL(location.href);
      url.searchParams.delete('views');
      url.searchParams.set('player', role);
      url.hash = 'seat=' + role;
      frame.src = url.href;
      panes.set(role, {frame, ready:false});
      desk.querySelector('.desk-panes').append(frame);
    }
    desk.querySelector('.desk-layout').addEventListener('click', event => {
      const button = event.target.closest('[data-focus]');
      if (button) select(button.dataset.focus);
    });
    desk.querySelector('.desk-return').onclick = () => { location.hash = 'play'; };
    select(focusMode || (window.innerWidth < 820 ? 'sun' : 'all'));
    refresh();
  }

  function route() {
    const hash = location.hash;
    const legacy = new URLSearchParams(location.search).get('views') === '3';
    if (hash === '#compare' || (!hash && (legacy || document.body.dataset.entry === 'compare'))) {
      open();
    } else if (desk) {
      clearTimeout(timer);
      desk.remove();
      desk = null;
      panes.clear();
      document.body.classList.remove('comparing-players');
      document.getElementById('views')?.focus();
    }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('pageshow', () => { if (desk) refresh(); });
  route();
})();
