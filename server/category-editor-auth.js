const crypto=require('crypto');
module.exports=function(secret,origin){return {
 issue(){const payload=Buffer.from(JSON.stringify({scope:'category-edit',origin,exp:Date.now()+30*60*1000,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');return payload+'.'+crypto.createHmac('sha256',secret).update(payload).digest('base64url');},
 verify(token,requestOrigin){try{if(!secret||typeof token!=='string'||token.length>1024)return false;const [payload,signature,...rest]=token.split('.');if(rest.length)return false;const expected=crypto.createHmac('sha256',secret).update(payload).digest(),actual=Buffer.from(signature,'base64url');if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return false;const p=JSON.parse(Buffer.from(payload,'base64url'));return p.scope==='category-edit'&&p.origin===origin&&requestOrigin===origin&&p.exp>Date.now()&&p.exp<Date.now()+31*60*1000;}catch{return false;}}
};};
