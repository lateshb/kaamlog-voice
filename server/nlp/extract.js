const {normalize}=require('./normalize');
const {MATERIALS,ACTIVITIES,STATUS,BLOCKERS,UNITS}=require('./lexicon');
const {findQuantityAround,findQuantityAfter,numberFrom}=require('./numbers');
const {extractDue}=require('./dates');

const includesAny=(text,values)=>values.find(value=>text.includes(value));
const unique=(values)=>[...new Set(values.filter(Boolean))];
const makeConfidence=(level,evidence,extra={})=>({level,evidence,...extra});

function findArea(text,areas=[]){
 const configured=[...areas].sort((a,b)=>(b.name||'').length-(a.name||'').length)
  .find(area=>text.includes(String(area.name||'').toLowerCase()));
 if(configured)return{id:configured.id,text:configured.name,confidence:'high',evidence:configured.name};
 const pattern=/(?:ground|first|second|third|fourth) floor|\\b(?:gf|ff|sf)\\b|bathroom\\s*\\d+|toilet\\s*\\d+|kitchen|rasoi|terrace|staircase|hall|living room|bedroom\\s*\\d*|balcony|parking|basement|lift|compound wall|front elevation/i;
 const found=text.match(pattern);
 return found?{id:null,text:found[0],confidence:'low',evidence:found[0]}:{id:null,text:'',confidence:'missing',evidence:''};
}

function activityOf(text){
 const found=ACTIVITIES.map(activity=>({...activity,hit:includesAny(text,activity.synonyms)}))
  .filter(activity=>activity.hit)
  .sort((a,b)=>b.hit.length-a.hit.length)[0];
 return found?{key:found.key,activity:found.label,trade:found.trade,confidence:'high',evidence:found.hit}:{key:'',activity:'',trade:'other',confidence:'missing',evidence:''};
}

function materialMentions(text){
 return MATERIALS.map(material=>({...material,hit:includesAny(text,material.synonyms)}))
  .filter(material=>material.hit)
  .sort((a,b)=>b.hit.length-a.hit.length);
}
function explicitMaterialDirection(text){
 if(/not arrived|nahi aaya|nahi aaye|not delivered|short|kam pad|kam hai|khatam|out of stock|unavailable/.test(text))return'short';
 if(/required|need|chahiye|mangwa|mangwana/.test(text))return'required';
 if(/ordered|order kiya|order kar/.test(text))return'ordered';
 if(/received|delivered|arrived|aaye|aaya|mil gaya|mil gaye/.test(text))return'received';
 if(/used|use hue|use kiya|lagaya|laga|consume/.test(text))return'used';
 return'';
}
function extractMaterials(text,area){
 const result=[];
 for(const material of materialMentions(text)){
  const index=text.indexOf(material.hit);
  const quantity=findQuantityAround(text,index)||findQuantityAfter(text.slice(index+material.hit.length));
  const context=text.slice(Math.max(0,index-36),Math.min(text.length,index+material.hit.length+42));
  const unitHit=context.match(new RegExp('(?:^|\\\\s)('+UNITS.join('|')+')(?:$|\\\\s)','i'));
  const unit=unitHit?unitHit[1]:'';
  const direction=explicitMaterialDirection(text);
  if(!quantity&&!direction)continue;
  result.push({
   material_key:material.key,material_label:material.label,quantity:quantity||'',unit:unit||'',
   direction:direction||'mentioned',area_text:area.text,
   confidence:{
    quantity:makeConfidence(quantity?'high':'missing',quantity?quantity:'No quantity found'),
    unit:makeConfidence(unit?'high':'missing',unit||'Unit not stated'),
    direction:makeConfidence(direction?'high':'medium',direction||'Material mentioned without direction'),
    evidence:material.hit
   }
  });
 }
 return result;
}

function splitClauses(input){
 const sentenceParts=String(input||'').split(/[.!?;।\\n]+/).map(part=>part.trim()).filter(Boolean);
 const isMaterialAction=part=>materialMentions(part).length&&Boolean(findQuantityAround(part,part.search(new RegExp(MATERIALS.map(m=>m.synonyms[0]).join('|'),'i')))||findQuantityAfter(part)||explicitMaterialDirection(part));
 const isLabour=part=>/\\b(?:labour|mazdoor|mistri|worker|workers|helper)\\b/.test(part)&&/\\d|kam|short|nahi aaya|came|arrived/.test(part);
 const hasActivity=part=>Boolean(activityOf(part).key);
 const output=[];
 for(const sentence of sentenceParts){
  const commaParts=sentence.split(/[,،]+(?=\\s*(?:\\d|first floor|second floor|ground floor|bathroom|kitchen|terrace|plumbing|painting|slab|shuttering|curing|electrical|labour|mazdoor))/i).map(p=>p.trim()).filter(Boolean);
  for(const commaPart of commaParts){
   const conjunctionParts=commaPart.split(/\\b(?:and|aur|lekin|but)\\b/iu).map(p=>p.trim()).filter(Boolean);
   if(conjunctionParts.length===1){output.push(commaPart);continue;}
   let current=conjunctionParts[0];
   for(let i=1;i<conjunctionParts.length;i++){
    const next=conjunctionParts[i];
    const leftSpecific=hasActivity(current)||isMaterialAction(current)||isLabour(current);
    const rightSpecific=hasActivity(next)||isMaterialAction(next)||isLabour(next);
    if(leftSpecific&&rightSpecific){output.push(current);current=next;}
    else current+=' and '+next;
   }
   output.push(current);
  }
 }
 return output.length?output:[String(input||'').trim()];
}

function statusOf(text){
 const found=Object.entries(STATUS).filter(([,words])=>includesAny(text,words)).map(([key])=>key);
 const distinct=unique(found);
 if(!distinct.length)return{value:'unknown',confidence:'missing',evidence:''};
 if(distinct.length>1)return{value:'unknown',confidence:'low',evidence:distinct.join(', '),conflict:true};
 return{value:distinct[0],confidence:'high',evidence:includesAny(text,STATUS[distinct[0]])};
}

function extractLabour(text,area){
 const match=text.match(/(?:\\b(\\d+(?:\\.\\d+)?|ek|do|teen|chaar|paanch|चार|पांच|पाँच|दो|तीन|एक)\\s+)?(mazdoor|labour|mistri|workers?|helpers?)(?:\\s+(?:aaye|came|arrived|lage|kaam kar rahe))?/i);
 if(!match)return[];
 const count=match[1]?numberFrom(match[1]):'';
 const category=/mistri/.test(match[2])?'mason':/helper/.test(match[2])?'helper':'general labour';
 const isShort=/kam the|kam tha|short|nahi aaya|nahi aaye|absent/.test(text);
 return[{category,count:count||'',hours:'',area_text:area.text,direction:isShort?'short':'present',
  confidence:{count:makeConfidence(count?'high':'missing',count||'Headcount not stated'),category:makeConfidence('high',match[2]),evidence:match[0]}}];
}

function detectPeople(text,people=[]){
 const normalized=String(text||'').toLowerCase();
 const matches=[];
 for(const person of people){
  const aliases=[person.name,...(person.aliases||[])].filter(Boolean);
  const alias=aliases.find(value=>normalized.includes(String(value).toLowerCase()));
  if(alias)matches.push({person_id:person.id,name:person.name,role:person.role,alias,confidence:'high',explicitAssignment:/\\b(assign|assigned|give to|responsible|ke paas|ko do)\\b/.test(normalized)});
 }
 const role=normalized.match(/\\b(plumber|electrician|supervisor|mistri|supplier|contractor|worker)\\b(?:\\s+(?:ko bolo|ko kaho|ko bhejo|se karwao))/);
 return{matches,role_suggestion:role?role[1]:'',evidence:matches[0]?.alias||role?.[0]||''};
}

function extractTask(text,due,personInfo){
 const explicit=/\\b(call|contact|ask|tell|remind|follow up|inspect|check|confirm|mangwa|mangwana|karwana|bhejna|dekhna|visit|repair|fix)\\b/.test(text);
 if(!explicit)return null;
 const ownerSuggestion=personInfo.matches.find(match=>match.explicitAssignment)?.name||'';
 const action=(text.match(/(?:call|contact|ask|tell|remind|follow up|inspect|check|confirm|mangwa|mangwana|karwana|bhejna|dekhna|visit|repair|fix).{0,100}/)||[])[0]||text;
 return{
  title:'Follow up: '+action.trim(),description:action.trim(),due_date:due?.date||'',priority:'Medium',status:'Open',
  assigned_to:'',assignee_suggestion:ownerSuggestion||personInfo.role_suggestion||'',owner_person_id:null,
  due_phrase:due?.raw||'',confidence:{title:makeConfidence('high',action.trim()),assignee:makeConfidence(ownerSuggestion?'medium':'missing',ownerSuggestion||personInfo.role_suggestion||'No assignee stated'),due_date:makeConfidence(due?.date?'high':due?.ambiguous?'low':'missing',due?.raw||'No date stated')}
 };
}

function extract(transcript,context={}){
 const original=String(transcript||'').trim();
 const normalized=normalize(original);
 const clauses=splitClauses(normalized);
 const items=[],materials=[],labour=[],issues=[],tasks=[],uncertain=[];
 for(const clause of clauses){
  const area=findArea(clause,context.areas||[]);
  const status=statusOf(clause);
  const activity=activityOf(clause);
  const clauseMaterials=extractMaterials(clause,area);
  const clauseLabour=extractLabour(clause,area);
  const due=extractDue(clause,context.now||new Date());
  const people=detectPeople(clause,context.people||[]);
  const blocker=BLOCKERS.find(([,words])=>includesAny(clause,words));
  const materialShort=clauseMaterials.some(m=>m.direction==='short');
  const blocked=status.value==='blocked'||materialShort||Boolean(blocker)&&/not arrived|nahi aaya|delay|problem|issue|dikkat|ruka|blocked|short|not working/.test(clause);
  const servicePending=/electrician|technician/.test(clause)&&/will come|coming|visit|aayega|aayegi/.test(clause);
  const meaningful=Boolean(activity.key||clauseMaterials.length||clauseLabour.length||blocked||area.text||extractTask(clause,due,people));
  if(!meaningful)continue;
  const itemStatus=blocked?'blocked':servicePending?'pending':status.value;
  const item={
   activity:activity.activity|| (clauseMaterials.length?'Material update':clauseLabour.length?'Labour update':'Site note — edit activity'),
   trade:activity.trade,area_id:area.id,area_text:area.text,status:itemStatus,note:clause,
   person_matches:people.matches,
   confidence:{
    activity:makeConfidence(activity.confidence,activity.evidence||'No activity phrase recognized'),
    area:makeConfidence(area.confidence,area.evidence),
    status:makeConfidence(blocked?'high':servicePending?'high':status.confidence,status.evidence|| (blocked?'Blocker phrase detected':'')),
    evidence:clause
   }
  };
  items.push(item);
  materials.push(...clauseMaterials);
  labour.push(...clauseLabour);
  const hasIssue=blocked||servicePending;
  if(hasIssue){
   const type=blocked?(blocker?.[0]||(materialShort?'material':'other')):'service';
   const description=activity.activity?activity.activity+': '+clause:clause;
   const issue={
    description,area_id:area.id,area_text:area.text,trade:activity.trade,blocker_type:type,
    owner_person_id:null,owner_suggestion:people.matches.find(m=>m.explicitAssignment)?.name||people.role_suggestion||'',
    due_date:due?.date||'',due_phrase:due?.raw||'',priority:['material','labour','equipment','safety'].includes(type)?'High':'Medium',
    confidence:{description:makeConfidence('high',clause),area:makeConfidence(area.confidence,area.evidence),due_date:makeConfidence(due?.date?'high':due?.ambiguous?'low':'missing',due?.raw||'No date stated')}
   };
   issues.push(issue);
   const taskTitle=type==='material'?'Follow up on material availability':type==='equipment'?'Arrange equipment repair':type==='labour'?'Resolve labour shortage':type==='service'?'Coordinate service visit':'Follow up on site blocker';
   tasks.push({title:taskTitle,description,issue_index:issues.length-1,due_date:due?.date||'',priority:issue.priority,status:'Open',assigned_to:'',assignee_suggestion:issue.owner_suggestion,confidence:{title:makeConfidence('medium','Suggested from blocker'),due_date:makeConfidence(due?.date?'high':due?.ambiguous?'low':'missing',due?.raw||'No due date stated')}});
  }
  const explicitTask=extractTask(clause,due,people);
  if(explicitTask)tasks.push(explicitTask);
  if(area.confidence!=='high')uncertain.push({field:'area',clause,question:'Which area or floor?',confidence:area.confidence,evidence:clause});
  if(status.confidence!=='high'&&!blocked&&!servicePending)uncertain.push({field:'status',clause,question:'Was this completed, in progress, pending or blocked?',confidence:status.confidence,evidence:clause});
  for(const material of clauseMaterials){
   if(!material.quantity)uncertain.push({field:'quantity',clause,question:'How much '+material.material_label+'?',confidence:'missing',evidence:material.confidence.evidence});
   if(!material.unit)uncertain.push({field:'unit',clause,question:'Which unit was used for '+material.material_label+'?',confidence:'missing',evidence:material.confidence.evidence});
  }
  if(due?.ambiguous)uncertain.push({field:'date',clause,question:'Does “kal” mean yesterday or tomorrow?',confidence:'low',evidence:due.raw});
 }
 if(!items.length){
  items.push({activity:'Site note — edit activity',trade:'other',area_id:null,area_text:'',status:'unknown',note:original,confidence:{activity:makeConfidence('missing','No known activity'),area:makeConfidence('missing','No area'),status:makeConfidence('missing','No status'),evidence:original}});
  uncertain.push({field:'activity',clause:original,question:'We could not classify this report. Please edit the activity before saving.',confidence:'missing',evidence:original});
 }
 const summary=items.map(item=>(item.area_text?item.area_text+': ':'')+item.activity+' — '+item.status.replace('_',' ')).join('; ');
 return{normalized,items,materials,labour,issues,tasks,uncertain:uncertain.slice(0,12),summary};
}
module.exports={extract,splitClauses};
