(() => {
  const storageKey = 'study-resource-favorites-v1';
  const registry = new Map();
  const recentKey = 'study-desk-opened-v1';
  const recentLimit = 15;
  const idFor = value => window.studyDesk.idFor(value);
  const recentItems = new Map();
  let currentIndex = [], recent = readRecent(), view = 'favorites';
  function readRecent() {
    try {
      const rows=JSON.parse(localStorage.getItem(recentKey)||'[]');
      if(Array.isArray(rows)) return rows.filter(r=>r && typeof r.id==='string' && typeof r.title==='string' &&
        ['quark','baidu'].includes(r.platform) && Number.isFinite(r.openedAt) && r.openedAt>0 && r.openedAt<=Date.now()+86400000).slice(0,recentLimit);
    } catch {}
    return [];
  }
  function updateShelf() {
    const button=document.querySelector('[data-open-recent]');
    if (!button) return;
    button.hidden=!recent.length;
    button.querySelector('span').textContent=recent[0]?.title || '';
    button.title=recent[0]?.title || '';
  }
  // The history contains title, source, time and an opaque ID only. Resolve a
  // link and its current extraction code from the catalog when it is needed.
  function rememberOpened(event) {
    if (event.button>1) return;
    const link=event.target.closest('a[href]');
    if(!link || !['pan.baidu.com','pan.quark.cn'].includes(link.hostname)) return;
    const item=registry.get(keyFor({url:link.href}));
    if(!item?.pan) return;
    const id=idFor(item.url), platform=link.hostname==='pan.baidu.com'?'baidu':'quark';
    const title=item.title.replace(/https?:\/\/\S+|(?:提取码|密码|口令|pwd=|token|password).*$/ig,'').trim() || '网盘资料';
    const next=[{id,title,platform,openedAt:Date.now()},...readRecent().filter(row=>row.id!==id)].slice(0,recentLimit);
    try { localStorage.setItem(recentKey,JSON.stringify(next)); } catch { return; }
    recent=next;
    recentItems.set(id,item);
    updateShelf();
    if (dialog.open) setTimeout(()=>{if(dialog.open) renderFavorites();},0);
  }
  document.addEventListener('click',rememberOpened,true);
  document.addEventListener('auxclick',rememberOpened,true);
  const preferenceKey = 'study-desk-preferred-pan-v1';
  function preferredPan() {
    try {
      const value = localStorage.getItem(preferenceKey);
      if (['quark','baidu'].includes(value)) return value;
    } catch {}
    return 'all';
  }
  // Titles are a display grouping only. Never merge URLs, codes, or their actions.
  const titleKeys = new WeakMap();
  function titleKey(item) {
    if (!titleKeys.has(item)) {
      const title = window.ResourceTitle?.cleanTitle(item.title) || item.title || '';
      titleKeys.set(item, title.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase() || item.url);
    }
    return titleKeys.get(item);
  }
  function groupLinks(items, availability, separate = false) {
    if (separate) return items.map(item=>({...item,alternatives:[]}));
    const grouped = new Map();
    const preference = preferredPan();
    for (const item of items) {
      const key = titleKey(item);
      const group = grouped.get(key);
      if (!group) grouped.set(key, {...item, alternatives:[]});
      else if (item.platform === preference && group.platform !== preference && availability(item) >= 0) {
        const {alternatives,...prior} = group;
        grouped.set(key, {...item, alternatives:[prior,...alternatives]});
      } else group.alternatives.push(item);
    }
    return [...grouped.values()];
  }
  function editions(item) {
    const rest = [...(item.alternatives || [])];
    const other = rest.findIndex(alt=>alt.platform!==item.platform);
    const pair = other < 0 ? [item] : [item,...rest.splice(other,1)];
    return {pair, rest};
  }
  window.LibraryLinks = {preferredPan, titleKey, groupLinks, editions, registerIndex};
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  function normalize(raw) {
    try {
      if (!raw || typeof raw.url !== 'string' || typeof raw.title !== 'string') return null;
      const url = new URL(raw.url);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
      const pan = /(^|\.)(pan\.baidu\.com|pan\.quark\.cn)$/.test(url.hostname);
      const code = typeof raw.code === 'string' ? raw.code.trim().slice(0, 32) : '';
      return { title: raw.title.trim().replace(/\s+/g, ' ').slice(0, 200) || '未命名资料', url: url.href, code: code || (url.hostname === 'pan.baidu.com' ? (url.searchParams.get('pwd') || '').slice(0, 32) : ''), source: String(raw.source || (raw.platform === 'baidu' ? '百度网盘' : raw.platform === 'quark' ? '夸克网盘' : '')).slice(0, 60), description: String(raw.description || raw.context || '').slice(0, 200), pan, savedAt: Number(raw.savedAt) || Date.now() };
    } catch (_) { return null; }
  }
  function keyFor(item) {
    const url = new URL(item.url);
    if (url.hostname === 'pan.baidu.com') url.searchParams.delete('pwd');
    return url.href;
  }
  function readFavorites() {
    try {
      const items = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(items)) return [];
      const unique = new Map();
      items.forEach(raw => { const item = normalize(raw); if (item && !unique.has(keyFor(item))) unique.set(keyFor(item), item); });
      return [...unique.values()];
    } catch (_) { return []; }
  }
  let favorites = readFavorites();
  function registerIndex(items) {
    currentIndex=items || [];
    if (!favorites.length && !recent.length) return;
    // Only resolve saved links, leaving the rest of the index unparsed.
    const wanted=new Set([...recent.map(row=>row.id),...favorites.map(item=>idFor(item.url))]);
    recentItems.clear();
    for(const raw of currentIndex) {
      if(!raw.url) continue;
      const id=idFor(raw.url);
      if(!wanted.has(id)) continue;
      const item=normalize(raw);
      if(!item) continue;
      recentItems.set(id,item);
      registry.set(keyFor(item),item);
    }
    if(dialog.open) renderFavorites();
  }
  let previousFavorites, favoriteKeys;
  function isFavorite(key) {
    if (previousFavorites!==favorites) {
      previousFavorites=favorites;favoriteKeys=new Set(favorites.map(keyFor));
    }
    return favoriteKeys.has(key);
  }
  const bookmark = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4Z"/></svg>';
  function favoriteLabel(key, collection) { return collection ? '取消收藏' : isFavorite(key) ? '已收藏' : '收藏'; }
  window.renderPersonalResourceActions = (raw, collection = false) => {
    const item = normalize(raw);
    if (!item) return '';
    const key = keyFor(item);
    const known = registry.get(key);
    if (!item.code && known?.code) item.code = known.code;
    registry.set(key, item);
    return `<div class="personal-resource-actions"><button type="button" data-resource-favorite="${escapeHtml(key)}"${collection ? ' data-favorite-remove' : ''} aria-pressed="${isFavorite(key)}">${collection ? '' : bookmark}<span>${favoriteLabel(key, collection)}</span></button><button type="button" data-resource-share="${escapeHtml(key)}" title="复制资料名称、链接和已有提取码">复制分享文案</button></div>`;
  };
  const dialog = document.createElement('dialog');
  let loadingRecent=false;
  let loadedOtherCategories=false;
  dialog.className = 'personal-favorites-dialog';
  dialog.setAttribute('aria-label', '收藏与最近打开');
  dialog.innerHTML = `<div class="personal-favorites-heading">
    <h2 id="personalFavoritesTitle">
      <button type="button" data-collection-view="favorites" aria-pressed="true">我的收藏<span></span></button>
      <button type="button" data-collection-view="recent" aria-pressed="false">最近打开<span></span></button>
    </h2>
    <button type="button" data-favorites-close aria-label="关闭收藏与最近打开">×</button>
  </div>
  <div class="collection-controls">
    <label class="personal-favorites-filter"><input type="search" autocomplete="off" aria-label="搜索资料名称或来源" placeholder="搜索资料名称或来源" /></label>
    <select aria-label="按来源筛选" data-collection-source>
      <option value="all">全部来源</option><option value="quark">夸克网盘</option><option value="baidu">百度网盘</option><option value="other">其他来源</option>
    </select>
    <select aria-label="排序方式" data-collection-sort>
      <option value="newest">最近收藏</option><option value="oldest">最早收藏</option><option value="title">名称排序</option>
    </select>
  </div>
  <div class="collection-settings">
    <label>同名资料优先显示<select aria-label="同名资料优先显示" data-preferred-pan>
      <option value="all">默认顺序</option><option value="quark">夸克网盘</option><option value="baidu">百度网盘</option>
    </select></label>
    <button type="button" data-clear-recent hidden>清空足迹</button>
  </div>
  <p class="personal-favorites-message" role="status" aria-live="polite"></p>
  <div class="personal-favorites-list"></div>
  <p class="personal-favorites-hint"></p>`;
  document.body.append(dialog);
  const filter = dialog.querySelector('input');
  const source = dialog.querySelector('[data-collection-source]');
  const order = dialog.querySelector('[data-collection-sort]');
  const preference = dialog.querySelector('[data-preferred-pan]');
  const clearRecent = dialog.querySelector('[data-clear-recent]');
  const list = dialog.querySelector('.personal-favorites-list');
  const message = dialog.querySelector('[role="status"]');
  const toast = document.createElement('div');
  toast.className = 'personal-resource-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  document.body.append(toast);
  let toastTimer;
  let undoTimer;
  let previousFocus;
  function clearUndo() {
    clearTimeout(undoTimer);
    for (const host of [toast, message]) {
      if (!host.querySelector('[data-undo-favorite]')) continue;
      host.replaceChildren();
      host.classList.remove('is-visible');
    }
  }
  function notify(value) {
    clearUndo();
    if (dialog.open) { message.textContent = value; return; }
    const activeMessage = document.querySelector('dialog[open] [role="status"]');
    if (activeMessage) { activeMessage.textContent = value; return; }
    toast.textContent = value; toast.classList.add('is-visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }
  function offerUndo(item, position, trigger) {
    notify('已取消收藏');
    const host = dialog.open ? message : toast;
    clearTimeout(toastTimer);
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.dataset.undoFavorite = '';
    undo.textContent = '撤销';
    host.append(undo);
    undo.onclick = () => {
      const next = readFavorites();
      if (!next.some(entry => keyFor(entry) === keyFor(item))) next.splice(position, 0, item);
      try { localStorage.setItem(storageKey, JSON.stringify(next)); }
      catch { notify('恢复失败，请检查浏览器存储。'); return; }
      favorites = next;
      if (dialog.open) renderFavorites();
      refreshButtons();
      notify('已恢复收藏');
      (dialog.open ? filter : trigger)?.focus({preventScroll:true});
    };
    const expire = () => { undoTimer = setTimeout(clearUndo, 5500); };
    undo.onfocus = undo.onpointerenter = () => clearTimeout(undoTimer);
    undo.onblur = undo.onpointerleave = expire;
    expire();
  }
  function refreshButtons() {
    document.querySelectorAll('[data-resource-favorite]').forEach(button => {
      const key = button.dataset.resourceFavorite;
      const pressed = String(isFavorite(key));
      if (button.getAttribute('aria-pressed') === pressed) return;
      button.setAttribute('aria-pressed', pressed);
      button.querySelector('span').textContent = favoriteLabel(key, button.hasAttribute('data-favorite-remove'));
    });
    document.querySelectorAll('.personal-favorites-count').forEach(count => {
      count.hidden = !favorites.length;
      count.textContent = favorites.length > 99 ? '99+' : favorites.length;
      count.closest('button')?.setAttribute('aria-label', '我的收藏，共 ' + favorites.length + ' 项');
    });
  }
  const dateStamp=new Intl.DateTimeFormat('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  function renderFavorites() {
    const historyView=view==='recent';
    const query=filter.value.trim().toLowerCase();
    const records=historyView ? recent.map(entry=>{
      const latest=recentItems.get(entry.id);
      return {...entry,source:entry.platform==='baidu'?'百度网盘':'夸克网盘',...latest,savedAt:entry.openedAt};
    }) : favorites.map(saved=>({...saved,...registry.get(keyFor(saved)),savedAt:saved.savedAt}));
    function platform(item) {
      if (!item.url) return item.platform;
      const host=new URL(item.url).hostname;
      return host==='pan.baidu.com'?'baidu':host==='pan.quark.cn'?'quark':'other';
    }
    const selected=records.filter(item=>(source.value==='all' || platform(item)===source.value) &&
      [item.title,item.source,item.description].join(' ').toLowerCase().includes(query));
    selected.sort((a,b)=>order.value==='title'?collator.compare(a.title,b.title):
      order.value==='oldest'?a.savedAt-b.savedAt:b.savedAt-a.savedAt);
    dialog.querySelectorAll('[data-collection-view]').forEach(tab=>{
      const active=tab.dataset.collectionView===view;
      const count=tab.dataset.collectionView==='favorites'?favorites.length:recent.length;
      tab.setAttribute('aria-pressed',String(active));
      tab.querySelector('span').textContent=active && selected.length!==count ? selected.length+'/'+count : count;
    });
    clearRecent.hidden=!historyView || !recent.length;
    order.options[0].textContent=historyView?'最近打开':'最近收藏';
    order.options[1].textContent=historyView?'最早打开':'最早收藏';
    source.querySelector('option[value="other"]').hidden=historyView;
    dialog.querySelector('.personal-favorites-hint').textContent=historyView?
      '仅在当前浏览器保留最近 '+recentLimit+' 条网盘足迹。':'收藏保存在当前浏览器，切换网盘偏好不会隐藏其他链接。';
    if(!selected.length) {
      const empty=historyView ? '打开过的网盘资料会显示在这里。' : '还没有收藏。找到需要的资料时，点击旁边的“收藏”。';
      list.innerHTML=`<p class="personal-favorites-empty">${records.length ?
        (historyView?'没有匹配的足迹':'没有匹配的收藏')+'，试试其他关键词或来源。' : empty}</p>`;
      return;
    }
    list.innerHTML=selected.map(item=>{
      const known=Boolean(item.url);
      const label=platform(item)==='other' ? item.source||'资料入口' : platform(item)==='baidu'?'百度网盘':'夸克网盘';
      const open=known ? `<a class="personal-favorite-open" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${item.pan?'打开网盘':'打开资料'} ↗</a>` :
        loadingRecent ? '<span class="resolving-recent">查找中…</span>' : `<a class="personal-favorite-open" href="index.html?q=${escapeHtml(encodeURIComponent(item.title))}">搜索同名资料</a>`;
      const actions=known?window.renderPersonalResourceActions(item,!historyView):'';
      const time=Number.isFinite(new Date(item.savedAt).getTime())?dateStamp.format(item.savedAt):'';
      return `<article class="personal-favorite-card">
        <div class="personal-favorite-copy">
          <span class="personal-favorite-source">${escapeHtml(label)} · ${time}</span>
          <h3>${escapeHtml(item.title)}</h3>
          ${item.description && item.description!==item.title && !/https?:\/\/|批量导入|提取码/.test(item.description)?`<p>${escapeHtml(item.description)}</p>`:''}
          ${item.code?`<p class="personal-favorite-code">提取码：${escapeHtml(item.code)}</p>`:''}
        </div>
        ${open}${actions}
      </article>`;
    }).join('');
  }
  function switchView(next) {
    view=next;filter.value='';source.value='all';order.value='newest';
    preference.value=preferredPan();message.textContent='';
    clearUndo();cancelClearing();renderFavorites();list.scrollTop=0;
    if (view==='recent') resolveRecent();
  }
  async function resolveRecent() {
    if(loadingRecent || !recent.some(row=>!recentItems.has(row.id))) return;
    loadingRecent=true;renderFavorites();
    try {
      if(window.ensureStudyIndex) {
        await window.ensureStudyIndex();
      } else if (!loadedOtherCategories && document.body.matches('.catalog-page')) {
        // Cross-category lookups are requested only if the user opens this tab.
        const api=window.STUDY_RESOURCE_API_BASE || 'https://study-resource-api.gjsx.uno';
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),9000);
        try {
          const response=await fetch(api+'/api/resource-categories',{signal:controller.signal});
          if(response.ok) {
            const data=await response.json();
            if(data.ok && data.categories) {registerIndex(Object.values(data.categories).flat());loadedOtherCategories=true;}
          }
        } finally {clearTimeout(timer);}
      }
    } catch { /* If unavailable, offer a title search instead of a stale URL. */ }
    finally {loadingRecent=false;if(dialog.open && view==='recent') renderFavorites();}
  }
  let clearTimer;
  function cancelClearing() {
    clearTimeout(clearTimer);
    clearRecent.textContent='清空足迹';
    delete clearRecent.dataset.confirm;
  }
  clearRecent.addEventListener('click',()=>{
    if(!clearRecent.dataset.confirm) {
      clearRecent.dataset.confirm='1';clearRecent.textContent='确认清空？';
      clearTimer=setTimeout(cancelClearing,4500);return;
    }
    cancelClearing();
    try {
      localStorage.removeItem(recentKey);
      localStorage.removeItem('study-resource-squirrel-nest');
    } catch {notify('清空失败，请检查浏览器存储。');return;}
    recent=[];recentItems.clear();updateShelf();
    document.dispatchEvent(new Event('study:trail'));
    document.dispatchEvent(new Event('study:forget-opened'));
    switchView('recent');
    dialog.querySelector('[data-collection-view=recent]').focus();
    notify('已清空足迹，收藏仍然保留。');
  });
  preference.addEventListener('change',()=>{
    try {localStorage.setItem(preferenceKey,preference.value);}
    catch {preference.value=preferredPan();notify('偏好未能保存，请检查浏览器存储。');return;}
    document.dispatchEvent(new Event('study:pan-preference'));
    notify(preference.value==='all'?'已恢复默认顺序':'同名资料优先显示'+preference.selectedOptions[0].textContent+'，其他链接仍可打开。');
  });
  filter.addEventListener('input',renderFavorites);
  source.addEventListener('change',renderFavorites);
  order.addEventListener('change',renderFavorites);
  dialog.querySelectorAll('[data-collection-view]').forEach(button=>{
    button.addEventListener('click',()=>{ if(view!==button.dataset.collectionView) switchView(button.dataset.collectionView); });
  });
  dialog.addEventListener('close', () => { clearUndo(); if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true}); });
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-favorites-close]')) dialog.close();
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
  function toggleFavorite(button) {
    const key = button.dataset.resourceFavorite;
    const item = registry.get(key);
    if (!item) return;
    const position = favorites.findIndex(entry => keyFor(entry) === key);
    const removed = favorites[position];
    const next = removed ? favorites.filter(saved => keyFor(saved) !== key) : [{ ...item, savedAt: Date.now() }, ...favorites];
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch (_) { notify('收藏未能保存，请检查浏览器是否允许本地存储。'); return; }
    favorites = next;
    if (dialog.open) {
      const index = Array.from(list.querySelectorAll('[data-resource-favorite]')).indexOf(button);
      renderFavorites();
      const buttons = list.querySelectorAll('[data-resource-favorite]');
      (buttons[Math.min(Math.max(index, 0), buttons.length - 1)] || filter).focus();
    }
    refreshButtons();
    if (removed) offerUndo(removed, position, button);
    else if (dialog.open || button.closest('dialog[open]')?.querySelector('[role="status"]')) notify('已收藏');
    else clearUndo();
    if (!dialog.open && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      button.querySelector('svg')?.animate?.(
        {transform:['scale(1)','scale(.78)','scale(1.16)','scale(1)']}, 280);
      document.querySelector('.personal-favorites-count')?.animate?.(
        {transform:['translateY(3px)','translateY(-2px)','translateY(0)']}, 260);
    }
  }
  function shareText(item) {
    return [`资料名称：${item.title}`, `${item.pan ? '网盘链接' : '资料链接'}：${item.url}`, item.code ? `提取码：${item.code}` : ''].filter(Boolean).join('\n');
  }
  async function copyText(value) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(value); return true; }
    } catch (_) {}
    const active = document.activeElement;
    const textarea = document.createElement('textarea');
    textarea.value = value; textarea.readOnly = true; textarea.style.position = 'fixed'; textarea.style.left = '-9999px';
    (document.querySelector('dialog[open]') || document.body).append(textarea);
    let copied = false;
    try { textarea.select(); copied = document.execCommand('copy'); } catch (_) {}
    textarea.remove(); active?.focus();
    return copied;
  }
  const shareDialog = document.createElement('dialog');
  shareDialog.className = 'personal-share-dialog';
  shareDialog.setAttribute('aria-labelledby', 'personalShareTitle');
  shareDialog.innerHTML = `<div class="personal-favorites-heading"><h2 id="personalShareTitle">复制分享文案</h2><button type="button" data-share-close aria-label="关闭分享文案">×</button></div><p>自动复制未成功，可选中下面内容复制后发到群里。</p><textarea readonly rows="7" aria-label="资料分享文案"></textarea>`;
  document.body.append(shareDialog);
  let shareFocus;
  shareDialog.addEventListener('click', event => { if (event.target.closest('[data-share-close]')) shareDialog.close(); });
  shareDialog.addEventListener('close', () => { if (shareFocus?.isConnected) shareFocus.focus(); });
  document.addEventListener('click', async event => {
    const open = event.target.closest('[data-open-favorites],[data-open-recent]');
    if (open) {
      clearUndo();
      previousFocus = open; favorites = readFavorites(); recent=readRecent();
      switchView(open.hasAttribute('data-open-recent')?'recent':'favorites');
      refreshButtons();dialog.showModal();
      dialog.querySelector('[aria-pressed=true][data-collection-view]')?.focus({preventScroll:true});return;
    }
    const favorite = event.target.closest('[data-resource-favorite]');
    if (favorite) { toggleFavorite(favorite); return; }
    const share = event.target.closest('[data-resource-share]');
    if (!share || share.disabled) return;
    const item = registry.get(share.dataset.resourceShare);
    if (!item) return;
    const value = shareText(item);
    share.disabled = true;
    share.textContent = '复制分享文案';
    try {
      if (await copyText(value)) {
        share.textContent = '已复制分享文案'; notify('已复制，可直接粘贴到群里');
        setTimeout(() => { if (share.isConnected) share.textContent = '复制分享文案'; }, 1600);
      } else {
        shareFocus = share; shareDialog.querySelector('textarea').value = value; shareDialog.showModal(); shareDialog.querySelector('textarea').select();
      }
    } finally { share.disabled = false; }
  });
  window.addEventListener('storage', event => {
    if (event.key===preferenceKey || event.key===null) {
      preference.value=preferredPan();
      document.dispatchEvent(new Event('study:pan-preference'));
    }
    if (event.key===recentKey || event.key===null) {
      recent=readRecent();updateShelf();registerIndex(currentIndex);
      if(dialog.open && view==='recent') {renderFavorites();resolveRecent();}
    }
    if (event.key===storageKey || event.key===null) {
      favorites=readFavorites();refreshButtons();if(dialog.open) renderFavorites();
    }
  });
  updateShelf();
  refreshButtons();
})();
