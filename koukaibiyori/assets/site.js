(() => {
  const key = 'koukaibiyori:bookmark:v1';
  const saved = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  };
  const count = {1:17, 2:11, 3:11, 4:11};
  const valid = (id, n) => Number.isInteger(n) && n >= 1 && n <= count[id];
  window.bookmark = {
    get(id) {
      const n = saved()[id];
      return valid(id,n) ? n : 1;
    },
    set(id, n) {
      if (!valid(id,n)) return;
      try { localStorage.setItem(key,JSON.stringify({...saved(), [id]:n, last:id})); }
      catch { /* 保存が無効でも読めるようにする。 */ }
    }
  };
  // 公開前のファイルパスやローカルサーバーのURLは共有しない。
  if (location.origin === 'https://yawatosho.github.io') {
    const link = document.querySelector('.share');
    const intent = new URL(link.href);
    intent.searchParams.set('url',location.origin + location.pathname);
    link.href = intent.href;
  }
  const start = document.querySelector('#start');
  if (!start) return;
  function refresh() {
    const data = saved();
    start.href = 'episodes/001.html#p1';
    start.querySelector('span').textContent = '第1話を読む';
    for (const card of document.querySelectorAll('.chapter')) {
      const id = card.dataset.id;
      const n = data[id];
      const progress = card.querySelector('.saved');
      const resume = valid(id,n) && n > 1 && n < count[id];
      progress.hidden = !valid(id,n) || n === 1;
      progress.textContent = resume ? n + 'ページから再開' : '読了';
      card.hash = 'p' + (resume ? n : 1);
      if (String(data.last) !== id) continue;
      if (resume) {
        start.href = card.href;
        start.querySelector('span').textContent = '第' + id + '話の続きから';
      } else if (n === count[id] && card.nextElementSibling) {
        start.href = card.nextElementSibling.href.split('#')[0] + '#p1';
        start.querySelector('span').textContent = '第' + (+id+1) + '話を読む';
      }
    }
  }
  refresh();
  window.addEventListener('pageshow',refresh);
  window.addEventListener('storage',refresh);
})();
