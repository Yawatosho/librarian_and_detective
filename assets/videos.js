(() => {
  'use strict';
  // 第1話だけ、読み終えたところにアニメ版へのリンクを置く。
  const template = document.getElementById('episode-one-film');
  const stage = document.querySelector('.comic-stage');
  if (template && stage) {
    const link = template.content.firstElementChild.cloneNode(true);
    link.hidden = true;
    stage.append(link);
    document.addEventListener('comic:display', event => {
      link.hidden = event.detail.number !== 1;
    });
  }

  // JavaScriptなし、file: プレビュー、非対応ブラウザでは通常のYouTubeリンク。
  const screen = document.createElement('dialog');
  if (typeof screen.showModal !== 'function' || !/^https?:$/.test(location.protocol)) return;
  screen.className = 'video-screen';
  screen.setAttribute('aria-labelledby','film-title');
  screen.innerHTML = `
    <header><h2 id="film-title"></h2>
      <button type="button" aria-label="動画を閉じる" autofocus>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </header>
    <a target="_blank" rel="noopener noreferrer">YouTubeで見る
      <svg width="15" height="15" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16 16 4 M5 4h11v11"/></svg>
    </a>`;
  const direct = screen.querySelector('a');
  document.body.append(screen);
  screen.querySelector('button').addEventListener('click', () => screen.close());
  screen.addEventListener('click', event => {
    if (event.target !== screen) return;
    const rect = screen.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) screen.close();
  });
  screen.addEventListener('close', () => {
    if (!screen.open) screen.querySelector('iframe')?.remove();
  });

  for (const link of document.querySelectorAll('a[data-film]')) {
    const url = new URL(link.href);
    if (url.origin !== 'https://www.youtube.com') continue;
    const shorts = url.pathname.match(/^\/shorts\/([\w-]{11})\/?$/);
    const id = shorts?.[1] ?? (url.pathname === '/watch' ? url.searchParams.get('v') : null);
    if (!/^[\w-]{11}$/.test(id || '')) continue;
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
          event.metaKey || event.shiftKey || event.altKey || screen.open) return;
      // 読者が選択するまで動画サイトへの接続なし。再生操作も読者に任せる。
      const player = document.createElement('iframe');
      player.src = 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1';
      player.title = link.dataset.film;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.allow = 'encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen = true;
      screen.classList.toggle('is-short', Boolean(shorts));
      screen.querySelector('h2').textContent = player.title;
      direct.href = link.href;
      screen.querySelector('iframe')?.remove();
      direct.before(player);
      screen.showModal();
      event.preventDefault();
    });
  }
})();
