(() => {
  const key = 'study-guokao-2027-after-exam-seen-v1';
  const dialog = document.createElement('dialog');
  dialog.id = 'examLetter';
  dialog.setAttribute('aria-labelledby', 'examLetterTitle');
  dialog.innerHTML = `<form method="dialog"><button class="exam-letter-close" aria-label="关闭考后祝福" autofocus>×</button><small class="exam-letter-kicker">国考辛苦了 · 给努力到最后的你</small><h2 id="examLetterTitle">走出考场，<br>先给自己一个拥抱。</h2><div class="exam-letter-copy"><p>从清晨的背诵到深夜的刷题，你认真走过的每一步，都算数。今天，终于可以放下笔，好好吃顿饭，睡个安稳觉。</p><p>无论此刻是轻松，还是有一点遗憾，都别急着用几道题否定自己。想核对答案时再来看，先让自己歇一歇。</p><p class="exam-letter-wish">愿你的坚持迎来好消息，<br>愿接下来的路，走得从容，也走得坚定。</p></div><a class="exam-answer-link" href="https://pan.quark.cn/s/e732e35dee44" target="_blank" rel="noopener noreferrer"><strong>2027 国考真题及答案</strong><span>打开夸克网盘 ↗</span></a><p class="exam-answer-note">分享资料供复盘参考，请以官方发布为准。</p><div class="exam-letter-sign">小松鼠和学习资源库，<br>继续陪你走下一程。<span class="exam-letter-squirrel" aria-hidden="true"></span></div><button class="exam-letter-accept">收下祝福，先好好休息</button><p class="exam-letter-poem">春风得意马蹄疾，一日看尽长安花</p></form>`;
  document.body.append(dialog);
  let returnFocus;
  const remember = () => { try { localStorage.setItem(key, '1'); } catch (_) {} };
  const open = () => { if (dialog.open) return; returnFocus = document.activeElement; dialog.showModal(); };
  dialog.addEventListener('close', () => { remember(); returnFocus?.focus?.(); });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.querySelector('.exam-answer-link').addEventListener('click', remember);
  const entry = document.createElement('button');
  entry.type = 'button'; entry.className = 'exam-letter-entry'; entry.textContent = '国考真题及答案'; entry.addEventListener('click', open);
  (document.querySelector('.hero-copy .hero-actions') || document.querySelector('.hero-copy')).append(entry);
  const attempt = () => {
    try { if (localStorage.getItem(key)) return; } catch (_) {}
    if (document.hidden || document.querySelector('dialog[open], .shore-letter-modal:not(.is-hidden)')) { setTimeout(attempt, 1500); return; }
    open();
  };
  setTimeout(attempt, 2000);
})();
