const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.tmp-category');fs.mkdirSync(out,{recursive:true});
const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'resource-catalog.js'),'utf8'),context);const catalog=context.window.RESOURCE_CATALOG;
assert.equal(catalog.length,9);assert.equal(catalog.reduce((n,s)=>n+s.items.length,0),32);
if(fs.existsSync(path.join(out,'audit.json'))){const original=JSON.parse(fs.readFileSync(path.join(out,'audit.json'),'utf8'));assert.equal(JSON.stringify(catalog.flatMap(s=>s.items.map(i=>[i.title,i.url]))),JSON.stringify(original.flatMap(s=>s.items.map(i=>[i.title,i.url]))));}
let server,browser;
(async()=>{
 server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self' data:");if(pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,items:pathname==='/api/pan-links'?[{title:'分类联通长尾测试资源',url:'https://pan.quark.cn/s/category-test',platform:'quark',section:'测试',searchText:'分类联通长尾测试资源'}]:[],hiddenUrls:[],ranking:[],linkCare:[],batches:[],messages:[],checkins:[],stats:{}}));return}const file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}try{let body=fs.readFileSync(file);const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'})[ext]||'application/octet-stream');if(ext==='.html'||ext==='.js')body=body.toString().replaceAll('https://study-resource-api.gjsx.uno','http://127.0.0.1:'+server.address().port);res.end(body)}catch{res.writeHead(404);res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const {chromium}=require('C:/Users/zhiwu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/EdgeCore/158.0.4370.45/msedge.exe',args:['--disable-gpu','--no-proxy-server']});const p=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedLink=value}}}));

 const rules=require('../resource-category-rules');const pool={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'pan-search-data.js'),'utf8'),pool);const extra=[{title:'分类联通长尾测试资源',url:'https://pan.quark.cn/s/category-test',section:'测试'}];const expected=rules.collect(pool.window.PAN_SEARCH_DATA.items,extra,[]);
 for(const section of catalog){
  await p.goto(base+'/category.html?id='+section.id);
  assert.equal(await p.locator('#originalDirectory').getAttribute('href'),section.originalUrl);
  if(section.id==='start'){assert.equal(await p.locator('.resource-entry').count(),32);continue;}
  await p.waitForSelector('body[data-resources-ready="true"]');
  assert.equal(await p.locator('#civilOriginalDirectory .resource-entry').count(),section.items.length);assert.equal(await p.locator('#civilOriginalDirectory').getAttribute('open'),null);
  while(await p.locator('#categoryEntries .civil-more:visible').count())await p.locator('#categoryEntries .civil-more:visible').first().click();
  const actual=await p.locator('#categoryEntries h3 a').evaluateAll(ns=>ns.map(n=>[n.textContent,n.href]));assert.deepEqual(actual.sort(),expected.categories[section.id].map(i=>[i.title,i.url]).sort());
  assert.equal(await p.locator('#categoryEntries time,#categoryEntries p').count(),0);
  for(const width of [360,820,1440]){await p.setViewportSize({width,height:900});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(out,'step2-'+section.id+'.png')});
  if(actual.length){await p.locator('#categoryEntries .entry-copy').first().click();assert.equal(await p.evaluate(()=>window.copiedLink),await p.locator('#categoryEntries .entry-open').first().getAttribute('href'));}
 }
 await p.goto(base+'/category.html?id=teacher');await p.waitForSelector('body[data-resources-ready="true"]');await p.locator('#categoryQuery').fill('卢姨');assert((await p.locator('#categoryEntries .resource-entry').count())>0);
 await p.locator('#categoryQuery').fill('分类联通长尾测试');await p.locator('#categorySearch button').click();await p.waitForURL('**/index.html?q=*');await p.waitForFunction(()=>document.querySelector('#panSearchResults')?.textContent.includes('分类联通长尾测试资源'));
 await p.goto(base+'/category.html?id=unknown');assert.equal(await p.locator('h1').innerText(),'资料目录');assert.deepEqual(errors,[]);console.log('PASS all category ownership, exact title/URL lists, preserved overview/Feishu, pagination, copy, three widths per page, full-site fallback');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});

