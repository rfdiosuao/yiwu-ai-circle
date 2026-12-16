"use strict";
const fs=require("node:fs"),crypto=require("node:crypto");
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const root="https://yiwuai.homes";
const day=86400000;
const date=t=>new Date(t+28800000).toISOString().slice(0,10);
const key=()=>crypto.randomBytes(8).toString("hex");
const kinds=["profile","product","phone","wechat","website","social","inquiry"];
module.exports=function({db,store,route,currentUser,withBody,fail,sendJSON,rateLimited,clientIp,str,publicNumbers}){
 const owner=n=>db().users[db().publicNumbers[n]]?.id;
 const list=uid=>(db().profiles[uid]?.gallery||[]).filter(g=>g.listed&&g.src&&g.pid);
 function count(uid,kind){
  const stats=db().shopStats??={};
  const days=stats[uid]??={};
  const today=date(Date.now());
  const row=days[today]??={};
  row[kind]=(row[kind]||0)+1;
  for(const k of Object.keys(days))if(k<date(Date.now()-29*day))delete days[k];
  store.save();
 }
 route("GET","/api/shop/me",(req,res)=>{
  const user=currentUser(req);
  if(!user)return fail(res,401,"login");
  const totals=Object.fromEntries(kinds.map(k=>[k,0]));
  for(const [d,v] of Object.entries(db().shopStats?.[user.id]||{})){
   if(d>=date(Date.now()-29*day))for(const k of kinds)totals[k]+=v[k]||0;
  }
  res.setHeader("Cache-Control","private, no-store");
  sendJSON(res,200,{ok:true,totals,inbox:db().shopInbox?.[user.id]||[]});
 });
 route("POST","/api/shop/action",async(req,res)=>{
  const data=await withBody(req,res,4096);if(!data)return;
  const uid=owner(data.number),user=currentUser(req);
  if(!uid||!kinds.includes(data.kind))return fail(res,400,"invalid");
  if(user?.id===uid)return data.kind==="inquiry"?fail(res,400,"own"):sendJSON(res,200,{ok:true});
  const item=list(uid).find(g=>g.pid===data.pid);
  if(["product","inquiry"].includes(data.kind)&&!item)return fail(res,404,"missing");
  if(data.kind==="inquiry"){
   const qty=Number(data.qty),contact=str(data.contact,100),note=str(data.note,300);
   if(!Number.isSafeInteger(qty)||qty<1||qty>99999999||contact.length<3||data.consent!==true)return fail(res,400,"invalid");
   if(rateLimited("quote:"+clientIp(req),8,3600000))return fail(res,429,"limit");
   const inboxes=db().shopInbox??={};
   const inbox=inboxes[uid]??=[];
   if(inbox.length>=500)return fail(res,409,"full");
   inbox.unshift({id:key(),at:Date.now(),pid:item.pid,label:item.label,qty,contact,note});
  }else if(rateLimited("shop-hit:"+clientIp(req),100,60000))return fail(res,429,"limit");
  count(uid,data.kind);
  sendJSON(res,200,{ok:true});
 });
 route("POST","/api/shop/archive",async(req,res)=>{
  const u=currentUser(req);if(!u)return fail(res,401,"login");
  const b=await withBody(req,res,512);if(!b)return;
  const inbox=db().shopInbox?.[u.id]||[];
  const item=inbox.find(x=>x.id===b.id);
  if(!item)return fail(res,404,"missing");
  item.done=!!b.done;
  store.save();sendJSON(res,200,{ok:true});
 });
 function products(){
  const rows=[];
  for(const [uid,p] of Object.entries(db().profiles)){
   const number=publicNumbers.get(uid);
   if(!number||!db().users[uid])continue;
   for(const g of list(uid))rows.push({number,p,g});
  }
  return rows;
 }
 const baseMap=fs.readFileSync(__dirname+"/../sitemap.xml","utf8");
 function page(req,res,path){
  const reply=(mime,content,status=200)=>{
   res.writeHead(status,{"Content-Type":mime,"Cache-Control":"no-cache"});
   res.end(req.method==="HEAD"?undefined:content);return true;
  };
  if(path==="/sitemap.xml"){
   const urls=["/catalog","/en/catalog"];
   for(const {number,g} of products())for(const lang of ["","/en"])urls.push(lang+"/"+number+"/p/"+g.pid);
   return reply("application/xml; charset=utf-8",baseMap.replace("</urlset>",urls.map(x=>"<url><loc>"+root+x+"</loc></url>").join("\n")+"</urlset>"));
  }
  const match=path.match(/^\/(?:en\/)?(\d{5,8})\/p\/([a-f0-9]{16})(\/image)?$/);
  if(!match&&!["/catalog","/en/catalog"].includes(path))return false;
  const en=path.startsWith("/en/"),t=(cn,us)=>en?us:cn;
  const n=match?.[1],uid=n&&owner(n),p=uid&&db().profiles[uid];
  const g=uid&&list(uid).find(x=>x.pid===match[2]);
  if(match&&!g)return reply("text/plain; charset=utf-8",t("商品不存在或已下架","Product unavailable"),404);
  if(match?.[3]){
   const [meta,b64]=g.src.split(",");
   return reply(meta.slice(5,-7),Buffer.from(b64,"base64"));
  }
  const cn=path.replace(/^\/en/,""),canonical=root+path;
  const title=g?(en&&g.enName||g.label):t("档口选品","Source from Yiwu");
  const desc=g?(en&&g.enDesc||g.description||p.tagline||title):t("查找义乌商家的在售商品，直接向档口询价。","Browse products from Yiwu suppliers and request a quote.");
  const image=root+cn+"/image";
  const schema=g?{"@context":"https://schema.org","@type":"Product",name:title,description:desc,image,url:canonical,sku:g.pid}:{"@context":"https://schema.org","@type":"CollectionPage",name:title,url:canonical};
  let body;
  if(g){
   body=`<main class="detail"><img src="${cn}/image" alt="${esc(title)}"><section><a href="/${n}">${esc(p.nickname)} · ID ${n} ↗</a><h1>${esc(title)}</h1><p>${esc(desc)}</p>
   ${g.moq?'<strong>'+t("起订量 ","MOQ ")+g.moq+'</strong>':""}
   <form data-number="${n}" data-pid="${g.pid}"><h2>${t("向商家询价","Request a quote")}</h2>
   <label>${t("采购数量","Quantity")}<input required name="qty" type="number" min="1" max="99999999" value="${g.moq||1}"></label>
   <label>${t("邮箱、电话或微信","Email, phone or WeChat")}<input required name="contact" minlength="3" maxlength="100"></label>
   <label>${t("规格及交货要求（选填）","Requirements (optional)")}<textarea name="note" maxlength="300"></textarea></label>
   <label><input required type="checkbox" name="consent"> ${t("同意将上述资料发送给该商家","Share these details with this seller")}</label>
   <button>${t("发送询价","Send inquiry")}</button><p role="status"></p></form></section></main>`;
  }else{
   const q=str(new URL(req.url,root).searchParams.get("q"),80);
   const query=q.toLowerCase().split(/\s+/);
   const rows=products().filter(({g,p})=>{const text=[g.label,g.description,g.enName,g.enDesc,p.nickname,...(p.tags||[])].join(" ").toLowerCase();return query.every(k=>text.includes(k));});
   const pg=Math.max(1,parseInt(new URL(req.url,root).searchParams.get("page"),10)||1);
   const more=i=>'?page='+i+'&amp;q='+encodeURIComponent(q);
   body=`<main><h1>${title}</h1><p>${desc}</p><form class="search"><input name="q" aria-label="Search" maxlength="80" value="${esc(q)}" placeholder="${t("商品、商家或英文关键词","Products or suppliers")}"><button>${t("搜索","Search")}</button></form><section class="grid">${rows.slice((pg-1)*24,pg*24).map(({number,g,p})=>`<a href="${en?"/en":""}/${number}/p/${g.pid}"><img loading="lazy" src="/${number}/p/${g.pid}/image" alt=""><h2>${esc(en&&g.enName||g.label)}</h2>${esc(p.nickname)}</a>`).join("")||t("暂无匹配商品","No matching products")}</section><nav>${pg>1?'<a href="'+more(pg-1)+'">←</a>':''}<a href="/profile.html">${t("在我的档口发布商品","List a product")}</a>${pg*24<rows.length?'<a href="'+more(pg+1)+'">→</a>':''}</nav></main>`;
  }
  return reply("text/html; charset=utf-8",`<!doctype html><html lang="${t("zh-CN","en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${esc(p?.nickname||t("义乌AI圈","Yiwu AI Circle"))}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canonical}"><link rel="alternate" hreflang="zh-CN" href="${root+cn}"><link rel="alternate" hreflang="en" href="${root}/en${cn}"><link rel="stylesheet" href="/assets/shop.css"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,"\\u003c")}</script><script defer src="/assets/js/shop.js"></script><script src="/assets/js/traffic.js?v=1612" defer></script><link rel="stylesheet" href="/assets/world.css?v=1620"><script defer src="/assets/js/world.js?v=1620"></script></head><body><nav><a href="/"><img src="/assets/img/logo.png" alt="义乌AI圈"></a><a href="${en?"/en":""}/catalog">${t("档口选品","Products")}</a><a href="${en?"":"/en"}${cn}">${t("English","中文")}</a></nav>${body}</body></html>`);
 }
 return page;
};
