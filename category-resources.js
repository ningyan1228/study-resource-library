(async () => {
  const $ = id => document.getElementById(id), version = '20261202-sort';
  document.body.classList.add('civil-category');
  const section = window.RESOURCE_CATALOG.find(s => s.id === new URLSearchParams(location.search).get('id'));
  if (!section || section.id === 'start') return;
  const input = $('categoryQuery'); input.value = (new URLSearchParams(location.search).get('q') || '').slice(0,200);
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
  async function copy(value,label) {
    try { await navigator.clipboard.writeText(value); notify(label+'已复制'); }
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
  function row(item) {
    const li=node('li',null,'resource-entry'),h=node('h3');h.append(link(item.title,item.url));
    const actions=node('div',null,'entry-actions');actions.append(node('span',item.source,'entry-source'));
    const open=link('打开资料 ↗',item.url);open.className='entry-open';actions.append(open);
    const b=node('button','复制链接','entry-copy');b.type='button';b.onclick=()=>copy(item.url,'链接');actions.append(b);
    if(item.platform==='baidu') {const code=node('button',item.code?'复制提取码':'未提供提取码','entry-copy');code.type='button';code.disabled=!item.code;code.title=item.code?'提取码：'+item.code:'原数据未提供提取码';code.onclick=()=>copy(item.code,'提取码');actions.append(code);}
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
    li.append(h,actions);if(item.id&&window.CategoryEditor)window.CategoryEditor.attach(li,item);return li;
  }
  const original=node('details',null,'category-source civil-original');original.id='civilOriginalDirectory';original.append(node('summary','飞书目录入口（原版）'));
  const oldList=node('ul',null,'resource-list');section.items.forEach(i=>oldList.append(row(i)));original.append(oldList);document.querySelector('.category-source').before(original);
  const load = src => new Promise((resolve,reject)=>{const s=node('script');s.src=src+'?v='+version;s.onload=resolve;s.onerror=reject;document.head.append(s);});
  const api=window.STUDY_RESOURCE_API_BASE || 'https://study-resource-api.gjsx.uno';
  async function fetchJson(path) {const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);try{const r=await fetch(api+path,{signal:controller.signal});if(!r.ok)throw Error(r.status);return await r.json();}finally{clearTimeout(timer);}}
  try {
    const snapshot=await fetchJson('/api/resource-categories');
    if(!snapshot.ok||!snapshot.categories||!snapshot.groups)throw Error('missing assignments');
    const rules={groups:snapshot.groups};let items=snapshot.categories[section.id];window.categoryResourceAudit=snapshot.audit;
    const syncNote='';
    $('sourceNote').textContent=`本页接入搜索库，并使用已保存的归属；当前展示 ${items.length} 条网盘资源。人工归属不会被自动重算覆盖。`;
    let editorToken='';try{const fragment=new URLSearchParams(location.hash.slice(1));if(fragment.has('category-edit')){sessionStorage.setItem('category-editor-session',fragment.get('category-edit'));history.replaceState(null,'',location.pathname+location.search);}editorToken=sessionStorage.getItem('category-editor-session')||'';}catch{}
    if(editorToken){await load('category-editor.js');const authorized=await window.CategoryEditor.authorize({api,token:editorToken,groups:snapshot.groups,labels:snapshot.labels,onSaved:result=>{items=result.categories[section.id];items.forEach(i=>facetCache.set(i,facets(i)));window.categoryResourceAudit=result.audit;$('sourceNote').textContent=`本页使用已保存的归属，当前展示 ${items.length} 条网盘资源。人工归属不会被自动重算覆盖。`;if(!items.some(i=>i.group===expanded))expanded=rules.groups[section.id].find(g=>items.some(i=>i.group===g));render();}});if(!authorized){try{sessionStorage.removeItem('category-editor-session');}catch{}}
    }
    const notes=document.querySelectorAll('.category-source:not(.civil-original) p');
    if(notes[1])notes[1].textContent='保留原始标题、链接及已有提取码，不补写简介或逐条更新时间；文档标题中的年份沿用原名称。';
    const normalize=s=>String(s).normalize('NFKC').toLowerCase();
    const matched=()=>{const tokens=normalize(input.value).trim().split(/\s+/).filter(Boolean);return items.filter(i=>tokens.every(t=>normalize(i.title+' '+i.group+' '+i.source).includes(t)));};
    const searchUrl=()=>'index.html?q='+encodeURIComponent(input.value.trim().slice(0,200));

    const sort = $('categorySort');
    const sortStatus = $('categorySortStatus');
    const titleOrder = new Intl.Collator('zh-CN-u-co-pinyin', { numeric: true, sensitivity: 'base' });
    const clickCounts = new Map();
    const updatedTimes = new Map();
    const healthByUrl = new Map();
    const careByUrl = new Map();
    const loadedSortData = new Set();
    let sortMode = 'default';
    let localSortRequest = 0;

    function resourceKey(value) {
      try {
        const url = new URL(value);
        url.hash = '';
        return url.href.replace(/\/$/, '');
      } catch {
        return '';
      }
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
          if (key) healthByUrl.set(key, entry.status);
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

    sort.addEventListener('change', async () => {
      const request = ++localSortRequest;
      const mode = sort.value;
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
      render();
    });

    function availability(item, key) {
      const care = careByUrl.get(key);
      const health = healthByUrl.get(key);
      if (health === 'hidden' || health === 'suspected' || care === 'pending' || sentReports.has(item.url)) return -1;
      if (health === 'healthy' && item.platform !== 'quark') return 2;
      return care === 'recovered' ? 1 : 0;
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
      const time = (item, key) => updatedTimes.get(key) ?? (Date.parse(item.updatedAt) || 0);
      return time(b, bKey) - time(a, aKey);
    }

    const large=items.length>60, filters=new Map();
    let expanded=rules.groups[section.id].find(g=>items.some(i=>i.group===g));
    function facets(item){const t=item.title.normalize('NFKC');const years=[...t.matchAll(/20[0-9]{2}/g)].map(m=>+m[0]);const year=years.includes(2027)?'2027':years.includes(2026)?'2026':years.length?'更早':'未标年份';
      const type=/真题/.test(t)?'真题':/笔记|讲义/.test(t)?'笔记':/合集|全家桶|套装|汇总/.test(t)?'合集':/课程|网课|精讲|全程班|系统班|刷题班|训练营|直播|录播|课/.test(t)?'课程':'其他';return {year,type,platform:item.platform==='baidu'?'百度':'夸克'};}
    const facetCache=new Map(items.map(i=>[i,facets(i)]));
    function render(){
      const query = normalize(input.value).trim();
      const terms = query.split(/\s+/).filter(Boolean);
      const searching=!!query,found=matched();$('categoryEntries').replaceChildren();$('groupNav').replaceChildren();
      sort.querySelector('[value="relevance"]').disabled = !searching;
      if (!searching && sortMode === 'relevance') { sortMode = 'default'; sort.value = 'default'; }
      $('resultCount').textContent=(searching?`本页匹配 ${found.length} 条网盘资源`:`共 ${items.length} 条网盘资源 · 可直接打开`)+syncNote;
      $('categoryEmpty').hidden=found.length>0;$('clearQuery').hidden=!input.value;
      $('globalSearch').href=searchUrl();$('emptySearch').href=searchUrl();
      rules.groups[section.id].forEach((name,index)=>{
        const entries=found.filter(i=>i.group===name);if(!entries.length)return;
        const group=node('section',null,'resource-group');group.id='civil-group-'+index;
        const open=!large||searching||expanded===name;
        const heading=node('h2'),toggle=node('button',null,'group-toggle');toggle.type='button';toggle.append(node('span',name),node('small',entries.length+' 条资源'),node('span',open?'⌃':'⌄','group-arrow'));toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-controls',group.id+'-body');heading.append(toggle);group.append(heading);
        const body=node('div',null,'group-body');body.id=group.id+'-body';body.hidden=!open;group.append(body);
        const nav=link(name+' '+entries.length,'#'+group.id);if(open)nav.setAttribute('aria-current','true');
        function jump(){if(!searching&&large)expanded=name;render();requestAnimationFrame(()=>$(group.id).scrollIntoView({block:'start'}));}
        nav.onclick=e=>{e.preventDefault();jump();};toggle.onclick=()=>{if(searching||!large)return;expanded=open?null:name;render();requestAnimationFrame(()=>{if(!open)$(group.id).scrollIntoView({block:'start'});$(group.id).querySelector('button').focus({preventScroll:true});});};
        if(!large||searching)toggle.setAttribute('aria-disabled','true');
        const state=searching?{year:'全部',type:'全部',platform:'全部'}:filters.get(name)||{year:'全部',type:'全部',platform:'全部'};
        const controls=node('div',null,'group-filters'),results=node('p',null,'group-result');results.setAttribute('role','status');
        const list=node('ul',null,'resource-list'),more=node('button',null,'entry-copy civil-more');more.type='button';
        function update(){
          controls.replaceChildren();list.replaceChildren();
          for(const [dimension,label,values] of [['year','年份',['2027','2026','更早','未标年份']],['type','类型',['课程','笔记','真题','合集','其他']],['platform','网盘',['夸克','百度']]]){
            const available=values.filter(v=>entries.some(i=>facetCache.get(i)[dimension]===v));if(available.length<2)continue;
            const line=node('div',null,'filter-line');line.setAttribute('role','group');line.setAttribute('aria-label',label);line.append(node('span',label,'filter-label'));
            for(const value of ['全部',...available]){const count=entries.filter(i=>(value==='全部'||facetCache.get(i)[dimension]===value)&&(['year','type','platform'].filter(d=>d!==dimension).every(d=>state[d]==='全部'||facetCache.get(i)[d]===state[d]))).length;
              const chip=node('button',value+' '+count,'filter-chip');chip.type='button';chip.dataset.dimension=dimension;chip.dataset.value=value;chip.setAttribute('aria-pressed',String(state[dimension]===value));chip.onclick=()=>{state[dimension]=value;if(!searching)filters.set(name,state);update();controls.querySelector(`[data-dimension="${dimension}"][data-value="${value}"]`)?.focus({preventScroll:true});};line.append(chip);}
            controls.append(line);
          }
          const selected=entries.filter(i=>['year','type','platform'].every(d=>state[d]==='全部'||facetCache.get(i)[d]===state[d]));
          if (sortMode !== 'default') selected.sort((a, b) => compareResources(a, b, query, terms));
          results.textContent=`筛选结果 ${selected.length} / ${entries.length} 条`;let shown=0;
          function next(){const size=large?50:selected.length;selected.slice(shown,shown+size).forEach(i=>{const li=row(i);li.querySelector('h3 a').title=i.title;list.append(li);});shown=Math.min(shown+size,selected.length);more.textContent=`再显示 50 条（已显示 ${shown}/${selected.length}）`;more.hidden=shown>=selected.length;}
          more.onclick=next;next();if(!selected.length)list.append(node('li','当前筛选暂无资源，请切换或重置筛选。','filter-empty'));
        }
        if(open){body.append(controls,results,list,more);update();}
        $('categoryEntries').append(group);$('groupNav').append(nav);
      });
    }
    input.addEventListener('input',e=>{if(!e.isComposing)render();});input.addEventListener('compositionend',render);
    $('categorySearch').addEventListener('submit',e=>{e.preventDefault();render();if(input.value.trim()&&!matched().length)location.assign(searchUrl());else $('categoryEntries').scrollIntoView({block:'start'});});
    $('clearQuery').onclick=()=>{input.value='';render();input.focus();};submit.disabled=false;$('categorySortControl').hidden=false;render();document.body.dataset.civilReady='true';document.body.dataset.resourcesReady='true';
  } catch { $('resultCount').textContent='网盘资源加载失败，请刷新重试；仍可使用全站搜索或飞书原版目录。';submit.disabled=false; }
})();
