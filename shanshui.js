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
