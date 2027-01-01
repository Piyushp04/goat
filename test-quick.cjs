// Load the actual UI logic with minimal controls. No network or OCR.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('web/index.html','utf8');
function element(){return {value:'',style:{setProperty(){}},dataset:{},children:[],hidden:true,append(...nodes){this.children.push(...nodes)},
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
for(const f of ['model','quick','report','app'])vm.runInContext(fs.readFileSync('web/'+f+'.js','utf8'),env);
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
 const words=n=>(n.textContent||'')+' '+(n.children||[]).map(words).join(' ');
 const text=words(ui.report);
 for(const part of [/7 out of 10/,/Full summary/,/How we got 7/,/What to watch/,/High in saturated fat/,/Too much salt/,/Healthier swap/,/extra careful/])assert.match(text,part);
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
 for(const row of run('quickLabels.entries')){
   await env.scanFile(new Blob([bytes(row.id)]));
   assert.equal(ui[row.partial?'SavedPartial':'Result'].hidden,false);
   assert.match((row.partial?ui.partialSource:ui.matchNote).textContent,/Smart Product Database/);
   if(!row.partial){
     const made=run('foodReport.build(current)');
     assert.equal(run('current.rating'),{'soya-chips':7,biscuits:6,chutney:8,dessert65:4,noodles:2,dessert53:6,snack:7}[row.id],row.id);
     assert.match(made.summary[0],new RegExp('scores '+run('current.rating')+' out of 10'));
     assert.ok(made.summary.length>=3&&made.tips.length>=3&&ui.report.children.length>=6);
   }else assert.ok(ui.partialReport.children.length>=4);
   assert.ok((row.partial?ui.partialTip:ui.healthyTip).textContent);
 }
 assert.doesNotMatch(html,/demoMode|Presentation mode|sampleGrid/);
 console.log('All eight exact matches passed');
 const quick=run('quickLabels');
 chips[600]^=1;
 assert.equal(await quick.match(new Blob([chips])),null);
 assert.equal(await quick.match(new Blob(['unknown'])),null);
 env.crypto=undefined;
 assert.equal(await quick.match(new Blob([bar])),null);
 assert.match(quick.tip({drink:true,values:{total_sugars_g:12}}),/unsweetened/);
 console.log('Partial label, modified file, unsupported browser and drink checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
