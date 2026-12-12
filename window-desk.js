// Window light shares the site's original dark/light switch and saved preference.
(() => {
  const root = document.documentElement;
  const picker = document.querySelector('.view-picker');
  const theme = document.getElementById('themeToggle');
  const greeting = document.querySelector('.hello');
  const roomGreeting = document.querySelector('.room-hello');
  // In preview sheet order, five thumbnails per row.
  const views = {
    day: ['晴窗', '靠窗的位置给你留着，来坐一会儿吧。', '窗边有个空位，坐下来一起学吧。'],
    sunrise: ['日出', '天刚亮，陪你翻开今天的第一页。', '第一缕晨光落在桌上，早安。'],
    spring: ['春樱', '花开了，一起读几页书吧。', '窗外樱花开了，来读几页书吧。'],
    coast: ['海边晨读', '海风吹开了书页，早安。', '听着海浪，慢慢读完这一页。'],
    bamboo: ['竹林听雨', '雨落在竹叶上，屋里有一杯热茶。', '窗外沙沙的雨声，正好陪你读书。'],
    autumn: ['秋日', '窗外的柿子熟了，坐下来慢慢学吧。', '窗外的柿子熟了，今天也一起学一会儿。'],
    osmanthus: ['桂花小院', '院子里桂花开了，来窗边坐坐吧。', '桂花香飘进来了，今天想学点什么？'],
    snow: ['初雪', '窗外下雪了，进来暖暖手吧。', '窗外落雪了，热茶和书都在桌上。'],
    night: ['雨夜', '外面下雨了，给你留了盏灯。', '灯还亮着，安心做完手里这道题吧。'],
    firefly: ['夏夜萤火', '窗外有萤火，桌上有暖灯。', '今晚还有小小的萤火虫陪你。']
  };
  const order = Object.keys(views);
  const isNight = id => id === 'night' || id === 'firefly';
  const chosen = { light: 'day', dark: 'night' };
  const label = document.getElementById('sceneLabel');
  let gallery;

  function sync() {
    const dark = root.dataset.theme === 'dark';
    const scene = dark ? chosen.dark : chosen.light;
    root.dataset.view = scene;
    const [name, hello, roomHello] = views[scene];
    label.textContent = name;
    if (greeting) greeting.textContent = hello;
    if (roomGreeting) roomGreeting.textContent = roomHello;
    if (gallery) {
      for (const tile of gallery.querySelectorAll('[data-view]')) {
        tile.setAttribute('aria-pressed', String(tile.dataset.view === scene));
      }
    }
    theme.setAttribute('aria-label', dark ? '切换浅色' : '切换深色');
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
  }

  function selectView(id) {
    const mode = isNight(id) ? 'dark' : 'light';
    chosen[mode] = id;
    try { localStorage.setItem(isNight(id) ? 'studyWindowNight' : 'studyWindowDay', id); } catch {}
    if (root.dataset.theme !== mode) theme.click();
    else sync();
  }

  function restore() {
    try {
      const saved = localStorage.getItem('studyWindowDay');
      const light = saved === 'sunset' ? 'sunrise' : saved;
      chosen.light = order.includes(light) && !isNight(light) ? light : 'day';
      chosen.dark = localStorage.getItem('studyWindowNight') === 'firefly' ? 'firefly' : 'night';
      const dark = localStorage.getItem('studyResourceTheme') === 'dark';
      if (dark !== (root.dataset.theme === 'dark')) theme.click();
    } catch {}
    sync();
  }

  function openGallery() {
    if (!gallery) {
      gallery = document.createElement('dialog');
      gallery.className = 'scene-gallery';
      gallery.setAttribute('aria-labelledby', 'galleryTitle');
      gallery.innerHTML = `<header><h2 id="galleryTitle">换个窗景</h2>
        <button type="button" aria-label="关闭">×</button></header>
        <div class="scene-grid">${order.map((id, i) => `
          <button type="button" data-view="${id}">
            <span aria-hidden="true" style="background-position:${i % 5 * 25}% ${Math.floor(i / 5) * 100}%"></span>
            ${views[id][0]}
          </button>`).join('')}</div>`;
      document.body.append(gallery);
      gallery.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button && event.target !== gallery) return;
        gallery.close();
        if (button?.dataset.view) selectView(button.dataset.view);
      });
      sync();
    }
    gallery.showModal();
    gallery.querySelector('[aria-pressed=true]').focus();
  }

  theme.addEventListener('click', sync);
  picker.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.classList.contains('scene-open')) return openGallery();
    const next = order.indexOf(root.dataset.view) + Number(button.dataset.shift);
    selectView(order[(next + order.length) % order.length]);
  });
  restore();
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => {
    if (['studyWindowDay', 'studyWindowNight', 'studyResourceTheme', null].includes(event.key)) restore();
  });

  // The journal is open by default. Load its desk illustration only near the viewport.
  const nook = document.querySelector('.nook-body');
  if (nook && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      nook.classList.toggle('nearby', entry.isIntersecting);
    }, { rootMargin: '120px' });
    observer.observe(nook);
  } else nook?.classList.add('nearby');

  // Keep only explicitly submitted queries, never keystrokes or link credentials.
  const key = 'study-desk-recent-v1';
  const shelf = document.getElementById('lastTerms');
  if (!shelf) return;
  let terms = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(saved)) terms = saved.filter(t => typeof t === 'string' && t.length <= 60).slice(0, 4);
  } catch {}
  function display() {
    shelf.replaceChildren();
    if (!terms.length) {
      shelf.textContent = '常用的公考资料放在这里，点一下就能找。';
      return;
    }
    for (const term of terms) {
      const button = document.createElement('button');
      button.dataset.suggest = term;
      button.textContent = term;
      shelf.append(button);
    }
    const clear = document.createElement('button');
    clear.textContent = '清空';
    clear.className = 'forget';
    clear.onclick = () => {
      terms = [];
      try { localStorage.removeItem(key); } catch {}
      display();
    };
    shelf.append(clear);
  }
  document.addEventListener('study:submitted', e => {
    const term = e.detail;
    if (typeof term !== 'string' || term.length > 60 || /https?:|提取码|密码|pwd=/i.test(term)) return;
    terms = [term, ...terms.filter(item => item !== term)].slice(0, 4);
    try { localStorage.setItem(key, JSON.stringify(terms)); } catch {}
    display();
  });
  display();
})();
