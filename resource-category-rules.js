/* Exclusive category ownership over the same deduplicated, health-filtered search pool. */
((root,factory)=>{if(typeof module==='object'&&module.exports)module.exports=factory(require('./civil-resource-rules'));else root.ResourceCategoryRules=factory(root.CivilResourceRules);})(typeof window==='object'?window:globalThis,civil=>{
 const ids=['civil','teacher','law','ebooks','postgraduate','accounting','others','media'];
 const groups={civil:civil.groups,teacher:['教资','教招','面试','特岗','综合资料'],law:['客观题','主观题','真题','综合资料'],ebooks:['电子书'],postgraduate:['政治','英语','数学','专业课','复试','综合资料'],accounting:['初级','中级','注会','综合资料'],others:['四六级','专四专八','计算机','普通话','软考','其他考试','待细分资料'],media:['影视与音乐']};
 function owner(item){
  const t=String(item.title||'').normalize('NFKC'),s=String(item.section||'');
  // Explicit exam titles take precedence over old Feishu placement.
  if(/四六级|英语[四六]级|[四六]级英语|专四|专八|计算机|普通话|软考|软件设计师|软件测评师/.test(t))return 'others';
  if(/教资|教招|教师资格|教师招聘|教师面试|特岗|中职|教基|农教/.test(t))return 'teacher';
  if(/法考|司法考试/.test(t))return 'law';
  if(/会计|注会|注册会计|CPA/i.test(t))return 'accounting';
  if(/考研|研究生|408思维导图/.test(t))return 'postgraduate';
  // Preserve book editions when titles coincide with films, e.g. 亮剑.
  if(/电视剧|电影|音乐/.test(t)&&!/电子书/.test(s))return 'media';
  if(civil.classify(item)!==null)return 'civil';
  if(/教招|教资/.test(s))return 'teacher';if(/法考/.test(s))return 'law';if(/电子书/.test(s))return 'ebooks';if(/考研/.test(s))return 'postgraduate';if(/会计/.test(s))return 'accounting';if(/影视/.test(s))return 'media';
  return 'others';
 }
 function subgroup(item,id){const t=String(item.title||'').normalize('NFKC');
  if(id==='civil')return civil.classify(item)||'综合资料';
  if(id==='teacher'){if(/特岗/.test(t))return '特岗';if(/面试|结构化|试讲|答辩/.test(t))return '面试';if(/教资.*教招|教招.*教资/.test(t))return '综合资料';if(/教资|教师资格/.test(t))return '教资';if(/教招|教师招聘|教基|农教/.test(t))return '教招';return '综合资料';}
  if(id==='law'){if(/真题/.test(t))return '真题';if(/客观/.test(t))return '客观题';if(/主观/.test(t))return '主观题';return '综合资料';}
  if(id==='postgraduate'){if(/复试/.test(t))return '复试';if(/政治/.test(t))return '政治';if(/英语/.test(t))return '英语';if(/数学/.test(t))return '数学';if(/408|王道|专业课/.test(t))return '专业课';return '综合资料';}
  if(id==='accounting'){if(/注会|注册会计|CPA/i.test(t))return '注会';if(/初级/.test(t))return '初级';if(/中级/.test(t))return '中级';return '综合资料';}
  if(id==='others'){if(/软考|软件设计师|软件测评师/.test(t))return '软考';if(/四六级|英语[四六]级|[四六]级英语/.test(t))return '四六级';if(/专四|专八/.test(t))return '专四专八';if(/计算机/.test(t))return '计算机';if(/普通话/.test(t))return '普通话';if(/考试|资格|执业/.test(t))return '其他考试';return '待细分资料';}
  return groups[id][0];
 }
 function key(raw){try{const u=new URL(raw);u.hash='';return u.href.replace(/\/$/,'');}catch{return '';}}
 function collect(staticItems,extraItems=[],hiddenUrls=[]){
  const base=civil.collect(staticItems,extraItems,hiddenUrls),all=[...base.items,...base.excluded],categories=Object.fromEntries(ids.map(id=>[id,[]]));
  for(const raw of all){const category=owner(raw),u=new URL(raw.url),platform=u.hostname==='pan.baidu.com'?'baidu':'quark';categories[category].push({...raw,category,group:subgroup(raw,category),platform,source:platform==='baidu'?'百度':'夸克',code:typeof raw.code==='string'&&raw.code.trim()?raw.code.trim():platform==='baidu'?u.searchParams.get('pwd')||'':''});}
  const audit={staticRecords:staticItems.length,incrementalRecords:extraItems.length,invalid:[],hidden:[],duplicates:[],counts:Object.fromEntries(ids.map(id=>[id,categories[id].length])),displayed:all.length};
  const hidden=new Set(hiddenUrls.map(key)),seen=new Set();
  [...staticItems,...extraItems].forEach((item,index)=>{let u;try{u=new URL(item?.url);}catch{}const record={index,title:item?.title||'',url:item?.url||''};if(!u||!['http:','https:'].includes(u.protocol)||u.username||u.password||!['pan.baidu.com','pan.quark.cn'].includes(u.hostname)||typeof item.title!=='string'||!item.title.trim()){audit.invalid.push(record);return;}const k=key(item.url);if(hidden.has(k)){audit.hidden.push(record);return;}if(seen.has(k))audit.duplicates.push(record);seen.add(k);});
  if(audit.staticRecords+audit.incrementalRecords!==audit.displayed+audit.invalid.length+audit.hidden.length+audit.duplicates.length)throw Error('Resource reconciliation failed');
  return {categories,audit};
 }
 return {ids,groups,owner,subgroup,collect};
});
