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
async function readRuledTable(image){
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
