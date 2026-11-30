/* Title-first civil-service classification. No batch label implies a subject. */
((root, factory) => { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.CivilResourceRules = api; })(typeof window === 'object' ? window : globalThis, () => {
  const groups = ['综合资料','行测·职测','申论','公基·时政·常识','真题·模考复盘','事业单位','面试','专项考试'];
  const civil = /公考|考公|国考|省考|国省|公务员|行测|职测|申论|公基|事业单位|事业编|事考|三支一扶|军队文职|公安|公专|辅警|选调|遴选|社区工作者|大学生村官/;
  const other = /考研|法考|司法考试|教资|教招|教师资格|教师招聘|教师面试|特岗|中职|会计|注会|注册会计|软考|软件设计师|软件测评师|专四|专八|四六级|四级英语|六级英语|英语四级|英语六级|计算机等级|普通话|执业药师|护士资格|电视剧|电影|音乐|小说/;
  const practice = /真题|模考|复盘/;
  const aptitude = /行测|职测|言语|数量|数资|资料分析|判断推理|逻辑判断|图形推理|图推|数推|数字推理|科学推理|科推|类比|定义判断|速算|逻辑填空|片段阅读|选词填空|成语/;
  const general = /公基|公共基础|时政|常识|政治理论|政治素养|求是|四中全会|政府工作报告/;
  const interview = /面试|结构化|无领导/;
  const specialist = /三支一扶|三支|军队文职|公安|公专|辅警|警考|选调|遴选|社区工作者|社工考试|大学生村官|行政执法|金融管理局/;
  const institutions = /事业单位|事业编|事考|综应|综合应用|综[ABCDEＡＢＣＤＥ甲乙丙丁]/i;
  const nonCivilSection = /教招|教资|电子书|法考|影视|考研|会计/;
  function subject(text) {
    // Joint subjects are genuine collections, not exclusively either subject.
    if ((/申论/.test(text) && (aptitude.test(text) || interview.test(text))) || (aptitude.test(text) && interview.test(text))) return groups[0];
    if (practice.test(text)) return groups[4];
    if (interview.test(text)) return groups[6];
    if (/申论/.test(text)) return groups[2];
    if (general.test(text)) return groups[3];
    if (aptitude.test(text)) return groups[1];
    if (institutions.test(text)) return groups[5];
    if (specialist.test(text)) return groups[7];
    return null;
  }
  function classify(item) {
    const title = String(item.title || '').normalize('NFKC');
    const section = String(item.section || '');
    if (other.test(title) && !civil.test(title)) return null;
    const direct = subject(title);
    if (direct) return direct;
    if (civil.test(title)) return groups[0];
    if (nonCivilSection.test(section)) return null;
    // Batch placeholders never decide the subject. Retain ambiguous entries.
    const meaningful = /批量|后台新增|其他类别|未分类/.test(section) ? '' : section;
    return subject(meaningful) || groups[0];
  }
  function key(raw) { try { const u = new URL(raw); u.hash = ''; return u.href.replace(/\/$/, ''); } catch { return ''; } }
  function timestamp(item) { return Math.max(...['updatedAt','createdAt','addedAt'].map(field => Date.parse(item[field]) || 0)); }
  function collect(staticItems, extraItems = [], hiddenUrls = []) {
    const hidden = new Set(hiddenUrls.map(key)), byUrl = new Map();
    let rejected = 0;
    for (const raw of [...staticItems, ...extraItems]) {
      if (!raw || typeof raw.title !== 'string' || !raw.title.trim()) { rejected++; continue; }
      let url; try { url = new URL(raw.url); } catch { rejected++; continue; }
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password || !['pan.baidu.com','pan.quark.cn'].includes(url.hostname)) { rejected++; continue; }
      const canonical = key(raw.url); if (hidden.has(canonical)) continue;
      const previous = byUrl.get(canonical);
      if (!previous) byUrl.set(canonical, { ...raw });
      else {
        const newer = timestamp(raw) >= timestamp(previous) ? raw : previous, older = newer === raw ? previous : raw;
        const merged = { ...older, ...newer };
        for (const field of ['title','section','context','code']) if (!merged[field]) merged[field] = older[field];
        byUrl.set(canonical, merged);
      }
    }
    const items = [], excluded = [];
    for (const raw of byUrl.values()) {
      const group = classify(raw); if (!group) { excluded.push(raw); continue; }
      const url = new URL(raw.url), platform = url.hostname === 'pan.baidu.com' ? 'baidu' : 'quark';
      const code = typeof raw.code === 'string' && raw.code.trim() ? raw.code.trim() : platform === 'baidu' ? url.searchParams.get('pwd') || '' : '';
      items.push({ ...raw, group, platform, code, source: platform === 'baidu' ? '百度' : '夸克' });
    }
    return { items, excluded, rejected, validTotal: byUrl.size };
  }
  return { groups, classify, collect };
});
