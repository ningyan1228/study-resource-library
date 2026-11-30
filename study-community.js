(() => {
  const $ = id => document.getElementById(id);
  let toastTimer;
  function toast(message) {
    $('studyToast').textContent = message; $('studyToast').hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('studyToast').hidden = true; }, 4500);
  }
  function month() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 7); }
  let records = [];
  function updatePinecones(supplied) {
    if (Array.isArray(supplied)) records = supplied;
    else { try { const saved = JSON.parse(localStorage.getItem('study-room-sessions-v1') || '[]'); if (Array.isArray(saved)) records = saved; } catch {} }
    const count = records.filter(item => item && typeof item.date === 'string' && item.date.startsWith(month()) && item.ms > 0).length;
    $('pineconeCount').textContent = String(count);
    $('pineconePile').replaceChildren(...Array.from({ length: Math.min(count, 12) }, () => {
      const image = document.createElement('img'); image.src = 'assets/study-pinecone.svg'; image.alt = ''; return image;
    }));
  }
  window.addEventListener('study-round-complete', event => {
    updatePinecones(event.detail.records);
    $('pineconeReward').hidden = false;
    $('pineconeReward').innerHTML = '<span class="squirrel-carrier" aria-hidden="true"></span><span>松鼠抱回一颗松果 · 本月已攒 ' + $('pineconeCount').textContent + ' 颗</span>';
  });
  window.addEventListener('storage', event => { if (event.key === 'study-room-sessions-v1') updatePinecones(); });
  updatePinecones();
  let audio, drumEnabled = false;
  const branches = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const branch = date => Math.floor(((date.getHours() * 60 + date.getMinutes() + 60) % 1440) / 120);
  let lastBranch = branch(new Date());
  function beat() {
    if (!audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(145, start); oscillator.frequency.exponentialRampToValueAtTime(48, start + .5);
    gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(.09, start + .012); gain.gain.exponentialRampToValueAtTime(.0001, start + .8);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(start + .85);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  $('drumToggle').onclick = async () => {
    if (drumEnabled) drumEnabled = false;
    else {
      try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); await audio.resume(); drumEnabled = audio.state === 'running'; if (!drumEnabled) throw new Error(); beat(); }
      catch { toast('浏览器暂不支持声音，时辰文字提醒仍会显示。'); }
    }
    $('drumToggle').setAttribute('aria-pressed', String(drumEnabled));
    $('drumToggle').textContent = drumEnabled ? '更鼓：已开启' : '更鼓：静音';
  };
  function tick() {
    const next = branch(new Date());
    if (next !== lastBranch && !document.hidden) { toast(branches[next] + '时了，喝口水，松松肩。'); if (drumEnabled) beat(); }
    lastBranch = next; updatePinecones();
  }
  setInterval(tick, 15000);
  document.addEventListener('visibilitychange', () => { lastBranch = branch(new Date()); if (!document.hidden) updatePinecones(); });
  const seen = new Set();
  function flash(seatId, applause, mine) {
    if (!applause || seen.has(applause.id)) return;
    seen.add(applause.id); if (seen.size > 200) seen.delete(seen.values().next().value);
    const seat = [...document.querySelectorAll('[data-seat]')].find(node => node.dataset.seat === seatId);
    if (!seat) return;
    const lantern = document.createElement('span'); lantern.className = 'seat-applause'; lantern.textContent = '🏮'; lantern.setAttribute('aria-hidden', 'true'); seat.append(lantern); setTimeout(() => lantern.remove(), 3200);
    if (mine) toast('有位同学为你点了一盏灯，一起继续加油。');
  }
  window.studyCommunity = {
    toast, flash,
    update(data, ownSeat) {
      const goal = data.community;
      if (goal) {
        $('communityHours').textContent = (goal.totalSeconds / 3600).toFixed(2);
        $('communityGoal').textContent = String(goal.goalSeconds / 3600);
        $('academyLights').classList.toggle('is-lit', goal.lit);
        $('communityCaption').textContent = goal.lit ? '今日书院已点亮 · 谢谢每一位认真学习的你' : '全馆一起攒专注，为书院点灯 · 每日零点（北京时间）重启';
        $('communityFill').style.width = Math.min(100, goal.totalSeconds / goal.goalSeconds * 100) + '%';
        $('academyLights').setAttribute('aria-label', '全馆今日专注 ' + (goal.totalSeconds / 3600).toFixed(2) + ' 小时，目标 ' + goal.goalSeconds / 3600 + ' 小时' + (goal.lit ? '，书院已点亮' : ''));
      }
      for (const seat of data.seats || []) flash(seat.seatId, seat.applause, seat.seatId === ownSeat);
    }
  };
})();
