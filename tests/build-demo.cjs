const fs=require('fs'),read=p=>fs.readFileSync(p,'utf8');
const pics=Object.fromEntries(require('../web/quick.js').entries.map(({id})=>[id,'data:image/jpeg;base64,'+fs.readFileSync('web/'+id+'.jpeg').toString('base64')]));
const html=read('presentation.html').replace(/<script src="(web\/[^"]+)"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'\n</script>').replace('/*PHOTO_DATA*/{}',()=>JSON.stringify(pics));
fs.writeFileSync('Nutrinova-Presentation.html',html+'\n<!--\n'+read('licenses/jsfeat.txt')+'\n-->');
