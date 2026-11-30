const {normalize} = require('./normalize');
const {MATERIALS, ACTIVITIES, STATUS, BLOCKERS, UNITS} = require('./lexicon');
const {findQuantityAround} = require('./numbers');
const {extractDue} = require('./dates');

const includesAny = (text, values) => values.find(value => text.includes(value));
function findArea(text, areas = []) {
  const configured = [...areas].sort((a,b) => b.name.length-a.name.length).find(area => text.includes(area.name.toLowerCase()));
  if (configured) return {id:configured.id, text:configured.name, confidence:'high'};
  const match = text.match(/(?:ground|first|second|third) floor|gf|ff|sf|bathroom\s*\d+|toilet\s*\d*|kitchen|rasoi|terrace|staircase|hall|living room|bedroom\s*\d*|balcony|parking|basement/);
  return match ? {id:null,text:match[0].replace(/\bff\b/,'First floor').replace(/\bgf\b/,'Ground floor'),confidence:'low'} : {id:null,text:'',confidence:'missing'};
}
function splitClauses(text) {
  return text.split(/[.।;|]+|\b(?:and|aur|but|lekin|par|phir|also)\b/iu).map(item=>item.trim()).filter(Boolean);
}
function getStatus(text) {
  const hits = Object.entries(STATUS).filter(([, words]) => includesAny(text,words)).map(([key])=>key);
  if (hits.includes('blocked')) return {value:'blocked',confidence:hits.length>1?'low':'high'};
  if (hits.includes('pending')) return {value:'pending',confidence:hits.length>1?'low':'high'};
  if (hits.includes('completed')) return {value:'completed',confidence:hits.length>1?'low':'high'};
  if (hits.includes('in_progress')) return {value:'in_progress',confidence:hits.length>1?'low':'high'};
  return {value:'in_progress',confidence:'missing'};
}
function getActivity(text) {
  const activity = ACTIVITIES.find(item=>includesAny(text,item.synonyms));
  return activity ? {activity:activity.label,trade:activity.trade,key:activity.key,confidence:'high'} : {activity:'Site work',trade:'other',key:'other',confidence:'missing'};
}
function getMaterials(text, area) {
  const output=[];
  for (const material of MATERIALS) {
    const synonym = includesAny(text,material.synonyms);
    if (!synonym) continue;
    const index=text.indexOf(synonym); const quantity=findQuantityAround(text,index);
    const unit=(text.slice(Math.max(0,index-30),index+synonym.length+24).match(new RegExp(`\\b(${UNITS.join('|')})\\b`,'i'))||[])[1] || (quantity ? material.unit : '');
    const direction = /not arrived|nahi aaya|nahi hue|short|kam pad|khatam|chahiye|mangwa/.test(text) ? 'short' : /order/.test(text) ? 'ordered' : /arrived|aaye|delivered|received/.test(text) ? 'received' : 'used';
    output.push({material_key:material.key,material_label:material.label,quantity,unit,direction,area_text:area.text,confidence:{quantity:quantity?'high':'missing',unit:unit?'high':'missing',evidence:synonym}});
  }
  return output;
}
function getBlocker(text, status, materials) {
  const type = BLOCKERS.find(([,words])=>includesAny(text,words))?.[0] || (materials.some(item=>item.direction==='short') ? 'material' : 'other');
  if (status.value!=='blocked' && !materials.some(item=>item.direction==='short') && !(status.value==='pending' && type==='approval')) return null;
  const reason=(text.match(/(?:because|kyunki|wajah se)\s+(.+)/i)||[])[1] || text;
  return {description:reason,blocker_type:type,confidence:'high'};
}
function matchPerson(text, people) {
  for (const person of people) { if (text.includes(person.name.toLowerCase()) || (person.aliases||[]).some(alias=>text.includes(alias.toLowerCase()))) return {person,confidence:'high'}; }
  const role = people.find(person => text.includes(person.role));
  return role ? {person:null,suggestion:role,confidence:'low'} : null;
}
function extract(transcript, context = {}) {
  const normalized=normalize(transcript); const clauses=splitClauses(normalized); const items=[]; const materials=[]; const issues=[]; const uncertain=[];
  for (const clause of clauses) {
    const area=findArea(clause,context.areas||[]); const status=getStatus(clause); const activity=getActivity(clause); const foundMaterials=getMaterials(clause,area); const blocker=getBlocker(clause,status,foundMaterials); const person=matchPerson(clause,context.people||[]); const due=extractDue(clause,context.now||new Date());
    const item={activity:activity.activity,trade:activity.trade,area_id:area.id,area_text:area.text,status:status.value,note:clause,confidence:{activity:activity.confidence,area:area.confidence,status:status.confidence,evidence:clause}};
    const meaningful=activity.key!=='other'||foundMaterials.length||blocker||area.text;
    if (meaningful) items.push(item);
    materials.push(...foundMaterials);
    if (blocker) issues.push({description:`${activity.activity}: ${blocker.description}`,area_id:area.id,area_text:area.text,trade:activity.trade,blocker_type:blocker.blocker_type,owner_person_id:person?.person?.id||null,owner_suggestion:person?.suggestion?.name||'',due_date:due?.date||'',priority:blocker.blocker_type==='material'?'High':'Medium',confidence:blocker.confidence});
    if (area.confidence==='missing' && meaningful) uncertain.push({field:'area',clause,question:'Which area or floor?' });
    if (status.confidence==='missing' && meaningful) uncertain.push({field:'status',clause,question:'Was this done, in progress, pending, or blocked?' });
    if (person?.confidence==='low') uncertain.push({field:'owner',clause,question:`Assign ${person.suggestion.name} as the follow-up owner?`});
    if (due?.raw==='kal') uncertain.push({field:'date',clause,question:'Does “kal” mean tomorrow?'});
  }
  for (const material of materials) if (!material.quantity) uncertain.push({field:'quantity',clause:material.confidence.evidence,question:`How much ${material.material_label}?`});
  const summary=items.map(item=>`${item.area_text ? `${item.area_text}: `:''}${item.activity} ${item.status.replace('_',' ')}`).join('. ');
  return {normalized,items,materials,issues,uncertain:uncertain.slice(0,2),summary:summary||'No clear work item found. Please edit the transcript.'};
}
module.exports = {extract};
