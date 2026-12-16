const test=require("node:test"),assert=require("node:assert/strict");
const {run,targets,languages}=require("../tools/ops/public");
const fs=require("node:fs"),path=require("node:path");
test("public client and website agree on locales",()=>{
 const src=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
 const enabled=JSON.parse(src("lib/languages.js").match(/!(\[[^\]]+\])\.includes\(to\)/)[1]);
 assert.deepEqual([...targets].sort(),enabled.sort());
 for(const name of Object.values(languages))assert(src("assets/js/world.js").includes(name),name);
});
test("public calls omit credentials, encode query, distinguish email-only mode",async t=>{
 const urls=[];
 t.mock.method(globalThis,"fetch",async(url,init)=>{
   urls.push(new URL(url));
   assert.equal(new Headers(init.headers).has("Authorization"),false);
   assert.equal(init.redirect,"error");
   return Response.json({ok:true,settings:{login:true,emailLogin:true,toggles:{register:true}},smsMode:"off",items:[],total:0,pages:0});
 });
 const s=await run("channels");
 assert.equal(s.phone,false);assert.equal(s.email,true);
 await run("suppliers",{q:"灯&size=100",size:2});
 assert.equal(urls.at(-1).searchParams.get("size"),"2");
 assert.equal(urls.at(-1).searchParams.get("q"),"灯&size=100");
 await assert.rejects(run("translate",{to:"zh",texts:["sample"]}));
 await assert.rejects(run("translate",{to:"fr",texts:["x".repeat(1201)]}));
 assert.equal(urls.length,4);
});
