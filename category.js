(() => {
  const catalog = window.RESOURCE_CATALOG || [];
  const params = new URLSearchParams(location.search);
  const section = catalog.find(item => item.id === params.get('id')) || catalog[0];
  if (!section) return;
  const $ = id => document.getElementById(id);
  const all = section.id === 'start';
  const entries = (all ? catalog : [section]).flatMap(category => category.items.map(item => ({ ...item, category: category.title, group: all ? category.title : item.group })));
  const safeUrl = value => { try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };
  const normalize = text => String(text).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const queryInput = $('categoryQuery');
  const searchUrl = () => 'index.html?q=' + encodeURIComponent(queryInput.value.trim().slice(0, 200));
  function link(text, href, external = false) {
    const node = document.createElement('a'); node.textContent = text; node.href = href;
    if (external) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    return node;
  }
  document.title = section.title + '｜学习资源库';
  $('categoryTitle').textContent = section.title;
  $('categoryDescription').textContent = all ? '按九个分类浏览现有目录，保留原版入口，继续向更完整的资料库生长。' : section.description;
  $('originalDirectory').href = safeUrl(section.originalUrl);
  $('originalNote').textContent = section.originalIsRoot ? '此分类暂无独立飞书页，打开飞书总目录。' : '保留熟悉的飞书原版入口。';
  $('sourceNote').textContent = all ? `本页汇总原站九类入口，共 ${entries.length} 条。飞书、网盘和网站链接均沿用现有清单。` : `本页来自原站「${section.title}」入口清单，共 ${entries.length} 条；全站搜索中的具体课程与网盘资料不混作本页目录。`;
  for (const item of catalog) {
    const node = link(item.title, 'category.html?id=' + encodeURIComponent(item.id));
    if (item.id === section.id) node.setAttribute('aria-current', 'page');
    $('categoryNav').append(node);
  }
  {
    const entriesRoot = $('categoryEntries');
    const rail = $('groupNav');
    let frame, lastSwipe = -Infinity;
    function trackGroup() {
      frame = 0;
      if (rail.hidden || !rail.children.length) return;
      const line = rail.getBoundingClientRect().bottom + 24;
      const groups = Array.from(entriesRoot.children);
      // A collapsed heading can cross the sticky rail while returning from a
      // search. Keep the open section selected until another open section starts.
      const visible=groups.filter(group=>!group.querySelector('.group-body')?.hidden);
      const candidates=visible.length ? visible : groups;
      const active=candidates.filter(group=>group.getBoundingClientRect().top<=line).pop() || candidates[0];
      const target = rail.querySelector('a[href="#' + active.id + '"]');
      if (!target || target.hasAttribute('aria-current')) return;
      rail.querySelector('[aria-current]')?.removeAttribute('aria-current');
      target.setAttribute('aria-current','true');
      if (performance.now() - lastSwipe < 900 || rail.matches(':focus-within')) return;
      const chip = target.getBoundingClientRect(), box = rail.getBoundingClientRect();
      if (chip.left < box.left || chip.right > box.right) {
        rail.scrollBy({left:chip.left - box.left + (chip.width - box.width)/2,
          behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'});
      }
    }
    function requestTracking() { if (!frame) frame=requestAnimationFrame(trackGroup); }
    for (const type of ['touchmove','wheel']) rail.addEventListener(type,()=>{lastSwipe=performance.now();},{passive:true});
    window.addEventListener('scroll',requestTracking,{passive:true});
    window.addEventListener('resize',requestTracking);
    new MutationObserver(requestTracking).observe(rail,{childList:true});
  }
  if (section.id !== 'start') {
    $('categoryEntries').innerHTML=window.studyDesk.skeleton;
    $('resultCount').textContent = '正在加载网盘资源…';
    // Fetch the current section in parallel with the browser UI. Older servers
    // ignore the parameter and still return the original full catalog.
    const api=window.STUDY_RESOURCE_API_BASE || 'https://study-resource-api.gjsx.uno';
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),30000);
    let editor=new URLSearchParams(location.hash.slice(1)).has('category-edit');
    try {editor=editor || Boolean(sessionStorage.getItem('category-editor-session'));} catch {}
    const endpoint=api+'/api/resource-categories?category='+encodeURIComponent(section.id)+(editor?'':'&view=reader');
    window.categorySnapshot=fetch(endpoint,{signal:controller.signal})
      .then(response=>response.ok ? response.json() : null)
      .catch(()=>null).finally(()=>clearTimeout(timeout));
    const script = document.createElement('script'); script.src = 'category-resources.js?v=find-20261229';
    script.onerror = () => { $('categoryEntries').replaceChildren(); $('resultCount').textContent = '资源加载失败，请刷新重试，或打开上方飞书原版目录。'; };
    document.head.append(script); return;
  }

  async function copy(url, button) {
    try {
      await navigator.clipboard.writeText(url);
      window.studyDesk.copied(button);
    } catch {
      $('copyStatus').textContent = '浏览器未允许复制，请长按或右键“打开资料”复制链接。'; $('copyStatus').hidden = false;
    }
  }
  function matched() {
    const tokens = normalize(queryInput.value).split(' ').filter(Boolean);
    return entries.filter(item => safeUrl(item.url) && tokens.every(token => normalize([item.title, item.group, item.category].join(' ')).includes(token)));
  }
  function render() {
    const list = matched(), groups = new Map();
    for (const item of list) { if (!groups.has(item.group)) groups.set(item.group, []); groups.get(item.group).push(item); }
    $('categoryEntries').replaceChildren(); $('groupNav').replaceChildren();
    $('resultCount').textContent = queryInput.value.trim() ? `本页匹配 ${list.length} 个目录入口` : `共 ${list.length} 个目录入口 · 原链接保留`;
    $('categoryEmpty').hidden = list.length > 0;
    $('clearQuery').hidden = !queryInput.value;
    $('globalSearch').href = searchUrl(); $('emptySearch').href = searchUrl();
    let index = 0;
    for (const [name, items] of groups) {
      const group = document.createElement('section'); group.className = 'resource-group'; group.id = 'group-' + index++;
      const title = document.createElement('h2'); title.textContent = name;
      const count = document.createElement('small'); count.textContent = items.length + ' 个入口'; title.append(count); group.append(title);
      const ul = document.createElement('ul'); ul.className = 'resource-list';
      for (const item of items) {
        const row = document.createElement('li'); row.className = 'resource-entry';
        const heading = document.createElement('h3'); heading.append(link(item.title, safeUrl(item.url), true));
        const actions = document.createElement('div'); actions.className = 'entry-actions';
        const source = document.createElement('span'); source.className = 'entry-source'; source.textContent = item.source;
        const open = link('打开资料 ↗', safeUrl(item.url), true); open.className = 'entry-open';
        const button = document.createElement('button'); button.type = 'button'; button.className = 'entry-copy'; button.textContent = '复制链接'; button.setAttribute('aria-label', '复制' + item.title + '的链接'); button.onclick = () => copy(safeUrl(item.url), button);
        actions.append(source, open, button);
        const template = document.createElement('template');
        template.innerHTML = window.renderPersonalResourceActions?.(item) || '';
        const bookmark = template.content.querySelector('[data-resource-favorite]');
        if (bookmark) actions.append(bookmark);
        row.append(heading, actions); ul.append(row);
        window.studyDesk.markRead(row, item.url);
      }
      group.append(ul); $('categoryEntries').append(group); $('groupNav').append(link(name, '#' + group.id));
    }
  }
  queryInput.value = (params.get('q') || '').slice(0, 200);
  queryInput.addEventListener('input', event => { if (!event.isComposing) render(); });
  queryInput.addEventListener('compositionend', render);
  $('categorySearch').addEventListener('submit', event => {
    event.preventDefault(); render();
    if (queryInput.value.trim() && !matched().length) { location.assign(searchUrl()); return; }
    $('categoryEntries').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  });
  $('clearQuery').onclick = () => { queryInput.value = ''; render(); queryInput.focus(); };
  render();
})();
