"use strict";
const languages = {
  zh:"简体中文",en:"English",ar:"العربية",es:"Español",ru:"Русский",fr:"Français",
  pt:"Português",fa:"فارسی",ja:"日本語",ko:"한국어",vi:"Tiếng Việt",th:"ไทย",
  id:"Bahasa Indonesia",ms:"Bahasa Melayu",hi:"हिन्दी",tr:"Türkçe",de:"Deutsch",
  it:"Italiano",nl:"Nederlands",pl:"Polski"
};
const targets = Object.keys(languages).filter(k=>!["zh","en"].includes(k));
const tools = {
  languages:"查看界面语言、排版方向和公开文本翻译目标",
  channels:"只读检查网站、手机及邮箱登录开关，不发验证码，不代表实际送达",
  suppliers:"按中文品类或商家名查义乌购公开档口，不能据此推断价格、库存或资质",
  translate:"翻译公开的中英文商品文案到指定语言，禁止传入私密资料"
};
async function request(path,body){
  const r=await fetch("https://yiwuai.homes"+path,{
    redirect:"error",signal:AbortSignal.timeout(35000),
    ...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
  });
  if(!r.ok)throw Error("HTTP "+r.status+" "+path.split("?")[0]);
  const data=await r.json();
  if(data.ok===false)throw Error(data.error||"request failed");
  return data;
}
async function run(action,input={}){
  if(action==="languages")return {languages,rtl:["ar","fa"],targets};
  if(action==="channels"){
    const [h,s,c]=await Promise.all([request("/api/health"),request("/api/site"),request("/api/cert/config")]);
    return {service:h.service,smsMode:c.smsMode,phone:c.smsMode==="api",registration:s.settings.toggles.register,email:s.settings.emailLogin,deliveryTested:false};
  }
  if(action==="suppliers"){
    const {q,zone="",page=1,size=10}=input;
    if(typeof q!=="string"||!q.trim()||Array.from(q).length>50||typeof zone!=="string"||zone.length>50||
      !Number.isInteger(page)||page<1||!Number.isInteger(size)||size<1||size>60)throw Error("请检查 q、zone、page、size");
    const {items,total,pages}=await request("/api/yiwugo/merchants?"+new URLSearchParams({q:q.trim(),zone,page,size}));
    return {items,total,page,pages};
  }
  if(action==="translate"){
    const {to,texts}=input;
    if(!targets.includes(to)||!Array.isArray(texts)||!texts.length||texts.length>40||
      texts.some(t=>typeof t!=="string"||!t.trim()||t.length>1200)||texts.join("").length>3200)
      throw Error("请检查目标语言和文本长度");
    const result=await request("/api/languages/translate",{to,texts});
    if(result.texts?.length!==texts.length)throw Error("译文数量不匹配");
    return {to,texts:result.texts};
  }
  throw Error("未知工具");
}
function register(server,z){
  const schemas={languages:{},channels:{},suppliers:{q:z.string().min(1).max(50),zone:z.string().optional(),
    page:z.number().int().positive().optional(),size:z.number().int().min(1).max(60).optional()},
    translate:{to:z.enum(targets),texts:z.array(z.string().max(1200)).min(1).max(40)}};
  for(const [name,description] of Object.entries(tools)){
    server.registerTool(name,{description,inputSchema:schemas[name],annotations:{readOnlyHint:true}},async input=>{
      try{return {content:[{type:"text",text:JSON.stringify(await run(name,input))}]}}
      catch(e){return {isError:true,content:[{type:"text",text:e.message}]}}
    });
  }
}
module.exports={run,register,tools,targets,languages};
