/* Public catalog + portable publication ZIP. No credentials, scripts or Git API. */
(function(root){
 "use strict";
 const MiB=1024*1024,FILE_LIMIT=24*MiB,IMAGE_LIMIT=8*MiB,PACKAGE_LIMIT=150*MiB;
 const allowedModel=/\.(?:safetensors|onnx|gguf|json|bin|pt|pth|ckpt|tflite|npz|weights|i16|i8)$/i;
 const allowedImage=/\.(?:png|jpe?g|webp)$/i;
 const idPattern=/^[a-f0-9]{32}$/;
 const str=(x,n)=>typeof x==="string"?x.slice(0,n):"";
 const sanePath=(path,kind,id)=>typeof path==="string"&&path.startsWith("assets/"+(kind==="image"?"images":"models")+"/"+id+"-")&&/^assets\/(?:images|models)\/[a-f0-9]{32}-[A-Za-z0-9_.-]{1,100}$/.test(path)&&(kind==="image"?allowedImage:allowedModel).test(path);
 function url(x){try{if(typeof x!=="string"||x.length>1000)return null;const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null}catch{return null}}
 function safeName(name){return String(name).trim().replace(/[^A-Za-z0-9_.-]+/g,"-").replace(/\.{2,}/g,".").replace(/^[.-]+/,"").slice(-100)||"file"}
 function makePath(kind,id,filename){if(!idPattern.test(id))throw Error("Invalid asset id.");const path="assets/"+(kind==="image"?"images":"models")+"/"+id+"-"+safeName(filename);if(!sanePath(path,kind,id))throw Error("Unsupported file extension.");return path}
 function normalize(r,kind){
  if(!r||!idPattern.test(r.id)||typeof r.name!=="string"||!r.name.trim())return null;
  const path=sanePath(r.path,kind,r.id)?r.path:null,link=kind==="model"?url(r.url):null;
  if(!path&&!link)return null;
  const o={id:r.id,name:str(r.name,100),created:str(r.created,40),kind,bytes:Number.isSafeInteger(r.bytes)&&r.bytes>=0?r.bytes:null};
  if(path)o.path=path;else o.url=link;
  if(kind==="image"){
   o.prompt=str(r.prompt,2000);o.method=str(r.method,100);
   for(const k of ["width","height","seed"])if(Number.isSafeInteger(r[k])&&r[k]>=0)o[k]=r[k];
  }else{for(const [k,n] of [["format",40],["version",60],["license",200],["notes",500]])o[k]=str(r[k],n);if(/^[a-f0-9]{64}$/.test(r.sha256||""))o.sha256=r.sha256;}
  return o;
 }
 function normalizeCatalog(c){
  if(!c||c.schema!==1||!Array.isArray(c.images)||!Array.isArray(c.models)||c.images.length+c.models.length>3000)throw Error("Invalid or oversized public catalog.");
  const seen=new Set(),o={schema:1,images:[],models:[]};
  for(const [key,kind] of [["images","image"],["models","model"]])for(const r of c[key]){
   const valid=normalize(r,kind);
   if(!valid||seen.has(valid.id))throw Error("Invalid or duplicate public catalog record.");
   seen.add(valid.id);o[key].push(valid);
  }return o;
 }
 const bytesLabel=n=>n==null?"Size not recorded":n>=MiB?(n/MiB).toFixed(n>=10*MiB?0:1)+" MiB":n>=1024?(n/1024).toFixed(1)+" KiB":n+" B";
 function merge(publicCatalog,staged){
  const c=normalizeCatalog(publicCatalog),seen=new Set([...c.images,...c.models].map(x=>x.id)),files=[];
  let count=0,total=0;
  for(const record of staged){
   if(seen.has(record.id))continue;
   const r=normalize(record,record.kind);
   if(!r||!["image","model"].includes(record.kind))throw Error("Invalid draft record.");
   if(r.path){if(!(record.blob instanceof Blob)||record.blob.size>FILE_LIMIT)throw Error("Draft file missing or too large.");total+=record.blob.size;files.push({name:r.path,data:record.blob});r.bytes=record.blob.size}
   c[r.kind==="image"?"images":"models"].unshift(r);seen.add(r.id);count++;
  }
  if(total>PACKAGE_LIMIT)throw Error("Select fewer files (publication export max 150 MiB).");
  if(files.length>99)throw Error("Publish at most 99 new files per batch for GitHub browser uploads.");
  const estimated=[...c.images,...c.models].reduce((n,r)=>n+(r.path?(r.bytes||0):0),0);
  if(estimated>900*MiB)throw Error("Catalog exceeds the hub's 900 MiB public asset budget. Use linked download assets or a home server.");
  files.unshift({name:"public-catalog.json",data:new Blob([JSON.stringify(c,null,2)+"\n"],{type:"application/json"})});
  return {catalog:c,files,count,total};
 }
 // ZIP32 store method with CRC32, no third-party dependency. Bounded entries/bytes.
 const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0});
 function crc32(data){let c=0xffffffff;for(const x of data)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
 async function zip(entries){
  if(entries.length>3000)throw Error("Too many files.");
  const chunks=[],central=[];let off=0,cdSize=0;const seen=new Set();
  for(const e of entries){
   if(typeof e.name!=="string"||e.name.startsWith("/")||e.name.includes("..")||!/^[-A-Za-z0-9_./]+$/.test(e.name)||seen.has(e.name))throw Error("Invalid ZIP entry.");
   seen.add(e.name);
   const name=new TextEncoder().encode(e.name),data=new Uint8Array(await e.data.arrayBuffer());
   if(off+data.length>PACKAGE_LIMIT+5*MiB)throw Error("ZIP exceeds size limit.");
   const crc=crc32(data),l=new Uint8Array(30),lv=new DataView(l.buffer),c=new Uint8Array(46),cv=new DataView(c.buffer);
   lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);
   cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,off,true);
   chunks.push(l,name,data);central.push(c,name);off+=l.length+name.length+data.length;cdSize+=c.length+name.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cdSize,true);v.setUint32(16,off,true);
  return new Blob([...chunks,...central,end],{type:"application/zip"});
 }
 function imageType(a){if(a.length>=8&&a.slice(0,8).every((v,i)=>v===[137,80,78,71,13,10,26,10][i]))return "image/png";if(a[0]===255&&a[1]===216&&a[2]===255)return "image/jpeg";if(a.length>=12&&String.fromCharCode(...a.slice(0,4))==="RIFF"&&String.fromCharCode(...a.slice(8,12))==="WEBP")return "image/webp";return null}
 root.HubCore={MiB,FILE_LIMIT,IMAGE_LIMIT,PACKAGE_LIMIT,allowedModel,makePath,normalizeCatalog,normalize,url,bytesLabel,merge,zip,crc32,imageType};
 if(typeof module!=="undefined")module.exports=root.HubCore;
})(globalThis);
