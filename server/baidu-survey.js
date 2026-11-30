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
    return `<section class="panel" id="baidu-survey"><h2>百度需求调查</h2><p>${s.active ? '收集中' : '已暂停或结束'} · 总参与人数：${total} / 300</p><p>开始：${new Date(s.startedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} · 截止：${new Date(s.endsAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</p><form method="post" action="/admin/baidu-survey"><label><input type="checkbox" name="enabled" ${s.enabled ? 'checked' : ''}> 启用调查（满 14 天或 300 票仍自动结束）</label><button type="submit">保存开关</button></form>${QUESTIONS.map(([q, options], i) => `<h3>${q}</h3>${options.map((label, j) => { const count = state.votes.filter(v => v.answers[i] === j).length; return `<p>${label}：${count} 票（${percent(count)}%）</p>`; }).join('')}`).join('')}<h3>百度依赖用户</h3><p>使用百度或两个都用，且不更新影响大：${dependent.length} 人（占全部 ${percent(dependent.length)}%）；其中无百度会员：${dependent.filter(v => v.answers[2] === 1).length} 人。</p><p>最近提交：${total ? new Date(state.votes[total - 1].submittedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '暂无'}</p><small>按浏览器去重，不代表严格的一人一票。去重摘要在调查截止 30 天后删除，答案统计保留。</small></section>`;
  }
  function prune() {
    if (now() >= status().endsAt + 30 * 86400000 && state.votes.some(v => v.id)) persist({ ...state, votes: state.votes.map(({ id, ...vote }) => vote) });
  }
  prune();
  const timer = setInterval(prune, 3600000); timer.unref();
  return { status, submit, render, setEnabled(enabled) { persist({ ...state, enabled }); } };
};
