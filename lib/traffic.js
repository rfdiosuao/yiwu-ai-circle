"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const day=86400000,date=t=>new Date(t+28800000).toISOString().slice(0,10);
const pages="index merchants posts orders products events event profile certify login about legal catalog product".split(" ");
const actions="wechat call shop search signup order event inquiry nav other".split(" ");
const sources="direct internal bing google baidu social other".split(" ");
function add(map,key,n=1){map[key]=(map[key]||0)+n}
function merge(into,from){for(const [k,n] of Object.entries(from))add(into,k,n)}
module.exports=function({ops,route,db,isAdmin,withBody,sendJSON,fail,dataDir,clientIp,rateLimited}){
 const file=path.join(dataDir,"traffic-v1.json");
 const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):{start:Date.now(),days:{}};
 let dirty=true;
 function save(){
   if(!dirty)return;
   try{
     fs.writeFileSync(file+".tmp",JSON.stringify(data),{mode:0o600});
     fs.renameSync(file+".tmp",file);dirty=false;
   }catch(e){console.error("traffic save",e.code)}
 }
 save();setInterval(save,5000).unref();process.on("exit",save);
 const recent=new Map();
 function trim(){
   const cutoff=date(Date.now()-30*day);
   for(const k of Object.keys(data.days))if(k<cutoff){delete data.days[k];dirty=true}
   for(const [id,t] of recent)if(Math.abs(t)<Date.now()-day)recent.delete(id);
 }
 trim();setInterval(trim,3600000).unref();
 route("POST","/api/traffic",async(req,res)=>{
   if(rateLimited("traffic:"+clientIp(req),240,60000))return fail(res,429,"limit");
   const b=await withBody(req,res,1024);
   if(!b)return;
   if(!pages.includes(b.page)||!sources.includes(b.source)||!["mobile","desktop"].includes(b.device)||!["zh","en","fr","es","ar","pt","ru","fa","ja","ko","vi","th","id","ms","hi","tr","de","it","nl","pl"].includes(b.lang)||
      ![b.visit,b.browser].every(x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x))||
      !(b.action==="view"||actions.includes(b.action)))return fail(res,400,"invalid");
   if(!/bot|spider|crawler|headless/i.test(req.headers["user-agent"]||"")){
     const key=date(Date.now()),r=data.days[key]??={visitors:{},pages:{},actions:{},sources:{},devices:{},langs:{}};
     const p=r.pages[b.page]??={pv:0,clicked:0,clicks:0};
     const id=key+b.page+b.visit;
     if(!recent.has(id)){
       p.pv++;
       recent.set(id,Date.now());
       if(recent.size>80000)recent.delete(recent.keys().next().value);
       const hash=crypto.createHash("sha256").update(b.browser).digest("hex").slice(0,20);
       r.visitors[hash]=1;
       add(r.sources,b.source);add(r.devices,b.device);add(r.langs,b.lang);
     }
     if(b.action!=="view"){
       if(recent.get(id)>0){p.clicked++;recent.set(id,-Date.now())}
       p.clicks++;add(r.actions,b.action);
     }
     dirty=true;
   }
   res.writeHead(204);res.end();
 });
 route("GET","/api/traffic/public",function(req,res){
   let pv=0,uv=new Set();
   for(const r of Object.values(data.days)){ for(const v of Object.values(r.pages||{}))pv+=Number(v.pv)||0; for(const id of Object.keys(r.visitors||{}))uv.add(id); }
   sendJSON(res,200,{ok:true,pv,uv,startedAt:data.start});
 });
 route("GET","/api/traffic/public",function(req,res){
   let pv=0,uv=new Set();
   for(const r of Object.values(data.days)){ for(const v of Object.values(r.pages||{}))pv+=Number(v.pv)||0; for(const id of Object.keys(r.visitors||{}))uv.add(id); }
   sendJSON(res,200,{ok:true,pv,uv:uv.size,startedAt:data.start});
 });
 route("GET","/api/admin/traffic",(req,res,m,url)=>{
   if(!isAdmin(req))return fail(res,401,"unauthorized");
   return report(res,url);
 });
 if(ops)ops.stats=report;
 function report(res,url){
   const n=Number(url.searchParams.get("days")),days=[1,7,30].includes(n)?n:7;
   const now=Date.now(),users=Object.values(db().users).filter(u=>u.createdBy!=="admin");
   const added={},seen=new Set(),total={pv:0,clicked:0,clicks:0,signups:0,pages:{},actions:{},sources:{},devices:{},langs:{}};
   for(const u of users)if(Number.isFinite(u.createdAt))add(added,date(u.createdAt));
   const rows=[];
   for(let i=days-1;i>=0;i--){
     const key=date(now-i*day),r=data.days[key];
     const row={date:key,measured:key>=date(data.start),signups:added[key]||0,pv:0,clicked:0,clicks:0,uv:0};
     total.signups+=row.signups;
     if(r){
       const ids=Object.keys(r.visitors);row.uv=ids.length;ids.forEach(id=>seen.add(id));
       for(const [page,v] of Object.entries(r.pages)){
         merge(total.pages[page]??={},v);
         for(const k of ["pv","clicks","clicked"]){row[k]+=v[k];total[k]+=v[k]}
       }
       for(const k of ["actions","sources","devices","langs"])merge(total[k],r[k]);
     }
     rows.push(row);
   }
   total.uv=seen.size;
   sendJSON(res,200,{ok:true,start:data.start,now,rows,total,users:users.length,today:added[date(now)]||0});
 }
};

