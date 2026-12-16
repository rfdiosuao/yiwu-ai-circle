(function(){
  "use strict";
  const fields=["website","yiwugo","chinagoods","instagram","tiktok","whatsapp","telegram","facebook","feishu","douyin","linkedin","x","youtube","other"];
  function link(value){
    if(!value || value.length>600 || /[\s\\]/.test(value)) return "";
    try{
      const u=new URL(/^https?:\/\//i.test(value)?value:"https://"+value);
      if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.href.length>600)return "";
      return u.href;
    }catch{return "";}
  }
  function normalize(key,input){
    const v=typeof input==="string"?input.trim():"";
    if(!v)return "";
    if(key==="website"||key==="other")return link(v);
    if(["linkedin","x","youtube"].includes(key)){
      const handle=v.replace(/^@/,"");
      if(!handle.includes("/")){
        if(key==="x")return /^[a-zA-Z0-9_]{1,15}$/.test(handle)?"https://x.com/"+handle:"";
        if(key==="linkedin")return /^[a-zA-Z0-9-]{1,100}$/.test(handle)?"https://www.linkedin.com/in/"+handle+"/":"";
        return /^[\p{L}\p{N}_.-]{1,50}$/u.test(handle)?"https://www.youtube.com/@"+handle:"";
      }
      const url=link(v);
      if(!url)return "";
      const u=new URL(url),host=u.hostname.replace(/^www\./,"");
      if(key==="x")return ["x.com","twitter.com","mobile.twitter.com"].includes(host)&&/^\/[a-zA-Z0-9_]{1,15}\/?$/.test(u.pathname)?"https://x.com/"+u.pathname.split("/")[1]:"";
      if(key==="linkedin")return /(^|\.)linkedin\.com$/.test(host)&&/^\/(in|company|school|showcase)\/[^/]+\/?$/.test(u.pathname)?u.origin+u.pathname:"";
      return ["youtube.com","m.youtube.com"].includes(host)&&/^\/(?:@|channel\/|c\/|user\/)[^/]+\/?$/.test(u.pathname)?u.origin+u.pathname:"";
    }
    if(key==="telegram"||key==="facebook"){
      if(!v.includes("/") && !/^(?:www\.)?facebook\.com$/i.test(v)){
        const name=v.replace(/^@/,"");
        if(key==="telegram")return /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(name)?"https://t.me/"+name:"";
        return /^[a-zA-Z0-9.]{1,80}$/.test(name)?"https://www.facebook.com/"+name:"";
      }
    }
    if(key==="yiwugo"||key==="chinagoods"){
      const url=link(v.replace(/^http:\/\//i,"https://"));
      if(!url)return "";
      const u=new URL(url),domain=key+".com";
      if(u.hostname!==domain&&!u.hostname.endsWith("."+domain))return "";
      const prefix=u.hostname.slice(0,-domain.length);
      if(!prefix||/^(www|m|wap|en|cn)\.$/.test(prefix)){
        if(u.pathname==="/"&&!u.search&&!u.hash.startsWith("#/"))return "";
      }
      return url;
    }
    const sites={telegram:["t.me","telegram.me"],facebook:["facebook.com","fb.com"],feishu:["feishu.cn","larksuite.com"],douyin:["douyin.com"]};
    if(sites[key]){
      const url=link(v);
      if(!url)return "";
      const u=new URL(url);
      return u.pathname!=="/" && sites[key].some(host=>u.hostname===host||u.hostname.endsWith("."+host)) ? url:"";
    }
    if(key==="whatsapp"){
      const digits=v.replace(/[\s()-]/g,"").replace(/^\+/,"");
      return /^[1-9]\d{6,14}$/.test(digits)?digits:"";
    }
    const host=key==="instagram"?"instagram.com":"tiktok.com";
    let handle=v;
    if(v.includes("/")){
      const href=link(v);
      if(!href)return "";
      const u=new URL(href);
      if(u.hostname!==host&&u.hostname!=="www."+host)return "";
      handle=u.pathname.slice(1).replace(/\/$/,"");
      if(key==="tiktok"&&!handle.startsWith("@"))return "";
    }
    handle=handle.replace(/^@/,"");
    if(!/^[a-zA-Z0-9_][a-zA-Z0-9_.]*$/.test(handle)||handle.endsWith(".")||handle.includes("..")||handle.length>(key==="instagram"?30:24))return "";
    return handle;
  }
  function href(key,value){
    const v=normalize(key,value);
    if(!v)return "";
    if(key==="whatsapp")return "https://wa.me/"+v;
    if(key==="instagram")return "https://www.instagram.com/"+v+"/";
    if(key==="tiktok")return "https://www.tiktok.com/@"+v;
    return v;
  }
  const api={fields,normalize,href};
  if(typeof module!=="undefined")module.exports=api;
  else window.ProfileContacts=api;
})();
