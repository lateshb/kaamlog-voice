const {normalize}=require('./normalize');
const {MATERIALS,ACTIVITIES,STATUS,BLOCKERS}=require('./lexicon');
const {findQuantityAround,findQuantityAfter,numberFrom}=require('./numbers');
const {extractDue}=require('./dates');
const findHit=(text,terms)=>terms.find(term=>text.includes(term))||'';
const confidence=(level,evidence)=>({level,evidence:evidence||''});
function findArea(text,areas=[]){
 const configured=[...areas].sort((a,b)=>String(b.name||'').length-String(a.name||'').length).find(area=>text.includes(String(area.name||'').toLowerCase()));
 if(configured)return{id:configured.id,text:configured.name,confidence:'high',evidence:configured.name};
 const hit=text.match(/\b(?:ground|first|second|third|fourth) floor\b|\b(?:gf|ff|sf)\b|\bbathroom\s*\d+\b|\btoilet\s*\d+\b|\bkitchen\b|\bterrace\b|\bstaircase\b|\bhall\b|\bliving room\b|\bbedroom\s*\d*\b|\bbalcony\b|\bparking\b|\bbasement\b|\blift\b/i);
 return hit?{id:null,text:hit[0],confidence:'low',evidence:hit[0]}:{id:null,text:'',confidence:'missing',evidence:''};
}
function activityOf(text){const found=ACTIVITIES.map(item=>({...item,hit:findHit(text,item.synonyms)})).filter(item=>item.hit).sort((a,b)=>b.hit.length-a.hit.length)[0];return found?{key:found.key,activity:found.label,trade:found.trade,confidence:'high',evidence:found.hit}:{key:'',activity:'',trade:'other',confidence:'missing',evidence:''}}
function materialHits(text){return MATERIALS.map(item=>({...item,hit:findHit(text,item.synonyms)})).filter(item=>item.hit).sort((a,b)=>b.hit.length-a.hit.length)}
function directionOf(text){if(/not arrived|not delivered|nahi aaya|nahi aaye|short|kam pad|kam hai|out of stock|unavailable/.test(text))return'short';if(/required|need|chahiye|mangwa|mangwana/.test(text))return'required';if(/ordered|order kiya|order kar/.test(text))return'ordered';if(/received|delivered|arrived|aaye|aaya|mil gaya|mil gaye/.test(text))return'received';if(/used|use hue|use kiya|lagaya|consume/.test(text))return'used';return''}
function materialsOf(text,area){
 const results=[];
 for(const material of materialHits(text)){
  const index=text.indexOf(material.hit),quantity=findQuantityAround(text,index)||findQuantityAfter(text.slice(index+material.hit.length));
  const context=text.slice(Math.max(0,index-25),Math.min(text.length,index+material.hit.length+35));
  const unitMatch=context.match(/\b(bags?|bori|kg|kilo|ton|brass|trolley|truck|nos|pieces?|pcs|box|litre|ltr|m|ft|sqft|m²|m³)\b/i);
  const unit=unitMatch?unitMatch[1]:quantity?material.unit:'',direction=directionOf(text);
  if(!quantity&&!direction)continue;
  results.push({material_key:material.key,material_label:material.label,quantity,unit,direction:direction||'mentioned',area_text:area.text,
   confidence:{quantity:confidence(quantity?'high':'missing',quantity||'No quantity stated'),unit:confidence(unit?'high':'missing',unit||'No unit stated'),direction:confidence(direction?'high':'medium',direction||'Direction unclear'),evidence:material.hit}});
 }
 return results;
}
function statusOf(text){
 const found=[];for(const [key,terms] of Object.entries(STATUS))if(findHit(text,terms))found.push(key);
 if(found.includes('blocked'))return{value:'blocked',confidence:'high',evidence:findHit(text,STATUS.blocked)};
 if(found.includes('pending'))return{value:'pending',confidence:'high',evidence:findHit(text,STATUS.pending)};
 if(found.includes('completed')&&!found.includes('in_progress'))return{value:'completed',confidence:'high',evidence:findHit(text,STATUS.completed)};
 if(found.includes('in_progress')&&!found.includes('completed'))return{value:'in_progress',confidence:'high',evidence:findHit(text,STATUS.in_progress)};
 if(found.length>1)return{value:'unknown',confidence:'low',evidence:found.join(', '),conflict:true};
 return found.length?{value:found[0],confidence:'high',evidence:findHit(text,STATUS[found[0]])}:{value:'unknown',confidence:'missing',evidence:''};
}
function splitClauses(transcript){
 const sentences=String(transcript||'').split(/[.!?;।\n]+/).map(x=>x.trim()).filter(Boolean),out=[];
 for(const sentence of sentences){
  const parts=sentence.split(/\s+\b(?:and|aur|lekin|but)\b\s+/i).map(x=>x.trim()).filter(Boolean);
  if(parts.length===1){out.push(sentence);continue}
  let group=parts[0];
  for(let i=1;i<parts.length;i++){
   const left=activityOf(group),right=activityOf(parts[i]);
   const leftSpecific=left.key||materialHits(group).length||/lift.*not working|electrician|technician|labour|mazdoor|mistri/i.test(group);
   const rightSpecific=right.key||materialHits(parts[i]).length||/lift.*not working|electrician|technician|labour|mazdoor|mistri/i.test(parts[i]);
   if(leftSpecific&&rightSpecific){out.push(group);group=parts[i]}else group+=' and '+parts[i];
  }
  out.push(group);
 }
 return out;
}
function labourOf(text,area){
 const match=text.match(/\b(\d+(?:\.\d+)?|ek|do|teen|chaar|paanch|चार|पांच|पाँच|दो|तीन|एक)\s+(mazdoor|labour|mistri|workers?|helpers?)\b/i);
 if(!match)return[];
 const category=/mistri/i.test(match[2])?'mason':/helper/i.test(match[2])?'helper':'general labour',count=numberFrom(match[1]);
 const direction=/kam the|kam tha|short|absent|nahi aaye|nahi aaya/.test(text)?'short':'present';
 return[{category,count:count||'',hours:'',area_text:area.text,direction,confidence:{count:confidence(count?'high':'missing',count||'Headcount not stated'),evidence:match[0]}}];
}
function personMatches(text,people=[]){const normalized=text.toLowerCase(),matches=[];for(const person of people){const alias=[person.name,...(person.aliases||[])].find(value=>normalized.includes(String(value).toLowerCase()));if(alias)matches.push({...person,alias,confidence:'high'})}return matches}
function extract(transcript,context={}){
 const original=String(transcript||'').trim(),normalized=normalize(original),clauses=splitClauses(normalized);
 const items=[],materials=[],labour=[],issues=[],tasks=[],uncertain=[];
 for(const clause of clauses){
  const area=findArea(clause,context.areas||[]),activity=activityOf(clause),status=statusOf(clause),due=extractDue(clause,context.now||new Date());
  const clauseMaterials=materialsOf(clause,area),clauseLabour=labourOf(clause,area),people=personMatches(clause,context.people||[]),blocker=BLOCKERS.find(([,terms])=>findHit(clause,terms));
  const servicePending=/electrician|technician/.test(clause)&&/will come|coming|visit|aayega|aayegi/.test(clause);
  const isBlocked=status.value==='blocked'||clauseMaterials.some(x=>x.direction==='short')||Boolean(blocker&&/not arrived|nahi aaya|delay|problem|issue|dikkat|ruka|blocked|short|not working|breakdown/.test(clause));
  const meaningful=Boolean(activity.key||clauseMaterials.length||clauseLabour.length||isBlocked||servicePending);
  if(!meaningful)continue;
  const activityName=activity.activity||(clauseMaterials.length?'Material update':clauseLabour.length?'Labour update':'Site note — edit activity'),itemStatus=isBlocked?'blocked':servicePending?'pending':status.value;
  items.push({activity:activityName,trade:activity.trade,area_id:area.id,area_text:area.text,status:itemStatus,note:clause,
   confidence:{activity:confidence(activity.confidence,activity.evidence),area:confidence(area.confidence,area.evidence),status:confidence(status.confidence,status.evidence),evidence:clause},
   person_matches:people.map(person=>({id:person.id,name:person.name,role:person.role,alias:person.alias}))});
  materials.push(...clauseMaterials);labour.push(...clauseLabour);
  if(isBlocked||servicePending){
   const type=isBlocked?(blocker?.[0]||(clauseMaterials.some(x=>x.direction==='short')?'material':'other')):'service',owner=people.find(person=>person.role===type||person.role==='supervisor');
   const description=activity.key?activity.activity+': '+clause:clause;
   const issue={description,area_id:area.id,area_text:area.text,trade:activity.trade,blocker_type:type,owner_person_id:owner?.id||null,owner_suggestion:owner?.name||'',due_date:due?.date||'',due_phrase:due?.raw||'',priority:['material','labour','equipment','safety'].includes(type)?'High':'Medium',confidence:{description:confidence('high',clause),area:confidence(area.confidence,area.evidence),due_date:confidence(due?.date?'high':due?.ambiguous?'low':'missing',due?.raw||'No date stated')}};
   issues.push(issue);tasks.push({title:type==='equipment'?'Arrange equipment repair':type==='service'?'Coordinate service visit':'Follow up: '+activityName,description,issue_index:issues.length-1,due_date:due?.date||'',priority:issue.priority,status:'Open',assigned_to:owner?.name||'',assignee_suggestion:owner?.name||'',source:'voice_suggestion'});
  }
  if(due?.ambiguous)uncertain.push({field:'due_date',question:due.question||'“kal/parso” can mean a past or future day. Confirm the exact follow-up date.',evidence:clause,confidence:'low'});
  if(area.confidence!=='high')uncertain.push({field:'area',question:'Which area or floor?',evidence:clause,confidence:area.confidence});
  if(status.confidence!=='high'&&!isBlocked&&!servicePending)uncertain.push({field:'status',question:'Was this completed, in progress or pending?',evidence:clause,confidence:status.confidence});
  for(const material of clauseMaterials){if(!material.quantity)uncertain.push({field:'quantity',question:'How much '+material.material_label+'?',evidence:material.confidence.evidence,confidence:'missing'});if(!material.unit)uncertain.push({field:'unit',question:'Which unit?',evidence:material.confidence.evidence,confidence:'missing'})}
 }
 if(!items.length){items.push({activity:'Site note — edit activity',trade:'other',area_text:'',status:'unknown',note:original,confidence:{activity:confidence('missing','Unclassified'),area:confidence('missing',''),status:confidence('missing',''),evidence:original}});uncertain.push({field:'activity',question:'Please classify this update before saving.',evidence:original,confidence:'missing'})}
 const summary=items.map(item=>(item.area_text?item.area_text+': ':'')+item.activity+' — '+item.status).join('; ');
 return{transcript:original,normalized,items,materials,labour,issues,tasks,uncertain:uncertain.slice(0,12),summary};
}
module.exports={extract,splitClauses};
