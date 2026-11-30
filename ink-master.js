/* Approved ink painting composition. Real controls are moved, never duplicated. */
(() => {
 const $=s=>document.querySelector(s); const main=$('#top'); if(!main)return;
 document.body.classList.add('ink-master');
 const stage=document.createElement('div');stage.className='ink-stage';main.prepend(stage);
 const motto=document.createElement('img');motto.className='ink-mountain-motto-art';motto.src='assets/ink-mountain-motto.webp';motto.alt='世上无难事，只要肯登攀。';motto.width=840;motto.height=310;const inscription=document.createElement('figure');inscription.className='ink-mountain-motto';inscription.append(motto);const attribution=document.createElement('figcaption');attribution.innerHTML='—— 毛主席<br>《水调歌头·重上井冈山》';inscription.append(attribution);stage.append(inscription);
 const hero=$('.hero-copy'), notice=$('.hero-live-panel'), directory=$('#resourceSections'), focus=$('#focusCompanion'), reading=$('.reading-corner');
 stage.append(hero,notice,directory,focus,reading);
 const h=hero.querySelector('h1');h.textContent='';const image=document.createElement('img');image.src='assets/ink-brush-heading.webp';image.alt='备考资料，一搜即达。';image.width=960;image.height=480;h.append(image);
 const subtitle=hero.querySelector('h1+p');if(subtitle)subtitle.textContent='少一点翻找，多一点专注。';
 const tools=document.createElement('details');tools.className='ink-extra-tools';const summary=document.createElement('summary');summary.textContent='资料工具 · 收藏 / 需求 / 更新';tools.append(summary);for(const e of hero.querySelectorAll('.hero-actions,.hero-support-toolbar'))tools.append(e);hero.append(tools);
 const settings=document.createElement('details');settings.className='ink-focus-settings';settings.innerHTML='<summary>学习内容与时长⌄</summary><div class="ink-focus-settings-body"></div>';const body=settings.lastElementChild;
 for(const selector of ['.focus-subject-row','#focusSubjectHint','.focus-presets','#focusEnd','.focus-export-row','#focusTodayDetails']){const el=focus.querySelector(selector);if(el)body.append(el)}
 const closeSettings=document.createElement('button');closeSettings.type='button';closeSettings.className='ink-focus-close';closeSettings.textContent='收起 ×';closeSettings.setAttribute('aria-label','关闭学习设置');body.prepend(closeSettings);
 const dismissSettings=()=>{settings.open=false;};
 closeSettings.addEventListener('click',()=>{dismissSettings();settings.querySelector('summary').focus();});
 document.addEventListener('click',event=>{if(settings.open&&!settings.contains(event.target)&&!event.target.closest('#focusPrimary'))dismissSettings();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&settings.open){event.preventDefault();dismissSettings();settings.querySelector('summary').focus();}});
 focus.append(settings);focus.querySelector('#focusPrimary').addEventListener('click',()=>{if(!$('#focusSubject').value){settings.open=true;$('#focusSubject').focus()}},true);
 const more=document.createElement('details');more.className='ink-more-services';more.innerHTML='<summary>备考手札 <span>倒计时 · 常用入口 · 学习打卡</span> ＋</summary>';main.append(more);more.append(tools);
 for(const sel of ['#studyCompanion','#featuredResources','.quick-panel','#studyCheckinBar']){const el=$(sel);if(el)more.append(el)}
 const guide=more.querySelector('.quick-panel h2');if(guide)guide.textContent='初来书房，先读一份使用指南。';
 const old=$('.hero');if(old)old.hidden=true;
 const search=$('#panSearchResults');if(search)stage.after(search);
 const legal=$('#disclaimer');if(legal)main.append(legal);
 const obs=new MutationObserver(()=>document.body.classList.toggle('ink-filtered',!directory.querySelector('#overview')));obs.observe(directory,{childList:true});
 window.renderInkOverview=sections=>{
 const descriptions=['全站资源总览，快速查找','国考省考，一站备考','教师招聘 · 教师资格备考','法考资料 · 课程 · 题库','各类书籍，拓展阅读','考研资料 · 经验 · 复习规划','初中高级 · 注会等资料','各类考试，分类查阅','纪录片 · 公开课 · 精选影视'];
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return `<section class="section-block overview-block ink-directory" id="overview" data-section="overview"><header class="ink-directory-heading"><span aria-hidden="true">藏</span><h2>资料目录</h2><i aria-hidden="true"></i></header><div class="overview-grid">${sections.map((s,i)=>`<button class="ink-directory-item" type="button" data-overview-filter="${esc(s.id)}"><span class="ink-category-icon icon-${i}" aria-hidden="true"></span><span class="ink-category-copy"><strong>${esc(s.title)}</strong><small>${descriptions[i]||esc(s.description)}</small></span><span class="ink-category-arrow" aria-hidden="true">→</span></button>`).join('')}</div></section>`;
 };
 document.documentElement.classList.remove('ink-layout-pending');
})();


(() => {
 const button=document.querySelector('#focusPrimary');if(!button)return;
 const sync=()=>button.dataset.inkSymbol=button.textContent.includes('暂停')?'Ⅱ':'▶';
 sync();new MutationObserver(sync).observe(button,{childList:true,characterData:true,subtree:true});
})();

