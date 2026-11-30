const core=require('./category-ownership-core');
module.exports=function createStore({readPool,readDocument,commitDocument}){
 let cachedPool=null,pendingPool=null,tail=Promise.resolve(),cachedDocument=null;
 async function getPool(fresh=false){if(!fresh&&cachedPool&&Date.now()-cachedPool.time<30000)return cachedPool.value;if(pendingPool)return pendingPool;pendingPool=readPool().then(({items,extra,hidden})=>{const value=core.pool(items,extra,hidden);cachedPool={time:Date.now(),value};return value;}).finally(()=>pendingPool=null);return pendingPool;}
 async function document(fresh=false){if(!fresh&&cachedDocument&&Date.now()-cachedDocument.time<10000)return cachedDocument.value;const value=await readDocument();if(!value.doc||value.doc.schema!==1||typeof value.doc.entries!=='object'||Array.isArray(value.doc.entries))throw Error('归属库格式错误');cachedDocument={time:Date.now(),value};return value;}
 async function snapshot(){const [p,d]=await Promise.all([getPool(),document()]);return core.reconcile(p,d.doc);}
 function save(body,automatic=false){const work=tail.then(async()=>{const [p,d]=await Promise.all([getPool(true),document(true)]);let next,changed=1;if(automatic){const result=core.automatic(p,d.doc);next=result.doc;changed=result.changed;}else next=core.assign(p,d.doc,body);if(!changed)return {ok:true,changed:0,...core.reconcile(p,d.doc)};next.updatedAt=new Date().toISOString();const result=await commitDocument(next,d.sha,automatic?'Recalculate automatic category assignments (preserve manual)':'Set manual resource category '+body.id.slice(0,12));cachedDocument={time:Date.now(),value:{doc:next,sha:result.sha}};return {ok:true,changed,commitUrl:result.commitUrl,...core.reconcile(p,next)};});tail=work.catch(()=>{});return work;}
 return {snapshot,save};
};
