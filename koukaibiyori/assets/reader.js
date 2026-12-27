(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const pages = [...document.querySelectorAll('.page')];
  const total = pages.length;
  const id = document.body.dataset.id;
  const before = $('#before'), after = $('#after'), slider = $('#slider'), mode = $('#mode');
  const wide = matchMedia('(min-width: 851px)');
  const dialog = $('dialog'), viewport = $('.viewport'), image = $('.viewport img');
  const clamp = n => Math.min(total,Math.max(1,n));
  const hashPage = () => /^#p\d+$/.test(location.hash) ? clamp(+location.hash.slice(2)) : 0;
  let current = hashPage() || bookmark.get(id);
  let selected = current;
  let spread = false, frame = 0, preferred = false;
  try { preferred = localStorage.getItem('koukaibiyori:spread') === 'true'; } catch {}
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  $('.controls').hidden = false;

  function showNumber() {
    const last = spread ? Math.min(total,current+1) : current;
    $('#number').textContent = (last > current ? current+'–'+last : current) + ' / ' + total;
    document.body.classList.toggle('at-end',last===total);
    slider.value = current;
    slider.setAttribute('aria-valuetext',$('#number').textContent+'ページ');
    before.disabled = current === 1;
    after.disabled = last === total && !spread;
    after.setAttribute('aria-label',last === total && spread ? '巻末へ' : '次のページ');
    bookmark.set(id,last === total ? total : selected);
    try { history.replaceState(null,'','#p'+selected); } catch {}
  }
  function go(n) {
    selected = clamp(n);
    current = selected;
    if (spread) current -= (current-1)%2;
    pages.forEach((p,i) => {
      p.hidden = spread && (i+1 < current || i+1 > current+1);
    });
    if (spread) window.scrollTo(0,0);
    else pages[current-1].scrollIntoView({block:'start'});
    showNumber();
  }
  function layout() {
    mode.hidden = !wide.matches;
    spread = wide.matches && preferred;
    document.body.classList.toggle('spread',spread);
    mode.querySelector('span').textContent = spread ? '縦読み' : '見開き';
    mode.setAttribute('aria-label',spread ? '縦読みに切り替え' : '見開きに切り替え');
    slider.max = spread && total % 2 === 0 ? total-1 : total;
    slider.step = spread ? 2 : 1;
    go(selected);
  }
  mode.onclick = () => {
    preferred = !spread;
    try { localStorage.setItem('koukaibiyori:spread',preferred); } catch {}
    layout();
  };
  before.onclick = () => go(current - (spread ? 2 : 1));
  after.onclick = () => {
    if (spread && current+1 >= total) $('.end').scrollIntoView({block:'end'});
    else go(current + (spread ? 2 : 1));
  };
  slider.oninput = () => go(+slider.value);
  // 縦読みでは、上から約3分の1の位置にある原稿を現在のページにする。
  function track() {
    frame = 0;
    if (spread || dialog.open) return;
    const line = Math.min(innerHeight * .36, $('.mast').offsetHeight + pages[0].offsetHeight * .5);
    const index = pages.findIndex(page => page.getBoundingClientRect().bottom > line);
    const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const n = bottom || index === -1 ? total : index+1;
    if (n !== current) { selected = current = n; showNumber(); }
  }
  addEventListener('scroll',() => {
    if (!spread && !frame) frame=requestAnimationFrame(track);
  },{passive:true});
  addEventListener('hashchange',() => go(hashPage() || 1));
  let width = innerWidth;
  addEventListener('resize',() => {
    if (innerWidth === width) return;
    width = innerWidth;
    layout();
  });
  layout();

  const levels = [1,1.5,2,3,4];
  let level = 0, drag;
  function zoom(n, point) {
    const x = point?.x ?? (viewport.scrollLeft + viewport.clientWidth/2 - image.offsetLeft)/image.clientWidth;
    const y = point?.y ?? (viewport.scrollTop + viewport.clientHeight/2)/image.clientHeight;
    level = Math.max(0,Math.min(levels.length-1,n));
    image.style.width = Math.round(pages[current-1].clientWidth * levels[level])+'px';
    $('#scale').textContent = levels[level]*100+'%';
    $('#less').disabled = level===0;
    $('#more').disabled = level===levels.length-1;
    viewport.scrollTo(x*image.clientWidth + image.offsetLeft - viewport.clientWidth/2, y*image.clientHeight - viewport.clientHeight/2);
  }
  function expand(page,event) {
    if (spread) { selected = Number(page.id.slice(1)); showNumber(); }
    const rect = page.getBoundingClientRect();
    const focus = event?.detail ? {x:(event.clientX-rect.x)/rect.width,y:(event.clientY-rect.y)/rect.height} : {x:.5,y:Math.max(0,(innerHeight/2-rect.y)/rect.height)};
    image.src = page.href;
    image.alt = page.firstElementChild.alt;
    $('#zoom-page').textContent = page.id.slice(1)+'ページ';
    dialog.showModal();
    zoom(2,focus);
    viewport.focus({preventScroll:true});
  }
  if (typeof dialog.showModal === 'function') {
    pages.forEach(page => page.addEventListener('click',event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      expand(page,event);
    }));
    $('#zoom').onclick = () => expand(pages[selected-1]);
  } else $('#zoom').onclick = () => location.assign(pages[selected-1].href);
  $('#more').onclick = () => zoom(level+1);
  $('#less').onclick = () => zoom(level-1);
  $('#close').onclick = () => dialog.close();
  viewport.onpointerdown = e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    drag = {x:e.clientX+viewport.scrollLeft,y:e.clientY+viewport.scrollTop};
    viewport.setPointerCapture(e.pointerId);
  };
  viewport.onpointermove = e => {
    if (drag) viewport.scrollTo(drag.x-e.clientX,drag.y-e.clientY);
  };
  viewport.onlostpointercapture = () => { drag=null; };
  addEventListener('keydown',e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target===slider) return;
    if (dialog.open) {
      if (['+','='].includes(e.key)) zoom(level+1);
      if (e.key==='-') zoom(level-1);
      return;
    }
    if (e.key==='ArrowLeft') (spread ? after : before).click();
    if (e.key==='ArrowRight') (spread ? before : after).click();
  });
})();
