(async () => {
  const $ = id => document.getElementById(id), version = '20261203-search-filters';
  document.body.classList.add('civil-category');
  const section = window.RESOURCE_CATALOG.find(s => s.id === new URLSearchParams(location.search).get('id'));
  if (!section || section.id === 'start') return;
  let visitId = history.state?.categoryBrowseId;
  if (!visitId) {
    visitId = crypto.randomUUID?.() || Date.now() + '-' + Math.random();
    try { history.replaceState({ ...history.state, categoryBrowseId: visitId }, ''); } catch {}
  }
  const browseKey = 'category-browse:' + visitId;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(browseKey)); } catch {}
  const restore = saved?.category === section.id ? saved : null;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const input = $('categoryQuery'); input.value = (new URLSearchParams(location.search).get('q') || '').slice(0,200);
  if (typeof restore?.query === 'string') input.value = restore.query.slice(0, 200);
  const submit = document.querySelector('#categorySearch button'); submit.disabled = true;
  $('categoryDescription').textContent = '查找'+section.title+'课程与资料，直接打开百度或夸克网盘。';
  document.querySelector('.search-help span').textContent = '先查本页全部资源，没有匹配时自动进入全站搜索。';
  const node = (tag, text, cls) => { const n=document.createElement(tag); if(text) n.textContent=text; if(cls)n.className=cls; return n; };
  const link = (text,url) => { const n=node('a',text); n.href=url; if(/^https?:/.test(url)){n.target='_blank';n.rel='noopener noreferrer';}return n; };
  let toast;
  function notify(message) {
    $('copyStatus').textContent = message;
    $('copyStatus').hidden = false;
    clearTimeout(toast);
    toast = setTimeout(() => $('copyStatus').hidden = true, 4500);
  }
  async function copy(value,label,button) {
    try {
      await navigator.clipboard.writeText(value);
      if (button) window.studyDesk.copied(button);
      else notify(label+'已复制');
    }
    catch { notify('复制未获允许，请手动复制：'+value); }
  }
  async function share(item) {
    const text = ['资料名称：' + item.title, '网盘链接：' + item.url];
    if (item.code) text.push('提取码：' + item.code);
    const value = text.join('\n');
    try {
      await navigator.clipboard.writeText(value);
      notify('分享文案已复制');
    } catch {
      const input = $('categoryShareText');
      input.value = value;
      $('categoryShareDialog').showModal();
      input.select();
    }
  }
  const pendingReports = new Set();
  const sentReports = new Set();
  async function reportBroken(item, button) {
    if (pendingReports.has(item.url) || sentReports.has(item.url)) return;
    if (!confirm('请先打开网盘核实。确认网盘提示链接失效后，再提交反馈。')) return;
    pendingReports.add(item.url);
    button.disabled = true;
    try {
      const payload = { title: item.title, url: item.url, platform: item.platform, query: input.value.trim() };
      const response = await fetch(api + '/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'broken_link', payload, page: location.origin + location.pathname + location.search, ts: Date.now() })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw Error(data.error || '提交失败，请重试。');
      sentReports.add(item.url);
      button.textContent = '已反馈';
      notify('反馈已保存，将核查并补充链接。');
    } catch (error) {
      notify(error.message || '提交失败，请重试。');
    } finally {
      pendingReports.delete(item.url);
      button.disabled = sentReports.has(item.url);
    }
  }
  function entryActions(item, paired=false) {
    const actions=node('div',null,'entry-actions'), source=node('span',null,'entry-origin');
    source.dataset.source=item.platform || '';
    if (!paired) source.append(node('span',item.source,'entry-source'));
    if (!paired || item.platform==='baidu') actions.append(source);
    const platform=item.platform==='baidu'?'百度网盘':'夸克网盘';
    const open=link((paired?platform:'打开资料')+' ↗',item.url);
    if (paired) open.dataset.panName=platform;
    open.className='entry-open';actions.append(open);
    const b=node('button','复制链接','entry-copy');
    b.insertAdjacentHTML('afterbegin',window.studyDesk.copyEmblem);
    b.type='button';b.onclick=()=>copy(item.url,'链接',b);actions.append(b);
    if(item.platform==='baidu') {
      const code=node('button',item.code?'复制提取码':'未提供提取码','entry-copy entry-pass');
      code.type='button';code.disabled=!item.code;code.title=item.code?'提取码：'+item.code:'原数据未提供提取码';
      code.onclick=()=>copy(item.code,'提取码',code);source.append(code);
    }
    const personal = node('template');
    personal.innerHTML = window.renderPersonalResourceActions?.(item) || '';
    const bookmark = personal.content.querySelector('[data-resource-favorite]');
    if (bookmark) actions.append(bookmark);
    if (item.platform === 'baidu' || item.platform === 'quark') {
      const menu = node('details', null, 'category-entry-menu');
      menu.name = 'category-entry-actions';
      const trigger = node('summary', '⋯'); trigger.setAttribute('aria-label', '更多资料操作');
      const options = node('div', null, 'category-entry-options');
      const report = node('button', sentReports.has(item.url) ? '已反馈' : '反馈失效');
      report.type = 'button'; report.disabled = sentReports.has(item.url);
      report.onclick = () => { menu.open = false; trigger.focus(); reportBroken(item, report); };
      const copyShare = node('button', '复制分享文案'); copyShare.type = 'button';
      copyShare.onclick = () => { menu.open = false; trigger.focus(); share(item); };
      menu.addEventListener('keydown', event => {
        if (event.key === 'Escape' && menu.open) { menu.open = false; trigger.focus(); }
      });
      options.append(report, copyShare); menu.append(trigger, options); actions.append(menu);
    }
    return actions;
  }
  function row(item, evidenceFor) {
    const li=node('li',null,'resource-entry'),heading=node('div',null,'entry-heading');
    const title=node('h3'), anchor=link(item.title,item.url);
    anchor.title=item.title;
    title.append(anchor);heading.append(title);li.append(heading);
    const {pair, rest}=window.LibraryLinks.editions(item);
    if (pair.length===1 && !rest.length) {
      const evidence=evidenceFor?.(item);
      if(evidence) heading.append(evidence);
      li.append(entryActions(item));
      window.studyDesk.markRead(li,item.url);
    } else {
      li.classList.add('paired');
      const stack=node('div',null,'edition-stack');
      const edition=entry=>{
        const line=node('div',null,'edition');
        line.setAttribute('role','group');
        line.setAttribute('aria-label',entry.platform==='baidu'?'百度网盘':'夸克网盘');
        const evidence=evidenceFor?.(entry);
        if(evidence) line.append(evidence);
        line.append(entryActions(entry,true));
        window.studyDesk.markRead(line,entry.url);
        return line;
      };
      stack.append(...pair.map(edition));
      if (rest.length) {
        const extra=node('details',null,'edition-extra');
        extra.append(node('summary','其他同名链接（'+rest.length+'）'),...rest.map(edition));
        stack.append(extra);
      }
      li.append(stack);
    }
    if(item.id && editing) window.CategoryEditor.attach(li,item);
    return li;
  }
  let editing=false;
  const original=node('details',null,'category-source civil-original');original.id='civilOriginalDirectory';original.append(node('summary','飞书目录入口（原版）'));
  const oldList=node('ul',null,'resource-list');section.items.forEach(i=>oldList.append(row(i)));original.append(oldList);document.querySelector('.category-source').before(original);
  const load = src => new Promise((resolve,reject)=>{const s=node('script');s.src=src+'?v='+version;s.onload=resolve;s.onerror=reject;document.head.append(s);});
  const api=window.STUDY_RESOURCE_API_BASE || 'https://study-resource-api.gjsx.uno';
  async function fetchJson(path) {const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);try{const r=await fetch(api+path,{signal:controller.signal});if(!r.ok)throw Error(r.status);return await r.json();}finally{clearTimeout(timer);}}
  try {
    const snapshot=await (window.categorySnapshot || fetchJson('/api/resource-categories?category='+encodeURIComponent(section.id)));
    if(!snapshot?.ok || !Array.isArray(snapshot.categories?.[section.id]) || !snapshot.groups?.[section.id])throw Error('missing assignments');
    const rules={groups:snapshot.groups};let items=snapshot.categories[section.id];window.categoryResourceAudit=snapshot.audit;
    window.LibraryLinks.registerIndex(items);
    const syncNote='';
    $('sourceNote').textContent=`本页接入搜索库，并使用已保存的归属；当前展示 ${items.length} 条网盘资源。人工归属不会被自动重算覆盖。`;
    let editorToken='';try{const fragment=new URLSearchParams(location.hash.slice(1));if(fragment.has('category-edit')){sessionStorage.setItem('category-editor-session',fragment.get('category-edit'));history.replaceState(history.state,'',location.pathname+location.search);}editorToken=sessionStorage.getItem('category-editor-session')||'';}catch{}
    if(editorToken){await load('category-editor.js');const authorized=await window.CategoryEditor.authorize({api,token:editorToken,groups:snapshot.groups,labels:snapshot.labels,onSaved:result=>{items=result.categories[section.id];items.forEach(i=>facetCache.set(i,facets(i)));window.categoryResourceAudit=result.audit;$('sourceNote').textContent=`本页使用已保存的归属，当前展示 ${items.length} 条网盘资源。人工归属不会被自动重算覆盖。`;if(!items.some(i=>i.group===expanded))expanded=rules.groups[section.id].find(g=>items.some(i=>i.group===g));render();}});editing=Boolean(authorized);if(!authorized){try{sessionStorage.removeItem('category-editor-session');}catch{}}
    }
    const notes=document.querySelectorAll('.category-source:not(.civil-original) p');
    if(notes[1])notes[1].textContent='保留原始标题、链接和提取码。按「最新」排序时，仅显示资料库已有的更新日期。';
    const normalize=s=>String(s).normalize('NFKC').toLowerCase();
    const searchTexts=new WeakMap();
    function matched() {
      const tokens=normalize(input.value).trim().split(/\s+/).filter(Boolean);
      if(!tokens.length) return items;
      return items.filter(item=>{
        if(!searchTexts.has(item)) searchTexts.set(item,normalize([item.title,item.group,item.source].join(' ')));
        const text=searchTexts.get(item);
        return tokens.every(t=>text.includes(t));
      });
    }
    const searchUrl=()=>'index.html?q='+encodeURIComponent(input.value.trim().slice(0,200));

    const sort = $('categorySort');
    const sortStatus = $('categorySortStatus');
    const titleOrder = new Intl.Collator('zh-CN-u-co-pinyin', { numeric: true, sensitivity: 'base' });
    const clickCounts = new Map();
    const updatedTimes = new Map();
    const healthByUrl = new Map();
    const careByUrl = new Map();
    const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
    const countFormat = new Intl.NumberFormat('zh-CN');
    const loadedSortData = new Set(snapshot.includesResourceDates ? ['updated'] : []);
    let sortMode = 'default';
    let localSortRequest = 0;

    const resourceKeys=new Map();
    function resourceKey(value) {
      if(resourceKeys.has(value)) return resourceKeys.get(value);
      try {
        const url = new URL(value);
        url.hash = '';
        const key=url.href.replace(/\/$/, '');
        resourceKeys.set(value,key);
        return key;
      } catch {
        return '';
      }
    }

    function updateTime(item, key) {
      return updatedTimes.get(key) ?? (Date.parse(item.updatedAt) || 0);
    }

    function rememberUpdate(item) {
      const time = Date.parse(item.updatedAt);
      const key = resourceKey(item.url);
      if (key && Number.isFinite(time)) updatedTimes.set(key, Math.max(time, updatedTimes.get(key) ?? -Infinity));
    }

    async function loadSortData(mode) {
      if (loadedSortData.has(mode)) return;
      if (mode === 'hot' || mode === 'available') {
        const data = await fetchJson('/api/public-insights');
        if (!Array.isArray(data.ranking)) throw Error('missing ranking');
        for (const entry of data.ranking) {
          const key = resourceKey(entry.url);
          if (key) clickCounts.set(key, Math.max(Number(entry.count) || 0, clickCounts.get(key) || 0));
        }
        loadedSortData.add('hot');
        if (mode === 'hot') return;
        for (const entry of data.linkCare || []) {
          const key = resourceKey(entry.status === 'recovered' ? entry.replacementUrl : entry.url);
          if (key && careByUrl.get(key) !== 'pending') careByUrl.set(key, entry.status);
        }
        const health = await fetchJson('/api/link-health');
        if (!Array.isArray(health.items)) throw Error('missing health results');
        for (const entry of health.items) {
          const key = resourceKey(entry.url);
          if (key) healthByUrl.set(key, entry);
        }
        await loadSortData('updated');
      } else {
        // Use the resource's own update date. Group edits do not change it.
        const [library, extras] = await Promise.allSettled([
          window.PAN_SEARCH_DATA ? Promise.resolve() : load('pan-search-data.js'),
          fetchJson('/api/pan-links')
        ]);
        const storedItems = window.PAN_SEARCH_DATA?.items;
        if (library.status === 'fulfilled' && Array.isArray(storedItems)) storedItems.forEach(rememberUpdate);
        if (extras.status === 'fulfilled' && Array.isArray(extras.value.items)) extras.value.items.forEach(rememberUpdate);
        if (!Array.isArray(storedItems)) throw Error('missing library dates');
        if (extras.status !== 'fulfilled') return;
      }
      loadedSortData.add(mode);
    }

    async function selectSort(mode) {
      const request = ++localSortRequest;
      sortStatus.textContent = '';
      if (['hot', 'updated', 'available'].includes(mode)) {
        sortStatus.textContent = '正在读取排序数据…';
        try {
          await loadSortData(mode);
        } catch {
          if (request !== localSortRequest) return;
          sort.value = sortMode;
          sortStatus.textContent = '排序数据暂不可用，请稍后再试。';
          return;
        }
        if (request !== localSortRequest) return;
        if (mode === 'hot') sortStatus.textContent = '全站点击榜内的资料优先，其余沿用默认顺序。';
        if (mode === 'available') sortStatus.textContent = '已验证的资料优先，同档按更新日期排序，待核查链接靠后。';
        if (mode === 'updated') sortStatus.textContent = loadedSortData.has(mode)
            ? '按资料库记录的更新日期排序，未记录日期的排在后面。'
            : '已按主资料库日期排序，后台新增资料的日期暂未读取。';
      }
      sortMode = mode;
      sort.value = mode;
      return true;
    }

    sort.addEventListener('change', async () => {
      if (await selectSort(sort.value)) render();
    });

    function availability(item, key) {
      const care = careByUrl.get(key);
      const health = healthByUrl.get(key)?.status;
      if (health === 'hidden' || health === 'suspected' || care === 'pending' || sentReports.has(item.url)) return -1;
      if (health === 'healthy' && item.platform !== 'quark') return 2;
      return care === 'recovered' ? 1 : 0;
    }

    function sortEvidence(item, key) {
      if (sortMode === 'updated') {
        const time = updateTime(item, key);
        if (!time) return null;
        const date = dateFormat.format(time);
        const label = node('time', date + ' 更新', 'entry-evidence');
        label.dateTime = date;
        return label;
      }
      if (sortMode === 'available') {
        const status = availability(item, key);
        const checkedAt = Date.parse(healthByUrl.get(key)?.lastHealthyAt);
        if (status === 2) {
          const badge = node('span', '✓ 已验证', 'entry-evidence is-verified');
          badge.title = '公开分享页检测可访问' + (Number.isFinite(checkedAt) ? ' · ' + dateFormat.format(checkedAt) : '');
          return badge;
        }
        if (status < 0) return node('span', '待核查', 'entry-evidence is-pending');
        if (status === 1) return node('span', '已补链', 'entry-evidence');
      }
      if (sortMode === 'hot' && clickCounts.get(key) > 0) {
        return node('span', countFormat.format(clickCounts.get(key)) + ' 次点击', 'entry-evidence');
      }
      return null;
    }

    function relevance(item, query, terms) {
      const title = normalize(item.title);
      if (title === query) return 1000;
      let score = title.startsWith(query) ? 100 : title.includes(query) ? 50 : 0;
      for (const term of terms) if (title.includes(term)) score += 2;
      return score;
    }

    function compareResources(a, b, query, terms) {
      if (sortMode === 'title') return titleOrder.compare(a.title, b.title);
      if (sortMode === 'relevance') return relevance(b, query, terms) - relevance(a, query, terms);
      const aKey = resourceKey(a.url);
      const bKey = resourceKey(b.url);
      if (sortMode === 'hot') return (clickCounts.get(bKey) || 0) - (clickCounts.get(aKey) || 0);
      if (sortMode === 'available') {
        const difference = availability(b, bKey) - availability(a, aKey);
        if (difference) return difference;
      }
      return updateTime(b, bKey) - updateTime(a, aKey);
    }

    const large = items.length > 60;
    const knownGroup = name => rules.groups[section.id].includes(name);
    const firstGroup = rules.groups[section.id].find(name => items.some(item => item.group === name));
    let expanded = restore && (restore.expanded === null || knownGroup(restore.expanded)) ? restore.expanded : firstGroup;
    const restoreGroups = entries => new Map(Array.isArray(entries) ? entries.filter(entry => Array.isArray(entry) && knownGroup(entry[0])) : []);
    const filters = restoreGroups(restore?.filters);
    const dimensions = [
      ['year', '年份', ['2027', '2026', '更早', '未标年份']],
      ['type', '类型', ['课程', '笔记', '真题', '合集', '其他']],
      ['platform', '网盘', ['夸克', '百度']]
    ];
    const allFacets = () => Object.fromEntries(dimensions.map(([key]) => [key, '全部']));
    const searchFilters = allFacets();
    for (const [key, , values] of dimensions) {
      if (values.includes(restore?.searchFacets?.[key])) searchFilters[key] = restore.searchFacets[key];
    }
    const visibleCounts = restoreGroups(restore?.visibleCounts);
    let previousQuery = normalize(input.value).trim();
    const entriesRoot = $('categoryEntries');
    let canSaveBrowse = !restore;
    const openedExtras = new Set(Array.isArray(restore?.openedExtras) ? restore.openedExtras : []);
    entriesRoot.addEventListener('toggle',event=>{
      if(!event.target.matches('.edition-extra')) return;
      const key=event.target.closest('[data-browse-key]')?.dataset.browseKey;
      if(key) openedExtras[event.target.open?'add':'delete'](key);
    },true);

    function saveBrowseState() {
      if (!canSaveBrowse) return;
      const boundary = Math.max(0, $('groupNav').getBoundingClientRect().bottom);
      const visible = [...entriesRoot.querySelectorAll('[data-browse-key]')].find(row => row.getBoundingClientRect().bottom > boundary);
      const anchor = visible && visible.getBoundingClientRect().top < innerHeight
        ? { key: visible.dataset.browseKey, top: visible.getBoundingClientRect().top }
        : null;
      try {
        sessionStorage.setItem(browseKey, JSON.stringify({
          category: section.id, query: input.value, sort: sortMode, expanded,
          filters: [...filters], searchFacets: searchFilters, visibleCounts: [...visibleCounts],
          openedExtras:[...openedExtras],anchor, scrollY
        }));
      } catch { /* Browsing still works if session storage is unavailable. */ }
    }

    entriesRoot.addEventListener('click', event => {
      if (event.target.closest('a')) saveBrowseState();
    }, true);
    entriesRoot.addEventListener('auxclick', event => {
      if (event.button === 1 && event.target.closest('a')) saveBrowseState();
    }, true);
    window.addEventListener('pagehide', saveBrowseState);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveBrowseState();
    });

    function restoreScroll() {
      const anchor = restore?.anchor;
      const matchingRow = anchor && [...entriesRoot.querySelectorAll('[data-browse-key]')].find(row => row.dataset.browseKey === anchor.key);
      const target = matchingRow ? scrollY + matchingRow.getBoundingClientRect().top - anchor.top : restore?.scrollY;
      if (Number.isFinite(target)) window.scrollTo({ top: target, behavior: 'instant' });
      canSaveBrowse = true;
    }
    function facets(item){const t=item.title.normalize('NFKC');const years=[...t.matchAll(/20[0-9]{2}/g)].map(m=>+m[0]);const year=years.includes(2027)?'2027':years.includes(2026)?'2026':years.length?'更早':'未标年份';
      const type=/真题/.test(t)?'真题':/笔记|讲义/.test(t)?'笔记':/合集|全家桶|套装|汇总/.test(t)?'合集':/课程|网课|精讲|全程班|系统班|刷题班|训练营|直播|录播|课/.test(t)?'课程':'其他';return {year,type,platform:item.platform==='baidu'?'百度':'夸克'};}
    const facetCache=new Map(items.map(i=>[i,facets(i)]));

    function matchesFacets(item, state, except) {
      const current = facetCache.get(item);
      return dimensions.every(([key]) => key === except || state[key] === '全部' || state[key] === current[key]);
    }

    function renderFacetControls(container, entries, state, onChange, showSingleValue = false) {
      container.replaceChildren();
      for (const [key, label, values] of dimensions) {
        const available = values.filter(value => state[key] === value || entries.some(item => facetCache.get(item)[key] === value));
        if (available.length < 2 && !(showSingleValue && state[key]!=='全部')) continue;
        const line = node('div', null, 'filter-line');
        line.dataset.facet=key;
        line.setAttribute('role', 'group');
        line.setAttribute('aria-label', label);
        line.append(node('span', label, 'filter-label'));
        const compatible = entries.filter(item => matchesFacets(item, state, key));
        for (const value of ['全部', ...available]) {
          const count = value === '全部' ? compatible.length : compatible.filter(item => facetCache.get(item)[key] === value).length;
          const chip = node('button', value + ' ' + count, 'filter-chip');
          chip.type = 'button';
          chip.dataset.dimension = key;
          chip.dataset.value = value;
          chip.setAttribute('aria-pressed', String(state[key] === value));
          chip.onclick = () => onChange(key, value);
          line.append(chip);
        }
        container.append(line);
      }
    }

    function changeSearchFilter(key, value) {
      if (searchFilters[key] === value) return;
      searchFilters[key] = value;
      visibleCounts.clear();
      render();
      const chip = $('searchFilterChoices').querySelector(`[data-dimension="${key}"][data-value="${value}"]`);
      (chip?.getClientRects().length ? chip : moreFilters.getClientRects().length ? moreFilters : input).focus({preventScroll:true});
    }

    const moreFilters=node('button','更多筛选','category-more-filters');
    moreFilters.type='button';
    moreFilters.setAttribute('aria-expanded','false');
    moreFilters.setAttribute('aria-controls','searchFilterChoices');
    moreFilters.onclick=()=>{
      const opened=moreFilters.getAttribute('aria-expanded')==='true';
      moreFilters.setAttribute('aria-expanded',String(!opened));
      moreFilters.textContent=opened?'更多筛选':'收起筛选';
    };
    $('searchFilterChoices').after(moreFilters);

    function renderSearchFilters(keywordMatches, searching) {
      const active = dimensions.filter(([key]) => searchFilters[key] !== '全部');
      $('categorySearchFilters').hidden = !searching || (!keywordMatches.length && !active.length);
      if (!searching) return;
      renderFacetControls($('searchFilterChoices'), keywordMatches, searchFilters, changeSearchFilter, true);
      const choices=$('searchFilterChoices');
      if (!choices.childElementCount && !active.length) $('categorySearchFilters').hidden=true;
      moreFilters.hidden=!choices.querySelector('[data-facet]:not([data-facet="platform"])');
      const tags = $('searchFilterTags');
      tags.replaceChildren();
      for (const [key, label] of active) {
        const value = searchFilters[key];
        const remove = node('button', value + ' ×', 'search-filter-tag');
        remove.type = 'button';
        remove.setAttribute('aria-label', `取消${label}：${value}`);
        remove.onclick = () => changeSearchFilter(key, '全部');
        tags.append(remove);
      }
      $('searchFilterSelection').hidden = active.length === 0;
    }

    function focusSearchFilters() {
      const button=[...$('categorySearchFilters').querySelectorAll('button')].find(node=>node.getClientRects().length);
      (button || input).focus({preventScroll:true});
    }
    $('clearSearchFilters').onclick = () => {
      Object.assign(searchFilters, allFacets());
      visibleCounts.clear();
      render();
      focusSearchFilters();
    };

    function recovery(host, links, state, apply) {
      host.replaceChildren();
      host.classList.add('search-recovery');
      host.append(node('h3','当前筛选条件下没有匹配的资料'));
      const actions=node('div');
      function offer(text,changes) {
        const button=node('button',text+' →');button.type='button';
        button.onclick=()=>apply(changes);
        actions.append(button);
      }
      if (state.platform!=='全部') {
        const other=state.platform==='夸克'?'百度':'夸克';
        const next={...state,platform:other};
        const count=links.filter(item=>matchesFacets(item,next)).length;
        if(count) offer('查看'+other+'的 '+count+' 个链接',next);
      }
      if (!actions.childElementCount || state.year!=='全部' || state.type!=='全部') {
        offer('清除筛选，查看全部 '+links.length+' 个链接',allFacets());
      }
      host.append(actions);
    }
    function titleCount(links) {
      return editing ? links.length : new Set(links.map(item=>item.group+'|'+window.LibraryLinks.titleKey(item))).size;
    }
    function describeLinks(links) {
      const count=titleCount(links);
      return (count===links.length?'':count+' 组资料 · ')+links.length+' 个网盘链接';
    }
    function render(){
      const query = normalize(input.value).trim();
      if (query !== previousQuery) {
        if (!query) {
          Object.assign(searchFilters, allFacets());
          moreFilters.setAttribute('aria-expanded','false');
          moreFilters.textContent='更多筛选';
        }
        visibleCounts.clear();
        previousQuery = query;
      }
      const terms = query.split(/\s+/).filter(Boolean);
      const searching = !!query;
      const keywordMatches = matched();
      const found = searching ? keywordMatches.filter(item => matchesFacets(item, searchFilters)) : keywordMatches;
      entriesRoot.replaceChildren();
      $('groupNav').replaceChildren();
      renderSearchFilters(keywordMatches, searching);
      sort.querySelector('[value="relevance"]').disabled = !searching;
      if (!searching && sortMode === 'relevance') { sortMode = 'default'; sort.value = 'default'; }
      const hasSearchFilters = searching && dimensions.some(([key]) => searchFilters[key] !== '全部');
      $('resultCount').textContent = (hasSearchFilters
        ? '筛选结果 '+describeLinks(found)
        : (searching ? '本页匹配 ' : '共 ')+describeLinks(found)) + syncNote;
      $('categoryEmpty').hidden = keywordMatches.length > 0;
      $('categoryFilterEmpty').hidden = !keywordMatches.length || found.length > 0;
      if (!$('categoryFilterEmpty').hidden) recovery($('categoryFilterEmpty'),keywordMatches,searchFilters,next=>{
        Object.assign(searchFilters,next);visibleCounts.clear();render();
        focusSearchFilters();
      });
      $('groupNav').hidden = !found.length;
      $('clearQuery').hidden = !input.value;
      $('globalSearch').href=searchUrl();$('emptySearch').href=searchUrl();
      rules.groups[section.id].forEach((name,index)=>{
        const entries=found.filter(i=>i.group===name);if(!entries.length)return;
        const group=node('section',null,'resource-group');group.id='civil-group-'+index;
        const open=!large||searching||expanded===name;
        const heading=node('h2'),toggle=node('button',null,'group-toggle');toggle.type='button';toggle.append(node('span',name),node('small',entries.length+' 个链接'),node('span',open?'⌃':'⌄','group-arrow'));toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-controls',group.id+'-body');heading.append(toggle);group.append(heading);
        const body=node('div',null,'group-body');body.id=group.id+'-body';body.hidden=!open;group.append(body);
        const nav=link(name+' '+entries.length,'#'+group.id);
        function jump(){
          if(!searching && large && expanded!==name){expanded=name;render();}
          requestAnimationFrame(()=>$(group.id).scrollIntoView({block:'start'}));
        }
        nav.onclick=e=>{e.preventDefault();jump();};toggle.onclick=()=>{if(searching||!large)return;expanded=open?null:name;render();requestAnimationFrame(()=>{if(!open)$(group.id).scrollIntoView({block:'start'});$(group.id).querySelector('button').focus({preventScroll:true});});};
        if(!large||searching)toggle.setAttribute('aria-disabled','true');
        const state = filters.get(name) || allFacets();
        const controls=node('div',null,'group-filters'),results=node('p',null,'group-result');results.setAttribute('role','status');
        const list=node('ul',null,'resource-list'),more=node('button',null,'entry-copy civil-more');more.type='button';
        function update(){
          list.replaceChildren();
          if (!searching) {
            renderFacetControls(controls, entries, state, (key, value) => {
              state[key] = value;
              filters.set(name, state);
              visibleCounts.delete(name);
              update();
              controls.querySelector(`[data-dimension="${key}"][data-value="${value}"]`)?.focus({ preventScroll: true });
            });
          }
          const selected = searching ? [...entries] : entries.filter(item => matchesFacets(item, state));
          if (sortMode !== 'default') selected.sort((a, b) => compareResources(a, b, query, terms));
          const grouped=window.LibraryLinks.groupLinks(selected,item=>availability(item,resourceKey(item.url)),editing);
          results.textContent='筛选结果 '+describeLinks(selected);
          let shown=0;
          function appendRows(amount) {
            for (const item of grouped.slice(shown, shown + amount)) {
              const li = row(item, entry=>sortEvidence(entry,resourceKey(entry.url)));
              li.dataset.browseKey = item.browseId || item.id || window.studyDesk.idFor(item.url);
              if(openedExtras.has(li.dataset.browseKey)) li.querySelector('.edition-extra')?.setAttribute('open','');
              list.append(li);
            }
            shown = Math.min(shown + amount, grouped.length);
            more.textContent = `再显示 ${Math.min(50,grouped.length-shown)} 条（已显示 ${shown}/${grouped.length}）`;
            more.hidden = shown >= grouped.length;
          }
          more.onclick = () => {
            const previous = shown;
            appendRows(50);
            window.studyDesk.reveal(list, previous);
            visibleCounts.set(name, shown);
          };
          appendRows(large ? Math.max(50, Number(visibleCounts.get(name)) || 0) : selected.length);
          if(!selected.length) {
            const empty=node('li');
            recovery(empty,entries,state,next=>{
              Object.assign(state,next);filters.set(name,state);visibleCounts.delete(name);update();
              controls.querySelector('button')?.focus({preventScroll:true});
            });
            list.append(empty);
          }
        }
        if(open){if(!searching)body.append(controls,results);body.append(list,more);update();}
        $('categoryEntries').append(group);$('groupNav').append(nav);
      });

    }
    document.addEventListener('study:pan-preference',render);
    input.addEventListener('input',e=>{if(!e.isComposing)render();});input.addEventListener('compositionend',render);
    $('categorySearch').addEventListener('submit', e => {
      e.preventDefault();
      render();
      if (input.value.trim() && !matched().length) location.assign(searchUrl());
      else (input.value.trim() ? $('resultCount') : entriesRoot).scrollIntoView({ block: 'start' });
    });
    $('clearQuery').onclick=()=>{input.value='';render();input.focus();};
    if (restore?.sort && [...sort.options].some(option => option.value === restore.sort)) await selectSort(restore.sort);
    submit.disabled = false;
    $('categorySortControl').hidden = false;
    render();
    if (restore) requestAnimationFrame(restoreScroll);
    document.body.dataset.civilReady = 'true';
    document.body.dataset.resourcesReady = 'true';
  } catch { $('categoryEntries').querySelector('.desk-skeleton')?.remove(); $('resultCount').textContent='网盘资源加载失败，请刷新重试；仍可使用全站搜索或飞书原版目录。';submit.disabled=false; }
})();
