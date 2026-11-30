const $ = selector => document.querySelector(selector);
let dashboard;
let current;
let recognition;
let recorder;
let audioUrl;
let selectedPhotos = [];
let selectedMatch;
let selectedIssue;
let askRecognition;

const esc = value => String(value || '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
const fmt = value => new Intl.DateTimeFormat('en-IN', {day:'numeric', month:'short', hour:'numeric', minute:'2-digit'}).format(new Date(value));
const projectId = () => Number($('#projectSelect').value || 1);

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 3000);
}

async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function syncState(message, offline = false) {
  $('#syncState').textContent = message;
  $('#syncDot').classList.toggle('offline', offline);
  $('#syncNow').hidden = !offline;
}

function savedQueue() {
  return JSON.parse(localStorage.getItem('kaamlog-unsynced') || '[]');
}

function queueUpdate(payload) {
  const queue = savedQueue();
  queue.push(payload);
  localStorage.setItem('kaamlog-unsynced', JSON.stringify(queue));
  syncState(`${queue.length} update${queue.length > 1 ? 's' : ''} saved locally`, true);
}

async function syncQueue() {
  const queue = savedQueue();
  if (!queue.length) return syncState('Saved locally and synced');
  if (!navigator.onLine) return toast('You are still offline. Your update remains saved on this device.');
  let sent = 0;
  for (const item of queue) {
    try { await api('/api/updates', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(item)}); sent += 1; } catch { break; }
  }
  localStorage.setItem('kaamlog-unsynced', JSON.stringify(queue.slice(sent)));
  const remaining = savedQueue().length;
  syncState(remaining ? `${remaining} update${remaining > 1 ? 's' : ''} saved locally` : 'Saved locally and synced', Boolean(remaining));
  if (sent) { toast(`${sent} saved update${sent > 1 ? 's' : ''} synced.`); await load(); }
}

function renderAreas(project) {
  const names = project.areas.map(area => area.name || area);
  const options = names.map(area => `<option>${esc(area)}</option>`).join('');
  $('#area').innerHTML = `<option value="">Select area or floor</option>${options}`;
  const savedArea = $('#activeArea').value || localStorage.getItem('kaamlog-active-area') || '';
  $('#activeArea').innerHTML = `<option value="">All areas</option>${options}`;
  if (names.includes(savedArea)) $('#activeArea').value = savedArea;
}

function render(data) {
  dashboard = data;
  const project = data.project;
  $('#projectName').textContent = project.name;
  $('#projectLocation').textContent = `${project.location} · ${new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(new Date())}`;
  if (!$('#projectSelect').options.length) {
    $('#projectSelect').innerHTML = data.projects.map(item => `<option value="${item.id}">${esc(item.name)}</option>`).join('');
  }
  $('#projectSelect').value = project.id;
  renderAreas(project);
  $('#progress').textContent = `${project.progress}%`;
  $('#progressBar').style.width = `${project.progress}%`;
  const open = data.issues.filter(issue => issue.status !== 'Resolved').length;
  const resolved = data.issues.filter(issue => issue.status === 'Resolved').length;
  const materials = data.updates.flatMap(update => update.materials).length;
  $('#stats').innerHTML = `<article><strong>${data.updates.length}</strong><span>site updates</span></article><article><strong>${open}</strong><span>open follow-ups</span></article><article><strong>${resolved}</strong><span>resolved</span></article><article><strong>${materials}</strong><span>material entries</span></article>`;
  $('#issues').innerHTML = data.issues.length ? data.issues.map(issue => {
    const overdue = issue.due_date && new Date(`${issue.due_date}T23:59:59`) < new Date() && issue.status !== 'Resolved';
    return `<article class="item issue-item"><div><span class="pill ${issue.status.toLowerCase().replaceAll(' ','-')}">${esc(issue.status)}</span><span class="priority ${issue.priority.toLowerCase()}">${esc(issue.priority)}</span><h3>${esc(issue.description)}</h3><p>${esc(issue.area || 'Area not specified')} · ${issue.owner ? `Owner: ${esc(issue.owner)}` : 'No owner yet'}${issue.due_date ? ` · <span class="${overdue ? 'overdue' : ''}">Follow up ${esc(issue.due_date)}</span>` : ''}</p>${issue.comments.length ? `<small>${issue.comments.length} comment${issue.comments.length > 1 ? 's' : ''} · Latest: ${esc(issue.comments[0].body)}</small>` : ''}</div><button class="issue-open secondary" data-id="${issue.id}">${issue.status === 'Resolved' ? 'View' : 'Update'}</button></article>`;
  }).join('') : '<p class="muted">No issues recorded.</p>';
  $('#updates').innerHTML = data.updates.map(update => `<article class="item"><div><span class="pill ${update.status.toLowerCase().replaceAll(' ','-')}">${esc(update.status)}</span><h3>${esc(update.work || 'Site update')}</h3><p>${esc(update.area || 'Area not specified')} · ${fmt(update.created_at)}</p><blockquote>“${esc(update.transcript)}”</blockquote>${update.materials.length ? `<small>Materials: ${update.materials.map(item => `${esc(item.quantity)} ${esc(item.name)}`).join(', ')}</small>` : ''}${update.attachments.length ? `<div class="saved-photos">${update.attachments.map(src => `<img src="${src}" alt="Site attachment">`).join('')}</div>` : ''}</div></article>`).join('');
  document.querySelectorAll('.issue-open').forEach(button => button.onclick = () => openIssue(Number(button.dataset.id)));
}

async function load() {
  render(await api(`/api/dashboard?project=${projectId()}`));
}

function resetCapture() {
  selectedPhotos = [];
  $('#photoPreview').innerHTML = '';
  $('#photos').value = '';
  $('#photoState').textContent = 'Up to 3 photos';
  $('#transcript').value = '';
  $('#transcript').hidden = true;
  $('#analyse').disabled = true;
  $('#replay').hidden = true;
  $('#retry').hidden = true;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null;
}

function showTranscript(value) {
  $('#transcript').hidden = false;
  $('#transcript').value = value;
  $('#analyse').disabled = !value.trim();
}

function stopRecording() {
  if (recognition) recognition.stop();
  if (recorder?.state === 'recording') recorder.stop();
  $('#stop').hidden = true;
}

async function startRecognition() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    $('#voiceState').textContent = 'Voice recognition is unavailable in this browser. Type your update instead.';
    $('#typeToggle').click();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:true});
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = event => chunks.push(event.data);
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      if (chunks.length) { audioUrl = URL.createObjectURL(new Blob(chunks,{type:'audio/webm'})); $('#replay').hidden = false; }
    };
    recorder.start();
  } catch {
    $('#voiceState').textContent = 'Microphone permission was denied. You can type your update instead.';
  }
  recognition = new Speech();
  recognition.lang = $('#language').value;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onstart = () => { $('#mic').classList.add('recording'); $('#stop').hidden = false; $('#voiceState').textContent = 'Listening… stop when you finish'; };
  recognition.onresult = event => { let text=''; for (let i=event.resultIndex; i<event.results.length; i+=1) text += event.results[i][0].transcript; showTranscript(text); };
  recognition.onerror = event => { $('#voiceState').textContent = event.error === 'not-allowed' ? 'Speech permission was denied. Type your update instead.' : `Could not hear clearly (${event.error}). Retry or type it.`; $('#retry').hidden = false; };
  recognition.onend = () => { $('#mic').classList.remove('recording'); $('#stop').hidden = true; if ($('#transcript').value) $('#voiceState').textContent = 'Transcript ready to review'; $('#retry').hidden = false; recognition = null; };
  recognition.start();
}

async function analyse() {
  try {
    current = await api('/api/extract', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({project_id:projectId(), transcript:$('#transcript').value})});
    $('#reviewTranscript').value = current.transcript;
    const first = current.items?.[0] || {activity:'Site work',area_text:'',status:'in_progress'};
    $('#work').value = first.activity;
    const extractedArea = [...$('#area').options].find(option => option.value.toLowerCase() === String(first.area_text || '').toLowerCase())?.value;
    $('#area').value = extractedArea || $('#activeArea').value || '';
    $('#status').value = ({completed:'Completed',pending:'Pending',blocked:'Pending',in_progress:'In progress'})[first.status] || 'In progress';
    $('#materials').value = current.materials.map(item => `${item.quantity} ${item.material_label || item.name}`).join(', ');
    const firstIssue=current.issues?.[0];
    $('#issueBox').hidden = !firstIssue;
    $('#issueDescription').value = firstIssue?.description || '';
    const uncertain = current.uncertain || [];
    $('#uncertain').hidden = !uncertain.length;
    $('#uncertain').textContent = uncertain.length ? `Please check: ${uncertain.map(item=>item.question||item).join(' ')}` : '';
    selectedMatch = current.matches?.[0];
    $('#matchBox').hidden = !selectedMatch;
    if (selectedMatch) $('#matchText').textContent = `Possible match: “${selectedMatch.description}” (${selectedMatch.status}). KaamLog will not close it unless you tick the confirmation below.`;
    $('#resolveMatch').checked = false;
    $('#resolutionWrap').hidden = true;
    $('#review').hidden = false;
    $('#review').scrollIntoView({behavior:'smooth'});
  } catch (error) { toast(error.message); }
}

function attachmentPayload() { return selectedPhotos.map(photo => photo.data); }

async function saveUpdate() {
  const raw = $('#materials').value.trim();
  const material = raw.match(/(\d+(?:\.\d+)?)\s*(.*)/);
  const wantsResolve = $('#resolveMatch').checked;
  const payload = {
    project_id: projectId(), transcript: $('#reviewTranscript').value, work: $('#work').value,
    area: $('#area').value, status: $('#status').value,
    materials: material ? [{quantity:material[1], name:material[2] || 'material'}] : [],
    attachments: attachmentPayload(),
    issue: $('#issueBox').hidden ? null : {description:$('#issueDescription').value,area:$('#area').value,owner:$('#issueOwner').value,priority:$('#issuePriority').value,due_date:$('#issueDate').value},
    resolve_issue_id: wantsResolve ? selectedMatch?.id : null,
    resolution_note: wantsResolve ? $('#resolutionNote').value : ''
  };
  if (current?.items?.length) {
    payload.items=current.items.map((item,index)=>index===0?{...item,activity:$('#work').value,area_text:$('#area').value,status:$('#status').value.toLowerCase().replace(' ','_'),note:$('#reviewTranscript').value}:item);
    payload.materials=current.materials;
    payload.issues=(current.issues||[]).map((item,index)=>index===0?{...item,description:$('#issueDescription').value,area_text:$('#area').value,owner:$('#issueOwner').value,priority:$('#issuePriority').value,due_date:$('#issueDate').value}:item);
  }
  if (wantsResolve && !payload.resolution_note.trim()) return toast('Add a resolution note before closing the issue.');
  if (!navigator.onLine) { queueUpdate(payload); $('#review').hidden=true; resetCapture(); return toast('Offline: the confirmed update is saved on this device.'); }
  try {
    const result = await api('/api/updates', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    $('#review').hidden = true; resetCapture();
    toast(result.resolved ? 'Update saved and issue resolved.' : result.issue ? 'Saved — follow-up created.' : 'Update saved to site history.');
    await load();
  } catch (error) { queueUpdate(payload); $('#review').hidden=true; resetCapture(); toast('Connection failed. The confirmed update is saved locally.'); }
}

async function ask() {
  const question = $('#question').value.trim();
  if (!question) return;
  try {
    const result = await api(`/api/ask?project=${projectId()}&q=${encodeURIComponent(question)}`);
    $('#answer').hidden = false;
    $('#answer').textContent = result.answer;
    $('#sources').innerHTML = result.sources.length ? `Supporting records: ${result.sources.map(source => `${fmt(source.created_at)} - “${esc(source.transcript)}”`).join(' · ')}` : 'No supporting record found.';
  } catch (error) { toast(error.message); }
}

function askByVoice() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { $('#askVoiceState').textContent = 'Voice questions are unavailable here. Type your question instead.'; return; }
  if (askRecognition) { askRecognition.stop(); return; }
  askRecognition = new Speech();
  askRecognition.lang = $('#language').value;
  askRecognition.interimResults = false;
  askRecognition.onstart = () => { $('#askMic').classList.add('recording'); $('#askVoiceState').textContent = 'Listening for your question…'; };
  askRecognition.onresult = event => { $('#question').value = event.results[0][0].transcript; ask(); };
  askRecognition.onerror = event => { $('#askVoiceState').textContent = `Could not hear the question (${event.error}). Please type it.`; };
  askRecognition.onend = () => { $('#askMic').classList.remove('recording'); if (!$('#askVoiceState').textContent.includes('Could not')) $('#askVoiceState').textContent = $('#question').value ? 'Question transcribed.' : ''; askRecognition = null; };
  askRecognition.start();
}

function openIssue(id) {
  selectedIssue = dashboard.issues.find(issue => issue.id === id);
  $('#dialogTitle').textContent = selectedIssue.description;
  $('#dialogMeta').textContent = `${selectedIssue.area || 'No area'} · Created ${fmt(selectedIssue.created_at)}`;
  $('#dialogStatus').value = selectedIssue.status;
  $('#dialogOwner').value = selectedIssue.owner || '';
  $('#dialogPriority').value = selectedIssue.priority || 'Medium';
  $('#dialogDue').value = selectedIssue.due_date || '';
  $('#dialogResolution').value = selectedIssue.resolution_note || '';
  $('#comments').innerHTML = selectedIssue.comments.length ? selectedIssue.comments.map(comment => `<p><small>${fmt(comment.created_at)}</small><br>${esc(comment.body)}</p>`).join('') : '<p class="muted">No comments yet.</p>';
  $('#issueDialog').showModal();
}

async function updateIssue() {
  const payload = {status:$('#dialogStatus').value,owner:$('#dialogOwner').value,priority:$('#dialogPriority').value,due_date:$('#dialogDue').value,resolution_note:$('#dialogResolution').value};
  if (payload.status === 'Resolved' && !payload.resolution_note.trim()) return toast('Add a resolution note before closing this issue.');
  try { await api(`/api/issues/${selectedIssue.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); $('#issueDialog').close(); toast('Issue updated.'); await load(); } catch(error) { toast(error.message); }
}

async function addComment() {
  const body = $('#commentBody').value.trim(); if (!body) return;
  try { await api(`/api/issues/${selectedIssue.id}/comments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})}); $('#commentBody').value=''; await load(); openIssue(selectedIssue.id); } catch(error) { toast(error.message); }
}

$('#mic').onclick = startRecognition;
$('#stop').onclick = stopRecording;
$('#replay').onclick = () => audioUrl && new Audio(audioUrl).play();
$('#retry').onclick = () => { resetCapture(); startRecognition(); };
$('#typeToggle').onclick = () => { $('#transcript').hidden=false; $('#transcript').focus(); };
$('#transcript').oninput = () => { $('#analyse').disabled=!$('#transcript').value.trim(); };
$('#analyse').onclick = analyse;
$('#cancelReview').onclick = () => { $('#review').hidden=true; resetCapture(); };
$('#save').onclick = saveUpdate;
$('#resolveMatch').onchange = event => { $('#resolutionWrap').hidden=!event.target.checked; };
$('#askButton').onclick = ask;
$('#askMic').onclick = askByVoice;
$('#question').onkeydown = event => { if (event.key === 'Enter') ask(); };
$('#projectSelect').onchange = load;
$('#activeArea').onchange = () => { localStorage.setItem('kaamlog-active-area', $('#activeArea').value); };
$('#role').value = localStorage.getItem('kaamlog-role') || 'field';
$('#role').onchange = () => { localStorage.setItem('kaamlog-role', $('#role').value); toast($('#role').value === 'owner' ? 'Owner view selected. Ask KaamLog for project status.' : 'Field contributor view selected. Record the site update.'); };
$('#syncNow').onclick = syncQueue;
$('#updateIssue').onclick = updateIssue;
$('#addComment').onclick = addComment;
$('#photos').onchange = async event => {
  const files = [...event.target.files].slice(0,3);
  selectedPhotos = await Promise.all(files.map(file => new Promise(resolve => { const reader=new FileReader(); reader.onload=()=>resolve({name:file.name,data:reader.result}); reader.readAsDataURL(file); })));
  $('#photoState').textContent = selectedPhotos.length ? `${selectedPhotos.length} photo${selectedPhotos.length > 1 ? 's' : ''} attached` : 'Up to 3 photos';
  $('#photoPreview').innerHTML = selectedPhotos.map(photo => `<img src="${photo.data}" alt="${esc(photo.name)}">`).join('');
};
window.addEventListener('online', syncQueue);
window.addEventListener('offline', () => syncState('Offline - confirmed updates stay on this device', true));
syncState(navigator.onLine ? 'Saved locally and synced' : 'Offline - confirmed updates stay on this device', !navigator.onLine);
$('#activeArea').value = localStorage.getItem('kaamlog-active-area') || '';
load();
