(() => {
  'use strict';
  const panel = document.createElement('dialog');
  if (typeof panel.showModal !== 'function') return;

  // 表示順・検索条件から独立した公開順。現在の話を優先し、読めるようになった後に隣の１話だけを準備する。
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
    '<div class="comic-body is-empty">' +
    '<div class="comic-stage" role="region" aria-label="漫画本文" tabindex="0" autofocus>' +
    '<button class="comic-sheet" type="button" hidden></button></div>' +
    '<p class="comic-loading" role="status" hidden><span class="comic-wait-mark" aria-hidden="true"></span>' +
    '<span class="comic-loading-text"></span></p>' +
    '<div class="comic-error" hidden><p class="comic-error-text" role="alert"></p>' +
    '<div class="comic-error-actions"><button type="button" class="comic-retry">もう一度読み込む</button>' +
    '<a>個別ページを開く</a></div></div></div>' +
    '<div class="comic-bar">' +
    stepButton('prev','前の話','M20 12H4m7-7-7 7 7 7') +
    '<div class="comic-tools" role="group" aria-label="表示倍率">' +
    '<button type="button" class="comic-less" aria-label="縮小">' + icon('M5 12h14') + '</button>' +
    '<button type="button" class="comic-scale" title="等倍に戻す" aria-live="polite">100%</button>' +
    '<button type="button" class="comic-more" aria-label="拡大">' + icon('M5 12h14M12 5v14') + '</button></div>' +
    stepButton('next','次の話','M4 12h16m-7-7 7 7-7 7') + '</div>';
  document.body.append(panel);

  const get = selector => panel.querySelector('.comic-' + selector);
  const body = get('body'), stage = get('stage'), sheet = get('sheet');
  const prev = get('prev'), next = get('next'), less = get('less'), more = get('more');
  const scale = get('scale'), root = document.documentElement;
  const loading = get('loading'), error = get('error'), retry = get('retry');
  const levels = [100, 150, 200, 250];
  let selected = -1, displayed = -1, level = 0, origin = null, backX = 0, backY = 0;
  let active = null, ahead = null, behind = null, displayedLoad = null, failed = null;
  let warmTimer = 0, loadingTimer = 0;
  const visited = new Set();

  function setScale(n) {
    const focused = document.activeElement;
    level = n;
    sheet.style.width = levels[n] + '%';
    sheet.classList.toggle('is-zoomed', n > 0);
    scale.textContent = levels[n] + '%';
    scale.setAttribute('aria-label', levels[n] + '%、等倍に戻す');
    const item = items[displayed];
    if (item) sheet.setAttribute('aria-label', item.name + (n ? 'を等倍に戻す' : 'を拡大する'));
    less.disabled = n === 0;
    more.disabled = !item || n === levels.length - 1;
    if (focused?.disabled) stage.focus({preventScroll:true});
  }
  // 拡大時に、押したコマが画面の外へ逃げないようにする。
  function zoom(n, point) {
    if (displayed < 0 || n < 0 || n >= levels.length || n === level) return;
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
  function heading(item) {
    get('number').textContent = '第' + item.number + '話';
    get('title').textContent = item.name;
  }
  function neighbors(i) {
    const focused = document.activeElement;
    neighbor(prev, items[i-1], '前の話');
    neighbor(next, items[i+1], '次の話');
    if (panel.open && (focused === prev || focused === next) && focused.disabled) {
      stage.focus({preventScroll:true});
    }
  }
  // 同じ画像要素を先読みにも表示にも使い、画像の読込・デコード完了まで見出しを切り替えない。
  function readImage(item, priority) {
    const image = new Image(item.width,item.height);
    image.className = 'comic-art';
    image.alt = '「' + item.name + '」の４コマ漫画。上から下へ読みます。';
    image.draggable = false;
    image.decoding = 'async';
    image.fetchPriority = priority;
    let settle, pending = true;
    const ready = new Promise(resolve => { settle = resolve; });
    function finish(ok) {
      if (!pending) return;
      pending = false;
      image.onload = image.onerror = null;
      settle(ok);
    }
    image.onload = () => {
      if (typeof image.decode !== 'function') { finish(true); return; }
      image.decode().then(() => finish(true), () => finish(image.complete && !!image.naturalWidth));
    };
    image.onerror = () => finish(false);
    image.src = item.src;
    return { image, ready, cancel() {
      if (!pending) return;
      finish(false);
      image.removeAttribute('src');
    }};
  }
  function dropActive() {
    if (!active) return;
    const task = active;
    active = null;
    task.load.cancel();
  }
  function dropAhead() {
    clearTimeout(warmTimer);
    warmTimer = 0;
    if (!ahead) return;
    const task = ahead;
    ahead = null;
    task.load.cancel();
  }
  function mayWarm() {
    const connection = navigator.connection;
    return navigator.onLine !== false && document.visibilityState === 'visible' &&
      !connection?.saveData && !['slow-2g','2g'].includes(connection?.effectiveType) &&
      !(connection?.downlink > 0 && connection.downlink < 1);
  }
  function warmNeighbor(direction) {
    dropAhead();
    if (!mayWarm()) return;
    const here = displayed;
    const choice = [here+direction,here-direction].find(i => items[i] && !visited.has(i));
    if (choice === undefined) return;
    warmTimer = setTimeout(() => {
      warmTimer = 0;
      if (!panel.open || active || here !== displayed || !mayWarm()) return;
      // 保持する漫画は、表示中と隣の１枚まで。先読みするときは直前の画像を手放す。
      behind = null;
      const task = { i:choice, load:readImage(items[choice],'low') };
      ahead = task;
      task.load.ready.then(ok => { if (!ok && ahead === task) ahead = null; });
    },250);
  }
  document.addEventListener('visibilitychange', () => {
    if (!mayWarm()) dropAhead();
  });
  navigator.connection?.addEventListener?.('change', () => {
    if (!mayWarm()) dropAhead();
  });
  function clearStatus() {
    clearTimeout(loadingTimer);
    loadingTimer = 0;
    loading.hidden = true;
    if (error.contains(document.activeElement)) stage.focus({preventScroll:true});
    error.hidden = true;
    failed = null;
    stage.removeAttribute('aria-busy');
  }
  function request(i, source, direction) {
    const item = items[i];
    if (!item || !panel.open || active?.i === i) return;
    dropActive();
    clearStatus();
    if (i === displayed) {
      selected = displayed;
      neighbors(i);
      warmNeighbor(direction);
      return;
    }
    clearTimeout(warmTimer);
    warmTimer = 0;
    let load;
    if (ahead?.i === i) {
      load = ahead.load;
      ahead = null;
      load.image.fetchPriority = 'high';
    } else if (behind?.i === i) {
      dropAhead();
      load = behind.load;
      behind = null;
    } else {
      dropAhead();
      behind = null;
      load = readImage(item,'high');
    }
    selected = i;
    neighbors(i);
    const first = displayed < 0;
    if (first) {
      heading(item);
      stage.style.setProperty('--comic-aspect',item.width+' / '+item.height);
    }
    stage.setAttribute('aria-busy','true');
    const task = { i, load };
    active = task;
    function showLoading() {
      if (active !== task || !panel.open) return;
      get('loading-text').textContent = first ? '漫画を読み込み中…' : '第' + item.number + '話を読み込み中…';
      loading.hidden = false;
    }
    if (first) showLoading();
    else loadingTimer = setTimeout(showLoading,120);
    load.ready.then(ok => {
      if (active !== task || !panel.open) return;
      active = null;
      clearStatus();
      if (!ok) {
        failed = { i, source, direction };
        if (displayed >= 0) selected = displayed;
        neighbors(selected);
        get('error-text').textContent = '第' + item.number + '話の画像を読み込めませんでした。';
        get('error a').href = item.url;
        error.hidden = false;
        setScale(level);
        return;
      }
      behind = displayedLoad ? { i:displayed, load:displayedLoad } : null;
      displayedLoad = load;
      displayed = selected = i;
      visited.add(i);
      heading(item);
      sheet.replaceChildren(load.image);
      sheet.hidden = false;
      body.classList.remove('is-empty');
      setScale(0);
      stage.scrollTo(0,0);
      panel.dispatchEvent(new CustomEvent('comic:display', {
        bubbles:true, detail:{number:item.number,source}
      }));
      warmNeighbor(direction);
    });
  }
  function move(direction) {
    const i = selected + direction;
    if (!items[i]) return;
    request(i,direction > 0 ? 'next' : 'prev',direction);
  }
  retry.addEventListener('click', () => {
    if (failed) request(failed.i,failed.source,failed.direction);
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
    dropActive();
    dropAhead();
    clearStatus();
    selected = displayed = -1;
    behind = displayedLoad = null;
    body.classList.add('is-empty');
    sheet.hidden = true;
    sheet.replaceChildren();
    heading(items[i]);
    neighbors(i);
    setScale(0);
    panel.showModal();
    event.preventDefault();
    root.style.setProperty('--comic-gap', (window.innerWidth - root.clientWidth) + 'px');
    root.classList.add('comic-viewing');
    stage.focus({preventScroll:true});
    stage.scrollTo(0,0);
    const source = link.matches('.read') ? 'hero' : link.matches('.shared-scene') ? 'about' : 'archive';
    request(i,source,items[i+1] ? 1 : -1);
  }
  for (const link of document.querySelectorAll('a.card[href], a.read[href], a.shared-scene[href]')) {
    if (!byURL.has(link.href)) continue;
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click',open);
  }
  panel.addEventListener('close', () => {
    if (panel.open) return;
    dropActive();
    dropAhead();
    clearStatus();
    body.classList.add('is-empty');
    sheet.hidden = true;
    sheet.replaceChildren();
    selected = displayed = -1;
    behind = displayedLoad = null;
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
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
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
    else if (!level && e.key === 'ArrowRight') move(1);
    else if (!level && e.key === 'ArrowLeft') move(-1);
    else return;
    e.preventDefault();
  });
})();
