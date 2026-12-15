// General label reader: uses OCR word positions, not fixed table geometry.
const Layout=(()=>{
  const KEYS={calories:/energy|calorie/i,protein_g:/protein/i,total_sugars_g:/^(total)?sugars?/i,
    saturated_fat_g:/^saturate|^sat\.?$/i,sodium_mg:/sodium/i,fiber_g:/fib(re|er)/i};
  const mid=b=>[(b.x0+b.x1)/2,(b.y0+b.y1)/2];
  function parse(lines){
    const words=lines.flatMap(l=>{
      const b=l.baseline,slope=b&&b.x1>b.x0?(b.y1-b.y0)/(b.x1-b.x0):0;
      return l.words.map(w=>({t:w.text.trim(),b:w.bbox,slope,c:w.confidence}));
    });
    let head,unit;
    words.forEach(w=>{
      const next=words.find(n=>n!==w&&Math.abs(mid(n.b)[1]-mid(w.b)[1])<(w.b.y1-w.b.y0)&&n.b.x0>=w.b.x1-2&&n.b.x0-w.b.x1<(w.b.y1-w.b.y0)*2);
      const m=(w.t+(next?' '+next.t:'')).match(/^\W*100\s?(g|gm|ml)\b/i);
      if(m&&!head){head=w;unit=m[1].toLowerCase()==='ml'?'ml':'g';}
    });
    if(!head)return {values:{}};
    const hx=mid(head.b)[0],width=Math.max(...words.map(w=>w.b.x1));
    const values={};
    const decimals=words.some(w=>w.b.y0>head.b.y1&&/^\d+[.,]\d+$/.test(w.t)&&Math.abs(mid(w.b)[0]-hx)<width*.11);
    const duplicate=words.filter(w=>/saturate/i.test(w.t)).length>1;
    for(const [key,re] of Object.entries(KEYS)){
      const label=words.find(w=>w.b.y0>head.b.y0&&re.test(w.t.replace(/^\W+|[():]+.*$/g,''))&&
        !words.some(o=>/added/i.test(o.t)&&o.b.x0<w.b.x0&&Math.abs(mid(o.b)[1]-mid(w.b)[1])<(w.b.y1-w.b.y0)*.6));
      if(!label)continue;
      const [lx,ly]=mid(label.b),h=label.b.y1-label.b.y0;
      const row=words.filter(w=>{const [x,y]=mid(w.b);return x>lx&&Math.abs(y-ly-label.slope*(x-lx))<h*.7;});
      const cell=row.filter(w=>/^<?\d+([.,]\d+)?(k?cal|k?j|m?g)?$/i.test(w.t)&&Math.abs(mid(w.b)[0]-hx)<width*.11)
        .sort((a,b)=>Math.abs(mid(a.b)[0]-hx)-Math.abs(mid(b.b)[0]-hx))[0];
      if(!cell||cell.t[0]==='<'||cell.c<55)continue;
      if(/^(protein|total_sugars|saturated)/.test(key)&&decimals&&cell.t!=='0'&&!/[.,]/.test(cell.t))continue;
      let v=parseFloat(cell.t.replace(',','.'));
      const text=row.map(w=>w.t).concat(label.t).join(' ');
      if(key==='calories'&&/kj/i.test(text)&&!/kcal/i.test(text))v=Math.round(v/4.184);
      if(key==='sodium_mg'&&!/mg/i.test(text)){if(/\(g\)|\dg\b/i.test(text))v*=1000;else continue;}
      if(v<=(key==='calories'?900:key==='sodium_mg'?100000:100))values[key]=String(v);
    }
    return {values,unit,duplicate};
  }
  // Keep only what the passes agree on; a conflicting number is left blank.
  function merge(a,b){
    if(a.unit && b.unit && a.unit!==b.unit)return {values:{}};
    const values={};
    for(const k of new Set([...Object.keys(a.values),...Object.keys(b.values)])){
      const x=a.values[k],y=b.values[k];
      if(x==null||y==null||x===y)values[k]=x??y;
    }
    return {values,unit:a.unit||b.unit,duplicate:a.duplicate||b.duplicate};
  }
  function removeLines(dark,W,H,min=90){
    const out=dark.slice();
    for(const vertical of [false,true]){
      const N=vertical?H:W,M=vertical?W:H;
      for(const slope of [-.05,-.025,0,.025,.05])for(let j=-60;j<M+60;j++)for(let i=0,run=[];i<=N;i++){
        const o=j+Math.round(i*slope),k=i<N&&o>=0&&o<M?(vertical?i*W+o:o*W+i):-1;
        if(k>=0&&dark[k])run.push(k);
        else{if(run.length>=min)for(const q of run){out[q]=0;const d=vertical?1:W;out[q-d]=0;out[q+d]=0;}run=[];}
      }
    }
    return out;
  }
  return {parse,merge,removeLines};
})();
if(typeof module!=='undefined')module.exports=Layout;

if(typeof document!=='undefined'){
  // Local-mean threshold copes with shadows and light-on-dark printing.
  function prepare(image,threshold){
    const s=Math.min(3,(threshold?1800:1300)/Math.max(image.width,image.height));
    const c=document.createElement('canvas');
    const W=c.width=Math.round(image.width*s),H=c.height=Math.round(image.height*s);
    const x=c.getContext('2d',{willReadFrequently:true});
    x.filter='grayscale(1)';x.drawImage(image,0,0,W,H);
    if(!threshold)return c;
    const d=x.getImageData(0,0,W,H),p=d.data,I=new Float64Array((W+1)*(H+1)),r=24,dark=new Uint8Array(W*H);
    for(let j=0;j<H;j++)for(let i=0,sum=0;i<W;i++){sum+=p[(j*W+i)*4];I[(j+1)*(W+1)+i+1]=I[j*(W+1)+i+1]+sum;}
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const a=Math.max(0,i-r),b=Math.min(W,i+r),t=Math.max(0,j-r),u=Math.min(H,j+r),k=(j*W+i)*4;
      const mean=(I[u*(W+1)+b]-I[t*(W+1)+b]-I[u*(W+1)+a]+I[t*(W+1)+a])/((b-a)*(u-t));
      const ink=mean<110?p[k]>mean+18:p[k]<mean-18;
      dark[j*W+i]=ink?1:0;
    }
    Layout.removeLines(dark,W,H).forEach((ink,n)=>{p[n*4]=p[n*4+1]=p[n*4+2]=ink?0:255;});
    x.putImageData(d,0,0);return c;
  }
  readGrid=async function(image){
    window.isDrink=false;
    await timed(worker.setParameters({tessedit_pageseg_mode:'6'}),5000);
    let text='',title;
    async function read(source){
      let found;
      for(const threshold of [false,true]){
        stage.textContent=threshold?'Cross-checking the numbers…':'Reading the nutrition table…';
        const picture=prepare(source,threshold);
        const {data}=await timed(worker.recognize(picture,{},{text:true,blocks:true}));
        const lines=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(q=>q.lines));
        const line=lines.find(l=>/nutrition/i.test(l.text));
        if(line&&!title){const k=source.width/picture.width;title={x0:line.bbox.x0*k,x1:line.bbox.x1*k,y0:line.bbox.y0*k};}
        const parsed=Layout.parse(lines);
        found=found?Layout.merge(found,parsed):parsed;
        const simple=model.extract(data.text);
        text=text||simple.ingredients;
        // Single-column gram labels can be read without a second image pass.
        if(!threshold && !missingFields(simple).length && !parsed.duplicate &&
           !/100\s*ml|%\s*(rda|dv)/i.test(data.text) &&
           Object.entries(parsed.values).every(([key,v])=>simple.values[key]===v) &&
           (simple.grams || !missingFields(parsed).length)){
          return {...simple,unit:'g'};
        }
      }
      return found;
    }
    let found=await read(image);
    if(missingFields(found).length&&title){
      // zoom to the table under the "Nutrition" heading and read again
      const w=title.x1-title.x0,x=Math.max(0,title.x0-w*.2),y=Math.max(0,title.y0-w*.05);
      const crop=renderPhoto(image,{x,y,w:Math.min(image.width-x,w*1.6),h:Math.min(image.height-y,w*1.35)},2200);
      const again=await read(crop);
      if(Object.keys(again.values).length>Object.keys(found.values).length)found=again;
    }
    window.isDrink=found.unit==='ml';
    if(Object.keys(found.values).length<2)return;
    return {grams:found.grams,drink:found.unit==="ml",values:found.values,ingredients:text,duplicate:found.duplicate};
  };

  const CODES={'102':'Tartrazine, a colour','110':'Sunset yellow, a colour','150':'Caramel colour','202':'Potassium sorbate, a preservative','211':'Sodium benzoate, a preservative','322':'Lecithin, an emulsifier','330':'Citric acid, an acidity regulator','412':'Guar gum, a thickener','415':'Xanthan gum, a thickener','471':'Mono- and diglycerides, emulsifiers','500':'Sodium carbonates, raising agents','503':'Ammonium carbonates, raising agents','621':'Monosodium glutamate, a flavour enhancer','627':'Disodium guanylate, a flavour enhancer','631':'Disodium inosinate, a flavour enhancer'};
  const base=renderIngredients;
  renderIngredients=function(item){
    base(item);
    for(const d of list.querySelectorAll('details')){
      const codes=[...d.firstChild.textContent.matchAll(/(?:\b(?:INS|E)[\s-]?|\()(\d{3})(?!\d)/gi)].map(m=>CODES[m[1]]&&'INS '+m[1]+': '+CODES[m[1]]).filter(Boolean);
      if(codes.length)d.lastChild.textContent=codes.join('. ')+'.';
    }
    const found=Object.keys(model.allergens((item.ingredients||'').split(',')));
    if(found.length){
      const p=document.createElement('p');
      p.textContent='⚠ Allergens found in the text: '+found.join(', ')+'. Check the pack’s allergen statement.';
      list.prepend(p);
    }
  };
}
