/* Aiden Vision 2: learned conditional full-resolution RGB generator.
   Weights are fixed-format, integrity-checked, same-origin data, never executable. */
(function(root){
 "use strict";
 const SUBJECTS=["tree","forest","mountains","sunset","lake","desert","ocean","city"],TIMES=["day","dusk","night"],WEATHER=["clear","cloudy"],W=256,H=256,PIXELS=W*H*3,DIMS=[11,96,96,32];
 const base=typeof document!=="undefined"&&document.currentScript?.src?new URL(".",document.currentScript.src):null;
 const ALIASES={"tree":"tree","oak tree":"tree","forest":"forest","pine forest":"forest","trees":"forest","mountain":"mountains","mountains":"mountains","mountain range":"mountains","sunset":"sunset","lake":"lake","mountain lake":"lake","desert":"desert","desert dunes":"desert","ocean":"ocean","beach":"ocean","ocean coast":"ocean","city":"city","city skyline":"city","skyline":"city"};
 const timeAlias={"day":"day","daylight":"day","morning":"day","noon":"day","dusk":"dusk","sunset":"dusk","evening":"dusk","night":"night"};
 const cache=new Map();let manifestPromise=null;
 function parse(prompt,controls={}){
  if(typeof prompt!=="string"||prompt.length>2000)return null;
  let q=prompt.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/\s+/g," ");
  q=q.replace(/^(?:please\s+)?(?:(?:(?:can|could|would|will) you|i (?:want|would like) you to)\s+)?(?:please\s+)?(?:generate|create|make|draw|render|produce|paint)\s+(?:(?:me|for me)\s+)?(?:(?:an?|the)\s+)?(?:(?:neural|model[- ]generated|stylized|illustrated)\s+)?(?:image|illustration|picture|scene)(?:\s+(?:of|showing|depicting))?\s+/,"").replace(/^neural\s*:\s*/,"");
  q=q.replace(/^(?:please\s+)?(?:(?:can|could|would|will) you\s+)?(?:draw|paint|render)\s+/,"");
  q=q.replace(/^(?:a|an|the|some)\s+/,"").replace(/^(?:simple|beautiful|scenic|stylized)\s+/,"");
  let time=null,weather=null;
  // Consume only documented controls; never quietly discard unrecognized objects.
  const pre=q.match(/^(sunset|dusk|night|daylight)\s+(?:over|in|at)\s+(?:(?:a|an|the)\s+)?(.+)$/);
  if(pre&&!Object.hasOwn(timeAlias,pre[2].split(" ")[0])){time=timeAlias[pre[1]];q=pre[2]}
  const wp=q.match(/^(cloudy|clear|overcast)\s+(.+)$/);
  if(wp){weather=wp[1]==="overcast"?"cloudy":wp[1];q=wp[2]}
  for(let i=0;i<2;i++){
   let m=q.match(/\s+(?:under|with)\s+(?:(?:a|the)\s+)?(clear|cloudy|overcast)\s+(?:sky|skies|weather)$/);
   if(!m)m=q.match(/\s+(?:on|during)\s+(?:(?:a|the)\s+)?(clear|cloudy|overcast)\s+day$/);
   if(m){if(weather)return null;weather=m[1]==="overcast"?"cloudy":m[1];q=q.slice(0,m.index);continue}
   m=q.match(/\s+(?:at|in|during)\s+(?:the\s+)?(day|daylight|morning|noon|dusk|sunset|evening|night)$/);
   if(m){if(time)return null;time=timeAlias[m[1]];q=q.slice(0,m.index);continue}
   break;
  }
  if(!Object.hasOwn(ALIASES,q))return null;
  const subject=ALIASES[q];
  if(controls.time&&controls.time!=="auto"&&!TIMES.includes(controls.time))return null;
  if(controls.weather&&controls.weather!=="auto"&&!WEATHER.includes(controls.weather))return null;
  return {subject,time:TIMES.includes(controls.time)?controls.time:time|| (subject==="sunset"?"dusk":"day"),weather:WEATHER.includes(controls.weather)?controls.weather:weather||"clear"};
 }
 function description(s){const label={tree:"A tree",forest:"A pine forest",mountains:"Mountains",sunset:"Sunset",lake:"A lake",desert:"A desert",ocean:"An ocean coast",city:"A city skyline"}[s.subject];return label+" at "+s.time+" under "+s.weather+" skies"}
 function features(spec,seed){
  if(!spec||!SUBJECTS.includes(spec.subject)||!TIMES.includes(spec.time)||!WEATHER.includes(spec.weather)||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error("Invalid Vision 2 scene or seed.");
  const x=new Float32Array(11);x[TIMES.indexOf(spec.time)]=1;x[3+WEATHER.indexOf(spec.weather)]=1;
  let n=seed>>>0;for(let i=5;i<11;i++){n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);x[i]=2*(((t^(t>>>14))>>>0)/4294967296)-1}return x;
 }
 const sizes=()=>[DIMS[0]*DIMS[1],DIMS[1],DIMS[1]*DIMS[2],DIMS[2],DIMS[2]*DIMS[3],DIMS[3],PIXELS,DIMS[3]*PIXELS];
 function validateManifest(m){
  if(!m||m.schema!==2||m.id!=="aiden-vision2-v1"||m.width!==W||m.height!==H||m.encoding!=="int8-per-tensor-scale"||!Array.isArray(m.models)||m.models.length!==SUBJECTS.length)throw Error("Invalid Vision 2 model catalog.");
  const seen=new Set(),bytes=sizes().reduce((a,b)=>a+b,0);
  for(const r of m.models){
   if(!r||!SUBJECTS.includes(r.subject)||seen.has(r.subject)||r.id!=="aiden-vision2-"+r.subject+"-v1"||r.weight_file!=="vision2-"+r.subject+"-v1.i8"||r.bytes!==bytes||!Array.isArray(r.dims)||r.dims.join(",")!==DIMS.join(",")||!Array.isArray(r.scales)||r.scales.length!==8||r.scales.some(x=>typeof x!=="number"||!Number.isFinite(x)||x<=0||x>1)||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isInteger(r.training?.samples)||!Number.isInteger(r.training?.held_out_samples))throw Error("Invalid Vision 2 model entry.");
   seen.add(r.subject);
  }return m;
 }
 async function digest(b){if(!root.crypto?.subtle)throw Error("Vision 2 requires HTTPS or localhost.");return Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("")}
 async function decode(buffer,r){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==r.bytes||await digest(buffer)!==r.sha256)throw Error("Vision 2 model integrity check failed. Re-upload the original model file.");
  const bytes=new Int8Array(buffer);let offset=0;
  // Keep large decoder int8 in memory rather than expanding every model to float32.
  return sizes().map((n,i)=>{const value=bytes.subarray(offset,offset+n);offset+=n;return {value,scale:r.scales[i]}});
 }
 async function catalog(){
  if(!base)throw Error("Vision 2 asset location unavailable.");
  if(!manifestPromise)manifestPromise=(async()=>{const r=await fetch(new URL("vision2-v1.json",base),{cache:"no-cache",credentials:"same-origin"});if(!r.ok)throw Error("Vision 2 catalog missing. Upload the complete upgrade.");const s=await r.text();if(s.length>32000)throw Error("Vision 2 catalog too large.");return validateManifest(JSON.parse(s))})().catch(e=>{manifestPromise=null;throw e});return manifestPromise;
 }
 async function load(subject){
  if(!SUBJECTS.includes(subject))throw Error("Unsupported Vision 2 model.");
  if(cache.has(subject)){const hit=cache.get(subject);cache.delete(subject);cache.set(subject,hit);return hit}
  const pending=(async()=>{const m=await catalog(),r=m.models.find(x=>x.subject===subject),resp=await fetch(new URL(r.weight_file,base),{cache:"force-cache",credentials:"same-origin"});if(!resp.ok)throw Error("Missing trained model: "+r.weight_file);return {record:r,tensors:await decode(await resp.arrayBuffer(),r)}})().catch(e=>{if(cache.get(subject)===pending)cache.delete(subject);throw e});
  cache.set(subject,pending);while(cache.size>2)cache.delete(cache.keys().next().value);return pending;
 }
 function dense(input,w,b,relu){
  const out=new Float32Array(b.value.length),n=out.length;
  for(let j=0;j<n;j++)out[j]=b.value[j]*b.scale;
  for(let i=0;i<input.length;i++){const value=input[i]*w.scale,start=i*n;for(let j=0;j<n;j++)out[j]+=value*w.value[start+j]}
  if(relu)for(let j=0;j<n;j++)out[j]=Math.max(0,out[j]);return out;
 }
 function infer(tensors,spec,seed){
  if(!Array.isArray(tensors)||tensors.length!==8)throw Error("Vision 2 model not loaded.");
  let x=features(spec,seed);for(let i=0;i<3;i++)x=dense(x,tensors[2*i],tensors[2*i+1],i<2);
  const rgb=dense(x,tensors[7],tensors[6],false),rgba=new Uint8ClampedArray(W*H*4);
  for(let j=0;j<W*H;j++){for(let k=0;k<3;k++)rgba[j*4+k]=Math.round(Math.max(0,Math.min(1,rgb[j*3+k]))*255);rgba[j*4+3]=255}return rgba;
 }
 async function generate(prompt,seed,controls={}){
  const spec=parse(prompt,controls);if(!spec)throw Error("Vision 2 supports tree, forest, mountains, sunset, lake, desert, ocean and city skyline, with day/dusk/night and clear/cloudy skies. Try a supported scene without additional objects.");
  if(seed===undefined||seed===null)seed=root.crypto.getRandomValues(new Uint32Array(1))[0];
  const selected=await load(spec.subject),rgba=infer(selected.tensors,spec,seed);
  const native=document.createElement("canvas");native.width=W;native.height=H;const ctx=native.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");
  const pixels=ctx.createImageData(W,H);pixels.data.set(rgba);ctx.putImageData(pixels,0,0);
  const size=controls.size==="256"?256:controls.size==="512"?512:768;
  let out=native;
  if(size!==W){out=document.createElement("canvas");out.width=out.height=size;const c=out.getContext("2d");if(!c)throw Error("Canvas unavailable.");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(native,0,0,size,size)}
  return {png:out.toDataURL("image/png"),seed,model:selected.record.id,nativeWidth:W,nativeHeight:H,width:size,height:size,spec};
 }
 root.AidenVision2={parse,description,features,validateManifest,decode,infer,catalog,load,generate};
 if(typeof module!=="undefined")module.exports=root.AidenVision2;
})(globalThis);
