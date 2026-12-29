const assert=require('node:assert/strict'),{spawn}=require('child_process'),fs=require('fs'),path=require('path'),http=require('http');
(async()=>{const portServer=http.createServer();await new Promise(r=>portServer.listen(0,'127.0.0.1',r));const port=portServer.address().port;await new Promise(r=>portServer.close(r));const data=fs.mkdtempSync(path.resolve('.tmp-category/api-test-'));const child=spawn(process.execPath,['--require','./scripts/category-github-test-preload.cjs','server/analytics-server.js'],{env:{...process.env,PORT:String(port),DATA_DIR:data,ADMIN_TOKEN:'test-admin',GITHUB_TOKEN:'test-github',LINK_HEALTH_AUTOCHECK:'false'},stdio:['ignore','pipe','pipe']});try{await new Promise((resolve,reject)=>{child.stdout.on('data',d=>{if(String(d).includes('listening'))resolve();});child.on('exit',()=>reject(Error('server failed')));});const base='http://127.0.0.1:'+port;const call=(pathname,body,token,origin)=>fetch(base+pathname,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
assert.equal((await call('/api/admin/categories',{})).status,403);assert.equal((await call('/api/admin/categories',{},'wrong')).status,403);assert.equal((await call('/api/admin/categories',{},'test-admin','https://evil.test')).status,403);assert.equal((await call('/admin/categories')).status,403);
let snap=await (await call('/api/admin/categories',null,'test-admin')).json();assert(snap.ok, JSON.stringify(snap));const item=snap.items[0];const edit={id:item.id,category:'teacher',group:'教资',revision:1};const saved=await (await call('/api/admin/categories',edit,'test-admin')).json();assert(saved.commitUrl);assert.equal(saved.items[0].assignment.manual,true);assert.equal((await call('/api/admin/categories',edit,'test-admin')).status,409);const auto=await (await call('/api/admin/categories',{action:'automatic'},'test-admin')).json();assert.equal(auto.items[0].category,'teacher');const publicResult=await (await call('/api/resource-categories')).json();assert.equal(publicResult.categories.teacher.length,1);assert.equal(publicResult.items,undefined);
// Exercise both full and projected responses against the isolated test pool.
const single=await call('/api/resource-categories?category=teacher');
const tag=single.headers.get('etag');
assert(tag && single.headers.get('cache-control').includes('no-cache'));
const part=await single.json();
assert.deepEqual(Object.keys(part.categories),['teacher']);
assert.equal(part.categories.teacher.length,1);
assert.equal(part.categories.teacher[0].code,'abcd');
assert.equal(part.includesResourceDates,true);
assert.equal(part.categories.teacher[0].updatedAt,null);
assert.equal(part.categories.teacher[0].aliases,undefined);
assert.equal(part.items,undefined);
const reader=await (await call('/api/resource-categories?category=teacher&view=reader')).json();
const row=reader.categories.teacher[0];
assert.equal(row.id,undefined);assert.equal(row.assignment,undefined);
assert.equal(row.browseId,item.id.slice(0,16));
assert.equal(row.url,item.url);assert.equal(row.code,'abcd');
assert.equal(reader.includesResourceDates,true);
assert.equal((await call('/api/resource-categories?category=__proto__')).status,400);
const revalidate=()=>fetch(base+'/api/resource-categories?category=teacher',{headers:{'If-None-Match':tag}});
assert.equal((await revalidate()).status,304);
const latest=part.categories.teacher[0].assignment;
const changed=await call('/api/admin/categories',{id:item.id,category:'civil',group:part.groups.civil[0],revision:latest.revision},'test-admin');
assert.equal(changed.status,200);
const fresh=await revalidate();
assert.equal(fresh.status,200);
assert.notEqual(fresh.headers.get('etag'),tag);
assert.equal((await fresh.json()).categories.teacher.length,0);
for (const endpoint of ['pan-links','link-health']) {
  const reply=await call('/api/'+endpoint);
  assert.equal(reply.status,200);
  assert(Array.isArray((await reply.json()).items));
  assert.equal((await fetch(base+'/api/'+endpoint,{headers:{'If-None-Match':reply.headers.get('etag')}})).status,304);
}
const auth=require('../server/category-editor-auth')('test-admin','https://study.202510319.xyz'),token=auth.issue();assert.equal((await call('/api/category-session',null,token,'https://study.202510319.xyz')).status,200);assert.equal((await call('/api/admin/categories',{action:'automatic'},token,'https://study.202510319.xyz')).status,403);assert.equal((await call('/api/category-session',null,token,'https://evil.test')).status,403);
console.log('PASS real HTTP routes: unauthorized/CSRF rejection, persisted manual save, conflict, rerun protection, public visibility, scoped capability');}finally{child.kill();}})().catch(e=>{console.error(e);process.exitCode=1});

