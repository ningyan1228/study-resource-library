// New Year's letter. The browser clock is compared to fixed China Standard Time boundaries.
(() => {
  'use strict';
  const midnight = Date.parse('2027-01-01T00:00:00+08:00');
  const end = Date.parse('2027-01-04T00:00:00+08:00');
  const painting = document.querySelector('.view-picker')?.parentElement;
  if (!painting || Date.now() >= end || document.querySelector('.ny-mail')) return;

  const wishes = [
    ['愿你写过的每一页，', '都带你靠近心里的岸。'],
    ['愿你在某个平常的清晨，', '等来那句「恭喜上岸」。'],
    ['愿你合上书时心里有底，', '走进考场时眼里有光。'],
    ['愿你也有很多个夜晚，', '不用赶路，只管看烟花。'],
    ['愿你的名字，', '出现在你反复翻看的那张名单上。'],
    ['愿你有勇气奔赴山海，', '也有闲心，喝一杯热茶。'],
    ['愿你报喜的电话打出去时，', '那头的人比你先笑出声。']
  ];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = 'new-year-2027.css?v=1';
  sheet.onload = install;
  document.head.append(sheet);

  const mail = document.createElement('button');
  mail.type = 'button';
  mail.className = 'ny-mail';
  mail.setAttribute('aria-haspopup', 'dialog');
  mail.setAttribute('aria-label', '拆开小松鼠寄来的 2027 新年贺卡');
  mail.innerHTML = '<span aria-hidden="true"><i></i><b>新年有信</b></span>';

  let dialog, caption, timer, display, save, launch, illustration, imageUrl;
  let index = 0, revision = 0, clock, stage, entered = false;
  let revealAt = 0, release, closing, firstOpen = true, finalePending = false;
  let lettering;
  let lastTime = Date.now();

  // The existing window animation preference also applies here.
  function still() {
    return reduced.matches || Boolean(painting.querySelector('.window-air[hidden]'));
  }
  function motionChanged() {
    const calm = still();
    mail.classList.toggle('ny-still', calm);
    if (!dialog) return;
    dialog.classList.toggle('ny-still', calm);
    dialog.querySelector('.ny-sky').disabled = calm;
    launch.lastElementChild.textContent = calm ? '换一句祝福' : '放一束烟花';
    if (calm) {
      stage.stop();
      dialog.classList.remove('ny-arriving');
    }
  }

  function install() {
    if (Date.now() >= end) return;
    const air = painting.querySelector('.window-air');
    if (air) observer.observe(air, { attributes: true, attributeFilter: ['hidden'] });
    motionChanged();
    painting.append(mail);
    mail.addEventListener('click', openCard);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    reduced.addEventListener('change', motionChanged);
    tick();
  }
  const observer = new MutationObserver(motionChanged);

  function expire() {
    mail.remove();
    observer.disconnect();
    document.removeEventListener('visibilitychange', tick);
    window.removeEventListener('pageshow', tick);
    reduced.removeEventListener('change', motionChanged);
    if (dialog?.open) dialog.close();
    dialog?.remove();
    sheet.remove();
  }

  // A closed letter has no ticking countdown. Wake only at the next boundary.
  function tick() {
    clearTimeout(clock);
    const now = Date.now();
    const crossed = lastTime < midnight && now >= midnight;
    lastTime = now;
    if (document.hidden) { stage?.stop(); return; }
    if (now >= end) { expire(); return; }
    let delay = (now < midnight ? midnight : end) - now;
    if (dialog?.open) {
      if (now < midnight) {
        const seconds = Math.ceil((midnight - now) / 1000);
        timer.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map(n => String(n).padStart(2, '0')).join(':');
        caption.replaceChildren('距新年还有', timer);
        delay = (midnight - now - 1) % 1000 + 1;
      } else {
        const firstMinute = now < midnight + 60000;
        caption.textContent = firstMinute ? '新年第一束烟花，送给你' : '来自窗边的小松鼠';
        if (firstMinute) delay = midnight + 60000 - now;
        if (crossed && now - midnight < 10000) {
          finalePending = !entered;
          if (!still() && entered) stage.show(true);
          dialog.querySelector('.ny-sr').textContent = '零点到了，2027 新年快乐！' + wishes[index].join('');
        }
      }
    } else if (crossed && now - midnight < 10000 && !still()) {
      mail.firstElementChild.animate?.(
        [{ transform:'rotate(3deg)' }, { transform:'rotate(-8deg) scale(1.1)' },
         { transform:'rotate(10deg)' }, { transform:'rotate(3deg)' }],
        { duration:1200, easing:'ease-in-out', iterations:2 }
      );
    }
    clock = setTimeout(tick, Math.max(10, delay));
  }

  function makeDialog() {
    dialog = document.createElement('dialog');
    dialog.id = 'ny27';
    dialog.setAttribute('aria-label', '2027 新年快乐');
    dialog.setAttribute('aria-describedby', 'ny27Message');
    dialog.innerHTML = `
      <button type="button" class="ny-close" aria-label="关闭新年贺卡">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <figure class="ny-print">
        <img width="1120" height="1400" alt="">
        <div class="ny-loading" role="status">正在拆信…</div>
        <canvas aria-hidden="true"></canvas>
        <i class="ny-glint" hidden></i>
        <button type="button" class="ny-sky" aria-label="在夜空点亮一束烟花"></button>
        <figcaption class="ny-sr" id="ny27Message" aria-live="polite"></figcaption>
      </figure>
      <div class="ny-foot">
        <p class="ny-caption"></p>
        <div class="ny-actions">
          <button type="button" disabled autofocus>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m4 20 8-8m0-4V3m3 6 3.5-3.5M16 12h5m-6 3 3.5 3.5M8 12H3m6-3L5.5 5.5"/>
              <path d="M20 2v3m-1.5-1.5h3M7 15v3m-1.5-1.5h3" stroke-width="1.2"/>
            </svg><span>放一束烟花</span>
          </button>
          <a download="2027-小松鼠的新年贺卡.jpg">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 15v4a2 2 0 002 2h12a2 2 0 002-2v-4"/></svg>
            <span>保存贺卡</span>
          </a>
        </div>
      </div>
      <div class="ny-intro" aria-hidden="true">
        <div class="ny-envelope">
          <i class="ny-flap"></i>
          <span class="ny-note">致努力的你</span>
          <i class="ny-fold"></i>
          <i class="ny-wax">✦</i>
        </div>
      </div>`;
    document.body.append(dialog);
    timer = document.createElement('time');
    timer.setAttribute('role','timer');
    caption = dialog.querySelector('.ny-caption');
    display = dialog.querySelector('img');
    launch = dialog.querySelector('.ny-actions button');
    save = dialog.querySelector('.ny-actions a');
    stage = fireworkStage(dialog.querySelector('canvas'));
    dialog.querySelector('.ny-sky').onclick = event => {
      if (!entered || still()) return;
      const box = event.currentTarget.getBoundingClientRect();
      const x = event.detail ? (event.clientX-box.left)*1120 / box.width : 560;
      const y = event.detail ? (event.clientY-box.top)*700 / box.height : 300;
      stage.show(false, false, {x,y});
    };
    launch.onclick = () => {
      index = (index + 1) % wishes.length;
      showPrint();
      if (!still()) stage.show();
    };
    dialog.querySelector('.ny-close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      revision++;
      clearTimeout(release);
      entered = false;
      finalePending = false;
      stage.stop();
      if (mail.isConnected) tick();
      // Let the native exit transition finish before releasing the JPEG.
      closing = setTimeout(() => {
        if (imageUrl) URL.revokeObjectURL(imageUrl);
        imageUrl = '';
        save.removeAttribute('href');
        display.removeAttribute('src');
      }, 300);
    });
  }

  async function loadArt() {
    const image = new Image();
    image.src = 'assets/window-desk/sparkler-2027.avif';
    // A slow font must never keep the envelope closed. On a failed image
    // request the canvas can also paint a simple sky, then retry on next use.
    if ('FontFace' in window && !lettering) {
      const font = new FontFace('WindowLetter', 'url("assets/fonts/window-letter-2027.woff")');
      lettering = font.load().then(face => document.fonts.add(face)).catch(() => {});
    }
    const limited = (job, ms) => new Promise(resolve => {
      const handle = setTimeout(resolve, ms);
      job.then(result => { clearTimeout(handle); resolve(result); });
    });
    const [art] = await Promise.all([
      limited(image.decode().then(() => image, () => null), 5200),
      lettering && limited(lettering, 1600)
    ]);
    return art;
  }

  function openCard() {
    if (Date.now() >= end) { tick(); return; }
    if (!dialog) makeDialog();
    if (dialog.open) return;
    clearTimeout(closing);
    motionChanged();
    const unpack = firstOpen && !still();
    firstOpen = false;
    dialog.classList.toggle('ny-first',unpack);
    dialog.classList.toggle('ny-arriving',unpack);
    revealAt = performance.now() + (unpack ? 980 : 0);
    dialog.querySelector('.ny-loading').hidden = Boolean(imageUrl);
    dialog.querySelector('.ny-loading').textContent = '正在拆信…';
    dialog.querySelector('.ny-glint').hidden = true;
    launch.disabled = true;
    const now = Date.now();
    finalePending = now >= midnight && now < midnight + 60000;
    dialog.showModal();
    tick();
    showPrint();
  }

  // The display and the downloadable JPEG use the very same pixels. The
  // illustration, lettering and full-size export are loaded only after a click.
  async function showPrint() {
    const turn = ++revision;
    const wish = wishes[index];
    const current = () => turn === revision && dialog.open;
    const loading = dialog.querySelector('.ny-loading');
    const message = dialog.querySelector('.ny-sr');
    message.textContent = wish.join('');
    save.removeAttribute('href');
    try {
      illustration ||= loadArt();
      const art = await illustration;
      if (!current()) return;
      if (!art) illustration = null;
      const card = document.createElement('canvas');
      card.width = 1120;
      card.height = 1400;
      drawKeepsake(card.getContext('2d'), art, wish);
      const file = await new Promise(resolve => card.toBlob(resolve, 'image/jpeg', .95));
      if (!current()) return;
      if (!file) throw Error('image export');
      const next = URL.createObjectURL(file);
      const decoded = new Image();
      decoded.src = next;
      try { await decoded.decode(); } catch { URL.revokeObjectURL(next); throw Error('image decode'); }
      if (!current()) { URL.revokeObjectURL(next); return; }
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = next;
      display.src = next;
      save.href = next;
      loading.hidden = true;
      display.alt = art ? '雪夜里，围红围巾的小松鼠在书桌上点亮仙女棒，远处的烟花照亮了小镇。' : '星空下的 2027 新年烟花';
      dialog.querySelector('.ny-glint').hidden = !art;
    } catch {
      if (!current()) return;
      loading.textContent = '新年快乐！' + wish.join('');
      loading.hidden = false;
    } finally {
      if (current() && !entered) {
        release = setTimeout(() => {
          if (!current()) return;
          entered = true;
          dialog.classList.remove('ny-arriving');
          launch.disabled = false;
          if (!still() && !document.hidden) stage.show(finalePending, true);
          finalePending = false;
        }, Math.max(0,revealAt-performance.now()));
      }
    }
  }

  // Coordinates are in a 1120 × 1400 print, independent of the screen's pixel density.
  function drawKeepsake(ctx, art, lines) {
    if (art) ctx.drawImage(art, 0, 0, 1120, 1400);
    else {
      const dusk = ctx.createLinearGradient(0,0,0,1400);
      dusk.addColorStop(0,'#071938');
      dusk.addColorStop(.7,'#254573');
      dusk.addColorStop(1,'#c27748');
      ctx.fillStyle = dusk;
      ctx.fillRect(0,0,1120,1400);
      for (let n = 0; n < 110; n++) star(ctx,n*157%1110,n*n*79%1370,2+n%4,'#ffeabc90');
      for (const x of [230,730,950]) {
        for (let n = 0; n < 56; n++) {
          const angle = n * Math.PI/28, r = 80+n*37%155;
          star(ctx, x+Math.sin(angle)*r, 835+x*.24+Math.cos(angle)*r, 6, '#ffdb8b');
        }
      }
    }
    const gold = ctx.createLinearGradient(0,65,0,284);
    gold.addColorStop(0,'#f4bd6e');
    gold.addColorStop(.25,'#fff0ba');
    gold.addColorStop(.52,'#ffda87');
    gold.addColorStop(.72,'#fff1bd');
    gold.addColorStop(1,'#edaf5c');

    // Hand-lettered, connected brush figures with a small star in the counter.
    const two = new Path2D('M12 54C13 29 51 1 91 3C133 5 138 38 116 66C100 87 63 112 22 140C56 128 99 166 135 128Q125 164 87 165C66 165 34 145 8 161Q-2 165 1 150C38 112 104 69 101 31C99 4 47 11 31 42C57 49 32 82 16 69Q11 64 12 54Z');
    const zero = new Path2D('M9 104C19 43 63-8 99 5C147 20 112 127 65 156C25 181 1 155 9 104ZM34 120C26 186 79 148 99 71C116 2 85-4 59 43C48 63 38 96 34 120Z');
    const seven = new Path2D('M13 12Q52 -2 102 7Q128 11 146 2L149 11C99 69 73 138 60 179Q58 188 51 186Q25 177 36 153C57 109 91 63 125 25C89 42 39 13 3 42Q-1 44 1 37Z');
    function figure(path,x,y) {
      ctx.save();
      ctx.translate(x,y);
      ctx.fill(path,'evenodd');
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = gold;
    ctx.shadowColor = '#ffac5052';
    ctx.shadowBlur = 21;
    figure(two,279,91); figure(zero,417,74);
    figure(two,550,66); figure(seven,696,59);
    star(ctx,484,158,23,'#ffe5a3');
    star(ctx,264,184,13,'#ffda87');
    star(ctx,851,152,17,'#fff3bf');
    star(ctx,814,179,5,'#ffdb9e');
    ctx.restore();
    ctx.save();
    ctx.shadowColor = '#071637';
    ctx.shadowBlur = 16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    function textLine(text,size,space,y,color) {
      ctx.font = size+'px WindowLetter, "STKaiti", "KaiTi", "Songti SC", serif';
      ctx.fillStyle = color;
      const letters = [...text];
      const total = (letters.length-1)*(size+space);
      const edge = /[，。]$/.test(text) ? size*.32 : 0;
      letters.forEach((c,i)=>ctx.fillText(c,560-total/2+i*(size+space)+edge,y));
    }
    textLine('新年快乐',82,18,365,'#ffe5aa');
    for (const side of [-1,1]) {
      ctx.save();ctx.translate(560,334);ctx.scale(side,1);
      ctx.fillStyle = '#ffe49c';
      ctx.fill(new Path2D('M220 0Q257 -4 310 0Q255 4 220 0'));
      star(ctx,256,0,11,'#ffdf96');
      ctx.restore();
    }
    textLine(lines[0],44,3,461,'#fff6df');
    textLine(lines[1],44,3,533,'#fff6df');
    ctx.restore();
  }

  function star(ctx,x,y,r,color) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(r,r);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0,-1);
    for (let i=0; i<4; i++) {
      ctx.quadraticCurveTo(.075,-.075,1,0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();ctx.restore();
  }

  // The sparkler is at (548,682) in the painting. A rising ember splits into
  // short-lived shells. Positions depend on elapsed time, even on a slow phone.
  function fireworkStage(canvas) {
    const ctx = canvas.getContext('2d');
    let frame = 0, sequence = 0;
    const colors = [
      ['#fff6ce','#ffd279','#ffa95c'],
      ['#fff4d8','#ffa391','#ff736b'],
      ['#edfffe','#98e5ef','#ffdf94']
    ];
    function stop() {
      if (!ctx) return;
      cancelAnimationFrame(frame);
      frame = 0;
      ctx.clearRect(0,0,1120,812);
    }
    function glow(x,y,r,tint,alpha) {
      const halo = ctx.createRadialGradient(x,y,0,x,y,r);
      halo.addColorStop(0,'#fff4c4');
      halo.addColorStop(.13,tint);
      halo.addColorStop(1,tint+'00');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = halo;
      ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    function shell(x,y,r,offset,hue) {
      const palette = colors[hue%colors.length];
      const flight = 490 + Math.random()*180;
      const sparks = Array.from({length:74},(_,i) => {
        const angle = (i+Math.random()*.7)*Math.PI*2/74;
        const v = r*(i%3 ? .82+Math.random()*.33 : .45+Math.random()*.34);
        return {
          vx:v*Math.cos(angle), vy:v*Math.sin(angle), width:2.4+Math.random()*3.3,
          life:1.13+Math.random()*.88, phase:Math.random()*15, tint:palette[i%3]
        };
      });
      return { x,y,r,offset,flight,palette,sparks };
    }
    function lightArc(s,t) {
      const point = u => ({
        x:548+(s.x-548)*u, y:682+(s.y-682)*(1-(1-u)**2)
      });
      const u = 1-(1-t)**1.45;
      for(let i=0;i<18;i++) {
        const p = u-i*.014;
        if (p < 0) break;
        const a = point(p), b = point(Math.max(p-.016,0));
        ctx.globalAlpha = (18-i)/20;
        ctx.strokeStyle = s.palette[i<5 ? 0 : 1];
        ctx.lineWidth = 1+(18-i)*.23;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        ctx.fillStyle=s.palette[1];
        ctx.fillRect(a.x+i*Math.sin(7*i)*.65,a.y+i*.7,2.5,2.5);
      }
      const p = point(u);
      glow(p.x,p.y,26,s.palette[1],.88);
      ctx.globalAlpha=1;
      star(ctx,p.x,p.y,10,'#fff2c8');
    }
    function blossom(s,t) {
      if (t<.4) glow(s.x,s.y,s.r*.42,s.palette[1],.59*(1-t/.4));
      const reach = 1-Math.exp(-3.1*t);
      const trail = Math.max(0, t-.32-.14*t);
      const behind = 1-Math.exp(-3.1*trail);
      const middle = (reach+behind)*.5;
      for (const p of s.sparks) {
        if(t>p.life) continue;
        const x=s.x+p.vx*reach, y=s.y+p.vy*reach+58*t*t;
        const a=s.x+p.vx*behind, b=s.y+p.vy*behind+58*trail*trail;
        const fade=(1-t/p.life)**.8;
        const mx=s.x+p.vx*middle, my=s.y+p.vy*middle+58*trail*trail;
        ctx.strokeStyle=p.tint;
        ctx.lineWidth=p.width*fade*.82;
        ctx.globalAlpha=fade*.63;
        ctx.beginPath();ctx.moveTo(a,b);ctx.quadraticCurveTo(mx,my,x,y);ctx.stroke();
        const flicker = Math.sin(t*24+p.phase);
        ctx.globalAlpha=fade*(.84+.16*flicker);
        ctx.fillStyle=p.tint;
        ctx.fillRect(x-2,y-2,p.width+1.8,p.width+1.8);
        if(flicker>.83) {
          glow(x,y,13,p.tint,fade*.52);
          ctx.globalAlpha=fade;
          star(ctx,x,y,p.width*2.2,'#fff9d4');
        }
        if (t>.18 && t<1.1) {
          ctx.globalAlpha=fade*.71;
          ctx.fillRect(a,b+1,2.8,2.8);
          ctx.fillRect((a+2*mx+x)*.25,(b+2*my+y)*.25,3,3);
        }
      }
    }
    function show(finale = false, first = false, target = null) {
      if (!ctx || document.hidden || still()) return;
      stop();
      // Cap drawing cost independently of the high-resolution downloadable card.
      canvas.width = Math.min(1120,Math.ceil(canvas.clientWidth*Math.min(2,devicePixelRatio||1)));
      canvas.height = Math.ceil(canvas.width*812/1120);
      ctx.setTransform(canvas.width/1120,0,0,canvas.height/812,0,0);
      ctx.globalCompositeOperation='lighter';
      ctx.lineCap='round';
      const swap = sequence++%2;
      const shells = target ? [shell(target.x,target.y,185,0,sequence)] : [
        shell(swap?160:940,swap?290:200,160,0,first?0:sequence),
        shell(swap?935:151,swap?190:340,162,385,first?1:sequence+1)
      ];
      if (finale) shells.push(
        shell(745,96,151,770,1),shell(268,124,184,1130,0),
        shell(921,402,176,1460,2),shell(126,390,146,1820,0),
        shell(571,139,243,2270,0)
      );
      const start=performance.now();
      const draw = time => {
        const elapsed=time-start;
        ctx.clearRect(0,0,1120,812);
        let active=false;
        for (const s of shells) {
          const age=elapsed-s.offset;
          if (age>s.flight+2020) continue;
          active=true;
          if (age<0) continue;
          if (age<s.flight) lightArc(s,age/s.flight);
          else blossom(s,(age-s.flight)/1000);
        }
        frame=active?requestAnimationFrame(draw):0;
      };
      frame=requestAnimationFrame(draw);
    }
    return {show,stop};
  }
})();
