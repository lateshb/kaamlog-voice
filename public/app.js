const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
let dashboard=null, draft=null, recognition=null, askRecognition=null, mediaRecorder=null, mediaStream=null, audioChunks=[], audioUrl=null, photos=[], selectedMatch=null, selectedIssue=null, syncingQueue=false;
const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt = value => { const d=new Date(value); return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(d); };
const pid = () => Number($('#projectSelect').value || 1);
function toast(message){ const node=$('#toast'); node.textContent=message; node.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>node.classList.remove('show'),3200); }
async function api(url,options={}){ const response=await fetch(url,options); const data=await response.json().catch(()=>({error:'Server returned an invalid response'})); if(!response.ok) throw new Error(data.error||`Request failed (${response.status})`); return data; }
function setBusy(button,busy,label){ if(!button.dataset.label) button.dataset.label=button.textContent; button.disabled=busy; button.textContent=busy?label:button.dataset.label; }
function setSync(text,offline=false){ $('#syncState').textContent=text; $('#syncDot').classList.toggle('offline',offline); $('#syncNow').hidden=!offline; }
function queueRead(){ try{return JSON.parse(localStorage.getItem('kaamlog-unsynced')||'[]')}catch{return[]} }
function queueWrite(q){localStorage.setItem('kaamlog-unsynced',JSON.stringify(q));setSync(q.length?`${q.length} update(s) waiting to sync`:'Saved locally and synced',q.length>0)}
async function syncQueue(){
 if(syncingQueue)return;
 syncingQueue=true;
 try{
  let q=queueRead();
  if(!q.length){setSync('Saved locally and synced');return}
  if(!navigator.onLine){setSync(`${q.length} update(s) waiting to sync`,true);return toast('Offline. Updates remain safely queued on this device.')}
  let sent=0;
  for(const item of q){
   try{await api('/api/updates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});sent++}
   catch(e){toast(`Sync paused: ${e.message}`);break}
  }
  queueWrite(q.slice(sent));
  if(sent){toast(`${sent} update(s) synced`);await load()}
 }finally{syncingQueue=false}
}
function namesForAreas(){return dashboard?.areas||dashboard?.project?.areas||[]}
function renderOwnerOverview(data){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const open=data.issues.filter(issue=>issue.status!=='Resolved');
 const overdue=open.filter(issue=>issue.due_date&&issue.due_date<today);
 const unowned=open.filter(issue=>!issue.owner||!issue.due_date);
 const recent=data.updates.filter(update=>Date.now()-new Date(update.created_at).getTime()<=7*86400000);
 $('#ownerMetrics').innerHTML=[
  [open.length,'active follow-ups'],[overdue.length,'overdue'],[unowned.length,'need owner/date'],[recent.length,'updates in last 7 days']
 ].map(([value,label])=>`<article><strong>${value}</strong><span>${label}</span></article>`).join('');
 const attention=open.filter(issue=>overdue.includes(issue)||unowned.includes(issue)).slice(0,5);
 $('#ownerAlerts').innerHTML=attention.length?attention.map(issue=>`<article class="owner-alert"><div><strong>${esc(issue.description)}</strong><p>${esc(issue.area||'Area not specified')} · ${issue.owner?'Owner: '+esc(issue.owner):'Owner not assigned'} · ${issue.due_date?'Due '+esc(issue.due_date):'No follow-up date'}</p></div><span class="pill ${overdue.includes(issue)?'overdue':'pending'}">${overdue.includes(issue)?'Overdue':'Needs attention'}</span></article>`).join(''):'<p class="muted">No overdue or incomplete follow-up assignments recorded.</p>';
}
function applyRole(){
 const owner=$('#role').value==='owner';
 document.body.classList.toggle('owner-mode',owner);
 $('#ownerOverview').hidden=!owner;
 $('#roleHint').textContent=owner?'Owner view: review progress, open follow-ups and source-backed project updates.':'Field view: record a site update, confirm extracted details and save.';
}
function render(data){dashboard=data;const p=data.project;$('#projectName').textContent=p.name;$('#projectLocation').textContent=p.location;
 if(!$('#projectSelect').options.length)$('#projectSelect').innerHTML=data.projects.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('');
 const previousArea=$('#activeArea').value||localStorage.getItem('kaamlog-active-area')||'';$('#projectSelect').value=p.id;const names=namesForAreas().map(x=>x.name||x);$('#activeArea').innerHTML='<option value="">All areas</option>'+names.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');$('#activeArea').value=names.includes(previousArea)?previousArea:'';
 $('#progress').textContent=`${Number(p.progress)||0}%`;$('#progressBar').style.width=`${Math.max(0,Math.min(100,Number(p.progress)||0))}%`;
 renderOwnerOverview(data);applyRole();
 const open=data.issues.filter(i=>i.status!=='Resolved').length;const resolved=data.issues.length-open;const materialCount=data.updates.reduce((n,u)=>n+(u.material_logs?.length||u.materials?.length||0),0);
 $('#stats').innerHTML=`<article><strong>${data.updates.length}</strong><span>site updates</span></article><article><strong>${open}</strong><span>open follow-ups</span></article><article><strong>${resolved}</strong><span>resolved</span></article><article><strong>${materialCount}</strong><span>material records</span></article>`;
 $('#issues').innerHTML=data.issues.length?data.issues.map(i=>`<article class="item issue-item"><div><span class="pill ${i.status.toLowerCase().replaceAll(' ','-')}">${esc(i.status)}</span><span class="priority ${esc(i.priority.toLowerCase())}">${esc(i.priority)}</span><h3>${esc(i.description)}</h3><p>${esc(i.area||'Area not specified')} · ${i.owner?'Owner: '+esc(i.owner):'Owner not assigned'} ${i.due_date?'· Follow-up '+esc(i.due_date):''}</p></div><button class="secondary issue-open" data-id="${i.id}">Manage</button></article>`).join(''):'<p class="muted">No follow-ups recorded.</p>';
 const filter=$('#activeArea').value;const updates=data.updates.filter(u=>!filter||u.area===filter||(u.items||[]).some(x=>x.area_text===filter));$('#updates').innerHTML=updates.length?updates.map(u=>`<article class="item update-card" data-update-id="${u.id}"><div><div><span class="pill ${String(u.status||'').toLowerCase().replaceAll(' ','-')}">${esc(u.status||'Recorded')}</span><small> · ${fmt(u.created_at)}</small></div><h3>${esc(u.work||'Site update')}</h3><p>${esc(u.area||'Area not specified')}</p><blockquote>“${esc(u.transcript)}”</blockquote>${(u.items||[]).length?'<ul class="record-items">'+u.items.map(x=>`<li>${esc(x.activity)} — ${esc(x.status.replaceAll('_',' '))}${x.area_text?' · '+esc(x.area_text):''}</li>`).join('')+'</ul>':''}${(u.material_logs||[]).length?'<small>Materials: '+u.material_logs.map(m=>`${esc(m.quantity||'Qty not stated')} ${esc(m.unit||'')} ${esc(m.material_label||m.material_key)} (${esc(m.direction||'recorded')})`).join('; ')+'</small>':''}${(u.attachments||[]).length?'<div class="saved-photos">'+u.attachments.map(src=>`<img src="${src}" alt="Site evidence">`).join('')+'</div>':''}</div></article>`).join(''):'<p class="muted">No updates for this area yet.</p>';
 $$('.issue-open').forEach(b=>b.addEventListener('click',()=>openIssue(Number(b.dataset.id))));
}
async function load(options={}) {
  try {
    const data=await api('/api/dashboard?project='+pid());
    if(options.clearAreaFilter){ $('#activeArea').value=''; localStorage.removeItem('kaamlog-active-area'); }
    render(data);
    return data;
  } catch(e) { toast('Could not load project: '+e.message); return null; }
}
function resetCapture(){
 if(recognition){try{recognition.stop()}catch{};recognition=null}
 if(mediaRecorder){const recorder=mediaRecorder;recorder.onstop=null;try{if(recorder.state!=='inactive')recorder.stop()}catch{};mediaRecorder=null}
 if(mediaStream){mediaStream.getTracks().forEach(track=>track.stop());mediaStream=null}
 audioChunks=[];
 photos=[];$('#photoPreview').innerHTML='';$('#photos').value='';$('#photoState').textContent='Optional site photos';
 $('#transcript').value='';$('#transcript').hidden=true;$('#analyse').disabled=true;$('#replay').hidden=true;$('#retry').hidden=true;
 if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=null;
 $('#voiceState').textContent='Tap the microphone or type a site update.';$('#mic').classList.remove('recording');$('#stop').hidden=true;
}
function showTranscript(value){$('#transcript').hidden=false;$('#transcript').value=value;$('#analyse').disabled=!value.trim();if(value.trim())$('#voiceState').textContent='Transcript captured. Review the words, then structure the update.';}
function stopRecording(){try{recognition?.stop()}catch{};if(mediaRecorder?.state==='recording')mediaRecorder.stop();$('#stop').hidden=true;$('#mic').classList.remove('recording');}
async function startRecognition(){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!window.isSecureContext&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1'){
  $('#voiceState').textContent='Microphone access requires HTTPS (or localhost). Type the update below; saving and extraction still work.';
  $('#transcript').hidden=false;$('#transcript').focus();return;
 }
 if(recognition||mediaRecorder?.state==='recording')return;
 resetAudioOnly();
 let audioStarted=false;
 if(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder){
  try{
   mediaStream=await navigator.mediaDevices.getUserMedia({audio:true});
   audioChunks=[];
   const recorder=new MediaRecorder(mediaStream);
   mediaRecorder=recorder;
   recorder.ondataavailable=event=>{if(event.data&&event.data.size)audioChunks.push(event.data)};
   recorder.onstop=()=>{
    const blob=new Blob(audioChunks,{type:recorder.mimeType||audioChunks[0]?.type||'audio/webm'});
    if(blob.size){if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(blob);$('#replay').hidden=false;}
    audioChunks=[];
    if(mediaStream){mediaStream.getTracks().forEach(track=>track.stop());mediaStream=null}
    if(mediaRecorder===recorder)mediaRecorder=null;
    if(!recognition){$('#stop').hidden=true;$('#mic').classList.remove('recording');if(blob.size)$('#voiceState').textContent='Audio captured. Replay it or review the transcript before structuring.'}
   };
   recorder.onerror=()=>$('#voiceState').textContent='Audio recording had a problem. You can still type the update.';
   recorder.start();audioStarted=true;
  }catch(error){
   if(mediaStream){mediaStream.getTracks().forEach(track=>track.stop());mediaStream=null}
   $('#voiceState').textContent='Audio replay is unavailable: '+error.message;
  }
 }
 if(!Speech){
  $('#transcript').hidden=false;$('#transcript').focus();
  $('#mic').classList.toggle('recording',audioStarted);$('#stop').hidden=!audioStarted;
  $('#voiceState').textContent=audioStarted?'Recording audio for replay. Speech-to-text is unavailable in this browser; stop and type the transcript.':'Speech recognition and audio recording are unavailable. Type the update instead.';
  return;
 }
 recognition=new Speech();recognition.lang=$('#language').value;recognition.interimResults=true;recognition.continuous=true;
 let finalText='';
 recognition.onstart=()=>{$('#mic').classList.add('recording');$('#stop').hidden=false;$('#voiceState').textContent=audioStarted?'Recording and transcribing… speak naturally, then press Stop.':'Listening… speak naturally. Press Stop when finished.'};
 recognition.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)finalText+=r[0].transcript+' ';else interim+=r[0].transcript}showTranscript((finalText+interim).trim())};
 recognition.onerror=e=>{
  $('#voiceState').textContent=e.error==='not-allowed'?'Microphone permission denied. Allow access or type the update.':`Speech recognition error: ${e.error}. You can retry or type the update.`;
  $('#retry').hidden=false;
  if(!audioStarted)$('#stop').hidden=true;
 };
 recognition.onend=()=>{
  if(!mediaRecorder||mediaRecorder.state!=='recording'){$('#mic').classList.remove('recording');$('#stop').hidden=true}
  if($('#transcript').value.trim())$('#voiceState').textContent=mediaRecorder?.state==='recording'?'Transcript captured. Press Stop to finish the audio clip.':'Capture complete. Check the transcript before structuring it.';
  else if(!$('#voiceState').textContent.includes('denied'))$('#voiceState').textContent='No words captured. Retry or type the update.';
  $('#retry').hidden=false;recognition=null;
 };
 try{recognition.start()}catch(error){
  recognition=null;
  if(!audioStarted){$('#mic').classList.remove('recording');$('#stop').hidden=true}
  toast('Could not start speech recognition: '+error.message);
 }
}
function resetAudioOnly(){if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null}$('#replay').hidden=true}
function renderReview(){$('#reviewTranscript').value=draft.transcript||$('#transcript').value||'';const areaOptions=namesForAreas().map(a=>a.name||a);const items=draft.items||[];$('#reviewItems').innerHTML=items.length?items.map((item,i)=>`<article class="review-item" data-index="${i}"><div class="review-item-head"><strong>Work item ${i+1}</strong><button type="button" class="text-link remove-item" data-index="${i}">Remove</button></div><div class="field-grid"><label>Activity<input class="item-activity" value="${esc(item.activity)}"></label><label>Area / floor<select class="item-area"><option value="">Not specified</option>${areaOptions.map(a=>`<option ${item.area_text===a?'selected':''}>${esc(a)}</option>`).join('')}<option ${item.area_text&&!areaOptions.includes(item.area_text)?'selected':''}>${esc(item.area_text&&!areaOptions.includes(item.area_text)?item.area_text:'')}</option></select></label><label>Status<select class="item-status">${[['completed','Completed'],['in_progress','In progress'],['pending','Pending'],['blocked','Blocked']].map(([v,l])=>`<option value="${v}" ${item.status===v?'selected':''}>${l}</option>`).join('')}</select></label><label>Trade<input class="item-trade" value="${esc(item.trade||'')}" placeholder="e.g. civil, plumbing"></label></div><label>Evidence / note<input class="item-note" value="${esc(item.note||'')}"></label></article>`).join(''):'<p class="uncertain">No clear work activity was detected. Your original words are preserved. Add a work item below or save as a site note.</p>';
 $$('#reviewItems .remove-item').forEach(b=>b.onclick=()=>{draft.items.splice(Number(b.dataset.index),1);renderReview()});
 $('#materialReview').innerHTML=(draft.materials||[]).length?'<p class="subhead">Materials mentioned in the update</p>'+draft.materials.map((m,i)=>`<article class="material-row" data-index="${i}"><div><strong>${esc(m.material_label)}</strong><small>${esc(m.direction)} · ${esc(m.area_text||'Area not specified')}</small></div><div class="material-fields"><label>Quantity<input class="mat-qty" value="${esc(m.quantity)}" placeholder="Not stated"></label><label>Unit<input class="mat-unit" value="${esc(m.unit)}" placeholder="Unit"></label></div><button class="text-link remove-material" data-index="${i}" type="button">Remove</button></article>`).join(''):'<p class="muted">No materials detected. This section stays empty unless materials are actually mentioned.</p>';
 $$('#materialReview .remove-material').forEach(b=>b.onclick=()=>{draft.materials.splice(Number(b.dataset.index),1);renderReview()});
 $('#issueReview').innerHTML=(draft.issues||[]).length?draft.issues.map((issue,i)=>`<article class="issue-draft" data-index="${i}"><div class="review-item-head"><strong>Possible blocker ${i+1}</strong><button type="button" class="text-link remove-issue" data-index="${i}">Remove</button></div><label>What is blocked?<input class="issue-desc" value="${esc(issue.description)}"></label><div class="field-grid"><label>Area<input class="issue-area" value="${esc(issue.area_text||'')}"></label><label>Owner (optional)<input class="issue-owner" value="${esc(issue.owner_suggestion||'')}" placeholder="Assign only if known"></label><label>Priority<select class="issue-priority"><option ${issue.priority==='Low'?'selected':''}>Low</option><option ${issue.priority==='Medium'?'selected':''}>Medium</option><option ${issue.priority==='High'?'selected':''}>High</option></select></label><label>Follow-up date<input type="date" class="issue-due" value="${esc(issue.due_date||'')}"></label></div></article>`).join(''):'<p class="muted">No blocker detected. You can add one only when the update describes a real dependency, delay or issue.</p>';
 $$('#issueReview .remove-issue').forEach(b=>b.onclick=()=>{draft.issues.splice(Number(b.dataset.index),1);renderReview()});
 const matches=draft.matches||[];$('#matchReview').hidden=!matches.length;$('#matchReview').innerHTML=matches.length?'<strong>Possible existing issue match</strong>'+matches.map(m=>`<label class="match-choice"><input type="radio" name="matchIssue" value="${m.id}"> ${esc(m.description)} <small>(${esc(m.status)})</small></label>`).join('')+'<label class="inline-check"><input id="confirmResolution" type="checkbox"> I confirm this update resolves the selected issue</label><label>Resolution note<textarea id="resolutionNote" placeholder="Describe what changed"></textarea></label>':'';
 const resolutionCheck=$('#confirmResolution');if(resolutionCheck){const note=$('#resolutionNote');note.disabled=true;resolutionCheck.addEventListener('change',()=>{note.disabled=!resolutionCheck.checked;if(resolutionCheck.checked)note.focus()})}
 $('#uncertain').hidden=!(draft.uncertain||[]).length;$('#uncertain').innerHTML=(draft.uncertain||[]).map(u=>`<p>Check: ${esc(u.question||u.field)}</p>`).join('');
 $('#review').hidden=false;$('#review').scrollIntoView({behavior:'smooth',block:'start'});
}
function readReview(){const items=$$('#reviewItems .review-item').map(card=>{const i=Number(card.dataset.index),base=draft.items[i];return {...base,activity:$('.item-activity',card).value.trim(),area_text:$('.item-area',card).value, status:$('.item-status',card).value,trade:$('.item-trade',card).value.trim(),note:$('.item-note',card).value.trim()}}).filter(x=>x.activity);
 const materials=$$('#materialReview .material-row').map(card=>{const i=Number(card.dataset.index),base=draft.materials[i];return {...base,quantity:$('.mat-qty',card).value.trim(),unit:$('.mat-unit',card).value.trim()}});
 const issues=$$('#issueReview .issue-draft').map(card=>{const i=Number(card.dataset.index),base=draft.issues[i];return {...base,description:$('.issue-desc',card).value.trim(),area_text:$('.issue-area',card).value.trim(),owner:$('.issue-owner',card).value.trim(),priority:$('.issue-priority',card).value,due_date:$('.issue-due',card).value}}).filter(x=>x.description);
 return {items,materials,issues};}
async function analyse(){const transcript=$('#transcript').value.trim();if(!transcript)return toast('Record or type an update first.');const button=$('#analyse');setBusy(button,true,'Structuring…');try{draft=await api('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:pid(),transcript})});draft.transcript=transcript;$('#reviewTranscript').value=transcript;renderReview()}catch(e){toast('Could not structure update: '+e.message)}finally{setBusy(button,false)}}
function payloadForSave(){const values=readReview();const clientId=draft.client_id||(draft.client_id=(crypto.randomUUID?crypto.randomUUID():'kl-'+Date.now()+'-'+Math.random().toString(36).slice(2)));if($('#confirmResolution')?.checked){const id=Number($('input[name="matchIssue"]:checked')?.value);if(!id)return {error:'Select the issue you intend to resolve.'};if(!$('#resolutionNote').value.trim())return {error:'Add a resolution note before resolving an issue.'};return {payload:{project_id:pid(),client_id:clientId,transcript:$('#reviewTranscript').value,items:values.items,materials:values.materials,issues:values.issues,attachments:photos.map(p=>p.data),resolve_issue_id:id,resolution_note:$('#resolutionNote').value.trim(),work:values.items.map(i=>i.activity).join('; '),area:values.items.map(i=>i.area_text).filter(Boolean).join(', '),status:values.items.length&&values.items.every(i=>i.status==='completed')?'Completed':'In progress'}}}
 return {payload:{project_id:pid(),client_id:clientId,transcript:$('#reviewTranscript').value,items:values.items,materials:values.materials,issues:values.issues,attachments:photos.map(p=>p.data),work:values.items.map(i=>i.activity).join('; '),area:values.items.map(i=>i.area_text).filter(Boolean).join(', '),status:values.items.length&&values.items.every(i=>i.status==='completed')?'Completed':values.items.some(i=>i.status==='blocked'||i.status==='pending')?'Pending':'In progress'}}}
async function saveUpdate(){
  if(!draft)return toast('Review an update before saving.');
  const result=payloadForSave();
  if(result.error)return toast(result.error);
  const button=$('#save');
  setBusy(button,true,'Saving…');
  try {
    const saved=await api('/api/updates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result.payload)});
    $('#review').hidden=true;
    resetCapture();
    draft=null;
    // Clear an old area filter so it cannot hide the newly saved record.
    const refreshed=await load({clearAreaFilter:true});
    const savedId=Number(saved.id);
    const visible=refreshed?.updates?.some(update=>Number(update.id)===savedId);
    if(!visible){
      $('#savedBanner').hidden=false;
      $('#savedBanner').textContent='Saved successfully, but the journal could not verify the new record. Refresh the project to check it.';
      toast('Saved, but journal refresh could not confirm the record.');
      return;
    }
    $('#savedBanner').hidden=false;
    $('#savedBanner').textContent='Saved to '+dashboard.project.name+'. '+(saved.issue?'Follow-up created. ':'')+(saved.resolved?'Issue marked resolved.':'');
    const card=$('[data-update-id="'+savedId+'"]');
    if(card){ card.classList.add('just-saved'); card.scrollIntoView({behavior:'smooth',block:'center'}); }
    toast('Update saved and shown in the project journal.');
  } catch(e) {
    const networkFailure=!navigator.onLine||e.name==='TypeError'||/failed to fetch|networkerror/i.test(e.message);
    if(networkFailure){
      const q=queueRead();q.push(result.payload);queueWrite(q);
      $('#review').hidden=true;draft=null;resetCapture();
      toast('Connection failed: confirmed update queued on this device for safe retry.');
    }else{toast('Save failed: '+e.message);}
  } finally { setBusy(button,false); }
}
function openIssue(id){
 selectedIssue=dashboard.issues.find(x=>x.id===id);if(!selectedIssue)return;
 $('#dialogTitle').textContent=selectedIssue.description;
 $('#dialogMeta').textContent=`${selectedIssue.area||'Area not specified'} · Created ${fmt(selectedIssue.created_at)}`;
 $('#dialogStatus').value=selectedIssue.status;$('#dialogOwner').value=selectedIssue.owner||'';
 $('#dialogPriority').value=selectedIssue.priority||'Medium';$('#dialogDue').value=selectedIssue.due_date||'';
 $('#dialogResolution').value=selectedIssue.resolution_note||'';
 const labels={created:'Follow-up created',assigned:'Owner assigned or changed',priority_changed:'Priority changed',due_date_changed:'Follow-up date changed',status_changed:'Status changed',resolved:'Marked resolved',resolution_note_added:'Resolution note updated',follow_up:'Follow-up recorded',comment:'Comment'};
 const timeline=selectedIssue.timeline||[
  ...(selectedIssue.events||[]).map(item=>({...item,entry_type:'event'})),
  ...(selectedIssue.comments||[]).map(item=>({...item,type:'comment',entry_type:'comment'}))
 ];
 $('#comments').innerHTML=timeline.length?timeline.map(item=>{
  const label=item.entry_type==='comment'?'Comment':(labels[item.type]||'Issue updated');
  const body=item.body||[item.from_value,item.to_value].filter(Boolean).join(' → ')||'Activity recorded';
  return `<article class="timeline-item"><div><strong>${esc(label)}</strong><small>${fmt(item.created_at)}</small></div><p>${esc(body)}</p></article>`;
 }).join(''):'<p class="muted">No activity has been recorded yet.</p>';
 $('#issueDialog').showModal();
}
async function updateIssue(){if(!selectedIssue)return;const input={status:$('#dialogStatus').value,owner:$('#dialogOwner').value,priority:$('#dialogPriority').value,due_date:$('#dialogDue').value,resolution_note:$('#dialogResolution').value};if(input.status==='Resolved'&&!input.resolution_note.trim())return toast('A resolution note is required.');try{await api(`/api/issues/${selectedIssue.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});$('#issueDialog').close();await load();toast('Issue updated.')}catch(e){toast(e.message)}}
async function addComment(){const body=$('#commentBody').value.trim();if(!body||!selectedIssue)return;try{await api(`/api/issues/${selectedIssue.id}/comments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})});$('#commentBody').value='';await load();openIssue(selectedIssue.id)}catch(e){toast(e.message)}}
async function ask(){const q=$('#question').value.trim();if(!q)return;setBusy($('#askButton'),true,'Searching…');try{const result=await api(`/api/ask?project=${pid()}&q=${encodeURIComponent(q)}`);$('#answer').hidden=false;$('#answer').textContent=result.answer;$('#sources').textContent=result.sources?.length?'Based on: '+result.sources.map(s=>fmt(s.created_at)+' — '+s.transcript).join(' | '):'No supporting saved update found.'}catch(e){toast(e.message)}finally{setBusy($('#askButton'),false)}}
function askByVoice(){const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){$('#askVoiceState').textContent='Speech recognition unavailable. Type the question.';return}if(askRecognition){askRecognition.stop();return}askRecognition=new Speech();askRecognition.lang=$('#language').value;askRecognition.interimResults=false;askRecognition.onstart=()=>$('#askVoiceState').textContent='Listening…';askRecognition.onresult=e=>{$('#question').value=e.results[0][0].transcript;ask()};askRecognition.onerror=e=>$('#askVoiceState').textContent='Could not capture question: '+e.error;askRecognition.onend=()=>{askRecognition=null;$('#askVoiceState').textContent=''};askRecognition.start()}
$('#addWorkItem').addEventListener('click',()=>{if(!draft)return toast('Structure an update first.');draft.items.push({activity:'',trade:'other',area_id:null,area_text:'',status:'in_progress',note:$('#reviewTranscript').value,confidence:{activity:'missing',area:'missing',status:'missing'}});renderReview()});
$('#mic').addEventListener('click',startRecognition);$('#stop').addEventListener('click',stopRecording);$('#retry').addEventListener('click',()=>{resetCapture();startRecognition()});$('#replay').addEventListener('click',()=>audioUrl&&new Audio(audioUrl).play());
$('#typeToggle').addEventListener('click',()=>{$('#transcript').hidden=false;$('#transcript').focus()});$('#transcript').addEventListener('input',()=>{$('#analyse').disabled=!$('#transcript').value.trim()});$('#analyse').addEventListener('click',analyse);
$('#cancelReview').addEventListener('click',()=>{$('#review').hidden=true;draft=null;resetCapture()});$('#save').addEventListener('click',saveUpdate);$('#projectSelect').addEventListener('change',load);$('#activeArea').addEventListener('change',()=>{localStorage.setItem('kaamlog-active-area',$('#activeArea').value);render(dashboard)});
$('#askButton').addEventListener('click',ask);$('#question').addEventListener('keydown',e=>{if(e.key==='Enter')ask()});$('#askMic').addEventListener('click',askByVoice);$('#syncNow').addEventListener('click',syncQueue);$('#updateIssue').addEventListener('click',updateIssue);$('#addComment').addEventListener('click',addComment);
$('#photos').addEventListener('change',async e=>{const files=[...e.target.files].slice(0,3);photos=await Promise.all(files.map(f=>new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve({name:f.name,data:reader.result});reader.readAsDataURL(f)})));$('#photoState').textContent=photos.length?`${photos.length} photo(s) attached`:'Optional site photos';$('#photoPreview').innerHTML=photos.map(p=>`<img src="${p.data}" alt="${esc(p.name)}">`).join('')});
$('#role').addEventListener('change',()=>{localStorage.setItem('kaamlog-role',$('#role').value);applyRole();toast($('#role').value==='owner'?'Owner view selected.':'Field view selected.')});
$('#role').value=localStorage.getItem('kaamlog-role')==='owner'?'owner':'field';applyRole();
window.addEventListener('online',syncQueue);window.addEventListener('offline',()=>setSync('Offline. Confirmed records will wait on this device.',true));
setSync(navigator.onLine?'Connected':'Offline',!navigator.onLine);load();syncQueue();
