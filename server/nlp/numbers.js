const words = {
  ek:1, one:1, do:2, two:2, teen:3, three:3, chaar:4, four:4, paanch:5, five:5,
  chhe:6, six:6, saat:7, seven:7, aath:8, eight:8, nau:9, nine:9, das:10, ten:10,
  gyarah:11, eleven:11, barah:12, twelve:12, pandrah:15, bees:20, twenty:20,
  pachchees:25, tees:30, thirty:30, chaalis:40, forty:40, pachaas:50, fifty:50,
  saath:60, sixty:60, sattar:70, seventy:70, assi:80, eighty:80, nabbe:90, ninety:90,
  sau:100, hundred:100, hazaar:1000, thousand:1000, aadha:0.5, half:0.5, dedh:1.5,
  dhai:2.5, sava:1.25, sawa:1.25, paune:0.75, saadhe:0.5, sadhe:0.5, dozen:12,
  'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'छः':6,'सात':7,'आठ':8,'नौ':9,
  'दस':10,'ग्यारह':11,'बारह':12,'पंद्रह':15,'पन्द्रह':15,'बीस':20,'पच्चीस':25,'तीस':30,
  'चालीस':40,'पचास':50,'साठ':60,'सत्तर':70,'अस्सी':80,'नब्बे':90,'सौ':100,'हजार':1000,
  'हज़ार':1000,'आधा':0.5,'डेढ़':1.5,'ढाई':2.5,'सवा':1.25,'पौने':0.75,'साढ़े':0.5,'साढ़े':0.5,'दर्जन':12
};
const numberWordPattern=Object.keys(words).sort((a,b)=>b.length-a.length).join('|');
const unitWords='bags?|bori|kg|kilo|trolley|truck|tanker|brass|nos|piece|pcs|litre|ltr|box|coil|ft|feet|m|cement|बोरी|किलो|टन|ट्रॉली|ट्रक|टुकड़े|नग';
function numberFrom(raw){
 const value=String(raw||'').trim().toLowerCase().replace(/\\s+/g,' ');
 if(/^\\d+(?:\\.\\d+)?(?:\\s*-\\s*\\d+(?:\\.\\d+)?)?$/.test(value))return value.replace(/\\s/g,'');
 if(words[value]!==undefined)return String(words[value]);
 let match=value.match(/^(dhai|dedh|sava|sawa|paune|saadhe|sadhe|ढाई|डेढ़|सवा|पौने|साढ़े|साढ़े)\\s+(\\w+)$/u);
 if(match){
  const fraction=words[match[1]],base=words[match[2]];
  if(base===undefined)return'';
  if(['paune','पौने'].includes(match[1]))return String(base-0.25);
  if(['saadhe','sadhe','साढ़े','साढ़े'].includes(match[1]))return String(base+0.5);
  if(['sava','sawa','सवा'].includes(match[1]))return String(base+0.25);
  return String(fraction===2.5?base+0.5:fraction);
 }
 match=value.match(/^([\\p{L}]+)\\s+(sau|सौ)$/u);
 if(match&&words[match[1]]!==undefined)return String(words[match[1]]*100);
 return'';
}
function findQuantityAround(text,index){
 const before=String(text||'').slice(Math.max(0,index-60),index);
 const pattern=new RegExp('('+numberWordPattern+'(?:\\\\s+(?:sau|सौ|\\\\w+))?|\\\\d+(?:\\\\.\\\\d+)?(?:\\\\s*-\\\\s*\\\\d+(?:\\\\.\\\\d+)?)?)(?:\\\\s+(?:'+unitWords+')(?:\\\\s+of)?)?\\\\s*$','iu');
 const match=before.match(pattern);
 return match?numberFrom(match[1]):'';
}
function findQuantityAfter(text){
 const after=String(text||'').slice(0,55);
 const pattern=new RegExp('^\\\\s*('+numberWordPattern+'(?:\\\\s+(?:sau|सौ|\\\\w+))?|\\\\d+(?:\\\\.\\\\d+)?(?:\\\\s*-\\\\s*\\\\d+(?:\\\\.\\\\d+)?)?)(?:\\\\s+(?:'+unitWords+'))?','iu');
 const match=after.match(pattern);
 return match?numberFrom(match[1]):'';
}
module.exports={numberFrom,findQuantityAround,findQuantityAfter};
