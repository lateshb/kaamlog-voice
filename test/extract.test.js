const test=require('node:test');const assert=require('node:assert/strict');const {extract}=require('../server/nlp/extract');const {numberFrom}=require('../server/nlp/numbers');const areas=[{id:1,name:'First floor'},{id:2,name:'Bathroom 2'},{id:3,name:'Kitchen'}];
test('extracts multiple construction activities from one spoken update',()=>{const r=extract('First floor slab casting complete. Bathroom 2 plumbing pending because CPVC pipes have not arrived.',{areas});assert.equal(r.items.length,2);assert.equal(r.items[0].activity,'Slab casting');assert.equal(r.items[0].status,'completed');assert.equal(r.items[1].activity,'Plumbing');assert.equal(r.items[1].status,'blocked');assert.equal(r.issues.length,1);});
test('does not invent cement or material quantities when not mentioned',()=>{const r=extract('First floor plaster work is in progress.',{areas});assert.equal(r.materials.length,0);assert.equal(r.issues.length,0);});
test('extracts a material only when spoken and keeps unknown quantity blank',()=>{const r=extract('Used 20 cement bags on first floor.',{areas});assert.equal(r.materials.length,1);assert.equal(r.materials[0].quantity,'20');assert.equal(r.materials[0].direction,'used');});
test('normalizes Hindi terms and Devanagari digits',()=>{const r=extract('पहली मंजिल पर स्लैब ढलाई पूरी हो गई। बाथरूम 2 में पाइप नहीं आए।',{areas});assert.ok(r.items.length>=1);assert.ok(r.items.some(i=>i.activity==='Slab casting'));});
test('does not treat a completed material delivery as blocked',()=>{const r=extract('Pipes arrived and bathroom 2 plumbing is complete.',{areas});assert.equal(r.issues.length,0);});
test('extracts worker and finish activities',()=>{const r=extract('Kitchen tiles fitting is ongoing and painting completed.',{areas});assert.ok(r.items.some(i=>i.activity==='Tiling'));assert.ok(r.items.some(i=>i.activity==='Painting'));});

test('parses Hindi number words and quantities after a material name',()=>{assert.equal(numberFrom('बीस'),'20');const r=extract('First floor पर बीस cement bags use hue.',{areas});assert.equal(r.materials.length,1);assert.equal(r.materials[0].quantity,'20');});
test('parses common quantity-first phrasing',()=>{const r=extract('Used 20 bags of cement on first floor.',{areas});assert.equal(r.materials.length,1);assert.equal(r.materials[0].quantity,'20');});
test('keeps an unclassified spoken report visible as an editable site note',()=>{const r=extract('Site par aaj kaam hua.',{areas});assert.equal(r.items.length,1);assert.match(r.items[0].activity,/Site note/);assert.equal(r.items[0].note,'Site par aaj kaam hua.');assert.equal(r.materials.length,0);assert.ok(r.uncertain.some(item=>item.field==='activity'));});

test('recognizes a broken lift as a blocker and electrician visit as a dated follow-up',()=>{
 const r=extract('number is here to arrive and the lift is still not working and some electrician will come tomorrow',{areas,now:new Date('2026-11-30T12:00:00.000Z')});
 assert.equal(r.items.length,2);
 assert.ok(r.items.some(item=>/Lift/.test(item.activity)&&item.status==='blocked'));
 assert.ok(r.items.some(item=>/Electrician visit/.test(item.activity)&&item.status==='pending'));
 assert.equal(r.issues.length,2);
 assert.ok(r.issues.some(issue=>issue.blocker_type==='equipment'));
 assert.ok(r.issues.some(issue=>issue.blocker_type==='service'&&issue.due_date==='2026-12-01'));
});

test('does not guess whether Hindi kal or parso means past or future',()=>{
 const kal=extract('Bathroom 2 plumbing pending. Electrician kal aayega.',{areas,now:new Date('2026-11-30T12:00:00.000Z')});
 assert.equal(kal.issues[0].due_date,'');
 assert.ok(kal.uncertain.some(item=>item.field==='due_date'&&/past or future/.test(item.question)));
 const parso=extract('Bathroom 2 plumbing pending. Electrician parso aayega.',{areas,now:new Date('2026-11-30T12:00:00.000Z')});
 assert.equal(parso.issues[0].due_date,'');
 assert.ok(parso.uncertain.some(item=>item.field==='due_date'));
});
test('uses India calendar dates for unambiguous spoken follow-up dates',()=>{
 const r=extract('Bathroom 2 plumbing pending. Electrician will come tomorrow.',{areas,now:new Date('2026-11-30T20:00:00.000Z')});
 assert.equal(r.issues[0].due_date,'2026-12-02');
});
