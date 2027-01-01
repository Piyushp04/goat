const {chromium}=require('playwright-core'),{pathToFileURL}=require('url'),assert=require('assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 p.on('pageerror',e=>console.error(e.message));
 await p.goto(pathToFileURL('Nutrinova-Presentation.html').href);
 const result=await p.evaluate(async()=>{
  const times=[],errors=[];
  for(const row of rows){
   const img=new Image();img.src=pics[row.id];await img.decode();
   for(const angle of [null,0,90,180,270,23,51,137,-12,-36]){
    let file;
    if(angle==null)file=await (await fetch(img.src)).blob();
    else{
     const c=document.createElement('canvas');c.width=c.height=820;
     const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,820,820);
     ctx.translate(410,410);ctx.rotate(angle*Math.PI/180);
     if(angle<0)ctx.transform(.84,.06,.07,1,0,0);
     const k=740/Math.max(img.width,img.height);ctx.scale(k,k);ctx.drawImage(img,-img.width/2,-img.height/2);
     file=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));
    }
    const start=performance.now();
    await scan(file);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    times.push(performance.now()-start);
    if(el('result').hidden||el('product').textContent!==row.name||el('tip').textContent!==row.demo.tip||document.body.scrollWidth>innerWidth)errors.push([row.id,angle]);
    el('back').click();
   }
  }
  return {errors,max:Math.max(...times),tests:times.length};
 });
 console.log(result);assert.equal(result.errors.length,0);assert.ok(result.max<2000);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,700));process.exitCode=1});
