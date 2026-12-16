"use strict";
window.paintTraffic=function(){
 const box=document.querySelector("#trafficPanel");
 if(!box)return;
 const names={index:"首页",catalog:"商品中心",product:"商品详情",products:"AI 工具",profile:"个人主页",merchants:"商家",posts:"社区",orders:"接单大厅",events:"活动列表",event:"活动详情",login:"登录",certify:"认证",legal:"条款",about:"关于",wechat:"微信",call:"电话",shop:"店铺外链",signup:"登录 / 认证入口",search:"搜索按钮",order:"派单 / 接单",inquiry:"询价",nav:"导航",direct:"直接 / 无来源",internal:"站内跳转",google:"Google",bing:"Bing",baidu:"百度",social:"社交平台",other:"其他",mobile:"手机 / 窄屏",desktop:"电脑 / 宽屏",zh:"中文",en:"英文",ar:"阿拉伯语",es:"西班牙语",fr:"法语",pt:"葡萄牙语",ru:"俄语",fa:"波斯语",ja:"日语",ko:"韩语",vi:"越南语",th:"泰语",id:"印尼语",ms:"马来语",hi:"印地语",tr:"土耳其语",de:"德语",it:"意大利语",nl:"荷兰语",pl:"波兰语"};
 const num=n=>n.toLocaleString("zh-CN"),pct=(x,n)=>n?(100*x/n).toFixed(1)+"%":"—";
 const stamp=n=>new Date(n+28800000).toISOString().slice(0,16).replace("T"," ");
 let days=7,metric="pv",data,seq=0;
 const metrics={pv:"浏览量",uv:"访客",clicks:"点击",ctr:"点击率",signups:"新增注册"};
 const buttons=(map,sel,attr)=>Object.entries(map).map(([k,v])=>'<button type="button" '+attr+'="'+k+'" aria-pressed="'+(k===String(sel))+'">'+v+'</button>').join("");
 const kpi=(title,value,sub)=>'<div class="kpi"><div class="kpi__label">'+title+'</div><div class="kpi__value">'+value+'</div><div class="kpi__foot">'+sub+'</div></div>';
 function table(title,heads,rows){
   return '<section class="panel"><div class="panel__head"><b>'+title+'</b></div><div class="tbl-wrap"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+ (rows.map(row=>'<tr class="is-static">'+row.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")||'<tr><td colspan="'+heads.length+'">暂无记录</td></tr>')+'</tbody></table></div></section>';
 }
 const sorted=m=>Object.entries(m).sort((a,b)=>(b[1].pv??b[1])-(a[1].pv??a[1]));
 function paint(){
   const d=data,t=d.total,rows=d.rows,first=stamp(d.start);
   const daily=rows.slice().reverse().map(r=>[r.date,...Object.keys(metrics).map(k=>!r.measured&&k!=="signups"?"—":k==="ctr"?pct(r.clicked,r.pv):r[k])]);
   const breakdown=(title,m,n)=>table(title,["分类","次数","占比"],sorted(m).map(([k,x])=>[names[k],x,pct(x,n)]));
   const vals=rows.map(r=>!r.measured&&metric!=="signups"?null:metric==="ctr"?r.pv?100*r.clicked/r.pv:null:r[metric]),max=Math.max(1,...vals);
   const expanded=box.querySelector("details")?.open;
   box.innerHTML='<div class="trLine"><b>全站数据 · 北京时间</b><div>'+buttons({1:"今天",7:"近 7 天",30:"近 30 天"},days,"data-days")+'<button data-reload>刷新</button><button data-csv>导出日报</button></div></div>'+
   '<p class="opsSummary">'+(days===1?'今天':'近 '+days+' 天')+'，'+num(t.uv)+' 位访客 · '+num(t.clicks)+' 次点击 · '+num(t.signups)+' 人注册</p><div class="trCards">'+kpi("浏览量 PV",num(t.pv),"含重复打开")+kpi("独立访客 UV",num(t.uv),"区间内按浏览器去重")+kpi("总点击",num(t.clicks),"按钮与链接")+kpi("页面点击率",pct(t.clicked,t.pv),num(t.clicked)+" 次浏览发生点击")+kpi("新增注册",num(t.signups),"今日新增 "+d.today)+kpi("注册用户总数",num(d.users),"现有账号 · 排除后台创建")+'</div>'+
   '<section class="panel trChart"><div class="trLine"><b>每日趋势</b><div>'+buttons(metrics,metric,"data-metric")+'</div></div><div class="trBars">'+rows.map((r,i)=>{
     const v=vals[i],txt=v===null?"—":metric==="ctr"?v.toFixed(1)+"%":v;
     return '<div title="'+r.date+' '+metrics[metric]+' '+txt+'"><small>'+txt+'</small><i style="height:'+Math.max(1,105*v/max)+'px;background:'+(v?"#12665a":"#d5d1c9")+'"></i><small>'+r.date.slice(5)+'</small></div>';
   }).join("")+'</div><p>更新于 '+stamp(d.now)+' · 流量从 '+first+' 起采集，首日为部分数据。— 表示未采集或无分母。点击率为发生点击的浏览次数占比。</p></section>'+
   '<details '+(expanded?'open':'')+'><summary>查看页面排行、来源、语言和每日明细</summary><div class="trGrid">'+table("页面排行",["页面","浏览","点击","点击率"],sorted(t.pages).map(([k,x])=>[names[k],x.pv,x.clicks,pct(x.clicked,x.pv)]))+breakdown("点击去向",t.actions,t.clicks)+breakdown("浏览来源",t.sources,t.pv)+breakdown("浏览设备",t.devices,t.pv)+breakdown("页面语言",t.langs,t.pv)+table("逐日明细",["日期","PV","UV","点击","点击率","注册"],daily)+'</div></details>';
   box.querySelector("[data-csv]").onclick=()=>{
     const a=document.createElement("a");a.download="yiwu-"+rows.at(-1).date+"-"+days+"d.csv";
     a.href=URL.createObjectURL(new Blob(["\ufeff日期,浏览量,访客,点击,点击率,注册\r\n"+daily.map(x=>x.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
   };
 }
 async function refresh(){
   const n=++seq;
   try{
     const r=await fetch("/api/admin/traffic?days="+days,{cache:"no-store"}),d=await r.json();
     if(n!==seq)return;
     if(!d.ok)throw Error();
     data=d;paint();
   }catch{if(n===seq)box.innerHTML='统计读取失败，请检查后台登录状态。<button data-reload>重试</button>'}
 }
 box.onclick=e=>{
   const b=e.target.closest("button");if(!b)return;
   if(b.dataset.metric){metric=b.dataset.metric;paint()}
   if(b.dataset.days)days=Number(b.dataset.days);
   if(b.dataset.days||b.hasAttribute("data-reload"))refresh();
 };
 refresh();
};
