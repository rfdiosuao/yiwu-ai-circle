"use strict";
const {spawn}=require("node:child_process");
const path=require("node:path");
module.exports=({route,withBody,rateLimited,clientIp,fail,sendJSON})=>{
  const root=process.env.YW_TRANSLATION_ROOT||"/opt/yiwu-ai-circle";
  const cache=new Map();
  let child,tail=Promise.resolve(),pending=0;
  function run(to,texts){
    return new Promise((resolve,reject)=>{
      if(!child){
        child=spawn(path.join(root,"translation-env/bin/python"),["-u",path.join(root,"lang16/worker20.py")],{stdio:["pipe","pipe","inherit"]});
        const proc=child;
        proc.once("exit",()=>{if(child===proc)child=null});
        proc.stdin.on("error",()=>{});
      }
      const p=child;
      let buf="";
      const timer=setTimeout(failed,30000);
      function done(){
        clearTimeout(timer);
        p.stdout.off("data",read);p.off("exit",failed);p.off("error",failed);
      }
      function failed(){done();child=null;p.kill();reject(Error("translation unavailable"))}
      function read(chunk){
        buf+=chunk;
        if(!buf.includes("\n"))return;
        done();
        try{
          const out=JSON.parse(buf);
          if(!Array.isArray(out)||out.length!==texts.length)throw Error();
          resolve(out);
        }catch{reject(Error("translation unavailable"))}
      }
      p.once("error",failed);p.once("exit",failed);p.stdout.on("data",read);
      p.stdin.write(JSON.stringify({texts,to})+"\n");
    });
  }
  route("POST","/api/languages/translate",async(req,res)=>{
    if(rateLimited("lang16:"+clientIp(req),100,60000)||pending>=16)return fail(res,429,"busy");
    const body=await withBody(req,res,24000);if(!body)return;
    const {to,texts}=body;
    if(!["ar","es","ru","fr","pt","fa","ja","ko","vi","th","id","ms","hi","tr","de","it","nl","pl"].includes(to)||!Array.isArray(texts)||!texts.length||texts.length>40||
      texts.some(x=>typeof x!=="string"||x.length>1200)||texts.join("").length>3200)return fail(res,400,"invalid");
    const key=x=>to+"|"+x;
    pending++;
    const task=tail.then(async()=>{
      const missing=texts.filter(x=>!cache.has(key(x)));
      if(missing.length){
        const out=await run(to,missing);
        missing.forEach((x,i)=>cache.set(key(x),out[i]));
      }
      const result=texts.map(x=>cache.get(key(x)));
      while(cache.size>12000)cache.delete(cache.keys().next().value);
      return result;
    });
    tail=task.catch(()=>{});
    try{sendJSON(res,200,{ok:true,texts:await task})}
    catch{fail(res,503,"unavailable")}
    finally{pending--}
  });
};
