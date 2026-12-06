(() => {
  const autoOpenUntil = Date.parse('2026-12-13T23:00:00+08:00');
  const autoOpenDelay = 3000;
  const autoCloseDelay = 3000;
  const dialog = document.createElement('dialog');
  dialog.id = 'examLetter';
  dialog.setAttribute('aria-labelledby', 'examLetterTitle');
  dialog.innerHTML = `
    <form method="dialog">
      <button class="exam-letter-close" aria-label="关闭考后祝福" autofocus>×</button>
      <small class="exam-letter-kicker">省考辛苦了 · 给努力到最后的你</small>
      <h2 id="examLetterTitle">走出考场，<br>先给自己一个拥抱。</h2>
      <div class="exam-letter-copy">
        <p>从清晨的背诵到深夜的刷题，你认真走过的每一步，都算数。今天，终于可以放下笔，好好吃顿饭，睡个安稳觉。</p>
        <p>无论此刻是轻松，还是有一点遗憾，都别急着用几道题否定自己。想核对答案时再来看，先让自己歇一歇。</p>
        <p class="exam-letter-wish">愿你的坚持迎来好消息，<br>愿接下来的路，走得从容，也走得坚定。</p>
      </div>
      <div class="exam-answer-card exam-answer-link">
        <strong>2027 省考真题及答案（126小联考）</strong>
        <div class="exam-answer-platforms">
          <a href="https://pan.quark.cn/s/d957ee3fa2a2" target="_blank" rel="noopener noreferrer">夸克网盘 ↗</a>
          <a href="https://pan.baidu.com/s/1OhriYmENF8iX3BjJJLa-tA?pwd=h9xn" target="_blank" rel="noopener noreferrer">百度网盘 ↗</a>
          <span class="exam-answer-code">提取码 h9xn</span>
        </div>
      </div>
      <p class="exam-answer-note">分享资料供复盘参考，请以官方发布为准。</p>
      <div class="exam-letter-sign">小松鼠和学习资源库，<br>继续陪你走下一程。<span class="exam-letter-squirrel" aria-hidden="true"></span></div>
      <button class="exam-letter-accept">收下祝福，先好好休息</button>
      <p class="exam-letter-poem">春风得意马蹄疾，一日看尽长安花</p>
    </form>`;
  document.body.append(dialog);
  let returnFocus;
  let shownOnThisVisit = false;
  let autoCloseTimer;
  const open = () => {
    if (dialog.open) return;
    returnFocus = document.activeElement;
    dialog.showModal();
    shownOnThisVisit = true;
  };
  dialog.addEventListener('close', () => {
    clearTimeout(autoCloseTimer);
    returnFocus?.focus?.();
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  document.addEventListener('click', event => { if(event.target.closest('[data-exam-answer]')) open(); });
  const attempt = () => {
    if (shownOnThisVisit || Date.now() >= autoOpenUntil) return;
    if (document.hidden || document.querySelector('dialog[open], .shore-letter-modal:not(.is-hidden)')) { setTimeout(attempt, 1500); return; }
    open();
    autoCloseTimer = setTimeout(() => dialog.close(), autoCloseDelay);
  };
  if (Date.now() < autoOpenUntil) setTimeout(attempt, autoOpenDelay);
})();
