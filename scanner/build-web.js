const fs=require('fs');
const scan=require('../scanner/server');
const parser=fs.readFileSync('src/nutritionParser.js','utf8');
fs.writeFileSync('web/model.js','const model=(()=>{const module={};\n'+parser+'\n'+scan.extract+'\n'+scan.score+'\nreturn {extract,score,allergens:detectAllergens}})();');
for(const file of ['tesseract.js/dist/tesseract.min.js','tesseract.js/dist/worker.min.js','tesseract.js-core/tesseract-core-lstm.wasm.js','@tesseract.js-data/eng/4.0.0/eng.traineddata.gz']){
  fs.copyFileSync('scanner/node_modules/'+file,'web/'+file.split('/').pop());
}
