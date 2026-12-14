(() => {
  'use strict';
  const panel = document.createElement('dialog');
  if (typeof panel.showModal !== 'function') return;

  // 表示順・検索条件から独立した公開順。画像は開いた１話だけを読む。
  const items = Array.from(document.querySelectorAll('a.card[data-art][href]'), a => ({
    url:a.href, number:Number(a.dataset.no), name:a.dataset.title, src:a.dataset.art,
    width:Number(a.dataset.artWidth), height:Number(a.dataset.artHeight)
  })).filter(v => v.src && v.name && v.number > 0).sort((a,b) => a.number - b.number);
  if (!items.length) return;
  const byURL = new Map(items.map((item,i) => [item.url,i]));
  const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  const stepButton = (direction,label,path) =>
    '<button type="button" class="comic-step comic-' + direction + '"><span class="comic-arrow">' +
      icon(path) + '</span><span class="comic-caption"><span>' + label +
      '</span><span class="comic-adjacent"></span></span></button>';

  panel.className = 'comic-viewer';
  panel.setAttribute('aria-labelledby','comic-heading');
  panel.innerHTML =
    '<header class="comic-head"><h2 id="comic-heading" aria-live="polite" aria-atomic="true">' +
    '<span class="comic-number"></span><span class="comic-title"></span></h2>' +
    '<button type="button" class="comic-close" aria-label="閉じる" title="閉じる（Esc）">' +
    icon('M6 6l12 12M18 6 6 18') + '</button></header>' +
    '<div class="comic-stage" role="region" aria-label="漫画本文" tabindex="0" autofocus>' +
    '<button class="comic-sheet" type="button"><img class="comic-art" draggable="false" alt=""></button>' +
    '<p hidden class="comic-error" role="alert">画像を読み込めませんでした。<a>個別ページを開く</a></p></div>' +
    '<div class="comic-bar">' +
    stepButton('prev','前の話','M20 12H4m7-7-7 7 7 7') +
    '<div class="comic-tools" role="group" aria-label="表示倍率">' +
    '<button type="button" class="comic-less" aria-label="縮小">' + icon('M5 12h14') + '</button>' +
    '<button type="button" class="comic-scale" title="等倍に戻す" aria-live="polite">100%</button>' +
    '<button type="button" class="comic-more" aria-label="拡大">' + icon('M5 12h14M12 5v14') + '</button></div>' +
    stepButton('next','次の話','M4 12h16m-7-7 7 7-7 7') + '</div>';
  const share = document.querySelector('.foot .story-share')?.cloneNode(true);
  if (share && window.comicShareIntent) panel.querySelector('.comic-close').before(share);
  document.body.append(panel);

  const get = selector => panel.querySelector('.comic-' + selector);
  const stage = get('stage'), sheet = get('sheet'), art = get('art');
  const prev = get('prev'), next = get('next'), less = get('less'), more = get('more');
  const scale = get('scale'), root = document.documentElement;
  const levels = [100, 150, 200, 250];
  let index = 0, level = 0, origin = null, backX = 0, backY = 0;

  function setScale(n) {
    const focused = document.activeElement;
    level = n;
    sheet.style.width = levels[n] + '%';
    sheet.classList.toggle('is-zoomed', n > 0);
    scale.textContent = levels[n] + '%';
    scale.setAttribute('aria-label', levels[n] + '%、等倍に戻す');
    sheet.setAttribute('aria-label', items[index].name + (n ? 'を等倍に戻す' : 'を拡大する'));
    less.disabled = n === 0;
    more.disabled = n === levels.length - 1;
    if (focused?.disabled) stage.focus({preventScroll:true});
  }
  // 拡大時に、押したコマが画面の外へ逃げないようにする。
  function zoom(n, point) {
    if (n < 0 || n >= levels.length || n === level) return;
    const box = sheet.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const cx = bounds.left + stage.clientWidth / 2, cy = bounds.top + stage.clientHeight / 2;
    const x = ((point?.clientX ?? cx) - box.left) / box.width;
    const y = ((point?.clientY ?? cy) - box.top) / box.height;
    setScale(n);
    const after = sheet.getBoundingClientRect();
    stage.scrollLeft += after.left + x * after.width - cx;
    stage.scrollTop += after.top + y * after.height - cy;
  }
  function neighbor(button, item, label) {
    button.disabled = !item;
    button.setAttribute('aria-label',item ? label + '：' + item.name : label + 'はありません');
    button.querySelector('.comic-adjacent').textContent = item?.name || '';
  }
  function show(i) {
    const item = items[i];
    if (!item) return;
    const source = panel.open ? (i > index ? 'next' : 'prev') :
      origin.matches('.read') ? 'hero' : origin.matches('.shared-scene') ? 'about' : 'archive';
    const focused = document.activeElement;
    index = i;
    get('number').textContent = '第' + item.number + '話';
    get('title').textContent = item.name;
    if (share && window.comicShareIntent) {
      share.href = window.comicShareIntent('『司書さんと探偵さん』 第' + item.number + '話「' + item.name + '」', item.url);
      share.setAttribute('aria-label', '「' + item.name + '」をXで共有（投稿編集画面を開く）');
    }
    get('error').hidden = true;
    get('error a').href = item.url;
    sheet.hidden = false;
    art.width = item.width;
    art.height = item.height;
    art.alt = '「' + item.name + '」の４コマ漫画。上から下へ読みます。';
    art.src = item.src;
    panel.dispatchEvent(new CustomEvent('comic:display', {
      bubbles:true, detail:{number:item.number,source}
    }));
    neighbor(prev, items[i-1], '前の話');
    neighbor(next, items[i+1], '次の話');
    setScale(0);
    stage.scrollTo(0,0);
    if (panel.open && focused?.disabled) {
      stage.focus({preventScroll:true});
    }
  }
  art.addEventListener('error', () => {
    sheet.hidden = true;
    get('error').hidden = false;
    less.disabled = more.disabled = true;
  });
  function open(event) {
    const link = event.currentTarget;
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || link.hasAttribute('download') ||
        (link.target && link.target !== '_self')) return;
    const i = byURL.get(link.href);
    if (i === undefined || panel.open) return;
    backX = window.scrollX;
    backY = window.scrollY;
    origin = link;
    show(i);
    panel.showModal();
    event.preventDefault();
    root.style.setProperty('--comic-gap', (window.innerWidth - root.clientWidth) + 'px');
    root.classList.add('comic-viewing');
    stage.focus({preventScroll:true});
    stage.scrollTo(0,0);
  }
  for (const link of document.querySelectorAll('a.card[href], a.read[href], a.shared-scene[href]')) {
    if (!byURL.has(link.href)) continue;
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click',open);
  }
  panel.addEventListener('close', () => {
    if (panel.open) return;
    root.classList.remove('comic-viewing');
    root.style.removeProperty('--comic-gap');
    origin?.focus({preventScroll:true});
    window.scrollTo(backX, backY);
    origin = null;
  });
  get('close').addEventListener('click', () => panel.close());
  let startedOutside = false;
  panel.addEventListener('pointerdown', e => { startedOutside = e.target === panel; });
  panel.addEventListener('click', e => {
    if (startedOutside && e.target === panel) panel.close();
  });
  prev.addEventListener('click', () => show(index-1));
  next.addEventListener('click', () => show(index+1));
  less.addEventListener('click', () => zoom(level-1));
  more.addEventListener('click', () => zoom(level+1));
  scale.addEventListener('click', () => zoom(0));

  // タッチはネイティブの縦横スクロール、マウスは拡大中のドラッグにも対応。
  let drag = null, moved = false;
  sheet.addEventListener('pointerdown', e => {
    moved = false;
    if (!level || e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};
    sheet.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const dx = drag.x-e.clientX, dy = drag.y-e.clientY;
    if (!moved && Math.hypot(dx,dy) < 5) return;
    moved = true;
    stage.scrollTo(drag.left+dx,drag.top+dy);
  });
  sheet.addEventListener('lostpointercapture', () => { drag = null; });
  sheet.addEventListener('click', e => {
    if (moved && e.detail) return;
    zoom(level ? 0 : 1, e.detail ? e : null);
  });
  panel.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    if (e.key === '+' || e.key === '=') zoom(level+1);
    else if (e.key === '-') zoom(level-1);
    else if (e.key === '0') zoom(0);
    else if (!level && e.key === 'ArrowRight') show(index+1);
    else if (!level && e.key === 'ArrowLeft') show(index-1);
    else return;
    e.preventDefault();
  });
})();
