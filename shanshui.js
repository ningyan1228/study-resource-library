// One navigation bar and one theme preference for the library, catalogue and study halls.
(() => {
  const root = document.documentElement;
  const bar = document.querySelector(".masthead");
  const home = document.body.classList.contains("home-page");
  const room = document.body.classList.contains("bamboo-room");
  const sections = window.RESOURCE_CATALOG || [];
  const selected = new URLSearchParams(location.search).get("id");
  const current = home ? "home" : room ? "room" : sections.find(s => s.id === selected)?.id || "start";
  const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const bookmark = icon("M6 3h12v18l-6-4-6 4Z");
  const moon = icon("M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z");
  const sun = icon("M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5");
  const menu = icon("M4 6h16M4 12h16M4 18h16");
  const destinations = {
    home: [home ? "#top" : "index.html", "首页"],
    room: ["study-room.html", "上岸自习室"],
    journal: [home ? "#studyJournal" : "index.html#studyJournal", "备考手札"]
  };
  for (const s of sections) destinations[s.id] = ["category.html?id=" + encodeURIComponent(s.id), s.id === "civil" ? "公考资料" : s.title];
  const primary = ["home", "start", "civil", "teacher", "room", "journal"];
  const link = (id, more) => {
    const a = document.createElement("a");
    const [url, label] = destinations[id];
    a.href = url;
    a.textContent = label;
    a.className = more ? "nav-choice" : "nav-link";
    if (id === "journal") a.classList.add("journal-link");
    if (id === current) a.setAttribute("aria-current", "page");
    if (more && primary.includes(id)) a.classList.add("small-screen-link");
    return a;
  };
  bar.innerHTML = `<div class="page-width bar-inner">
    <a class="wordmark" href="index.html"><span class="warm-logo" aria-hidden="true"></span><strong>学习资源库</strong></a>
    <nav id="sectionNav" class="glass" aria-label="主导航">
      <details class="more-nav"><summary aria-label="更多分类"><span>更多分类</span>${menu}</summary>
        <div class="popup-menu"></div>
      </details>
    </nav>
    <div class="nav-tools">
      ${home ? `<button class="glass collection" data-open-favorites aria-label="我的收藏">${bookmark}<span>我的收藏</span><small class="personal-favorites-count">0</small></button>` : '<a class="glass return-home" href="index.html">← 返回首页</a>'}
      <button class="glass" id="themeToggle" aria-label="深色模式"></button>
    </div></div>`;
  const more = bar.querySelector(".more-nav");
  if (!home && !room) {
    bar.querySelector('.nav-tools').insertAdjacentHTML('afterbegin',
      `<button class="glass collection" data-open-favorites aria-label="我的收藏" title="我的收藏">${bookmark}<small class="personal-favorites-count" hidden></small></button>`);
  }
  primary.filter(id => destinations[id]).forEach(id => more.before(link(id, false)));
  Object.keys(destinations).forEach(id => more.querySelector("div").append(link(id, true)));
  if (home) {
    const shortcut = link("journal", false);
    shortcut.className = "mobile-journal";
    shortcut.setAttribute("aria-label", "备考手札");
    shortcut.innerHTML = "<span>备考</span>手札";
    bar.querySelector(".nav-tools").prepend(shortcut);
    bar.addEventListener("click", e => {
      if (e.target.closest('a[href="#studyJournal"]')) document.getElementById("studyJournal").open = true;
    });
  }
  const toggle = document.getElementById("themeToggle");
  function theme(dark) {
    root.dataset.theme = dark ? "dark" : "light";
    document.body.classList.toggle("theme-light", !dark);
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.title = dark ? "切换浅色" : "切换深色";
    toggle.innerHTML = dark ? sun : moon;
  }
  theme(root.dataset.theme === "dark");
  toggle.addEventListener("click", () => {
    theme(root.dataset.theme !== "dark");
    try { localStorage.setItem("studyResourceTheme", root.dataset.theme); } catch {}
  });
  addEventListener("pageshow", e => {
    if (e.persisted) try { theme(localStorage.getItem("studyResourceTheme") === "dark"); } catch {}
  });
  const popups = ".more-nav, .updates, .search-more-actions, .category-entry-menu";
  document.addEventListener("click", e => {
    for (const details of document.querySelectorAll("details[open]")) {
      if (details.matches(popups) && (!details.contains(e.target) || e.target.closest("button, a"))) details.open = false;
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    for (const details of document.querySelectorAll("details[open]")) {
      if (!details.matches(popups)) continue;
      details.open = false;
      details.querySelector("summary")?.focus();
    }
  });
  // Keep the highlight local to the glass under the pointer. No animation loop.
  const trackLight = matchMedia("(hover:hover) and (prefers-reduced-motion:no-preference)");
  document.querySelectorAll(".glass,.search-box").forEach(surface => {
    surface.addEventListener("pointermove", e => {
      if (!trackLight.matches) return;
      const box = surface.getBoundingClientRect();
      surface.style.setProperty("--glint-x", (e.clientX - box.left) + "px");
      surface.style.setProperty("--glint-y", (e.clientY - box.top) + "px");
    }, { passive: true });
  });
  const syncBar = () => bar.classList.toggle("is-raised", scrollY > 24);
  addEventListener("scroll", syncBar, { passive: true });
  syncBar();
})();


// Shared reading feedback. A short-lived trail belongs to this tab. Only opaque
// resource identifiers are retained, never URLs with extraction codes.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const copiedTimers = new WeakMap();
  const copyEmblem='<svg class="copy-emblem" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/></svg>';
  function copied(button, success=true) {
    clearTimeout(copiedTimers.get(button));
    const label = button.querySelector('.copy-emblem') ? button.lastChild : button;
    const original = button.dataset.copyLabel ||= label.textContent;
    button.style.inlineSize = button.offsetWidth + 'px';
    button.classList.toggle('did-copy', success);
    button.setAttribute('aria-live','polite');
    label.textContent = success ? '已复制' : '手动复制';
    copiedTimers.set(button, setTimeout(() => {
      label.textContent = original;
      button.classList.remove('did-copy');
      button.style.removeProperty('inline-size');
      button.removeAttribute('aria-live');
    }, 1450));
  }
  function reveal(list, previous) {
    const rows = list?.querySelectorAll(':scope > .result-row,:scope > .resource-entry');
    if (!rows?.[previous]) return;
    if (!reduced.matches) Array.from(rows).slice(previous,previous+6).forEach((row,i) => {
      row.animate?.([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],
        {duration:210,delay:i*24,fill:'backwards',easing:'ease-out'});
    });
    rows[previous].querySelector('a')?.focus({preventScroll:true});
  }
  function idFor(url) {
    const value = String(url).split(/[?#]/)[0];
    let h = 0;
    for (const c of value) h = (Math.imul(h,31)+c.charCodeAt(0))|0;
    return (h>>>0).toString(36);
  }
  const storage = 'desk:opened:v1';
  let opened = new Set();
  try { opened = new Set(JSON.parse(sessionStorage.getItem(storage)||'[]')); } catch {}
  function markRead(row,url) {
    const seen = opened.has(idFor(url));
    row.classList.toggle('has-read',seen);
    const target = row.querySelector('.entry-open,.pan-result-actions>a');
    if (seen && target) {target.title='本次浏览已打开过，点击再次打开';target.textContent=target.dataset.panName ? target.dataset.panName+' ✓' : '已打开 ↗';}
  }
  function record(event) {
    const link = event.target.closest('.entry-open,.resource-entry h3 a,.pan-result-actions>a,.personal-favorite-open');
    if (!link || event.button > 1) return;
    const id = idFor(link.href);
    opened.delete(id);
    opened.add(id);
    if (opened.size>150) opened.delete(opened.values().next().value);
    try { sessionStorage.setItem(storage,JSON.stringify([...opened])); } catch {}
    const row = link.closest('.edition,.resource-entry,.result-row');
    if (row) markRead(row.querySelector('.edition') || row,link.href);
  }
  document.addEventListener('study:forget-opened',()=>{
    opened.clear();
    try {sessionStorage.removeItem(storage);} catch {}
    for(const row of document.querySelectorAll('.has-read')) {
      row.classList.remove('has-read');
      const anchor=row.querySelector('.entry-open,.pan-result-actions>a');
      if(anchor) {anchor.title='';anchor.textContent=(anchor.dataset.panName || '打开资料')+' ↗';}
    }
  });
  document.addEventListener('click', record, true);
  document.addEventListener('auxclick', record, true);
  // Anchor both kinds of action menus to the free space beside their trigger.
  document.addEventListener('toggle',event=>{
    const menu=event.target;
    if (!menu.open || !menu.matches('.search-more-actions,.category-entry-menu')) return;
    const box=menu.querySelector('summary').getBoundingClientRect();
    const space=(window.visualViewport?.height || innerHeight)-box.bottom;
    menu.classList.toggle('rise', space < 122 && box.top > space);
  },true);
  const skeleton='<div class="desk-skeleton" aria-hidden="true">'+'<div><i></i><i></i><b></b></div>'.repeat(4)+'</div>';
  window.studyDesk = {copied, reveal, idFor, markRead, skeleton, copyEmblem};

  const directory=document.querySelector('#resourceSections');
  if (directory && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    let tick;
    directory.addEventListener('pointermove',event=>{
      const link=event.target.closest('.directory-link');
      if (!link || reduced.matches || tick) return;
      tick=requestAnimationFrame(()=>{
        tick=0;
        const box=link.getBoundingClientRect();
        link.style.setProperty('--light-x',event.clientX-box.left+'px');
        link.style.setProperty('--light-y',event.clientY-box.top+'px');
      });
    },{passive:true});
  }
})();
