const assert=require('node:assert/strict');
const {readTogether}=require('./web/ai');
global.stage={};
global.missingFields=r=>['calories','protein_g','sodium_mg','saturated_fat_g','total_sugars_g'].filter(k=>r.values[k]==null);
const canvas={toDataURL:()=> 'data:image/jpeg;base64,dGVzdA=='};
const keys={OpenAI:'dummy',Gemini:'dummy'};
const json=JSON.stringify({basis:'100g',calories:320,protein_g:12,total_sugars_g:7,sodium_mg:60,saturated_fat_g:3});
(async()=>{
 for(const winner of ['OpenAI','Gemini','local']){
   const started=[];
   global.fetch=async(url,opts)=>{
     const name=url.includes('openai')?'OpenAI':'Gemini';
     started.push(name);
     assert.ok(opts.body.includes('dGVzdA=='));
     await new Promise(resolve=>setTimeout(resolve,5));
     if(name!==winner)return {status:429,ok:false};
     return {ok:true,json:async()=>name==='OpenAI'?{output:[{content:[{type:'output_text',text:json}]}]}:{candidates:[{content:{parts:[{text:json}]}}]}};
   };
   const task=readTogether(canvas,async()=>{started.push('local');return winner==='local'?{values:JSON.parse(json)}:null},keys);
   assert.deepEqual(started,['OpenAI','Gemini','local']);
   const r=await task;
   assert.equal(r.provider||'local',winner);
   assert.equal(+r.values.protein_g,12);
 }
 global.fetch=async()=>({ok:false,status:401});
 assert.equal((await readTogether(canvas,async()=>null,keys)).failures.length,2);
 assert.equal(await readTogether(canvas,async()=>null,{}),null);
 const offline=async()=>({values:JSON.parse(json)});
 global.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({...JSON.parse(json),summary:'Example response'})}]}}]})});
 const primary=await readTogether(canvas,offline,{Gemini:'dummy'});
 assert.equal(primary.provider,'Gemini');
 assert.equal(primary.note,'Example response');
 const successful=global.fetch;
 let calls=0;
 global.fetch=async()=>++calls===1?{ok:false,status:503}:successful();
 assert.equal((await readTogether(canvas,offline,{Gemini:'dummy'})).provider,'Gemini');
 assert.equal(calls,2);
 global.fetch=async()=>({ok:false,status:503});
 const recovered=await readTogether(canvas,offline,{Gemini:'dummy'});
 assert.match(recovered.backupNotice,/temporarily unavailable/);
 assert.equal(recovered.values.calories,320);
 global.fetch=()=>new Promise(()=>{});
 const start=Date.now();
 const fallback=await readTogether(canvas,offline,{Gemini:'dummy'});
 assert.match(fallback.backupNotice,/timed out/);
 assert.ok(Date.now()-start>=9900&&Date.now()-start<10500);
 console.log('Parallel scan tests passed (simulated API responses)');
})();


