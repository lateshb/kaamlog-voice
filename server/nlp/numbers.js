const words = {ek:1,one:1,do:2,two:2,teen:3,three:3,chaar:4,four:4,paanch:5,five:5,chhe:6,six:6,saat:7,seven:7,aath:8,eight:8,nau:9,nine:9,das:10,ten:10,gyarah:11,eleven:11,barah:12,twelve:12,bees:20,twenty:20,pachchees:25,tees:30,thirty:30,chaalis:40,forty:40,pachaas:50,fifty:50,saath:60,sixty:60,sattar:70,seventy:70,assi:80,eighty:80,nabbe:90,ninety:90,sau:100,hundred:100,hazaar:1000,thousand:1000,aadha:0.5,half:0.5,dedh:1.5,dhai:2.5,dozen:12};
function numberFrom(text) {
  const raw = String(text || '').trim().toLowerCase();
  if (/^\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?$/.test(raw)) return raw.replace(/\s/g,'');
  if (words[raw] !== undefined) return String(words[raw]);
  const pair = raw.split(' ');
  if (pair.length === 2 && words[pair[0]] && pair[1] === 'sau') return String(words[pair[0]] * 100);
  return '';
}
function findQuantityAround(text, index) {
  const before = text.slice(Math.max(0,index-35),index);
  const match = before.match(/(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?|dhai\s+sau|[a-z]+(?:\s+sau)?)(?:\s+(?:bag|bags|bori|kg|kilo|trolley|truck|tanker|brass|nos|piece|pcs|litre|ltr|box|coil|ft|feet|m))?\s*$/i);
  return match ? numberFrom(match[1]) : '';
}
module.exports = {numberFrom, findQuantityAround};
