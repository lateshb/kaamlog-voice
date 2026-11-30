const $ = s => document.querySelector(s);
let recognition, listening = false, current = null, dashboard = null;
const esc = value => String(value || '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt = value => new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(value));
function toast(message) { $('#toast').textContent=message; $('#toast').classList.add('show'); setTimeout(()=>$('#toast').classList.remove('show'),3000); }
async function api(url, options) { const r=await fetch(url,options); const data=await r.json(); if(!r.ok) throw new Error(data.error||'Something went wrong'); return data; }
function render(data) {
  dashboard=data; $('#progress').textContent=`${data.project.progress}%`; $('#progressBar').style.width=`${data.project.progress}%`;
  const open=data.issues.filter(i=>i.status!=='Resolved').length, resolved=data.issues.filter(i=>i.status==='Resolved').length;
  const materials=data.updates.flatMap(u=>u.materials).length;
  $('#stats').innerHTML=`<article><strong>${data.updates.length}</strong><span>site updates</span></article><article><strong>${open}</strong><span>open follow-ups</span></article><article><strong>${resolved}</strong><span>resolved</span></article><article><strong>${materials}</strong><span>material entries</span></article>`;
  $('#issues').innerHTML=data.issues.length?data.issues.map(i=>`<article class="item"><div><span class="pill ${i.status.toLowerCase().replaceAll(' ','-')}">${esc(i.status)}</span><h3>${esc(i.description)}</h3><p>${esc(i.area||'Area not specified')} · ${i.owner?`Owner: ${esc(i.owner)}`:'No owner yet'}${i.due_date?` · Follow up ${esc(i.due_date)}`:''}</p></div>${i.status==='Resolved'?'<span class="check">✓ Resolved</span>':`<button class="resolve" data-id="${i.id}">Mark resolved</button>`}</article>`).join(''):'<p class="muted">No issues recorded.</p>';
  $('#updates').innerHTML=data.updates.map(u=>`<article class="item"><div><span class="pill ${u.status.toLowerCase().replaceAll(' ','-')}">${esc(u.status)}</span><h3>${esc(u.work||'Site update')}</h3><p>${esc(u.area||'Area not specified')} · ${fmt(u.created_at)}</p><blockquote>“${esc(u.transcript)}”</blockquote>${u.materials.length?`<small>Materials: ${u.materials.map(m=>`${esc(m.quantity)} ${esc(m.name)}`).join(', ')}</small>`:''}</div></article>`).join('');
  document.querySelectorAll('.resolve').forEach(b=>b.onclick=()=>resolveIssue(b.dataset.id));
}
async function load() { render(await api('/api/dashboard')); }
function showTranscript(text) { $('#transcript').hidden=false; $('#transcript').value=text; $('#analyse').disabled=!text.trim(); }
function startRecognition() {
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech) { showTranscript(''); $('#voiceState').textContent='Voice recognition is unavailable in this browser. Please type your update.'; $('#typeToggle').click(); return; }
  recognition=new Speech(); recognition.lang=$('#language').value; recognition.interimResults=true; recognition.continuous=false;
  recognition.onstart=()=>{listening=true; $('#mic').classList.add('recording'); $('#voiceState').textContent='Listening… tap again to stop';};
  recognition.onresult=e=>{let t=''; for(let i=e.resultIndex;i<e.results.length;i++) t+=e.results[i][0].transcript; showTranscript(t);};
  recognition.onerror=e=>{ $('#voiceState').textContent=e.error==='not-allowed'?'Microphone permission was denied. Type your update instead.':`Could not hear clearly (${e.error}). Please retry or type it.`; };
  recognition.onend=()=>{listening=false; $('#mic').classList.remove('recording'); if($('#transcript').value) $('#voiceState').textContent='Transcript ready to review';}; recognition.start();
}
$('#mic').onclick=()=>{ if(listening) recognition.stop(); else startRecognition(); };
$('#typeToggle').onclick=()=>{showTranscript($('#transcript').value); $('#transcript').focus();};
$('#transcript').oninput=()=>$('#analyse').disabled=!$('#transcript').value.trim();
$('#analyse').onclick=async()=>{try { current=await api('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript:$('#transcript').value})}); $('#reviewTranscript').value=current.transcript; $('#work').value=current.work; $('#area').value=current.area; $('#status').value=current.status; $('#materials').value=current.materials.map(m=>`${m.quantity} ${m.name}`).join(', '); $('#issueBox').hidden=!current.issue; $('#issueDescription').value=current.issue?.description||''; $('#review').hidden=false; $('#review').scrollIntoView({behavior:'smooth'}); } catch(e){toast(e.message)} };
$('#cancelReview').onclick=()=>{ $('#review').hidden=true; $('#transcript').value=''; $('#transcript').hidden=true; $('#analyse').disabled=true; };
$('#save').onclick=async()=>{const raw=$('#materials').value.trim(); const material=raw?raw.match(/(\d+(?:\.\d+)?)\s*(.*)/):null; const payload={transcript:$('#reviewTranscript').value,work:$('#work').value,area:$('#area').value,status:$('#status').value,materials:material?[{quantity:material[1],name:material[2]||'material'}]:[],issue:$('#issueBox').hidden?null:{description:$('#issueDescription').value,area:$('#area').value,owner:$('#issueOwner').value,due_date:$('#issueDate').value}}; try { const result=await api('/api/updates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); $('#review').hidden=true; $('#transcript').value=''; $('#transcript').hidden=true; $('#analyse').disabled=true; toast(result.issue?'Saved — follow-up created.':'Update saved to site history.'); await load(); } catch(e){toast(e.message)} };
async function resolveIssue(id) { const issue=dashboard.issues.find(i=>i.id==id); const note=prompt(`Resolution note for: ${issue.description}`,'Confirmed on site.'); if(note===null) return; try {await api(`/api/issues/${id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'Resolved',resolution_note:note})}); toast('Issue marked resolved.'); await load();}catch(e){toast(e.message)} }
$('#askButton').onclick=async()=>{const q=$('#question').value.trim(); if(!q)return; try {const x=await api(`/api/ask?q=${encodeURIComponent(q)}`); $('#answer').hidden=false; $('#answer').textContent=x.answer; $('#sources').textContent=`Based on ${x.sources.length} recent saved record(s).`; }catch(e){toast(e.message)}};
$('#question').onkeydown=e=>{if(e.key==='Enter')$('#askButton').click();};
$('#today').textContent=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(new Date()); load();
