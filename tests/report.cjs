// Opens the real app page at phone size, scans all eight photos, checks the report and saves screenshots if a folder is given.
const {chromium}=require('playwright-core'),{spawn}=require('child_process'),path=require('path'),assert=require('assert/strict');
const out=process.argv[2],root=path.join(__dirname,'..');
(async()=>{
 const server=spawn(process.execPath,[path.join(root,'scanner/serve.js')],{stdio:'ignore'});
 await new Promise(r=>setTimeout(r,600));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:8095/');
  for(const row of require('../web/quick.js').entries){
   await page.evaluate(()=>show('Scan'));
   await page.setInputFiles('#gallery',path.join(__dirname,'photos',row.id+'.jpeg'));
   const id=row.partial?'SavedPartial':'Result';
   await page.waitForFunction(i=>!document.getElementById(i).hidden,id,{timeout:15000});
   await page.waitForTimeout(700);
   const info=await page.evaluate(i=>({text:document.getElementById(i).innerText,wide:document.documentElement.scrollWidth>innerWidth}),id);
   assert.equal(info.wide,false,row.id+' overflows');
   assert.doesNotMatch(info.text,/undefined|NaN|null/,row.id);
   assert.match(info.text,/Smart Product Database/,row.id);
   assert.ok(info.text.length>(row.partial?900:1800),row.id+' report too short: '+info.text.length);
   if(out)await page.screenshot({path:path.join(out,row.id+'.png'),fullPage:true});
  }
  await page.setInputFiles('#gallery',path.join(__dirname,'photos','noodles.jpeg')).catch(()=>{});
  assert.deepEqual(errors,[]);
  console.log('Full report passed for all eight labels at phone size');
 }finally{await browser.close();server.kill()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
