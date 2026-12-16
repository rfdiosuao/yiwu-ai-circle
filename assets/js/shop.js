"use strict";
const form=document.querySelector("form[data-pid]");
const en=document.documentElement.lang==="en";
if(form){
 const {number,pid}=form.dataset;
 const post=(kind,fields={})=>fetch("/api/shop/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({number,pid,kind,...fields}),keepalive:true});
 post("product").catch(()=>{});
 form.onsubmit=async event=>{
   event.preventDefault();
   const btn=form.querySelector("button"),status=form.querySelector("[role=status]");
   btn.disabled=true;
   try{
     const fields=Object.fromEntries(new FormData(form));
     const res=await post("inquiry",{...fields,consent:fields.consent==="on"});
     const data=await res.json();
     if(!data.ok){
       if(data.error==="own")status.textContent=en?"This is your own listing.":"不能向自己的商品询价。";
       else status.textContent=en?"Not sent. Check details or contact the seller directly.":"未发送，请核对资料或直接联系商家。";
       btn.disabled=false;return;
     }
     form.reset();
     btn.textContent=en?"Sent":"已发送";
     status.textContent=en?"Delivered to the seller’s inbox.":"询价已送达商家收件箱。";
   }catch{status.textContent=en?"Check your connection.":"请检查网络连接。";btn.disabled=false}
 };
}
