(async () => {
  const $ = id => document.getElementById(id), version = '20261130-categories2';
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
  async function copy(value,label) {
    try { await navigator.clipboard.writeText(value); $('copyStatus').textContent=label+'已复制'; }
    catch { $('copyStatus').textContent='复制未获允许，请手动复制：'+value; }
    $('copyStatus').hidden=false; clearTimeout(toast);toast=setTimeout(()=>$('copyStatus').hidden=true,4500);
  }
  function row(item) {
    const li=node('li',null,'resource-entry'),h=node('h3');h.append(link(item.title,item.url));
    const actions=node('div',null,'entry-actions');actions.append(node('span',item.source,'entry-source'));
    const open=link('打开资料 ↗',item.url);open.className='entry-open';actions.append(open);
    const b=node('button','复制链接','entry-copy');b.type='button';b.onclick=()=>copy(item.url,'链接');actions.append(b);
    if(item.platform==='baidu') {const code=node('button',item.code?'复制提取码':'未提供提取码','entry-copy');code.type='button';code.disabled=!item.code;code.title=item.code?'提取码：'+item.code:'原数据未提供提取码';code.onclick=()=>copy(item.code,'提取码');actions.append(code);}
    li.append(h,actions);return li;
  }
  const original=node('details',null,'category-source civil-original');original.id='civilOriginalDirectory';original.append(node('summary','飞书目录入口（原版）'));
  const oldList=node('ul',null,'resource-list');section.items.forEach(i=>oldList.append(row(i)));original.append(oldList);document.querySelector('.category-source').before(original);
  const load = src => new Promise((resolve,reject)=>{const s=node('script');s.src=src+'?v='+version;s.onload=resolve;s.onerror=reject;document.head.append(s);});
  const api=window.STUDY_RESOURCE_API_BASE || 'https://study-resource-api.gjsx.uno';
  async function fetchJson(path) {const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const r=await fetch(api+path,{signal:controller.signal});if(!r.ok)throw Error(r.status);return await r.json();}finally{clearTimeout(timer);}}
  try {
    const [, , extras, health] = await Promise.all([load('civil-resource-rules.js').then(()=>load('resource-category-rules.js')),load('pan-search-data.js'),fetchJson('/api/pan-links').catch(()=>null),fetchJson('/api/link-health').catch(()=>null)]);
    const rules=window.ResourceCategoryRules;
    if(!Array.isArray(window.PAN_SEARCH_DATA?.items))throw Error('missing data');
    const {categories,audit}=rules.collect(window.PAN_SEARCH_DATA.items,extras?.items||[],health?.hiddenUrls||[]);
    const items=categories[section.id]; window.categoryResourceAudit=audit;
    const syncNote=extras && health ? '' : ' · 在线更新暂未同步';
    $('sourceNote').textContent=`本页接入搜索库 pan-search-data.js，并合并后台增量及失效链接记录；当前展示 ${items.length} 条网盘资源。按标题关键词优先、原分类辅助归类，每条资源仅归属一个分类页。${syncNote}`;
    const notes=document.querySelectorAll('.category-source:not(.civil-original) p');
    if(notes[1])notes[1].textContent='保留原始标题、链接及已有提取码，不补写简介或逐条更新时间；文档标题中的年份沿用原名称。';
    const normalize=s=>String(s).normalize('NFKC').toLowerCase();
    const matched=()=>{const tokens=normalize(input.value).trim().split(/\s+/).filter(Boolean);return items.filter(i=>tokens.every(t=>normalize(i.title+' '+i.group+' '+i.source).includes(t)));};
    const searchUrl=()=>'index.html?q='+encodeURIComponent(input.value.trim().slice(0,200));
    function render(){
      const found=matched();$('categoryEntries').replaceChildren();$('groupNav').replaceChildren();
      $('resultCount').textContent=(input.value.trim()?`本页匹配 ${found.length} 条网盘资源`:`共 ${items.length} 条网盘资源 · 可直接打开`)+syncNote;
      $('categoryEmpty').hidden=found.length>0;$('clearQuery').hidden=!input.value;
      $('globalSearch').href=searchUrl();$('emptySearch').href=searchUrl();
      rules.groups[section.id].forEach((name,index)=>{
        const entries=found.filter(i=>i.group===name);if(!entries.length)return;
        const group=node('section',null,'resource-group');group.id='civil-group-'+index;
        const title=node('h2',name);title.append(node('small',entries.length+' 条资源'));group.append(title);
        const list=node('ul',null,'resource-list');group.append(list);let shown=0;
        const more=node('button',null,'entry-copy civil-more');more.type='button';
        function next(){entries.slice(shown,shown+20).forEach(i=>list.append(row(i)));shown=Math.min(shown+20,entries.length);more.textContent=`再显示 20 条（已显示 ${shown}/${entries.length}）`;more.hidden=shown===entries.length;}
        more.onclick=next;next();group.append(more);$('categoryEntries').append(group);$('groupNav').append(link(name+' '+entries.length,'#'+group.id));
      });
    }
    input.addEventListener('input',e=>{if(!e.isComposing)render();});input.addEventListener('compositionend',render);
    $('categorySearch').addEventListener('submit',e=>{e.preventDefault();render();if(input.value.trim()&&!matched().length)location.assign(searchUrl());else $('categoryEntries').scrollIntoView({block:'start'});});
    $('clearQuery').onclick=()=>{input.value='';render();input.focus();};submit.disabled=false;render();document.body.dataset.civilReady='true';document.body.dataset.resourcesReady='true';
  } catch { $('resultCount').textContent='网盘资源加载失败，请刷新重试；仍可使用全站搜索或飞书原版目录。';submit.disabled=false; }
})();
