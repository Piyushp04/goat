const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const html=fs.readFileSync('Nutrinova-Presentation.html','utf8');
function element(){return {children:[],append(...kids){this.children.push(...kids)}}}
const ui=Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(m=>[m[1],element()]));
const ctx=vm.createContext({console,URL,crypto:require('crypto').webcrypto,scrollTo(){},
 document:{getElementById:id=>ui[id],createElement:t=>t==='canvas'?createCanvas(1,1):element()},
 Image:class{async decode(){return Object.assign(this,await loadImage(Buffer.from(await (await fetch(this.src)).arrayBuffer())))}}});
ctx.window=ctx;
(async()=>{
 for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(script[1],ctx);
 const rows=require('../web/quick.js').entries;
 assert.equal(ui.grid.children.length,8);
 const times=[];
 for(const [i,row] of rows.entries()){
  const file=new Blob([fs.readFileSync('tests/photos/'+row.id+'.jpeg')]);
  const start=performance.now();
  await ctx.scan(file);
  times.push(performance.now()-start);
  assert.equal(ui.source.textContent,'Exact photo');
  assert.equal(ui.product.textContent,row.name);
  assert.equal(ui.tip.textContent,row.demo.tip);
  ui.back.onclick();
  ui.grid.children[i].onclick();
  assert.equal(ui.product.textContent,row.name);
  const image=await loadImage(ui.photo.src);
  ui.next.onclick();
  assert.equal(ui.product.textContent,rows[(i+1)%8].name);
  ui.back.onclick();
  ctx.input=image;
  assert.equal(vm.runInContext('visualMatch.identify(input,photoRefs)',ctx),row.id);
 }
 console.log('Offline page passed 8 photos, suggestions, gallery, next, visual matcher. Max exact logic ms',Math.max(...times));
})().catch(e=>{console.error(e.message,String(e.stack).slice(-500));process.exitCode=1});
