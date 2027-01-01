// Full report for a scored label. Everything is worked out from the numbers, so it works for any scanned pack.
const foodReport=(()=>{
  // Points: UK FSA/Ofcom nutrient profiling model. Levels: UK front-of-pack guide per 100 g, half for sugar and fat in drinks.
  // Daily amounts: adult reference used on Indian labels (2000 kcal diet).
  const RULES={
    calories:{name:'Energy',unit:'kcal',day:2000,points:[335,670,1005,1340,1675,2010,2345,2680,3015,3350].map(k=>k/4.184)},
    total_sugars_g:{name:'Sugar',unit:'g',day:50,low:5,high:22.5,drink:.5,points:[4.5,9,13.5,18,22.5,27,31,36,40,45]},
    saturated_fat_g:{name:'Saturated fat',unit:'g',day:22,low:1.5,high:5,drink:.5,points:[1,2,3,4,5,6,7,8,9,10]},
    sodium_mg:{name:'Sodium (salt)',unit:'mg',day:2000,low:120,high:600,drink:.5,points:[90,180,270,360,450,540,630,720,810,900]}
  };
  const num=n=>String(n>=100?Math.round(n):Math.round(n*10)/10);
  const join=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
  // Nutrinova score: start at 10 and judge ONE SERVING against an adult's daily amounts.
  // Every 10% of a daily limit costs 1 point. Each nutrient that is high per 100 g costs another 0.5.
  // Every 10% of the daily protein (60 g) or fibre (30 g) earns 1 point back, up to 2 in total.
  function rate(item){
    const v=item.values||{},known=Number(item.portion?.grams)||0,grams=known||(item.drink?200:30),parts=[];
    const label={calories:'Calories',total_sugars_g:'Sugar',saturated_fat_g:'Saturated fat',sodium_mg:'Salt'};
    for(const [k,r] of Object.entries(RULES)){
      if(v[k]==null)continue;
      const added=k==='total_sugars_g'?parseFloat((item.more||[]).find(m=>/^added sugar/i.test(m[0]))?.[1]):NaN;
      const base=Number.isFinite(added)?added:Number(v[k]),high=r.high!=null&&Number(v[k])>r.high*(item.drink?r.drink:1);
      parts.push({key:k,name:label[k],change:-(base*grams/100/r.day*10+(high?.5:0))});
    }
    const bonus=Math.min(2,((Number(v.protein_g)||0)/60+(Number(v.fiber_g)||0)/30)*grams/100*10);
    parts.push({key:'bonus',name:'Protein and fibre',change:bonus});
    const exact=10+parts.reduce((n,p)=>n+p.change,0);
    return {rating:Math.max(0,Math.min(10,Math.round(exact))),exact,parts,grams,assumed:!known};
  }
  function verdict(r,high){
    if(r>6&&high)return {title:'Okay, but only one serving',short:'The score drops quickly if you eat more',tone:'mid'};
    if(r<=2)return {title:'Best avoided as a regular food',short:'Keep it for rare occasions',tone:'bad'};
    if(r<=4)return {title:'Limit how often you eat it',short:'An occasional food in a small portion',tone:'bad'};
    if(r<=6)return {title:'Fine now and then',short:'Watch the portion size',tone:'mid'};
    if(r<=8)return {title:'A reasonable choice',short:'Good in normal portions',tone:'good'};
    return {title:'A strong choice',short:'Suits everyday eating',tone:'good'};
  }
  function build(item){
    const v=item.values||{},unit=item.drink?'ml':'g',grams=Number(item.portion?.grams)||0;
    const factors=Object.entries(RULES).filter(([k])=>v[k]!=null).map(([key,r])=>{
      const value=Number(v[key]),scale=item.drink&&r.drink?r.drink:1,points=r.points.filter(p=>value>p).length;
      const level=r.low==null?(points>=6?'high':points>=3?'medium':'low'):value>r.high*scale?'high':value>r.low*scale?'medium':'low';
      const serve=grams?value*grams/100:null;
      // The daily amount for sugar covers added sugar only.
      const added=key==='total_sugars_g'?parseFloat((item.more||[]).find(m=>/^added sugar/i.test(m[0]))?.[1]):NaN;
      const base=key==='total_sugars_g'?added:value,day=Number.isFinite(base)?Math.round(base*(grams||100)/100/r.day*100):null;
      return {key,name:r.name,unit:r.unit,value,points,level,serve,day,added};
    });
    const score=rate(item),by=k=>factors.find(f=>f.key===k);
    const bad=factors.filter(f=>f.level==='high').sort((a,b)=>b.points-a.points),mark=verdict(item.rating,bad.some(f=>f.key!=='calories'));
    const some=factors.filter(f=>f.level==='medium').sort((a,b)=>b.points-a.points);
    const amount=f=>num(f.value)+' '+f.unit,where='per 100 '+unit;
    const serving=f=>f.serve==null?'':' One '+(item.portion.name||'serving')+' ('+num(grams)+' '+unit+') gives '+num(f.serve)+' '+f.unit+(f.day==null?'.':f.key==='total_sugars_g'?', including '+num(f.added*grams/100)+' g of added sugar ('+f.day+'% of an adult’s daily amount).':', about '+f.day+'% of an adult’s daily amount.');
    const why={
      sodium_mg:f=>({title:'Too much salt',text:amount(f)+' of sodium '+where+' is about '+num(f.value*2.5/1000)+' g of salt.'+serving(f),effect:'Eating too much salt regularly can raise blood pressure, which puts more strain on the heart and kidneys.'}),
      saturated_fat_g:f=>({title:'High in saturated fat',text:amount(f)+' '+where+'. The “high” mark starts at '+(item.drink?2.5:5)+' g.'+serving(f),effect:'A diet high in saturated fat can raise LDL (“bad”) cholesterol, which is linked to heart disease.'}),
      total_sugars_g:f=>({title:'High in sugar',text:amount(f)+' '+where+' is about '+num(f.value/4)+' teaspoons.'+serving(f),effect:'Too much sugar adds calories without keeping you full, and is linked to weight gain and tooth decay.'}),
      calories:f=>({title:'Packed with calories',text:amount(f)+' '+where+'.'+serving(f),effect:'It is easy to eat a lot of energy in a few bites, so a small extra portion adds up quickly.'})
    };
    const reasons=bad.concat(bad.length<2?some.filter(f=>f.points>=3):[]).slice(0,4).map(f=>{
      const r=why[f.key](f);
      if(f.level==='medium')r.title={sodium_mg:'A fair amount of salt',saturated_fat_g:'Some saturated fat',total_sugars_g:'A fair amount of sugar',calories:'Quite high in calories'}[f.key];
      return {...r,level:f.level,key:f.key};
    });
    const good=[];
    if(v.protein_g>=10)good.push(num(+v.protein_g)+' g of protein '+where+', which helps you stay full.');
    else if(v.protein_g>=5)good.push('Some protein: '+num(+v.protein_g)+' g '+where+'.');
    if(v.fiber_g>=6)good.push('High in fibre: '+num(+v.fiber_g)+' g '+where+', which supports digestion.');
    else if(v.fiber_g>=3)good.push('A source of fibre: '+num(+v.fiber_g)+' g '+where+'.');
    for(const f of factors)if(f.level==='low'&&f.key!=='calories')good.push('Low in '+f.name.toLowerCase().replace(' (salt)','')+': '+amount(f)+' '+where+'.');
    if(!good.length)good.push('The numbers on this label do not show a clear nutritional strength.');
    const names=f=>({calories:'calories',total_sugars_g:'sugar',saturated_fat_g:'saturated fat',sodium_mg:'salt'}[f.key]);
    const summary=[
      item.name+' scores '+item.rating+' out of 10 for one '+(item.portion?.name||'serving')+' of '+num(score.grams)+' '+unit+'.'+(score.assumed?' The pack size was not read, so this is a typical serving.':''),
      (lost=>{const top=lost.filter(p=>p.change<=-.5).slice(0,2).map(p=>p.name.toLowerCase());return top.length?'It lost the most points for '+join(top)+'.':'It lost very few points.';})(score.parts.filter(p=>p.change<0).sort((a,b)=>a.change-b.change))+(score.parts.at(-1).change>=.5?' Its protein and fibre earned '+score.parts.at(-1).change.toFixed(1)+' points back.':'')
    ];
    const strong=bad.filter(f=>f.key!=='calories');
    if(strong.length)summary.push((item.rating>6?'The serving is small enough to fit into a day, but the food itself is high in ':'The food itself is high in ')+join(strong.map(names))+' per 100 '+unit+'.');
    const sub=factors.filter(f=>f.serve!=null&&f.day!=null&&f.key!=='calories').sort((a,b)=>b.day-a.day)[0],cal=by('calories');
    if(sub&&cal)summary.push('One '+(item.portion.name||'serving')+' of '+num(grams)+' '+unit+' has '+num(cal.serve)+' kcal and '+sub.day+'% of the daily amount of '+(sub.key==='total_sugars_g'?'added sugar':names(sub))+'.'+(grams<=20&&sub.day<20?' The portion is small, so how much you use matters more than the score alone.':''));
    summary.push(item.rating<=4?'Bottom line: one portion now and then is fine, but it should not be an everyday food.':item.rating<=6?'Bottom line: enjoy it occasionally and keep to one portion.':strong.length?'Bottom line: one serving is fine as part of a balanced day. Two or three servings would bring the score down fast.':'Bottom line: it can fit a balanced diet in normal portions.');
    const care=[];
    if(by('sodium_mg')?.level==='high')care.push('People with high blood pressure or kidney problems, because of the salt.');
    if(by('saturated_fat_g')?.level==='high')care.push('People managing cholesterol or heart health, because of the saturated fat.');
    if(by('total_sugars_g')?.level==='high')care.push('People with diabetes or anyone cutting down on sugar.');
    if(item.allergens)care.push('Anyone with an allergy. The pack says: '+item.allergens);
    const n=(item.name||'').toLowerCase(),tips=[];
    if(item.suggestion)tips.push(['Eat it smarter',item.suggestion]);
    const swap=/noodle|pasta/.test(n)?'Try vegetable poha, upma or plain sevai with your own light seasoning.':/chip|snack|namkeen|crisp/.test(n)?'Try plain roasted chana, makhana or unsalted peanuts.':/dessert|ice ?cream/.test(n)?'Try chilled fruit with plain curd, or a frozen banana blended smooth.':/biscuit|chocolate|cookie|wafer|cake/.test(n)?'Try a piece of fruit with a few nuts when you want something sweet.':/chutney|sauce|ketchup|pickle/.test(n)?'Try a fresh coriander, mint or peanut chutney at home, where you control the salt.':item.drink?'Try water with lemon, chaas or another unsweetened drink.':'';
    if(swap)tips.push(['Healthier swap',swap]);
    if(grams)tips.push(['Right portion','Stick to one '+(item.portion.name||'serving')+' ('+num(grams)+' '+unit+'). Serve it on a plate or in a bowl so you do not eat straight from the pack.']);
    const balance=by('sodium_mg')?.level==='high'?'Keep your other meals that day low in salt: skip pickle, papad and extra table salt.':by('total_sugars_g')?.level==='high'?'Skip other sweets and sugary drinks that day.':by('saturated_fat_g')?.level==='high'?'Choose dal, vegetables or grilled food over fried food in your next meal.':'Add vegetables and a protein such as dal or curd to make a balanced meal.';
    tips.push(['Balance the day',balance]);
    const often=item.rating<=2?'Rarely':item.rating<=4?'Once a week at most':item.rating<=6?'Once or twice a week':strong.length?'A few times a week, one serving at a time':'Often, in normal portions';
    return {score,mark,factors,reasons,good,summary,care,tips,often,limit:item.rating<=4};
  }
  const el=(tag,cls,...kids)=>{const e=document.createElement(tag);if(cls)e.className=cls;e.append(...kids);return e};
  const txt=(tag,cls,t)=>{const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=t;return e};
  function render(item,box){
    const r=build(item);box.replaceChildren();
    const section=(title,...kids)=>box.append(el('div','card',txt('h3','',title),...kids));
    box.append(el('div','verdict '+r.mark.tone,txt('b','',r.mark.title),txt('span','',r.mark.short)));
    section('Full summary',...r.summary.map(s=>txt('p','',s)));
    const signed=n=>(n<0?'− ':'+ ')+Math.abs(n).toFixed(1),line=(a,b,c)=>el('div','sum '+(c||''),txt('span','',a),txt('b','',b));
    section('How we got '+item.rating+' out of 10',line('Every food starts at','10'),...r.score.parts.map(p=>line(p.name,signed(p.change),p.change<0?'minus':'plus')),line('Rounded score',item.rating+' / 10','total'));
    section('What is inside',...r.factors.map(f=>{
      const bar=el('div','bar'),fill=el('i',f.level);fill.style.width=Math.max(4,r.score.grams?Math.min(100,(f.day??Math.round(f.value*r.score.grams/100/RULES[f.key].day*100))*2.5):0)+'%';bar.append(fill);
      return el('div','factor',el('div','row',txt('b','',f.name),txt('em',f.level,f.level.toUpperCase())),bar,
        txt('small','',num(f.value)+' '+f.unit+' per 100 '+(item.drink?'ml':'g')+(f.serve!=null&&f.day!=null?' · '+f.day+'% of daily '+(f.key==='total_sugars_g'?'added sugar':'amount')+' per serving':'')));
    }));
    if(r.reasons.length)section(r.limit?'Why you should not eat this often':'What to watch',...r.reasons.map((x,i)=>el('div','reason',txt('b','',(i+1)+'. '+x.title),txt('p','',x.text),txt('p','effect',x.effect))));
    section('Good points',...r.good.map(s=>txt('p','tick',s)));
    if(r.care.length)section('Who should be extra careful',...r.care.map(s=>txt('p','care',s)));
    section('How often? Our guide',txt('p','often',r.often));
    box.append(el('div','card smart',txt('h3','','Smart suggestions'),...r.tips.map(([a,b])=>el('div','tip',txt('b','',a),txt('p','',b)))));
  }
  // A label with missing rows gets an explanation instead of an invented score.
  function partial(data,box){
    box.replaceChildren();
    for(const [title,lines] of data.sections||[])box.append(el('div','card',txt('h3','',title),...lines.map(s=>txt('p','',s))));
    box.append(el('div','card smart',txt('h3','','Smart suggestions'),...(data.tips||[data.tip]).map(s=>el('div','tip',txt('p','',s)))));
  }
  return {build,render,partial,verdict,rate};
})();
if(typeof module!=='undefined')module.exports=foodReport;
