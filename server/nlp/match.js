const STOP=new Set(['with','that','this','have','from','work','pending','plumbing','because','were','been','will','some','today','tomorrow','site','floor','area','completed']);
function words(value){return String(value||'').toLowerCase().split(/[^a-z0-9]+/).filter(word=>word.length>2&&!STOP.has(word))}
function scoreIssue(issue,draft,transcript){
 let score=0;const itemText=(draft.items||[]).map(item=>[item.activity,item.trade,item.area_text,item.note].join(' ')).join(' ');
 const areaTexts=(draft.items||[]).map(item=>String(item.area_text||'').toLowerCase()).filter(Boolean);
 const issueArea=String(issue.area||'').toLowerCase();
 if(issueArea&&areaTexts.some(area=>area===issueArea))score+=3;
 const newMaterials=draft.materials||[];
 const issueText=(issue.description||'').toLowerCase();
 const matchingMaterial=newMaterials.find(material=>issueText.includes(String(material.material_key||'').replaceAll('_',' '))||issueText.includes(String(material.material_label||'').toLowerCase()));
 const fulfills=matchingMaterial&&['received','ordered','used'].includes(matchingMaterial.direction);
 const isShort=/not arrived|short|missing|not delivered|nahi aaya|kam pad|awaiting|pending/.test(issueText);
 if(matchingMaterial&&fulfills&&isShort)score+=3;
 else if(matchingMaterial&&issueText.includes(String(matchingMaterial.material_label||'').toLowerCase()))score+=1;
 const trades=words((draft.items||[]).map(item=>item.trade).join(' '));
 const issueTrade=words(issue.trade||'');
 if(trades.some(trade=>issueTrade.includes(trade)))score+=2;
 const completedTrade=(draft.items||[]).some(item=>item.status==='completed'&&words(item.activity+' '+item.trade).some(word=>issueText.includes(word)));
 if(completedTrade)score+=2;
 const transcriptWords=new Set(words(itemText+' '+transcript));
 const shared=words(issueText).filter(word=>transcriptWords.has(word));
 score+=Math.min(3,shared.length);
 if(issue.source_update_id&&draft.source_update_id&&issue.source_update_id===draft.source_update_id)score-=3;
 return{...issue,score,match_reasons:[
  issueArea&&areaTexts.includes(issueArea)?'Same area':'',
  matchingMaterial&&fulfills?'Material received / fulfilled':'',
  trades.some(trade=>issueTrade.includes(trade))?'Same trade':'',
  completedTrade?'Affected work completed':'',
  shared.length?'Shared keywords':''
 ].filter(Boolean)};
}
function findMatches(issues,draft,transcript,options={}){
 const excluded=new Set(options.excludedIssueIds||[]);
 return(issues||[]).filter(issue=>issue.status!=='Resolved'&&!excluded.has(issue.id))
  .map(issue=>scoreIssue(issue,draft,transcript))
  .filter(issue=>issue.score>=4)
  .sort((a,b)=>b.score-a.score)
  .slice(0,2);
}
module.exports={findMatches,scoreIssue,words};
