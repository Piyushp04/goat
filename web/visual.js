// Compare local, rotation-aligned ORB features and verify the geometry.
// Only used for presentation photos. Never score a different package silently.
const visualMatch=(()=>{
 const cv=typeof require==='function'?require('../tests/node_modules/jsfeat'):jsfeat;
 function extract(image,canvas,maxSide=520,cap=210){
  const scale=maxSide/Math.max(image.width,image.height);
  const w=canvas.width=Math.round(image.width*scale),h=canvas.height=Math.round(image.height*scale);
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,w,h);
  const m=new cv.matrix_t(w,h,cv.U8_t|cv.C1_t);
  cv.imgproc.grayscale(ctx.getImageData(0,0,w,h).data,w,h,m);
  cv.imgproc.gaussian_blur(m,m,5,1.25);
  const corners=Array.from({length:Math.ceil(w*h/4)},()=>({}));
  corners.length=cv.yape06.detect(m,corners,20);
  corners.sort((a,b)=>b.score-a.score);
  const keep=[],bins=new Uint8Array(w*h);
  for(const key of corners){
   const {x,y}=key,index=(x>>4)+(y>>4)*w;
   if(bins[index]++>=3)continue;
   let u=0,v=0;
   for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){
    if(i*i+j*j>196)continue;
    const l=m.data[(y+j)*w+x+i];u+=i*l;v+=j*l;
   }
   key.angle=Math.atan2(v,u);
   keep.push(key);
   if(keep.length===cap)break;
  }
  if(!keep.length)return [];
  const d=new cv.matrix_t(32,keep.length,cv.U8_t|cv.C1_t);
  cv.orb.describe(m,keep,keep.length,d);
  return keep.map(({x,y},i)=>[Math.round(x*520/maxSide),Math.round(y*520/maxSide),...d.buffer.i32.slice(i*8,i*8+8)]);
 }
 function count(x){
  x-=(x>>>1)&0x55555555;
  x=(x&0x33333333)+((x>>>2)&0x33333333);
  return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
 }
 function support(features,ref){
  const pairs=[];
  for(const a of features){
   let best=74,second=100,b;
   for(const p of ref){
    let d=0;
    for(let k=2;k<10&&d<second;k++)d+=count(a[k]^p[k]);
    if(d<best){second=best;best=d;b=p}
    else if(d<second)second=d;
   }
   if(b&&best<.86*second)pairs.push([a,b,best]);
  }
  pairs.sort((a,b)=>a[2]-b[2]);
  let score=0;
  // Two well separated correspondences predict translation, scale and angle.
  for(let i=0;i<Math.min(20,pairs.length);i++){
   const [a,b]=pairs[i];
   for(let j=i+1;j<Math.min(45,pairs.length);j++){
    const [c,d]=pairs[j],x=c[0]-a[0],y=c[1]-a[1],r=x*x+y*y;
    if(r<900)continue;
    const u=d[0]-b[0],v=d[1]-b[1],s=(x*u+y*v)/r,t=(x*v-y*u)/r;
    if(s*s+t*t<.09||s*s+t*t>9)continue;
    const seen=new Set();
    for(const [p,q] of pairs){
     const dx=p[0]-a[0],dy=p[1]-a[1];
     if((s*dx-t*dy+b[0]-q[0])**2+(t*dx+s*dy+b[1]-q[1])**2<144)
       seen.add((q[0]>>3)*100+(q[1]>>3));
    }
    score=Math.max(score,seen.size);
    if(score>35)return score;
   }
  }
  return score;
 }
 function identify(image,refs,make=()=>document.createElement('canvas')){
  const features=extract(image,make()).concat(extract(image,make(),370,150));
  const ranked=refs.map(({id,points})=>({id,score:support(features,points)})).sort((a,b)=>b.score-a.score);
  return ranked[0].score>=7&&ranked[0].score>=ranked[1].score*1.5?ranked[0].id:null;
 }
 return {extract,identify};
})();
if(typeof module!=='undefined')module.exports=visualMatch;
