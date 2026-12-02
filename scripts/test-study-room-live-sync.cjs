const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),output=path.join(root,'.tmp-multi-hall');fs.mkdirSync(output,{recursive:true});
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'study-halls-test-'));
let backend,server,browser;
const freePort=async()=>{const s=http.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p};
(async()=>{
 const port=await freePort(),staticPort=await freePort(),api=`http://127.0.0.1:${port}`,origin=`http://127.0.0.1:${staticPort}`;
 backend=spawn(process.execPath,[path.join(root,'server/analytics-server.js')],{windowsHide:true,env:{...process.env,PORT:String(port),DATA_DIR:dataDir,GITHUB_TOKEN:'',ADMIN_TOKEN:'isolated-halls-test',LINK_HEALTH_AUTOCHECK:'false',ALLOWED_ORIGINS:origin},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('backend startup timeout')),10000);backend.once('error',reject);backend.stdout.on('data',b=>{if(String(b).includes('listening')){clearTimeout(timeout);resolve()}})});
 const post=async body=>{const r=await fetch(api+'/api/study-room/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.headers.get('cache-control'),'no-store');return {status:r.status,...await r.json()}};
 const snapshot=async(roomId='gk')=>(await (await fetch(api+'/api/study-room/presence?roomId='+roomId)).json());
 server=http.createServer((req,res)=>{const url=new URL(req.url,origin);const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}try{let data=fs.readFileSync(file);const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'})[ext]||'application/octet-stream');if(ext==='.html')data=data.toString().replaceAll('https://study-resource-api.gjsx.uno',api);res.end(data)}catch{res.writeHead(404);res.end()}});await new Promise(r=>server.listen(staticPort,'127.0.0.1',r));
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'C:/Users/zhiwu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 browser=await chromium.launch({headless:true,executablePath:process.env.TEST_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/EdgeCore/158.0.4370.45/msedge.exe',args:['--disable-gpu','--no-proxy-server']});

 const errors=[];
 const a=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai',isMobile:true,hasTouch:true});
 const b=await browser.newPage({viewport:{width:768,height:1024},timezoneId:'Asia/Shanghai',hasTouch:true});
 for(const page of [a,b]) page.on('pageerror',e=>errors.push(e.message));
 await Promise.all([a.goto(origin+'/study-room.html'),b.goto(origin+'/study-room.html')]);
 for(const page of [a,b]) await page.waitForFunction(()=>document.querySelector('#roomConnection').textContent.includes('已连接'));
 await a.locator('[data-seat="gk-seat-1"]').click();await a.waitForSelector('.is-mine');
 await b.waitForFunction(()=>document.querySelector('#studyRoomOnline').textContent==='1',null,{timeout:6000});
 await a.clock.install();await a.locator('#pomodoroStart').click();
 await b.waitForFunction(()=>!document.querySelector('[data-seat="gk-seat-1"] .seat-progress').hidden,null,{timeout:6000});
 await a.clock.fastForward(65000);
 assert.match(await a.locator('#pomodoroTime').innerText(),/^23:5[0-5]$/);
 assert.equal(await a.locator('.is-mine .seat-progress small').innerText(),await a.locator('#pomodoroTime').innerText());
 await a.locator('#pomodoroStart').click();await a.clock.fastForward(10000);
 assert.match(await a.locator('#pomodoroTime').innerText(),/^23:5[0-5]$/);
 await b.waitForFunction(()=>document.querySelector('[data-seat="gk-seat-1"]').classList.contains('is-resting'),null,{timeout:6000});
 await a.locator('#pomodoroStart').click();await a.clock.fastForward(1435000);
 assert.equal(await a.locator('#pineconeCount').innerText(),'1');
 await a.clock.fastForward(5000);assert.equal(await a.locator('#pineconeCount').innerText(),'1'); assert.deepEqual(errors,[]);console.log('PASS live sync: automatic peer updates within 6s, suspended-clock catch-up, identical own clocks, pause, completion exactly once');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));if(backend)backend.kill()});


