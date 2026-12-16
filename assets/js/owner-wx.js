(()=>{
 const box=document.querySelector("#ownerWx"),btn=box.querySelector("button"),out=box.querySelector("output");
 if(!btn.dataset.wx){box.remove();return}
 const compact=matchMedia("(max-width: 1279px)");
 function place(){
   if(compact.matches)document.querySelector("#main").prepend(box);
   else document.querySelector(".masthead .brand").after(box);
 }
 place(); compact.addEventListener("change",place);
 let timer;
 btn.onclick=async()=>{
   clearTimeout(timer);
   const id=btn.dataset.wx,en=document.documentElement.lang.startsWith("en");
   try{
     await navigator.clipboard.writeText(id);
     out.textContent=en?"Copied · "+id:"微信号已复制 · "+id;
     timer=setTimeout(()=>out.textContent="",4500);
   }catch{
     out.textContent=(en?"WeChat ID · ":"微信号 · ")+id;
     const range=document.createRange();range.selectNodeContents(out.lastChild);
     range.setStart(out.lastChild,out.textContent.length-id.length);
     const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
   }
 };
 document.addEventListener("click",e=>{if(!box.contains(e.target))out.textContent=""});
})();
