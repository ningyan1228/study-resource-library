// Run with Node, Playwright and a local Chromium. No external requests or writes.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const root=path.resolve(__dirname,'..');
const origin='https://study.local.test';
const room=require('../server/study-room-presence')();
const url=(id,platform)=>platform==='baidu'?'https://pan.baidu.com/s/'+id+'?pwd=x9w2':'https://pan.quark.cn/s/'+id;
const entry=(id,title,platform='quark',section='申论')=>({
  id,title,platform,section,group:'申论',source:platform==='quark'?'夸克':'百度',
  url:url(id,platform),code:platform==='baidu'?'x9w2':''
});
const catalog=[
  entry('alpha','申论 双盘专练'),entry('beta','申论 双盘专练','baidu'),
  entry('extra','申论 双盘专练','baidu'),entry('gamma','申论 单盘合集','baidu'),
  entry('year','2027 申论笔记','baidu'),entry('old','2026 申论真题')
];
const empty={ok:true,active:false,enabled:false,ranking:[],linkCare:[],items:[],hiddenUrls:[],letter:{active:false}};
let browser;

(async()=>{
  browser=await chromium.launch({headless:true,executablePath:process.env.TEST_BROWSER_PATH || undefined});
  for(const width of [320,390,1440]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce',isMobile:width<700,hasTouch:width<700});
    page.setDefaultTimeout(6000);
    const errors=[], assigned=[], categoryRequests=[];
    let indexRequests=0, disconnected=true, conflict=true, roomOffline=false;
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.dismiss());
    const L=key=>page.locator(key).first();
    const search=async term=>{const field=L('#searchInput');await field.fill(term);await field.press('Enter')};
    const fits=async label=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
    await page.addInitScript(()=>{
      window.copies=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copies.push(value)}});
      document.addEventListener('click',e=>{if(e.target.closest('a[target="_blank"]'))e.preventDefault()},true);
    });
    await page.route('**/*',async route=>{
      const request=route.request(), address=new URL(request.url()), file=address.pathname;
      const json=(value,status=200)=>route.fulfill({status,json:value,headers:{'access-control-allow-origin':'*'}});
      if(file==='/pan-search-data.js'){
        indexRequests++;
        if(disconnected)return route.abort('failed');
        return route.fulfill({body:'window.PAN_SEARCH_DATA='+JSON.stringify({items:catalog,totals:{}}),contentType:'text/javascript'});
      }
      if(file==='/api/pan-links'&&disconnected)return route.abort('failed');
      if(file==='/api/resource-categories'){
        categoryRequests.push(address.search);
        return json({ok:true,categories:{civil:catalog},groups:{civil:['申论']},includesResourceDates:true});
      }
      if(file==='/api/study-room/presence'){
        if(roomOffline) return route.abort('failed');
        const values=request.postDataJSON();
        if(values.seatId && values.activityState==='idle')assigned.push(values.seatId);
        if(values.seatId && conflict){
          conflict=false;return json({ok:false,code:'SEAT_TAKEN',error:'刚被选走'},409);
        }
        return json({ok:true,...room.refresh(values)});
      }
      if(file.startsWith('/api/'))return json(empty);
      if(address.origin!==origin) return route.abort();
      if(/\.(css|js|html)$/.test(file)&&/^\/[\w-]+\.\w+$/.test(file)){
        if(file.endsWith('.html')){
          const html=require('node:fs').readFileSync(path.join(root,file),'utf8');
          return route.fulfill({body:html.replaceAll('https://study-resource-api.gjsx.uno',origin),contentType:'text/html'});
        }
        return route.fulfill({path:path.join(root,file)});
      }
      return route.fulfill({status:204,body:''});
    });
    await page.goto(origin+'/index.html');
    assert.equal(indexRequests,0);
    await search('申论');
    await L('[data-retry-search]').waitFor();
    assert.equal(await page.locator('.resource-request-empty').count(),0);
    disconnected=false;
    await L('[data-retry-search]').click();
    await L('.pan-result-list .paired').waitFor();
    assert.equal(await L('#searchInput').inputValue(),'申论');
    assert.equal(await page.locator('.pan-result-list > article').count(),4);
    assert.equal(await page.locator('.pan-result-actions>a').count(),catalog.length);
    const pair=L('.paired');
    assert.equal(await pair.locator('h4').count(),1);
    assert.equal(await pair.locator('.edition').count(),2);
    await L('.same-title-links summary').click();
    assert.equal(await L('.same-title-links .pan-result-actions a').getAttribute('href'),catalog[2].url);
    await L('.same-title-links summary').click();
    const baidu=pair.locator('.edition').filter({hasText:'百度网盘'});
    await baidu.locator('.pan-result-actions>a').click();
    await baidu.locator('.pan-result-actions>[data-copy-url]').click();
    assert.equal(await page.evaluate(()=>window.copies.at(-1)),catalog[1].url+'\n提取码：x9w2');
    await baidu.locator('[data-resource-favorite]').click();
    await fits('pair');
    await L('[data-search-platform="quark"]').click();
    await search('单盘合集');
    await L('[data-recover-platform="baidu"]').waitFor();
    assert.equal(await page.locator('#panSearchResults [data-resource-request]').count(),0);
    await L('[data-recover-platform="baidu"]').click();
    assert.equal(await L('.pan-result-actions>a').getAttribute('href'),catalog[3].url);
    if(width<=700){
      await L('.search-tune').click();
      await L('.reading-filters [data-search-platform=all]').click();
      await L('.reading-filters .primary').click();
    }
    await L('.pan-clear-button').click();
    await L('#searchInput').click();
    await L('#recentSearchPanel [data-suggest="申论"]').click();
    await L('[data-open-favorites]').click();
    await L('[data-collection-source]').selectOption('quark');
    assert.equal(await page.locator('.personal-favorite-card').count(),0);
    await L('[data-collection-source]').selectOption('baidu');
    assert.equal(await page.locator('.personal-favorite-card').count(),1);
    await L('[data-preferred-pan]').selectOption('baidu');
    await L('[data-collection-view=recent]').click();
    assert.equal(await L('.personal-favorite-open').getAttribute('href'),catalog[1].url);
    assert(!await page.evaluate(()=>/https?:|pwd=|x9w2/.test(localStorage.getItem('study-desk-opened-v1'))));
    await L('[data-clear-recent]').click();await L('[data-clear-recent]').click();
    assert.equal(await page.locator('.personal-favorite-card').count(),0);
    await L('[data-collection-view=favorites]').click();
    assert.equal(await page.locator('.personal-favorite-card').count(),1);
    await L('[data-favorites-close]').click();
    assert.equal(await pair.locator('.edition a').first().getAttribute('href'),catalog[1].url);
    await search('确实没有的词');
    await L('.resource-request-empty').waitFor();
    assert.equal(await page.locator('#panSearchResults [data-resource-request]').count(),1);
    const before=indexRequests;
    await page.goto(origin+'/category.html?id=civil&q='+encodeURIComponent('申论'));
    await L('body[data-resources-ready]').waitFor();
    assert.equal(categoryRequests[0],'?category=civil&view=reader');
    assert.equal(await page.locator('#categoryEntries .entry-open').count(),catalog.length);
    if(width<=700){
      await L('.category-more-filters').click();
      await L('#searchFilterChoices [data-value="2027"]').click();
      assert.equal(await page.locator('#categoryEntries .entry-open').count(),1);
      await L('#clearSearchFilters').click();
    }
    await L('#categorySort').selectOption('updated');
    assert.equal(indexRequests,before);
    await L('#searchFilterChoices [data-value="夸克"]').click();
    await L('#categoryQuery').fill('单盘合集');
    await L('#categoryFilterEmpty button').click();
    assert.equal(await L('#categoryEntries .entry-open').getAttribute('href'),catalog[3].url);
    await fits('category');
    await page.goto(origin+'/study-room.html');
    await page.waitForFunction(()=>document.getElementById('roomConnection').textContent.includes('已连接'));
    await L('[data-quick-minutes="45"]').click();
    assert.equal(await L('#pomodoroTime').innerText(),'45:00');
    await L('#quickStart').click();
    await page.waitForFunction(()=>document.getElementById('quickStart').textContent==='暂停');
    assert.equal(assigned.length,2);assert.notEqual(assigned[0],assigned[1]);
    assert.equal(await L('.is-mine').getAttribute('data-seat'),assigned[1]);
    await L('#quickStart').click();
    assert.equal(await L('#pomodoroStart').innerText(),'继续专注');
    await L('#pomodoroStart').click();
    assert.equal(await L('#quickStart').innerText(),'暂停');
    await L('#pomodoroReset').click();
    await L('#studySeat').selectOption('');
    await L('#studyRoomHalls[aria-busy=false]').waitFor();
    roomOffline=true;
    await L('#quickStart').click();await L('#quickLocal').waitFor();
    assert.equal(await L('#pomodoroStart').innerText(),'开始专注');
    await L('#quickLocal').click();
    assert.equal(await L('#studySeat').inputValue(),'');
    assert.equal(await L('#pomodoroStart').innerText(),'暂停');
    await fits('quick start');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'search retry, paired and extra links, filters, saved and recent, category cache, seat conflict and offline timer');
    await page.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>browser?.close());
