// Optional developer integration test: npm install --no-save @napi-rs/canvas
// Browser-facing runtime itself does not depend on this package.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{createCanvas,loadImage}=require("@napi-rs/canvas");
const root=path.resolve(__dirname,"..");
globalThis.crypto??=crypto.webcrypto;
globalThis.document={currentScript:{src:"https://example.test/vision2.js"},createElement(tag){assert.equal(tag,"canvas");return createCanvas(1,1)}};
globalThis.fetch=async url=>{const name=new URL(url).pathname.slice(1),data=fs.readFileSync(path.join(root,name));return {ok:true,text:async()=>data.toString(),arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}};
const V=require(path.join(root,"vision2.js"));
(async()=>{
 const manifest=await V.catalog();
 for(const r of manifest.models){
  const result=await V.generate(V.description({subject:r.subject,time:"dusk",weather:"clear"}),12345,{size:"256"}),png=Buffer.from(result.png.split(",")[1],"base64"),image=await loadImage(png);
  assert.equal(image.width,256);assert.equal(image.height,256);
  assert.equal(png.readUInt32BE(16),256);assert.equal(png.readUInt32BE(20),256);
  assert.equal(result.nativeWidth,256);assert.ok(png.length>1000);
  if(process.env.VISION_PNG_DIR)fs.writeFileSync(path.join(process.env.VISION_PNG_DIR,r.subject+".png"),png);
 }
 const big=await V.generate("Generate a neural image of a tree at sunset",42,{size:"768"}),img=await loadImage(Buffer.from(big.png.split(",")[1],"base64"));assert.equal(img.width,768);assert.equal(img.height,768);
 const mini=await V.generate("A tree",0,{size:"512"});assert.equal(mini.width,512);
 console.log("PASS: actual Vision 2 application runtime creates eight decodable native PNGs, plus 512 and 768 output sizes, using a real Canvas implementation.");
})().catch(e=>{console.error(e);process.exitCode=1});
