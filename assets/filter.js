(() => {
  'use strict';
  const batch = 12;
  const $ = (selector) => document.querySelector(selector);
  const archive = $('#archive-list');
  if (!archive) return;

  // 表記ゆれを吸収する。検索用の値だけを正規化し、原題は書き換えない。
  const normalize = (text) => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 96))
    .trim();
  const stories = Array.from(archive.querySelectorAll('a.card'), (node, index) => ({
    node,
    index,
    number: Number(node.dataset.no),
    tag: node.dataset.tag,
    keywords: [
      node.dataset.title, node.dataset.altTitle, node.dataset.tag,
      node.querySelector('h3')?.textContent, node.querySelector('p')?.textContent
    ].map(normalize).join(' ')
  }));
  const topics = [...document.querySelectorAll('.filter button')];
  const query = $('#archive-query');
  const sort = $('#archive-sort');
  const more = $('#more-stories');
  const all = $('#all-stories');
  const top = $('#archive-top');
  const clear = $('#clear-query');
  const reset = $('#reset-search');
  const defaults = () => ({ tag:'すべて', search:'', sort:'desc', limit:batch });
  let state = defaults();
  let sorted = stories;
  let lastSort = null;

  // 「戻る」で条件と表示範囲を再現する。別サイトへの通信・永続保存はしない。
  function remember() {
    try { history.replaceState({ ...history.state, shelf:state }, ''); } catch {}
  }
  function restore() {
    const saved = history.state?.shelf;
    state = defaults();
    if (saved) {
      if (topics.some(el => el.dataset.filter === saved.tag)) state.tag = saved.tag;
      if (typeof saved.search === 'string') state.search = saved.search;
      if (saved.sort === 'asc') state.sort = 'asc';
      if (Number.isInteger(saved.limit) && saved.limit > 0) state.limit = saved.limit;
    }
    query.value = state.search;
    sort.value = state.sort;
  }
  function orderStories() {
    if (lastSort === state.sort) return;
    const direction = state.sort === 'asc' ? 1 : -1;
    sorted = stories.slice().sort((a,b) => direction * (a.number - b.number) || a.index - b.index);
    // 降順で出力された初期HTMLには手を加えず、リンクと画像をそのまま利用。
    if (lastSort !== null || sorted.some((s,i) => i !== s.index)) {
      const fragment = document.createDocumentFragment();
      for (const story of sorted) fragment.append(story.node);
      archive.append(fragment);
    }
    lastSort = state.sort;
  }
  function matches(story, terms) {
    if (state.tag !== 'すべて' && story.tag !== state.tag) return false;
    return terms.every(term => {
      const number = term.match(/^(?:第|#|no\.?)?0*(\d{1,3})(?:話)?$/);
      return (number && Number(number[1]) === story.number) || story.keywords.includes(term);
    });
  }
  function render(focusFrom = -1) {
    orderStories();
    const terms = normalize(state.search).split(/\s+/).filter(Boolean);
    const results = sorted.filter(story => matches(story, terms));
    const count = results.length;
    const visible = Math.min(state.limit, count);
    const cards = new Set(results.slice(0, visible));
    for (const story of sorted) story.node.hidden = !cards.has(story);
    for (const btn of topics) btn.setAttribute('aria-pressed', String(btn.dataset.filter === state.tag));
    clear.hidden = !state.search;
    $('#count').textContent = (terms.length || state.tag !== 'すべて' ? '' : '全') + count + '話';
    $('.no-stories').hidden = count !== 0;
    $('.shelf-more').hidden = count <= batch;
    $('#range-info').textContent = visible + ' / ' + count + '話を表示';
    more.hidden = visible >= count;
    more.textContent = '次の' + Math.min(batch, count - visible) + '話を表示';
    all.hidden = count - visible <= batch;
    top.hidden = visible < count;
    // 追加分の冒頭から、キーボードや読み上げでもそのまま進めるようにする。
    if (focusFrom >= 0 && results[focusFrom]) {
      const card = results[focusFrom].node;
      card.focus({ preventScroll:true });
      card.scrollIntoView({ block:'start' });
    }
  }
  function update(changes, focusFrom = -1) {
    Object.assign(state, {limit:batch}, changes);
    remember();
    render(focusFrom);
  }

  for (const btn of topics) {
    btn.addEventListener('click', () => {
      if (state.tag !== btn.dataset.filter) update({tag:btn.dataset.filter});
    });
  }
  function search() {
    if (state.search !== query.value) update({search:query.value});
  }
  query.addEventListener('input', event => { if (!event.isComposing) search(); });
  query.addEventListener('compositionend', search);
  query.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      search();
      (archive.querySelector('a:not([hidden])') || reset).focus();
    }
  });
  clear.addEventListener('click', () => {
    query.value = '';
    search();
    query.focus();
  });
  reset.addEventListener('click', () => {
    query.value = '';
    update({ tag:'すべて', search:'' });
    query.focus();
  });
  sort.addEventListener('change', () => update({sort:sort.value}));
  more.addEventListener('click', () => update({limit:state.limit + batch}, state.limit));
  all.addEventListener('click', () => update({limit:stories.length}, state.limit));
  window.addEventListener('pageshow', event => {
    if (event.persisted) { restore(); render(); }
  });

  restore();
  render();
  for (const controls of ['.filter', '.archive-search', '.archive-order']) $(controls).hidden = false;
})();
