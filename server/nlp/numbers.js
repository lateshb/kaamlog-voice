const words={ek:1,one:1,do:2,two:2,teen:3,three:3,chaar:4,four:4,paanch:5,five:5,chhe:6,six:6,saat:7,seven:7,aath:8,eight:8,nau:9,nine:9,das:10,ten:10,gyarah:11,eleven:11,barah:12,twelve:12,bees:20,twenty:20,pachchees:25,tees:30,thirty:30,chaalis:40,forty:40,pachaas:50,fifty:50,saath:60,sixty:60,sattar:70,seventy:70,assi:80,eighty:80,nabbe:90,ninety:90,sau:100,hundred:100,hazaar:1000,thousand:1000,aadha:0.5,half:0.5,dedh:1.5,dhai:2.5,dozen:12,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'छः':6,'सात':7,'आठ':8,'नौ':9,'दस':10,'ग्यारह':11,'बारह':12,'पंद्रह':15,'पन्द्रह':15,'बीस':20,'पच्चीस':25,'तीस':30,'चालीस':40,'पचास':50,'साठ':60,'सत्तर':70,'अस्सी':80,'नब्बे':90,'सौ':100,'हजार':1000,'हज़ार':1000,'आधा':0.5,'डेढ़':1.5,'ढाई':2.5,'दर्जन':12};
function numberFrom(raw){const value=String(raw||'').trim().toLowerCase().replace(/\s+/g,' ');if(/^\d+(?:\.\d+)?$/.test(value))return value;if(words[value]!==undefined)return String(words[value]);const pair=value.match(/^([\p{L}\p{M}]+)\s+(sau|सौ)$/u);if(pair&&words[pair[1]]!==undefined)return String(words[pair[1]]*100);return''}
function findQuantityAround(text,index){
 const before=String(text||'').slice(Math.max(0,index-60),index).trim();
 const match=before.match(/(?:^|\s)([\p{L}\p{M}\d.]+(?:\s+(?:sau|सौ))?)(?:\s+(?:bags?|bori|kg|kilo|tons?|brass|nos|pieces?|pcs|litres?|ltr|boxes?)(?:\s+of)?)?\s*$/iu);
 return match?numberFrom(match[1]):'';
}
function findQuantityAfter(text){
 const after=String(text||'').trim();
 const match=after.match(/^([\p{L}\p{M}\d.]+(?:\s+(?:sau|सौ))?)/u);
 return match?numberFrom(match[1]):'';
}
module.exports={numberFrom,findQuantityAround,findQuantityAfter};