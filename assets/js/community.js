(function(){
  const cache=new Map(), active=new Set();
  let timer;
  function refresh(){
    if(document.documentElement.dataset.world)return;
    const lang=document.documentElement.lang==="en"?"en":"zh";
    const batch=new Set();
    document.querySelectorAll("[data-community-text]").forEach(el=>{
      if(!el.hasAttribute("data-original"))el.dataset.original=el.textContent;
      const source=el.dataset.original,key=lang+"|"+source;
      const han=/[一-鿿]/.test(source);
      const needs=lang==="en"?han:!han && /[a-zA-Z]{2}/.test(source);
      const output=needs && cache.get(key)||source;
      if(el.textContent!==output)el.textContent=output;
      if(needs&&!cache.has(key)&&!active.has(key)&&batch.size<16)batch.add(source);
    });
    if(!batch.size||active.size)return;
    const texts=Array.from(batch);
    texts.forEach(x=>active.add(lang+"|"+x));
    fetch("/api/posts/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lang,texts})})
      .then(r=>r.json()).then(r=>{
        if(!r.ok)throw Error();
        texts.forEach((x,i)=>cache.set(lang+"|"+x,r.texts[i]));
      }).catch(()=>texts.forEach(x=>cache.set(lang+"|"+x,x)))
      .finally(()=>{active.clear();schedule()});
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(refresh,50);}
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  document.addEventListener("ywai:languagechange",schedule);
  schedule();
})();
