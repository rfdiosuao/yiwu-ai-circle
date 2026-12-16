window.uploadOrderZip=function(url,file,label){
  if(!file||!file.name.toLowerCase().endsWith(".zip")||!file.size||file.size>50*1024*1024)
    return Promise.reject(new Error("请选择 50 MB 以内的 ZIP 文件"));
  return new Promise((resolve,reject)=>{
    const x=new XMLHttpRequest();
    x.open("POST",url);x.setRequestHeader("Content-Type","application/zip");
    x.upload.onprogress=e=>{if(e.lengthComputable)label.textContent=e.loaded===e.total?"校验中…":"上传 "+Math.round(e.loaded*100/e.total)+"%"};
    x.onload=()=>{
      let data;try{data=JSON.parse(x.responseText)}catch{}
      if(data?.ok)resolve(data);else reject(new Error(data?.message||"上传失败，请重新选择 ZIP"));
    };
    x.onerror=()=>reject(new Error("网络异常，请刷新查看状态"));
    x.send(file);
  });
};
