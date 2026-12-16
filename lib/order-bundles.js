"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {pipeline}=require("node:stream/promises");
const {promisify}=require("node:util");
const exec=promisify(require("node:child_process").execFile);
const limit=50*1024*1024;

module.exports=function(ctx){
  const {route,db,currentUser,isAdmin,rateLimited,store,fail,sendJSON,audit}=ctx;
  const root=path.join(ctx.dataDir,"order-bundles");
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const file=(key,suffix=".zip")=>path.join(root,key+suffix);
  const find=id=>db().orders.find(o=>o.id===id&&o.exclusive);
  const winner=(o,u)=>Boolean(o&&u&&o.assignee===u.id);
  function clean(){
    for(const name of fs.readdirSync(root)){
      if(!/^[a-f0-9]{32}\.part$/.test(name))continue;
      const p=path.join(root,name);
      try{if(Date.now()-fs.statSync(p).mtimeMs>86400000)fs.unlinkSync(p)}catch{}
    }
  }
  clean();setInterval(clean,3600000).unref();
  async function receive(req,res,scope){
    if(rateLimited("bundle:"+scope,12,3600000))return fail(res,429,"quota","上传次数过多，请稍后再试");
    const size=Number(req.headers["content-length"]);
    if(req.headers["content-type"]!=="application/zip"||!Number.isInteger(size)||size<22||size>limit)
      return fail(res,400,"size","请选择不超过 50 MB 的 ZIP 文件");
    const key=crypto.randomBytes(16).toString("hex"),p=file(key,".part");
    try{
      await pipeline(req,fs.createWriteStream(p,{flags:"wx",mode:0o600}));
      if(fs.statSync(p).size!==size)throw Error();
      await exec(process.platform==="win32"?"python":"python3",["-I","-c",
        "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);f=z.infolist();sys.exit(0 if any(not i.is_dir() for i in f) and len(f)<=20000 and sum(i.file_size for i in f)<=2**30 and all(not(i.flag_bits&1) for i in f) and z.testzip() is None else 1)",p],{timeout:30000,windowsHide:true});
      return key;
    }catch{
      fs.rmSync(p,{force:true});
      if(!res.destroyed)fail(res,400,"invalid_zip","请上传完整、非空、未加密的 ZIP，解压后不超过 1 GB");
    }
  }
  function attach(key){
    if(!/^[a-f0-9]{32}$/.test(key))return false;
    try{fs.renameSync(file(key,".part"),file(key));return true}catch{return false}
  }
  route("POST","/api/admin/order-material",async(req,res)=>{
    if(!isAdmin(req))return fail(res,401,"unauthorized");
    const key=await receive(req,res,"admin");
    if(key)sendJSON(res,201,{ok:true,key});
  });
  route("POST",/^\/api\/orders\/([\w-]{8,48})\/delivery$/,async(req,res,m)=>{
    const user=currentUser(req),o=find(m[1]);
    if(!winner(o,user))return fail(res,403,"not_assigned","仅接单人可交付");
    const task=db().orderRequests.find(t=>t.orderId===o.id);
    if(!task||o.status!=="in_progress")return fail(res,409,"state","当前不能重复交付");
    const key=await receive(req,res,user.id);
    if(!key)return;
    if(o!==find(m[1])||!winner(o,currentUser(req))||o.status!=="in_progress"||!attach(key)){
      fs.rmSync(file(key,".part"),{force:true});
      return fail(res,409,"changed","订单状态已改变，请刷新");
    }
    if(o.delivery)(o.priorDeliveries??=[]).push(o.delivery);
    o.delivery=key;o.status="submitted";task.status="acceptance";
    o.updatedAt=task.updatedAt=Date.now();
    store.save();audit(req,"提交交付包",o.title);
    sendJSON(res,201,{ok:true});
  });
  route("GET",/^\/api\/(admin\/)?orders\/([\w-]{8,48})\/(material|delivery)\.zip$/,function(req,res,m){
    const o=find(m[2]);
    if(!o||o.status==="removed"||!(m[1]?isAdmin(req):winner(o,currentUser(req))))return fail(res,403,"forbidden");
    const key=o[m[3]];
    if(!key||!fs.existsSync(file(key)))return fail(res,404,"missing");
    res.writeHead(200,{"Content-Type":"application/zip","Cache-Control":"private, no-store","Content-Length":fs.statSync(file(key)).size,"Content-Disposition":'attachment; filename="'+o.id+'-'+m[3]+'.zip"'});
    pipeline(fs.createReadStream(file(key)),res).catch(()=>res.destroy());
  });
  return attach;
};
