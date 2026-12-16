(function(){
 function refresh(){
   const a=document.getElementById("catalogEntry");
   if(!a)return;
   const en=document.documentElement.lang==="en";
   a.href=en?"/en/catalog":"/catalog";
   a.textContent=en?"Supplier products ↗":"档口选品 ↗";
 }
 refresh();document.addEventListener("ywai:languagechange",refresh);
})();