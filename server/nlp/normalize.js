const devanagariDigits = {'०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9'};
const fixes = [
  ['फर्स्ट फ्लोर','first floor'],['पहली मंजिल','first floor'],['सेकंड फ्लोर','second floor'],['ग्राउंड फ्लोर','ground floor'],
  ['स्लैब','slab'],['कास्टिंग','casting'],['पूरा हुआ','complete'],['बीस','bees'],['बोरी','bori'],['सीमेंट','cement'],['लगी','used'],
  ['दो','do'],['ट्रॉली','trolley'],['रेत','sand'],['पाइप','pipes'],['नहीं आए','not arrived'],['प्लंबिंग','plumbing'],['शुरू','started'],
  ['मजदूर','labour'],['बारिश','rain'],['ईंट','bricks'],['सरिया','sariya'],['किचन','kitchen'],['बाथरूम','bathroom']
];
function normalize(input) {
  let text = String(input || '').trim().toLowerCase();
  text = text.replace(/[०-९]/g, char => devanagariDigits[char]);
  for (const [from,to] of fixes) text = text.replaceAll(from,to);
  return text.replace(/slap/g,'slab').replace(/lantern/g,'lenter').replace(/cement back/g,'cement bag').replace(/curling/g,'curing').replace(/shattering/g,'shuttering').replace(/\s+/g,' ').trim();
}
module.exports = {normalize};
