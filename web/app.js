function beginScan(){
  globalThis.scanStarted=Date.now();
  show('Loading');
  stage.textContent='Preparing your photo…';
  scanProgress.removeAttribute('value');
  loadingImage.src=photoUrl;
}

const names={calories:'Energy (kcal)',protein_g:'Protein (g)',total_sugars_g:'Total sugars (g)',saturated_fat_g:'Saturated fat (g)',sodium_mg:'Sodium (mg)',fiber_g:'Fibre (g, optional)'};
let items=[];
try{items=JSON.parse(localStorage.getItem('foods')||'[]');for(const item of items)if(item.values)item.rating=foodReport.rate(item).rating}catch(e){console.warn(e)}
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
  product.value=data.name||'';
  window.isDrink=Boolean(data.drink);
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
        let best=await readTogether(canvas,async()=>window.NativeReader?nativeScan(canvas):null);
    const failures=best?.failures||[];
    if(!best || (!best.uncertain && missingFields(best).length)){
    worker ||= await timed(createOfflineWorker(base));
    stage.textContent='Locating the columns…';
    const partial=best;
    best=null;
    if(sourceImage.height>900){
      best=await readRuledTable(sourceImage).catch(()=>undefined);
    }
    if(!best && sourceImage.width>sourceImage.height){
      // Try the compact text pass before processing large landscape images.
      await timed(worker.setParameters({tessedit_pageseg_mode:'6'}),5000);
      const {data}=await timed(worker.recognize(canvas));
      const quick=model.extract(data.text);
      if(!missingFields(quick).length && quick.grams && !/100\s*ml/i.test(data.text))best=quick;
    }
    if(!best)best=await readGrid(sourceImage).catch(()=>undefined);
    for(const mode of best && !missingFields(best).length?[]:['6','3']){
      if(mode==='3'){
        stage.textContent='Improving contrast and checking the columns…';
        enhance(canvas);
      }
      await timed(worker.setParameters({tessedit_pageseg_mode:mode}),5000);
      
      const {data}=await timed(worker.recognize(canvas));
      const parsed=model.extract(data.text);
      if(best && parsed.ingredients)best.ingredients=parsed.ingredients;
      if(!best || (!best.drink && missingFields(parsed).length<missingFields(best).length)){
        parsed.ingredients ||= best?.ingredients||'';
        best=parsed;
      }
      if(!missingFields(best).length)break;
    }
    if(partial && missingFields(partial).length<missingFields(best).length)best=partial;
    }
    const gaps=missingFields(best);
    if(!gaps.length){
      review(best,photoUrl);
      product.value=best.name||'';
      facts.requestSubmit();
      if(best.provider){
        current.warning=best.provider+' · Check against the pack. '+(best.note||'');
        caution.textContent=current.warning;
      }
      if(best.duplicate || best.gramsUnclear){
        current.warning=[best.gramsUnclear?'Assumed 100 g. Verify the unit on the pack.':'',best.duplicate?'Two saturated fat rows detected. Score uses the first. Check the oil type on the pack.':''].join(' ').trim();
        caution.textContent=current.warning;
      }
      if(best.backupNotice){current.warning=best.backupNotice+" · "+(current.warning||"Offline result.");caution.textContent=current.warning;}
      if(best.sugarUpper||best.corrected){
        current.sugarUpper=best.sugarUpper;
        healthyTip.textContent=quickLabels.tip(current);
        current.warning=[current.warning,best.corrected?'Saturated fat decimal restored using % Daily Value. Check the pack.':'',best.sugarUpper?'Sugar is an upper limit. The score uses that limit.':''].filter(Boolean).join(' ');
        caution.textContent=current.warning;
        const amount=readings.querySelector('[data-field="total_sugars_g"]');
        if(amount&&best.sugarUpper)amount.textContent='< '+current.values.total_sugars_g;
      }
      if(best.grams){
        current.grams=best.grams;
        current.portion={grams:best.grams,name:'serving'};
        result(current,false);
        basis.textContent='Per 100 g · converted from '+best.grams+' g';
      }
      if(worker && !best.ingredients && current && !Result.hidden){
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
      missing.textContent=gaps.length===requiredFields.length?'Couldn’t read the serving size or nutrition table.':'Still needed: '+gaps.map(k=>names[k]).join(', ');
      if(failures.length)missing.textContent=failures.join(' / ')+' · '+missing.textContent;
      if(best.uncertain)missing.textContent+=' Take a closer photo with the serving size and all nutrition rows.';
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
    statusText.textContent=readers.Gemini?'Gemini enabled · Photos sent to Google.':'Ready for another label.';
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
function showQuickLabel(data,source='Matched with Nutrinova Smart Product Database'){
  if(!data.partial){
    review(data,photoUrl);
    facts.requestSubmit();
    Object.assign(current,{suggestion:data.demo.tip,warning:data.note,origin:source,portion:data.portion,more:data.more,allergens:data.allergens,ingredientNote:data.ingredientNote});
    result(current,false);
    return;
  }
  partialSource.textContent=source;
  partialName.textContent=data.name;
  partialPreview.src=photoUrl;
  partialWarning.textContent=data.note;
  partialTip.textContent=data.tip;
  foodReport.partial(data,partialReport);
  partialValues.replaceChildren();
  for(const [key,value] of Object.entries(data.values)){
    const row=document.createElement('p'),amount=document.createElement('strong');
    amount.textContent=value;
    row.append(names[key].replace(', optional',''),amount);
    partialValues.append(row);
  }
  confirmBasis.onclick=()=>review(data,photoUrl);
  show('SavedPartial');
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
    const known=await quickLabels.match(file);
    if(known){
      showQuickLabel(known);
      return;
    }
    try{
      const id=visualMatch.identify(image,photoRefs);
      const matched=quickLabels.entries.find(d=>d.id===id);
      if(matched){
        showQuickLabel(matched,'Matched with Nutrinova Smart Product Database · Check that the name fits your pack');
        return;
      }
    }catch(error){console.warn('Visual match unavailable',error)}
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
  result({...model.score(values,window.isDrink),drink:window.isDrink,values,name:product.value.trim()||'Scanned food',ingredients:ingredients.value},false);
};
function result(item,saved){
  current=item;
  item.rating=foodReport.rate(item).rating;
  caution.textContent=item.warning||'';
  matchNote.textContent=item.origin||'';
  foodReport.render(item,report);
  healthyTip.textContent=item.suggestion||quickLabels.tip(item);
  basis.textContent=item.grams?'Per 100 g · converted from '+item.grams+' g':item.drink?'Per 100 ml':'Per 100 g';
  readings.replaceChildren();
  for(const [key,value] of Object.entries(item.values||{})){
    const row=document.createElement('div');
    const amount=document.createElement('strong');
    amount.dataset.field=key;amount.textContent=(item.sugarUpper&&key==='total_sugars_g'?'< ':'')+value;
    row.append(names[key].replace(', optional',''),amount);
    readings.append(row);
  }
  for(const [name,value] of item.more||[]){
    const row=document.createElement('div'),amount=document.createElement('strong');
    amount.textContent=value;
    row.append(name,amount);
    readings.append(row);
  }
  titleText.textContent=item.name;
  rating.textContent=item.rating+'/10';
  reason.textContent='The Nutrinova score judges one serving. It starts at 10. Every 10% of an adult’s daily calories, sugar, saturated fat or sodium costs 1 point. Each nutrient in the UK “high” range per 100 '+(item.drink?'ml':'g')+' costs another 0.5. Protein and fibre earn up to 2 points back. If the serving size is not known, we use a typical '+(item.drink?'200 ml':'30 g')+'.';
  renderIngredients(item);
  save.hidden=edit.hidden=saved;
  closeUp.hidden=saved||Boolean(item.ingredients);
  show('Result');
}
function renderIngredients(item){
  list.replaceChildren();
  if(item.ingredientNote){const p=document.createElement('p');p.textContent=item.ingredientNote;list.append(p);}
  else if(!item.ingredients)list.textContent='Ingredient list unclear. Try a closer photo including the ingredients.';
  for(const entry of (item.ingredients||'').split(',').filter(Boolean)){
    const detail=document.createElement('details');
    const label=document.createElement('summary');
    label.textContent=entry.trim();
    const note=/hydrogenated/i.test(entry)?'A processed fat. Check the saturated and trans fat rows above.':
      /preservative|benzoate/i.test(entry)?'Keeps the food from spoiling.':
      /colou?r/i.test(entry)?'Added only for appearance.':
      /^\s*sugar/i.test(entry)?'Adds sweetness and calories. Counted in the sugar row above.':
      /emulsifier|lecithin|polysorbate/i.test(entry)?'Keeps fat and water mixed.':
      /raising agent/i.test(entry)?'Helps dough rise.':
      /refined wheat flour|maida/i.test(entry)?'Refined grain with less fibre than whole wheat.':
      /maltodextrin/i.test(entry)?'A starch-derived carbohydrate used for texture or bulk.':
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
// WebView routes local assets through the page, but worker imports can bypass it.
async function createOfflineWorker(base){
  const [core,script,language]=await Promise.all(
    ['tesseract-core-lstm.wasm.js','worker.min.js',window.NativeReader?'eng.traineddata':'eng.traineddata.gz'].map(async name=>{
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





