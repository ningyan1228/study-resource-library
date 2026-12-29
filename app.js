const resources = window.RESOURCE_CATALOG;
const hotSearchTerms = ["国考面试", "省考", "面试", "申论", "行测", "花生十三", "事业单位", "教资", "袁东"];
const quickEntries = [
  { source: "飞书总目录", name: "飞书总目录", summary: "浏览全部分类与资源", icon: "folder" },
  { source: "公考类资料大合集", name: "公考资料合集", summary: "行测、申论、面试与事业单位", icon: "layers" },
  { source: "教师招聘、教师资格 特岗 教师面试", name: "教招教资", summary: "教师招聘、资格证、特岗与面试", icon: "book" }
];
const guideLink = resource(
  "学习资料使用指南",
  "PDF 中提示的必看说明和重要声明。",
  "飞书",
  "https://di0occkvoyb.feishu.cn/wiki/I3pPwFBLIiiFdOkLL9dcH18jntd"
);

const state = {
  query: "",
  category: "all"
};

let searchTrackTimer = 0;
let lastTrackedSearch = "";

const panSearchData = window.PAN_SEARCH_DATA || {
  items: [],
  sources: [],
  totals: { unique: { total: 0, quark: 0, baidu: 0 } }
};
const deferredIndex = document.querySelector('script[data-study-index]')?.dataset.studyIndex;
let staticIndexPromise;
let staticIndexFailed = false;
let serverSearchStarted = false;
let serverSearchFinished = false;

// Use the site's existing, independently updated index. Do not publish a second
// copy that can diverge when the administrator updates links and batch history.
async function ensureStudyIndex() {
  if (!deferredIndex || window.PAN_SEARCH_DATA?.items) return;
  if (staticIndexPromise) return staticIndexPromise;
  staticIndexFailed = false;
  panLinkState = 'loading';
  staticIndexPromise = new Promise(resolve => {
    const script = document.createElement('script');
    script.src = deferredIndex;
    script.onload = script.onerror = () => {
      const data = window.PAN_SEARCH_DATA;
      staticIndexFailed = !Array.isArray(data?.items);
      if (!staticIndexFailed) {
        panSearchData.items = mergePanSearchItems([...data.items, ...panSearchData.items]);
        refreshPanSearchTotals();
        window.dispatchEvent(new Event('study:index-ready'));
      } else {
        staticIndexPromise = undefined;
      }
      panLinkState = staticIndexFailed || serverSearchFailed ? 'offline' :
        !serverApiBase || serverSearchFinished ? 'ready' : 'loading';
      resolve();
      renderSearchSuggestions();
      if (state.query.trim()) {
        renderResources();
        renderPanSearchResults();
      }
    };
    document.head.append(script);
  });
  return staticIndexPromise;
}
let serverSearchFailed = false;
function startStudySearch() {
  if (!deferredIndex) return;
  loadLinkHealth();
  ensureStudyIndex();
  if (serverSearchStarted) return;
  serverSearchStarted = true;
  loadServerPanLinks();
}

const serverApiBase = String(window.STUDY_RESOURCE_API_BASE || "").replace(/\/$/, "");
let panLinkState = serverApiBase ? "loading" : "ready";
let serverPanLinks = [];
let hiddenPanUrls = new Set();
let linkHealthLoaded = false;
let searchHealthByUrl = new Map();
const normalizedUrls = new Map();
let searchSuggestHideTimer = 0;

let memoryVisitorId = "";
function getVisitorId() {
  if (window.STUDY_PRESENCE) return window.STUDY_PRESENCE.getVisitorId();
  if (memoryVisitorId) return memoryVisitorId;
  try {
    const key = "study-resource-visitor-id";
    const id = localStorage.getItem(key);
    if (/^[a-zA-Z0-9_-]{8,100}$/.test(id || "")) return memoryVisitorId = id;
  } catch (_) { /* A session id is enough when storage is unavailable. */ }
  memoryVisitorId = globalThis.crypto?.randomUUID ? crypto.randomUUID() : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try { localStorage.setItem("study-resource-visitor-id", memoryVisitorId); } catch (_) {}
  return memoryVisitorId;
}
sendServerEvent("site_view", { visitorId: getVisitorId() });
function sendServerEvent(type, payload = {}) {
  if (!serverApiBase || !type) return false;

  const body = JSON.stringify({
    type,
    payload,
    page: window.location.href,
    referrer: document.referrer || "",
    userAgent: navigator.userAgent,
    ts: Date.now()
  });

  try {
    fetch(`${serverApiBase}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: body.length < 60000
    }).catch(() => {});
    return true;
  } catch (_) {
    return false;
  }
}

// Site-wide anonymous presence is intentionally separate from the study-room seats.
// A browser sends only its existing random visitor id; the server keeps it in memory
// briefly and never writes this presence list to disk.
function startSitePresence() {
  if (window.STUDY_PRESENCE) { window.STUDY_PRESENCE.start(); return; }
  const online = document.querySelector("#siteGlobalOnline");
  const visitorId = getVisitorId();
  if (!online || !serverApiBase || !visitorId) return;

  const render = (data) => {
    const count = Math.max(0, Number(data?.onlineCount || 0));
    online.textContent = `当前 ${count} 人在线`;
  };

  const refresh = async () => {
    try {
      const response = await fetch(`${serverApiBase}/api/site-presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId }),
        cache: "no-store",
        keepalive: true
      });
      const data = await response.json();
      if (response.ok && data?.ok) render(data);
    } catch (_) {
      // Keep the last successful count if the API is temporarily unavailable.
    }
  };

  refresh();
  window.setInterval(() => { if (!document.hidden) refresh(); }, 25000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
}

function getPanSearchStats(keyword) {
  const queryTokens = panSearchTokens(keyword);
  if (!queryTokens.length) {
    return { matched: 0, quark: 0, baidu: 0, noResult: false };
  }

  const matched = lookupSearch(queryTokens).matches;
  return {
    matched: matched.length,
    quark: matched.filter((item) => item.platform === "quark").length,
    baidu: matched.filter((item) => item.platform === "baidu").length,
    noResult: matched.length === 0
  };
}

function showSiteToast(message) {
  let toast = document.querySelector("#siteToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "siteToast";
    toast.className = "site-toast";
    toast.setAttribute("role", "status");
    document.body.append(toast);
  }

  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showSiteToast.timer);
  showSiteToast.timer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2200);
}

function resource(title, description, source, url, sourceClass = "") {
  return { title, description, source, url, sourceClass };
}

function trackBaiduEvent(category, action, label, value = 1) {
  if (!window._hmt || !label) return;
  window._hmt.push(["_trackEvent", category, action, String(label).slice(0, 120), value]);
}

function scheduleSearchTracking(query) {
  const keyword = query.trim();
  window.clearTimeout(searchTrackTimer);
  if (keyword.length < 2) return;

  searchTrackTimer = window.setTimeout(() => {
    if (keyword === lastTrackedSearch) return;
    lastTrackedSearch = keyword;
    const stats = getPanSearchStats(keyword);
    trackBaiduEvent("site_search", stats.noResult ? "no_result" : "keyword", keyword);
    sendServerEvent("search", { keyword, ...stats });
  }, 900);
}

function getTrackedResourceLabel(link) {
  const panItem = link.closest(".pan-result-item");
  if (panItem) {
    const title = panItem.querySelector("h4")?.textContent?.trim();
    return title ? `网盘搜索｜${title}` : "";
  }

  const card = link.closest(".resource-card");
  if (card) {
    const title = card.querySelector("h3")?.textContent?.trim();
    return title ? `资料卡片｜${title}` : "";
  }

  const section = link.closest(".section-block");
  if (section) {
    const title = section.querySelector(".section-header h2")?.textContent?.trim();
    return title ? `板块入口｜${title}` : "";
  }

  if (link.classList.contains("quick-link")) {
    return `快捷入口｜${link.title || link.textContent.trim()}`;
  }

  return "";
}

const SQUIRREL_NEST_STORAGE_KEY = "study-resource-squirrel-nest";

function rememberSquirrelTrail(label, href = "") {
  const title = String(label || "").split("｜").pop().trim().replace(/\s+/g, " ").slice(0, 28);
  if (!title) return;
  try {
    window.localStorage.setItem(SQUIRREL_NEST_STORAGE_KEY, JSON.stringify({ title, href, savedAt: Date.now() }));
    document.dispatchEvent(new Event("study:trail"));
  } catch (_) {
    // The pet still works normally when local storage is unavailable.
  }
}

function getSquirrelTrail() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SQUIRREL_NEST_STORAGE_KEY) || "null");
    return saved && typeof saved.title === "string" ? saved : null;
  } catch (_) {
    return null;
  }
}

function trackResourceClick(event) {
  const link = event.target.closest("a[href]");
  if (!link) return;
  if (!link.matches(".open-link, .section-link, .quick-link, .pan-result-actions a")) return;

  const label = getTrackedResourceLabel(link);
  rememberSquirrelTrail(label, link.href);
  trackBaiduEvent("resource_click", link.className || "open", label);
  sendServerEvent("resource_click", {
    label,
    href: link.href,
    text: link.textContent.trim(),
    className: link.className || "",
    query: state.query.trim()
  });
}

function renderFilters() {
  const filters = document.querySelector("#categoryFilters");
  const all = [{ id: "all", title: "全部" }, ...resources.map(({ id, title }) => ({ id, title }))];
  filters.innerHTML = all
    .map(
      (item) => `
        <button class="filter-btn ${item.id === state.category ? "active" : ""}" data-filter="${item.id}" type="button">
          ${item.title}
        </button>
      `
    )
    .join("");
}

function renderQuickLinks() {
  const tutorial = findResourceByTitle("资料保存教程演示")?.item;
  const links = tutorial?.url === guideLink.url
    ? [[guideLink, "使用与保存指南"]]
    : [[guideLink, "使用指南"], [tutorial, "保存教程"]];
  document.querySelector("#quickLinks").innerHTML = links
    .filter(([item]) => item)
    .map(([item, label]) => `<a class="quick-link" href="${item.url}" target="_blank" rel="noopener noreferrer" title="${item.title}">${label}<span aria-hidden="true"> ↗</span></a>`)
    .join("");
}

function renderLineIcon(name) {
  const icons = {
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5a2 2 0 0 1 2-2h4.2l2 2H18.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9Z"/><path d="M3.5 10h17"/></svg>',
    layers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4 8 4.2-8 4.2-8-4.2L12 4Z"/><path d="m5 12 7 3.7 7-3.7"/><path d="m5 16 7 3.7 7-3.7"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.8A2.8 2.8 0 0 1 7.8 3H20v15H8.2A3.2 3.2 0 0 0 5 21.2V5.8Z"/><path d="M5 18.2A3.2 3.2 0 0 1 8.2 15H20"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5V21l-5-3-5 3V4.5Z"/></svg>'
  };

  return icons[name] || icons.folder;
}

function findResourceByTitle(title) {
  for (const section of resources) {
    const item = section.items.find((resourceItem) => resourceItem.title === title);
    if (item) return { section, item };
  }
  return null;
}

function renderHotSearches() {
  const container = document.querySelector("#hotSearches");
  if (!container) return;

  container.innerHTML = `
    <span>热门搜索</span>
    ${hotSearchTerms
      .map(
        (term) => `
          <button type="button" data-hot-search="${term}">${term}</button>
        `
      )
      .join("")}
  `;
}

function renderFeaturedResources() {
  const container = document.querySelector("#featuredResources");
  if (!container) return;
  container.innerHTML = quickEntries.map(({ source, name, summary, icon }) => {
    const item = findResourceByTitle(source)?.item;
    if (!item) return "";
    return `
      <a class="featured-item" href="${item.url}" target="_blank" rel="noopener noreferrer" title="${source}">
        <span class="quick-entry-icon">${renderLineIcon(icon)}</span>
        <span><strong>${name}</strong><small>${summary}</small></span>
        <span class="entry-arrow" aria-hidden="true">↗</span>
      </a>`;
  }).join("");
}

function isSameLocalDate(value, date = new Date()) {
  if (!value) return false;
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return false;
  return target.getFullYear() === date.getFullYear()
    && target.getMonth() === date.getMonth()
    && target.getDate() === date.getDate();
}

function getTodayServerLinks(limit) {
  const items = serverPanLinks
    .filter((item) => isSameLocalDate(item.createdAt || item.updatedAt || item.ts))
    .slice()
    .reverse();

  return Number.isFinite(limit) ? items.slice(0, limit) : items;
}

function getTodayPlatformName(item) {
  return item.platform === "baidu" ? "百度" : "夸克";
}

function getTodayOpenLabel(item) {
  return item.platform === "baidu" ? "打开百度" : "打开夸克";
}

function renderTodayOverviewCard() {
  const items = getTodayServerLinks();
  const summary = items.length ? `今日新增 ${items.length} 项资料` : "今日暂无新增资料";
  const action = items.length ? "查看更新" : "更新记录";

  return `
    <div class="overview-update">
      <span class="overview-update-copy"><i aria-hidden="true"></i>${summary}</span>
      <button class="overview-update-action" type="button" data-today-modal>${action} <span aria-hidden="true">›</span></button>
    </div>
  `;
}

const squirrelGalleryStops = {
  civil: { asset: "civil", label: "整理公考资料的资料松鼠" },
  teacher: { asset: "teacher", label: "整理教招教资资料的资料松鼠" },
  ebooks: { asset: "books", label: "整理电子书的资料松鼠" }
};

let squirrelGalleryObserver = null;

function renderSquirrelGalleryStop(sectionId) {
  const tour = squirrelGalleryStops[sectionId];
  if (!tour) return "";

  return `
    <div class="squirrel-gallery-stop squirrel-gallery-stop--${tour.asset}" data-squirrel-gallery-stop="${sectionId}" aria-hidden="true">
      <span class="squirrel-gallery-mascot" role="img" aria-label="${tour.label}"></span>
    </div>
  `;
}

function bindSquirrelGalleryStops() {
  squirrelGalleryObserver?.disconnect();
  const stops = [...document.querySelectorAll("[data-squirrel-gallery-stop]")];
  if (!stops.length) return;

  if (!("IntersectionObserver" in window)) {
    stops.forEach((stop) => stop.classList.add("is-squirrel-gallery-visible"));
    return;
  }

  squirrelGalleryObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle(
          "is-squirrel-gallery-visible",
          entry.isIntersecting && entry.intersectionRatio >= 0.18
        );
      });
    },
    { threshold: [0, 0.18, 0.55], rootMargin: "0px 0px -8% 0px" }
  );
  stops.forEach((stop) => squirrelGalleryObserver.observe(stop));
}

function queueSquirrelGalleryStops() {
  window.requestAnimationFrame(bindSquirrelGalleryStops);
}

function renderResources() {
  const container = document.querySelector("#resourceSections");
  const query = state.query.trim().toLowerCase();
  // The entire directory is hidden while the results view is active.
  if (query && container.closest('.library-layout')) return;
  let visibleCount = 0;

  if (!query && state.category === "all") {
    container.innerHTML = renderResourceOverview();
    const emptyState = document.querySelector(".empty-state");
    if (emptyState) emptyState.style.display = "none";
    queueSquirrelGalleryStops();
    return;
  }

  container.innerHTML = resources
    .map((section) => {
      const categoryVisible = state.category === "all" || state.category === section.id;
      const items = section.items.filter((item) => {
        const text = `${section.title} ${item.title} ${item.description} ${item.source}`.toLowerCase();
        return categoryVisible && (!query || text.includes(query));
      });

      visibleCount += items.length;
      const hidden = items.length === 0 ? "hidden" : "";

      return `
        <section class="section-block ${hidden}" id="${section.id}" data-section="${section.id}">
          <header class="section-header">
            <div class="section-title">
              <span class="section-icon">${section.icon}</span>
              <div>
                <h2>${section.title}</h2>
                <p>${section.description}</p>
              </div>
            </div>
            <div class="section-actions">
              <span class="resource-count">${items.length} 个入口</span>
              ${renderSectionLink(section)}
            </div>
          </header>
          <div class="resource-grid">
            ${items.map(renderCard).join("")}
          </div>
          ${renderSquirrelGalleryStop(section.id)}
        </section>
      `;
    })
    .join("");

  const empty = document.querySelector(".empty-state");
  if (!empty) {
    container.insertAdjacentHTML("afterend", '<div class="empty-state"></div>');
  }
  const emptyState = document.querySelector(".empty-state");
  emptyState.innerHTML = `
    <h3>没有找到匹配的资料入口</h3>
    <p>可以换个关键词试试老师简称、机构名或模块名，也可以登记想找的资料。</p>
    <div class="empty-actions">
      ${["申论", "面试", "事业单位", "教资"]
        .map((term) => `<button type="button" data-hot-search="${term}">${term}</button>`)
        .join("")}
      <button type="button" class="resource-request-empty" data-resource-request>登记想找的资料</button>
    </div>
  `;
  emptyState.style.display = visibleCount ? "none" : "block";
  queueSquirrelGalleryStops();
}

function renderResourceOverview() {
  const subtitles = {
    start: "浏览全部分类与指南", civil: "国考 · 省考 · 事业单位", teacher: "教师招聘 · 教师资格",
    law: "法考课程与题库", ebooks: "书籍与拓展阅读", postgraduate: "课程 · 规划 · 经验",
    accounting: "初中高级 · 注会", others: "各类专项考试", media: "纪录片 · 公开课"
  };
  return `<section class="directory paper-panel" id="overview" data-section="overview">
    <header class="chapter"><h2>资料目录</h2><span aria-hidden="true">藏</span><i></i>
      <a href="https://di0occkvoyb.feishu.cn/wiki/MNt9w7LfeiXi5Xkvj0gcOo8Cnfs" target="_blank" rel="noopener noreferrer">飞书原版目录 ↗</a>
    </header>
    <div class="overview-grid">${resources.map((section, i) =>
      `<a class="directory-link" href="category.html?id=${encodeURIComponent(section.id)}">
        <span class="category-art art-${i}" aria-hidden="true"></span>
        <span><strong>${panSearchEscapeHtml(section.id === 'start' ? '全部资料' : section.title)}</strong><small>${panSearchEscapeHtml(subtitles[section.id] || section.description)}</small></span>
        <i aria-hidden="true">›</i>
      </a>`).join("")}
    </div>
  </section>`;
}

function openSectionModal(sectionId) {
  const section = resources.find((item) => item.id === sectionId);
  if (!section) return;

  let modal = document.querySelector("#sectionModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "sectionModal";
    modal.className = "section-modal is-hidden";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    document.body.append(modal);
  }

  modal.innerHTML = `
    <div class="section-modal-card">
      <button class="section-modal-close" type="button" data-section-modal-close aria-label="关闭分类资料">×</button>
      <header class="section-modal-header">
        <div class="section-title">
          <span class="section-icon">${section.icon}</span>
          <div>
            <h2>${section.title}</h2>
            <p>${section.description}</p>
          </div>
        </div>
        <span class="resource-count">${section.items.length} 个入口</span>
      </header>
      <div class="section-modal-grid">
        ${section.items.map(renderSectionModalItem).join("")}
      </div>
    </div>
  `;

  modal.classList.remove("is-hidden");
  document.body.classList.add("modal-open");
  trackBaiduEvent("category_modal", "open", section.title);
}

function closeSectionModal() {
  document.querySelector("#sectionModal")?.classList.add("is-hidden");
  document.body.classList.remove("modal-open");
}

function renderSectionModalItem(item, index) {
  const className = item.sourceClass ? ` ${item.sourceClass}` : "";
  const illustration = (index % 9) + 1;
  const order = String(index + 1).padStart(2, "0");

  return `
    <article class="modal-resource-card catalogue-resource-card catalogue-illustration-${illustration}">
      <span class="catalogue-resource-index" aria-hidden="true">${order}</span>
      <span class="catalogue-resource-art" aria-hidden="true"></span>
      <div class="modal-resource-copy">
        <h3>${item.title}</h3>
        <p>${item.description}</p>
      </div>
      <div class="modal-resource-actions">
        <span class="tag">${item.source}</span>
        <a class="open-link${className}" href="${item.url}" target="_blank" rel="noopener noreferrer">${getActionLabel(item)}</a>
      </div>
      ${window.renderPersonalResourceActions?.(item) || ''}
    </article>
  `;
}

function renderTodayModalItem(item) {
  const title = item.title || "未命名资料";
  const platform = getTodayPlatformName(item);
  const section = item.section || "后台新增";
  const context = item.context || title;

  return `
    <article class="modal-resource-card today-update-resource-card">
      <div class="modal-resource-copy">
        <h3>${panSearchEscapeHtml(title)}</h3>
        <p>${panSearchEscapeHtml(context)}</p>
      </div>
      <div class="modal-resource-actions">
        <span class="tag">${panSearchEscapeHtml(platform)} · ${panSearchEscapeHtml(section)}</span>
        <button class="open-link secondary-link" type="button" data-today-search="${panSearchEscapeHtml(title)}">搜索这个</button>
        <a class="open-link" href="${panSearchEscapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${getTodayOpenLabel(item)}</a>
      </div>
      ${window.renderPersonalResourceActions?.(item) || ''}
    </article>
  `;
}

function openTodayUpdateModal() {
  const items = getTodayServerLinks();
  let modal = document.querySelector("#sectionModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "sectionModal";
    modal.className = "section-modal is-hidden";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    document.body.append(modal);
  }

  modal.innerHTML = `
    <div class="section-modal-card today-update-modal-card">
      <button class="section-modal-close" type="button" data-section-modal-close aria-label="关闭今日更新">×</button>
      <header class="section-modal-header">
        <div class="section-title">
          <span class="section-icon">更</span>
          <div>
            <h2>今日更新</h2>
            <p>今天新增的网盘资料。</p>
          </div>
        </div>
        <span class="resource-count">${items.length} 个入口</span>
      </header>
      <div class="section-modal-grid today-update-modal-grid">
        ${items.length
          ? items.map(renderTodayModalItem).join("")
          : `<article class="modal-resource-card modal-empty-card"><div class="modal-resource-copy"><h3>暂无今日更新</h3><p>后台今天还没有新增资料。</p></div></article>`}
      </div>
    </div>
  `;

  modal.classList.remove("is-hidden");
  document.body.classList.add("modal-open");
  trackBaiduEvent("category_modal", "open", "今日更新");
}
// Names from different sources often add platform-specific decorations. Keep this list
// deliberately small so the fallback connects the same course without broadening search too much.
const PAN_SEARCH_DECORATION_WORDS = /(?:国省考季|国省考|公考|网盘资料|网课资料|课程资料|资料合集|课程合集|全套资料)/g;

function panSearchNormalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function panSearchCompact(text) {
  return panSearchNormalize(text)
    .replace(/[“”"'‘’`·•_—－-]/g, "")
    .replace(/\s+/g, "");
}

function panSearchCoreNormalize(text) {
  return panSearchCompact(text).replace(PAN_SEARCH_DECORATION_WORDS, "");
}

function panSearchTokens(query) {
  return panSearchNormalize(query).split(/\s+/).filter(Boolean);
}

function panSearchEscapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function panSearchEscapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function panSearchHighlight(text, queryTokens) {
  let escaped = panSearchEscapeHtml(text);
  for (const token of queryTokens) {
    const safe = panSearchEscapeRegExp(panSearchEscapeHtml(token));
    escaped = escaped.replace(new RegExp(safe, "gi"), (match) => `<mark>${match}</mark>`);
  }
  return escaped;
}

function panSearchSourceName(item) {
  const first = item.sources && item.sources[0];
  if (!first) return "未知来源";
  return item.sources.length > 1 ? `${first.file} 等 ${item.sources.length} 处` : `${first.file}:${first.line}`;
}

// Every index merge replaces the items array. Cache only the last query and
// immutable fields of individual entries, never a previous health verdict.
const searchFields = new WeakMap();
let lastLookup;
function searchFieldsFor(item) {
  let fields=searchFields.get(item);
  if (!fields) {
    const raw=[item.title,item.context,item.section,item.searchText].join(' ');
    fields={
      title:panSearchNormalize(item.title), text:panSearchNormalize(raw+' '+(item.url || '')),
      coreTitle:panSearchCoreNormalize(item.title), coreText:panSearchCoreNormalize(raw)
    };
    searchFields.set(item,fields);
  }
  return fields;
}
function panSearchItemSearchText(item) { return searchFieldsFor(item).text; }
function matchScore(fields,tokens,query,core) {
  if (query && fields.title.includes(query)) return 120;
  if (query && fields.text.includes(query)) return 110;
  if (core && fields.coreTitle.includes(core)) return 100;
  if (core && fields.coreText.includes(core)) return 90;
  return tokens.every(token=>fields.text.includes(token)) ? 80 : 0;
}
function lookupSearch(tokens) {
  const query=tokens.join(' '), items=panSearchData.items;
  if (lastLookup?.items===items && lastLookup.query===query) return lastLookup;
  const core=panSearchCoreNormalize(query);
  const matches=[], scores=new Map();
  if (tokens.length) for (const item of items) {
    const score=matchScore(searchFieldsFor(item),tokens,query,core);
    if (score) { matches.push(item); scores.set(item,score); }
  }
  return lastLookup={items,query,matches,scores};
}

function refreshPanSearchTotals() {
  window.LibraryLinks.registerIndex(panSearchData.items);
  panSearchData.totals = panSearchData.totals || {};
  panSearchData.totals.unique = panSearchData.totals.unique || {};
  panSearchData.totals.unique.total = panSearchData.items.length;
  panSearchData.totals.unique.quark = panSearchData.items.filter((item) => item.platform === "quark").length;
  panSearchData.totals.unique.baidu = panSearchData.items.filter((item) => item.platform === "baidu").length;
}

function isHiddenPanSearchItem(item) {
  return hiddenPanUrls.has(canonicalResourceUrl(item?.url));
}

function mergePanSearchItems(items) {
  const byUrl = new Map();
  for (const item of items) {
    if (!item?.url || isHiddenPanSearchItem(item)) continue;
    const key = canonicalResourceUrl(item.url);
    const previous = byUrl.get(key);
    if (!previous) {
      byUrl.set(key, item);
      continue;
    }
    // The API can still contain an earlier copy of an entry updated in GitHub.
    // Merge only the same URL; similarly named courses can be different resources.
    const newer = getSearchUpdateTime(item) >= getSearchUpdateTime(previous) ? item : previous;
    const older = newer === item ? previous : item;
    const merged = { ...older, ...newer };
    for (const field of ['title', 'section', 'context', 'sources', 'createdAt', 'updatedAt', 'addedAt']) {
      if (!merged[field]) merged[field] = older[field];
    }
    merged.searchText = [merged.title, merged.section, merged.context, merged.code, merged.platform, merged.url].filter(Boolean).join(' ');
    byUrl.set(key, merged);
  }
  return [...byUrl.values()];
}

async function loadLinkHealth() {
  if (!serverApiBase || linkHealthLoaded) return;
  linkHealthLoaded = true;
  try {
    const response = await fetch(`${serverApiBase}/api/link-health`, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return;
    const data = await response.json();
    hiddenPanUrls = new Set((Array.isArray(data.hiddenUrls) ? data.hiddenUrls : []).map(canonicalResourceUrl));
    searchHealthByUrl = new Map((Array.isArray(data.items) ? data.items : []).filter(item => item?.url).map(item => [canonicalResourceUrl(item.url), item]));
    panSearchData.items = mergePanSearchItems(panSearchData.items);
    serverPanLinks = mergePanSearchItems(serverPanLinks);
    refreshPanSearchTotals();
    renderSearchSuggestions();
    if (!state.query.trim() && state.category === "all" && !document.querySelector("#overview")) renderResources();
    if (state.query.trim()) renderPanSearchResults();
  } catch (_) {
    // Keep search usable when the health service is temporarily unavailable.
  }
}
async function loadServerPanLinks() {
  if (!serverApiBase) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`${serverApiBase}/api/pan-links`, {
      headers: { Accept: "application/json" }, signal: controller.signal
    });
    if (!response.ok) throw Error("pan-links");

    const data = await response.json();
    if (!Array.isArray(data.items)) throw Error("pan-links");
    const items = data.items.filter(item => item?.url).map((item) => {
      const platform = item.platform === "baidu" ? "baidu" : "quark";
      const title = item.title || "未命名资料";
      const section = item.section || "后台新增";
      const context = item.context || title;
      return {
        ...item, title, platform, section, context,
        code: item.code || "",
        sources: item.sources || [{ file: "server-admin", line: 1 }],
        searchText: item.searchText || [title, section, context, item.code || "", platform].filter(Boolean).join(" ")
      };
    });
    panSearchData.items = mergePanSearchItems([...panSearchData.items, ...items]);
    const currentByUrl = new Map(panSearchData.items.map(item => [canonicalResourceUrl(item.url), item]));
    serverPanLinks = mergePanSearchItems(items).map(item => currentByUrl.get(canonicalResourceUrl(item.url)) || item);
    if (!state.query.trim() && state.category === "all" && !document.querySelector("#overview")) renderResources();
    refreshPanSearchTotals();
    panLinkState = staticIndexFailed ? "offline" : deferredIndex && !window.PAN_SEARCH_DATA ? "loading" : "ready";
  } catch {
    serverSearchFailed = true;
    panLinkState = "offline";
  } finally {
    serverSearchFinished = true;
    clearTimeout(timeout);
    renderSearchSuggestions();
    if (state.query.trim()) renderPanSearchResults();
  }
}
async function copyPanSearchText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // Fall back to a temporary textarea.
  }

  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.left = "-9999px";
  document.body.append(input);
  input.select();
  const ok = document.execCommand("copy");
  input.remove();
  return ok;
}

function renderSectionLink(section) {
  const firstLink = section.items[0];
  if (!firstLink?.url) return "";

  const label = firstLink.source === "飞书" ? "进入目录" : `进入${firstLink.source}资料`;
  const className = firstLink.sourceClass ? ` ${firstLink.sourceClass}` : "";

  return `
    <a class="section-link${className}" href="${firstLink.url}" target="_blank" rel="noopener noreferrer">
      ${label}
    </a>
  `;
}

function renderCard(item) {
  const className = item.sourceClass ? ` ${item.sourceClass}` : "";
  return `
    <article class="resource-card">
      <div>
        <h3>${item.title}</h3>
        <p>${item.description}</p>
      </div>
      <div class="card-meta">
        <span class="tag">${item.source}</span>
        <a class="open-link${className}" href="${item.url}" target="_blank" rel="noopener noreferrer">${getActionLabel(item)}</a>
      </div>
      ${window.renderPersonalResourceActions?.(item) || ''}
    </article>
  `;
}

function getActionLabel(item) {
  if (item.source === "夸克" || item.source === "百度") return "打开网盘";
  if (item.source === "网站") return "访问网站";
  if (item.title.includes("留言")) return "反馈需求";
  if (item.title.includes("交流群")) return "加入群聊";
  if (item.title.includes("教程") || item.title.includes("使用指南")) return "查看教程";
  if (item.title.includes("总目录") || item.title.includes("合集") || item.title.includes("目录")) return "进入目录";
  if (item.source === "飞书") return "进入飞书";
  return "打开";
}

// Keep the actual input (including its selection and IME) in the same place in the DOM.
let searchMotion = [];
function setSearchLayout(compact) {
  const body = document.body;
  if (body.classList.contains('submitted-search') === compact) return;
  const hero = document.querySelector('.frontispiece');
  const search = hero?.querySelector('.hero-search');
  const move = !reading.resume && search?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const measure = () => {
    const h = hero.getBoundingClientRect(), s = search.getBoundingClientRect();
    return { height: h.height + 'px', box: { position: 'absolute', margin: '0px',
      top: (s.top - h.top) + 'px', left: (s.left - h.left) + 'px', width: s.width + 'px' } };
  };
  const from = move && measure();
  searchMotion.forEach(animation => animation.cancel());
  searchMotion = [];
  body.classList.toggle('submitted-search', compact);
  if (!move) return;
  const to = measure();
  const timing = { duration: 350, easing: 'cubic-bezier(.22,.73,.24,1)' };
  const frame = height => ({ height, minHeight: '0px' });
  searchMotion.push(
    hero.animate([frame(from.height), frame(to.height)], timing),
    search.animate([from.box, to.box], timing)
  );
  const reveal = compact ? '#panSearchResults,.search-return' :
    '.frontispiece h1,.window-quote,.focus-note,.view-picker,#searchDiscovery';
  document.querySelectorAll(reveal).forEach(node => {
    searchMotion.push(node.animate([{opacity:0},{opacity:1}],
      {duration:200, delay:compact ? 70 : 150, fill:'backwards'}));
  });
}

function returnFromSearch() {
  const input = document.querySelector('#searchInput');
  state.query = input.value = '';
  resourceSearchExperience.course = resourceSearchExperience.platform = 'all';
  hideSearchSuggestBox();
  renderResources();
  renderPanSearchResults();
  refreshSearchDiscovery();
  input.dataset.restoringFocus='true';
  input.focus({preventScroll:true});
  delete input.dataset.restoringFocus;
  document.querySelector('#top')?.scrollIntoView({block:'start', behavior:'instant'});
}

function applySearchTerm(term) {
  reading.key = "";
  reading.resume = null;
  if (term.trim()) {
    startStudySearch();
    document.dispatchEvent(new CustomEvent('study:submitted', {detail:term.trim()}));
  }
  const input = document.querySelector("#searchInput");
  resourceSearchExperience.limit = 40;
  state.query = term;
  input.value = term;
  renderResources();
  renderPanSearchResults();
  if (!term.trim()) refreshSearchDiscovery();
  hideSearchSuggestBox();
  scheduleSearchTracking(term);
  trackBaiduEvent("site_search", "hot_keyword", term);
  setSearchLayout(Boolean(panSearchTokens(term).length));
  document.querySelector("#top")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
}

const SEARCH_WELCOME_SEEN_KEY = "study-resource-search-welcome-seen-v1";

function hasSeenSearchWelcome() {
  try {
    return window.localStorage.getItem(SEARCH_WELCOME_SEEN_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function markSearchWelcomeSeen() {
  try {
    window.localStorage.setItem(SEARCH_WELCOME_SEEN_KEY, "1");
  } catch (_) {
    // Keep the page usable if browser storage is unavailable.
  }
}

function closeSearchWelcomeModal() {
  document.querySelector("#searchWelcomeModal")?.classList.add("is-hidden");
  markSearchWelcomeSeen();
}

function openSearchWelcomeModal() {
  const modal = document.querySelector("#searchWelcomeModal");
  const input = document.querySelector("#welcomeSearchInput");
  if (!modal) return;
  modal.classList.remove("is-hidden");
  window.setTimeout(() => input?.focus(), 0);
}

function submitWelcomeSearch() {
  const modalInput = document.querySelector("#welcomeSearchInput");
  const mainInput = document.querySelector("#searchInput");
  const query = modalInput?.value.trim() || "";

  if (!query) {
    modalInput?.focus();
    return;
  }

  mainInput.value = query;
  state.query = query;
  renderResources();
  renderPanSearchResults();
  trackBaiduEvent("site_search", "welcome_keyword", query);
  closeSearchWelcomeModal();
  document.querySelector(".hero-search")?.scrollIntoView({ behavior: "smooth", block: "center" });
  mainInput.focus();
}

function bindSearchWelcomeModal() {
  const modal = document.querySelector("#searchWelcomeModal");
  if (!modal) return;

  const modalInput = document.querySelector("#welcomeSearchInput");
  document.querySelector("#welcomeSearchSubmit")?.addEventListener("click", submitWelcomeSearch);
  document.querySelector("#welcomeSearchSkip")?.addEventListener("click", closeSearchWelcomeModal);
  document.querySelector(".search-welcome-close")?.addEventListener("click", closeSearchWelcomeModal);
  modalInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitWelcomeSearch();
    }
  });
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeSearchWelcomeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSearchWelcomeModal();
  });

}

function renderSearchSuggestions() {
  refreshSearchDiscovery();
  const datalist = document.querySelector("#searchSuggestions");
  if (!datalist) return;

  const suggestions = new Set();
  hotSearchTerms.forEach((term) => suggestions.add(term));
  resources.forEach((section) => {
    suggestions.add(section.title);
    section.items.forEach((item) => suggestions.add(item.title));
  });
  panSearchData.items.slice(0, 260).forEach((item) => {
    if (item.title && item.title.length <= 42) suggestions.add(item.title);
  });

  datalist.innerHTML = Array.from(suggestions)
    .filter(Boolean)
    .slice(0, 160)
    .map((value) => `<option value="${panSearchEscapeHtml(value)}"></option>`)
    .join("");
}

function getSearchSuggestionItems(query) {
  const normalizedQuery = panSearchNormalize(query);
  const seen = new Set();
  const suggestions = [];

  function push(value, type) {
    const text = String(value || "").trim();
    const key = panSearchNormalize(text);
    if (!text || seen.has(key)) return;
    if (normalizedQuery && !key.includes(normalizedQuery)) return;
    seen.add(key);
    suggestions.push({ text, type });
  }

  hotSearchTerms.forEach((term) => push(term, "热门"));
  resources.forEach((section) => {
    push(section.title, "分类");
    section.items.forEach((item) => push(item.title, "入口"));
  });
  for (const item of panSearchData.items) {
    if (suggestions.length>=8) break;
    push(item.title, item.platform === "baidu" ? "百度" : "夸克");
  }

  return suggestions.slice(0, 8);
}

function ensureSearchSuggestBox() {
  let box = document.querySelector("#searchSuggestBox");
  if (box) return box;

  box = document.createElement("div");
  box.id = "searchSuggestBox";
  box.className = "search-suggest-box";
  box.hidden = true;
  document.body.append(box);
  return box;
}

function hideSearchSuggestBox() {
  document.querySelector("#searchDiscovery")?.classList.add("is-dismissed");
  const box = document.querySelector("#searchSuggestBox");
  if (!box) return;
  box.hidden = true;
  box.innerHTML = "";
}

const updateTimes=new WeakMap();
function getSearchUpdateTime(item) {
  if (updateTimes.has(item)) return updateTimes.get(item);
  const values = [item.updatedAt, item.createdAt, item.addedAt]
    .map(value => typeof value === 'number' ? value : Date.parse(value || ''))
    .filter(value => Number.isFinite(value) && value > 0);
  const time=values.length ? Math.max(...values) : 0;
  updateTimes.set(item,time);
  return time;
}

function getSearchAvailability(item) {
  const health = searchHealthByUrl.get(canonicalResourceUrl(item.url));
  if (isHiddenPanSearchItem(item) || health?.status === 'hidden') return -2;
  if (getLinkCareStatus(item) === 'pending' || health?.status === 'suspected') return -1;
  // Historical Quark checks only fetched the HTML app shell, which does not
  // prove that its files still exist. Do not treat those records as verified.
  if (health?.status === 'healthy' && item.platform !== 'quark') return 2;
  if (getLinkCareStatus(item) === 'recovered') return 1;
  return 0;
}

function renderSearchAvailability(item) {
  const status = getSearchAvailability(item);
  if (status === 2) {
    const checked = searchHealthByUrl.get(canonicalResourceUrl(item.url))?.lastHealthyAt;
    return '<span class="search-verified" title="' + panSearchEscapeHtml('公开分享页检测可访问' + (checked ? ' · ' + formatSiteNoticeTime(checked) : '')) + '">✓ 已验证</span>';
  }
  if (status === -1 && getLinkCareStatus(item) !== 'pending') return '<span class="link-care-status is-pending">待复核</span>';
  return '';
}

function buildSearchDiscovery(query) {
  const tokens = panSearchTokens(query), escape = panSearchEscapeHtml;
  const matched = tokens.length ? lookupSearch(tokens).matches : panSearchData.items;
  if (!tokens.length) return '<div class="search-idle"><div class="search-idle-terms"><span>热门</span><button type="button" data-exam-answer>省考答案</button>' + ['国考面试','省考','申论','行测'].map(term=>'<button type="button" data-suggest="'+escape(term)+'">'+escape(term)+'</button>').join('') + '</div><div class="search-idle-meta"><span>'+matched.length.toLocaleString('zh-CN')+' 个网盘链接</span>'+'</div></div>';
  const categories = new Map();
  matched.forEach(item=>{const name=item.section||'';if(!name||/批量|后台|未分类|server|admin/i.test(name))return;categories.set(name,(categories.get(name)||0)+1);});
  const suggestions=getSearchSuggestionItems(query).slice(0,4);
  const recent=matched.filter(item=>getSearchUpdateTime(item)>0&&getSearchAvailability(item)>=0).sort((a,b)=>getSearchUpdateTime(b)-getSearchUpdateTime(a)).slice(0,2);
  const button=(text,meta)=>'<button type="button" class="search-suggest-item" data-suggest="'+escape(text)+'"><span aria-hidden="true">↗</span><strong>'+escape(text)+'</strong><span>'+escape(meta)+'</span></button>';
  return '<div class="search-discovery-summary" role="status"><strong>'+(!matched.length && panLinkState === 'loading' ? '正在加载最近更新的资料…' : '匹配 '+matched.length+' 条资源')+'</strong><button type="button" class="search-view-all" data-suggest="'+escape(query)+'">查看结果 →</button></div><div class="search-discovery-columns"><section><h3>相关搜索</h3>'+(suggestions.length?suggestions.map(item=>button(item.text,item.type==='热门'?'关键词':item.type)).join(''):'<p>试试更简短的关键词</p>')+'</section>'+(categories.size?'<section><h3>按分类找</h3><div class="search-category-matches">'+[...categories].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name,count])=>'<button type="button" data-discovery-course="'+escape(name)+'" data-discovery-query="'+escape(query)+'"><span>'+escape(name)+'</span><b>'+count+'</b></button>').join('')+'</div></section>':'')+(recent.length?'<section class="discovery-recent"><h3>近期更新</h3>'+recent.map(item=>button(item.title,new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric'}).format(getSearchUpdateTime(item))+' 更新')).join('')+'</section>':'')+'</div>';
}

function refreshSearchDiscovery() {
  const panel = document.querySelector('#searchDiscovery');
  if (panel) { const query = document.querySelector('#searchInput')?.value || ''; panel.classList.toggle('is-searching', Boolean(query.trim())); panel.innerHTML = buildSearchDiscovery(query); }
  const focused = document.activeElement;
  if (focused?.id === 'welcomeSearchInput') showSearchSuggestBox(focused);
}

function showSearchSuggestBox(input) {
  if (!input) return;
  if (input.id === 'searchInput') { hideSearchSuggestBox(); refreshSearchDiscovery(); document.querySelector('#searchDiscovery')?.classList.remove('is-dismissed'); return; }
  const box = ensureSearchSuggestBox();
  const rect = input.getBoundingClientRect();
  box.style.left = Math.max(12, rect.left) + 'px';
  box.style.top = (rect.bottom + 8) + 'px';
  box.style.width = Math.min(rect.width, window.innerWidth - 24) + 'px';
  box.innerHTML = buildSearchDiscovery(input.value);
  box.hidden = false;
}

function bindSearchSuggestBox() {
  const inputs = [document.querySelector("#searchInput"), document.querySelector("#welcomeSearchInput")].filter(Boolean);

  inputs.forEach((input) => {
    input.addEventListener("input", (event) => { if (!event.isComposing) showSearchSuggestBox(input); });
    input.addEventListener('compositionend', () => { showSearchSuggestBox(input); if (input.id === 'searchInput') { state.query = input.value; renderResources(); renderPanSearchResults(); scheduleSearchTracking(state.query); } });
    input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Escape') { hideSearchSuggestBox(); return; }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        document.querySelector(input.id === 'searchInput' ? '#searchDiscovery button' : '#searchSuggestBox button')?.focus();
      }
      if (event.key === 'Enter' && input.id === 'searchInput') { event.preventDefault(); hideSearchSuggestBox(); applySearchTerm(input.value); }
    });
    input.addEventListener("focus", () => showSearchSuggestBox(input));
    input.addEventListener("blur", () => {
      window.clearTimeout(searchSuggestHideTimer);
      searchSuggestHideTimer = window.setTimeout(() => { if (!document.activeElement?.closest('#searchSuggestBox, #searchDiscovery')) hideSearchSuggestBox(); }, 160);
    });
  });

  document.addEventListener('keydown', event => {
    const current = event.target.closest?.('#searchDiscovery button, #searchSuggestBox button');
    if (!current || !['ArrowDown','ArrowUp','Escape'].includes(event.key)) return;
    event.preventDefault();
    const panel = current.closest('#searchDiscovery, #searchSuggestBox');
    const buttons = [...panel.querySelectorAll('button')];
    const index = buttons.indexOf(current);
    if (event.key === 'Escape' || (event.key === 'ArrowUp' && index === 0)) {
      document.querySelector(panel.id === 'searchDiscovery' ? '#searchInput' : '#welcomeSearchInput')?.focus();
      if (event.key === 'Escape') hideSearchSuggestBox();
    } else buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  });
  document.addEventListener("click", (event) => {
    const category = event.target.closest('[data-discovery-course]');
    if (category) {
      const course = category.dataset.discoveryCourse;
      const query = category.dataset.discoveryQuery.trim() || course;
      resourceSearchExperience.course = course;
      resourceSearchExperience.platform = 'all';
      applySearchTerm(query); closeSearchWelcomeModal(); hideSearchSuggestBox(); return;
    }
    const button = event.target.closest("[data-suggest]");
    if (!button) {
      if (!event.target.closest("#searchSuggestBox, #searchDiscovery") && !event.target.closest("#searchInput") && !event.target.closest("#welcomeSearchInput")) {
        hideSearchSuggestBox();
      }
      return;
    }

    const term = button.dataset.suggest || "";
    const welcomeModal = document.querySelector("#searchWelcomeModal");
    const welcomeVisible = welcomeModal && !welcomeModal.classList.contains("is-hidden");
    const welcomeInput = document.querySelector("#welcomeSearchInput");
    if (welcomeVisible && welcomeInput) welcomeInput.value = term;

    applySearchTerm(term);
    closeSearchWelcomeModal();
    hideSearchSuggestBox();
  });

  window.addEventListener("resize", hideSearchSuggestBox);
  window.addEventListener("scroll", hideSearchSuggestBox, true);
}
function bindEvents() {
  document.querySelector('.search-return')?.addEventListener('click', returnFromSearch);
  // A dialog, a menu or the IME always gets first refusal on Escape.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !document.body.classList.contains('submitted-search') ||
        event.isComposing || event.defaultPrevented || event.target.closest('select,textarea,[contenteditable]') ||
        document.querySelector('dialog[open],[aria-modal=true]:not(.is-hidden):not([hidden]):not(dialog),.more-nav[open],.search-more-actions[open],.updates[open]')) return;
    if (event.target.closest('#searchDiscovery,.reading-strip') || document.querySelector('#recentSearchPanel:not([hidden])')) return;
    event.preventDefault();
    returnFromSearch();
  }, true);
  document.querySelector("#sectionNav")?.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    const sectionId = link.dataset.menuSection || link.getAttribute("href").slice(1);
    const isHome = sectionId === "top";
    const isKnownSection = resources.some((section) => section.id === sectionId);
    if (!isHome && !isKnownSection) return;

    event.preventDefault();
    state.query = "";
    document.querySelector("#searchInput").value = "";
    state.category = isHome ? "all" : sectionId;
    renderFilters();
    renderResources();
    resourceSearchExperience.course = "all";
    resourceSearchExperience.platform = "all";
    renderPanSearchResults();
    refreshSearchDiscovery();

    document.querySelectorAll("#sectionNav .nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
    hideSearchSuggestBox();
    window.history.replaceState(null, "", isHome ? "#top" : `#${sectionId}`);
    window.requestAnimationFrame(() => {
      document.querySelector(isHome ? "#top" : `#${sectionId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  document.querySelector("#searchInput").addEventListener("input", (event) => {
    state.query = event.target.value;
    resourceSearchExperience.limit = 40;
    if (event.isComposing) return;
    renderResources();
    renderPanSearchResults();
    scheduleSearchTracking(state.query);
  });

  document.querySelector("#heroSearchButton")?.addEventListener("click", () => {
    const input = document.querySelector("#searchInput");
    if (!input.value.trim()) {
      input.focus();
      return;
    }
    applySearchTerm(input.value);
  });

  document.querySelector("#categoryFilters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;

    if (!state.query.trim() && button.dataset.filter !== "all") {
      openSectionModal(button.dataset.filter);
      trackBaiduEvent("category_filter", "modal", button.textContent.trim());
      return;
    }

    state.category = button.dataset.filter;
    renderFilters();
    renderResources();
    trackBaiduEvent("category_filter", "click", button.textContent.trim());
  });

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hot-search]");
    if (!button) return;
    applySearchTerm(button.dataset.hotSearch);
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-today-modal]");
    if (!button) return;
    openTodayUpdateModal();
  });


  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-today-search]");
    if (!button) return;
    const term = button.dataset.todaySearch || "";
    if (!term) return;
    applySearchTerm(term);
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-overview-filter]");
    if (!button) return;
    window.location.href = "category.html?id=" + encodeURIComponent(button.dataset.overviewFilter);
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-section-modal-close]")) {
      closeSectionModal();
      return;
    }

    if (event.target.id === "sectionModal") closeSectionModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSectionModal();
  });

  document.addEventListener("click", trackResourceClick);
}

renderFilters();
renderHotSearches();
renderQuickLinks();
function scheduleNonCriticalTask(task, delay = 0) {
  const run = () => window.setTimeout(() => {
    const invoke = () => { try { task(); } catch (_) {} };
    if ("requestIdleCallback" in window) window.requestIdleCallback(invoke, { timeout: 1800 }); else invoke();
  }, delay);
  if (document.readyState === "complete") run(); else window.addEventListener("load", run, { once: true });
}
function initAmbientBackgroundVideo() {
  const video = document.querySelector("#ambientBackgroundVideo");
  const canvas = document.querySelector("#ambientBackgroundCanvas");
  if (!video || !canvas) return;

  const isTouchDevice = window.matchMedia("(hover: none), (pointer: coarse)").matches
    || navigator.maxTouchPoints > 0;
  const disableForPreference = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    || window.matchMedia("(prefers-reduced-data: reduce)").matches;
  if (disableForPreference) {
    video.remove();
    canvas.remove();
    return;
  }

  // Touch browsers should never initialise a native video or Canvas decoder.
  // The compact animated WebP is loaded only by the background element's CSS.
  if (isTouchDevice) {
    video.remove();
    canvas.remove();
    document.body.classList.add("has-animated-background");
    return;
  }

  const source = video.querySelector("source[data-src]");
  const context = canvas.getContext("2d", { alpha: true });
  if (!source || !context) return;

  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const constrainedNetwork = connection?.saveData || /(^|-)2g/.test(connection?.effectiveType || "");
  if (constrainedNetwork) {
    video.remove();
    canvas.remove();
    return;
  }
  video.muted = true;
  video.defaultMuted = true;
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  let videoSourceLoaded = false;
  const loadVideoSource = () => {
    if (videoSourceLoaded) return;
    videoSourceLoaded = true;
    source.src = source.dataset.src;
    video.load();
  };

  let frameId = 0;
  let lastFrameAt = 0;
  let hasPaintedFrame = false;
  let startButton = null;
  const resizeCanvas = () => {
    const density = Math.min(window.devicePixelRatio || 1, 1.35);
    canvas.width = Math.max(1, Math.round(window.innerWidth * density));
    canvas.height = Math.max(1, Math.round(window.innerHeight * density));
  };

  const paintFrame = (now) => {
    if (now - lastFrameAt >= 83 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
      const canvasRatio = canvas.width / canvas.height;
      const videoRatio = video.videoWidth / video.videoHeight;
      let sourceX = 0;
      let sourceY = 0;
      let sourceWidth = video.videoWidth;
      let sourceHeight = video.videoHeight;

      if (videoRatio > canvasRatio) {
        sourceWidth = Math.round(video.videoHeight * canvasRatio);
        sourceX = Math.round((video.videoWidth - sourceWidth) / 2);
      } else {
        sourceHeight = Math.round(video.videoWidth / canvasRatio);
        sourceY = Math.round((video.videoHeight - sourceHeight) / 2);
      }

      context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
      if (!hasPaintedFrame) {
        hasPaintedFrame = true;
        document.body.classList.remove("has-animated-background");
        document.body.classList.add("has-ambient-video");
        hideStartButton();
      }
      lastFrameAt = now;
    }
    frameId = window.requestAnimationFrame(paintFrame);
  };

  const hideStartButton = () => {
    startButton?.remove();
    startButton = null;
  };

  const activateVideo = () => {
    if (!videoSourceLoaded) return;
    resizeCanvas();
    video.play()
      .then(() => {
        if (!frameId) frameId = window.requestAnimationFrame(paintFrame);
      })
      .catch(() => {
        document.body.classList.remove("has-ambient-video");
        showStartButton();
      });
  };

  const showStartButton = () => {
    if (startButton || document.body.classList.contains("has-ambient-video")) return;
    startButton = document.createElement("button");
    startButton.type = "button";
    startButton.className = "ambient-video-toggle";
    startButton.innerHTML = '<span aria-hidden="true">▶</span> 开启动态背景';
    startButton.addEventListener("click", activateVideo);
    document.body.append(startButton);
    document.body.classList.add("ambient-video-needs-start");
  };

  window.addEventListener("resize", resizeCanvas, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      video.pause();
      return;
    }
    activateVideo();
  });
  video.addEventListener("error", () => {
    window.cancelAnimationFrame(frameId);
    document.body.classList.remove("has-ambient-video");
  }, { once: true });
  video.addEventListener("canplay", activateVideo, { once: true });
  // The 22 MB desktop clip is decorative. Do not compete with the first page
  // render; begin it only after a visible, idle page has had time to settle.
  scheduleNonCriticalTask(() => {
    if (!document.hidden) loadVideoSource();
  }, 4000);
}
initAmbientBackgroundVideo();
panSearchData.items = mergePanSearchItems(panSearchData.items);
refreshPanSearchTotals();
renderFeaturedResources();
renderResources();
bindEvents();
bindSearchWelcomeModal();
bindSearchSuggestBox();
scheduleNonCriticalTask(loadLinkHealth, 350);
if (deferredIndex) {
  const searchInput = document.querySelector('#searchInput');
  for (const event of ['focus', 'input']) searchInput?.addEventListener(event, startStudySearch, true);
  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-favorites],[data-open-recent],#welcomeSearchSubmit,#heroSearchButton')) startStudySearch();
  }, true);
} else loadServerPanLinks();
// 2026-08-13: live hero clock.
(() => {
  const clocks = [...document.querySelectorAll("#siteLiveClock, #macTitleClock")];
  if (!clocks.length) return;
  const formatter = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const hourHand = document.querySelector(".ios-clock-hour");
  const minuteHand = document.querySelector(".ios-clock-minute");
  const renderClock = () => {
    const now = new Date();
    clocks.forEach((clock) => {
      clock.dateTime = now.toISOString();
      clock.textContent = formatter.format(now);
    });
    if (hourHand && minuteHand) {
      const hours = now.getHours() % 12;
      const minutes = now.getMinutes();
      const seconds = now.getSeconds();
      hourHand.style.transform = `rotate(${hours * 30 + minutes * 0.5}deg)`;
      minuteHand.style.transform = `rotate(${minutes * 6 + seconds * 0.1}deg)`;
    }
  };
  renderClock();
  window.setInterval(renderClock, 1000);
})();

// Spotlight-style keyboard shortcut for the main resource search.
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    const target = document.querySelector('.compact-nav .reading-strip input') || document.querySelector('#searchInput');
    target?.focus();target?.select();
  }
});

// 2026-08-13: searchable library controls, genuine popularity and link-care status.
const resourceSearchExperience = {
  platform: "all",
  course: "all",
  sort: "available",
  limit: 40,
  insightsLoaded: false,
  ranking: [],
  clicksByUrl: new Map(),
  linkCareByUrl: new Map(),
  brokenSummary: { pending: 0, recovered: 0 }
};

function canonicalResourceUrl(value) {
  if (normalizedUrls.has(value)) return normalizedUrls.get(value);
  try {
    const url = new URL(String(value || ""), window.location.href);
    url.hash = "";
    const normalized = url.href.replace(/\/$/, "");
    normalizedUrls.set(value,normalized);
    return normalized;
  } catch (_) {
    return String(value || "").trim().replace(/\/$/, "");
  }
}

async function loadPublicResourceInsights() {
  if (!serverApiBase || resourceSearchExperience.insightsLoaded) return;
  resourceSearchExperience.insightsLoaded = true;
  try {
    const response = await fetch(`${serverApiBase}/api/public-insights`, { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const data = await response.json();
    resourceSearchExperience.ranking = Array.isArray(data.ranking) ? data.ranking : [];
    resourceSearchExperience.clicksByUrl = new Map(resourceSearchExperience.ranking
      .filter((item) => item?.url)
      .map((item) => [canonicalResourceUrl(item.url), Number(item.count || 0)]));
    resourceSearchExperience.linkCareByUrl = new Map();
    (Array.isArray(data.linkCare) ? data.linkCare : []).forEach((item) => {
      const status = item?.status === "recovered" ? "recovered" : "pending";
      const target = status === "recovered" ? item.replacementUrl : item.url;
      if (!target) return;
      const key = canonicalResourceUrl(target);
      const previous = resourceSearchExperience.linkCareByUrl.get(key);
      if (!previous || status === "pending") resourceSearchExperience.linkCareByUrl.set(key, status);
    });
    resourceSearchExperience.brokenSummary = {
      pending: Number(data?.brokenSummary?.pending || 0),
      recovered: Number(data?.brokenSummary?.recovered || 0)
    };
    refreshSearchDiscovery();
    if (state.query.trim()) renderPanSearchResults();
  } catch (_) {
    // Search remains fully usable if public metrics are temporarily unavailable.
  }
}

function getSearchCourseOptions(items) {
  return [...new Set(items.map((item) => String(item.section || "未分类").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function getItemClickCount(item) {
  return Number(resourceSearchExperience.clicksByUrl.get(canonicalResourceUrl(item?.url)) || 0);
}

function getLinkCareStatus(item) {
  return resourceSearchExperience.linkCareByUrl.get(canonicalResourceUrl(item?.url)) || "";
}

function renderLinkCareStatus(item) {
  const status = getLinkCareStatus(item);
  if (status === "pending") return '<span class="link-care-status is-pending" title="收到失效反馈，等待核实或补充链接">待核实 / 补链</span>';
  if (status === "recovered") return '<span class="link-care-status is-recovered" title="曾收到失效反馈，维护者已补充链接；不代表文件完整性保证">已恢复</span>';
  return '';
}

function getSmartSearchSuggestions(queryTokens) {
  const normalizedQuery = panSearchNormalize(queryTokens.join(" "));
  const candidates = [];
  const push = (term) => {
    const value = String(term || "").trim();
    if (value.length < 2 || candidates.includes(value)) return;
    candidates.push(value);
  };

  hotSearchTerms.forEach((term) => {
    const normalized = panSearchNormalize(term);
    if (normalized.includes(normalizedQuery) || normalizedQuery.includes(normalized)) push(term);
  });
  panSearchData.items.forEach((item) => {
    const title = String(item?.title || "").trim();
    const normalized = panSearchNormalize(title);
    if (queryTokens.some((token) => normalized.includes(token) || token.includes(normalized.slice(0, Math.min(4, normalized.length))))) push(title);
  });
  hotSearchTerms.forEach(push);
  return candidates.slice(0, 5);
}

// A filter miss should lead straight to existing links, never to a request form.
function countTitles(items) {
  return new Set(items.map(titleGroupKey)).size;
}
function matchingCourse(item, course) {
  return course === 'all' || String(item.section || '未分类').trim() === course;
}
function renderFilterRecovery(allMatched, sourceMatched) {
  const {platform, course} = resourceSearchExperience;
  const names = {baidu:'百度网盘', quark:'夸克网盘'};
  const other = platform === 'quark' ? 'baidu' : 'quark';
  const alternatives = platform === 'all' ? [] :
    allMatched.filter(item=>item.platform === other && matchingCourse(item,course));
  const total = countTitles(allMatched);
  const button = (label, nextPlatform, nextCourse) =>
    `<button type="button" data-recover-platform="${nextPlatform}" data-recover-course="${panSearchEscapeHtml(nextCourse)}">${label} →</button>`;
  let title='当前筛选条件下没有匹配的资料';
  const actions=[];
  if (alternatives.length) {
    title = course === 'all' ? `${names[platform]}暂无匹配资料` : `${names[platform]}暂无该类型的资料`;
    actions.push(button(`查看${names[other]}的 ${countTitles(alternatives)} 条资料`,other,course));
  }
  if (course !== 'all' && sourceMatched.length) {
    actions.push(button(`不限课程类型，查看 ${countTitles(sourceMatched)} 条`,platform,'all'));
  }
  if (!actions.length || (course!=='all' && platform!=='all')) {
    actions.push(button(`清除筛选，查看全部 ${total} 条`,'all','all'));
  }
  return `<section class="search-recovery" role="status">
    <h3>${title}</h3><p>“${panSearchEscapeHtml(state.query.trim())}”共找到 ${total} 条资料，换个筛选就能看。</p>
    <div>${actions.join('')}</div>
  </section>`;
}

function renderSmartSearchEmpty(queryTokens) {
  if(panLinkState==='offline') return `<section class="search-recovery" role="status">
    <h3>资料目录还没加载完整</h3><p>暂时无法确认是否有匹配的资料，重试会保留你的关键词。</p>
    <div><button type="button" data-retry-search>重新加载资料</button></div>
  </section>`;
  const suggestions = getSmartSearchSuggestions(queryTokens);
  return `
    <section class="search-smart-empty">
      
      <h3>暂时没有找到完全匹配的资料</h3>
      <p>可以试试老师简称、课程模块或下面这些相关入口。</p>
      <div class="smart-suggestion-list">
        ${suggestions.map((term) => `<button type="button" data-smart-search="${panSearchEscapeHtml(term)}">${panSearchEscapeHtml(term)}</button>`).join("")}
      </div>
      <button type="button" class="resource-request-empty" data-resource-request>登记想找的资料</button>
    </section>
  `;
}

function renderPopularityBoard() {
  const ranking = resourceSearchExperience.ranking.slice(0, 5);
  if (!resourceSearchExperience.insightsLoaded || !ranking.length) {
    return '<section class="popularity-board is-empty"><span>热度排行</span><p>真实点击数据正在积累，稍后会在这里显示。</p></section>';
  }
  return `
    <section class="popularity-board" aria-label="资源点击热度排行">
      <div class="popularity-heading"><span>真实点击热度</span><small>按用户实际点击累计</small></div>
      <ol>
        ${ranking.map((item, index) => `
          <li>
            <span class="popularity-rank">${index + 1}</span>
            <a class="open-link" href="${panSearchEscapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" title="${panSearchEscapeHtml(item.label || "资料入口")}">${panSearchEscapeHtml(item.label || "资料入口")}</a>
            <b>${Number(item.count || 0)} 次</b>
          </li>
        `).join("")}
      </ol>
    </section>
  `;
}

function renderLinkCareSummary() {
  const summary = resourceSearchExperience.brokenSummary;
  if (!resourceSearchExperience.insightsLoaded) return '';
  return `<div class="link-care-summary"><span>链接维护</span><b>待补链 ${summary.pending}</b><i>已恢复 ${summary.recovered}</i></div>`;
}

function renderSearchControls(items) {
  const courses = getSearchCourseOptions(items);
  const settings = resourceSearchExperience;
  if (settings.course !== 'all' && !courses.includes(settings.course) && panLinkState==='ready') settings.course='all';
  if (settings.course !== 'all' && !courses.includes(settings.course)) courses.push(settings.course);
  const chip = (kind, value, label) => {
    const active = settings[kind] === value;
    return `<button type="button" aria-pressed="${active}" class="search-filter-chip${active ? " is-active" : ""}" data-search-${kind}="${value}">${label}</button>`;
  };
  const sorts = [['available','默认'],['relevance','相关'],['hot','热度'],['latest','最新']];
  const badges = [];
  if (settings.course !== 'all') badges.push(`<button type="button" data-remove-filter="course" aria-label="取消课程筛选">${panSearchEscapeHtml(settings.course)} ×</button>`);
  if (settings.sort !== 'available') badges.push(`<button type="button" data-remove-filter="sort" aria-label="恢复默认排序">按${sorts.find(([key])=>key===settings.sort)?.[1] || '默认'}排序 ×</button>`);
  return `<div class="search-control-bar" role="group" aria-label="搜索结果筛选">
      <div class="search-filter-group"><span>来源</span>${chip('platform','all','全部')}${chip('platform','baidu','百度')}${chip('platform','quark','夸克')}</div>
      <label class="search-course-filter"><span>课程类型</span><select data-search-course><option value="all">全部课程</option>${courses.map((course) => `<option value="${panSearchEscapeHtml(course)}"${settings.course===course?' selected':''}>${panSearchEscapeHtml(course)}</option>`).join('')}</select></label>
      <div class="search-sort-group"><span>排序</span>${sorts.map(([value,label])=>chip('sort',value,label)).join('')}</div>
      <button type="button" class="search-tune" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3m4 0h9M4 17h9m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z"/></svg>筛选与排序</button>
      ${badges.length?`<div class="search-applied">${badges.join('')}</div>`:''}
    </div>`;
}

function sortSearchItems(items, queryTokens) {
  const {sort}=resourceSearchExperience;
  const {scores}=lookupSearch(queryTokens);
  return items.map((item,index)=>({
    item,index,availability:getSearchAvailability(item),relevance:scores.get(item)||0,
    latest:getSearchUpdateTime(item),clicks:sort==='hot'?getItemClickCount(item):0
  })).sort((a,b)=>{
    const needsRepair=Number(a.availability<0)-Number(b.availability<0);
    if (needsRepair) return needsRepair;
    const availability=b.availability-a.availability, relevance=b.relevance-a.relevance;
    const latest=b.latest-a.latest;
    if (sort==='hot') return b.clicks-a.clicks || relevance || a.index-b.index;
    if (sort==='latest') return latest || relevance || a.index-b.index;
    if (sort==='relevance') return relevance || availability || latest || a.index-b.index;
    // New releases come first. Prefer a checked entry only when dates tie.
    return latest || availability || relevance || a.index-b.index;
  }).map(entry=>entry.item);
}

// Keep a reader's place within one history entry. A fresh visit still starts
// on the illustrated home page. No queries are added to the URL or localStorage.
const reading = {
  key:'', order:[], grace:0, resume:null
};
function searchStamp() {
  const {platform,course,sort} = resourceSearchExperience;
  return JSON.stringify([state.query,platform,course,sort]);
}
function readingPoint(container) {
  const top = document.querySelector('.masthead').getBoundingClientRect().bottom;
  for (const row of container.querySelectorAll('.pan-result-list > article')) {
    const rect = row.getBoundingClientRect();
    if (rect.top > innerHeight) break;
    if (rect.bottom > top) return {id:row.dataset.readingId, top:rect.top};
  }
  return null;
}
function openAlternates(container) {
  return Array.from(container.querySelectorAll('.same-title-links[open]'),d=>d.previousElementSibling.dataset.readingId);
}
function moveToPoint(container, point, fallback) {
  const row = point && Array.from(container.querySelectorAll('.pan-result-list > article')).find(r=>r.dataset.readingId===point.id);
  const top = row ? scrollY + row.getBoundingClientRect().top - point.top : fallback;
  if (Number.isFinite(top) && Math.abs(top-scrollY)>1) scrollTo({top,behavior:'instant'});
}
function ensureReadingEntry() {
  if (history.state?.deskSearch) return;
  const id = crypto.randomUUID?.() || String(Date.now())+'-'+Math.random();
  try { history.replaceState({...history.state,deskSearch:id},''); } catch {}
}
function rememberSearch() {
  if (reading.resume) return;
  const query = state.query.trim();
  const container = document.querySelector('#panSearchResults');
  try {
    const id = history.state?.deskSearch;
    if (!id) return;
    if (!query || container.hidden || query.length>200 || /https?:|密码|口令|提取码|token|pwd=|password/i.test(query)) {
      if (id) sessionStorage.removeItem('search:'+id);
      return;
    }
    const {platform,course,sort,limit} = resourceSearchExperience;
    sessionStorage.setItem('search:'+id,JSON.stringify({
      query,platform,course,sort,limit,point:readingPoint(container),y:scrollY,
      compact:document.body.classList.contains('submitted-search'),
      order:reading.order.map(window.studyDesk.idFor),expanded:openAlternates(container)
    }));
  } catch { /* Private browsing without session storage. */ }
}
function resumeSearch() {
  const id=history.state?.deskSearch;
  let saved;
  try { if(id) saved=JSON.parse(sessionStorage.getItem('search:'+id)); } catch {}
  if (!saved?.query || typeof saved.query!=='string' || !Array.isArray(saved.order)) return false;
  if ('scrollRestoration' in history) history.scrollRestoration='manual';
  const {platform,course,sort,limit}=saved;
  Object.assign(resourceSearchExperience,{platform,course,sort,limit});
  reading.resume=saved;
  state.category='all';
  state.query=document.querySelector('#searchInput').value=saved.query;
  startStudySearch();
  renderResources();
  if (saved.compact) setSearchLayout(true);
  renderPanSearchResults();
  return true;
}
document.addEventListener('study:pan-preference',()=>{
  if(!state.query.trim()) return;
  reading.key='';
  renderPanSearchResults();
});
window.addEventListener('pagehide',rememberSearch);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) rememberSearch(); });

function holdingForIndex(container) {
  const missingIndex = deferredIndex && !window.PAN_SEARCH_DATA?.items && !staticIndexFailed;
  const missingDelta = serverApiBase && !serverSearchFinished;
  if (!missingIndex && !missingDelta) return false;
  if (!reading.grace) {
    reading.grace = performance.now() + (reading.resume ? 1150 : 340);
    setTimeout(()=>{ if (state.query.trim() && container.hasAttribute('aria-busy')) renderPanSearchResults(); },
      Math.ceil(reading.grace-performance.now())+15);
  }
  if (performance.now()>=reading.grace && panSearchData.items.length) return false;
  container.hidden=false;
  container.setAttribute('aria-busy','true');
  document.body.classList.add('editorial-search-active');
  if (!container.querySelector('.desk-skeleton')) {
    container.innerHTML='<header class="pan-search-header"><div><h2>正在查找资料</h2><p role="status">正在加载资料目录…</p></div><button type="button" class="pan-clear-button">清空搜索</button></header>'+window.studyDesk.skeleton;
    container.querySelector('button').onclick=returnFromSearch;
  }
  return true;
}
// Keep both the URL and the order of already displayed rows when background
// data arrives. Newly matched links follow them. Explicit searches sort afresh.
function visibleGroups(groups, same) {
  const saved = reading.resume;
  if (same || saved) {
    const key = item => saved ? window.studyDesk.idFor(item.url) : item.url;
    const rank = new Map((saved?.order || reading.order).map((id,i)=>[id,i]));
    for (const [i,item] of groups.entries()) {
      if (rank.has(key(item)) || !item.alternatives.length) continue;
      const preferred = item.alternatives.find(alt=>rank.has(key(alt)));
      if (preferred) {
        const {alternatives,...prior} = item;
        groups[i] = {...preferred,alternatives:[prior,...alternatives.filter(row=>row!==preferred)]};
      }
    }
    groups.sort((a,b)=>(rank.get(key(a))??Infinity)-(rank.get(key(b))??Infinity));
  }
  return groups.slice(0,resourceSearchExperience.limit);
}
function changeFilters(changes, focusSelector) {
  const bar=document.querySelector('#panSearchResults .search-control-bar');
  const previous=Array.from(bar.querySelectorAll('.is-active'),chip=>chip.getBoundingClientRect());
  Object.assign(resourceSearchExperience,changes,{limit:40});
  reading.key='';
  renderPanSearchResults();
  const next=document.querySelector('#panSearchResults .search-control-bar');
  if (focusSelector) next?.querySelector(focusSelector)?.focus({preventScroll:true});
  if (!next || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  next.querySelectorAll('.is-active').forEach((chip,i)=>{
    const from=previous[i], to=chip.getBoundingClientRect();
    if (!from || Math.abs(from.top-to.top)>4 || from.left===to.left) return;
    chip.animate?.([{transform:'translateX('+(from.left-to.left)+'px) scaleX('+from.width/to.width+')'},{transform:'none'}],
      {duration:200,easing:'cubic-bezier(.2,.7,.25,1)',pseudoElement:'::before'});
  });
}
function bindSearchExperienceControls(container) {
  container.querySelector('[data-retry-search]')?.addEventListener('click',()=>{
    reading.grace=0;
    if (serverSearchFailed) {
      serverSearchStarted=serverSearchFinished=serverSearchFailed=false;
    }
    panLinkState='loading';
    startStudySearch();
    renderPanSearchResults();
  });
  container.querySelectorAll('[data-recover-platform]').forEach(button=>{
    button.onclick=()=>changeFilters({platform:button.dataset.recoverPlatform,course:button.dataset.recoverCourse}, '[data-search-platform].is-active');
  });
  container.querySelectorAll('[data-remove-filter]').forEach(button=>{
    button.onclick=()=>changeFilters(button.dataset.removeFilter==='course'?{course:'all'}:{sort:'available'}, '.search-tune');
  });
  for (const type of ['platform','sort']) {
    const attr='data-search-'+type;
    container.querySelectorAll('['+attr+']').forEach(button=>button.onclick=()=>{
      const value=button.getAttribute(attr);
      changeFilters({[type]:value},'['+attr+'="'+value+'"]');
    });
  }
  container.querySelector('[data-search-course]')?.addEventListener('change',event=>changeFilters({course:event.target.value},'[data-search-course]'));
  container.querySelectorAll("[data-smart-search]").forEach((button) => button.addEventListener("click", () => applySearchTerm(button.dataset.smartSearch || "")));
}

function titleGroupKey(item) { return window.LibraryLinks.titleKey(item); }
function renderPanSearchResults() {
  const container = document.querySelector("#panSearchResults");
  if (!container) return;
  let queryTokens = panSearchTokens(state.query);
  if (!queryTokens.length) {
    if ('scrollRestoration' in history) history.scrollRestoration='auto';
    reading.key='';reading.order=[];reading.resume=null;reading.matches=[];
    container.hidden=true;container.innerHTML='';container.removeAttribute('aria-busy');
    document.body.classList.remove('editorial-search-active');
    setSearchLayout(false);
    const url=new URL(location.href);
    if (url.searchParams.has('q')) {
      url.searchParams.delete('q');
      history.replaceState(history.state,'',url.href);
    }
    rememberSearch();
    document.dispatchEvent(new Event('desk:results'));
    return;
  }
  ensureReadingEntry();
  if ('scrollRestoration' in history && history.scrollRestoration!=='manual') history.scrollRestoration='manual';
  if (holdingForIndex(container)) return;
  container.removeAttribute('aria-busy');

  let allMatched = lookupSearch(queryTokens).matches;
  let splitHint = '';
  if (!allMatched.length) {
    const split = state.query.replace(/(20\d{2}|国考|省考|行测|申论|面试|教资|考研|事业单位)/g,' $1 ').trim().split(/\s+/).filter(Boolean);
    if(split.length>queryTokens.length){queryTokens=split;allMatched=lookupSearch(split).matches;if(allMatched.length)splitHint='已为你拆分关键词：'+split.join(' · ');else { allMatched=panSearchData.items.filter(item=>split.filter(token=>panSearchItemSearchText(item).includes(token)).length>=Math.min(2,split.length)); if(allMatched.length)splitHint='未找到全部关键词同时匹配的资料，以下为至少匹配两个词的相关结果：'+split.join(' · '); }}
  }
  reading.matches=allMatched;
  const controls = renderSearchControls(allMatched);
  const sourceMatched = allMatched.filter((item) => resourceSearchExperience.platform === "all" || item.platform === resourceSearchExperience.platform);
  const rawCourseMatched = sourceMatched.filter(item=>matchingCourse(item,resourceSearchExperience.course));
  const courseMatched = window.LibraryLinks.groupLinks(sortSearchItems(rawCourseMatched,queryTokens),getSearchAvailability);
  const same = reading.key===searchStamp();
  const saved = reading.resume;
  const point = saved?.point || (same && scrollY>0 && readingPoint(container));
  const expanded = new Set(saved?.expanded || (same ? openAlternates(container) : []));
  const focused = document.activeElement;
  const current = focused.closest('.pan-result-item');
  const menu = container.querySelector('.search-more-actions[open]')?.closest('.edition,.pan-result-item').dataset.readingId;
  const focusedIndex = current && Array.from(current.querySelectorAll('a,button,summary')).indexOf(focused);
  const barFocus = same && focused.closest('.search-control-bar') && Array.from(container.querySelectorAll('.search-control-bar :is(button,select)')).indexOf(focused);
  const visible = visibleGroups(courseMatched,same);
  reading.key=searchStamp();
  reading.order=visible.map(row=>row.url);
  reading.total=courseMatched.length;
  const waiting = !courseMatched.length && panLinkState === "loading";
  const filteredOut = !waiting && !courseMatched.length && allMatched.length > 0;
  const partial = panLinkState==='offline' && !allMatched.length;
  const status = panLinkState === "offline" ? (partial ? "加载未完成" : "仅显示已加载的资料") :
    panLinkState === "loading" ? "正在加载最近更新的资料…" :
    !courseMatched.length ? "" : resourceSearchExperience.sort === "available" ? "最近更新优先" : "按当前排序展示";

  container.hidden = false;
  container.innerHTML = `
    <header class="pan-search-header">
      <div>
        <h2><span class="query-title">“${panSearchEscapeHtml(state.query)}” 的资料结果</span><span class="compact-title">搜索结果</span></h2>
        <p role="status">${waiting || partial ? "" : filteredOut ? "筛选后 0 条" : "共 " + courseMatched.length + " 条"}<span class="result-status${panLinkState==='ready'?' settled':''}">${waiting || partial || !status ? '' : ' · '}${status}</span></p>
      </div>
      <button class="pan-clear-button" type="button">清空搜索</button>
    </header>
    ${splitHint ? `<p class="search-fallback-note">${panSearchEscapeHtml(splitHint)}</p>` : ""}
    ${controls}


    <div class="pan-result-grid is-unified">
      <section class="pan-result-column is-wide"><div class="pan-column-heading"><h3>${resourceSearchExperience.sort === "available" ? "最近更新优先" : "筛选结果"}</h3><span>${courseMatched.length}</span></div><div class="pan-result-list">${visible.length ? visible.map((item, index) => renderSearchGroup(item, queryTokens, index)).join("") : waiting ? window.studyDesk.skeleton : allMatched.length ? renderFilterRecovery(allMatched,sourceMatched) : renderSmartSearchEmpty(queryTokens)}</div></section>
    </div>
  `;

  if (courseMatched.length > visible.length) {
    container.insertAdjacentHTML('beforeend', '<button type="button" class="search-load-more">加载更多（还有 ' + (courseMatched.length - visible.length) + ' 条）</button>');
    const shown=new Set(reading.order);
    const load=container.querySelector('.search-load-more');
    load.addEventListener('click', () => {
      const start=reading.order.length;
      resourceSearchExperience.limit+=40;
      const next=courseMatched.filter(item=>!shown.has(item.url)).slice(0,40);
      const fragment=document.createElement('template');
      fragment.innerHTML=next.map((item,i)=>renderSearchGroup(item,queryTokens,start+i)).join('');
      bindResultRows(fragment.content,new Set(),null);
      const list=container.querySelector('.pan-result-list');
      list.append(fragment.content);
      for (const item of next) { shown.add(item.url); reading.order.push(item.url); }
      const left=courseMatched.length-reading.order.length;
      if (!left) load.remove();
      else load.textContent='加载更多（还有 '+left+' 条）';
      window.studyDesk.reveal(list,start);
    });
  }
  container.querySelector(".pan-clear-button")?.addEventListener("click", returnFromSearch);
  bindResultRows(container,expanded,same && menu);
  container.insertAdjacentHTML('beforeend', '<button type="button" class="editorial-browse">按分类找资料 →</button>');
  if (visible.length && panLinkState==='offline') container.insertAdjacentHTML('beforeend','<button type="button" class="editorial-request" data-retry-search>重新加载完整资料 →</button>');
  else if (visible.length) container.insertAdjacentHTML('beforeend','<button type="button" class="editorial-request" data-resource-request>没找到？登记想找的资料 →</button>');
  container.querySelector('.editorial-browse').addEventListener('click',()=>{container.querySelector('.pan-clear-button').click();location.hash='overview';});
  document.body.classList.add('editorial-search-active');
  bindSearchExperienceControls(container);
  if (same && current && focusedIndex>=0) {
    container.querySelector('article[data-reading-id="'+current.dataset.readingId+'"]')?.querySelectorAll('a,button,summary')[focusedIndex]?.focus({preventScroll:true});
  } else if (Number.isInteger(barFocus)) {
    container.querySelectorAll('.search-control-bar :is(button,select)')[barFocus]?.focus({preventScroll:true});
  }
  if (saved && (panLinkState!=='loading' || visible.length)) {
    reading.resume=null;
    moveToPoint(container,point,saved.y);
  } else if (!saved && point) moveToPoint(container,point);
  document.dispatchEvent(new Event('desk:results'));

}

function bindResultRows(container,expanded,menu) {
  container.querySelectorAll('.pan-result-item:not(.paired),.edition').forEach(card => {
    const share = card.querySelector('[data-resource-share]');
    const more = card.querySelector('.search-more-actions');
    const options=more?.querySelector('.category-entry-options');
    if (share && options) options.append(share);
    const href=card.querySelector('.pan-result-actions>a').href;
    const id=card.dataset.readingId=window.studyDesk.idFor(href);
    window.studyDesk.markRead(card,href);
    if (id===menu && more) more.open=true;
    const article=card.closest('article');
    if (article.matches('.paired') && card===article.querySelector('.edition')) article.dataset.readingId=id;
    if (expanded.has(id) && article.nextElementSibling?.matches('.same-title-links')) article.nextElementSibling.open=true;
    const favorite = card.querySelector('[data-resource-favorite]');
    if (favorite && more) more.before(favorite);
  });
  container.querySelectorAll("[data-copy-url]").forEach((button) => button.addEventListener("click", async () => { const copied = await copyPanSearchText(button.dataset.copyText || button.dataset.copyUrl); sendServerEvent("copy_link", { url: button.dataset.copyUrl, query: state.query.trim() }); window.studyDesk.copied(button,copied); }));
  container.querySelectorAll('[data-report-broken]').forEach(button => button.addEventListener('click', async () => {
    button.closest('details')?.removeAttribute('open');
    if (!await askSiteQuestion({title:'反馈链接失效',message:'请先打开网盘核实。确认网盘提示链接失效后，我们会将这条资料加入待核查队列。'})) return;
    button.disabled=true;
    const payload={title:button.dataset.reportTitle||'',url:button.dataset.reportBroken||'',platform:button.dataset.reportPlatform||'',query:state.query.trim()};
    try {
      if(!serverApiBase)throw Error('服务暂未连接，请稍后重试');
      const response=await fetch(serverApiBase+'/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'broken_link',payload,page:location.href,ts:Date.now()})});
      const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||'提交失败，请重试');
      resourceSearchExperience.linkCareByUrl.set(canonicalResourceUrl(payload.url),'pending');
      showSiteToast('反馈已保存，将核查并补充链接');renderPanSearchResults();
    }catch(error){showSiteToast(error.message||'提交失败，请稍后重试');}finally{button.disabled=false;}
  }));
}

function renderSearchGroup(item, queryTokens, index) {
  const {pair,rest} = window.LibraryLinks.editions(item);
  const first = renderPanSearchItem(item,queryTokens,index,pair);
  if (!rest?.length) return first;
  const platforms = [...new Set(rest.map(alt => alt.platform === "baidu" ? "百度" : "夸克"))].join("、");
  return first + '<details class="same-title-links"><summary>另有 ' + platforms + '网盘入口（' + rest.length + '） ↓</summary>' +
    rest.map(alt => renderPanSearchItem(alt, queryTokens, index)).join("") + '</details>';
}

function displayTitle(value) { return window.ResourceTitle.cleanTitle(value); }
function searchLinkActions(item, paired) {
  const escape = panSearchEscapeHtml;
  const platform = item.platform === 'quark' ? '夸克网盘' : '百度网盘';
  const copyText = item.url + (item.code ? '\n提取码：' + item.code : '');
  const codeButton = paired && item.code ? `<button type="button" data-copy-url="${escape(item.url)}" data-copy-text="${escape(item.code)}">复制提取码 ${escape(item.code)}</button>` : '';
  return `<div class="pan-result-actions">
    <a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer"${paired ? ` data-pan-name="${platform}"` : ''}>${paired ? platform : '打开资料'} ↗</a>
    <button type="button" data-copy-url="${escape(item.url)}" data-copy-text="${escape(copyText)}" title="${item.code?'复制链接和提取码':'复制链接'}">${window.studyDesk.copyEmblem}复制链接</button>
    <details class="search-more-actions" name="pan-entry-actions"><summary aria-label="${paired?platform:''}更多资料操作">···</summary><div class="category-entry-options">
      ${codeButton}<button type="button" data-report-broken="${escape(item.url)}" data-report-title="${escape(item.title)}" data-report-platform="${escape(item.platform)}">反馈失效</button>
    </div></details>
  </div>${window.renderPersonalResourceActions?.(item) || ''}`;
}
function renderPanSearchItem(item, queryTokens, index = 0, pair = [item]) {
  const paired = pair.length > 1;
  const category = String(item.section || '').split(/[·/＞>]/)[0].trim();
  const describe = link => {
    const clicks = getItemClickCount(link);
    const updated = getSearchUpdateTime(link);
    const parts = [
      updated && formatSiteNoticeTime(updated)+' 更新',
      renderSearchAvailability(link) || renderLinkCareStatus(link),
      link.code && '提取码 '+panSearchEscapeHtml(link.code),
      clicks && '热度 '+clicks
    ];
    return parts.filter(Boolean).join(' · ');
  };
  const meta = [
    !paired && `<span class="src src-${item.platform}">${item.platform==='quark'?'夸克':'百度'}</span>`,
    category && !/后台|未分类/.test(category) && panSearchEscapeHtml(category),
    !paired && describe(item)
  ].filter(Boolean).join(' · ');
  const rows = paired ? '<div class="edition-stack">'+pair.map(link=>`
    <div class="edition" role="group" aria-label="${link.platform==='quark'?'夸克':'百度'}网盘">
      <div class="edition-info">${describe(link)}</div>${searchLinkActions(link,true)}
    </div>`).join('')+'</div>' : searchLinkActions(item,false);
  return `<article class="pan-result-item result-row${paired?' paired':''}">
    <span class="result-no">${String(index+1).padStart(2,'0')}</span>
    <div class="result-main"><h4>${panSearchHighlight(displayTitle(item.title),queryTokens)}</h4>
      ${meta ? `<div class="result-meta">${meta}</div>` : ''}
    </div>${rows}</article>`;
}

// The compact bar occupies the normal masthead slot, never a result row.
(() => {
  const header=document.querySelector('.masthead');
  const nav=header.querySelector('.bar-inner');
  const results=document.getElementById('panSearchResults');
  const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
  const glass=icon('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5');
  const strip=document.createElement('div');
  strip.className='reading-strip page-width';
  strip.innerHTML=`<button type="button" class="reading-back" aria-label="返回首页">${icon('M20 12H4m7-7-7 7 7 7')}<span>返回首页</span></button>
    <form role="search"><input type="search" aria-label="修改搜索关键词" autocomplete="off" enterkeyhint="search" placeholder="搜老师、课程或资料" maxlength="200" required>
      <small></small><button type="submit" aria-label="搜索资料">${glass}</button></form>
    <button type="button" class="reading-filter" aria-haspopup="dialog">${icon('M4 7h3m4 0h9M4 17h9m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z')}<span>筛选</span></button>
    `;
  const bookmark=nav.querySelector(".collection");
  header.append(strip);
  const field=strip.querySelector('input'), form=strip.querySelector('form');
  const filter=strip.querySelector('.reading-filter');
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  let tick,compact=false,turn=scrollY;
  function show(value) {
    if(compact===value) return;
    compact=value;
    header.classList.toggle('compact-nav',value);
    if (bookmark) {
      bookmark.classList.toggle('reading-saved',value);
      if (value) strip.append(bookmark);
      else nav.querySelector('#themeToggle').before(bookmark);
    }
    nav.inert=value;
    strip.inert=!value;
    if (value) {
      field.value=state.query;
      nav.querySelector('.more-nav').open=false;
    }
    const incoming=value?strip:nav;
    if(!reduce.matches) incoming.animate?.([{opacity:0,translate:value?'0 6px':'0 -5px'},{opacity:1,translate:'0 0'}],{duration:180,easing:'ease-out'});
  }
  function update() {
    tick=0;
    const top=scrollY;
    const bar=results.querySelector('.search-control-bar');
    const deep=bar && !results.hidden && bar.getBoundingClientRect().bottom<header.offsetHeight;
    if(!deep) { show(false);turn=top; }
    else if (!document.querySelector('dialog[open]') && !nav.matches(':focus-within') && field!==document.activeElement) {
      turn=compact?Math.max(top,turn):Math.min(top,turn);
      if (!compact && top-turn>12) {show(true);turn=top;}
      else if(compact && turn-top>55) {show(false);turn=top;}
    }

  }
  function schedule(){if(!tick)tick=requestAnimationFrame(update);}
  strip.inert=true;
  filter.setAttribute('aria-label','筛选资料');
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  document.addEventListener('desk:results',()=>{
    const {platform,sort,course}=resourceSearchExperience;
    form.querySelector('small').textContent=reading.total+' 条';
    filter.classList.toggle('filtered',platform!=='all'||sort!=='available'||course!=='all');
    filter.querySelector('span').textContent=platform==='all'?'筛选':platform==='baidu'?'百度':'夸克';
    if (field!==document.activeElement) field.value=state.query;
    if (results.hidden) show(false);
    schedule();
  });
  strip.querySelector('.reading-back').onclick=returnFromSearch;
  form.onsubmit=event=>{
    event.preventDefault();
    if(!field.value.trim()){field.focus();return;}
    const query=field.value.trim();
    field.blur(); show(false);
    applySearchTerm(query);
    scrollTo({top:0,behavior:'instant'});
  };
  field.onkeydown=event=>{
    if(event.key==='Escape'&&!event.isComposing){
      event.preventDefault();field.value=state.query;field.blur();
    }
  };
  results.addEventListener('click',event=>{
    if (event.target.closest('.search-tune')) openFilters();
  });
  filter.onclick=openFilters;
  function openFilters(){
    if (document.querySelector('.reading-filters[open]')) return;
    const controls=results.querySelector('.search-control-bar');
    if(!controls) return;
    const sheet=document.createElement('dialog');
    sheet.className='reading-filters';
    sheet.setAttribute('aria-labelledby','readingFilterTitle');
    sheet.innerHTML=`<header><h2 id="readingFilterTitle">筛选资料</h2><button type="button" aria-label="关闭筛选">×</button></header>
      <footer><button type="button">重置</button><button type="button" class="primary">查看结果</button></footer>`;
    const bar=controls.cloneNode(true);
    bar.querySelectorAll('.search-tune,.search-applied').forEach(node=>node.remove());
    sheet.querySelector('footer').before(bar);
    const course=bar.querySelector('select');
    course.value=resourceSearchExperience.course;
    function previewCount(){
      const platform=bar.querySelector('.is-active[data-search-platform]').dataset.searchPlatform;
      const titles=new Set();
      for(const item of reading.matches){
        if (platform!=='all' && item.platform!==platform) continue;
        if (!matchingCourse(item,course.value)) continue;
        titles.add(titleGroupKey(item));
      }
      const apply=sheet.querySelector('.primary');
      apply.textContent=titles.size?'查看 '+titles.size+' 条资料':'暂无匹配';
      apply.disabled=!titles.size;
    }
    previewCount();
    course.onchange=previewCount;
    function choose(button){
      button.parentNode.querySelectorAll('button').forEach(other=>{
        other.classList.toggle('is-active',other===button);
        other.setAttribute('aria-pressed',String(other===button));
      });
    }
    bar.onclick=event=>{const b=event.target.closest('button');if(b){choose(b);previewCount();}};
    sheet.querySelector('header button').onclick=()=>sheet.close();
    sheet.querySelector('footer button').onclick=()=>{
      choose(bar.querySelector('[data-search-platform=all]'));
      choose(bar.querySelector('[data-search-sort=available]'));
      course.value='all';
      previewCount();
    };
    sheet.querySelector('.primary').onclick=()=>{
      const changes={platform:bar.querySelector('.is-active[data-search-platform]').dataset.searchPlatform,
        course:course.value,sort:bar.querySelector('.is-active[data-search-sort]').dataset.searchSort};
      const changed=Object.keys(changes).some(key=>changes[key]!==resourceSearchExperience[key]);
      sheet.close();
      if(!changed) return;
      changeFilters(changes);
      show(false);
      results.scrollIntoView({block:'start',behavior:'instant'});
      results.querySelector('.is-active')?.focus({preventScroll:true});
    };
    sheet.addEventListener('close',()=>setTimeout(()=>sheet.remove(),290),{once:true});
    sheet.onclick=e=>{const r=sheet.getBoundingClientRect();if(e.target===sheet && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))sheet.close();};
    document.body.append(sheet);
    sheet.showModal();
  };
  // The existing home shortcut is only useful outside the search results.
  const dock=document.createElement('button');
  dock.type='button';dock.id='mobileSearchDock';dock.className='mobile-search-dock';
  dock.setAttribute('aria-label','打开资料搜索');
  dock.innerHTML=glass+' 搜索资料';
  dock.onclick=()=>{
    document.querySelector('.hero-search')?.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});
    document.querySelector('#searchInput')?.focus({preventScroll:true});
  };
  document.body.append(dock);
  const calendar=document.querySelector('.countdown-wall');
  function homeShortcut(){
    const visible=results.hidden && innerWidth<=900 && scrollY>Math.max(420,innerHeight*.65);
    const rect=visible && calendar?.getBoundingClientRect();
    dock.classList.toggle('is-visible',visible && !(rect && rect.top<innerHeight && rect.bottom>innerHeight-90));
  }
  window.addEventListener('scroll',homeShortcut,{passive:true});
  window.addEventListener('resize',homeShortcut);
  document.addEventListener('desk:results',homeShortcut);
  document.getElementById('studyJournal')?.addEventListener('toggle',homeShortcut);
  homeShortcut();
})();

scheduleNonCriticalTask(loadPublicResourceInsights, 750);
function getTrackedResourceLabel(link) {
  const rankItem = link.closest(".popularity-board li");
  if (rankItem) return `热度排行｜${link.textContent.trim().replace(/\s+\d+\s*次$/, "")}`;

  const panItem = link.closest(".pan-result-item");
  if (panItem) {
    const title = panItem.querySelector("h4")?.textContent?.trim();
    return title ? `网盘搜索｜${title}` : "";
  }
  const card = link.closest(".resource-card");
  if (card) {
    const title = card.querySelector("h3")?.textContent?.trim();
    return title ? `资料卡片｜${title}` : "";
  }
  const section = link.closest(".section-block");
  if (section) {
    const title = section.querySelector(".section-header h2")?.textContent?.trim();
    return title ? `板块入口｜${title}` : "";
  }
  if (link.classList.contains("quick-link")) return `快捷入口｜${link.title || link.textContent.trim()}`;
  return "";
}
// 2026-08-13: administrator-managed homepage announcement.
function formatSiteNoticeTime(value) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

function renderSiteNotice(notice) {
  window.__studyResourceSiteNotice = notice || {};
  document.dispatchEvent(new CustomEvent("study-resource:site-notice", { detail: window.__studyResourceSiteNotice }));
  const panel = document.querySelector(".hero-live-panel");
  const copy = panel?.querySelector("p");
  if (!panel || !copy) return;
  const active = Boolean(notice?.active && (notice?.title || notice?.message));
  if (!active) {
    panel.classList.remove("has-site-notice", "notice-maintenance", "notice-recovered");
    copy.innerHTML = '<span>网站公告</span>资源正在持续整理与更新';
    return;
  }
  const tone = ["notice", "maintenance", "recovered"].includes(notice.tone) ? notice.tone : "notice";
  const labels = { notice: "网站公告", maintenance: "维护中", recovered: "已恢复" };
  const title = panSearchEscapeHtml(notice.title || "资料库公告");
  const message = panSearchEscapeHtml(notice.message || "请留意最新资料说明。").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  const time = formatSiteNoticeTime(notice.updatedAt);
  panel.classList.add("has-site-notice");
  panel.classList.toggle("notice-maintenance", tone === "maintenance");
  panel.classList.toggle("notice-recovered", tone === "recovered");
  copy.innerHTML = `<span>${labels[tone]}</span><strong>${title}</strong><span class="notice-reading-actions"><button type="button" class="notice-read-full" aria-label="查看完整公告">查看 ↗</button></span>`;
}

function formatSiteNoticeBody(message) {
  const body = panSearchEscapeHtml(message || "").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  // Only pair the supplied QR with its exact invitation at the end of the first paragraph.
  const invite = "https://pan.quark.cn/g/272115d213";
  const first = body.split(/\r?\n\r?\n/, 1)[0];
  if (!first.endsWith("\n" + invite)) return body;
  const details = first.slice(0, -invite.length).trimEnd();
  const qr = "assets/quark-group-2.png";
  return `<section class="notice-group"><div>${details}<a class="notice-group-join" href="${invite}" target="_blank" rel="noopener noreferrer">打开夸克加群 ↗</a></div><a class="notice-group-qr" href="${qr}" target="_blank" rel="noopener" aria-label="查看夸克网盘 2 群二维码原图"><img src="${qr}" width="451" height="514" alt="扫码加入夸克网盘 2 群"></a></section>${body.slice(first.length).trimStart()}`;
}

// Delegation keeps the reader available after notice refreshes.
document.addEventListener("click", (event) => {
  const trigger = event.target.closest(".notice-read-full");
  if (!trigger) return;
  let dialog = document.getElementById("siteNoticeDialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "siteNoticeDialog";
    dialog.setAttribute("aria-labelledby", "siteNoticeDialogTitle");
    document.body.append(dialog);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => trigger.focus());
  }
  const notice = window.__studyResourceSiteNotice || {};
  const title = panSearchEscapeHtml(notice.title || "网站公告");
  const body = formatSiteNoticeBody(notice.message);
  dialog.innerHTML = `<span aria-hidden="true" class="notice-frame-corner notice-frame-tr"></span><span aria-hidden="true" class="notice-frame-corner notice-frame-br"></span><span aria-hidden="true" class="notice-frame-corner notice-frame-bl"></span><header><h2 id="siteNoticeDialogTitle">${title}</h2><form method="dialog"><button aria-label="关闭公告" autofocus>关闭 ✕</button></form></header><div class="notice-reader-body">${body}</div>`;
  dialog.showModal();
  dialog.scrollTop = 0;
});

function updateNoticeScrollHint() {
  const body = document.querySelector(".site-notice-message");
  const hint = document.querySelector(".notice-scroll-hint");
  if (!body || !hint) return;
  hint.textContent = body.scrollHeight > body.clientHeight + 2
    ? (body.scrollTop + body.clientHeight >= body.scrollHeight - 3 ? "已读到底" : "↓ 下滑继续阅读") : "";
}
document.addEventListener("scroll", (event) => {
  if (event.target.matches?.(".site-notice-message")) updateNoticeScrollHint();
}, true);
window.addEventListener("resize", updateNoticeScrollHint);

async function loadSiteNotice() {
  if (!serverApiBase) return;
  try {
    const response = await fetch(`${serverApiBase}/api/site-notice`, { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const data = await response.json();
    renderSiteNotice(data?.notice || {});
    requestAnimationFrame(updateNoticeScrollHint);
  } catch (_) {
    // Keep the default online copy when the notice service is unavailable.
  }
}

loadSiteNotice();
startSitePresence();
// 2026-08-14: homepage companion components.
const SHORE_LETTER_DEFAULT = {
  title: "一封给备考路上的你",
  message: "资料会持续整理，愿你不必一个人翻遍全网。",
};
const DAILY_LEARNING_SIGNS = [
  ["先做一题，再谈远方。", "把今天写进上岸的答案里"],
  ["别急，稳稳走完今天就很好。", "你正在靠近想要的生活"],
  ["今天多背的一页，都会在考场上认出你。", "慢一点，也是在前进"],
  ["愿你笔下有答案，心里有方向。", "继续向前，时间会给你回音"],
  ["不必等状态满分，现在开始就很勇敢。", "先完成，再完美"],
  ["每一次翻页，都是给未来的伏笔。", "今日份努力已送达"],
];
const DRIFT_BOTTLE_MESSAGES = [
  "今天刷完了两套申论题，明天继续。",
  "想找事业单位职测的系统课。",
  "给后来人：别怕慢，别停下来。",
  "刚背完常识，来这里找一点安心。",
  "愿所有坚持，都有回信。",
];
// Only confirmed dates get a countdown. An exam can cover more than one Beijing calendar day.
function bindExamCalendar() {
  const calendar = document.querySelector(".countdown-wall");
  if (!calendar) return;

  for (const trigger of calendar.querySelectorAll("button[aria-controls]")) {
    const dialog = document.getElementById(trigger.getAttribute("aria-controls"));
    trigger.addEventListener("click", () => dialog.showModal());
    dialog.querySelector("header button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  const dayMs = 86400000;
  let midnight;
  function refreshDates() {
    clearTimeout(midnight);
    const beijing = Date.now() + 8 * 3600000;
    const today = Math.floor(beijing / dayMs);
    for (const target of document.querySelectorAll("[data-exam-start]")) {
      const { examStart, examEnd = examStart } = target.dataset;
      const days = Date.parse(examStart) / dayMs - today;
      const ended = today > Date.parse(examEnd) / dayMs;
      target.textContent = days > 0 ? `还有 ${days} 天` : days === 0 ? "今日开考" : ended ? "已结束" : "考试中";
    }
    midnight = setTimeout(refreshDates, dayMs - beijing % dayMs + 100);
  }
  refreshDates();
  window.addEventListener("pageshow", refreshDates);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDates(); });
}

function startOfLocalDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function renderStudyCompanion() {
  const todayIndex = Math.floor(startOfLocalDay().getTime() / 86400000) % DAILY_LEARNING_SIGNS.length;
  const [quote, meta] = DAILY_LEARNING_SIGNS[todayIndex];
  const sign = document.querySelector("#dailyLearningSign");
  const signMeta = document.querySelector("#dailyLearningSignMeta");
  if (sign) sign.textContent = quote;
  if (signMeta) signMeta.textContent = meta;

  bindExamCalendar();
}

function setDriftBottleMessages(track, messages) {
  if (!track) return;
  const items = Array.from(new Set((messages || []).map(value => String(value || '').trim()).filter(Boolean)));
  if (track.__driftBottleTimer) clearInterval(track.__driftBottleTimer);
  track.replaceChildren();
  const quote=document.createElement('blockquote');quote.className='drift-reader-quote';
  const controls=document.createElement('div');controls.className='drift-reader-controls';
  const previous=document.createElement('button');previous.type='button';previous.textContent='←';previous.setAttribute('aria-label','上一条留言');
  const next=document.createElement('button');next.type='button';next.textContent='→';next.setAttribute('aria-label','下一条留言');
  const count=document.createElement('span');count.className='drift-reader-count';
  const pause=document.createElement('button');pause.type='button';pause.className='drift-reader-pause';
  controls.append(count,pause,previous,next);track.append(quote,controls);
  let index=0,hover=false,paused=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const render=()=>{quote.textContent=items[index] || '这里等着你的第一封留言。';count.textContent=items.length ? (index+1)+' / '+items.length+' 封来信' : '等待来信';previous.disabled=next.disabled=items.length<2;pause.hidden=items.length<2;pause.textContent=paused?'继续轮播':'暂停轮播';pause.setAttribute('aria-pressed',String(paused));};
  const move=step=>{index=(index+step+items.length)%items.length;render();};
  const schedule=()=>{clearInterval(track.__driftBottleTimer);if(items.length>1)track.__driftBottleTimer=setInterval(()=>{if(!paused&&!hover&&!track.contains(document.activeElement)&&!document.hidden)move(1)},6000);};
  previous.addEventListener('click',()=>{move(-1);schedule()});next.addEventListener('click',()=>{move(1);schedule()});
  pause.addEventListener('click',()=>{paused=!paused;render();schedule()});
  track.onmouseenter=()=>{hover=true};track.onmouseleave=()=>{hover=false};render();schedule();
}

async function loadApprovedDriftBottles(track) {
  if (!track || !serverApiBase) return;
  try {
    const response = await fetch(`${serverApiBase}/api/drift-bottles`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !data?.ok) return;
    setDriftBottleMessages(track, (data.items || []).map((item) => item.message));
  } catch (_) {
    // The board keeps its neutral empty-state copy if the service is temporarily unavailable.
  }
}

function bindDriftBottleBoard() {
  const track = document.querySelector("#driftBottleTrack");
  setDriftBottleMessages(track, []);
  scheduleNonCriticalTask(() => loadApprovedDriftBottles(track), 900);

  document.querySelector("#leaveDriftBottle")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const message = await askSiteQuestion({title:"留一句给同路人",message:"不超过48字，审核通过后公开展示。请勿填写联系方式等隐私信息。",input:true});
    const text = String(message || "").trim().replace(/\s+/g, " ");
    if (!text) return;
    if (text.length > 48) {
      window.alert("请控制在 48 个字以内。\n短一点，更容易漂到同路人身边。");
      return;
    }
    if (!serverApiBase) {
      window.alert("留言服务暂未连接，请稍后再试。");
      return;
    }
    
    const originalText = button?.textContent;
    if (button) {
      button.disabled = true;
      button.textContent = "寄送中…";
    }
    try {
      const response = await fetch(`${serverApiBase}/api/drift-bottles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) throw new Error(data?.error || "投递失败");
      showSiteToast("已寄出，审核通过后将在首页展示。");
    } catch (error) {
      showSiteToast(error?.message || "投递失败，请稍后再试。");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = originalText || "留一句";
      }
    }
  });
}

function bindPeerSearchPulse() {
  const searchPanel = document.querySelector(".search-panel");
  if (!searchPanel || document.querySelector("#peerSearchPulse")) return;
  const pulse = document.createElement("div");
  pulse.id = "peerSearchPulse";
  pulse.className = "peer-search-pulse";
  const message = document.createElement("span");
  const button = document.createElement("button");
  button.type = "button";
  pulse.append(message, button);
  searchPanel.insertAdjacentElement("afterend", pulse);
  const terms = Array.from(new Set(["申论", "超格", "教招", "事业单位", ...hotSearchTerms])).filter(Boolean);
  let index = Math.floor(Date.now() / 86400000) % terms.length;
  const render = () => {
    const term = terms[index];
    message.textContent = "同路人正在找：";
    button.textContent = term;
    button.dataset.term = term;
    index = (index + 1) % terms.length;
  };
  button.addEventListener("click", () => applySearchTerm(button.dataset.term || ""));
  render();
  window.setInterval(render, 7200);
}

function shoreLetterVersion(notice) {
  const active = Boolean(notice?.active && (notice?.title || notice?.message));
  return active ? `${notice.updatedAt || ""}|${notice.title || ""}|${notice.message || ""}` : "default-v1";
}

async function loadShoreLetter() {
  if (!serverApiBase) return;
  try {
    const response = await fetch(`${serverApiBase}/api/shore-letter`, { headers: { Accept: "application/json" } });
    const data = await response.json();
    if (response.ok && data?.ok) document.dispatchEvent(new CustomEvent("study-resource:shore-letter", { detail: data.letter || SHORE_LETTER_DEFAULT }));
  } catch (_) {}
}
function bindShoreLetter() {
  const modal = document.querySelector("#shoreLetterModal");
  if (!modal) return;
  const title = document.querySelector("#shoreLetterTitle");
  const message = document.querySelector("#shoreLetterMessage");
  let latestNotice = SHORE_LETTER_DEFAULT;
  let openTimer;
  const close = () => {
    modal.classList.add("is-hidden");
    try { window.localStorage.setItem(`study-resource-shore-letter:${shoreLetterVersion(latestNotice)}`, "1"); } catch (_) {}
  };
  const show = (force = false) => {
    if (latestNotice?.active === false) return;
    const active = Boolean(latestNotice?.active && (latestNotice?.title || latestNotice?.message));
    const content = active ? { title: latestNotice.title || SHORE_LETTER_DEFAULT.title, message: latestNotice.message || SHORE_LETTER_DEFAULT.message } : SHORE_LETTER_DEFAULT;
    if (title) title.textContent = content.title;
    if (message) message.textContent = content.message;
    try {
      if (!force && window.localStorage.getItem(`study-resource-shore-letter:${shoreLetterVersion(latestNotice)}`) === "1") return;
    } catch (_) {}
    modal.classList.remove("is-hidden");
  };
  const schedule = () => { window.clearTimeout(openTimer); openTimer = window.setTimeout(show, 900); };
  document.querySelector("#shoreLetterClose")?.addEventListener("click", close);
  document.querySelector("#shoreLetterAccept")?.addEventListener("click", close);
  modal.addEventListener("click", (event) => { if (event.target === modal) close(); });
  document.addEventListener("study-resource:shore-letter", (event) => { latestNotice = event.detail || SHORE_LETTER_DEFAULT; });
  const letterEntry = document.createElement("button"); letterEntry.type = "button"; letterEntry.className = "exam-letter-entry"; letterEntry.textContent = "读一封上岸信笺 →"; letterEntry.addEventListener("click", () => show(true)); (document.querySelector(".daily-learning-sign") || document.querySelector("#studyCompanion") || document.body).append(letterEntry);
}

function getBeijingSquirrelGreeting() {
  let hour = (new Date().getUTCHours() + 8) % 24;
  try {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Shanghai",
      hour: "numeric",
      hourCycle: "h23"
    }).formatToParts(new Date()).find((item) => item.type === "hour");
    if (part) hour = Number(part.value);
  } catch (_) {}

  if (hour < 5) return ["夜深了，早点休息呀", "资料明天也在，先好好睡一觉", "late-night"];
  if (hour < 9) return ["早上好，今天也稳稳上岸", "先选一份资料开始吧", "greeting"];
  if (hour < 12) return ["上午好，想找什么资料？", "我帮你翻资料柜", "greeting"];
  if (hour < 14) return ["中午好，休息一下再继续", "资料柜已帮你整理好", "greeting"];
  if (hour < 18) return ["下午好，今天进度怎么样？", "需要资料就来找我", "greeting"];
  if (hour < 23) return ["晚上好，今晚也稳稳复习", "我把资料柜守在这里", "greeting"];
  return ["夜深了，早点休息呀", "资料明天也在，先好好睡一觉", "late-night"];
}

function bindResourceSquirrel() {
  const stage = document.querySelector(".resource-squirrel-stage");
  const toggle = document.querySelector("#resourceSquirrelToggle");
  const panel = document.querySelector("#resourceSquirrelPanel");
  const close = panel?.querySelector(".resource-squirrel-close");
  const search = document.querySelector("#resourceSquirrelSearch");
  const quarkSearch = document.querySelector("#resourceSquirrelQuarkSearch");
  const baiduSearch = document.querySelector("#resourceSquirrelBaiduSearch");
  const greeting = document.querySelector("#resourceSquirrelGreeting");
  const greetingNote = document.querySelector("#resourceSquirrelGreetingNote");
  const nestDock = document.querySelector("#resourceSquirrelNestDock");
  const trailResume = document.querySelector("#resourceSquirrelTrailResume");
  const trailTitle = document.querySelector("#resourceSquirrelTrailTitle");

  if (!stage || !toggle || !panel) return;


  let motionTimer = 0;
  let squirrelOffsetX = 0;
  let squirrelDrag = null;
  let squirrelWalkStopTimer = 0;
  let squirrelRestTimer = 0;
  let suppressSquirrelClickUntil = 0;
  const refreshTrailBoard = () => {
    const trail = getSquirrelTrail();
    if (trailTitle) trailTitle.textContent = trail?.title || "最近看过的资料会留在这里";
    if (trailResume) {
      trailResume.disabled = !trail;
      trailResume.title = trail?.title || "";
      trailResume.setAttribute("aria-label", trail ? `继续查看：${trail.title}` : "暂时没有可继续查看的资料");
    }
  };
  const setMotion = (motion = "idle", duration = 0) => {
    if (stage.dataset.studyState) return;
    window.clearTimeout(motionTimer);
    toggle.dataset.squirrelMotion = motion;
    document.body.classList.toggle("is-resource-squirrel-resting", motion === "nest");
    if (nestDock) nestDock.tabIndex = motion === "nest" ? 0 : -1;
    if (motion === "nest") refreshTrailBoard();
    if (duration) motionTimer = window.setTimeout(() => {
      toggle.dataset.squirrelMotion = "idle";
      document.body.classList.remove("is-resource-squirrel-resting");
      if (nestDock) nestDock.tabIndex = -1;
    }, duration);
  };
  const say = (title, note, motion = "idle", duration = 0) => {
    if (stage.dataset.studyState) return;
    if (greeting) greeting.textContent = title;
    if (greetingNote) greetingNote.textContent = note;
    setMotion(motion, duration);
  };
  const scheduleSquirrelRest = (delay = 12000) => {
    if (stage.dataset.studyState) { window.clearTimeout(squirrelRestTimer); return; }
    window.clearTimeout(squirrelRestTimer);
    squirrelRestTimer = window.setTimeout(() => {
      if (panel.hidden && !squirrelDrag && !document.hidden && !stage.dataset.studyState) {
        say("我回书窝歇一会儿", "需要资料时叫我", "nest");
      }
    }, delay);
  };
  const wakeSquirrel = () => {
    window.clearTimeout(squirrelRestTimer);
    if (toggle.dataset.squirrelMotion === "nest") {
      say("我在呢", "书窝里还记着你的资料", "greeting", 1100);
    }
    scheduleSquirrelRest();
  };

  document.addEventListener("squirrel-study-state", (event) => {
    if (!event.detail.active && !stage.dataset.studyState) return;
    window.clearTimeout(motionTimer);
    window.clearTimeout(squirrelRestTimer);
    window.clearTimeout(squirrelWalkStopTimer);
    document.body.classList.remove("is-resource-squirrel-resting");
    if (nestDock) nestDock.tabIndex = -1;
    if (event.detail.active) {
      stage.dataset.studyState = event.detail.status === "paused" ? "paused" : event.detail.phase;
      delete toggle.dataset.squirrelWalk;
      toggle.dataset.squirrelMotion = "idle";
      if (greeting) greeting.textContent = event.detail.text;
      if (greetingNote) greetingNote.textContent = event.detail.phase === "focus" ? "不用急，我一直在旁边" : "让眼睛和肩膀也歇一歇";
    } else {
      delete stage.dataset.studyState;
      say("这一轮辛苦啦", "准备好了，随时再来找我", "idle");
      scheduleSquirrelRest();
    }
  });
  const [greetingText, greetingNoteText, greetingMotion] = getBeijingSquirrelGreeting();
  const lastTrail = getSquirrelTrail();
  if (lastTrail) {
    setMotion("nest");
    if (greeting) greeting.textContent = "书窝里还留着书签";
    if (greetingNote) greetingNote.textContent = "我记得你上次看过的资料";
    window.setTimeout(() => {
      say("上次的资料，帮你留好了。", "从资料足迹继续查看", "greeting", 1700);
      scheduleSquirrelRest();
    }, 820);
  } else {
    say(greetingText, greetingNoteText, greetingMotion, greetingMotion === "late-night" ? 3000 : 1700);
    scheduleSquirrelRest();
  }

  const setOpen = (open, restoreFocus = false) => {
    if (panel.hidden === !open) return;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      window.clearTimeout(squirrelRestTimer);
      search?.focus({ preventScroll: true });
    } else {
      if (restoreFocus) toggle.focus({ preventScroll: true });
      scheduleSquirrelRest();
    }
  };

  const returnToTopFromNest = () => {
    setOpen(false);
    wakeSquirrel();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  nestDock?.addEventListener("click", returnToTopFromNest);
  nestDock?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    returnToTopFromNest();
  });
  trailResume?.addEventListener("click", () => {
    const trail = getSquirrelTrail();
    if (!trail) return;
    wakeSquirrel();
    if (trail.href) {
      window.open(trail.href, "_blank", "noopener");
      return;
    }
    applySearchTerm(trail.title);
  });
  refreshTrailBoard();
  window.addEventListener("pageshow", refreshTrailBoard);
  window.addEventListener("storage", event => { if (event.key === SQUIRREL_NEST_STORAGE_KEY) refreshTrailBoard(); });
  document.addEventListener("study:trail", refreshTrailBoard);

  toggle.addEventListener("click", () => {
    if (performance.now() < suppressSquirrelClickUntil) return;
    wakeSquirrel();
    setOpen(true);
  });
  const finishSquirrelDrag = (event) => {
    if (!squirrelDrag || (event?.pointerId !== undefined && event.pointerId !== squirrelDrag.pointerId)) return;
    const dragged = squirrelDrag.moved;
    squirrelDrag = null;
    toggle.classList.remove("is-squirrel-dragging");
    delete toggle.dataset.squirrelWalk;
    if (dragged) {
      suppressSquirrelClickUntil = performance.now() + 360;
      squirrelWalkStopTimer = window.setTimeout(() => setMotion("idle"), 180);
      scheduleSquirrelRest();
    }
  };
  toggle.addEventListener("pointerdown", (event) => {
    if (stage.dataset.studyState || stage.classList.contains("squirrel-study-nook")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    window.clearTimeout(squirrelWalkStopTimer);
    wakeSquirrel();
    squirrelDrag = { pointerId: event.pointerId, startX: event.clientX, startOffsetX: squirrelOffsetX, moved: false };
    toggle.setPointerCapture?.(event.pointerId);
  });
  toggle.addEventListener("pointermove", (event) => {
    if (!squirrelDrag || event.pointerId !== squirrelDrag.pointerId) return;
    const deltaX = event.clientX - squirrelDrag.startX;
    if (!squirrelDrag.moved && Math.abs(deltaX) < 8) return;
    if (!squirrelDrag.moved) {
      squirrelDrag.moved = true;
      window.clearTimeout(motionTimer);
      setOpen(false);
      toggle.classList.add("is-squirrel-dragging");
    }
    const range = stage.getBoundingClientRect().width;
    squirrelOffsetX = Math.max(-range * .48, Math.min(range * .08, squirrelDrag.startOffsetX + deltaX));
    stage.style.setProperty("--squirrel-drag-x", `${Math.round(squirrelOffsetX)}px`);
    toggle.dataset.squirrelMotion = "walk";
    toggle.dataset.squirrelWalk = deltaX < 0 ? "left" : "right";
  });
  toggle.addEventListener("pointerup", finishSquirrelDrag);
  toggle.addEventListener("pointercancel", finishSquirrelDrag);
  toggle.addEventListener("lostpointercapture", finishSquirrelDrag);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) scheduleSquirrelRest(6000); });
  close?.addEventListener("click", () => setOpen(false, true));
  search?.addEventListener("click", () => {
    setOpen(false);
    const input = document.querySelector("#searchInput");
    resourceSearchExperience.platform = "all";
    say("我来帮你找网盘资料", "夸克和百度结果都会显示", "search", 1250);
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus(), 320);
    window.setTimeout(() => say("资料都在这里啦", "输入课程、老师或关键词试试", "found", 1500), 780);
  });
  const startPlatformSearch = (platform, platformName) => {
    setOpen(false);
    const input = document.querySelector("#searchInput");
    resourceSearchExperience.platform = platform;
    say(`我来帮你找${platformName}资料`, `输入关键词后，只展示${platformName}网盘结果`, "search", 1550);
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus(), 320);
    if (input?.value.trim()) {
      state.query = input.value;
      renderResources();
      renderPanSearchResults();
    }
  };
  quarkSearch?.addEventListener("click", () => startPlatformSearch("quark", "夸克"));
  baiduSearch?.addEventListener("click", () => startPlatformSearch("baidu", "百度"));
  let typingTimer = 0;
  document.querySelector("#searchInput")?.addEventListener("input", (event) => {
    if (!event.target.value.trim()) return;
    wakeSquirrel();
    window.clearTimeout(typingTimer);
    setMotion("search", 700);
    typingTimer = window.setTimeout(() => setMotion("idle"), 780);
  });
  document.querySelector("#heroSearchButton")?.addEventListener("click", () => {
    const input = document.querySelector("#searchInput");
    if (!input?.value.trim()) return;
    say("我正在翻资料柜", "让我看看有哪些资料", "search", 880);
    window.setTimeout(() => {
      const emptyState = document.querySelector(".empty-state");
      const noResults = resourceSearchExperience.platform !== "all"
        ? Boolean(document.querySelector("#panSearchResults .search-smart-empty, #panSearchResults .pan-empty"))
        : emptyState && getComputedStyle(emptyState).display !== "none";
      if (noResults) {
        if (resourceSearchExperience.platform !== "all") {
          const platformName = resourceSearchExperience.platform === "quark" ? "夸克" : "百度";
          say(`这次没有找到${platformName}资料`, "换个老师简称或课程关键词试试看", "empty", 2200);
        } else {
          say("这次没有找到资料", "换个老师简称或关键词试试看", "empty", 2200);
        }
      } else {
        say("找到相关资料啦", "下面的结果已经为你整理好", "found", 1500);
      }
    }, 640);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false, panel.contains(document.activeElement));
  });
  document.addEventListener("click", (event) => {
    if (!stage.contains(event.target)) setOpen(false);
  });
}

// Match the study room's completed rounds and Beijing calendar day.
function bindFocusNote() {
  const label = document.getElementById("focusNoteText");
  const action = document.getElementById("focusNoteAction");
  if (!label || !action) return;
  const invitation = label.textContent, enter = action.textContent;
  const key = "study-room-sessions-v1";
  let rollover;
  function refresh() {
    clearTimeout(rollover);
    const now = new Date();
    const day = now.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
    let rounds = 0, totalMs = 0;
    try {
      const records = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(records)) {
        for (const record of records) {
          if (record?.date !== day || typeof record.subject !== "string" ||
              !Number.isFinite(record.ms) || record.ms <= 0) continue;
          rounds++;
          totalMs += record.ms;
        }
      }
    } catch { /* The invitation works without local storage. */ }
    label.textContent = rounds ? `今日已专注 ${Math.round(totalMs / 60000)} 分钟 · ${rounds} 轮` : invitation;
    action.textContent = rounds ? "继续自习" : enter;
    const elapsedToday = (now.getTime() + 8 * 3600000) % 86400000;
    rollover = setTimeout(refresh, 86400000 - elapsedToday + 100);
  }
  refresh();
  window.addEventListener("storage", e => { if (e.key === key || e.key === null) refresh(); });
  window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
}

bindFocusNote();
renderStudyCompanion();
bindDriftBottleBoard();
bindPeerSearchPulse();
bindShoreLetter();
bindResourceSquirrel();
document.querySelector("#resourceSquirrelFocus")?.addEventListener("click", () => { location.href = "study-room.html"; });
scheduleNonCriticalTask(loadShoreLetter, 700);


// Initialize after all search state is ready.
refreshSearchDiscovery();


// Shared deep link from category pages to the complete site search.
(() => { if (resumeSearch()) return; const query = new URLSearchParams(location.search).get("q"); if (query?.trim()) { state.category = "all"; applySearchTerm(query.trim().slice(0, 200)); } })();
