const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { extract: extractDraft } = require('./server/nlp/extract');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'kaamlog.db'));

db.exec(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, areas TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS updates (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, transcript TEXT NOT NULL, work TEXT, area TEXT, status TEXT, materials TEXT NOT NULL DEFAULT '[]', attachments TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS issues (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, description TEXT NOT NULL, area TEXT, status TEXT NOT NULL DEFAULT 'Open', owner TEXT, priority TEXT NOT NULL DEFAULT 'Medium', due_date TEXT, created_at TEXT NOT NULL, resolution_note TEXT);
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);`);
db.exec(`CREATE TABLE IF NOT EXISTS areas (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'room', sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, phone TEXT, aliases TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS update_items (id INTEGER PRIMARY KEY, update_id INTEGER NOT NULL, activity TEXT NOT NULL, trade TEXT, area_id INTEGER, area_text TEXT, status TEXT NOT NULL, note TEXT, confidence TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS material_logs (id INTEGER PRIMARY KEY, update_id INTEGER NOT NULL, project_id INTEGER NOT NULL, material_key TEXT, material_label TEXT, quantity TEXT, unit TEXT, direction TEXT, area_id INTEGER, confidence TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS issue_events (id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL, type TEXT NOT NULL, from_value TEXT, to_value TEXT, body TEXT, update_id INTEGER, created_at TEXT NOT NULL);`);

function ensureColumn(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
  if (!existing.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
ensureColumn('projects', 'areas', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('updates', 'attachments', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('issues', 'priority', "TEXT NOT NULL DEFAULT 'Medium'");
ensureColumn('issues', 'source_update_id', 'INTEGER');
ensureColumn('issues', 'trade', 'TEXT');
ensureColumn('issues', 'blocker_type', 'TEXT');
ensureColumn('issues', 'owner_person_id', 'INTEGER');
ensureColumn('issues', 'resolved_at', 'TEXT');
ensureColumn('issues', 'resolved_by_update_id', 'INTEGER');
ensureColumn('updates', 'transcript_lang', 'TEXT');
ensureColumn('updates', 'input_mode', 'TEXT');
ensureColumn('updates', 'reporter_name', 'TEXT');
ensureColumn('updates', 'client_id', 'TEXT');
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_updates_project_client_id ON updates(project_id, client_id) WHERE client_id IS NOT NULL AND client_id <> ''");

function seed() {
  const addProject = db.prepare('INSERT INTO projects (id,name,location,progress,areas) VALUES (?,?,?,?,?)');
  if (!db.prepare('SELECT id FROM projects WHERE id=1').get()) addProject.run(1, 'Sharma Residence', 'Indore, Madhya Pradesh', 62, JSON.stringify(['Ground floor', 'First floor', 'Bathroom 2', 'Terrace']));
  if (!db.prepare('SELECT id FROM projects WHERE id=2').get()) addProject.run(2, 'Mehta Renovation', 'Bhopal, Madhya Pradesh', 35, JSON.stringify(['Kitchen', 'Living room', 'Terrace']));
  if (JSON.parse(db.prepare('SELECT areas FROM projects WHERE id=1').get().areas || '[]').length === 0) db.prepare('UPDATE projects SET areas=? WHERE id=1').run(JSON.stringify(['Ground floor', 'First floor', 'Bathroom 2', 'Terrace']));
  const addArea=db.prepare('INSERT INTO areas (project_id,name,kind,sort) VALUES (?,?,?,?)');
  if (!db.prepare('SELECT id FROM areas WHERE project_id=1').get()) ['Ground floor','First floor','Bathroom 1','Bathroom 2','Kitchen','Terrace','Staircase'].forEach((name,index)=>addArea.run(1,name,name.includes('floor')?'floor':'room',index));
  if (!db.prepare('SELECT id FROM areas WHERE project_id=2').get()) ['Kitchen','Bathroom 1','Living room','Terrace'].forEach((name,index)=>addArea.run(2,name,'room',index));
  const addPerson=db.prepare('INSERT INTO people (project_id,name,role,aliases) VALUES (?,?,?,?)');
  if (!db.prepare('SELECT id FROM people WHERE project_id=1').get()) [['Ramesh','supervisor'],['Sanjay','electrician'],['Imran','plumber'],['Gupta Traders','supplier'],['Mr. Sharma','owner']].forEach(([name,role])=>addPerson.run(1,name,role,JSON.stringify([name.toLowerCase(),`${name} bhai`.toLowerCase()])));
  const addUpdate = db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,attachments,created_at) VALUES (?,?,?,?,?,?,?,?)');
  if (!db.prepare('SELECT id FROM updates WHERE project_id=1').get()) {
    addUpdate.run(1, 'Ground floor masonry completed. 350 red bricks used.', 'Ground-floor masonry', 'Ground floor', 'Completed', JSON.stringify([{name:'Red bricks',quantity:'350'}]), '[]', '2026-11-28T10:30:00.000Z');
    addUpdate.run(1, 'Bathroom 2 plumbing pending because pipes have not arrived.', 'Bathroom 2 plumbing', 'Bathroom 2', 'Pending', '[]', '[]', '2026-11-29T11:15:00.000Z');
    addUpdate.run(1, 'Pipes arrived and bathroom 2 plumbing is complete.', 'Bathroom 2 plumbing', 'Bathroom 2', 'Completed', '[]', '[]', '2026-11-30T09:45:00.000Z');
  }
  if (!db.prepare('SELECT id FROM updates WHERE project_id=2').get()) addUpdate.run(2, 'Kitchen tiles removed. New tiles will arrive tomorrow.', 'Kitchen tile preparation', 'Kitchen', 'In progress', '[]', '[]', '2026-11-30T08:20:00.000Z');
  const addIssue = db.prepare('INSERT INTO issues (project_id,description,area,status,owner,priority,due_date,created_at,resolution_note) VALUES (?,?,?,?,?,?,?,?,?)');
  if (!db.prepare('SELECT id FROM issues WHERE project_id=1').get()) {
    addIssue.run(1, 'Pipes had not arrived, blocking bathroom 2 plumbing.', 'Bathroom 2', 'Resolved', 'Ramesh', 'High', '2026-11-30', '2026-11-29T11:15:00.000Z', 'Pipes delivered; plumbing completed.');
    addIssue.run(1, 'Electrical conduit inspection needs confirmation.', 'First floor', 'Open', 'Sanjay', 'Medium', '2026-12-02', '2026-11-30T09:00:00.000Z', '');
  }
  if (!db.prepare('SELECT id FROM issues WHERE project_id=2').get()) addIssue.run(2, 'Kitchen delivery date needs confirmation.', 'Kitchen', 'In progress', 'Priya', 'Low', '2026-12-01', '2026-11-30T08:20:00.000Z', '');
  if (!db.prepare('SELECT id FROM comments WHERE issue_id=2').get() && db.prepare('SELECT id FROM issues WHERE id=2').get()) db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(2, 'Please confirm the electrician visit time.', '2026-11-30T10:00:00.000Z');

  // The seeded three-day story is also represented in the issue activity history.
  const firstIssue = db.prepare('SELECT * FROM issues WHERE id=1 AND project_id=1').get();
  if (firstIssue && !db.prepare('SELECT id FROM issue_events WHERE issue_id=1').get()) {
    const reported = db.prepare("SELECT id FROM updates WHERE project_id=1 AND transcript LIKE 'Bathroom 2 plumbing pending%' ORDER BY id LIMIT 1").get();
    const resolved = db.prepare("SELECT id FROM updates WHERE project_id=1 AND transcript LIKE 'Pipes arrived and bathroom 2 plumbing%' ORDER BY id LIMIT 1").get();
    db.prepare('UPDATE issues SET source_update_id=?, resolved_at=?, resolved_by_update_id=? WHERE id=?')
      .run(reported?.id || null, '2026-11-30T09:45:00.000Z', resolved?.id || null, 1);
    const addEvent = db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,update_id,created_at) VALUES (?,?,?,?,?,?,?)');
    addEvent.run(1,'created','','Open','Reported: CPVC pipes had not arrived; Bathroom 2 plumbing was blocked.',reported?.id||null,'2026-11-29T11:15:00.000Z');
    addEvent.run(1,'assigned','','Ramesh','Assigned to Ramesh for supplier follow-up.',null,'2026-11-29T11:30:00.000Z');
    addEvent.run(1,'due_date_changed','','2026-11-30','Follow-up scheduled for 30 Nov 2026.',null,'2026-11-29T11:35:00.000Z');
    addEvent.run(1,'follow_up','','','Supplier confirmed the CPVC pipes were dispatched.',null,'2026-11-30T08:45:00.000Z');
    addEvent.run(1,'resolved','Open','Resolved','Pipes delivered; Bathroom 2 plumbing completed.',resolved?.id||null,'2026-11-30T09:45:00.000Z');
  }
  const secondIssue = db.prepare('SELECT * FROM issues WHERE id=2 AND project_id=1').get();
  if (secondIssue && !db.prepare('SELECT id FROM issue_events WHERE issue_id=2').get()) {
    const addEvent = db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)');
    addEvent.run(2,'created','','Open','Electrical conduit inspection needs confirmation.','2026-11-30T09:00:00.000Z');
    addEvent.run(2,'assigned','','Sanjay','Assigned to Sanjay.','2026-11-30T09:05:00.000Z');
    addEvent.run(2,'due_date_changed','','2026-12-02','Follow-up scheduled for 2 Dec 2026.','2026-11-30T09:10:00.000Z');
  }
}
seed();

const json = (res, status, value) => { res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(value)); };
const parseBody = req => new Promise((resolve, reject) => {
  let raw='';
  req.on('data', chunk => { raw += chunk; if (raw.length > 6_000_000) req.destroy(); });
  req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); } });
});
const parseJSON = value => { try { return JSON.parse(value || '[]'); } catch { return []; } };
const normal = value => String(value || '').trim();
const now = () => new Date().toISOString();
function indiaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function indiaWeekStart(date = new Date()) {
  const [year, month, day] = indiaDate(date).split('-').map(Number);
  const monday = new Date(Date.UTC(year, month - 1, day));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const key = `${monday.getUTCFullYear()}-${String(monday.getUTCMonth()+1).padStart(2,'0')}-${String(monday.getUTCDate()).padStart(2,'0')}`;
  return new Date(`${key}T00:00:00+05:30`).toISOString();
}

function projectId(value) {
  const id = Number(value || 1);
  return db.prepare('SELECT id FROM projects WHERE id=?').get(id) ? id : 1;
}

function issueWords(value) {
  return normal(value).toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 3 && !['with','that','because','have','from','work','pending','plumbing'].includes(word));
}

function findFollowUps(project, area, transcript) {
  const words = issueWords(`${area} ${transcript}`);
  return db.prepare("SELECT id,description,area,status,owner,priority FROM issues WHERE project_id=? AND status != 'Resolved'").all(project)
    .map(issue => ({...issue, score: issueWords(`${issue.area} ${issue.description}`).filter(word => words.includes(word)).length}))
    .filter(issue => issue.score > 0 || (area && String(issue.area || '').toLowerCase() === area.toLowerCase()))
    .sort((a,b) => b.score-a.score).slice(0,3);
}

function legacyExtract(text, project) {
  const transcript = normal(text);
  const area = (transcript.match(/(?:first|second|ground) floor|bathroom\s*\d+|kitchen|terrace|living room|site/iu) || [])[0] || '';
  const materialMatches = [...transcript.matchAll(/(\d+(?:\.\d+)?)\s*(bags?\s+(?:of\s+)?cement|cement\s*bags?|bricks?|kg|pipes?|tiles?)/giu)];
  const materials = materialMatches.map(match => ({quantity:match[1], name:match[2]}));
  const waiting = /pending|delay|delayed|blocked|nahi|not arrived|issue|problem|ruk/iu.test(transcript);
  const complete = /complete|completed|done|finished|ho gaya|ho gaye|arrived/iu.test(transcript);
  const work = transcript.split(/[.!]/)[0] || transcript;
  const reason = (transcript.match(/(?:because|due to|kyunki)\s+(.+?)(?:[.!]|$)/iu) || [])[1] || '';
  const uncertain = [];
  if (!area) uncertain.push('area or floor');
  if (!/\d+/.test(transcript) && /cement|brick|tile|pipe/iu.test(transcript)) uncertain.push('material quantity');
  const status = waiting ? 'Pending' : complete ? 'Completed' : 'In progress';
  return {transcript, work, area, status, materials, issue: waiting ? {description: reason ? `${work}: ${reason}` : work, area} : null, uncertain, matches: findFollowUps(project, area, transcript)};
}

function getIssue(issue) {
  const comments = db.prepare('SELECT * FROM comments WHERE issue_id=? ORDER BY created_at DESC,id DESC').all(issue.id);
  const events = db.prepare('SELECT * FROM issue_events WHERE issue_id=? ORDER BY created_at DESC,id DESC').all(issue.id);
  const timeline = [
    ...events.map(event => ({...event, entry_type:'event'})),
    ...comments.map(comment => ({...comment, type:'comment', entry_type:'comment'}))
  ].sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id)-Number(a.id));
  return {...issue, comments, events, timeline};
}

function dashboard(requestedProject) {
  const id = projectId(requestedProject);
  const projects = db.prepare('SELECT * FROM projects ORDER BY id').all().map(project => ({...project, areas:parseJSON(project.areas)}));
  const project = projects.find(item => item.id === id);
  const areas=db.prepare('SELECT * FROM areas WHERE project_id=? ORDER BY sort,id').all(id);
  const people=db.prepare('SELECT id,name,role,aliases FROM people WHERE project_id=? ORDER BY name').all(id).map(person=>({...person,aliases:parseJSON(person.aliases)}));
  project.areas=areas.length?areas:project.areas.map((name,index)=>({id:null,name,kind:'room',sort:index}));
  const updates = db.prepare('SELECT * FROM updates WHERE project_id=? ORDER BY created_at DESC').all(id)
    .map(update => ({...update, materials:parseJSON(update.materials), attachments:parseJSON(update.attachments), items:db.prepare('SELECT * FROM update_items WHERE update_id=?').all(update.id), material_logs:db.prepare('SELECT * FROM material_logs WHERE update_id=?').all(update.id)}));
  const issues = db.prepare("SELECT * FROM issues WHERE project_id=? ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In progress' THEN 1 ELSE 2 END, created_at DESC").all(id).map(getIssue);
  return {projects, project, areas:project.areas, people, updates, issues};
}

function sendStatic(res, type, file) {
  res.writeHead(200, {'Content-Type':type,'Cache-Control':'no-store, max-age=0'}); fs.createReadStream(path.join(__dirname,'public',file)).pipe(res);
}

const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const project = projectId(url.searchParams.get('project'));
    if (req.method === 'GET' && url.pathname === '/api/dashboard') return json(res,200,dashboard(project));
    if (req.method === 'GET' && url.pathname === '/api/projects') return json(res,200,dashboard(project).projects);
    if (req.method === 'POST' && url.pathname === '/api/extract') {
      const input = await parseBody(req); const data=dashboard(projectId(input.project_id));
      const draft=extractDraft(input.transcript,{areas:data.areas,people:data.people,now:new Date()});
      draft.matches=findFollowUps(data.project.id,draft.items.map(item=>item.area_text).filter(Boolean).join(' '),input.transcript);
      return json(res,200,draft);
    }
    if (req.method === 'POST' && url.pathname === '/api/updates') {
      const input = await parseBody(req);
      const selectedProject = projectId(input.project_id);
      const transcript = normal(input.transcript);
      if (!transcript) return json(res,400,{error:'A spoken or typed update is required.'});
      const items = Array.isArray(input.items) ? input.items.slice(0,30) : [];
      const materials = Array.isArray(input.materials) ? input.materials.slice(0,50) : [];
      const issueDrafts = Array.isArray(input.issues) ? input.issues.slice(0,20) : (normal(input.issue?.description) ? [input.issue] : []);
      const clientId = normal(input.client_id);
      if (issueDrafts.some(item => !normal(item.description))) return json(res,400,{error:'Every follow-up needs a description.'});
      if (Number(input.resolve_issue_id) && !normal(input.resolution_note)) return json(res,400,{error:'Add a resolution note before resolving an issue.'});
      const attachments = Array.isArray(input.attachments) ? input.attachments.filter(item => String(item).startsWith('data:image/')).slice(0,3) : [];
      let saved;
      db.exec('BEGIN IMMEDIATE');
      try {
        if (clientId) {
          const existing = db.prepare('SELECT id FROM updates WHERE project_id=? AND client_id=?').get(selectedProject, clientId);
          if (existing) {
            db.exec('COMMIT');
            return json(res,200,{id:Number(existing.id),duplicate:true});
          }
        }
        const result = db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,attachments,created_at,client_id) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(selectedProject,transcript,normal(input.work),normal(input.area),input.status || 'In progress',JSON.stringify(materials),JSON.stringify(attachments),now(),clientId || null);
        const updateId = Number(result.lastInsertRowid);
        const draftItems = items.length ? items : [{activity:normal(input.work)||'Site note',trade:'other',area_id:null,area_text:normal(input.area),status:String(input.status||'In progress').toLowerCase().replace(' ','_'),note:transcript,confidence:{}}];
        const insertItem = db.prepare('INSERT INTO update_items (update_id,activity,trade,area_id,area_text,status,note,confidence) VALUES (?,?,?,?,?,?,?,?)');
        draftItems.forEach(item => insertItem.run(updateId,normal(item.activity)||'Site note',normal(item.trade)||'other',item.area_id||null,normal(item.area_text||item.area),String(item.status||'in_progress').toLowerCase().replaceAll(' ','_'),normal(item.note),JSON.stringify(item.confidence||{})));
        const insertMaterial = db.prepare('INSERT INTO material_logs (update_id,project_id,material_key,material_label,quantity,unit,direction,area_id,confidence) VALUES (?,?,?,?,?,?,?,?,?)');
        materials.forEach(material => insertMaterial.run(updateId,selectedProject,normal(material.material_key||material.key||material.name),normal(material.material_label||material.name),normal(material.quantity),normal(material.unit),normal(material.direction||'mentioned'),material.area_id||null,JSON.stringify(material.confidence||{})));
        let issue = null;
        if (issueDrafts.length) {
          const createdIssues = [];
          for (const item of issueDrafts) {
            const created = db.prepare('INSERT INTO issues (project_id,description,area,status,owner,priority,due_date,created_at,resolution_note) VALUES (?,?,?,?,?,?,?,?,?)')
              .run(selectedProject,normal(item.description),normal(item.area_text||item.area||input.area),'Open',normal(item.owner||item.owner_suggestion),item.priority||'Medium',normal(item.due_date),now(),'');
            const issueId = Number(created.lastInsertRowid);
            db.prepare('UPDATE issues SET source_update_id=?,trade=?,blocker_type=?,owner_person_id=? WHERE id=?')
              .run(updateId,normal(item.trade),normal(item.blocker_type||'other'),item.owner_person_id||null,issueId);
            const createdAt=now();
            db.prepare('INSERT INTO issue_events (issue_id,type,body,update_id,created_at) VALUES (?,?,?,?,?)')
              .run(issueId,'created',`Follow-up created: ${normal(item.description)}`,updateId,createdAt);
            const assignedOwner=normal(item.owner||item.owner_suggestion);
            if(assignedOwner)db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)')
              .run(issueId,'assigned','',assignedOwner,`Assigned to ${assignedOwner}.`,createdAt);
            const initialPriority=normal(item.priority||'Medium');
            if(initialPriority!=='Medium')db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)')
              .run(issueId,'priority_changed','',initialPriority,`Priority set to ${initialPriority}.`,createdAt);
            const initialDueDate=normal(item.due_date);
            if(initialDueDate)db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)')
              .run(issueId,'due_date_changed','',initialDueDate,`Follow-up date set to ${initialDueDate}.`,createdAt);
            createdIssues.push({id:issueId,created:true});
          }
          issue = createdIssues[0];
        }
        let resolved = null;
        if (Number(input.resolve_issue_id)) {
          const candidate = db.prepare('SELECT * FROM issues WHERE id=? AND project_id=?').get(Number(input.resolve_issue_id),selectedProject);
          if (!candidate) throw new Error('The selected follow-up no longer exists in this project.');
          if (candidate.status !== 'Resolved') {
            db.prepare('UPDATE issues SET status=?, resolution_note=?, resolved_at=?, resolved_by_update_id=? WHERE id=?')
              .run('Resolved',normal(input.resolution_note),now(),updateId,candidate.id);
            db.prepare('INSERT INTO issue_events (issue_id,type,body,update_id,created_at) VALUES (?,?,?,?,?)')
              .run(candidate.id,'resolved',normal(input.resolution_note),updateId,now());
            resolved = {id:candidate.id};
          }
        }
        db.exec('COMMIT');
        saved = {id:Number(result.lastInsertRowid),issue,resolved};
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return json(res,201,saved);
    }
    if (req.method === 'PATCH' && /^\/api\/issues\/\d+$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/').pop()), input=await parseBody(req), current=db.prepare('SELECT * FROM issues WHERE id=?').get(id);
      if(!current) return json(res,404,{error:'Issue not found'});
      if (input.status === 'Resolved' && !normal(input.resolution_note) && !normal(current.resolution_note)) return json(res,400,{error:'Add a resolution note before closing this issue.'});
      const nextStatus=input.status||current.status;
      const resolvedAt=nextStatus==='Resolved'?(current.resolved_at||now()):null;
      const resolvedBy=nextStatus==='Resolved'?current.resolved_by_update_id:null;
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('UPDATE issues SET status=?, owner=?, priority=?, due_date=?, resolution_note=?, resolved_at=?, resolved_by_update_id=? WHERE id=?')
          .run(nextStatus,input.owner??current.owner,input.priority||current.priority,input.due_date??current.due_date,input.resolution_note??current.resolution_note,resolvedAt,resolvedBy,id);
        if (nextStatus !== current.status) db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)')
          .run(id,nextStatus==='Resolved'?'resolved':'status_changed',current.status,nextStatus,normal(input.resolution_note) || `Status changed from ${current.status} to ${nextStatus}.`,now());
        const trackedChanges = [
          ['owner','assigned','Owner'],
          ['priority','priority_changed','Priority'],
          ['due_date','due_date_changed','Follow-up date'],
          ['resolution_note','resolution_note_added','Resolution note']
        ];
        for (const [field,type,label] of trackedChanges) {
          const before = normal(current[field]);
          const after = normal(input[field] ?? current[field]);
          if (before !== after) {
            db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)')
              .run(id,type,before,after,`${label}: ${before || 'Not set'} → ${after || 'Not set'}.`,now());
          }
        }
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      return json(res,200,{ok:true});
    }
    if (req.method === 'POST' && /^\/api\/issues\/\d+\/comments$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/')[3]), input=await parseBody(req); if(!normal(input.body)) return json(res,400,{error:'Comment cannot be empty.'});
      if(!db.prepare('SELECT id FROM issues WHERE id=?').get(id)) return json(res,404,{error:'Issue not found'});
      db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(id,normal(input.body),now()); return json(res,201,{ok:true});
    }
    if (req.method === 'GET' && url.pathname === '/api/ask') {
      const question=normal(url.searchParams.get('q')).toLowerCase();
      const data=dashboard(project);
      const areaMatch=data.areas.find(area=>question.includes(String(area.name||'').toLowerCase()));
      const inArea=record=>!areaMatch||record.area===areaMatch.name||(record.items||[]).some(item=>item.area_text===areaMatch.name);
      const scopedUpdates=data.updates.filter(inArea);
      const asksThisWeek=/this week|this week's|iss hafte|is hafte|iss saptah/.test(question);
      const asksToday=/\btoday\b|\baaj\b/.test(question);
      const start = asksToday ? new Date(`${indiaDate()}T00:00:00+05:30`).toISOString() : asksThisWeek ? indiaWeekStart() : '';
      const periodUpdates = start ? scopedUpdates.filter(update => String(update.created_at) >= start) : scopedUpdates;
      let answer='Ask about pending work, completed work, materials, or a named area. Answers are based only on saved site records.';
      let sources=scopedUpdates.slice(0,3);
      if(/overdue|past due|missed deadline|late follow.?ups/.test(question)) {
        const today = indiaDate();
        const overdue = data.issues.filter(item => item.status!=='Resolved' && item.due_date && item.due_date < today && (!areaMatch || String(item.area||'').toLowerCase()===areaMatch.name.toLowerCase()));
        answer = overdue.length ? `${overdue.length} overdue follow-up(s): ${overdue.map(item => `${item.description} (owner: ${item.owner||'not assigned'}; due: ${item.due_date})`).join('; ')}.` : 'No overdue follow-ups are recorded.';
        sources = scopedUpdates.filter(update => overdue.some(issue => issue.source_update_id === update.id)).slice(0,3);
      } else if(/pending|open|issue|resolve|baaki|bacha|atka|ruk|dikkat|problem|not done|what remains/.test(question)) {
        const open=data.issues.filter(item=>item.status!=='Resolved'&&(!areaMatch||String(item.area||'').toLowerCase()===areaMatch.name.toLowerCase()));
        answer=open.length?`${open.length} unresolved item${open.length>1?'s':''}: ${open.map(item=>`${item.description} (${item.area||'area not stated'})`).join('; ')}`:'No unresolved issues are recorded'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=scopedUpdates.filter(update=>open.some(issue=>issue.source_update_id===update.id)||update.status==='Pending').slice(0,3);
      } else if(/complete|completed|done|finished|ho gaya|pura|poora|khatam/.test(question)) {
        const done=periodUpdates.filter(update=>update.status==='Completed'||(update.items||[]).some(item=>item.status==='completed'));
        const work=done.flatMap(update=>(update.items||[]).filter(item=>item.status==='completed').map(item=>item.activity)).filter(Boolean);
        answer=done.length?`Completed work: ${[...new Set(work.length?work:done.map(item=>item.work))].join('; ')}.`:'No completed work is recorded'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=done.slice(0,3);
      } else if(/material|cement|brick|tile|sariya|steel|pipe|sand|ret|gitti|aggregate|inventory/.test(question)) {
        const records=scopedUpdates.flatMap(update=>{
          const logs=update.material_logs||[];
          return logs.length?logs.map(material=>({material_label:material.material_label||material.material_key,quantity:material.quantity,unit:material.unit,direction:material.direction,update})):
            (update.materials||[]).map(material=>({material_label:material.material_label||material.name,quantity:material.quantity,unit:material.unit,direction:material.direction||'recorded',update}));
        });
        answer=records.length?'Recorded material entries: '+records.map(item=>`${item.quantity||'Quantity not stated'} ${item.unit||''} ${item.material_label} (${item.direction})`).join('; ')+'.':'No material transactions are recorded'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=[...new Map(records.map(item=>[item.update.id,item.update])).values()].slice(0,3);
      } else {
        const recent=periodUpdates.slice(0,5);
        answer=recent.length?'Recent recorded work: '+recent.map(update=>`${update.work||'Site update'} — ${update.status||'Recorded'}${update.area?' ('+update.area+')':''}`).join('; ')+'.':'No saved updates'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=recent.slice(0,3);
      }
      return json(res,200,{answer,sources:sources.map(item=>({id:item.id,created_at:item.created_at,transcript:item.transcript}))});
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return sendStatic(res,'text/html','index.html');
    if (req.method === 'GET' && url.pathname === '/app.js') return sendStatic(res,'application/javascript','app.js');
    if (req.method === 'GET' && url.pathname === '/style.css') return sendStatic(res,'text/css','style.css');
    json(res,404,{error:'Not found'});
  } catch (error) { json(res,500,{error:error.message}); }
});
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; closing KaamLog cleanly.`);
  server.close(() => {
    try {
      db.close();
      process.exit(0);
    } catch (error) {
      console.error('Database shutdown failed:', error);
      process.exit(1);
    }
  });
  // The API test has already awaited its requests; close any idle keep-alive
  // sockets so Windows can release the SQLite database and WAL files.
  server.closeAllConnections?.();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

server.listen(PORT, () => console.log(`KaamLog is running on http://localhost:${PORT}`));
