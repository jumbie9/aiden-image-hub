const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),crypto=require("node:crypto").webcrypto;
const root=path.resolve(__dirname,".."),html=fs.readFileSync(path.join(root,"index.html"),"utf8"),catalog=JSON.parse(fs.readFileSync(path.join(root,"public-catalog.json"),"utf8"));
const png=fs.readFileSync(path.join(root,catalog.images[0].path)).toString("base64"),records=new Map(),els=new Map();
function el(tag){return {tagName:tag,children:[],value:"",textContent:"",hidden:false,dataset:{},classList:{toggle(){}},setAttribute(){},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=[...xs]},focus(){},remove(){},click(){},add(x){this.children.push(x)},reset(){}}}
const canvas=()=>{const c=el("canvas"),ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return o[k]??(()=>{})}});c.getContext=()=>ctx;c.toDataURL=()=>("data:image/png;base64,"+png);return c}
for(const [_,id] of html.matchAll(/id="([^"]+)"/g)){assert(!els.has(id),"duplicate id "+id);els.set(id,el(id))}
const db={transaction(){const tx={objectStore:()=>({getAll:()=>req(()=>[...records.values()]),put:r=>req(()=>records.set(r.id,r)),delete:id=>req(()=>records.delete(id))})};function req(fn){const q={};queueMicrotask(()=>{q.result=fn();q.onsuccess?.();tx.oncomplete?.()});return q}return tx}};
const indexedDB={open(){const q={};queueMicrotask(()=>{q.result=db;q.onsuccess?.()});return q}};
const x={console,Blob,URL,TextEncoder,Uint8Array,Uint32Array,DataView,crypto,indexedDB,location:{pathname:"/aiden-image-hub/",href:"https://example.github.io/aiden-image-hub/",hostname:"example.github.io"},document:{getElementById:id=>els.get(id),querySelectorAll:()=>[],createElement:tag=>tag==="canvas"?canvas():el(tag),body:el("body")},fetch:async()=>({ok:true,text:async()=>JSON.stringify(catalog)}),createImageBitmap:async()=>({width:768,height:512,close(){}}),atob,btoa,confirm:()=>true,navigator:{clipboard:{writeText:async()=>{}}},setTimeout:()=>1,clearTimeout(){},Option:function(t,v){this.textContent=t;this.value=v}};
vm.createContext(x);for(const name of ["browser_images.js","hub-core.js","hub.js"])vm.runInContext(fs.readFileSync(path.join(root,name),"utf8"),x);
async function ready(){await new Promise(r=>setImmediate(r))}
(async()=>{
 await ready();assert.equal(els.get("imageCount").textContent,1);assert.equal(els.get("modelCount").textContent,1);
 els.get("engine").value="illustration";els.get("prompt").value="A tree";els.get("seed").value="42";els.get("imageFilter").value="all";
 await els.get("generateForm").onsubmit({preventDefault(){}});assert.equal(records.size,1);assert.equal(els.get("previewType").textContent,"Procedural illustration");assert.equal(els.get("imageCount").textContent,2);assert.equal([...records.values()][0].seed,42);
 await els.get("stageLatest").onclick();await ready();assert.equal(els.get("stageCount").textContent,1);assert.equal(els.get("export").disabled,false);
 els.get("modelName").value="Test model";els.get("modelLicense").value="Test permission";els.get("modelFormat").value="ONNX";els.get("modelSource").value="link";els.get("modelURL").value="https://example.com/models/test.onnx";
 await els.get("modelForm").onsubmit({preventDefault(){}});assert.equal(records.size,2);assert.equal(els.get("modelCount").textContent,2);
 await els.get("export").onclick();assert.equal(els.get("stageCount").textContent,1);assert.match(els.get("toast").textContent,/Publication ZIP ready/);
 console.log("PASS: simulated browser DOM, IndexedDB draft persistence, procedural generation route, preview, staging, linked model registration, public catalog merge/export UI.");
})().catch(e=>{console.error(e);process.exitCode=1});
