(() => {
  const base = String(window.STUDY_RESOURCE_API_BASE || '').replace(/\/$/, '');
  if (!base) return;
  const get = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const set = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
  const suppressed = () => get('baidu_survey_done') === '1' || Date.now() - Number(get('baidu_survey_later') || 0) < 7 * 86400000;
  if (suppressed()) return;
  let browserId = get('baidu_survey_browser');
  if (!browserId) { browserId = crypto.randomUUID(); set('baidu_survey_browser', browserId); }
  const dialog = document.createElement('dialog');
  dialog.id = 'baiduSurvey';
  dialog.setAttribute('aria-labelledby', 'baiduSurveyTitle');
  const questions = [['你平时下资料主要用哪个？', ['夸克网盘', '百度网盘', '两个都用']], ['如果百度不再更新，对你影响大吗？', ['影响大，我主要靠百度', '不大，我可以转夸克', '无所谓']], ['你有百度网盘会员吗？', ['有', '没有']]];
  dialog.innerHTML = `<header><h2 id="baiduSurveyTitle">小调查 · 帮我们定个事</h2><button type="button" class="survey-close" aria-label="关闭调查">×</button></header><div class="survey-scroll"><p>百度网盘会员到期了，在纠结要不要续费更新。你的一票决定它去留 👇</p><form>${questions.map(([q, options], i) => `<fieldset><legend>${q}（单选）</legend>${options.map((label, j) => `<label><input type="radio" name="q${i}" value="${j}" required><span>${label}</span></label>`).join('')}</fieldset>`).join('')}<p class="survey-error" role="status" aria-live="polite"></p><div class="survey-actions"><button type="submit" disabled>提交</button><button type="button" class="survey-later">下次再说</button></div><small>不要求昵称、账号或联系方式，仅保存答案、时间及浏览器去重摘要；摘要于调查截止 30 天后删除。</small></form></div>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form'), submit = dialog.querySelector('[type=submit]'), error = dialog.querySelector('.survey-error');
  let busy = false, done = false, previousFocus, poll;
  const answers = () => questions.map((_, i) => { const v = form.querySelector(`input[name=q${i}]:checked`); return v ? Number(v.value) : null; });
  const dismiss = () => { set('baidu_survey_later', Date.now()); dialog.close(); };
  dialog.querySelector('.survey-close').onclick = dismiss;
  dialog.querySelector('.survey-later').onclick = dismiss;
  dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  dialog.addEventListener('close', () => { clearInterval(poll); if (!done) set('baidu_survey_later', Date.now()); previousFocus?.focus?.(); });
  form.addEventListener('change', () => { submit.disabled = busy || answers().includes(null); });
  async function request(options) {
    const response = await fetch(base + '/api/baidu-survey', { cache: 'no-store', signal: AbortSignal.timeout(10000), ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '暂时无法提交，请稍后重试');
    return result;
  }
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (busy || answers().includes(null)) return;
    busy = true; submit.disabled = true; error.textContent = '正在提交…';
    try {
      const result = await request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ browserId, answers: answers() }) });
      if (!result.ok) throw new Error('提交未完成，请重试');
      done = true; set('baidu_survey_done', '1'); clearInterval(poll);
      dialog.querySelector('.survey-scroll').innerHTML = '<p role="status">谢谢！结果会公布在公告里</p>';
      setTimeout(() => dialog.close(), 2000);
    } catch (err) { error.textContent = err.name === 'TimeoutError' ? '网络超时，请重试，已选答案会保留' : err.message; }
    finally { busy = false; submit.disabled = false; }
  });
  const obstructed = () => document.hidden || Array.from(document.querySelectorAll('dialog[open], [aria-modal="true"]')).some(el => el !== dialog && !el.classList.contains('is-hidden') && el.getClientRects().length > 0);
  let quietSince = Date.now();
  async function attempt() {
    if (suppressed()) return;
    if (obstructed()) { quietSince = Date.now(); return setTimeout(attempt, 500); }
    if (Date.now() - quietSince < 3000) return setTimeout(attempt, 500);
    try {
      if (!(await request()).active || suppressed()) return;
      if (obstructed()) { quietSince = Date.now(); return setTimeout(attempt, 500); }
      previousFocus = document.activeElement; dialog.showModal();
      poll = setInterval(async () => { try { if (!busy && !(await request()).active && !done) dialog.close(); } catch (_) {} }, 15000);
    } catch (_) { /* Survey availability must not block homepage use. */ }
  }
  window.addEventListener('storage', () => { if (suppressed() && dialog.open && !busy) dialog.close(); });
  setTimeout(attempt, 3000);
})();
