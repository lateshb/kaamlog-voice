const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const app=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
test('every static DOM id referenced by the app exists in the HTML',()=>{
  const refs=[...app.matchAll(/\$\(['"]#([A-Za-z][\w-]*)['"]\)/g)].map(match=>match[1]);
  const dynamic=new Set(['confirmResolution','resolutionNote']);
  const missing=[...new Set(refs)].filter(id=>!dynamic.has(id)&&!html.includes('id="'+id+'"'));
  assert.deepEqual(missing,[]);
});
test('review form has a manual work-item fallback and no dead control selectors',()=>{
  assert.match(html,/id="addWorkItem"/);
  assert.doesNotMatch(app,/#resolveIssueToggle|#resolutionFields|#areaFilter/);
  assert.doesNotMatch(html,/id="materials"/);
});

test('review panel is populated with the captured transcript before save',()=>{
  assert.match(app,/\$\('#reviewTranscript'\)\.value=draft\.transcript/);
  assert.match(app,/draft\.transcript=transcript;\$\('#reviewTranscript'\)\.value=transcript/);
});

test('successful save clears area filters and exposes the new journal entry',()=>{
  assert.match(app,/load\(\{clearAreaFilter:true\}\)/);
  assert.match(app,/localStorage\.removeItem\('kaamlog-active-area'\)/);
  assert.match(app,/data-update-id=/);
  assert.match(app,/\[data-update-id=/);
  assert.match(app,/Update saved and shown in the project journal/);
});

test('owner mode and issue history have visible interface targets',()=>{
  for(const id of ['roleHint','ownerOverview','ownerMetrics','ownerAlerts','voiceCard','comments']) assert.ok(html.includes('id="'+id+'"'),id+' must exist');
  assert.match(app,/function applyRole\(\)/);
  assert.match(app,/function renderOwnerOverview\(data\)/);
  assert.match(app,/timeline-item/);
});
test('voice capture records a temporary replayable clip where supported',()=>{
  assert.match(app,/new MediaRecorder\(mediaStream\)/);
  assert.match(app,/URL\.createObjectURL\(blob\)/);
  assert.match(app,/recorder\.ondataavailable/);
  assert.match(app,/function stopRecording\(\)/);
});
test('save payloads carry a stable client id for idempotent offline retries',()=>{
  assert.match(app,/draft\.client_id/);
  assert.equal((app.match(/client_id:clientId/g)||[]).length,2);
  assert.match(app,/function syncQueue\(\)/);
});
