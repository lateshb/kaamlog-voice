const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
let child,base,tempDir;

test.before(async()=>{
  const port=32000+(process.pid%20000);
  base='http://127.0.0.1:'+port;
  tempDir=fs.mkdtempSync(path.join(os.tmpdir(),'kaamlog-api-'));
  child=spawn(process.execPath,['server.js'],{
    cwd:path.resolve(__dirname,'..'),
    env:{...process.env,PORT:String(port),DATA_DIR:tempDir},
    stdio:['ignore','pipe','pipe']
  });
  let output='';
  child.stdout.on('data',chunk=>{output+=chunk.toString()});
  child.stderr.on('data',chunk=>{output+=chunk.toString()});
  for(let attempt=0;attempt<60;attempt++){
    if(child.exitCode!==null)throw new Error('Server exited during startup: '+output);
    try{const response=await fetch(base+'/api/dashboard?project=1');if(response.ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Server did not become ready: '+output);
});
async function stopServer(processHandle) {
  if (!processHandle || processHandle.exitCode !== null) return;

  let timeoutHandle;
  const exited = new Promise(resolve => processHandle.once('exit', resolve));
  processHandle.kill('SIGTERM');

  await Promise.race([
    exited,
    new Promise(resolve => { timeoutHandle = setTimeout(resolve, 5000); })
  ]);
  clearTimeout(timeoutHandle);

  if (processHandle.exitCode === null) {
    const forcedExit = new Promise(resolve => processHandle.once('exit', resolve));
    processHandle.kill('SIGKILL');
    await forcedExit;
  }
}

test.after(async()=>{
  await stopServer(child);

  // SQLite owns the database, WAL and SHM files until its process exits.
  // Wait for Windows file handles to be released before deleting the folder.
  if (tempDir) {
    await fs.promises.rm(tempDir,{
      recursive:true,
      force:true,
      maxRetries:10,
      retryDelay:150
    });
  }
});

test('voice report saves every activity, material, and follow-up to SQLite; issue can be resolved',async()=>{
  const initial=await fetch(base+'/api/dashboard?project=1').then(r=>r.json());
  assert.equal(initial.project.name,'Sharma Residence');
  const transcript='First floor slab casting complete. Bathroom 2 plumbing pending because CPVC pipes have not arrived.';
  const extracted=await fetch(base+'/api/extract',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({project_id:1,transcript})
  }).then(r=>r.json());
  assert.equal(extracted.items.length,2);
  assert.equal(extracted.issues.length,1);
  const savedResponse=await fetch(base+'/api/updates',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      project_id:1,client_id:'api-idempotency-test-001',transcript,items:extracted.items,materials:extracted.materials,
      issues:extracted.issues,work:extracted.summary,area:'First floor, Bathroom 2',status:'Pending'
    })
  });
  assert.equal(savedResponse.status,201);
  const saved=await savedResponse.json();
  assert.ok(saved.issue?.id);
  const duplicateResponse=await fetch(base+'/api/updates',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      project_id:1,client_id:'api-idempotency-test-001',transcript,items:extracted.items,materials:extracted.materials,
      issues:extracted.issues,work:extracted.summary,area:'First floor, Bathroom 2',status:'Pending'
    })
  });
  assert.equal(duplicateResponse.status,200);
  const duplicate=await duplicateResponse.json();
  assert.equal(duplicate.id,saved.id);
  assert.equal(duplicate.duplicate,true);
  const after=await fetch(base+'/api/dashboard?project=1').then(r=>r.json());
  const record=after.updates.find(update=>update.id===saved.id);
  assert.ok(record);
  assert.equal(record.items.length,2);
  assert.equal(record.material_logs.length,1);
  const createdIssue=after.issues.find(issue=>issue.id===saved.issue.id);
  assert.equal(createdIssue.status,'Open');
  assert.equal(createdIssue.area,'Bathroom 2');
  assert.ok(createdIssue.events.some(event=>event.type==='created'));
  const answer=await fetch(base+'/api/ask?project=1&q='+encodeURIComponent('What is pending in Bathroom 2?')).then(r=>r.json());
  assert.match(answer.answer,/CPVC pipes|plumbing/i);
  const resolved=await fetch(base+'/api/issues/'+saved.issue.id,{
    method:'PATCH',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({status:'Resolved',owner:'Ramesh',priority:'Low',due_date:'2026-12-03',resolution_note:'Pipes arrived; plumbing resumed.'})
  });
  assert.equal(resolved.status,200);
  const afterResolve=await fetch(base+'/api/dashboard?project=1').then(r=>r.json());
  const resolvedIssue=afterResolve.issues.find(issue=>issue.id===saved.issue.id);
  assert.equal(resolvedIssue.status,'Resolved');
  assert.ok(resolvedIssue.events.some(event=>event.type==='resolved'));
  assert.ok(resolvedIssue.events.some(event=>event.type==='assigned'));
  assert.ok(resolvedIssue.events.some(event=>event.type==='priority_changed'&&event.from_value==='High'&&event.to_value==='Low'));
  assert.ok(resolvedIssue.events.some(event=>event.type==='due_date_changed'));

  const weeklyUpdate=await fetch(base+'/api/updates',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({project_id:1,client_id:'weekly-completion-test-001',transcript:'Kitchen painting completed today.',work:'Kitchen painting',area:'Kitchen',status:'Completed',items:[{activity:'Painting',trade:'finishing',area_text:'Kitchen',status:'completed'}]})
  });
  assert.equal(weeklyUpdate.status,201);
  const weeklyAnswer=await fetch(base+'/api/ask?project=1&q='+encodeURIComponent('What was completed this week?')).then(r=>r.json());
  assert.match(weeklyAnswer.answer,/Kitchen painting|Painting/);
  assert.ok(weeklyAnswer.sources.some(source=>source.transcript==='Kitchen painting completed today.'));
});
