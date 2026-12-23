"use strict";
const $=id=>document.getElementById(id),C=globalThis.HubCore;
const scope=location.pathname.replace(/index\.html$/,"").replace(/\/$/,"");
let db,local=[],pub={schema:1,images:[],models:[]},catalogOK=false,latest=null,previewURL=null,objectURLs=[],working=false,toastTimer,engineModels=[];
const current=()=>new Date().toISOString(),uid=()=>crypto.randomUUID().replaceAll("-","");
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x}
function btn(text,fn,cls="secondary"){const x=el("button",text,cls);x.type="button";x.onclick=fn;return x}
function say(text){$("toast").textContent=text;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,6500)}
function fail(e){say(e?.message||"Operation failed.")}
function revokeGallery(){for(const u of objectURLs)URL.revokeObjectURL(u);objectURLs=[]}
function href(r){if(r.path&&r.blob){const u=URL.createObjectURL(r.blob);objectURLs.push(u);return u}return r.path?new URL(r.path,location.href).href:r.url}
function download(blob,name){const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function openDB(){return new Promise((res,rej)=>{const q=indexedDB.open("aiden-image-hub-v1:"+scope,1);q.onupgradeneeded=()=>q.result.createObjectStore("assets",{keyPath:"id"});q.onsuccess=()=>res(q.result);q.onerror=()=>rej(Error("Browser storage is unavailable."));})}
function txn(mode,work){return new Promise((res,rej)=>{if(!db){rej(Error("Device library is unavailable."));return}const tx=db.transaction("assets",mode),q=work(tx.objectStore("assets"));let result; q.onsuccess=()=>{result=q.result};tx.oncomplete=()=>res(result);tx.onerror=()=>rej(Error("Device storage failed or quota exceeded."));tx.onabort=()=>rej(Error("Device storage operation aborted."));})}
async function refreshLocal(){local=await txn("readonly",s=>s.getAll());local.sort((a,b)=>b.created.localeCompare(a.created));render()}
async function save(r){await txn("readwrite",s=>s.put(r));await refreshLocal()}
async function stage(r,on=!r.staged){try{await save({...r,staged:on});say(on?"Added to publication queue.":"Removed from publication queue.")}catch(e){fail(e)}}
async function remove(r){if(!confirm("Delete this device draft? Public files are unchanged."))return;try{await txn("readwrite",s=>s.delete(r.id));if(latest?.id===r.id){latest=null;clearPreview()}await refreshLocal();say("Device draft deleted.")}catch(e){fail(e)}}
function empty(parent,text){parent.append(el("div",text,"empty"))}
function publicIds(){return new Set([...pub.images,...pub.models].map(r=>r.id))}
function pending(){const ids=publicIds();return local.filter(r=>r.staged&&!ids.has(r.id))}
function shown(kind){const publicList=kind==="image"?pub.images:pub.models,ids=publicIds();return [...local.filter(r=>r.kind===kind&&!ids.has(r.id)),...publicList.map(r=>({...r,isPublic:true}))]}
function actions(r){
 const row=el("div",undefined,"actions");
 if(r.path||r.url){const a=el("a",r.kind==="image"?"Download":"Download / open","button secondary");a.href=href(r);if(r.path)a.download=r.path.split("/").pop().replace(/^[a-f0-9]{32}-/,"");else{a.target="_blank";a.rel="noopener noreferrer"}row.append(a)}
 if(r.isPublic){row.append(btn("Copy URL",async()=>{try{await navigator.clipboard.writeText(r.path?new URL(r.path,location.href).href:r.url);say("Public URL copied.")}catch{say("Clipboard unavailable. Use the download link instead.")}}))}
 else{row.append(btn(r.staged?"Unstage":"Stage",()=>stage(r)),btn("Delete",()=>remove(r),"secondary danger"))}if(r.kind==="image"){row.append(btn("Adjust image",()=>openEditor(r,"gallery")));if(sceneFromRecord(r))row.append(btn("Refine scene",()=>prepareScene(r,false)))}return row;
}
function render(){
 revokeGallery();
 const img=shown("image"),models=shown("model"),queue=pending();$("imageCount").textContent=img.length;$("modelCount").textContent=models.length;$("stageCount").textContent=queue.length;
 $("storageStatus").textContent=C.bytesLabel(local.reduce((n,r)=>n+(r.blob?.size||0),0))+" in "+local.length+" device drafts";
 const q=$("imageSearch").value.toLowerCase(),filter=$("imageFilter").value,g=$("galleryGrid");g.replaceChildren();
 for(const r of img.filter(r=>(r.name+" "+r.prompt).toLowerCase().includes(q)&&(filter==="all"||(filter==="local"&&!r.isPublic)||(filter==="staged"&&!r.isPublic&&r.staged)||(filter==="public"&&r.isPublic)))){
  const card=el("article",undefined,"asset-card"),image=el("img");image.src=href(r);image.alt=r.name;image.loading="lazy";const b=el("div",undefined,"asset-body");b.append(el("h3",r.name),el("span",r.isPublic?"Public":r.staged?"Staged":"Device draft","pill"),el("p",[r.method,r.width&&r.height?r.width+" × "+r.height:null,C.bytesLabel(r.bytes)].filter(Boolean).join(" · ")),actions(r));card.append(image,b);g.append(card);
 }
 if(!g.children.length)empty(g,"No matching images. Generate or import an image to start your gallery.");
 const list=$("modelList");list.replaceChildren();const search=$("modelSearch").value.toLowerCase();
 for(const r of models.filter(r=>(r.name+" "+r.format+" "+r.notes).toLowerCase().includes(search))){
  const item=el("article",undefined,"model-item"),body=el("div");body.append(el("h3",r.name),el("span",r.isPublic?"Public":r.staged?"Staged":"Device draft","pill"),el("p",r.format+(r.version?" · v"+r.version:"")+" · "+C.bytesLabel(r.bytes)),el("p","License: "+r.license),el("p",r.notes||"Catalog entry only; not installed in an inference runtime."));if(r.sha256)body.append(el("p","SHA-256: "+r.sha256));item.append(body,actions(r));list.append(item);
 }
 if(!list.children.length)empty(list,"No models registered. Add a small file or a link to an existing model.");
 $("publishCount").textContent=queue.length;$("publishSize").textContent=C.bytesLabel(queue.reduce((n,r)=>n+(r.blob?.size||0),0));$("publicCount").textContent=pub.images.length+pub.models.length;
 const p=$("publishList");p.replaceChildren();for(const r of queue){const row=el("div",undefined,"queue-row");row.append(el("span",r.name+" · "+r.kind+" · "+C.bytesLabel(r.bytes)),btn("Unstage",()=>stage(r,false)));p.append(row)}if(!p.children.length)empty(p,"Stage an image or model to prepare a publication.");
 $("export").disabled=working||!catalogOK||!queue.length;$("unstageAll").disabled=working||!queue.length;$("clearPublished").disabled=working||!local.some(r=>publicIds().has(r.id));
 $("publishStatus").textContent=catalogOK?"Public catalog loaded. Export includes existing records.":"Public catalog could not be verified. Publication export is disabled to protect existing entries.";
 if(latest){const isVision2=!!sceneFromRecord(latest);$("refineLatest").hidden=$("varyLatest").hidden=!isVision2;$("refineLatest").disabled=$("varyLatest").disabled=$("editLatest").disabled=working;const fresh=local.find(x=>x.id===latest.id);if(fresh)latest=fresh;$("stageLatest").textContent=latest.staged?"Unstage":"Stage for GitHub";$("stageLatest").disabled=publicIds().has(latest.id)}
}
async function loadCatalog(){try{const r=await fetch("./public-catalog.json",{cache:"no-store"});if(!r.ok)throw Error();const text=await r.text();if(text.length>3*1024*1024)throw Error();pub=C.normalizeCatalog(JSON.parse(text));catalogOK=true}catch{catalogOK=false;say("Public catalog unavailable. Device drafts still work; publishing is disabled.");}render()}
function view(id){for(const e of document.querySelectorAll(".view"))e.hidden=e.id!==id;for(const b of document.querySelectorAll(".nav")){b.classList.toggle("selected",b.dataset.section===id);b.setAttribute("aria-current",b.dataset.section===id?"page":"false")}}
for(const b of document.querySelectorAll(".nav"))b.onclick=()=>view(b.dataset.section);
for(const b of document.querySelectorAll("#examples button"))b.onclick=()=>{$("prompt").value=b.dataset.prompt;$("sceneTime").value=$("sceneWeather").value="auto";updateScene();$("prompt").focus()};
$("imageSearch").oninput=$("modelSearch").oninput=$("imageFilter").onchange=render;
function clearPreview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$("previewSurface").replaceChildren(el("div","Generate an image to preview it.","empty-preview"));$("previewActions").hidden=true;$("previewType").textContent="Ready"}
function preview(record){if(previewURL)URL.revokeObjectURL(previewURL);latest=record;previewURL=URL.createObjectURL(record.blob);const image=el("img");image.src=previewURL;image.alt=record.name;$("previewSurface").replaceChildren(image);$("previewType").textContent=record.method;$("previewInfo").textContent=record.width+" × "+record.height+" · Seed "+(record.seed??"—");$("previewActions").hidden=false;render()}
$("downloadLatest").onclick=()=>{if(latest)download(latest.blob,latest.path.split("/").pop().replace(/^[a-f0-9]{32}-/,""))};
$("stageLatest").onclick=()=>{if(latest)stage(latest)};
async function checkedImage(blob){
 if(!blob.size||blob.size>C.IMAGE_LIMIT)throw Error("Image must be smaller than 8 MiB.");
 const type=C.imageType(new Uint8Array(await blob.slice(0,12).arrayBuffer()));if(!type)throw Error("Only valid PNG, JPEG or WebP images are supported.");
 const typed=new Blob([blob],{type});let bitmap;
 try{bitmap=await createImageBitmap(typed);if(bitmap.width<1||bitmap.height<1||bitmap.width>4096||bitmap.height>4096)throw Error("Image dimensions must be at most 4096 × 4096.");return {blob:typed,width:bitmap.width,height:bitmap.height,ext:{"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[type]}}finally{bitmap?.close()}
}
async function addImage(blob,name,prompt,method,seed){const data=await checkedImage(blob),id=uid();const r={id,kind:"image",name:name.slice(0,100)||"Image",created:current(),prompt,method,seed,path:C.makePath("image",id,name.replace(/\.[^.]+$/,"").slice(0,80)+"."+data.ext),blob:data.blob,bytes:data.blob.size,width:data.width,height:data.height,staged:false};await save(r);return r}
$("imageUpload").onchange=async e=>{let n=0;const files=[...e.target.files];e.target.value="";for(const f of files.slice(0,20)){try{await addImage(f,f.name,"","Imported",undefined);n++}catch(err){fail(err)}}if(n)say(n+" image(s) imported to device library.")};
$("modelSource").onchange=()=>{const file=$("modelSource").value==="file";$("modelFileFields").hidden=!file;$("modelLinkFields").hidden=file};
$("modelForm").onsubmit=async e=>{
 e.preventDefault();$("addModel").disabled=true;
 try{
  const id=uid(),name=$("modelName").value.trim(),license=$("modelLicense").value.trim();if(!name||!license)throw Error("Enter a name and license.");
  const r={id,kind:"model",name,license,format:$("modelFormat").value,version:$("modelVersion").value.trim(),notes:$("modelNotes").value.trim(),created:current(),staged:false,bytes:null};
  if($("modelSource").value==="file"){const f=$("modelFile").files[0];if(!f||!f.size||f.size>C.FILE_LIMIT||!C.allowedModel.test(f.name))throw Error("Choose a supported model file up to 24 MiB. Use a link for a larger model.");r.path=C.makePath("model",id,f.name);r.blob=f;r.bytes=f.size;r.sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("")}
  else{r.url=C.url($("modelURL").value.trim());if(!r.url)throw Error("Use a public HTTPS URL without credentials, query or fragment.")}
  await save(r);$("modelForm").reset();$("modelSource").onchange();say("Model registered. No model code was executed.");
 }catch(err){fail(err)}finally{$("addModel").disabled=false}
};
$("clearPublished").onclick=async()=>{
 const ids=publicIds(),copies=local.filter(r=>ids.has(r.id));
 if(!copies.length||!confirm("Remove "+copies.length+" local device copies of already published records? The public catalog stays unchanged."))return;
 try{for(const r of copies)await txn("readwrite",s=>s.delete(r.id));if(latest&&ids.has(latest.id)){latest=null;clearPreview()}await refreshLocal();say("Published device copies removed.")}catch(e){fail(e)}
};
$("unstageAll").onclick=async()=>{try{for(const r of pending())await txn("readwrite",s=>s.put({...r,staged:false}));await refreshLocal()}catch(e){fail(e)}};
$("export").onclick=async()=>{
 if(!catalogOK||working)return;
 if(!confirm("Export the selected files and metadata for PUBLIC GitHub publication? Review licenses and private content first."))return;
 working=true;render();try{
  // Re-fetch at export to avoid overwriting known newer entries. GitHub commit races still possible.
  await loadCatalog();if(!catalogOK)throw Error("Cannot verify public catalog; export cancelled.");
  const pack=C.merge(pub,pending());if(!pack.count)throw Error("No unpublished staged records.");
  const archive=await C.zip(pack.files);download(archive,"aiden-image-publication.zip");say("Publication ZIP ready. Extract and upload its contents; no commit has been made.");
 }catch(e){fail(e)}finally{working=false;render()}
};
function localHost(){return ["127.0.0.1","localhost","[::1]"].includes(location.hostname)}
async function jsonRequest(path,body,timeout){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const response=await fetch(path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json","X-Aiden-Hub":"1"}:{},body:body?JSON.stringify(body):undefined,cache:"no-store",signal:controller.signal});let r;try{r=await response.json()}catch{throw Error("Local GPU bridge unavailable.")}if(!response.ok)throw Error(r.error||"Engine request failed.");return r}finally{clearTimeout(timer)}}
$("connect").onclick=async()=>{
 if(!localHost()){say("GitHub Pages cannot access a GPU host directly. Run local_hub.py next to this hub on your home computer.");return}
 $("connect").disabled=true;$("engineStatus").textContent="Checking installed engine models…";
 try{const r=await jsonRequest("./api/engine/models",null,15000);engineModels=(r.models||[]).filter(x=>["turbo","sdxl"].includes(x));resetEngines();for(const model of engineModels)$("engine").add(new Option(model==="turbo"?"SDXL Turbo · own GPU":"SDXL Base · own GPU",model));$("engineStatus").textContent=engineModels.length?"Installed model catalog retrieved. Choose a model to test generation.":"Engine reachable, but no cached image model is listed.";if(engineModels.length)$("hostStatus").textContent="Local bridge · model catalog connected";syncEngine()}catch(e){engineModels=[];resetEngines();syncEngine();$("engineStatus").textContent=e.message+" Start local_hub.py and your Aiden Engine API."}
 finally{$("connect").disabled=false}
};
function resetEngines(){const previous=$("engine").value;$("engine").replaceChildren(new Option("Vision 2 · 256 × 256 neural scenes","vision2"),new Option("Vision Mini · trained neural landscapes","vision-mini"),new Option("Local illustration · no model download","illustration"));$("engine").value=["vision2","vision-mini","illustration"].includes(previous)?previous:"vision2"}
function sceneControls(){return {time:$("sceneTime").value||"auto",weather:$("sceneWeather").value||"auto",size:$("sceneSize").value||"768"}}
function updateScene(){
 if($("engine").value!=="vision2")return;
 const spec=globalThis.AidenVision2?.parse($("prompt").value,sceneControls()),summary=$("sceneSummary");
 summary.textContent=spec?"Scene: "+AidenVision2.description(spec):"Try a supported scene: tree, forest, mountains, sunset, lake, desert, ocean or city skyline.";
 summary.classList.toggle("invalid",!spec);
 const size=sceneControls().size;$("outputSize").textContent=size+" × "+size+" PNG · 256 × 256 native";
}
function syncEngine(){const model=$("engine").value,v2=model==="vision2",mini=model==="vision-mini",neural=["turbo","sdxl"].includes(model),turbo=model==="turbo";$("vision2Controls").hidden=!v2;$("neuralControls").hidden=!neural;$("size").disabled=turbo;$("steps").max=turbo?8:40;$("guidance").disabled=turbo;$("negative").disabled=turbo;if(turbo){$("size").value="512x512";$("steps").value=4;$("guidance").value=0;$("negative").value=""}else if(neural){$("steps").value=25;$("guidance").value=5}$("outputSize").textContent=neural?$("size").value.replace("x"," × ")+" PNG":mini?"768 × 512 PNG · 96 × 64 native":"768 × 512 PNG";$("generationNote").textContent=neural?"Your prompt is sent only to the local GPU bridge. Generation may take time.":v2?"Vision 2 predicts 256 × 256 pixels from trained weights. Eight stylized scene types, three times of day and two sky conditions. Size above 256 is upscaled.":mini?"Vision Mini predicts pixels using trained weights. Supported: tree, forest, mountains, sunset; day, dusk or night. Not photorealistic.":"Procedural illustrations support trees, forests, mountains, sunsets and sunrises. This is not a neural model.";updateScene()}
$("engine").onchange=syncEngine;$("size").onchange=()=>{$("outputSize").textContent=$("size").value.replace("x"," × ")+" PNG"};
$("prompt").oninput=$("sceneTime").onchange=$("sceneWeather").onchange=$("sceneSize").onchange=updateScene;
function sceneFromRecord(r){const m=r?.method?.match(/^Vision 2 · (tree|forest|mountains|sunset|lake|desert|ocean|city) \/ (day|dusk|night) \/ (clear|cloudy)$/);return m?{subject:m[1],time:m[2],weather:m[3]}:null}
function prepareScene(r,vary){
 const spec=sceneFromRecord(r);if(!spec||working||!globalThis.AidenVision2)return;
 $("engine").value="vision2";$("prompt").value=AidenVision2.description(spec);$("sceneTime").value=$("sceneWeather").value="auto";$("sceneSize").value=[256,512,768].includes(r.width)?String(r.width):"768";$("seed").value=vary?"":String(r.seed??"");syncEngine();view("create");
 if(vary)$("generateForm").requestSubmit();else{$("prompt").focus();say("Scene loaded with its original seed. Change time or sky, then generate a new copy.")}
}
$("refineLatest").onclick=()=>prepareScene(latest,false);$("varyLatest").onclick=()=>prepareScene(latest,true);
$("generateForm").onsubmit=async e=>{
 e.preventDefault();if(working)return;const prompt=$("prompt").value.trim(),model=$("engine").value;if(!prompt)return;const seed=$("seed").value===""?crypto.getRandomValues(new Uint32Array(1))[0]:Number($("seed").value);if(!Number.isInteger(seed)||seed<0||seed>4294967295){say("Choose a seed from 0 to 4294967295.");return}
 working=true;$("generate").disabled=$("engine").disabled=$("connect").disabled=true;$("generate").textContent="Generating…";$("previewType").textContent="Generating";render();
 try{
  let blob,method;
  if(model==="vision2"){
   if(!globalThis.AidenVision2)throw Error("Vision 2 module missing. Upload the complete upgrade.");
   $("previewType").textContent="Loading trained model";
   const result=await AidenVision2.generate(prompt,seed,sceneControls()),data=result.png;
   blob=new Blob([Uint8Array.from(atob(data.slice(data.indexOf(",")+1)),c=>c.charCodeAt(0))],{type:"image/png"});
   method="Vision 2 · "+result.spec.subject+" / "+result.spec.time+" / "+result.spec.weather;
  }else if(model==="vision-mini"){
   if(!globalThis.AidenVisionMini)throw Error("Vision Mini module missing. Upload all upgrade files.");
   $("previewType").textContent="Loading trained model";
   const result=await AidenVisionMini.generate(prompt,seed),data=result.png;
   blob=new Blob([Uint8Array.from(atob(data.slice(data.indexOf(",")+1)),c=>c.charCodeAt(0))],{type:"image/png"});
   method="Vision Mini · "+result.spec.subject+" / "+result.spec.time;
  }else if(model==="illustration"){const s=AidenBrowserImages.scene(prompt);if(!s)throw Error("Try a tree, pine forest, mountains, sunset or sunrise. This procedural tool cannot draw arbitrary prompts.");const data=AidenBrowserImages.render(s,prompt+" #"+seed);blob=new Blob([Uint8Array.from(atob(data.slice(data.indexOf(",")+1)),c=>c.charCodeAt(0))],{type:"image/png"});method="Procedural illustration"}
  else{if(!localHost()||!engineModels.includes(model))throw Error("Connect the local GPU engine first.");const r=await jsonRequest("./api/engine/generate",{model,prompt,seed,size:$("size").value,steps:Number($("steps").value),guidance:Number($("guidance").value),negative:$("negative").value},640000);if(typeof r.b64_json!=="string"||r.b64_json.length>12*1024*1024)throw Error("Invalid engine image.");const bytes=Uint8Array.from(atob(r.b64_json),c=>c.charCodeAt(0));blob=new Blob([bytes]);method=model==="turbo"?"SDXL Turbo · own GPU":"SDXL Base · own GPU"}
  const rec=await addImage(blob,prompt,prompt,method,seed);preview(rec);say("Image saved to your device library.");
 }catch(err){$("previewType").textContent=latest?latest.method:"Ready";fail(err)}
 finally{working=false;$("generate").disabled=$("engine").disabled=$("connect").disabled=false;$("generate").textContent="Generate image";render()}
};
async function showVisionModels(){
 const panel=$("visionModels"),status=$("visionCatalogStatus");if(!panel||!status)return;
 try{
  const m=await AidenVisionMini.catalog();panel.replaceChildren();
  for(const r of m.models){
   const item=el("article",undefined,"model-item"),body=el("div");
   body.append(el("h3",r.id),el("p",C.bytesLabel(r.bytes)+" · "+r.training.samples+" training scenes · quantized weights"));
   const row=el("div",undefined,"actions"),downloadLink=el("a","Download weights","button secondary");downloadLink.href=new URL(r.weight_file,location.href).href;downloadLink.download=r.weight_file;
   row.append(btn("Use model",()=>{$("engine").value="vision-mini";syncEngine();$("prompt").value=r.subject==="sunset"?"Sunset":"A "+r.subject+" at dusk";if(r.subject==="mountains")$("prompt").value="Mountains at dusk";view("create");$("prompt").focus()}),downloadLink);
   item.append(body,row);panel.append(item);
  }
  status.textContent="Catalog verified. Each model's SHA-256 is checked before on-device inference.";
 }catch(e){status.textContent="Model catalog unavailable: "+e.message}
}
async function showVision2Models(){
 const panel=$("vision2Models"),status=$("vision2CatalogStatus");
 try{const m=await AidenVision2.catalog();panel.replaceChildren();
  for(const r of m.models){const item=el("article",undefined,"model-item"),body=el("div");body.append(el("h3",r.subject[0].toUpperCase()+r.subject.slice(1)),el("p",C.bytesLabel(r.bytes)+" · "+r.training.samples+" training scenes · int8 weights"),el("p",r.id));
   const row=el("div",undefined,"actions"),link=el("a","Download weights","button secondary");link.href=new URL(r.weight_file,location.href).href;link.download=r.weight_file;
   row.append(btn("Use model",()=>{$("engine").value="vision2";$("prompt").value=AidenVision2.description({subject:r.subject,time:"dusk",weather:"clear"});$("sceneTime").value=$("sceneWeather").value="auto";syncEngine();view("create");$("prompt").focus()}),link);item.append(body,row);panel.append(item)}
  status.textContent="Catalog verified. Each downloaded model is checked against its SHA-256 digest.";
 }catch(e){status.textContent="Vision 2 catalog unavailable: "+e.message}
}
// Image editing works on actual pixels from a same-origin public image or a private
// device draft. The source remains unchanged and edited copies are never auto-published.
let editorSource=null,editorRecord=null,editorBack="gallery",editorSequence=0,editorLoading=false;
function adjustPixels(pixels,brightness,contrast,saturation){
 const b=brightness/100,c=contrast/100,s=saturation/100;
 for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b0=pixels[i+2],gray=.2126*r+.7152*g+.0722*b0;
  for(let k=0;k<3;k++){const v=(gray+(pixels[i+k]-gray)*s)*b;pixels[i+k]=Math.max(0,Math.min(255,(v-128)*c+128))}
 }return pixels;
}
function resetAdjustments(){$("brightness").value=$("contrast").value=$("saturation").value="100"}
function drawEditor(){
 if(!editorSource)return;
 const canvas=$("editCanvas"),ctx=canvas.getContext("2d");ctx.putImageData(editorSource,0,0);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);adjustPixels(pixels.data,Number($("brightness").value),Number($("contrast").value),Number($("saturation").value));ctx.putImageData(pixels,0,0);
}
async function openEditor(r,back){
 if(!r||working||editorLoading)return;
 const seq=++editorSequence;editorLoading=true;$("saveEdit").disabled=true;
 let bitmap;
 try{
  const blob=r.blob||await (async()=>{const u=new URL(r.path,location.href);if(u.origin!==new URL(location.href).origin)throw Error("Only same-site gallery images can be edited.");const resp=await fetch(u,{credentials:"same-origin"});if(!resp.ok)throw Error("Image unavailable.");return resp.blob()})();
  const validated=await checkedImage(blob);bitmap=await createImageBitmap(validated.blob);if(seq!==editorSequence)return;
  const canvas=$("editCanvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");ctx.drawImage(bitmap,0,0);editorSource=ctx.getImageData(0,0,canvas.width,canvas.height);editorRecord=r;editorBack=back;resetAdjustments();drawEditor();$("editorInfo").textContent=canvas.width+" × "+canvas.height;$("saveEdit").disabled=false;view("editor");
 }catch(e){fail(e)}finally{bitmap?.close();editorLoading=false}
}
$("editLatest").onclick=()=>openEditor(latest,"create");
$("closeEditor").onclick=()=>{editorSequence++;editorSource=null;editorRecord=null;view(editorBack)};
$("brightness").oninput=$("contrast").oninput=$("saturation").oninput=drawEditor;
$("resetEditor").onclick=()=>{resetAdjustments();drawEditor()};
$("saveEdit").onclick=async()=>{
 if(!editorSource||!editorRecord||working)return;
 working=true;$("saveEdit").disabled=true;
 try{const source=editorRecord,canvas=$("editCanvas"),data=canvas.toDataURL("image/png"),blob=new Blob([Uint8Array.from(atob(data.slice(data.indexOf(",")+1)),c=>c.charCodeAt(0))],{type:"image/png"});const rec=await addImage(blob,"Edited "+source.name,source.prompt||"","Local pixel adjustments",source.seed);preview(rec);editorSource=null;editorRecord=null;view("create");say("Edited copy saved. The source image is unchanged.")}
 catch(e){fail(e)}finally{working=false;$("saveEdit").disabled=false;render()}
};
(async()=>{syncEngine();showVisionModels();showVision2Models();if(localHost())$("hostStatus").textContent="Local test · device mode";try{db=await openDB();await refreshLocal()}catch(e){fail(e);$("storageStatus").textContent="Device storage unavailable.";$("generate").disabled=$("addModel").disabled=$("imageUpload").disabled=true}await loadCatalog()})();
