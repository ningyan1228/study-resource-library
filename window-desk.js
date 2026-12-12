// Window light shares the site's original dark/light switch and saved preference.
(() => {
  const root = document.documentElement;
  const picker = document.querySelector('.view-picker');
  const theme = document.getElementById('themeToggle');
  const greeting = document.querySelector('.hello');
  const roomGreeting = document.querySelector('.room-hello');
  const roomMessages = {
    day: '窗边有个空位，坐下来一起学吧。',
    autumn: '窗外的柿子熟了，今天也一起学一会儿。',
    night: '灯还亮着，安心做完手里这道题吧。'
  };
  const messages = {
    day: '靠窗的位置给你留着，备考资料也整理好了。',
    autumn: '窗外的柿子熟了，坐下来慢慢学吧。',
    night: '外面下雨了，给你留了盏灯。'
  };
  let daylight = 'day';
  try { if (localStorage.getItem('studyWindowDay') === 'autumn') daylight = 'autumn'; } catch {}
  function sync() {
    const dark = root.dataset.theme === 'dark';
    const scene = dark ? 'night' : daylight;
    root.dataset.view = scene;
    if (greeting) greeting.textContent = messages[scene];
    if (roomGreeting) roomGreeting.textContent = roomMessages[scene];
    for (const b of picker.children) b.setAttribute('aria-pressed', String(scene === b.dataset.view));
    theme.setAttribute('aria-label', dark ? '切换浅色' : '切换深色');
    document.querySelector('meta[name="theme-color"]').content = dark ? '#20262b' : daylight === 'autumn' ? '#fff8ed' : '#fcf9f2';
  }
  theme.addEventListener('click', sync);
  picker.addEventListener('click', e => {
    const scene = e.target.closest('button')?.dataset.view;
    if (!scene) return;
    if (scene !== 'night') {
      daylight = scene;
      try { localStorage.setItem('studyWindowDay', scene); } catch {}
    }
    if ((scene === 'night') !== (root.dataset.theme === 'dark')) theme.click();
    else sync();
  });
  sync();
  function restore() {
    try {
      daylight = localStorage.getItem('studyWindowDay') === 'autumn' ? 'autumn' : 'day';
      const dark = localStorage.getItem('studyResourceTheme') === 'dark';
      if (dark !== (root.dataset.theme === 'dark')) theme.click();
    } catch {}
    sync();
  }
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
  window.addEventListener('storage', e => {
    if (e.key === 'studyWindowDay' || e.key === 'studyResourceTheme') restore();
  });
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
