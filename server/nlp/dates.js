function pad(value){return String(value).padStart(2,'0')}
function localIso(date){return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())}
function addDays(base,days){const copy=new Date(base);copy.setDate(copy.getDate()+days);return copy}
function extractDue(text,base=new Date()){
 const lower=String(text||'').toLowerCase();
 if(/\\b(tomorrow|tomorrow tak)\\b/.test(lower))return{date:localIso(addDays(base,1)),raw:'tomorrow'};
 if(/\\byesterday\\b/.test(lower))return{date:'',raw:'yesterday',historical:true};
 if(/\\b(kal)\\b/.test(lower)){
  const future=/(tak|aayega|aayegi|aayenge|mangwa|karna hai|will|coming|visit|deadline|due|bhejna|kar dega|kar degi)/.test(lower);
  const past=/(aaya|aaye|aayi|tha|thi|the|ho gaya|ho gayi|completed|arrived|kal subah aaya)/.test(lower);
  if(future&&!past)return{date:localIso(addDays(base,1)),raw:'kal',ambiguous:false};
  if(past&&!future)return{date:localIso(addDays(base,-1)),raw:'kal',historical:true,ambiguous:false};
  return{date:'',raw:'kal',ambiguous:true};
 }
 if(/\\b(parso|day after tomorrow)\\b/.test(lower)){
  const future=/(tak|aayega|mangwa|will|coming|visit|deadline|due|kar dega)/.test(lower);
  if(future)return{date:localIso(addDays(base,2)),raw:'parso'};
  return{date:'',raw:'parso',ambiguous:true};
 }
 const days=lower.match(/\\b(\\d+)\\s*(din|days?)\\s*(mein|me|in|tak)\\b/);
 if(days)return{date:localIso(addDays(base,Number(days[1]))),raw:days[0]};
 if(/\\bnext week\\b/.test(lower)||/\\bagle hafte\\b/.test(lower))return{date:localIso(addDays(base,7)),raw:'next week'};
 if(/\\btoday\\b/.test(lower)||/\\baaj\\b/.test(lower))return{date:localIso(base),raw:'today'};
 const numeric=lower.match(/\\b(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?\\b/);
 if(numeric){const year=numeric[3]?Number(numeric[3].length===2?'20'+numeric[3]:numeric[3]):base.getFullYear();const candidate=new Date(year,Number(numeric[2])-1,Number(numeric[1]));if(!Number.isNaN(candidate.getTime()))return{date:localIso(candidate),raw:numeric[0]}}
 const weekdays={sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6};
 const named=lower.match(/\\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b/);
 if(named){const target=weekdays[named[1]],date=new Date(base);date.setDate(date.getDate()+((target-date.getDay()+7)%7||7));return{date:localIso(date),raw:named[1]}}
 return null;
}
module.exports={extractDue};
