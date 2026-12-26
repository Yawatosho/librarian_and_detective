(() => {
  'use strict';
  const links = document.querySelectorAll('a.sheet-link, a.illust-link');
  const dialog = document.createElement('dialog');
  if (!links.length || typeof dialog.showModal !== 'function') return;
  const icon = d => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  dialog.className = 'character-viewer';
  dialog.setAttribute('aria-labelledby','sheet-heading');
  dialog.innerHTML =
    '<header class="sheet-head"><h2 class="sheet-title" id="sheet-heading"></h2>' +
    '<button class="sheet-close" type="button" aria-label="閉じる" title="閉じる（Esc）">' +
    icon('M6 6l12 12M18 6 6 18') + '</button></header>' +
    '<div class="sheet-stage" tabindex="0" autofocus role="region" aria-label="設定画">' +
    '<button class="sheet-picture" type="button"><img class="sheet-image" alt="" width="1536" height="1024" draggable="false"/></button>' +
    '</div><div class="sheet-bar">' +
    '<div class="sheet-tools" role="group" aria-label="表示倍率">' +
    '<button class="sheet-less" type="button" aria-label="縮小">' + icon('M5 12h14') + '</button>' +
    '<button class="sheet-scale" type="button" aria-live="polite" title="全体表示に戻す">100%</button>' +
    '<button class="sheet-more" type="button" aria-label="拡大">' + icon('M5 12h14M12 5v14') + '</button></div></div>';
  document.body.append(dialog);

  const get = name => dialog.querySelector('.sheet-' + name);
  const root = document.documentElement;
  const stage = get('stage'), frame = get('picture'), pic = get('image');
  const less = get('less'), more = get('more'), scale = get('scale');
  const sizes = [100, 150, 200, 300, 400];
  let origin, left, top, level = 0;

  function resize(n) {
    const focused = document.activeElement;
    level = n;
    frame.style.width = sizes[n] + '%';
    frame.classList.toggle('enlarged',n > 0);
    frame.setAttribute('aria-label', pic.alt + (n ? '。全体表示に戻す' : '。拡大する'));
    scale.textContent = sizes[n] + '%';
    scale.setAttribute('aria-label',sizes[n] + '%、全体表示に戻す');
    less.disabled = n === 0;
    more.disabled = n === sizes.length-1;
    if (focused?.disabled) stage.focus({preventScroll:true});
  }
  function zoom(n,point) {
    if (n < 0 || n >= sizes.length || level === n) return;
    const rect = frame.getBoundingClientRect();
    const viewport = stage.getBoundingClientRect();
    const x = ((point?.clientX ?? viewport.left + stage.clientWidth/2) - rect.left) / rect.width;
    const y = ((point?.clientY ?? viewport.top + stage.clientHeight/2) - rect.top) / rect.height;
    resize(n);
    stage.scrollTo(frame.offsetWidth*x - stage.clientWidth/2, frame.offsetHeight*y - stage.clientHeight/2);
  }
  function open(event) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
    origin = event.currentTarget;
    left = window.scrollX;
    top = window.scrollY;
    const illustration = origin.dataset.illustration;
    const label = illustration || origin.dataset.character + 'の設定資料';
    dialog.dataset.character = origin.dataset.character || '';
    dialog.classList.toggle('is-illustration', Boolean(illustration));
    stage.setAttribute('aria-label', illustration ? 'イラスト' : '設定画');
    get('title').textContent = label;
    pic.width = illustration ? 1024 : 1536;
    pic.alt = illustration ? origin.querySelector('img').alt : label + '。' + origin.dataset.detail;
    pic.src = origin.href;
    resize(0);
    dialog.showModal();
    event.preventDefault();
    root.style.setProperty('--comic-gap',(window.innerWidth - root.clientWidth) + 'px');
    root.classList.add('comic-viewing');
    stage.focus({preventScroll:true});
    stage.scrollTo(0,0);
  }
  for (const link of links) {
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click',open);
  }
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    root.classList.remove('comic-viewing');
    root.style.removeProperty('--comic-gap');
    origin?.focus({preventScroll:true});
    window.scrollTo(left,top);
  });
  get('close').addEventListener('click', () => dialog.close());
  let outside = false;
  dialog.addEventListener('pointerdown', e => { outside = e.target === dialog; });
  dialog.addEventListener('click', e => {
    if (outside && e.target === dialog) dialog.close();
  });
  less.addEventListener('click', () => zoom(level-1));
  more.addEventListener('click', () => zoom(level+1));
  scale.addEventListener('click', () => zoom(0));
  dialog.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    if (e.key === '+' || e.key === '=') zoom(level+1);
    else if (e.key === '-') zoom(level-1);
    else if (e.key === '0') zoom(0);
    else return;
    e.preventDefault();
  });
  let drag = null, moved = false;
  frame.addEventListener('pointerdown', e => {
    moved = false;
    if (!level || e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};
    frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    if (!moved && Math.hypot(dx,dy) < 5) return;
    moved = true;
    stage.scrollTo(drag.left+dx,drag.top+dy);
  });
  frame.addEventListener('lostpointercapture', () => { drag = null; });
  frame.addEventListener('click', e => {
    if (!moved || !e.detail) zoom(level ? 0 : 2,e.detail ? e : null);
  });
})();
