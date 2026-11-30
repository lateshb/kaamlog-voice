const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'kaamlog.db'));
db.exec(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, name TEXT, location TEXT, progress INTEGER);
CREATE TABLE IF NOT EXISTS updates (id INTEGER PRIMARY KEY, project_id INTEGER, transcript TEXT, work TEXT, area TEXT, status TEXT, materials TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS issues (id INTEGER PRIMARY KEY, project_id INTEGER, description TEXT, area TEXT, status TEXT, owner TEXT, due_date TEXT, created_at TEXT, resolution_note TEXT);`);

function seed() {
  if (db.prepare('SELECT count(*) AS n FROM projects').get().n) return;
  db.prepare('INSERT INTO projects (id,name,location,progress) VALUES (1,?,?,?)').run('Sharma Residence', 'Indore, Madhya Pradesh', 62);
  const addUpdate = db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,created_at) VALUES (?,?,?,?,?,?,?)');
  addUpdate.run(1, 'Ground floor masonry completed. 350 red bricks used.', 'Ground-floor masonry', 'Ground floor', 'Completed', JSON.stringify([{name:'Red bricks',quantity:'350'}]), '2026-11-28T10:30:00.000Z');
  addUpdate.run(1, 'Bathroom 2 plumbing pending because pipes have not arrived.', 'Bathroom 2 plumbing', 'Bathroom 2', 'Pending', '[]', '2026-11-29T11:15:00.000Z');
  addUpdate.run(1, 'Pipes arrived and bathroom 2 plumbing is complete.', 'Bathroom 2 plumbing', 'Bathroom 2', 'Completed', '[]', '2026-11-30T09:45:00.000Z');
  const addIssue = db.prepare('INSERT INTO issues (project_id,description,area,status,owner,due_date,created_at,resolution_note) VALUES (?,?,?,?,?,?,?,?)');
  addIssue.run(1, 'Pipes had not arrived, blocking bathroom 2 plumbing.', 'Bathroom 2', 'Resolved', 'Ramesh', '2026-11-30', '2026-11-29T11:15:00.000Z', 'Pipes delivered; plumbing completed.');
  addIssue.run(1, 'Electrical conduit inspection needs confirmation.', 'First floor', 'Open', 'Sanjay', '2026-12-02', '2026-11-30T09:00:00.000Z', '');
}
seed();
const json = (res, status, value) => { res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(value)); };
const body = req => new Promise((resolve, reject) => { let raw=''; req.on('data', c => raw += c); req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); }}); });
const rows = statement => statement.all();
function extract(text) {
  const t = text.trim(); const lower = t.toLowerCase();
  const area = (t.match(/(?:first|second|ground) floor|bathroom\s*\d+|kitchen|terrace|site/iu)||[])[0] || '';
  const materialMatch = t.match(/(\d+(?:\.\d+)?)\s*(bags?|cement|bricks?|kg|pipes?)/iu);
  const materials = materialMatch ? [{name: materialMatch[2], quantity: materialMatch[1]}] : [];
  const pending = /pending|delay|delayed|blocked|nahi|not arrived|issue|problem/iu.test(t);
  const complete = /complete|completed|done|finished|ho gaya|ho gaye/iu.test(t);
  const work = t.split(/[.!]/)[0] || t;
  const reason = (t.match(/(?:because|due to|kyunki)\s+(.+?)(?:[.!]|$)/iu)||[])[1] || '';
  return { transcript:t, work, area, status: pending ? 'Pending' : complete ? 'Completed' : 'In progress', materials, issue: pending ? {description: reason ? `${work}: ${reason}` : work, area} : null };
}
function dashboard() {
  const project = db.prepare('SELECT * FROM projects WHERE id=1').get();
  const updates = rows(db.prepare('SELECT * FROM updates WHERE project_id=1 ORDER BY created_at DESC'));
  const issues = rows(db.prepare("SELECT * FROM issues WHERE project_id=1 ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In progress' THEN 1 ELSE 2 END, created_at DESC"));
  return {project, updates:updates.map(u=>({...u,materials:JSON.parse(u.materials)})), issues};
}
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'GET' && url.pathname === '/api/dashboard') return json(res,200,dashboard());
    if (req.method === 'POST' && url.pathname === '/api/extract') return json(res,200,extract((await body(req)).transcript || ''));
    if (req.method === 'POST' && url.pathname === '/api/updates') {
      const x = await body(req); if (!x.transcript?.trim()) return json(res,400,{error:'A spoken or typed update is required.'});
      const createdAt = new Date().toISOString();
      const result = db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,created_at) VALUES (1,?,?,?,?,?,?)').run(x.transcript.trim(),x.work||'',x.area||'',x.status||'In progress',JSON.stringify(x.materials||[]),createdAt);
      let issue=null; if (x.issue?.description?.trim()) { const r=db.prepare('INSERT INTO issues (project_id,description,area,status,owner,due_date,created_at,resolution_note) VALUES (1,?,?,?,?,?,?,?)').run(x.issue.description.trim(),x.issue.area||x.area||'', 'Open',x.issue.owner||'',x.issue.due_date||'',createdAt,''); issue={id:Number(r.lastInsertRowid)}; }
      return json(res,201,{id:Number(result.lastInsertRowid),issue});
    }
    if (req.method === 'PATCH' && /^\/api\/issues\/\d+$/.test(url.pathname)) { const id=Number(url.pathname.split('/').pop()), x=await body(req); const current=db.prepare('SELECT * FROM issues WHERE id=?').get(id); if(!current) return json(res,404,{error:'Issue not found'}); db.prepare('UPDATE issues SET status=?, owner=?, due_date=?, resolution_note=? WHERE id=?').run(x.status||current.status,x.owner??current.owner,x.due_date??current.due_date,x.resolution_note??current.resolution_note,id); return json(res,200,{ok:true}); }
    if (req.method === 'GET' && url.pathname === '/api/ask') { const q=(url.searchParams.get('q')||'').toLowerCase(); const d=dashboard(); const source=d.updates.slice(0,3); let answer='Ask about pending work, completed work, or open issues.'; if(/pending|open|issue/.test(q)) { const open=d.issues.filter(i=>i.status!=='Resolved'); answer=open.length?`${open.length} unresolved item${open.length>1?'s':''}: ${open.map(i=>i.description).join(' ')}`:'No unresolved issues right now.'; } else if(/week|complete|completed/.test(q)) { const done=d.updates.filter(u=>u.status==='Completed'); answer=done.length?`Completed updates: ${done.map(u=>u.work).join('; ')}.`:'No completed updates recorded.'; } return json(res,200,{answer,sources:source}); }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) { res.writeHead(200,{'Content-Type':'text/html'}); return fs.createReadStream(path.join(__dirname,'public','index.html')).pipe(res); }
    if (req.method === 'GET' && url.pathname === '/app.js') { res.writeHead(200,{'Content-Type':'application/javascript'}); return fs.createReadStream(path.join(__dirname,'public','app.js')).pipe(res); }
    if (req.method === 'GET' && url.pathname === '/style.css') { res.writeHead(200,{'Content-Type':'text/css'}); return fs.createReadStream(path.join(__dirname,'public','style.css')).pipe(res); }
    json(res,404,{error:'Not found'});
  } catch (error) { json(res,500,{error:error.message}); }
});
server.listen(PORT, () => console.log(`KaamLog is running on http://localhost:${PORT}`));
