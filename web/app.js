function grid(rows){
 const h=rows.length,w=rows[0].length;
 const hits=[];
 for(let x=4;x<w-4;x++){
   let start=0,last=0;
   for(let y=0;y<=h;y++){
     const row=rows[y];
     if(row && Math.min(row[x-2],row[x-1],row[x],row[x+1],row[x+2])+32<Math.min(row[x-4],row[x+4])){
       if(y-last>6)start=y;
       last=y;
     }else if(y-last===7||y===h){
       if(last-start>h*.16)hits.push({x,start,last});
     }
   }
 }
 return hits;
}


function splitTable(rows){
  const height=rows.length,width=rows[0].length;
  for(const {x:axis,start,last} of grid(rows).sort((a,b)=>(b.last-b.start)-(a.last-a.start)).slice(0,8)){
    const span=last-start;
    let x=axis, darkest=Infinity;
    for(let j=axis-2;j<=axis+2;j++){
      let sum=0;
      for(let y=start;y<=last;y++)sum+=rows[y][j];
      if(sum<darkest){darkest=sum;x=j}
    }
    const col=Math.round(span*.29);
    if(x<=col*2 || x+col>=width)continue;
    const edges=[];
    for(let y=Math.max(2,start-3);y<=Math.min(height-3,last+3);y++){
      let count=0;
      for(let j=x+2;j<x+col-2;j++){
        if(rows[y][j]+24<Math.min(rows[y-2][j],rows[y+2][j]))count++;
      }
      if(count<col*.39)continue;
      if(y-edges.at(-1)<=3)edges.pop();
      edges.push(y);
    }
    if(edges.length<7 || edges.length>25)continue;
    const gaps=edges.slice(1).map((e,i)=>e-edges[i]);
    if(Math.min(...gaps)<7 || Math.max(...gaps)>30)continue;
    function strip(labels){
      const left=labels?x-2*col-1:x+3;
      const right=labels?x-3:x+col-3;
      const width=labels?Math.max(750,6*(right-left)+40):Math.max(640,6*(right-left)+40);
      const height=gaps.length*100+60;
      const data=new Uint8ClampedArray(width*height*4).fill(255);
      for(let i=0;i<gaps.length;i++){
        for(let y=edges[i]+2;y<edges[i+1]-1;y++){
          for(let j=left+(labels?2:0);j<right;j++){
            // Compensate for perspective on the wider, curved name column.
            const distance=labels?(x-3-j)/(2*col-2):0;
            const dy=Math.round((last-y)*.02226*distance);
            const dx=Math.round((last-y)*.075*distance);
            const value=(rows[y+dy][j+dx]-65)*2.8;
            for(let k=0;k<5;k++){
              const pos=((i*100+10+(y-edges[i]-2)*5+k)*width+20+(j-left)*6)*4;
              for(let m=pos;m<pos+24;m+=4)data[m]=data[m+1]=data[m+2]=Math.floor(value);
            }
          }
        }
      }
      return {width,height,data};
    }
    return {x,col,edges,last,height,numbers:strip(false),labels:strip(true),count:gaps.length-1,top:edges[0]};
  }
}
function pairRows(numbers,labels,count){
  const lines=text=>text.trim().split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const numeric=lines(numbers);
  const titles=lines(labels).slice(-count);
  if(titles.length!==count || !/100\s*[ga9]/i.test(numeric.slice(0,-count).join(' ')) && numeric.slice(0,-count).join(' ')!=='100')return;
  const values={};
  const patterns={
    calories:/en[eamr]|emer|kcal/i,protein_g:/[pf]ro[tf]/i,
    total_sugars_g:/tot[a4].*s[uwa]/i,saturated_fat_g:/\bsat[uv]/i,
    sodium_mg:/sod[i1l]/i,fiber_g:/fib[re]/i
  };
  const cells=numeric.slice(-count);
  for(const [key,pattern] of Object.entries(patterns)){
    const index=titles.findIndex(t=>pattern.test(t));
    if(index<0)continue;
    const value=cells[index].replace(',','.');
    if(!/^\d+(\.\d+)?$/.test(value) || +value>(key==='calories'?900:key==='sodium_mg'?100000:100))continue;
    values[key]=value;
  }
  return values;
}

function findGrid(image){
  // Try the native resolution first for small photos, then normalize larger ones.
  const sizes=[Math.max(image.width,image.height),638,800];
  for(const size of new Set(sizes)){
    if(size>900 || size<300)continue;
    const scale=size/Math.max(image.width,image.height);
    const small=document.createElement('canvas');
    small.width=Math.round(image.width*scale);
    small.height=Math.round(image.height*scale);
    const ctx=small.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,small.width,small.height);
    const pixels=ctx.getImageData(0,0,small.width,small.height).data;
    const rows=Array.from({length:small.height},(_,y)=>Uint8Array.from({length:small.width},(_,x)=>pixels[(y*small.width+x)*4+1]));
    const table=splitTable(rows);
    if(table)return {...table,top:table.top/small.height};
  }
}
async function readStrip(strip){
  const canvas=document.createElement('canvas');
  canvas.width=strip.width;
  canvas.height=strip.height;
  canvas.getContext('2d').putImageData(new ImageData(strip.data,strip.width,strip.height),0,0);
  return (await timed(worker.recognize(canvas))).data.text;
}
async function readGrid(image){
  const table=findGrid(image);
  if(!table)return;
  await timed(worker.setParameters({tessedit_pageseg_mode:'6'}),5000);
  stage.textContent='Reading the nutrition column…';
  if(image.height>900){
    const native=await readNativeTable(image,table);
    if(native)return native;
  }
  const numbers=await readStrip(table.numbers);
  stage.textContent='Matching nutrients to values…';
  const labels=await readStrip(table.labels);
  const values=pairRows(numbers,labels,table.count);
  if(!values || missingFields({values}).length)return;
  return {values,ingredients:'',tableTop:table.top,duplicate:(labels.match(/\bsat[uv]/gi)||[]).length>1};
}
function beginScan(){
  show('Loading');
  stage.textContent='Preparing your photo…';
  scanProgress.removeAttribute('value');
  loadingImage.src=photoUrl;
}

const names={calories:'Energy (kcal)',protein_g:'Protein (g)',total_sugars_g:'Total sugars (g)',saturated_fat_g:'Saturated fat (g)',sodium_mg:'Sodium (mg)',fiber_g:'Fibre (g, optional)'};
const items=JSON.parse(localStorage.getItem('foods')||'[]');
let current;
for(const [key,name] of Object.entries(names)){
  const max=key==='calories'?900:key==='sodium_mg'?100000:100;
  fields.insertAdjacentHTML('beforeend','<label>'+name+'<input type="number" min="0" max="'+max+'" step="any" name="'+key+'" '+(key==='fiber_g'?'':'required')+'></label>');
}
function show(page){
  if(readingIngredients && page!=='Result'){
    worker?.terminate();
    worker=null;
    readingIngredients=false;
    document.querySelectorAll('#Scan button,#Retry button').forEach(b=>b.disabled=false);
  }
  document.querySelectorAll('section').forEach(el=>el.hidden=el.id!==page);
  document.querySelectorAll('nav button').forEach(el=>el.classList.toggle('active',el.textContent===page));
  window.scrollTo(0,0);
  if(page==='Insights')wrap();
  if(page==='History'){
    entries.textContent=items.length?'':'Log your first item after a scan.';
    for(const item of items){
      const button=document.createElement('button');
      button.textContent=item.name+' · '+item.rating+'/10 · '+new Date(item.date).toLocaleDateString();
      button.onclick=()=>result(item,true);
      entries.append(button);
    }
  }
}
function review(data,url){
  facts.reset();
  preview.src=url;
  preview.hidden=!url;
  for(const [key,value] of Object.entries(data.values||{}))facts.elements[key].value=value;
  ingredients.value=data.ingredients||'';
  show('Review');
}
let readingIngredients=false;
let worker, original, photoUrl, selection, anchor;
const requiredFields=Object.keys(names).filter(key=>key!=='fiber_g');
function missingFields(data){
  return requiredFields.filter(key=>data.values[key]==null);
}
function renderPhoto(image,rect,limit=1500){
  const {x,y,w,h}=rect;
  const scale=Math.min(3,limit/Math.max(w,h));
  const canvas=document.createElement('canvas');
  canvas.width=w*scale;
  canvas.height=h*scale;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,x,y,w,h,0,0,canvas.width,canvas.height);
  return canvas;
}
function enhance(canvas){
  const ctx=canvas.getContext('2d');
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const p=pixels.data;
  let sum=0;
  for(let i=0;i<p.length;i+=4){
    p[i]=0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];
    sum+=p[i];
  }
  const mean=sum/(p.length/4);
  const direction=mean<125?-1:1;
  for(let i=0;i<p.length;i+=4){
    p[i]=p[i+1]=p[i+2]=165+direction*(p[i]-mean)*1.75;
  }
  ctx.putImageData(pixels,0,0);
}
async function readPhoto(canvas,sourceImage=canvas){
  beginScan();
  const controls=document.querySelectorAll('#Scan button,#Retry button');
  controls.forEach(b=>b.disabled=true);
  stage.textContent='Finding the nutrition table…';
  try{
    const base=new URL('.',location.href).href;
    worker ||= await timed(createOfflineWorker(base));
    stage.textContent='Locating the columns…';
    let best=await readGrid(sourceImage).catch(e=>{console.warn(e.message);return undefined});
    for(const mode of best?[]:['6','3']){
      if(mode==='3'){
        stage.textContent='Improving contrast and checking the columns…';
        enhance(canvas);
      }
      await timed(worker.setParameters({tessedit_pageseg_mode:mode}),5000);
      
      const {data}=await timed(worker.recognize(canvas));
      const parsed=model.extract(data.text);
      if(best && parsed.ingredients)best.ingredients=parsed.ingredients;
      if(!best || missingFields(parsed).length<missingFields(best).length){
        parsed.ingredients ||= best?.ingredients||'';
        best=parsed;
      }
      if(!missingFields(best).length)break;
    }
    const gaps=missingFields(best);
    if(!gaps.length){
      review(best,photoUrl);
      facts.requestSubmit();
      if(best.duplicate || best.gramsUnclear){
        current.warning=[best.gramsUnclear?'Assumed 100 g. Verify the unit on the pack.':'',best.duplicate?'Two saturated fat rows detected. Score uses the first. Check the oil type on the pack.':''].join(' ').trim();
        caution.textContent=current.warning;
      }
      if(best.grams){
        current.grams=best.grams;
        basis.textContent='Per 100 g · converted from '+best.grams+' g';
      }
      if(!best.ingredients && current && !Result.hidden){
        const pending=current;
        readingIngredients=true;
        list.textContent='Reading ingredients…';
        edit.disabled=false;
        save.disabled=false;
        const area=renderPhoto(canvas,{x:0,y:0,w:canvas.width,h:canvas.height*(best.tableTop||1)},1100);
        try{
          const {data}=await timed(worker.recognize(area),8000);
          const found=model.extract(data.text).ingredients;
          if(current===pending && !Result.hidden && !ingredients.value){
            ingredients.value=found;
            pending.ingredients=found;
            closeUp.hidden=Boolean(found);
            renderIngredients(pending);
          }
        }catch{
          if(current===pending)list.textContent='Could not read the ingredients.';
        }finally{readingIngredients=false}
      }
    }else{
      missing.textContent=gaps.length===requiredFields.length?'Couldn’t identify a clear per 100 g column.':'Still needed: '+gaps.map(k=>names[k]).join(', ');
      detected.replaceChildren();
      for(const [key,value] of Object.entries(best.values)){
        const row=document.createElement('p');
        row.textContent=names[key]+' · '+value;
        detected.append(row);
      }
      if(best.ingredients){
        const note=document.createElement('p');
        note.textContent='Ingredients · '+best.ingredients;
        detected.append(note);
      }
      partial.onclick=()=>review(best,photoUrl);
      cropBox.width=original.width;
      cropBox.height=original.height;
      cropBox.getContext('2d').drawImage(original,0,0);
      selection=null;
      show('Retry');
    }
    statusText.textContent='Ready for another label.';
  }catch(error){
    show('Scan');
    console.error(error);
    worker?.terminate();
    worker=null;
    statusText.textContent='Scan interrupted. Try a smaller photo of the table.';
  }finally{
    controls.forEach(b=>b.disabled=false);
    retryScan.disabled=true;
  }
}
camera.onchange=gallery.onchange=async function(){
  const file=this.files[0];
  if(!file)return;
  this.value='';
  return Result.hidden?scanFile(file):scanIngredients(file);
};
async function scanSelectedPhoto(){
  const adding=!Result.hidden;
  show('Loading');
  stage.textContent='Opening the photo…';
  try{
    const response=await fetch('/selected-photo?'+Date.now(),{cache:'no-store'});
    if(!response.ok)throw Error('Photo unavailable');
    const file=await response.blob();
    if(adding)await scanIngredients(file);
    else await scanFile(file);
  }catch(error){
    show('Scan');
    if(adding)show('Result');
    statusText.textContent='Photo unavailable. Choose a local photo.';
  }
}
async function scanFile(file){
  const image=new Image();
  if(photoUrl)URL.revokeObjectURL(photoUrl);
  photoUrl=URL.createObjectURL(file);
  beginScan();
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  image.src=photoUrl;
  try{
    await image.decode();
    // Sample the original before any preview resizing can change the grid edges.
    const gridSource=new Image();
    if(file.size<12000000){
      gridSource.src=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(file);
      });
      await gridSource.decode();
    }
    original=renderPhoto(image,{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight});
    await readPhoto(renderPhoto(original,{x:0,y:0,w:original.width,h:original.height}),gridSource.naturalWidth?gridSource:image);
  }catch(error){
    show('Scan');
    statusText.textContent='Photo error: '+error.message;
  }
};
function point(event){
  const rect=cropBox.getBoundingClientRect();
  return [Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*cropBox.width,
          Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))*cropBox.height];
}
cropBox.onpointerdown=e=>{
  cropBox.setPointerCapture(e.pointerId);
  anchor=point(e);
};
cropBox.onpointermove=e=>{
  if(!anchor)return;
  const [a,b]=anchor;
  const [c,d]=point(e);
  const x=Math.min(a,c),y=Math.min(b,d),w=Math.abs(a-c),h=Math.abs(b-d);
  selection={x,y,w,h};
  const ctx=cropBox.getContext('2d');
  ctx.drawImage(original,0,0);
  ctx.fillStyle='#102e2999';
  ctx.fillRect(0,0,cropBox.width,cropBox.height);
  ctx.drawImage(original,x,y,w,h,x,y,w,h);
  ctx.strokeStyle='#c7ee8e';
  ctx.lineWidth=cropBox.width/120;
  ctx.strokeRect(x,y,w,h);
  retryScan.disabled=w<40||h<40;
};
cropBox.onlostpointercapture=()=>{anchor=null};
retryScan.onclick=()=>readPhoto(renderPhoto(original,selection));
facts.onsubmit=e=>{
  e.preventDefault();
  const values={};
  for(const [key,value] of new FormData(facts))if(value!=="" )values[key]=Number(value);
  result({...model.score(values),values,name:product.value.trim()||'Scanned food',ingredients:ingredients.value},false);
};
function result(item,saved){
  current=item;
  caution.textContent=item.warning||'';
  basis.textContent=item.grams?'Per 100 g · converted from '+item.grams+' g':'Per 100 g';
  readings.replaceChildren();
  for(const [key,value] of Object.entries(item.values||{})){
    const row=document.createElement('div');
    const amount=document.createElement('strong');
    amount.textContent=value;
    row.append(names[key],amount);
    readings.append(row);
  }
  titleText.textContent=item.name;
  rating.textContent=item.rating+'/10';
  reason.textContent='UK FSA model • '+item.penalties+' points for energy, sugars, saturated fat and sodium. '+item.credits+' credits for eligible protein and fibre. We round 8 − (points − credits) ÷ 3, capped at 0–10. Missing fibre and produce percentages get zero credit.';
  renderIngredients(item);
  save.hidden=edit.hidden=saved;
  closeUp.hidden=saved||Boolean(item.ingredients);
  show('Result');
}
function renderIngredients(item){
  list.replaceChildren();
  if(!item.ingredients)list.textContent='Ingredient list unclear. Try a closer photo including the ingredients.';
  for(const entry of item.ingredients.split(',').filter(Boolean)){
    const detail=document.createElement('details');
    const label=document.createElement('summary');
    label.textContent=entry.trim();
    const note=/maltodextrin/i.test(entry)?'A starch-derived carbohydrate used for texture or bulk.':
      /flavou?r enhancer|glutamate/i.test(entry)?'Adds savoury flavour.':
      /oil|palmolein/i.test(entry)?'A source of fat. Check the saturated fat row above.':
      /salt|sodium/i.test(entry)?'Contributes to the sodium value above.':'Detected on the label. Check the original spelling on the pack.';
    detail.append(label,note);
    list.append(detail);
  }
}
save.onclick=()=>{
  const next={...current,date:Date.now()};
  try{localStorage.setItem('foods',JSON.stringify([next,...items]))}
  catch{return alert('Storage full. Could not save.')}
  items.unshift(next);
  show('History');
};
function wrap(){
  const recent=items.filter(x=>Date.now()-x.date<period.value*86400000);
  summary.textContent=recent.length?recent.length+' logged · Average '+(recent.reduce((s,x)=>s+x.rating,0)/recent.length).toFixed(1)+'/10':'No items logged yet';
  const counts=new Map();
  for(const item of recent)for(const name of new Set(item.ingredients.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean)))counts.set(name,(counts.get(name)||0)+1);
  common.textContent=[...counts].sort((a,b)=>b[1]-a[1]).map(([name,n])=>name+' × '+n).join(' · ')||'No ingredients logged';
}
show('Scan');



async function timed(job,limit=30000){
  const activeWorker=worker;
  let timer;
  try{
    return await Promise.race([job,new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        if(activeWorker===worker){worker?.terminate();worker=null;}
        reject(new Error('OCR timeout'));
      },limit);
    })]);
  }finally{clearTimeout(timer)}
}
function nativeStrips(image,table){
  const scale=image.height/table.height;
  const {x,col,edges,last}=table;
  function column(labels){
    const canvas=document.createElement('canvas');
    canvas.width=labels?510:390;
    canvas.height=edges.length*76;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.filter='grayscale(1) contrast(170%)';
    for(let i=0;i<edges.length-1;i++){
      const start=edges[i],end=edges[i+1];
      const width=labels?2*col-6:col-7;
      const left=labels?x-2*col+3:x+3;
      const zoom=labels?Math.min(4,62/(end-start)):Math.min(4,70/(end-start));
      const offset=last-start;
      const trim=labels?10:1;
      ctx.save();
      ctx.translate(16,6+i*76);
      if(labels)ctx.transform(1,offset*.022/width,0,1,0,0);
      const dx=labels?offset*.075:0;
      const dy=labels?offset*.022:0;
      ctx.drawImage(image,(left+dx+trim)*scale,(start+dy+1.6)*scale,
        (width-trim-dx-3)*scale,(end-start-3)*scale,
        0,0,(width-trim-dx-3)*zoom*(labels?1.18:1),(end-start-3)*zoom);
      ctx.restore();
    }
    return canvas;
  }
  return [column(false),column(true)];
}

async function readNativeTable(image,table){
  const [numbers,labels]=nativeStrips(image,table);
  // Fixed text anchors help Tesseract keep decimal points and separate rows.
  // Only the digits between anchors come from the photographed cells.
  const sheet=document.createElement('canvas');
  sheet.width=770;
  sheet.height=labels.height;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,sheet.width,sheet.height);
  ctx.drawImage(numbers,160,0);
  ctx.fillStyle='black';
  ctx.font='bold 36px Arial';
  for(let i=1;i<table.edges.length-1;i++){
    ctx.fillText('Value',35,i*76+43);
    ctx.fillText('units',350,i*76+43);
  }
  const raw=(await timed(worker.recognize(sheet))).data.text;
  const rows=raw.trim().split(/\n+/);
  const header=rows.slice(0,-table.count).join(' ');
  if(!/\b100\s*[g9]/i.test(header) && !/^100$/.test(header))return;
  const cells=rows.slice(-table.count).map(row=>{
    const matches=row.match(/\d+(?:[.,]\d+)?/g);
    return matches?.length===1?matches[0]:'?';
  });
  stage.textContent='Matching nutrients to values…';
  const titles=(await timed(worker.recognize(labels))).data.text;
  const values=pairRows([header,...cells].join('\n'),titles,table.count);
  if(!values || missingFields({values}).length)return;
  return {values,gramsUnclear:header==='100',ingredients:'',tableTop:table.top,duplicate:(titles.match(/\bsat[uv]/gi)||[]).length>1};
}





// WebView routes local assets through the page, but worker imports can bypass it.
async function createOfflineWorker(base){
  const [core,script,language]=await Promise.all(
    ['tesseract-core-lstm.wasm.js','worker.min.js','eng.traineddata.gz'].map(async name=>{
      const response=await fetch(base+name);
      if(!response.ok)throw new Error('Missing OCR file: '+name);
      return response.arrayBuffer();
    })
  );

  // The worker cannot fetch WebView assets directly. Resolve its one
  // language request from the bytes already loaded by the page.
  const bootstrap=`
    const localFetch=self.fetch.bind(self);
    self.fetch=(url,init)=>String(url).endsWith('/eng.traineddata.gz')
      ? Promise.resolve(new Response(Uint8Array.from(atob('${await encodeLanguage(language)}'),c=>c.charCodeAt(0))))
      : localFetch(url,init);
  `;
  const source=new Blob([core,'\n;\n',bootstrap,script],{type:'application/javascript'});
  const path=URL.createObjectURL(source);
  try{
    return await Tesseract.createWorker('eng',1,{
      workerPath:path,workerBlobURL:false,langPath:base.slice(0,-1),cacheMethod:'none',
      logger:event=>{if(event.status==='recognizing text')scanProgress.value=event.progress}
    });
  }finally{URL.revokeObjectURL(path)}
}
function encodeLanguage(bytes){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(new Blob([bytes]));
  });
}





async function scanIngredients(file){
  const url=URL.createObjectURL(file);
  show('Loading');
  loadingImage.src=url;
  scanProgress.removeAttribute('value');
  stage.textContent='Reading ingredient names…';
  try{
    const photo=new Image();
    photo.src=url;
    await photo.decode();
    worker ||= await timed(createOfflineWorker(new URL('.',location.href).href));
    await timed(worker.setParameters({tessedit_pageseg_mode:'6'}),5000);
    const image=renderPhoto(photo,{x:0,y:0,w:photo.width,h:photo.height});
    const {data}=await timed(worker.recognize(image));
    const found=model.extract(data.text).ingredients;
    if(!found)throw Error('No list');
    ingredients.value=found;
    current.ingredients=found;
    renderIngredients(current);
    closeUp.hidden=true;
  }catch{
    list.textContent='Include the Ingredients heading and the full list in one close-up.';
  }finally{
    URL.revokeObjectURL(url);
    show('Result');
    list.scrollIntoView({block:'center'});
  }
}
