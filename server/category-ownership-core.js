const crypto=require('crypto');
const rules=require('./category-auto-rules');
const labels={civil:'公考类',teacher:'教招教资',law:'法考',ebooks:'电子书',postgraduate:'考研',accounting:'会计',others:'其他类别考试',media:'影视资源'};
const key=url=>{try{const u=new URL(url);u.hash='';return u.href.replace(/\/$/,'');}catch{return '';}};
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function pool(staticItems,extraItems=[],hiddenUrls=[]){
 const hidden=new Set(hiddenUrls.map(key)),byId=new Map();let duplicates=0;
 [...staticItems,...extraItems].forEach((raw,index)=>{const canonical=key(raw.url);let u;try{u=new URL(raw.url);}catch{}
 const valid=!!(u&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&['pan.baidu.com','pan.quark.cn'].includes(u.hostname)&&String(raw.title||'').trim());
 const id=hash(canonical||'invalid:'+String(raw.id||index)+':'+String(raw.title||''));const old=byId.get(id);
 if(old){duplicates++;const time=x=>Math.max(...['updatedAt','createdAt','addedAt'].map(k=>Date.parse(x[k])||0));if(time(raw)>=time(old)){for(const k of ['title','section','context','code','updatedAt','createdAt','addedAt'])if(raw[k])old[k]=raw[k];}old.aliases=[...new Set([...old.aliases,String(raw.title||'')])];return;}
 byId.set(id,{...raw,id,title:String(raw.title||'未命名记录'),url:valid?raw.url:'',aliases:[String(raw.title||'')],status:!valid?'invalid':hidden.has(canonical)?'hidden':'active',platform:valid&&u.hostname==='pan.baidu.com'?'baidu':'quark',source:valid&&u.hostname==='pan.baidu.com'?'百度':'夸克',code:raw.code|| (valid&&u.hostname==='pan.baidu.com'?u.searchParams.get('pwd')||'':'')});});
 return {items:[...byId.values()],rawTotal:staticItems.length,incrementalTotal:extraItems.length,duplicates};
}
function validAssignment(a){return !!(a&&rules.groups[a.category]?.includes(a.group));}
function reconcile(p,doc){const counts=Object.fromEntries(rules.ids.map(id=>[id,0])),categories=Object.fromEntries(rules.ids.map(id=>[id,[]]));let assigned=0,hidden=0,invalid=0,manual=0;
 const items=p.items.map(item=>{const a=doc.entries[item.id],mapped=validAssignment(a);if(mapped)assigned++;if(item.status==='hidden')hidden++;if(item.status==='invalid')invalid++;if(mapped&&a.manual)manual++;const result={...item,assignment:mapped?a:null,category:mapped?a.category:null,group:mapped?a.group:null};if(mapped&&item.status==='active'){counts[a.category]++;categories[a.category].push(result);}return result;});
 return {items,categories,groups:rules.groups,labels,counts,audit:{rawTotal:p.rawTotal,incrementalTotal:p.incrementalTotal,duplicates:p.duplicates,total:items.length,assigned,unmapped:items.length-assigned,hidden,invalid,manual,displayed:Object.values(counts).reduce((a,b)=>a+b,0)}};
}
function automatic(p,doc){const next=structuredClone(doc);let changed=0;for(const item of p.items){if(next.entries[item.id]?.manual||item.status==='invalid')continue;const category=rules.owner(item),group=rules.subgroup(item,category),old=next.entries[item.id];if(old?.category===category&&old?.group===group)continue;next.entries[item.id]={category,group,manual:false,revision:(old?.revision||0)+1,updatedAt:new Date().toISOString()};changed++;}return {doc:next,changed};}
function assign(p,doc,body){if(!p.items.some(i=>i.id===body.id))throw Object.assign(Error('资源不存在，请刷新列表'),{status:404});if(!validAssignment(body))throw Object.assign(Error('分类或子分组无效'),{status:400});const old=doc.entries[body.id];if(body.revision!==(old?.revision||0))throw Object.assign(Error('此条归属已被修改，请刷新后重试'),{status:409});const next=structuredClone(doc);next.entries[body.id]={category:body.category,group:body.group,manual:true,revision:(old?.revision||0)+1,updatedAt:new Date().toISOString()};return next;}
module.exports={pool,reconcile,automatic,assign,labels,groups:rules.groups};
