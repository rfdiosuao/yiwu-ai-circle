"use strict";
const path=require("node:path"),fs=require("node:fs");
const {spawnSync}=require("node:child_process");
const dir=[path.resolve(__dirname,"ops"),path.resolve(__dirname,"../../../tools/ops")].find(p=>fs.existsSync(path.join(p,"public.js")));
if(!dir)throw Error("客户端缺失，请使用完整接入包或克隆仓库。");
const cli=path.join(dir,"index.js");
const args=process.argv.slice(2);
if(args[0]==="doctor"||!args.length){
 const api=require(path.join(dir,"public.js"));
 const client={command:process.execPath,args:[cli,"mcp"]};
 const report={node:process.version,client,hasKey:Boolean(process.env.YIWU_OPS_KEY),mcpInstalled:fs.existsSync(path.join(dir,"node_modules/@modelcontextprotocol/sdk/package.json")),languageCount:Object.keys(api.languages).length};
 api.run("channels").then(channels=>console.log(JSON.stringify({...report,channels},null,2)))
 .catch(e=>{console.error(JSON.stringify({...report,error:e.message}));process.exitCode=1});
}else{
 const result=spawnSync(process.execPath,[cli,...args],{stdio:"inherit"});
 if(result.error)throw result.error;
 process.exitCode=result.status??1;
}
