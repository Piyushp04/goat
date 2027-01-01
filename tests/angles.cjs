const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),visual=require('../web/visual.js'),vm=require('vm');
const refs=vm.runInNewContext(fs.readFileSync('web/references.js','utf8')+'photoRefs');
const make=()=>createCanvas(1,1);
(async()=>{
 const times=[];let errors=0;
 for(const {id} of refs){
  const img=await loadImage('tests/photos/'+id+'.jpeg');
  for(const deg of [0,90,180,270,23,51,137,-12,-36]){
   const c=createCanvas(820,820),ctx=c.getContext('2d');
   ctx.fillStyle='#bbb';ctx.fillRect(0,0,820,820);ctx.translate(410,410);
   ctx.rotate(deg*Math.PI/180);
   if(deg<0)ctx.transform(.84,.06,.07,1,0,0);
   const k=740/Math.max(img.width,img.height);
   ctx.scale(k,k);ctx.drawImage(img,-img.width/2,-img.height/2);
   const jpeg=c.toBuffer('image/jpeg',80),start=performance.now();
   const got=visual.identify(await loadImage(jpeg),refs,make);
   times.push(performance.now()-start);
   if(got!==id){console.log(id,deg,got);errors++}
  }
 }
 const empty=createCanvas(520,520);
 if(visual.identify(empty,refs,make))throw Error('Blank accepted');
 console.log(times.length-errors,'/',times.length,'max ms',Math.max(...times),'mean ms',times.reduce((a,b)=>a+b)/times.length);
 if(errors)process.exitCode=1;
})();
