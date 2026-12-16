const fs=require("node:fs");
async function call(action,input={},confirm){
 const token=process.env.YIWU_OPS_KEY;
 if(!token)throw Error("请配置 YIWU_OPS_KEY");
 const r=await fetch("https://yiwuai.homes/api/ops/v1",{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,input,confirm})});
 const j=await r.json();
 if(!r.ok)throw Error(j.message||j.error||String(r.status));
 return j;
}
async function main(){
 const [action,file,confirm]=process.argv.slice(2);
 const pub=require("./public");
 if(Object.hasOwn(pub.tools,action)){
  const input=file?JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,"")):{};
  console.log(JSON.stringify(await pub.run(action,input),null,2));return;
 }
 if(action!=="mcp"){
  if(!["stats","events","orders","event","order","post","product","phone","gallery"].includes(action))throw Error("node index.js languages | channels | suppliers file.json | translate file.json | stats [1|7|30] | events | orders | event file.json [confirm] | order file.json [confirm] | post/product/phone/gallery file.json [confirm] | mcp");
  const input=action==="stats"?{days:Number(file||7)}:file?JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,"")):{};
  console.log(JSON.stringify(await call(action,input,confirm),null,2));return;
 }
 const {McpServer}=require("@modelcontextprotocol/sdk/server/mcp.js");
 const {StdioServerTransport}=require("@modelcontextprotocol/sdk/server/stdio.js");
 const {z}=require("zod");
 const server=new McpServer({name:"yiwu-ops",version:"1.1.0"});
 pub.register(server,z);
 const text=z.string(),opt=text.optional();
 const schemas={
  stats:{days:z.union([z.literal(1),z.literal(7),z.literal(30)]).optional()},events:{},orders:{},
  phone:{publicId:text,reason:text.min(4).max(80).describe("查询业务用途，不含号码")},
  gallery:{publicId:text},
  post:{title:text.min(2).max(60),body:text.min(1).max(400),tag:opt},
  product:{publicId:text,slot:z.number().int().positive(),label:text,description:opt,moq:z.number().int().nonnegative().optional()},
  event:{title:text,place:text,startAt:text.describe("北京时间 YYYY-MM-DDTHH:mm"),endAt:opt,intro:opt,capacity:z.number().int().optional()},
  order:{title:text.min(4),category:z.enum(["采购供货","加工生产","物流仓储","设计拍摄","运营推广","软件开发","其他"]),description:text.min(20),deadline:text.describe("YYYY-MM-DD").optional(),budget:opt,quantity:opt,zone:opt}
 };
 for(const [action,schema] of Object.entries(schemas)){
  const write=["event","order","post","product"].includes(action);
  for(const publish of write?[false,true]:[false]){
   const name=(write?publish?"publish_":"preview_":"get_")+action;
   const description=({post:"官方助手帖子",product:"指定档口相册商品",gallery:"档口相册序号",phone:"按用户 ID 查询注册电话，仅用于授权用途",stats:"网站流量和注册统计",events:"活动和报名人数",orders:"订单进度",event:"活动并开放报名",order:"任务派单"})[action];
   server.registerTool(name,{description:write?(publish?"正式发布，须先向用户展示预览并取得明确发布授权。":"仅预览，不发布。")+description:description,inputSchema:publish?{...schema,confirm:text.length(64)}:schema,annotations:{readOnlyHint:!publish,destructiveHint:false,idempotentHint:true}},async({confirm,...input})=>{
    try{return {content:[{type:"text",text:JSON.stringify(await call(action,input,confirm))}]}}
    catch(e){return {isError:true,content:[{type:"text",text:e.message}]}}
   });
  }
 }
 await server.connect(new StdioServerTransport());
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
