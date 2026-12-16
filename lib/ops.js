"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
const random=n=>crypto.randomBytes(n).toString("hex");
const scopes=["read","event","order","post","product","phone"];
module.exports=function({ops,route,db,store,isAdmin,audit,withBody,sendJSON,fail,dataDir,clientIp,rateLimited}){
 const file=path.join(dataDir,"ops-keys.json");
 function load(){return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):[]}
 function save(keys){
   const tmp=file+"."+random(6);
   fs.writeFileSync(tmp,JSON.stringify(keys),{mode:0o600,flag:"wx"});
   fs.renameSync(tmp,file);
 }
 if(fs.existsSync(file)){const all=load();if(all.some(k=>k.revoked))save(all.filter(k=>!k.revoked))}
 const admin="/api/admin/ops-keys";
 route("GET",admin,(req,res)=>{
   if(!isAdmin(req))return fail(res,401,"unauthorized","请重新登录后台");
   sendJSON(res,200,{ok:true,keys:load().map(({digest,...k})=>k)});
 });
 route("POST",admin,async(req,res)=>{
   if(!isAdmin(req))return fail(res,401,"unauthorized","请重新登录后台");
   const b=await withBody(req,res,4096);
   if(!b)return;
   if(!isAdmin(req))return fail(res,401,"unauthorized");
   const keys=load();
   if(b.revoke){
     const k=keys.find(x=>x.id===b.revoke);
     if(!k)return fail(res,404,"missing");
     save(keys.filter(x=>x.id!==k.id));
     audit(req,"撤销 AI 密钥",k.id);
     return sendJSON(res,200,{ok:true});
   }
   if(!/^[\p{L}\p{N} _-]{1,32}$/u.test(String(b.name||"").trim())||!Array.isArray(b.scopes)||!b.scopes.length||!b.scopes.every(s=>scopes.includes(s))||![1,7,30,90].includes(b.days)||!Number.isInteger(b.limit)||b.limit<1||b.limit>5000)return fail(res,400,"invalid","请检查名称、权限、期限和额度");
   const token="ywops_"+random(32),id=random(8);
   keys.unshift({id,name:String(b.name).trim(),digest:hash(token),scopes:b.scopes,expires:Date.now()+86400000*b.days,limit:b.limit,used:0});
   save(keys);audit(req,"创建 AI 密钥",id+" "+b.scopes.join(","));
   sendJSON(res,201,{ok:true,id,token});
 });
 route("POST","/api/ops/v1",async(req,res)=>{
   if(rateLimited("ops:"+clientIp(req),120,60000))return fail(res,429,"slow_down");
   const m=/^Bearer (ywops_[a-f0-9]{64})$/.exec(req.headers.authorization||"");
   if(!m)return fail(res,401,"invalid_key");
   const b=await withBody(req,res,24000);
   if(!b)return;
   const keys=load(),digest=hash(m[1]),key=keys.find(k=>k.digest===digest&&!k.revoked&&k.expires>Date.now());
   if(!key)return fail(res,401,"invalid_key");
   const {action,input={},confirm}=b;
   const write=["event","order","post","product"].includes(action);
   if(!write&&!["stats","events","orders","phone","gallery"].includes(action))return fail(res,400,"unknown_action");
   const who="AI/"+key.id;
   if(!key.scopes.includes(action==="phone"?"phone":action==="gallery"?"product":write?action:"read")){
     audit(req,"AI 权限不足",action,who);
     return fail(res,403,"scope");
   }
   const day=new Date(Date.now()+28800000).toISOString().slice(0,10);
   if(key.day!==day){key.used=0;key.day=day}
   if(key.used>=key.limit)return fail(res,429,"daily_limit");
   key.used++;key.last=Date.now();save(keys);
   const ok=o=>sendJSON(res,200,{ok:true,...o});
   const invalid=msg=>fail(res,400,"invalid",msg);
   if(!input||typeof input!=="object"||Array.isArray(input))return invalid("input 必须为对象");
   if(["phone","gallery","product"].includes(action)){
     const id=String(input.publicId);
     if(!/^[1-9][0-9]{4,7}$/.test(id))return invalid("请指定用户数字 ID");
     const uid=db().publicNumbers[id],user=db().users[uid];
     if(action==="phone"){
       if(typeof input.reason!=="string"||input.reason.trim().length<4||input.reason.length>80||/[0-9]{5}/.test(input.reason))return invalid("请填写 4–80 字查询用途，不含号码");
       if(rateLimited("ops-phone:"+key.id,10,60000))return fail(res,429,"slow_down");
       audit(req,"AI 查询电话","ID "+id+" · "+input.reason.trim(),who);
       if(!user)return fail(res,404,"missing");
       return ok({publicId:id,phone:user.phone||null});
     }
     const profile=db().profiles[uid],gallery=profile?.gallery||[];
     audit(req,"AI 商品 "+action,"ID "+id,who);
     if(!user||!profile)return fail(res,404,"missing");
     if(action==="gallery")return ok({publicId:id,items:gallery.map((g,i)=>({slot:i+1,label:g.label,listed:!!g.listed,hasImage:!!g.src}))});
     const {slot,label,description="",moq=0}=input;
     if(!Number.isInteger(slot)||slot<1||slot>gallery.length||typeof label!=="string"||!label.trim()||label.length>60||typeof description!=="string"||description.length>600||!Number.isInteger(moq)||moq<0||moq>99999999)return invalid("请检查相册序号、品名、描述和起订量");
     const g=gallery[slot-1];
     if(!g.src)return invalid("请先在档口上传商品照片");
     const preview={publicId:id,slot,label:label.trim(),description,moq};
     const ref=hash(JSON.stringify([key.id,action,preview,hash(g.src)]));
     const result=()=>ok({pid:g.pid,url:"https://yiwuai.homes/"+id+"/p/"+g.pid});
     if(g.listed){
       if(confirm===ref&&g.label===preview.label&&g.description===description&&g.moq===moq)return result();
       return fail(res,409,"listed","商品已上架");
     }
     if(!confirm)return ok({preview:{...preview,photo:g.label},confirm:ref});
     if(confirm!==ref)return fail(res,409,"preview_changed");
     Object.assign(g,{listed:true,pid:g.pid||random(8),label:preview.label,description,moq,enName:"",enDesc:""});
     profile.updatedAt=Date.now();store.save();audit(req,"AI 上架商品",id+" / "+g.pid,who);
     return result();
   }
   if(action==="post"){
     const {title,body,tag="闲聊"}=input;
     if(typeof title!=="string"||title.trim().length<2||title.length>60||typeof body!=="string"||!body.trim()||body.length>400||typeof tag!=="string"||tag.length>8)return invalid("标题 2–60 字，正文 1–400 字，标签最多 8 字");
     const preview={title:title.trim(),body:body.trim(),tag:tag.trim()||"闲聊"};
     const ref=hash(JSON.stringify([key.id,action,preview]));
     audit(req,confirm?"AI 请求发帖":"AI 预览帖子",preview.title,who);
     if(!confirm)return ok({preview,confirm:ref});
     if(confirm!==ref)return fail(res,409,"preview_changed");
     const old=db().posts.find(x=>x.opsRef===ref);
     if(old)return ok({id:old.id});
     const post={...preview,uid:"ops_official",name:"义乌AI圈运营助手",at:Date.now(),id:"s"+random(12),opsRef:ref};
     if(db().posts.length>=5000)return fail(res,409,"post_limit");
     db().posts.unshift(post);store.save();audit(req,"AI 发布帖子",post.id,who);
     return ok({id:post.id});
   }
   if(!write){
     audit(req,"AI 查询",action,who);
     if(action==="stats"){
       const days=input.days??7;
       if(![1,7,30].includes(days))return invalid("支持 1、7、30 天");
       return ops.stats(res,new URL("https://localhost/?days="+days));
     }
     if(action==="events"){
       const count=new Map();
       for(const l of db().leads)count.set(l.eventId,(count.get(l.eventId)||0)+1);
       return ok({events:Object.values(db().events).sort((a,b)=>b.createdAt-a.createdAt).slice(0,100).map(({id,title,status,startAt,capacity,slug})=>({id,title,status,startAt,capacity,slug,signups:count.get(id)||0}))});
     }
     return ok({orders:db().orders.slice(0,100).map(({id,title,status,deadline,category})=>({id,title,status,deadline,category}))});
   }
   const event=action==="event";
   const fields=event?{title:60,place:60,startAt:16,endAt:16,intro:300,capacity:6}:{title:100,category:30,description:3000,budget:100,deadline:10,zone:100,quantity:100};
   for(const k of Object.keys(input)){
     if(!Object.hasOwn(fields,k)||(k==="capacity"?!Number.isInteger(input[k]):typeof input[k]!=="string")||String(input[k]).length>fields[k])return invalid("字段或长度错误 "+k);
   }
   const body=Object.fromEntries(Object.keys(input).sort().map(k=>[k,typeof input[k]==="string"?input[k].trim():input[k]]));
   if(event)body.status="open";
   const ref=hash(JSON.stringify([key.id,action,body]));
   const created=item=>ok({id:item.id,title:item.title,status:item.status,...(event?{url:"https://yiwuai.homes/e/"+item.slug}:{})});
   if(confirm){
     if(confirm!==ref)return fail(res,409,"preview_changed","请按当前内容重新预览");
     const old=(event?Object.values(db().events):db().orders).find(x=>x.opsRef===ref);
     if(old)return created(old);
   }
   function future(s){
     const t=Date.parse(s+"+08:00");
     return t>Date.now()&&new Date(t+28800000).toISOString().slice(0,16)===s;
   }
   if(event&&(!body.place||!future(body.startAt)||(body.endAt&&!future(body.endAt))))return invalid("请填写地点和未来的北京时间 YYYY-MM-DDTHH:mm");
   if(!event&&body.deadline&&!future(body.deadline+"T23:59"))return invalid("截止日期无效或已过期");
   audit(req,confirm?"AI 请求发布":"AI 预览",action+" "+body.title,who);
   return ops[action](req,res,body,{commit:!!confirm,ref,preview:preview=>ok({preview,confirm:ref}),created:item=>{
     audit(req,event?"AI 发布活动":"AI 派单",item.id+" "+item.title,who);
     return created(item);
   }});
 });
};
