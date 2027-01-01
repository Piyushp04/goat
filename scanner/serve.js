const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const web = path.resolve(__dirname, '../web');
const files = new Set(fs.readdirSync(web));
http.createServer((req,res)=>{
  const name = req.url === '/' ? 'index.html' : req.url.slice(1);
  const apk = name === 'Nutrinova.apk';
  if (!apk && !files.has(name)) return res.writeHead(404).end();
  const file = apk ? path.resolve(web,'../Nutrinova.apk') : path.join(web,name);
  if (apk) res.setHeader('Content-Disposition','attachment; filename="Nutrinova.apk"');
  res.setHeader('Content-Type',apk?'application/vnd.android.package-archive':name.endsWith('.jpeg')?'image/jpeg':name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html':'application/octet-stream');
  res.setHeader('Content-Length',fs.statSync(file).size);
  if(req.method==='HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}).listen(8095,'0.0.0.0');
