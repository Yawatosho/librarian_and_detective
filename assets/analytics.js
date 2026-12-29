(() => {
  'use strict';
  const measurement = 'G-J6NS8CCNWN';
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
  // 公開先のURLと一致するまでは、Googleタグ自体を読み込まない。
  if (!canonical || location.protocol !== 'https:' || location.port || window.__comicGA4) return;

  function publicHost(host) {
    return /\.[a-z]{2,}$/.test(host) &&
      !/(^|\.)(local|localhost|localdomain|lan|home|internal|test|example|invalid|arpa|corp|intranet|private|onion)$/.test(host) &&
      !/(^|[.-])(localhost|dev|test|testing|staging|stage|preview|sandbox|qa)([.-]|$)/.test(host);
  }
  let page;
  try { page = new URL(canonical); } catch { return; }
  if (page.origin !== location.origin || !publicHost(page.hostname) ||
      page.search || page.hash || page.username || page.password ||
      (location.pathname !== page.pathname &&
       !(location.pathname.endsWith('/') && page.pathname === location.pathname + 'index.html') &&
       !(page.pathname.endsWith('/') && location.pathname === page.pathname + 'index.html'))) return;

  // 検索文字列やフラグメント、参照元の個別パスは使用しない。
  let referrer = '';
  if (document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.protocol === 'https:' && !ref.port && publicHost(ref.hostname)) referrer = ref.origin + '/';
    } catch { /* 空の参照元として扱う */ }
  }
  window.__comicGA4 = true;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  const common = {
    page_location:page.href, page_title:document.title, page_referrer:referrer
  };
  gtag('js',new Date());
  gtag('config',measurement,{
    ...common, send_page_view:false, allow_google_signals:false, allow_ad_personalization_signals:false
  });
  gtag('event','page_view',{ ...common, send_to:measurement });

  // 同じ画面で矢印を連打した場合、読み込み前に切り替わった画像やエラーは数えない。
  let generation = 0;
  function watch(image, number, title, path, source) {
    const slug = path.match(/\/episodes\/([a-z0-9_-]+)\.html$/i)?.[1];
    if (!image || !Number.isInteger(number) || number < 1 || !title || !slug) return;
    const current = ++generation;
    const src = image.src;
    const ready = () => {
      if (current !== generation || !image.complete || !image.naturalWidth ||
          image.currentSrc !== src || !image.getClientRects().length) return;
      gtag('event','comic_open',{
        send_to:measurement, episode_number:number, episode_title:title,
        episode_slug:path.includes('/koukaibiyori/') ? 'koukaibiyori-' + slug : slug, reader_source:source
      });
    };
    if (image.complete) queueMicrotask(ready);
    else image.addEventListener('load',ready,{once:true});
  }

  const standalone = document.querySelector('.reader [data-episode-number]');
  if (document.body.matches('.reader[data-id]') && page.pathname.includes('/koukaibiyori/episodes/')) {
    const number = Number(document.body.dataset.id);
    const title = document.querySelector('.reader h1')?.textContent.replace(/^\s*第\d+話/, '').trim();
    const pending = new AbortController();
    const observer = new IntersectionObserver(entries => {
      const image = entries.find(entry => entry.isIntersecting && entry.target.naturalWidth)?.target;
      if (!image) return;
      pending.abort();
      observer.disconnect();
      watch(image, number, title, page.pathname, 'direct');
    });
    for (const image of document.querySelectorAll('.page img')) {
      if (image.complete) observer.observe(image);
      else image.addEventListener('load', () => observer.observe(image), {once:true, signal:pending.signal});
    }
  } else if (standalone) {
    const no = Number(standalone.textContent.match(/第(\d+)話/)?.[1]);
    watch(document.querySelector('.reader .strip img'), no,
      document.querySelector('.reader h1')?.textContent.trim(), page.pathname, 'direct');
  } else {
    // 公開済みの目録だけを参照。入力欄、履歴の状態、人物の資料は計測対象外。
    const cards = new Map(Array.from(document.querySelectorAll('#archive-list a.card'),
      a => [Number(a.dataset.no),a]));
    const sources = new Set(['hero','archive','about','next','prev']);
    document.addEventListener('comic:display', event => {
      const {number, source} = event.detail || {};
      const card = cards.get(number);
      if (!card || !sources.has(source) || !event.target.matches('dialog.comic-viewer')) return;
      const image = event.target.querySelector('.comic-art');
      if (image?.getAttribute('src') !== card.dataset.art) return;
      watch(image,number,card.dataset.title,card.pathname,source);
    });
  }

  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurement;
  document.head.append(script);
})();
