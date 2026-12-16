(()=>{
 const open=document.getElementById("opsOpen");
 if(!open)return;
 const d=document.createElement("dialog");
 d.id="opsDialog";
 d.innerHTML=`<style>
 #opsDialog{box-sizing:border-box;margin:auto;width:min(580px,94vw);max-height:88vh;overflow:auto;border:0;border-radius:20px;background:#fffdf8;color:#242219;padding:26px;box-shadow:0 20px 80px #0003}
 #opsDialog::backdrop{background:#17130c80} #opsOpen{white-space:nowrap;flex-shrink:0} #opsDialog p{font-size:14px;margin:12px 0}
 #opsDialog button,#opsDialog input,#opsDialog select{font:inherit;border:1px solid #dedacf;background:white;color:inherit;padding:8px;border-radius:9px;max-width:100%}
 #opsDialog button{cursor:pointer} #opsDialog button:disabled{opacity:.5}
 #opsDialog button[type=submit]{background:#b6371e;color:white;padding:10px 18px}
 #opsDialog section{margin:12px 0;border-top:1px solid #ddd6c7;padding-top:12px;overflow-wrap:anywhere}
 #opsDialog form{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:14px}
 #opsDialog aside{padding:14px;background:#f6ebd8;margin:12px 0}
 #opsDialog form>div{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 #opsDialog label{cursor:pointer}#opsDialog input{accent-color:#146258}
 #trafficPanel summary{cursor:pointer;padding:16px 0;font-weight:600}
 #trafficPanel .opsSummary{font-size:clamp(16px,2vw,23px);font-weight:700;line-height:1.5;margin:18px 0}
 @media(prefers-reduced-motion:no-preference){
 @keyframes opsIn{from{opacity:0;transform:translateY(7px) scale(.99)}to{opacity:1;transform:none}}
 #opsDialog[open],#trafficPanel details[open] .trGrid,#trafficPanel .trCards{animation:opsIn .24s cubic-bezier(.18,.88,.32,1.1)}
 #opsDialog button,#opsOpen,#trafficPanel button,.side__nav button{transition:transform .16s ease-out,background-color .16s}
 #opsDialog button:active,#opsOpen:active,#trafficPanel button:active,.side__nav button:active{transform:scale(.96)}
 }
 </style>
 <button type="button" style="float:right" aria-label="关闭">×</button>
 <h2>AI 接入管理</h2><p>API · CLI · MCP　每日额度按北京时间重置</p>
 <form><input name="label" placeholder="助手名称" required maxlength="32" aria-label="助手名称">
 <select name="days" aria-label="有效期"><option>1 天</option><option>7 天</option><option selected>30 天</option><option>90 天</option></select>
 <label>每日 <input type="number" min="1" max="5000" value="100" name="quota" style="width:82px"> 次</label>
 <div style="width:100%"><label><input type="checkbox" name="scope" value="read" checked> 查看统计与列表</label>　<label><input type="checkbox" name="scope" value="event"> 发布活动</label>　<label><input type="checkbox" name="scope" value="order"> 派单</label>
 <label><input type="checkbox" name="scope" value="post"> 发帖</label>
 <label><input type="checkbox" name="scope" value="product"> 商品上架</label>
 <label><input type="checkbox" name="scope" value="phone"> 查手机号</label></div>
 <button type="button" id="opsFull">全选运营权限</button>
 <button type="submit">生成密钥</button></form>
 <p role="alert" style="color:#aa3019"></p>
 <aside hidden>仅显示一次，请保存至 YIWU_OPS_KEY
 <input readonly type="password" aria-label="新密钥"><button type="button">复制密钥</button></aside>
 <details><summary>如何接入</summary><p>POST https://yiwuai.homes/api/ops/v1<br>Authorization: Bearer &lt;Key&gt;<br>Content-Type: application/json</p>
 <code>{"action":"stats","input":{"days":7}}</code><p>stats 流量 · events 活动报名统计 · orders 订单进度。phone 按 ID 查电话，gallery 查相册。post、product、event 和 order 先预览，携带原参数及返回的 confirm 才会正式发布。</p></details>
 <div id="opsList"></div>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),form=find("form"),alert=find("[role=alert]"),list=find("#opsList"),secret=find("aside input"),copy=find("aside button");
 find("#opsFull").onclick=()=>form.querySelectorAll("[name=scope]").forEach(n=>n.checked=true);
 const clear=()=>{secret.value="";find("aside").hidden=true;copy.textContent="复制密钥"};
 d.addEventListener("close",()=>{clear();form.reset();list.replaceChildren()});
 find("button").onclick=()=>d.close();
 async function api(body){
  const r=await fetch("/api/admin/ops-keys",body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
  const j=await r.json();
  if(!r.ok)throw Error(j.message||"操作失败，请刷新后重新登录");
  return j;
 }
 const error=e=>alert.textContent=e.message;
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(secret.value);copy.textContent="已复制"}catch{secret.type="text";secret.select()}};
 async function refresh(){
  const data=await api();
  list.replaceChildren();
  for(const k of data.keys){
   const row=document.createElement("section"),title=document.createElement("strong"),info=document.createElement("p");
   title.textContent=k.name+" · "+k.id;
   const state=k.revoked?"已撤销":k.expires<=Date.now()?"已过期":"";
   const used=k.day===new Date(Date.now()+28800000).toISOString().slice(0,10)?k.used:0;
   info.textContent=k.scopes.map(s=>({read:"查询",event:"活动",order:"派单",post:"发帖",product:"上架",phone:"查电话"})[s]).join(" / ")+"　今日 "+used+"/"+k.limit+"　"+new Date(k.expires).toLocaleDateString()+" 到期　"+state;
   row.append(title,info);
   if(!state){
    const btn=document.createElement("button");btn.textContent="撤销";
    btn.onclick=async()=>{if(confirm("撤销并删除 "+k.name+"？"))try{await api({revoke:k.id});clear();await refresh()}catch(e){error(e)}};
    row.prepend(btn);btn.style.float="right";
   }
   list.append(row);
  }
 }
 open.onclick=()=>{alert.textContent="";d.showModal();refresh().catch(error)};
 form.onsubmit=async e=>{
  e.preventDefault();alert.textContent="";
  if(form.querySelector("[value=phone]").checked&&!confirm("这把密钥可以按用户 ID 读取注册手机号。确认授权？"))return;
  const f=new FormData(form),btn=find("[type=submit]");btn.disabled=true;
  try{
   const j=await api({name:f.get("label"),scopes:f.getAll("scope"),limit:Number(f.get("quota")),days:parseInt(f.get("days"))});
   if(!d.open)return;
   clear();secret.type="password";secret.value=j.token;find("aside").hidden=false;form.reset();await refresh();
  }catch(e){error(e)}finally{btn.disabled=false}
 };
})();
