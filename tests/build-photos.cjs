const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),visual=require('../web/visual.js');
const ids=['soya-chips','protein-bar','biscuits','chutney','dessert65','noodles','dessert53','snack'];
(async()=>{
 const refs=[];
 for(const id of ids){
  const bytes=fs.readFileSync('tests/photos/'+id+'.jpeg');
  const img=await loadImage(bytes);
  const points=[520,380,275].flatMap(s=>visual.extract(img,createCanvas(1,1),s,175));
  refs.push({id,points});
  console.log(id,points.length,bytes.length,require('crypto').createHash('sha256').update(bytes).digest('hex'));
  fs.copyFileSync('tests/photos/'+id+'.jpeg','web/'+id+'.jpeg');
 }
 fs.writeFileSync('web/references.js','const photoRefs='+JSON.stringify(refs)+';');
})();
