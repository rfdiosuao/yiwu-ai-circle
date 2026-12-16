(()=>{
 const path=location.pathname;
 if(navigator.webdriver||path==="/admin.html")return;
 const page=/^\/\d+\/?$/.test(path)?"profile":path.startsWith("/e/")?"event":/\/p\//.test(path)?"product":path.endsWith("/catalog")?"catalog":path==="/"?"index":path.slice(1).replace(/\.html$/,"").replace("about-en","about");
 const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
 let browser=rand(),visit=rand(),source="direct";
 try{
   const k="yw.traffic",saved=JSON.parse(localStorage.getItem(k));
   if(saved&&saved.until>Date.now()&&/^[a-f0-9]{32}$/.test(saved.id))browser=saved.id;
   else localStorage.setItem(k,JSON.stringify({id:browser,until:Date.now()+2592000000}));
 }catch{}
 if(document.referrer)try{
   const h=new URL(document.referrer).hostname;
   source=h===location.hostname?"internal":/(^|\.)bing\.com$/.test(h)?"bing":/(^|\.)google\./.test(h)?"google":/(^|\.)baidu\.com$/.test(h)?"baidu":/weixin|facebook|instagram|tiktok|douyin|t\.co$/.test(h)?"social":"other";
 }catch{}
 function send(action){
   fetch("/api/traffic",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,credentials:"omit",body:JSON.stringify({page,visit,browser,source,action,device:innerWidth<=760?"mobile":"desktop",lang:document.documentElement.dataset.world||(document.documentElement.lang.startsWith("en")?"en":"zh")})}).catch(()=>{});
 }
 document.addEventListener("DOMContentLoaded",()=>setTimeout(()=>send("view"),0));
 addEventListener("pageshow",e=>{if(e.persisted){visit=rand();send("view")}});
 document.addEventListener("click",e=>{
   if(!e.isTrusted)return;
   const a=e.target.closest("a[href],button,[role=button],input[type=submit]");
   if(!a||a.disabled)return;
   const is=s=>a.matches(s);
   send(a.closest("#ownerWx")||is("#pContact [data-copy]")?"wechat":is('[href^="tel:"]')?"call":
     a.closest(".shop-front")||is('[href*="yiwugo.com"],[href*="chinagoods.com"]')?"shop":
     is("[data-search-btn],.finder form button,form.search button")?"search":
     is('[href*="login.html"],[href*="certify.html"],[data-auth-entry]')?"signup":
     is("[data-publish],[data-apply-order],[data-apply-form] button[type=submit]")?"order":
     is("[data-flip],[data-submit]")&&page==="event"?"event":
     is("form[data-pid] button,.quote-link")?"inquiry":a.closest("nav,header")?"nav":"other");
 },true);
})();
