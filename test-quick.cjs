// Load the actual UI logic with minimal controls. No network or OCR.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('web/index.html','utf8');
function element(){return {value:'',dataset:{},children:[],hidden:true,append(...nodes){this.children.push(...nodes)},
 replaceChildren(){this.children=[]},insertAdjacentHTML(){},removeAttribute(){}}}
const sections=[...html.matchAll(/<section id="(\w+)"/g)].map(m=>m[1]);
const ui=Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(m=>[m[1],{...element(),id:m[1]}]));
const fields={};
for(const k of ['calories','total_sugars_g','sodium_mg','protein_g','fiber_g','saturated_fat_g'])fields[k]=element();
Object.assign(ui.facts,{elements:fields,reset(){for(const f of Object.values(fields))f.value='';ui.product.value=''},
 requestSubmit(){this.onsubmit({preventDefault(){}})}});
const env=vm.createContext({...ui,console,crypto:require('node:crypto').webcrypto,URL,Date,
 Image:class{async decode(){}},requestAnimationFrame:f=>f(),localStorage:{getItem:()=>null},
 FormData:class{*[Symbol.iterator](){for(const [k,f] of Object.entries(fields))yield [k,f.value]}},
 document:{querySelectorAll:s=>s==='section'?sections.map(id=>ui[id]):[],createElement:element}});
env.window=env;env.scrollTo=()=>{};
for(const f of ['model','quick','app'])vm.runInContext(fs.readFileSync('web/'+f+'.js','utf8'),env);
const run=s=>vm.runInContext(s,env);
const bytes=f=>fs.readFileSync('tests/photos/'+f+'.jpeg');
(async()=>{
 const chips=bytes('soya-chips'),bar=bytes('protein-bar');
 await env.scanFile(new Blob([chips]));
 assert.equal(ui.Result.hidden,false,ui.statusText.textContent);
 assert.equal(run('current.values.sodium_mg'),869);
 assert.equal(run('current.values.saturated_fat_g'),11.7);
 assert.equal(run('current.values.calories'),509.4);
 assert.match(ui.healthyTip.textContent,/unsalted/);
 assert.match(ui.caution.textContent,/30 g/);
 console.log(ui.titleText.textContent,ui.rating.textContent,ui.healthyTip.textContent);
 await env.scanFile(new Blob([bar]));
 assert.equal(ui.SavedPartial.hidden,false);
 assert.equal(ui.Result.hidden,true);
 assert.match(ui.partialWarning.textContent,/sodium/);
 assert.equal(ui.partialValues.children.length,4);
 assert.match(ui.partialTip.textContent,/fruit/);
 ui.confirmBasis.onclick();
 assert.equal(fields.sodium_mg.value,'');
 assert.equal(fields.saturated_fat_g.value,'');
 assert.equal(fields.protein_g.value,30);
 assert.equal(fields.total_sugars_g.value,0.5);
 assert.equal(fields.fiber_g.value,10);
 for(const [file,score,page] of [[chips,'7/10','Result'],[bar,'8/10','SavedPartial']]){
   ui.demoMode.checked=true;
   await env.scanFile(new Blob([file]));
   assert.equal(ui.Demo.hidden,false);
   assert.equal(ui.demoRating.textContent,score);
   assert.ok(ui.demoTip.textContent);
   assert.equal(run('items.length'),0);
   ui.actualResult.onclick();
   assert.equal(ui[page].hidden,false);
   assert.equal(ui.demoMode.checked,false);
   if(page==='Result')assert.equal(ui.rating.textContent,'1/10');
 }
 console.log('Both fictional scores and return to real results passed');
 for(const row of run('quickLabels.entries')){
   ui.demoMode.checked=true;
   ui.demoMode.onchange();
   assert.equal(ui.sampleGrid.children.length,8);
   await env.scanFile(new Blob([bytes(row.id)]));
   assert.equal(ui.Demo.hidden,false);
   assert.equal(ui.demoName.textContent,row.name);
   assert.equal(ui.demoSummary.textContent,row.note);
   assert.ok(ui.demoTip.textContent);
   ui.actualResult.onclick();
   assert.equal(ui[row.partial?'SavedPartial':'Result'].hidden,false);
 }
 console.log('All eight exact scans and demo exits passed');
 const quick=run('quickLabels');
 chips[600]^=1;
 assert.equal(await quick.match(new Blob([chips])),null);
 assert.equal(await quick.match(new Blob(['unknown'])),null);
 env.crypto=undefined;
 assert.equal(await quick.match(new Blob([bar])),null);
 assert.match(quick.tip({drink:true,values:{total_sugars_g:12}}),/unsweetened/);
 console.log('Partial label, modified file, unsupported browser and drink checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
