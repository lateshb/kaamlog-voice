const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'kaamlog.db'));

db.exec(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, areas TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS updates (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, transcript TEXT NOT NULL, work TEXT, area TEXT, status TEXT, materials TEXT NOT NULL DEFAULT '[]', attachments TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS issues (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, description TEXT NOT NULL, area TEXT, status TEXT NOT NULL DEFAULT 'Open', owner TEXT, priority TEXT NOT NULL DEFAULT 'Medium', due_date TEXT, created_at TEXT NOT NULL, resolution_note TEXT);
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);`);

function ensureColumn(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
  if (!existing.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
ensureColumn('projects', 'areas', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('updates', 'attachments', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('issues', 'priority', "TEXT NOT NULL DEFAULT 'Medium'");

function seed() {
  const addProject = db.prepare('INSERT INTO projects (id,name,location,progress,areas) VALUES (?,?,?,?,?)');
  if (!db.prepare('SELECT id FROM projects WHERE id=1').get()) addProject.run(1, 'Sharma Residence', 'Indore, Madhya Pradesh', 62, JSON.stringify(['Ground floor', 'First floor', 'Bathroom 2', 'Terrace']));
  if (!db.prepare('SELECT id FROM projects WHERE id=2').get()) addProject.run(2, 'Mehta Renovation', 'Bhopal, Madhya Pradesh', 35, JSON.stringify(['Kitchen', 'Living room', 'Terrace']));
  if (JSON.parse(db.prepare('SELECT areas FROM projects WHERE id=1').get().areas || '[]').length === 0) db.prepare('UPDATE projects SET areas=? WHERE id=1').run(JSON.stringify(['Ground floor', 'First floor', 'Bathroom 2', 'Terrace']));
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
    .filter(issue => issue.score > 0 || (area && issue.area.toLowerCase() === area.toLowerCase()))
    .sort((a,b) => b.score-a.score).slice(0,3);
}

function extract(text, project) {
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
  return {...issue, comments: db.prepare('SELECT * FROM comments WHERE issue_id=? ORDER BY created_at DESC').all(issue.id)};
}

function dashboard(requestedProject) {
  const id = projectId(requestedProject);
  const projects = db.prepare('SELECT * FROM projects ORDER BY id').all().map(project => ({...project, areas:parseJSON(project.areas)}));
  const project = projects.find(item => item.id === id);
  const updates = db.prepare('SELECT * FROM updates WHERE project_id=? ORDER BY created_at DESC').all(id)
    .map(update => ({...update, materials:parseJSON(update.materials), attachments:parseJSON(update.attachments)}));
  const issues = db.prepare("SELECT * FROM issues WHERE project_id=? ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In progress' THEN 1 ELSE 2 END, created_at DESC").all(id).map(getIssue);
  return {projects, project, updates, issues};
}

function sendStatic(res, type, file) {
  res.writeHead(200, {'Content-Type':type}); fs.createReadStream(path.join(__dirname,'public',file)).pipe(res);
}

const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const project = projectId(url.searchParams.get('project'));
    if (req.method === 'GET' && url.pathname === '/api/dashboard') return json(res,200,dashboard(project));
    if (req.method === 'GET' && url.pathname === '/api/projects') return json(res,200,dashboard(project).projects);
    if (req.method === 'POST' && url.pathname === '/api/extract') {
      const input = await parseBody(req); return json(res,200,extract(input.transcript, projectId(input.project_id)));
    }
    if (req.method === 'POST' && url.pathname === '/api/updates') {
      const input = await parseBody(req); const selectedProject = projectId(input.project_id);
      if (!normal(input.transcript)) return json(res,400,{error:'A spoken or typed update is required.'});
      const attachments = Array.isArray(input.attachments) ? input.attachments.filter(item => String(item).startsWith('data:image/')).slice(0,3) : [];
      const result = db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,attachments,created_at) VALUES (?,?,?,?,?,?,?,?)').run(selectedProject,normal(input.transcript),normal(input.work),normal(input.area),input.status || 'In progress',JSON.stringify(input.materials || []),JSON.stringify(attachments),now());
      let issue = null;
      if (normal(input.issue?.description)) {
        const created = db.prepare('INSERT INTO issues (project_id,description,area,status,owner,priority,due_date,created_at,resolution_note) VALUES (?,?,?,?,?,?,?,?,?)').run(selectedProject,normal(input.issue.description),normal(input.issue.area || input.area),'Open',normal(input.issue.owner),input.issue.priority || 'Medium',normal(input.issue.due_date),now(),'');
        issue = {id:Number(created.lastInsertRowid), created:true};
      }
      let resolved = null;
      if (Number(input.resolve_issue_id)) {
        const candidate = db.prepare('SELECT * FROM issues WHERE id=? AND project_id=?').get(Number(input.resolve_issue_id),selectedProject);
        if (candidate && candidate.status !== 'Resolved' && normal(input.resolution_note)) {
          db.prepare('UPDATE issues SET status=?, resolution_note=? WHERE id=?').run('Resolved',normal(input.resolution_note),candidate.id);
          resolved = {id:candidate.id};
        }
      }
      return json(res,201,{id:Number(result.lastInsertRowid),issue,resolved});
    }
    if (req.method === 'PATCH' && /^\/api\/issues\/\d+$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/').pop()), input=await parseBody(req), current=db.prepare('SELECT * FROM issues WHERE id=?').get(id);
      if(!current) return json(res,404,{error:'Issue not found'});
      if (input.status === 'Resolved' && !normal(input.resolution_note) && !normal(current.resolution_note)) return json(res,400,{error:'Add a resolution note before closing this issue.'});
      db.prepare('UPDATE issues SET status=?, owner=?, priority=?, due_date=?, resolution_note=? WHERE id=?').run(input.status||current.status,input.owner??current.owner,input.priority||current.priority,input.due_date??current.due_date,input.resolution_note??current.resolution_note,id);
      return json(res,200,{ok:true});
    }
    if (req.method === 'POST' && /^\/api\/issues\/\d+\/comments$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/')[3]), input=await parseBody(req); if(!normal(input.body)) return json(res,400,{error:'Comment cannot be empty.'});
      if(!db.prepare('SELECT id FROM issues WHERE id=?').get(id)) return json(res,404,{error:'Issue not found'});
      db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(id,normal(input.body),now()); return json(res,201,{ok:true});
    }
    if (req.method === 'GET' && url.pathname === '/api/ask') {
      const question=normal(url.searchParams.get('q')).toLowerCase(), data=dashboard(project); let answer='Ask about pending work, completed work, materials, or open issues.'; let sources=data.updates.slice(0,3);
      if(/pending|open|issue|resolve/.test(question)) { const open=data.issues.filter(item=>item.status!=='Resolved'); answer=open.length?`${open.length} unresolved item${open.length>1?'s':''}: ${open.map(item=>item.description).join(' ')}`:'No unresolved issues right now.'; sources=data.updates.filter(item=>item.status==='Pending').slice(0,3); }
      else if(/week|complete|completed|progress/.test(question)) { const done=data.updates.filter(item=>item.status==='Completed'); answer=done.length?`Completed work: ${done.map(item=>item.work).join('; ')}.`:'No completed updates recorded.'; sources=done.slice(0,3); }
      else if(/material|cement|brick|tile/.test(question)) { const used=data.updates.flatMap(item=>item.materials); answer=used.length?`Recorded materials: ${used.map(item=>`${item.quantity} ${item.name}`).join(', ')}.`:'No material use recorded.'; sources=data.updates.filter(item=>item.materials.length).slice(0,3); }
      return json(res,200,{answer,sources:sources.map(item=>({id:item.id,created_at:item.created_at,transcript:item.transcript}))});
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return sendStatic(res,'text/html','index.html');
    if (req.method === 'GET' && url.pathname === '/app.js') return sendStatic(res,'application/javascript','app.js');
    if (req.method === 'GET' && url.pathname === '/style.css') return sendStatic(res,'text/css','style.css');
    json(res,404,{error:'Not found'});
  } catch (error) { json(res,500,{error:error.message}); }
});
server.listen(PORT, () => console.log(`KaamLog is running on http://localhost:${PORT}`));
