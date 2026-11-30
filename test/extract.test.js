const test = require('node:test');
const assert = require('node:assert/strict');
const {extract} = require('../server/nlp/extract');
const context = {areas:[{id:1,name:'First floor'},{id:2,name:'Bathroom 2'},{id:3,name:'Kitchen'}],people:[{id:1,name:'Ramesh',role:'supervisor',aliases:['ramesh bhai']}]};
const cases = [
  ['First floor slab casting complete. 20 cement bags used. Bathroom 2 plumbing pending because pipes have not arrived.',2,1,1],
  ['Aaj first floor pe slab casting complete hua. 20 cement bags use hue. Bathroom 2 ka plumbing pending hai because pipes abhi deliver nahi hue.',2,1,1],
  ['फर्स्ट फ्लोर का स्लैब पूरा हुआ, बीस बोरी सीमेंट लगी',1,1,0], ['dhai sau eent aayi',1,1,0],
  ['sariya kam pad gaya',1,1,1], ['20 cement',1,1,0], ['Ramesh kal tak pipes mangwa dega',1,1,1],
  ['plumber ko bolo',0,0,0], ['mistri nahi aaya aaj',1,1,1], ['baarish ki wajah se kaam band',0,0,1],
  ['bathroom 2 mein leakage hai',1,0,1], ['painting chal rahi hai hall mein',1,0,0], ['Pipes aa gaye aur bathroom 2 ka plumbing complete ho gaya',1,1,0],
  ['20-25 bags cement',1,1,0], ['Ground floor brickwork complete',1,1,0], ['First floor conduit inspection baaki hai',1,0,1],
  ['Kitchen tiles received',1,1,0], ['Terrace waterproofing started',1,1,0], ['3 tanker paani aaya',1,1,0],
  ['10 kg binding wire used',1,1,0], ['2 truck RMC delivered',1,1,0], ['Bathroom 2 pipe leak problem',1,1,1],
  ['painting done and 5 litre paint used',1,1,0], ['50 bricks used',1,1,0], ['labour 4 aaya',1,1,0],
  ['Kitchen mein plumbing ruka hai, valve short hai',1,1,1], ['first floor curing chal raha hai',1,0,0],
  ['second floor slab complete',1,0,0], ['no clear construction update',0,0,0], ['Ramesh bhai ne pipes order kiye',1,1,0]
];
for (const [utterance,minItems,minMaterials,minIssues] of cases) test(utterance,()=>{const out=extract(utterance,context);assert.ok(out.items.length>=minItems);assert.ok(out.materials.length>=minMaterials);assert.ok(out.issues.length>=minIssues);});
test('Devanagari cement number normalizes',()=>{const out=extract('फर्स्ट फ्लोर का स्लैब पूरा हुआ, बीस बोरी सीमेंट लगी',context);assert.equal(out.materials[0].quantity,'20');});
test('missing quantity is never zero',()=>{const out=extract('sariya kam pad gaya',context);assert.equal(out.materials[0].quantity,'');assert.ok(out.uncertain.some(x=>x.field==='quantity'));});
