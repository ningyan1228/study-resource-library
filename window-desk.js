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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = picker.parentElement;
  let gallery;
  // A handful of compositor animations, confined to the window. No extra art,
  // image requests, timers or animation loops when the painting is offscreen.
  const air = document.createElement('span');
  air.className = 'window-air';
  air.setAttribute('aria-hidden','true');
  hero.append(air);
  let breeze = true, onscreen = true;
  const effects = {day:'glow',sunrise:'glow',coast:'sparkle',spring:'petal',osmanthus:'petal',
    snow:'snow',autumn:'leaf',bamboo:'rain',night:'rain',firefly:'firefly'};
  const amounts = {glow:1,sparkle:4,petal:4,snow:9,leaf:3,rain:10,firefly:6};
  function animateWindow() {
    const type = effects[root.dataset.view];
    const enabled = breeze && !reduced.matches;
    air.hidden = !enabled;
    air.classList.toggle('paused', !onscreen || document.hidden || Boolean(gallery?.open));
    if (enabled && air.dataset.effect !== type) {
      air.dataset.effect = type;
      const particles = Array.from({length:amounts[type]},(_,i)=>{
        const part = document.createElement('i');
        part.style.cssText = `--x:${7+(i*47+16)%86}%;--y:${9+(i*37+21)%69}%;--phase:-${(i*2.19+1.7).toFixed(2)}s;--pace:${(1+i%4*.22).toFixed(2)};--size:${.7+(i%3)*.19}`;
        return part;
      });
      air.replaceChildren(...particles);
    }
    if (gallery) {
      const control=gallery.querySelector('.air-control input');
      control.checked=enabled;
      control.disabled=reduced.matches;
      gallery.querySelector('.air-control span').textContent=reduced.matches ? '系统已减弱动态' : '窗景微动';
    }
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry])=>{
    onscreen = entry.isIntersecting;
    animateWindow();
  }).observe(hero);
  reduced.addEventListener('change',animateWindow);
  document.addEventListener('visibilitychange',animateWindow);

  // Keep the old painting in place until the selected responsive asset has decoded.
  // The CSS is still the single source of truth for image names and framing.
  let previousArt, paintId = 0;
  function holdScene() {
    if (previousArt || reduced.matches || !hero.animate) return;
    const art = getComputedStyle(hero, '::before');
    if (art.backgroundImage === 'none') return;
    previousArt = document.createElement('span');
    previousArt.setAttribute('aria-hidden', 'true');
    previousArt.className = 'previous-scene';
    for (const prop of ['backgroundImage', 'backgroundPosition', 'backgroundSize', 'backgroundRepeat',
      'borderRadius', 'maskImage', 'width', 'height', 'left', 'top']) {
      previousArt.style[prop] = art[prop];
    }
    hero.prepend(previousArt);
  }

  async function dissolve() {
    const layer = previousArt;
    if (!layer) return;
    const id = ++paintId;
    const url = getComputedStyle(hero, '::before').backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
    if (url && !reduced.matches) {
      const image = new Image();
      image.src = url;
      try { await image.decode(); } catch { /* The CSS background still has a paper fallback. */ }
    }
    if (id !== paintId) return;
    previousArt = null;
    if (!reduced.matches) {
      const fade = layer.animate({ opacity: [1, 0] }, {duration: 460, easing: 'ease-in-out'});
      await fade.finished.catch(() => {});
    }
    layer.remove();
  }

  function sync() {
    const dark = root.dataset.theme === 'dark';
    const scene = dark ? chosen.dark : chosen.light;
    if (root.dataset.view !== scene) holdScene();
    root.dataset.view = scene;
    animateWindow();
    if (previousArt) dissolve();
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
      breeze = localStorage.getItem('studyWindowBreeze') !== 'off';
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
        <label class="air-control"><span>窗景微动</span><input type="checkbox" role="switch"></label>
        <button type="button" aria-label="关闭">×</button></header>
        <div class="scene-grid">${order.map((id, i) => `
          <button type="button" data-view="${id}">
            <span aria-hidden="true" style="background-position:${i % 5 * 25}% ${Math.floor(i / 5) * 100}%"></span>
            ${views[id][0]}
          </button>`).join('')}</div>`;
      document.body.append(gallery);
      gallery.querySelector('.air-control input').onchange = event => {
        breeze = event.target.checked;
        try { localStorage.setItem('studyWindowBreeze',breeze?'on':'off'); } catch {}
        animateWindow();
      };
      gallery.addEventListener('close', animateWindow);
      gallery.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button && event.target !== gallery) return;
        gallery.close();
        if (button?.dataset.view) selectView(button.dataset.view);
      });
      sync();
    }
    gallery.showModal();
    animateWindow();
    gallery.querySelector('[aria-pressed=true]').focus();
  }

  // Capture the old palette before the shared theme handler switches the room artwork.
  theme.addEventListener('click', holdScene, true);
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
    if (['studyWindowDay', 'studyWindowNight', 'studyResourceTheme', 'studyWindowBreeze', null].includes(event.key)) restore();
  });

  // Horizontal gestures on the painting never intercept vertical page scrolling.
  let start;
  hero.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && !event.target.closest('button,a,input,form,.hero-search,.view-picker') &&
      !document.body.classList.contains('submitted-search') ? event.touches[0] : null;
  }, {passive:true});
  hero.addEventListener('touchend', event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 58 && Math.abs(dx) > 2 * Math.abs(dy)) {
      picker.querySelector(dx < 0 ? '[data-shift="1"]' : '[data-shift="-1"]').click();
    }
  }, {passive:true});
  hero.addEventListener('touchcancel', () => { start = null; }, {passive:true});

  function bindNavigation() {
    const nav = document.getElementById('sectionNav');
    if (!nav || !window.ResizeObserver) return;
    const line = document.createElement('i');
    line.className = 'nav-stroke';
    line.setAttribute('aria-hidden','true');
    nav.append(line);
    const current = () => nav.querySelector('.nav-link[aria-current]') || nav.querySelector('summary');
    function pointTo(link) {
      const x = link.getBoundingClientRect().left + link.offsetWidth / 2 - nav.getBoundingClientRect().left;
      line.style.transform = 'translateX(' + (x - 13) + 'px) rotate(-4deg)';
    }
    const preview = event => {
      const link = event.target.closest('.nav-link,summary');
      if (link) pointTo(link);
    };
    nav.addEventListener('pointerover', preview);
    nav.addEventListener('focusin', preview);
    nav.addEventListener('pointerleave', () => pointTo(current()));
    nav.addEventListener('focusout', () => pointTo(current()));
    new ResizeObserver(() => pointTo(current())).observe(nav);
    pointTo(current());
  }
  bindNavigation();

  // Restrict pull-to-dismiss to the top edge. Respect cancel handlers (busy forms,
  // survey dismissal and native modal focus restoration) just as Escape does.
  const narrow = matchMedia('(max-width:700px)');
  const sheetSelector = 'dialog[open],.section-modal-card,.search-welcome-card,.shore-letter-card';
  let drag;
  function finishPull(cancelled) {
    if (!drag) return;
    const { dialog, distance } = drag;
    drag = null;
    dialog.removeEventListener('touchmove', movePull);
    dialog.classList.remove('pulling');
    dialog.style.removeProperty('--pull-distance');
    if (cancelled || distance < 70) return;
    if (!dialog.matches('dialog')) {
      dialog.querySelector('.section-modal-close,.search-welcome-close,.shore-letter-close')?.click();
      return;
    }
    if (!dialog.open) return;
    if (dialog.requestClose) dialog.requestClose();
    else if (dialog.dispatchEvent(new Event('cancel',{cancelable:true}))) dialog.close();
  }
  document.addEventListener('touchstart', event => {
    if (drag) finishPull(true);
    if (!narrow.matches || event.touches.length !== 1) return;
    const dialog = event.target.closest(sheetSelector);
    if (!dialog || dialog.scrollTop > 0 || event.target.closest('button,input,select,textarea,a,label,summary')) return;
    const {clientX:x,clientY:y} = event.touches[0];
    const dy = y - dialog.getBoundingClientRect().top;
    if (dy >= 0 && dy < 62) {
      drag = {dialog,x,y,distance:0};
      dialog.addEventListener('touchmove', movePull, {passive:false});
    }
  }, {passive:true});
  function movePull(event) {
    if (!drag) return;
    const {dialog,x,y} = drag;
    const dy = event.touches[0].clientY - y;
    if (!dialog.matches(sheetSelector) || dy < 0 || Math.abs(event.touches[0].clientX - x) > dy || !event.cancelable)
      return finishPull(true);
    event.preventDefault();
    drag.distance = dy;
    if (!reduced.matches) {
      dialog.classList.add('pulling');
      dialog.style.setProperty('--pull-distance', Math.min(160, dy * .8) + 'px');
    }
  }
  document.addEventListener('touchend', () => finishPull(false), {passive:true});
  document.addEventListener('touchcancel', () => finishPull(true), {passive:true});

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
    if (typeof term !== 'string' || term.length > 60 || /https?:|提取码|密码|口令|pwd=|token|password/i.test(term)) return;
    terms = [term, ...terms.filter(item => item !== term)].slice(0, 4);
    try { localStorage.setItem(key, JSON.stringify(terms)); } catch {}
    display();
  });
  display();
})();
