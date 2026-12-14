(() => {
  'use strict';
  // 共有先を組み立てるだけ。リンクを選択するまで通信しない。
  function intent(text, page) {
    const target = new URL('https://x.com/intent/tweet');
    const tags = '#司書さんと探偵さん #4コマ漫画';
    target.searchParams.set('text',text.endsWith(tags) ? text : text + '\n' + tags);
    const url = new URL(page, document.baseURI);
    const host = url.hostname.toLowerCase().replace(/\.$/,'');
    // file: のパスや開発用ホスト、IP、クエリやフラグメントは渡さない。
    const publicName = /\.[a-z]{2,}$/.test(host) &&
      !/(^|\.)(localhost|local|localdomain|lan|intranet|internal|home|arpa|test|example|invalid|onion|corp|private)$/.test(host);
    if (/^https?:$/.test(url.protocol) && url.origin === location.origin && publicName &&
        !url.port && !url.username && !url.password) {
      target.searchParams.set('url',url.origin+url.pathname);
    }
    return target.href;
  }
  const link = document.querySelector('a.story-share');
  if (link) {
    const text = new URL(link.href).searchParams.get('text');
    link.href = intent(text,document.querySelector('link[rel="canonical"]')?.href || location.href);
  }
  window.comicShareIntent = intent;
})();
