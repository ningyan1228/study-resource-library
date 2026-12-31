// Run with Playwright and a local Chromium. All requests stay in the test process.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname,'..');
const site = 'https://books.test';
let browser;
async function visit({url='index.html',width=390,height=844,when='2026-12-31T08:00:00Z',reduced=false,quiet=false,view='day'}={}) {
  const requests=[],errors=[];
  const p = await browser.newPage({
    viewport:{width,height},isMobile:width<=700,hasTouch:width<=700,serviceWorkers:'block',
    timezoneId:'America/New_York',reducedMotion:reduced?'reduce':'no-preference'
  });
  p.setDefaultTimeout(8000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',e=>e.dismiss());
  await p.addInitScript(({when,quiet,view})=>{
    let time = Date.parse(when), start = performance.now();
    Date.now = () => time + Math.round(performance.now()-start);
    window.setTestClock = iso => {
      time=Date.parse(iso);
      start=performance.now();
      document.dispatchEvent(new Event('visibilitychange'));
    };
    if(quiet) localStorage.studyWindowBreeze='off';
    if(['firefly','night'].includes(view)) {
      localStorage.studyResourceTheme='dark';localStorage.studyWindowNight=view;
    } else localStorage.studyWindowDay=view;
  },{when,quiet,view});
  await p.route('**/*',route=>{
    const request=route.request(), u=new URL(request.url()), name=u.pathname.slice(1);
    if(u.origin!==site) return route.abort();
    requests.push(name);
    if(name.startsWith('api/'))return route.fulfill({json:{ok:true,active:false,items:[],ranking:[],linkCare:[],hiddenUrls:[],categories:{civil:[]},rooms:[],seats:[]}});
    if(!/^(assets\/(window-desk|fonts)\/)?[a-zA-Z0-9_-]+\.(css|js|html|avif|webp|png|svg|woff2?)$/.test(name)) return route.abort();
    const file=path.join(root,name);
    if(name.endsWith('.html'))return route.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replaceAll('https://study-resource-api.gjsx.uno',site)});
    return route.fulfill({path:file});
  });
  await p.goto(site+'/'+url);
  const L=s=>p.locator(s).first();
  const open=async()=>{
    await L('.ny-mail').click();
    await L('#ny27 .ny-actions button:not(:disabled)').waitFor();
    await L('#ny27 a[href^="blob:"]').waitFor();
  };
  const check=async()=>{
    assert.deepEqual(errors,[]);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.close();
  };
  return {p,L,open,check,requests};
}

async function verify() {
  for(const when of ['2026-12-30T15:59:00Z','2027-01-03T16:00:00Z']) {
    const {L,requests,check}=await visit({when});
    assert.equal(await L('.ny-mail').count(),0);
    assert(!requests.some(r=>r.includes('2027.')),'outside event window');
    await check();
  }
  console.log('PASS start and expiry use Beijing midnight, no off-season downloads');
  const cases=[
    {width:320,height:620,url:'category.html?id=civil',view:'firefly'},
    {width:375,height:740,url:'study-room.html',view:'bamboo'},
    {width:390,height:844,view:'spring'},
    {width:667,height:375,view:'coast'},
    {width:768,height:1024,url:'study-room.html'},
    {width:1440,height:920,view:'night'}
  ];
  for (const opts of cases) {
    const {p,L,open,check,requests}=await visit({...opts,reduced:true,when:'2026-12-30T16:00:00Z'});
    const mail=L('.ny-mail');
    await mail.waitFor();
    assert(!requests.some(r=>r.includes('sparkler')||r.includes('window-letter')),'only download after click');
    const a=await mail.boundingBox(),b=await L('.view-picker').boundingBox();
    assert(a.width>=44&&a.height>=44);
    assert(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y, 'entry collision '+opts.width);
    await open();
    assert.equal(await L('#ny27 img').evaluate(i=>i.naturalWidth),1120);
    assert.equal(await L('#ny27 .ny-actions button').innerText(),'换一句祝福');
    assert.equal(await L('#ny27 .ny-intro').isVisible(),false);
    assert.equal(await L('#ny27 .ny-sky').isVisible(),false);
    assert(await p.evaluate(()=>{const d=document.querySelector('#ny27');return d.scrollWidth<=d.clientWidth+1&&d.scrollHeight<=d.clientHeight+1;}),'dialog overflow '+opts.width);
    const before=await L('#ny27 a').getAttribute('href');
    await L('#ny27 .ny-actions button').click();
    await p.waitForFunction(prev=>{const a=document.querySelector('#ny27 a');return a.hasAttribute('href')&&a.href!==prev},before);
    assert.match(await L('#ny27Message').textContent(),/恭喜上岸/);
    assert.equal(await L('#ny27 canvas').evaluate(c=>c.width),300);
    await p.keyboard.press('Escape');
    await L('#ny27[open]').waitFor({state:'detached'});
    assert(await mail.evaluate(el=>el===document.activeElement));
    await check();
  }
  console.log('PASS mobile, landscape and desktop, three pages, download, reduced motion and Escape');
  {
    const {p,L,open,check}=await visit({reduced:true});
    await p.route('**/sparkler-2027.avif',route=>route.abort(),{times:1});
    await open();
    assert.match(await L('#ny27 img').getAttribute('alt'),/星空/);
    const before=await L('#ny27 a').getAttribute('href');
    await L('#ny27 .ny-actions button').click();
    await p.waitForFunction(prev=>{const a=document.querySelector('#ny27 a');return a.hasAttribute('href')&&a.href!==prev},before);
    assert.match(await L('#ny27 img').getAttribute('alt'),/小松鼠/);
    await check();
    console.log('PASS fallback and recovery after an image request fails');
  }
  {
    const {p,L,open,check}=await visit({quiet:true,when:'2027-01-03T15:00:00Z'});
    await open();
    assert.equal(await L('#ny27 time').count(),0);
    assert.equal(await L('#ny27 .ny-actions button').innerText(),'换一句祝福');
    await p.evaluate(()=>window.setTestClock('2027-01-03T15:59:59.750Z'));
    await L('.ny-mail').waitFor({state:'detached'});
    assert.equal(await L('#ny27').count(),0);
    await check();
  }
  {
    const {p,L,open,check}=await visit();
    await open();
    const d=L('#ny27');
    const lit=()=>p.waitForFunction(()=>{const c=document.querySelector('#ny27 canvas');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v!==0)});
    assert(await L('#ny27 time').isVisible());
    await lit();
    await p.evaluate(()=>window.setTestClock('2026-12-31T15:59:59.400Z'));
    await L('#ny27 time').waitFor({state:'detached'});
    assert.match(await L('#ny27Message').textContent(),/零点/);
    await p.waitForTimeout(3150);
    await lit();
    await L('#ny27 .ny-sky').click({position:{x:70,y:70}});
    await lit();
    await L('#ny27 .ny-close').click();
    await d.waitFor({state:'hidden'});
    await L('#searchInput').fill('袁东');await L('#searchInput').press('Enter');
    await L('.submitted-search').waitFor();
    assert(!await L('.ny-mail').isVisible());
    await L('.search-return').click();
    await L('.ny-mail').waitFor();
    await check();
  }
  console.log('PASS local preference, last day, automatic expiry, midnight finale, tap-to-launch, search return');
}
(async()=>{
  browser=await chromium.launch({headless:true,executablePath:process.env.TEST_BROWSER_PATH || undefined});
  await verify();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>browser?.close());
