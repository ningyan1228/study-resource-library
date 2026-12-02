const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const QUESTIONS = [
  ['你平时下资料主要用哪个？', ['夸克网盘', '百度网盘', '两个都用']],
  ['如果百度不再更新，对你影响大吗？', ['影响大，我主要靠百度', '不大，我可以转夸克', '无所谓']],
  ['你有百度网盘会员吗？', ['有', '没有']]
];
module.exports = function (dir, now = Date.now) {
  const file = path.join(dir, 'baidu-survey.json');
  let state;
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    state = { enabled: true, startedAt: now(), salt: crypto.randomBytes(32).toString('hex'), votes: [] };
    persist(state);
  }
  function persist(next) {
    fs.writeFileSync(file + '.tmp', JSON.stringify(next));
    fs.renameSync(file + '.tmp', file);
    state = next;
  }
  const digest = value => crypto.createHmac('sha256', state.salt).update(value).digest('hex');
  function status() {
    const endsAt = state.startedAt + 14 * 86400000;
    return { enabled: state.enabled, active: state.enabled && now() < endsAt && state.votes.length < 300, startedAt: state.startedAt, endsAt, total: state.votes.length };
  }
  function submit(raw) {
    if (!raw || !/^[a-f0-9-]{32,36}$/i.test(raw.browserId || '') || !Array.isArray(raw.answers) || raw.answers.length !== 3 || raw.answers.some((v, i) => !Number.isInteger(v) || v < 0 || v >= QUESTIONS[i][1].length)) {
      return { code: 400, ok: false, error: '请完整选择三题后提交' };
    }
    const id = digest(raw.browserId);
    if (state.votes.some(v => v.id === id)) return { code: 200, ok: true, duplicate: true };
    if (!status().active) return { code: 409, ok: false, error: '本次调查已结束或暂停，谢谢关注' };
    persist({ ...state, votes: [...state.votes, { id, answers: raw.answers, submittedAt: now() }] });
    return { code: 201, ok: true };
  }
  function render() {
    const s = status(), total = s.total;
    const percent = n => total ? (n / total * 100).toFixed(1) : '0.0';
    const dependent = state.votes.filter(v => [1, 2].includes(v.answers[0]) && v.answers[1] === 0);
    const time = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
    return `<section class="survey-dashboard" id="baidu-survey" aria-label="百度需求调查">
      <div class="survey-heading"><div><span class="dashboard-eyebrow">用户需求 · 实时统计</span><h2>百度需求调查</h2><p>了解用户的网盘选择，为资料更新提供依据。</p></div><span class="survey-status">${s.active ? '● 正在收集' : '○ 已暂停或结束'}</span></div>
      <div class="survey-summary"><div class="survey-progress" style="--progress:${Math.min(100,total/300*100)}%" role="img" aria-label="已收集 ${total} 份，目标 300 份"><div><strong>${total}</strong><span>份有效反馈</span></div></div><div class="survey-summary-text"><h3>收集进度 <b>${(total/300*100).toFixed(1)}%</b></h3><p>目标 300 份 · 满 14 天或 300 份自动结束</p><p>开始：${time(s.startedAt)}<br>截止：${time(s.endsAt)}</p></div><form class="survey-control" method="post" action="/admin/baidu-survey"><label><input type="checkbox" name="enabled" ${s.enabled ? 'checked' : ''}> 启用调查</label><small>暂停不会清空已有统计</small><button type="submit">保存设置</button></form></div>
      <div class="survey-charts">${QUESTIONS.map(([q, options], i) => `<article class="survey-chart"><div class="chart-kicker">问题 0${i+1}</div><h3>${q}</h3>${options.map((label,j)=>{const count=state.votes.filter(v=>v.answers[i]===j).length;return `<div class="survey-bar-row"><div><span>${label}</span><strong>${count} 票 <small>${percent(count)}%</small></strong></div><div class="survey-bar-track" aria-hidden="true"><i style="width:${percent(count)}%;--bar-color:var(--chart-${j})"></i></div></div>`;}).join('')}${total?'':'<p class="survey-empty">暂无反馈，收到投票后自动更新。</p>'}</article>`).join('')}
      <article class="survey-chart dependency-card"><div class="chart-kicker">交叉分析</div><h3>依赖百度的用户</h3><div class="dependency-number"><strong>${dependent.length}</strong><span>人 · 占全部 ${percent(dependent.length)}%</span></div><p>使用百度或两个都用，且认为停止更新影响大。</p><div class="dependency-detail"><span>其中没有百度会员</span><strong>${dependent.filter(v=>v.answers[2]===1).length} 人</strong></div></article></div>
      <div class="survey-footnote"><span>最近提交：${total?time(state.votes[total-1].submittedAt):'暂无'}</span><span>按浏览器去重，不代表严格的一人一票。去重摘要在调查截止 30 天后删除，答案统计保留。</span></div></section>`;

  }
  function prune() {
    if (now() >= status().endsAt + 30 * 86400000 && state.votes.some(v => v.id)) persist({ ...state, votes: state.votes.map(({ id, ...vote }) => vote) });
  }
  prune();
  const timer = setInterval(prune, 3600000); timer.unref();
  return { status, submit, render, setEnabled(enabled) { persist({ ...state, enabled }); } };
};
