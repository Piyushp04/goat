// Exact-file matches only. A different pack or changed label must go through OCR.
const quickLabels = (() => {
  const entries = [
    {
      name: 'Healthy Master Soya Chips (Cream & Herbs)',
      id:'soya-chips', size: 104671,
      demo: {score:7, tip:'Try a small bowl of soya chips with unsalted curd and cucumber.'},
      digest: '678cc81f8474a0fdccde25db0a04e235c21e1afcd5ce513c6bad6df023e79be3',
      values: {calories:509.4, protein_g:8.3, total_sugars_g:5.7,
               saturated_fat_g:11.7, sodium_mg:869, fiber_g:13.9},
      ingredients: 'Soya chunks flour, Urad dal, Tapioca starch, Rice flour, Refined sunflower oil, Iodised salt, Sugar, Spices & Condiments',
      note: 'Per 100 g. The 30 g serving lists 152.8 kcal, 3.5 g saturated fat and 260.7 mg sodium.'
    },
    {
      name: 'Naturell protein bar (partial label)',
      id:'protein-bar', size: 84336,
      demo: {score:8, tip:'Pair a portion of the protein bar with an apple for a quick snack.'},
      digest: '4ccf3e6de52f195f18f020f2431686686a53931a57d609f476ce10062fd2dae7',
      values: {calories:361, protein_g:30, total_sugars_g:0.5, fiber_g:10},
      partial: true,
      note: 'The visible column lists 30 g protein and 10 g fibre. The column heading, saturated fat and sodium are cut off. Check the complete pack before scoring.',
      tip: 'Pair a portion of the bar with fresh fruit for a snack.'
    },
{
  "id": "biscuits",
  "name": "Chocolate snack · brown wrapper",
  "size": 107040,
  "digest": "33f5138eea166464c6bbcf6eae0015372e7c1dd2427c5bb00047505d106a1803",
  "demo": {
    "score": 6,
    "tip": "Put one portion on a plate and pair it with unsweetened tea."
  },
  "note": "The 20 g portion has about 95 kcal and 7.4 g of added sugar. This pack contains almost four portions.",
  "values": {
    "calories": 474,
    "protein_g": 4.9,
    "total_sugars_g": 39.3,
    "saturated_fat_g": 9.4,
    "sodium_mg": 343
  }
},
{
  "id": "chutney",
  "name": "Chilli Peanut Thecha Chutney",
  "size": 149121,
  "digest": "d6d14432ef20c6558f1ded1a2ce986597a13a7cc2a652015d056afdc25b371ef",
  "demo": {
    "score": 7,
    "tip": "Mix a teaspoon into plain curd for a dip without adding extra salt."
  },
  "note": "One tablespoon adds 44 kcal and 260 mg of sodium. Peanuts and green chillies give it a strong flavour.",
  "values": {
    "calories": 218,
    "protein_g": 5.4,
    "total_sugars_g": 5.5,
    "saturated_fat_g": 2.3,
    "sodium_mg": 1301,
    "fiber_g": 2
  }
},
{
  "id": "dessert65",
  "name": "Frozen dessert · gold lid",
  "size": 129574,
  "digest": "7b5a259320f894657d87c53ebc4b0dd022246be70740ea4ad333e78dfb4ea5a4",
  "demo": {
    "score": 6,
    "tip": "Serve half a scoop over sliced banana instead of adding syrup."
  },
  "note": "A 100 ml scoop weighs 65 g and provides 165 kcal, 12.8 g added sugar and 4 g saturated fat.",
  "values": {
    "calories": 253.85,
    "protein_g": 4.31,
    "total_sugars_g": 24.46,
    "saturated_fat_g": 6.15,
    "sodium_mg": 55.38,
    "fiber_g": 1.38
  }
},
{
  "id": "noodles",
  "name": "Instant noodles · yellow four-pack",
  "size": 104730,
  "digest": "46dd57e7a9afa11786b98d6b2a3f26c1d20fb7296a22935853eb143ed0e49c89",
  "demo": {
    "score": 6,
    "tip": "Add peas and carrots and try using less of the seasoning sachet."
  },
  "note": "A 70 g serving has 269 kcal and 700 mg of sodium. The label lists saturated fat as an upper limit.",
  "values": {
    "calories": 384,
    "protein_g": 8.2,
    "total_sugars_g": 1.8,
    "saturated_fat_g": 8.2,
    "sodium_mg": 1000
  }
},
{
  "id": "dessert53",
  "name": "Frozen dessert · dark tub",
  "size": 289277,
  "digest": "979c237525a7e6167850fc5eb3ee9834f9ec09ed45ece8b21c1fe1f4c6c47c8f",
  "demo": {
    "score": 6,
    "tip": "Serve a small scoop with fresh berries instead of sweet toppings."
  },
  "note": "A 100 ml serving weighs 53 g. That works out to about 112 kcal and 11.2 g total sugar.",
  "values": {
    "calories": 211.95,
    "protein_g": 4.42,
    "total_sugars_g": 21.21,
    "saturated_fat_g": 7.69,
    "sodium_mg": 69
  }
},
{
  "id": "snack",
  "name": "Cereal & pulse snack · pink pack",
  "size": 160390,
  "digest": "cb9612f2e1e5d864e3f5d54badd45e5b7ac5a703d61ee5d37bc1b1162f6ef5d7",
  "demo": {
    "score": 7,
    "tip": "Mix a small handful with chopped cucumber, tomato and a squeeze of lime."
  },
  "note": "One 20 g portion has 108 kcal and 146.5 mg sodium. Saturated fat is 7.7 or 14.8 g per 100 g depending on the oil. The calculated score uses the first row.",
  "values": {
    "calories": 541,
    "protein_g": 6.9,
    "total_sugars_g": 1.8,
    "saturated_fat_g": 7.7,
    "sodium_mg": 732.6
  }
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
  return {match,tip,entries, names:entries.map(e=>e.name)};
})();
if(typeof module!=='undefined')module.exports=quickLabels;
