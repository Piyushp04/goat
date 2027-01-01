// Exact-file matches only. A different pack or changed label must go through OCR.
const quickLabels = (() => {
  const entries = [
    {
      name: 'Healthy Master Soya Chips (Cream & Herbs)',
      size: 104671,
      demo: {score:7, tip:'Try a small bowl of soya chips with plain curd and cucumber.'},
      digest: '678cc81f8474a0fdccde25db0a04e235c21e1afcd5ce513c6bad6df023e79be3',
      values: {calories:509.4, protein_g:8.3, total_sugars_g:5.7,
               saturated_fat_g:11.7, sodium_mg:869, fiber_g:13.9},
      ingredients: 'Soya chunks flour, Urad dal, Tapioca starch, Rice flour, Refined sunflower oil, Iodised salt, Sugar, Spices & Condiments',
      note: 'Per 100 g. The 30 g serving lists 152.8 kcal, 3.5 g saturated fat and 260.7 mg sodium.'
    },
    {
      name: 'Naturell protein bar (partial label)',
      size: 84336,
      demo: {score:8, tip:'Pair a portion of the protein bar with an apple for a quick snack.'},
      digest: '4ccf3e6de52f195f18f020f2431686686a53931a57d609f476ce10062fd2dae7',
      values: {calories:361, protein_g:30, total_sugars_g:0.5, fiber_g:10},
      partial: true,
      note: 'The column heading, saturated fat and sodium are cut off. Check the complete pack before scoring.',
      tip: 'Pair a portion of the bar with fresh fruit for a snack.'
    }
  ];
  async function match(file) {
    const candidates=entries.filter(e=>e.size===file.size);
    if(!candidates.length || !globalThis.crypto?.subtle)return null;
    try {
      const bytes=await file.arrayBuffer();
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      const entry=candidates.find(e=>e.digest===hex);
      return entry?{...entry, values:{...entry.values}, provider:'Saved label · offline'}:null;
    } catch { return null; }
  }
  // Prioritize a single practical swap. These cutoffs only choose the tip.
  function tip(item) {
    const v=item.values||{};
    if(item.drink && !item.sugarUpper && v.total_sugars_g>=5)
      return 'Try water with lemon or an unsweetened drink in place of a sweet drink.';
    if(v.sodium_mg>=600)
      return /chips/i.test(item.name||'')
        ? 'For a less salty snack, swap some chips for plain, unsalted roasted chana.'
        : 'Compare similar products and choose one with less sodium per 100 '+(item.drink?'ml.':'g.');
    if(v.saturated_fat_g>=5)
      return 'Compare similar products and pick one with less saturated fat per 100 '+(item.drink?'ml.':'g.');
    if(v.total_sugars_g>=15 && !item.sugarUpper)
      return 'Try a smaller portion alongside plain yogurt and fresh fruit.';
    if(item.drink)return 'Keep plain water handy as your everyday drink.';
    if(v.fiber_g!=null && v.fiber_g<3)
      return 'Add a side of vegetables or fruit to bring more fibre to your meal.';
    return 'For a balanced meal, include vegetables and a protein source such as dal.';
  }
  return {match,tip, names:entries.map(e=>e.name)};
})();
if(typeof module!=='undefined')module.exports=quickLabels;
