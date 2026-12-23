const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
globalThis.crypto??=crypto.webcrypto;
const root=path.resolve(__dirname,".."),model=require(path.join(root,"vision2.js")),m=model.validateManifest(JSON.parse(fs.readFileSync(path.join(root,"vision2-v1.json"),"utf8")));
const scenes={
 "Generate a neural image of a tree at sunset":{subject:"tree",time:"dusk",weather:"clear"},
 "Please create an image of a lake at dusk under cloudy skies.":{subject:"lake",time:"dusk",weather:"cloudy"},
 "Can you draw a city skyline under overcast skies at night?":{subject:"city",time:"night",weather:"cloudy"},
 "Sunset over an ocean":{subject:"ocean",time:"dusk",weather:"clear"},
 "A cloudy mountain range":{subject:"mountains",time:"day",weather:"cloudy"},
 "Create an image of a desert dunes":{subject:"desert",time:"day",weather:"clear"},
 "A pine forest at night":{subject:"forest",time:"night",weather:"clear"},
 "Sunset":{subject:"sunset",time:"dusk",weather:"clear"}
};
(async()=>{
 assert.equal(m.models.length,8);assert.equal(m.training.samples,2304);assert.equal(m.training.held_out_samples,384);
 for(const [prompt,spec] of Object.entries(scenes)){assert.deepEqual(model.parse(prompt),spec,prompt);assert.deepEqual(model.parse(model.description(spec)),spec)}
 assert.deepEqual(model.parse("A tree at night under clear skies",{time:"day",weather:"cloudy"}),{subject:"tree",time:"day",weather:"cloudy"});
 for(const p of ["a dragon","a city with a cat","tree wearing a hat","mountains and a person","a photorealistic portrait","tree at sunset at night","forest under cloudy skies under clear skies","__proto__"])assert.equal(model.parse(p),null,p);
 assert.equal(model.parse("A tree",{time:"bad"}),null);
 assert.throws(()=>model.features({subject:"tree",time:"day",weather:"clear"},-1));
 const hashes=[];
 for(const r of m.models){
  const bytes=fs.readFileSync(path.join(root,r.weight_file)),buf=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const t=await model.decode(buf,r),spec={subject:r.subject,time:"dusk",weather:"clear"},p=model.infer(t,spec,142),p2=model.infer(t,spec,142);
  assert.equal(p.length,256*256*4);assert.deepEqual(p,p2);assert.notDeepEqual(p,model.infer(t,spec,143));
  assert.notDeepEqual(p,model.infer(t,{...spec,time:"night"},142));assert.notDeepEqual(p,model.infer(t,{...spec,weather:"cloudy"},142));
  assert.ok(p.every((v,i)=>i%4!==3||v===255));
  assert.ok(r.training.held_out_rgb_rmse<r.training.mean_image_baseline_rmse);
  const sha=crypto.createHash("sha256").update(p).digest("hex");hashes.push(sha);
  console.log(r.id,"native 256 × 256, JS hash:",sha);
  if(process.env.VISION_TEST_PPM){const rgb=Buffer.alloc(256*256*3);for(let i=0;i<256*256;i++)for(let j=0;j<3;j++)rgb[i*3+j]=p[i*4+j];fs.writeFileSync(path.join(process.env.VISION_TEST_PPM,r.subject+".ppm"),Buffer.concat([Buffer.from("P6\n256 256\n255\n"),rgb]));}
  const bad=buf.slice(0);new Uint8Array(bad)[0]^=1;await assert.rejects(model.decode(bad,r),/integrity/);
 }
 assert.equal(new Set(hashes).size,8);
 assert.throws(()=>model.validateManifest({...m,models:[...m.models.slice(0,7),{...m.models[7],weight_file:"https://other.example/model"}]}));
 console.log("PASS: all eight actual trained models; seed repeatability, weather and time controls, full-resolution pixel inference, corrupt model rejection, prompt recognition.");
})().catch(e=>{console.error(e);process.exitCode=1});
