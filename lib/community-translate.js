const {execFile}=require("node:child_process");
const root=process.env.YW_TRANSLATION_ROOT || "/opt/yiwu-ai-circle";
const cache=new Map();
const pending=new Map();
let tail=Promise.resolve();
function infer(texts,lang){
  return new Promise((resolve,reject)=>{
    const job=execFile(root+"/translation-env/bin/python",[root+"/translation/translate.py"],{timeout:25000},(err,out)=>{
      if(err)return reject(err);
      try{
        const rows=JSON.parse(out);
        if(rows.length!==texts.length||rows.some(x=>typeof x!=="string"||!x.trim())) throw Error("Invalid translation");
        resolve(rows);
      }catch(e){reject(e)}
    });
    job.stdin.on("error",reject);
    job.stdin.end(JSON.stringify({texts,lang}));
  });
}
module.exports=async function translate(texts,lang){
  const key=x=>lang+"|"+x;
  const missing=[...new Set(texts)].filter(x=>!cache.has(key(x))&&!pending.has(key(x)));
  if(missing.length){
    if(pending.size>100)throw Error("Queue full");
    const task=tail.then(()=>infer(missing,lang)).then(rows=>{
      missing.forEach((x,i)=>{
        cache.set(key(x),rows[i]);
        if(cache.size>4000)cache.delete(cache.keys().next().value);
      });
    }).finally(()=>missing.forEach(x=>pending.delete(key(x))));
    tail=task.catch(()=>{});
    missing.forEach(x=>pending.set(key(x),task));
  }
  await Promise.all(texts.map(x=>pending.get(key(x))));
  return texts.map(x=>cache.get(key(x))||x);
};
