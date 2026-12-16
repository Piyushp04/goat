function servingTable(text){
  if(!/nutrition\s+facts/i.test(text)||/per\s*100\s*(g|ml)/i.test(text))return;
  const header=text.match(/serving\s+size\s*:?\s*([^\n]+)/i)?.[1]||'';
  const oz=Number(header.match(/(\d+(?:\.\d+)?)\s*oz/i)?.[1]);
  const grams=Number(header.match(/(\d+(?:\.\d+)?)\s*g\b/i)?.[1]||
    header.match(/\((\d+)\s*\//)?.[1]);
  if(!grams||grams>2000||(oz&&Math.abs(oz*28.3495-grams)>1.5))return;
  if(!oz&&!/\d\s*g\b/i.test(header))return;
  function amount(pattern){
    const raw=text.match(pattern)?.[1];
    return raw==null?NaN:Number(raw.replace(/^[iIl]/,'1').replace(',','.'));
  }
  const calories=amount(/^calor[iIl]es\s*:?\s*([iIl\d][\d.]*)/im);
  const sodium_mg=amount(/^sodium\s*:?\s*([\d.,]+)\s*[mn]g\b/im);
  const protein_g=amount(/^protein\s*:?\s*([\d.,]+?)\s*[g9]\b/im);
  const total_sugars_g=amount(/^(?:total\s*)?sugars?\s*:?\s*(?:less than|<)?\s*([\d.,]+?)\s*[g9]\b/im);
  const sugarUpper=/^(?:total\s*)?sugars?\s*:?\s*(?:less than|<)/im.test(text);
  const fat=amount(/^total fat\s*([\d.,]+)\s*g/im);
  let saturated_fat_g=amount(/^saturated fat\s*([\d.,]+)\s*g/im);
  const dv=amount(/^saturated fat\s*[\d.,]+\s*g\s*(\d+)%/im);
  let corrected=false;
  // US saturated fat DV is 20 g. Only restore a lost decimal when
  // total fat rules out the raw value and the printed percentage agrees.
  if(saturated_fat_g>fat){
    if(!oz||!Number.isInteger(saturated_fat_g)||Math.round(saturated_fat_g/10*5)!==dv)return;
    saturated_fat_g/=10;
    corrected=true;
  }
  if(saturated_fat_g>fat||protein_g+total_sugars_g+(fat||0)>grams+1)return;
  const values={};
  for(const [key,value] of Object.entries({calories,protein_g,total_sugars_g,saturated_fat_g,sodium_mg,
    fiber_g:amount(/^dietary fib[er]{2}\s*([\d.,]+)\s*g/im)})){
    if(key==='fiber_g'&&!Number.isFinite(value))continue;
    const n=value*100/grams;
    if(!Number.isFinite(n)||n<0||n>(key==='calories'?900:key==='sodium_mg'?100000:100))return;
    values[key]=(key==='total_sugars_g'&&sugarUpper?Math.ceil(n*100):Math.round(n*100))/100;
  }
  return {values,grams,sugarUpper,corrected,ingredients:''};
}
