const { createWorker } = require('tesseract.js');
const { langPath } = require('@tesseract.js-data/eng');
const { parseIngredients, calculateFsaNpmScore } = require('../src/nutritionParser');

let busy = false;
async function recognize(bytes) {
  const worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none' });
  try {
    const { data } = await worker.recognize(bytes);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

function extract(text) {
  const lines = text.split(/\r?\n/);
  const normalized = text.replace(/\s+/g,' ').replace(/\b[Il1][0Oo]{2}\s*(?:g(?:ms?)?|9)\b/gi,'100 g');
  const headerLine=lines.find(line=>/\b[1Il][0Oo]{2}\s*(?:g(?:ms?)?|9)\b/i.test(line));
  const reversed=headerLine && /per\s*serv.*?\b[1Il][0Oo]{2}\s*g/i.test(headerLine);
  const explicit=lines.find(row=>/\bper\s*100\s*(?:g(?:ms?)?|ml)\b/i.test(row));
  const drink=Boolean(explicit && /100\s*ml\b/i.test(explicit));
  const header=normalized.match(/100 g|per\s*serv|%\s*rda/i);
  const values = {};
  const serving = normalized.match(/(?:per serving|serving size)\s*[:(]?\s*(\d+(?:\.\d+)?)\s*g\b/i);
  const grams = serving && !/100\s*(?:g|ml)\b|per container|per pack/i.test(normalized) ? Number(serving[1]) : 0;
  if (explicit || reversed || (header && /^100/i.test(header[0])) || grams>0) {
    const names = {
      calories: /^(?:\W*)(?:energy|calories)/i,
      protein_g: /\bprotein\b/i,
      total_sugars_g: /^(?:\W*)(?:total\s*)?sugars?\b/i,
      saturated_fat_g: /\bsat(?:urated)?\.?\s*fat/i,
      sodium_mg: /sodium/i,
      fiber_g: /fib[re][er]/i
    };
    for (const [field, pattern] of Object.entries(names)) {
      const line = lines.find(row => pattern.test(row) && /\d/.test(row.replace(/\([^)]+\)/g,'')));
      if (!line || /[<>%]/.test(line.split(/\d/)[0]) || /\bkJ\b/i.test(line)) continue;
      if (field==='sodium_mg' && /\bg\b/i.test(line)) continue;
      // OCR can mistake the unit "(g)" for "(9)" on small print.
      const clean = line.replace(/\((?:kcal|mg|g|9|grams?)\)/gi, '');
      const cells=clean.match(/\d+(?:[.,]\d+)?/g)||[];
      const number=cells[reversed?1:0];
      if (!number) continue;
      const amount = Number(number.replace(',', '.'));
      const value = grams ? Math.round(amount * 10000 / grams) / 100 : amount;
      const limit = field==='calories'?900:field==='sodium_mg'?100000:100;
      if(value<=limit) values[field]=String(value);
    }
  }
  return { text, values, grams, drink, ingredients: parseIngredients(text.split(/nutritional information|do not buy|store in a cool/i)[0]).join(', ') };
}

function score(values, drink) {
  const model = calculateFsaNpmScore(values, { amount_g: 100 });
  return { rating: Math.max(0, Math.min(10, Math.round((drink ? 7 : 8) - model.score / 3))),
    penalties: model.aPoints, credits: model.cPoints };
}

module.exports = async function scanner(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST' || busy) return res.writeHead(503).end('{}');
  busy = true;
  try {
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16000000) throw Error('Large image');
    }
    const { photo, values } = JSON.parse(body);
    const result = photo ? extract(await recognize(Buffer.from(photo, 'base64'))) : score(values);
    res.end(JSON.stringify(result));
  } catch {
    res.writeHead(400).end('{}');
  } finally {
    busy = false;
  }
};
module.exports.extract = extract;
module.exports.score = score;


