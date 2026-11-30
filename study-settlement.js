(() => {
  const key = 'study-room-sessions-v1';
  const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  let memory = [], latest = null, unsaved = false;
  function entries() {
    if (unsaved) return memory;
    try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value.filter(x => x && Number.isFinite(x.ms) && x.ms > 0 && typeof x.subject === 'string') : []; }
    catch { return memory; }
  }
  function summary() {
    const list = entries().filter(x => x.date === day()), totals = new Map();
    for (const item of list) totals.set(item.subject, (totals.get(item.subject) || 0) + item.ms);
    return { date: day(), generatedAt: Date.now(), active: false, completed: list.length, totalMs: list.reduce((sum, x) => sum + x.ms, 0), items: [...totals].map(([subject, ms]) => ({ subject, ms })), completionOnly: true };
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'study-settlement';
  dialog.setAttribute('aria-labelledby', 'settlementTitle');
  dialog.innerHTML = '<h2 id="settlementTitle">这一轮，辛苦了</h2><p id="settlementTask"></p><div class="settlement-stats"><p>本轮专注<strong id="settlementRound"></strong></p><p>今日累计<strong id="settlementTotal"></strong></p></div><div id="pineconeReward" class="pinecone-reward" hidden></div><p id="settlementNote" role="status"></p><div class="settlement-actions"><button id="settlementExport" type="button">生成学习卡片</button><button id="settlementClose" type="button">休息一下</button></div>';
  document.body.append(dialog);
  const node = id => document.getElementById(id);
  node('settlementClose').onclick = () => dialog.close();
  dialog.addEventListener('close', () => document.getElementById('pomodoroStart').focus({ preventScroll: true }));
  node('settlementExport').onclick = async () => {
    const button = node('settlementExport'); button.disabled = true;
    try { await window.exportSquirrelStudyCard(latest || summary()); }
    catch { node('settlementNote').textContent = '卡片生成失败，请重试；学习记录仍保留在本机。'; }
    finally { button.disabled = false; }
  };
  function show(round, saved = true) {
    latest = summary();
    node("pineconeReward").hidden = true;
    node('settlementTitle').textContent = round ? '这一轮，辛苦了' : '今日专注小结';
    node('settlementTask').textContent = round ? round.subject : '保持专注，慢慢上岸。';
    node('settlementRound').textContent = round ? `${round.ms / 60000} 分钟` : '—';
    node('settlementTotal').textContent = `${(latest.totalMs / 3600000).toFixed(2)} 小时`;
    node('settlementNote').textContent = saved ? `今日完成 ${latest.completed} 轮 · 按完成日期（北京时间）累计。记录仅存本浏览器，清理浏览器数据会删除记录。` : '浏览器未能保存记录，本次暂存；请先导出卡片，刷新后可能丢失。';
    if (!dialog.open) dialog.showModal();
  }
  window.studySettlement = {
    complete(seconds, subject) {
      const round = { id: crypto.randomUUID(), date: day(), completedAt: Date.now(), ms: seconds * 1000, subject };
      memory = [...entries(), round]; let saved = true;
      try { localStorage.setItem(key, JSON.stringify(memory)); } catch { saved = false; unsaved = true; }
      show(round, saved);
      window.dispatchEvent(new CustomEvent("study-round-complete", { detail: { records: memory } }));
    },
    show: () => show(null, !unsaved)
  };
  document.getElementById('focusSummary').onclick = () => show(null, !unsaved);
})();
