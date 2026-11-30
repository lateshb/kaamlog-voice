const devanagariDigits={'०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9'};
const replacements=[
 ['पहली मंजिल','first floor'],['दूसरी मंजिल','second floor'],['ग्राउंड फ्लोर','ground floor'],['पहला फ्लोर','first floor'],['दूसरा फ्लोर','second floor'],['बाथरूम','bathroom'],['रसोई','kitchen'],['किचन','kitchen'],['छत','terrace'],['मंजिल','floor'],
 ['स्लैब','slab'],['ढलाई','casting'],['शटरिंग','shuttering'],['सेंट्रिंग','centring'],['ईंटें','bricks'],['ईंट','brick'],['सीमेंट','cement'],['रेत','sand'],['बालू','sand'],['गिट्टी','aggregate'],['सरिया','sariya'],['लोहे का','steel'],['पाइपलाइन','pipeline'],['पाइप','pipe'],['नल','tap'],['प्लंबिंग','plumbing'],['बिजली','electrical'],['तार','wire'],['कंड्यूट','conduit'],['टाइल्स','tiles'],['टाइल','tile'],['प्लास्टर','plaster'],['पेंट','paint'],['पुट्टी','putty'],['मजदूर','labour'],['मज़दूर','labour'],['मिस्त्री','mistri'],['कारीगर','worker'],
 ['पूरी हो गई','completed'],['पूरी हुई','completed'],['पूरा हो गया','completed'],['पूरा हुआ','completed'],['पूरा हो चुका','completed'],['हो गया','completed'],['हो गई','completed'],['चल रहा है','in progress'],['काम चल रहा','in progress'],['बाकी है','pending'],['रुका हुआ','blocked'],['नहीं आया','not arrived'],['नहीं आए','not arrived'],['आज','today']
];
function normalize(input){
 let text=String(input||'').trim().toLowerCase().replace(/[०-९]/g,c=>devanagariDigits[c]);
 for(const [from,to] of replacements)text=text.replaceAll(from,to);
 return text.replace(/\s+/g,' ').trim();
}
module.exports={normalize};
