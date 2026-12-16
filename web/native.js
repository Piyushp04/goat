const jobs=new Map();
let sequence=0;
function acceptWords(id,words){
  jobs.get(id)?.(words);
}
async function recognizeLocal(canvas){
  const id=++sequence;
  let timer;
  try{
    return await new Promise((resolve,reject)=>{
      jobs.set(id,resolve);
      timer=setTimeout(()=>reject(Error('Reader timeout')),12000);
      NativeReader.read(id,canvas.toDataURL('image/jpeg',.96).split(',')[1]);
    });
  }finally{
    clearTimeout(timer);
    jobs.delete(id);
  }
}
function parseLocal(words){
  const rows=[];
  const cells=words.map(([text,x,y,r,b])=>({text,x,y:(y+b)/2,h:b-y,r})).sort((a,b)=>a.y-b.y);
  for(const cell of cells){
    const row=rows.find(row=>Math.abs(row.y-cell.y)<.56*Math.max(row.h,cell.h));
    if(row)row.cells.push(cell);
    else rows.push({y:cell.y,h:cell.h,cells:[cell]});
  }
  const lines=rows.map(row=>row.cells.sort((a,b)=>a.x-b.x).map(c=>c.text).join(' '));
  const cleaned=lines.map(line=>line
    .replace(/^\W*energ[^\d\s(]*/i,'Energy')
    .replace(/^\W*prote[a-z]*/i,'Protein')
    .replace(/^\W*total\s*[s5]?ugar/i,'Total sugar')
    .replace(/^\W*s[aoue]turated/i,'Saturated')
    .replace(/^\W*sod[li1]u[mn]/i,'Sodium')
    .replace(/\([o09]\)/gi,'(g)'));
  const text=cleaned.join('\n');
  const data=servingTable(text)||model.extract(text);
  data.duplicate=lines.filter(s=>/\bsaturated\s*fat/i.test(s)).length>1;
  return data;
}

// Salvage explicitly unit-labelled rows even when the grid spoils the heading.
// Restrict to a single mass column followed by a percentage column.
function recoverRows(words){
  const sorted=words.slice().sort((a,b)=>a[2]-b[2]);
  const header=sorted.find(w=>/100/.test(w[0]));
  if(!header)return;
  const height=header[4]-header[2];
  const line=w=>sorted.filter(p=>Math.abs(p[2]+p[4]-w[2]-w[4])<height*1.45)
    .sort((a,b)=>a[1]-b[1]).map(p=>p[0]).join(' ');
  if(!/per\s*100/i.test(line(header))||!/rda/i.test(line(header))||/100\s*ml/i.test(line(header)))return;
  const rows=sorted.filter(w=>w[2]>header[2]+height*.5&&w[1]<header[1]-height).map(line);
  const values={};
  const energy=rows.find(r=>/^ene\w*\s/i.test(r))?.match(/\b([S5]?\d{2,3})\s*kcal/i);
  if(energy)values.calories=+energy[1].replace(/^S/i,'5');
  const sodium=rows.find(r=>/^sodium/i.test(r))?.match(/(\d+(?:[.,]\d+)?)\s*mg/i);
  if(sodium)values.sodium_mg=+sodium[1].replace(',','.');
  const fat=rows.find(r=>/^saturated\s*fat/i.test(r))?.match(/(\d+[.,]\d+)\s*[ge]/i);
  if(fat)values.saturated_fat_g=+fat[1].replace(',','.');
  if(!energy||!sodium||values.calories>900||values.sodium_mg>100000||values.saturated_fat_g>100)return;
  return {values,ingredients:'',uncertain:true};
}

async function nativeScan(canvas){
  stage.textContent='Reading the label on your phone…';
  if(canvas.height>900 && findGrid(canvas))return null;
  const words=await recognizeLocal(canvas);
  const result=parseLocal(words);
  if(!missingFields(result).length)return result;
  const recovered=recoverRows(words);
  if(recovered && missingFields(recovered).length<missingFields(result).length)return recovered;
  const enhanced=renderPhoto(canvas,{x:0,y:0,w:canvas.width,h:canvas.height},1600);
  enhance(enhanced);
  const next=parseLocal(await recognizeLocal(enhanced));
  return missingFields(next).length<missingFields(result).length?next:result;
}


