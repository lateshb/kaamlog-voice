const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { extract: extractDraft } = require('./server/nlp/extract');
const { findMatches } = require('./server/nlp/match');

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
CREATE TABLE IF NOT EXISTS issue_events (id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL, type TEXT NOT NULL, from_value TEXT, to_value TEXT, body TEXT, update_id INTEGER, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS labour_logs (id INTEGER PRIMARY KEY, update_id INTEGER NOT NULL, project_id INTEGER NOT NULL, category TEXT NOT NULL, count REAL, hours REAL, area_id INTEGER, area_text TEXT, date TEXT NOT NULL, direction TEXT NOT NULL DEFAULT 'present', confidence TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, update_id INTEGER, issue_id INTEGER, title TEXT NOT NULL, description TEXT, due_date TEXT, priority TEXT NOT NULL DEFAULT 'Medium', assigned_to TEXT, status TEXT NOT NULL DEFAULT 'Open', completed_at TEXT, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'user');
CREATE TABLE IF NOT EXISTS milestones (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, area_id INTEGER, stage_key TEXT NOT NULL, label TEXT NOT NULL, weight REAL NOT NULL, status TEXT NOT NULL DEFAULT 'planned', progress REAL NOT NULL DEFAULT 0, done_at TEXT, source_update_id INTEGER, UNIQUE(project_id,stage_key,area_id));
CREATE TABLE IF NOT EXISTS match_dismissals (project_id INTEGER NOT NULL, transcript_hash TEXT NOT NULL, issue_id INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(project_id,transcript_hash,issue_id));
CREATE TABLE IF NOT EXISTS voice_recordings (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, client_id TEXT NOT NULL, mime_type TEXT NOT NULL, duration_seconds REAL, transcript TEXT, audio_data_url TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(project_id,client_id));`);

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
ensureColumn('projects', 'owner_name', 'TEXT');
ensureColumn('projects', 'start_date', 'TEXT');
ensureColumn('projects', 'target_date', 'TEXT');
ensureColumn('projects', 'project_type', "TEXT NOT NULL DEFAULT 'residential'");
ensureColumn('projects', 'status', "TEXT NOT NULL DEFAULT 'active'");
ensureColumn('issues', 'material_key', 'TEXT');
ensureColumn('updates', 'synced_at', 'TEXT');
ensureColumn('updates', 'audio_recording_id', 'INTEGER');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_updates_client_id ON updates(project_id,client_id) WHERE client_id IS NOT NULL');

function seed(){
 const at=(offset,hour=10)=>{const date=new Date();date.setDate(date.getDate()+offset);date.setHours(hour,30,0,0);return date.toISOString()};
 const day=(offset)=>{const date=new Date();date.setDate(date.getDate()+offset);return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')};
 if(!db.prepare('SELECT id FROM projects LIMIT 1').get()){
  db.exec('BEGIN IMMEDIATE');
  try{
   const addProject=db.prepare('INSERT INTO projects (id,name,location,progress,areas,owner_name,start_date,target_date,project_type,status) VALUES (?,?,?,?,?,?,?,?,?,?)');
   addProject.run(1,'Sharma Residence','Indore, Madhya Pradesh',0,JSON.stringify(['Ground floor','First floor','Bathroom 1','Bathroom 2','Kitchen','Terrace','Staircase']),'Mr. Sharma',day(-45),day(75),'new house','active');
   addProject.run(2,'Mehta Renovation','Bhopal, Madhya Pradesh',0,JSON.stringify(['Kitchen','Bathroom 1','Living room','Terrace']),'Mehta Family',day(-20),day(30),'renovation','active');
   const addArea=db.prepare('INSERT INTO areas (project_id,name,kind,sort) VALUES (?,?,?,?)');
   ['Ground floor','First floor','Bathroom 1','Bathroom 2','Kitchen','Terrace','Staircase'].forEach((name,index)=>addArea.run(1,name,name.toLowerCase().includes('floor')?'floor':'room',index));
   ['Kitchen','Bathroom 1','Living room','Terrace'].forEach((name,index)=>addArea.run(2,name,'room',index));
   const addPerson=db.prepare('INSERT INTO people (project_id,name,role,phone,aliases) VALUES (?,?,?,?,?)');
   [
    [1,'Ramesh','supervisor','',['ramesh','ramesh bhai']],
    [1,'Sanjay','electrician','',['sanjay','sanjay bhai']],
    [1,'Imran','plumber','',['imran','imran bhai']],
    [1,'Gupta Traders','supplier','',['gupta','gupta traders','gupta ji']],
    [1,'Mr. Sharma','owner','',['sharma','mr sharma']],
    [2,'Priya','supervisor','',['priya','priya ji']],
    [2,'Rahul','plumber','',['rahul','rahul bhai']],
    [2,'Mehta Family','owner','',['mehta','mehta family']]
   ].forEach(person=>addPerson.run(person[0],person[1],person[2],person[3],JSON.stringify(person[4])));
   const areaId=(pid,name)=>db.prepare('SELECT id FROM areas WHERE project_id=? AND name=?').get(pid,name)?.id||null;
   const addUpdate=db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,attachments,created_at,transcript_lang,input_mode,reporter_name) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
   const addItem=db.prepare('INSERT INTO update_items (update_id,activity,trade,area_id,area_text,status,note,confidence) VALUES (?,?,?,?,?,?,?,?)');
   const addMaterial=db.prepare('INSERT INTO material_logs (update_id,project_id,material_key,material_label,quantity,unit,direction,area_id,confidence) VALUES (?,?,?,?,?,?,?,?,?)');
   const addLabour=db.prepare('INSERT INTO labour_logs (update_id,project_id,category,count,hours,area_id,area_text,date,direction,confidence) VALUES (?,?,?,?,?,?,?,?,?,?)');
   const addRecord=(pid,transcript,work,area,status,reporter,createdAt,items,materials=[],labour=[])=>{
    const result=addUpdate.run(pid,transcript,work,area,status,'[]','[]',createdAt,'hi-IN','demo',reporter);
    const id=Number(result.lastInsertRowid);
    for(const item of items)addItem.run(id,item.activity,item.trade||'other',areaId(pid,item.area)||null,item.area||'',item.status||'unknown',item.note||transcript,JSON.stringify({evidence:item.note||transcript,level:'high'}));
    for(const m of materials)addMaterial.run(id,pid,m.key,m.label,m.quantity??null,m.unit??null,m.direction,m.area?areaId(pid,m.area):null,JSON.stringify({evidence:m.evidence||transcript,quantity:m.quantity?'high':'missing',unit:m.unit?'high':'missing'}));
    for(const l of labour)addLabour.run(id,pid,l.category,l.count??null,l.hours??null,l.area?areaId(pid,l.area):null,l.area||'',createdAt.slice(0,10),l.direction||'present',JSON.stringify({evidence:l.evidence||transcript}));
    return id;
   };
   // Three-day end-to-end narrative: report → assign → supplier update → receive → close.
   const reportId=addRecord(1,
    'First floor shuttering complete. Bathroom 2 plumbing blocked because CPVC pipes have not arrived. Four carpenters and two helpers worked today.',
    'Shuttering completed; Bathroom 2 plumbing blocked','First floor / Bathroom 2','Pending','Ramesh',at(-2,9),
    [{activity:'Shuttering',trade:'civil',area:'First floor',status:'completed'},{activity:'Plumbing',trade:'plumbing',area:'Bathroom 2',status:'blocked'}],
    [],
    [{category:'carpenter',count:4,area:'First floor',direction:'present'},{category:'helper',count:2,area:'First floor',direction:'present'}]
   );
   const issueInsert=db.prepare('INSERT INTO issues (project_id,description,area,status,owner,priority,due_date,created_at,resolution_note,source_update_id,trade,blocker_type,owner_person_id,material_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
   const issueResult=issueInsert.run(1,'CPVC pipes not delivered; Bathroom 2 plumbing cannot start.','Bathroom 2','Open','Ramesh','High',day(-1),at(-2,9),'',reportId,'plumbing','material',db.prepare("SELECT id FROM people WHERE project_id=1 AND name='Ramesh'").get().id,'pipes');
   const issueId=Number(issueResult.lastInsertRowid);
   const addEvent=db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,update_id,created_at) VALUES (?,?,?,?,?,?,?)');
   addEvent.run(issueId,'created','','Open','Reported by Ramesh',reportId,at(-2,9));
   addEvent.run(issueId,'assigned','','Ramesh','Assigned to site supervisor',reportId,at(-2,9));
   const taskResult=db.prepare('INSERT INTO tasks (project_id,update_id,issue_id,title,description,due_date,priority,assigned_to,status,created_at,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(1,reportId,issueId,'Confirm CPVC pipe delivery','Call Gupta Traders and confirm delivery to Bathroom 2.',day(-1),'High','Ramesh','Open',at(-2,9),'demo');
   const taskId=Number(taskResult.lastInsertRowid);
   db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(issueId,'Called Gupta Traders. Delivery was promised for tomorrow morning.',at(-1,10));
   addEvent.run(issueId,'comment','','','Supplier promised next-morning delivery.',reportId,at(-1,10));
   db.prepare("UPDATE issues SET status='In progress' WHERE id=?").run(issueId);
   addEvent.run(issueId,'status_changed','Open','In progress','Delivery confirmation received',reportId,at(-1,10));
   addRecord(1,'Gupta Traders confirmed CPVC pipes will reach the site tomorrow morning. Bathroom 2 plumbing is waiting for delivery.','CPVC pipe delivery follow-up','Bathroom 2','Pending','Ramesh',at(-1,10),
    [{activity:'Plumbing material follow-up',trade:'plumbing',area:'Bathroom 2',status:'pending'}],
    [{key:'pipes',label:'CPVC pipes',quantity:'',unit:'',direction:'ordered',area:'Bathroom 2',evidence:'Delivery confirmed for tomorrow'}]
   );
   const closeId=addRecord(1,'CPVC pipes received at site. Bathroom 2 plumbing completed.','Bathroom 2 plumbing completed','Bathroom 2','Completed','Ramesh',at(0,9),
    [{activity:'Plumbing',trade:'plumbing',area:'Bathroom 2',status:'completed'}],
    [{key:'pipes',label:'CPVC pipes',quantity:'',unit:'',direction:'received',area:'Bathroom 2',evidence:'CPVC pipes received'}]
   );
   db.prepare("UPDATE issues SET status='Resolved',resolution_note='CPVC pipes received; Bathroom 2 plumbing completed.',resolved_at=?,resolved_by_update_id=? WHERE id=?").run(at(0,9),closeId,issueId);
   addEvent.run(issueId,'resolved','In progress','Resolved','CPVC pipes received; Bathroom 2 plumbing completed.',closeId,at(0,9));
   db.prepare("UPDATE tasks SET status='Completed',completed_at=? WHERE id=?").run(at(0,9),taskId);
   // Independent project demonstrates the same workflow without cross-project leakage.
   addRecord(2,'Kitchen tiles removed. New tiles are required before fitting can start.','Kitchen tile preparation','Kitchen','In progress','Priya',at(-2,11),
    [{activity:'Tile removal',trade:'finishing',area:'Kitchen',status:'completed'}],
    [{key:'tiles',label:'Floor tiles',quantity:'',unit:'',direction:'required',area:'Kitchen',evidence:'New tiles are required'}]
   );
   const secondIssue=issueInsert.run(2,'New floor tiles required for kitchen fitting.','Kitchen','Open','Priya','Medium',day(1),at(-2,11),'',null,'finishing','material',db.prepare("SELECT id FROM people WHERE project_id=2 AND name='Priya'").get().id,'tiles');
   addEvent.run(Number(secondIssue.lastInsertRowid),'created','','Open','Kitchen tile preparation issue',null,at(-2,11));
   db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(Number(secondIssue.lastInsertRowid),'Supplier quotation requested.',at(-1,12));
   addEvent.run(Number(secondIssue.lastInsertRowid),'comment','','','Supplier quotation requested.',null,at(-1,12));
   db.prepare("UPDATE tasks SET status='Completed',completed_at=? WHERE id=?").run(at(0,9),taskId);
   // Seed weighted milestones as a baseline; current progress is computed from this plan.
   createDefaultMilestones(1);
   createDefaultMilestones(2);
   db.prepare("UPDATE milestones SET status='done',progress=100 WHERE project_id=1 AND stage_key IN ('foundation','plinth','columns','slabs','brickwork','conduit')").run();
   db.prepare("UPDATE milestones SET status='in_progress',progress=45 WHERE project_id=1 AND stage_key='plumbing'").run();
   db.prepare("UPDATE milestones SET status='done',progress=100 WHERE project_id=2 AND stage_key='demolition'").run();
   db.prepare("UPDATE milestones SET status='in_progress',progress=25 WHERE project_id=2 AND stage_key='plumbing_electrical'").run();
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error}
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

function projectId(value) {
  const id = Number(value || 1);
  return db.prepare('SELECT id FROM projects WHERE id=?').get(id) ? id : 1;
}

function findFollowUps(project,draft,transcript) {
  const hash=transcriptHash(transcript);
  const excluded=db.prepare('SELECT issue_id FROM match_dismissals WHERE project_id=? AND transcript_hash=?').all(project).map(row=>row.issue_id);
  const open=db.prepare("SELECT * FROM issues WHERE project_id=? AND status!='Resolved'").all(project);
  return findMatches(open,draft,transcript,{excludedIssueIds:excluded});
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
  const source=issue.source_update_id?db.prepare('SELECT id,transcript,work,area,status,created_at,reporter_name,input_mode FROM updates WHERE id=?').get(issue.source_update_id):null;
  const events=db.prepare('SELECT * FROM issue_events WHERE issue_id=? ORDER BY created_at,id').all(issue.id);
  return {...issue,comments:db.prepare('SELECT * FROM comments WHERE issue_id=? ORDER BY created_at DESC').all(issue.id),events,source_update:source};
}

function transcriptHash(value) {
  const normalized=String(value||'').toLowerCase().normalize('NFKC').replace(/[^\\p{L}\\p{N}]+/gu,' ').trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
function isoDate(date=new Date()) {
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function relativeIso(days,hour=10) {
  const date=new Date();date.setDate(date.getDate()+days);date.setHours(hour,30,0,0);return date.toISOString();
}
function createDefaultMilestones(project) {
  const rows=project===2?[
    ['demolition','Demolition and preparation',15],['plumbing_electrical','Plumbing and electrical',20],['waterproofing','Waterproofing',10],['tiling','Tiling and flooring',25],['painting','Painting',15],['fixtures','Fixtures and handover',15]
  ]:[
    ['foundation','Excavation and foundation',10],['plinth','Plinth',5],['columns','Columns',8],['slabs','Slabs',12],['brickwork','Brickwork',10],['conduit','Electrical conduit',5],['plumbing','Plumbing rough-in',5],['plaster','Plaster',10],['waterproofing','Waterproofing',3],['flooring','Flooring and tiles',10],['doors','Doors and windows',6],['electrical_finish','Electrical fitting',4],['painting','Painting',8],['finishing','Finishing and cleaning',4]
  ];
  const insert=db.prepare('INSERT OR IGNORE INTO milestones (project_id,stage_key,label,weight,status,progress) VALUES (?,?,?,?,?,?)');
  for(const [key,label,weight] of rows)insert.run(project,key,label,weight,'planned',0);
}
function dashboard(requestedProject,role='owner') {
  const id=projectId(requestedProject);
  const projects=db.prepare('SELECT * FROM projects ORDER BY id').all().map(project=>({...project,areas:parseJSON(project.areas)}));
  const project=projects.find(item=>item.id===id);
  const areas=db.prepare('SELECT * FROM areas WHERE project_id=? ORDER BY sort,id').all(id);
  const people=db.prepare('SELECT id,name,role,aliases FROM people WHERE project_id=? ORDER BY name').all(id).map(person=>({...person,aliases:parseJSON(person.aliases)}));
  project.areas=areas.length?areas:project.areas.map((name,index)=>({id:null,name,kind:'room',sort:index}));
  createDefaultMilestones(id);
  const updates=db.prepare('SELECT * FROM updates WHERE project_id=? ORDER BY created_at DESC').all(id)
    .map(update=>({...update,materials:parseJSON(update.materials),attachments:parseJSON(update.attachments),
      items:db.prepare('SELECT * FROM update_items WHERE update_id=? ORDER BY id').all(update.id),
      recording:update.audio_recording_id?db.prepare('SELECT id,mime_type,duration_seconds,created_at FROM voice_recordings WHERE id=? AND project_id=?').get(update.audio_recording_id,id):null,
      material_logs:db.prepare('SELECT * FROM material_logs WHERE update_id=? ORDER BY id').all(update.id),
      labour_logs:db.prepare('SELECT * FROM labour_logs WHERE update_id=? ORDER BY id').all(update.id),
      tasks:db.prepare('SELECT * FROM tasks WHERE update_id=? ORDER BY id').all(update.id)}));
  const issues=db.prepare("SELECT * FROM issues WHERE project_id=? ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In progress' THEN 1 ELSE 2 END, CASE priority WHEN 'High' THEN 0 WHEN 'Medium' THEN 1 ELSE 2 END, created_at DESC").all(id).map(getIssue);
  const tasks=db.prepare("SELECT * FROM tasks WHERE project_id=? ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In progress' THEN 1 ELSE 2 END, COALESCE(due_date,'9999-12-31'),created_at DESC").all(id);
  const labour=db.prepare('SELECT * FROM labour_logs WHERE project_id=? ORDER BY date DESC,id DESC').all(id);
  const milestones=db.prepare('SELECT * FROM milestones WHERE project_id=? ORDER BY id').all(id);
  const totalWeight=milestones.reduce((sum,item)=>sum+Number(item.weight||0),0)||100;
  const earned=milestones.reduce((sum,item)=>sum+Number(item.weight||0)*(item.status==='done'?1:item.status==='in_progress'?Math.max(0,Math.min(1,Number(item.progress||0)/100)):0),0);
  const progress=Math.round(earned/totalWeight*100);
  project.progress=progress;
  const today=isoDate();
  const weekStart=new Date();weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));weekStart.setHours(0,0,0,0);
  const weekStartIso=weekStart.toISOString();
  const openIssues=issues.filter(issue=>issue.status!=='Resolved');
  const overdueTasks=tasks.filter(task=>task.status!=='Completed'&&task.due_date&&task.due_date<today);
  const overdueIssues=openIssues.filter(issue=>issue.due_date&&issue.due_date<today);
  const resolvedThisWeek=issues.filter(issue=>issue.status==='Resolved'&&issue.resolved_at&&issue.resolved_at>=weekStartIso).length;
  const updatesThisWeek=updates.filter(update=>update.created_at>=weekStartIso).length;
  const materialTotals={};
  for(const entry of updates.flatMap(update=>update.material_logs||[])){
    const key=entry.material_key+'|'+(entry.unit||'not stated');
    if(!materialTotals[key])materialTotals[key]={material_key:entry.material_key,label:entry.material_label,unit:entry.unit||'',used:0,received:0,short:0,ordered:0,entries:0};
    const bucket=materialTotals[key];bucket.entries++;
    const quantity=Number(entry.quantity);
    if(Number.isFinite(quantity)){
      if(entry.direction==='used')bucket.used+=quantity;
      if(entry.direction==='received')bucket.received+=quantity;
      if(entry.direction==='short'||entry.direction==='required')bucket.short+=quantity;
      if(entry.direction==='ordered')bucket.ordered+=quantity;
    }
  }
  return{projects,project,areas:project.areas,people,updates,issues,tasks,labour,milestones,
    summary:{progress,updates_this_week:updatesThisWeek,open_issues:openIssues.length,overdue:overdueTasks.length+overdueIssues.length,resolved_this_week:resolvedThisWeek,latest_update:updates[0]||null},
    material_totals:Object.values(materialTotals),role:role==='field'?'field':'owner'};
}
function sendStatic(res, type, file) {
  res.writeHead(200, {'Content-Type':type,'Cache-Control':'no-store, max-age=0'}); fs.createReadStream(path.join(__dirname,'public',file)).pipe(res);
}

const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const project = projectId(url.searchParams.get('project'));
    if (req.method === 'GET' && url.pathname === '/api/health') return json(res,200,{ok:true,service:'kaamlog',time:now()});
    if (req.method === 'GET' && url.pathname === '/api/dashboard') return json(res,200,dashboard(project,url.searchParams.get('role')||'owner'));
    if (req.method === 'GET' && url.pathname === '/api/projects') return json(res,200,dashboard(project).projects);

    const projectDashboard=url.pathname.match(/^\/api\/projects\/(\d+)\/dashboard$/);
    if(req.method==='GET'&&projectDashboard)return json(res,200,dashboard(Number(projectDashboard[1]),url.searchParams.get('role')||'owner'));
    const projectIssues=url.pathname.match(/^\/api\/projects\/(\d+)\/issues$/);
    if(req.method==='GET'&&projectIssues){
      const projectNumber=Number(projectIssues[1]),status=url.searchParams.get('status'),overdueOnly=url.searchParams.get('overdue')==='1';
      const today=isoDate();
      let list=db.prepare('SELECT * FROM issues WHERE project_id=? ORDER BY created_at DESC').all(projectNumber).map(getIssue);
      if(status)list=list.filter(item=>item.status.toLowerCase()===status.toLowerCase());
      if(overdueOnly)list=list.filter(item=>item.status!=='Resolved'&&item.due_date&&item.due_date<today);
      return json(res,200,list);
    }
    if(req.method==='GET'&&url.pathname==='/api/materials'){
      const data=dashboard(project);
      return json(res,200,{totals:data.material_totals,transactions:data.updates.flatMap(update=>(update.material_logs||[]).map(entry=>({...entry,update_id:update.id,created_at:update.created_at,transcript:update.transcript})))});
    }
    if(req.method==='GET'&&url.pathname==='/api/tasks'){
      const status=url.searchParams.get('status'),person=url.searchParams.get('person'),today=isoDate();
      let rows=db.prepare('SELECT * FROM tasks WHERE project_id=? ORDER BY COALESCE(due_date,\'9999-12-31\'),created_at DESC').all(project);
      if(status)rows=rows.filter(task=>task.status.toLowerCase()===status.toLowerCase());
      if(person)rows=rows.filter(task=>String(task.assigned_to||'').toLowerCase().includes(person.toLowerCase()));
      if(url.searchParams.get('overdue')==='1')rows=rows.filter(task=>task.status!=='Completed'&&task.due_date&&task.due_date<today);
      return json(res,200,rows);
    }
    if(req.method==='GET'&&url.pathname==='/api/milestones')return json(res,200,db.prepare('SELECT * FROM milestones WHERE project_id=? ORDER BY id').all(project));

    if (req.method === 'POST' && url.pathname === '/api/extract') {
      const input=await parseBody(req),transcript=normal(input.transcript);
      if(!transcript)return json(res,400,{error:'A transcript is required.'});
      if(transcript.length>2000)return json(res,413,{error:'Keep each update under 2,000 characters.'});
      const data=dashboard(projectId(input.project_id));
      const draft=extractDraft(transcript,{areas:data.areas,people:data.people,now:new Date()});
      draft.matches=findFollowUps(data.project.id,draft,transcript);
      draft.transcript=transcript;
      return json(res,200,draft);
    }
    if(req.method==='POST'&&url.pathname==='/api/recordings'){
      const input=await parseBody(req),selectedProject=projectId(input.project_id);
      const clientId=normal(input.client_id),dataUrl=String(input.audio_data_url||'');
      if(!clientId||!dataUrl.startsWith('data:audio/'))return json(res,400,{error:'A recording ID and audio file are required.'});
      if(dataUrl.length>5_500_000)return json(res,413,{error:'Audio recording exceeds the 4 MB limit.'});
      const previous=db.prepare('SELECT id FROM voice_recordings WHERE project_id=? AND client_id=?').get(selectedProject,clientId);
      if(previous)return json(res,200,{id:previous.id,duplicate:true});
      const result=db.prepare('INSERT INTO voice_recordings (project_id,client_id,mime_type,duration_seconds,transcript,audio_data_url,created_at) VALUES (?,?,?,?,?,?,?)')
        .run(selectedProject,clientId,normal(input.mime_type||'audio/webm'),Number(input.duration_seconds)||null,normal(input.transcript),dataUrl,now());
      return json(res,201,{id:Number(result.lastInsertRowid),client_id:clientId,saved:'server'});
    }
    const recordingAudio=url.pathname.match(/^\/api\/recordings\/(\d+)\/audio$/);
    if(req.method==='GET'&&recordingAudio){
      const recording=db.prepare('SELECT id,mime_type,audio_data_url,created_at FROM voice_recordings WHERE id=? AND project_id=?').get(Number(recordingAudio[1]),project);
      return recording?json(res,200,{id:recording.id,mime_type:recording.mime_type,audio_data_url:recording.audio_data_url,created_at:recording.created_at}):json(res,404,{error:'Recording not found.'});
    }
    if(req.method==='POST'&&url.pathname==='/api/matches/dismiss'){
      const input=await parseBody(req),selectedProject=projectId(input.project_id),issueId=Number(input.issue_id),hash=transcriptHash(input.transcript);
      const issue=db.prepare('SELECT id FROM issues WHERE id=? AND project_id=?').get(issueId,selectedProject);
      if(!issue)return json(res,404,{error:'Issue not found in this project.'});
      db.prepare('INSERT OR IGNORE INTO match_dismissals (project_id,transcript_hash,issue_id,created_at) VALUES (?,?,?,?)').run(selectedProject,hash,issueId,now());
      return json(res,200,{ok:true});
    }
    if (req.method === 'POST' && url.pathname === '/api/updates') {
      const input=await parseBody(req);
      const selectedProject=projectId(input.project_id);
      const transcript=normal(input.transcript);
      if(!transcript)return json(res,400,{error:'A spoken or typed update is required.'});
      if(transcript.length>2000)return json(res,413,{error:'Keep each update under 2,000 characters.'});
      const clientId=normal(input.client_id);
      if(clientId){
        const duplicate=db.prepare('SELECT id FROM updates WHERE project_id=? AND client_id=?').get(selectedProject,clientId);
        if(duplicate)return json(res,200,{id:duplicate.id,duplicate:true});
      }
      const items=Array.isArray(input.items)?input.items.slice(0,30):[];
      const materials=Array.isArray(input.materials)?input.materials.slice(0,50):[];
      const labour=Array.isArray(input.labour)?input.labour.slice(0,30):[];
      const issueDrafts=Array.isArray(input.issues)?input.issues.slice(0,20):(normal(input.issue?.description)?[input.issue]:[]);
      const taskDrafts=Array.isArray(input.tasks)?input.tasks.slice(0,40):[];
      const milestones=Array.isArray(input.milestones)?input.milestones.slice(0,40):[];
      if(issueDrafts.some(item=>!normal(item.description)))return json(res,400,{error:'Every follow-up needs a description.'});
      if(taskDrafts.some(item=>!normal(item.title)))return json(res,400,{error:'Every task needs a title.'});
      if(Number(input.resolve_issue_id)&&!normal(input.resolution_note))return json(res,400,{error:'Add a resolution note before resolving an issue.'});
      const attachments=Array.isArray(input.attachments)?input.attachments.filter(item=>String(item).startsWith('data:image/')).slice(0,5):[];
      let saved;
      db.exec('BEGIN IMMEDIATE');
      try{
        const result=db.prepare('INSERT INTO updates (project_id,transcript,work,area,status,materials,attachments,created_at,transcript_lang,input_mode,reporter_name,client_id,audio_recording_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(selectedProject,transcript,normal(input.work),normal(input.area),input.status||'In progress',JSON.stringify(materials),JSON.stringify(attachments),now(),normal(input.transcript_lang),normal(input.input_mode||'typed'),normal(input.reporter_name),clientId||null,Number(input.recording_id)||null);
        const updateId=Number(result.lastInsertRowid);
        const draftItems=items.length?items:[{activity:normal(input.work)||'Site note',trade:'other',area_id:null,area_text:normal(input.area),status:'unknown',note:transcript,confidence:{}}];
        const insertItem=db.prepare('INSERT INTO update_items (update_id,activity,trade,area_id,area_text,status,note,confidence) VALUES (?,?,?,?,?,?,?,?)');
        draftItems.forEach(item=>insertItem.run(updateId,normal(item.activity)||'Site note',normal(item.trade)||'other',item.area_id||null,normal(item.area_text||item.area),normal(item.status||'unknown'),normal(item.note),JSON.stringify(item.confidence||{})));
        const insertMaterial=db.prepare('INSERT INTO material_logs (update_id,project_id,material_key,material_label,quantity,unit,direction,area_id,confidence) VALUES (?,?,?,?,?,?,?,?,?)');
        materials.forEach(material=>insertMaterial.run(updateId,selectedProject,normal(material.material_key||material.key||material.name),normal(material.material_label||material.name),normal(material.quantity)||null,normal(material.unit)||null,normal(material.direction||'mentioned'),material.area_id||null,JSON.stringify(material.confidence||{})));
        const insertLabour=db.prepare('INSERT INTO labour_logs (update_id,project_id,category,count,hours,area_id,area_text,date,direction,confidence) VALUES (?,?,?,?,?,?,?,?,?,?)');
        labour.forEach(entry=>insertLabour.run(updateId,selectedProject,normal(entry.category||'general labour'),entry.count===''||entry.count==null?null:Number(entry.count),entry.hours===''||entry.hours==null?null:Number(entry.hours),entry.area_id||null,normal(entry.area_text),isoDate(),normal(entry.direction||'present'),JSON.stringify(entry.confidence||{})));
        const issueIds=[];
        for(const item of issueDrafts){
          const issueResult=db.prepare('INSERT INTO issues (project_id,description,area,status,owner,priority,due_date,created_at,resolution_note) VALUES (?,?,?,?,?,?,?,?,?)')
            .run(selectedProject,normal(item.description),normal(item.area_text||item.area||input.area),'Open',normal(item.owner||item.owner_suggestion),item.priority||'Medium',normal(item.due_date)||null,now(),'');
          const issueId=Number(issueResult.lastInsertRowid);
          db.prepare('UPDATE issues SET source_update_id=?,trade=?,blocker_type=?,owner_person_id=?,material_key=? WHERE id=?')
            .run(updateId,normal(item.trade),normal(item.blocker_type||'other'),item.owner_person_id||null,normal(item.material_key),issueId);
          db.prepare('INSERT INTO issue_events (issue_id,type,body,update_id,created_at) VALUES (?,?,?,?,?)')
            .run(issueId,'created',normal(item.description),updateId,now());
          issueIds.push(issueId);
        }
        const insertTask=db.prepare('INSERT INTO tasks (project_id,update_id,issue_id,title,description,due_date,priority,assigned_to,status,created_at,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
        const taskIds=[];
        for(const task of taskDrafts){
          const issueId=Number.isInteger(task.issue_index)?(issueIds[task.issue_index]||null):Number(task.issue_id)||null;
          const inserted=insertTask.run(selectedProject,updateId,issueId,normal(task.title),normal(task.description),normal(task.due_date)||null,task.priority||'Medium',normal(task.assigned_to),task.status||'Open',now(),task.source||'voice_suggestion');
          taskIds.push(Number(inserted.lastInsertRowid));
        }
        for(const milestone of milestones){
          if(!milestone.stage_key&&!milestone.id)continue;
          if(milestone.id)db.prepare('UPDATE milestones SET status=?,progress=?,done_at=?,source_update_id=? WHERE id=? AND project_id=?')
            .run(milestone.status||'done',Number(milestone.progress??100),milestone.status==='done'?now():null,updateId,Number(milestone.id),selectedProject);
          else db.prepare('UPDATE milestones SET status=?,progress=?,done_at=?,source_update_id=? WHERE stage_key=? AND project_id=?')
            .run(milestone.status||'done',Number(milestone.progress??100),milestone.status==='done'?now():null,updateId,normal(milestone.stage_key),selectedProject);
        }
        let resolved=null;
        if(Number(input.resolve_issue_id)){
          const candidate=db.prepare('SELECT * FROM issues WHERE id=? AND project_id=?').get(Number(input.resolve_issue_id),selectedProject);
          if(!candidate)throw new Error('The selected follow-up no longer exists in this project.');
          if(candidate.status!=='Resolved'){
            db.prepare('UPDATE issues SET status=?,resolution_note=?,resolved_at=?,resolved_by_update_id=? WHERE id=?')
              .run('Resolved',normal(input.resolution_note),now(),updateId,candidate.id);
            db.prepare('INSERT INTO issue_events (issue_id,type,body,update_id,created_at) VALUES (?,?,?,?,?)')
              .run(candidate.id,'resolved',normal(input.resolution_note),updateId,now());
            resolved={id:candidate.id};
          }
        }
        db.exec('COMMIT');
        saved={id:updateId,issue:issueIds.length?{id:issueIds[0],created:true}:null,issue_ids:issueIds,task_ids:taskIds,resolved,
          counts:{items:draftItems.length,materials:materials.length,labour:labour.length,issues:issueIds.length,tasks:taskIds.length,milestones:milestones.length}};
      }catch(error){db.exec('ROLLBACK');throw error}
      return json(res,201,saved);
    }
    const issueDetail=url.pathname.match(/^\/api\/issues\/(\d+)$/);
    if(req.method==='GET'&&issueDetail){
      const row=db.prepare('SELECT * FROM issues WHERE id=? AND project_id=?').get(Number(issueDetail[1]),project);
      return row?json(res,200,getIssue(row)):json(res,404,{error:'Issue not found'});
    }
    if (req.method === 'PATCH' && /^\/api\/issues\/\d+$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/').pop()),input=await parseBody(req),current=db.prepare('SELECT * FROM issues WHERE id=? AND project_id=?').get(id,project);
      if(!current)return json(res,404,{error:'Issue not found in this project.'});
      const allowedStatus=['Open','In progress','Resolved'];
      const allowedPriority=['Low','Medium','High'];
      if(input.status&&!allowedStatus.includes(input.status))return json(res,400,{error:'Invalid issue status.'});
      if(input.priority&&!allowedPriority.includes(input.priority))return json(res,400,{error:'Invalid priority.'});
      if(input.status==='Resolved'&&!normal(input.resolution_note)&&!normal(current.resolution_note))return json(res,400,{error:'Add a resolution note before closing this issue.'});
      const next={
        status:input.status||current.status,
        owner:input.owner??current.owner,
        priority:input.priority||current.priority,
        due_date:input.due_date??current.due_date,
        resolution_note:input.resolution_note??current.resolution_note
      };
      const resolvedAt=next.status==='Resolved'?(current.resolved_at||now()):null;
      const resolvedBy=next.status==='Resolved'?current.resolved_by_update_id:null;
      db.exec('BEGIN IMMEDIATE');
      try{
        db.prepare('UPDATE issues SET status=?,owner=?,priority=?,due_date=?,resolution_note=?,resolved_at=?,resolved_by_update_id=? WHERE id=?')
          .run(next.status,next.owner,next.priority,next.due_date,next.resolution_note,resolvedAt,resolvedBy,id);
        const events=[];
        if(next.status!==current.status)events.push({type:next.status==='Resolved'?'resolved':current.status==='Resolved'?'reopened':'status_changed',from:current.status,to:next.status,body:normal(input.resolution_note)});
        if(next.owner!==current.owner)events.push({type:'assigned',from:current.owner,to:next.owner,body:'Assignee updated'});
        if(next.priority!==current.priority)events.push({type:'priority_changed',from:current.priority,to:next.priority,body:'Priority updated'});
        if(next.due_date!==current.due_date)events.push({type:'due_date_changed',from:current.due_date,to:next.due_date,body:'Follow-up date updated'});
        const log=db.prepare('INSERT INTO issue_events (issue_id,type,from_value,to_value,body,created_at) VALUES (?,?,?,?,?,?)');
        events.forEach(event=>log.run(id,event.type,event.from||'',event.to||'',event.body||'',now()));
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error}
      return json(res,200,{ok:true,issue:getIssue(db.prepare('SELECT * FROM issues WHERE id=?').get(id))});
    }
    if (req.method === 'POST' && /^\/api\/issues\/\d+\/comments$/.test(url.pathname)) {
      const id=Number(url.pathname.split('/')[3]),input=await parseBody(req),issue=db.prepare('SELECT id FROM issues WHERE id=? AND project_id=?').get(id,project);
      const body=normal(input.body);
      if(!issue)return json(res,404,{error:'Issue not found in this project.'});
      if(!body)return json(res,400,{error:'Comment cannot be empty.'});
      if(body.length>1000)return json(res,413,{error:'Comments must be 1,000 characters or fewer.'});
      db.exec('BEGIN IMMEDIATE');
      try{
        db.prepare('INSERT INTO comments (issue_id,body,created_at) VALUES (?,?,?)').run(id,body,now());
        db.prepare('INSERT INTO issue_events (issue_id,type,body,created_at) VALUES (?,?,?,?)').run(id,'comment',body,now());
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error}
      return json(res,201,{ok:true});
    }
    if(req.method==='PATCH'&&/^\/api\/tasks\/\d+$/.test(url.pathname)){
      const id=Number(url.pathname.split('/').pop()),input=await parseBody(req),current=db.prepare('SELECT * FROM tasks WHERE id=? AND project_id=?').get(id,project);
      if(!current)return json(res,404,{error:'Task not found in this project.'});
      const status=input.status||current.status;
      if(!['Open','In progress','Completed','Cancelled'].includes(status))return json(res,400,{error:'Invalid task status.'});
      db.prepare('UPDATE tasks SET title=?,description=?,due_date=?,priority=?,assigned_to=?,status=?,completed_at=? WHERE id=?')
        .run(normal(input.title??current.title),normal(input.description??current.description),input.due_date??current.due_date,input.priority||current.priority,input.assigned_to??current.assigned_to,status,status==='Completed'?(current.completed_at||now()):null,id);
      return json(res,200,db.prepare('SELECT * FROM tasks WHERE id=?').get(id));
    }
    if(req.method==='PATCH'&&/^\/api\/milestones\/\d+$/.test(url.pathname)){
      const id=Number(url.pathname.split('/').pop()),input=await parseBody(req),current=db.prepare('SELECT * FROM milestones WHERE id=? AND project_id=?').get(id,project);
      if(!current)return json(res,404,{error:'Milestone not found in this project.'});
      const status=input.status||current.status,progress=Number(input.progress??(status==='done'?100:current.progress));
      if(!['planned','in_progress','done'].includes(status)||!Number.isFinite(progress)||progress<0||progress>100)return json(res,400,{error:'Invalid milestone status or progress.'});
      db.prepare('UPDATE milestones SET status=?,progress=?,done_at=? WHERE id=?')
        .run(status,progress,status==='done'?(current.done_at||now()):null,id);
      return json(res,200,db.prepare('SELECT * FROM milestones WHERE id=?').get(id));
    }
    if(req.method==='POST'&&url.pathname==='/api/people'){
      const input=await parseBody(req),name=normal(input.name),role=normal(input.role);
      if(!name||!role)return json(res,400,{error:'Name and role are required.'});
      const result=db.prepare('INSERT INTO people (project_id,name,role,phone,aliases) VALUES (?,?,?,?,?)')
        .run(project,name,role,normal(input.phone)||null,JSON.stringify(Array.isArray(input.aliases)?input.aliases:[]));
      return json(res,201,{id:Number(result.lastInsertRowid),name,role});
    }
        if(req.method==='GET'&&/^\/api\/updates\/\d+$/.test(url.pathname)){
      const id=Number(url.pathname.split('/').pop());
      const update=dashboard(project).updates.find(record=>record.id===id);
      return update?json(res,200,update):json(res,404,{error:'Update not found in this project.'});
    }
    if(req.method==='GET'&&url.pathname==='/api/updates'){
      const data=dashboard(project),area=url.searchParams.get('area'),trade=url.searchParams.get('trade'),status=url.searchParams.get('status');
      const from=url.searchParams.get('from'),to=url.searchParams.get('to');
      let rows=data.updates;
      if(area)rows=rows.filter(update=>update.area===area||(update.items||[]).some(item=>item.area_text===area));
      if(trade)rows=rows.filter(update=>(update.items||[]).some(item=>String(item.trade||'').toLowerCase()===trade.toLowerCase()));
      if(status)rows=rows.filter(update=>(update.items||[]).some(item=>String(item.status||'').toLowerCase()===status.toLowerCase()));
      if(from)rows=rows.filter(update=>update.created_at.slice(0,10)>=from);
      if(to)rows=rows.filter(update=>update.created_at.slice(0,10)<=to);
      return json(res,200,rows);
    }
    if (req.method === 'GET' && url.pathname === '/api/ask') {
      const question=normal(url.searchParams.get('q')).toLowerCase();
      const data=dashboard(project);
      const allUpdates=data.updates;
      const areaMatch=data.areas.find(area=>question.includes(String(area.name||'').toLowerCase()));
      const personMatch=data.people.find(person=>[person.name,...(person.aliases||[])].some(name=>question.includes(String(name).toLowerCase())));
      const today=isoDate();
      let from='',to=today;
      if(/\byesterday\b|\bkal\b|\bkal kya\b/.test(question)){from=isoDate(new Date(Date.now()-86400000));to=from}
      else if(/\btoday\b|\baaj\b/.test(question)){from=today}
      else if(/\bthis week\b|\bis week\b/.test(question)){const monday=new Date();monday.setDate(monday.getDate()-((monday.getDay()+6)%7));from=isoDate(monday)}
      else if(/\blast week\b|\bpichhle hafte\b/.test(question)){const monday=new Date();monday.setDate(monday.getDate()-((monday.getDay()+6)%7)-7);const sunday=new Date(monday);sunday.setDate(sunday.getDate()+6);from=isoDate(monday);to=isoDate(sunday)}
      else if(/\bthis month\b|\bis mahine\b/.test(question)){from=isoDate(new Date(new Date().getFullYear(),new Date().getMonth(),1))}
      else {const last=question.match(/last\s+(\d+)\s+days?/);if(last)from=isoDate(new Date(Date.now()-Number(last[1])*86400000))}
      const inRange=record=>{const date=String(record.created_at||'').slice(0,10);return(!from||date>=from)&&(!to||date<=to)};
      const scoped=allUpdates.filter(inRange).filter(update=>!areaMatch||update.area===areaMatch.name||(update.items||[]).some(item=>item.area_text===areaMatch.name));
      const sourcesFor=records=>{
        const ids=new Set();
        for(const record of records||[]){if(record.id&&record.transcript!==undefined)ids.add(record.id);else if(record.source_update_id)ids.add(record.source_update_id);else if(record.update_id)ids.add(record.update_id)}
        return [...ids].map(id=>allUpdates.find(update=>update.id===id)).filter(Boolean).slice(0,5).map(update=>({
          id:update.id,created_at:update.created_at,reporter_name:update.reporter_name||'',work:update.work||'Site update',area:update.area||'',transcript:update.transcript,
          url:'/api/updates/'+update.id
        }));
      };
      let answer='',sources=[],intent='unknown';
      if(/overdue|late|past due|deadline miss|due date cross/.test(question)){
        intent='overdue';
        const issues=data.issues.filter(item=>item.status!=='Resolved'&&item.due_date&&item.due_date<today&&(!areaMatch||String(item.area||'').toLowerCase()===areaMatch.name.toLowerCase()));
        const tasks=data.tasks.filter(item=>item.status!=='Completed'&&item.due_date&&item.due_date<today&&(!areaMatch||!item.issue_id||issues.some(issue=>issue.id===item.issue_id)));
        answer=issues.length||tasks.length?'Overdue: '+issues.map(item=>item.description+' (owner: '+(item.owner||'not assigned')+')').concat(tasks.map(item=>item.title+' (assigned to: '+(item.assigned_to||'not assigned')+')')).join('; ')+'.':'No overdue issues or tasks are recorded'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=sourcesFor([...issues,...tasks]);
      }else if(/assigned|responsible|ke paas|kisne|who owns|owner/.test(question)&&personMatch){
        intent='person';
        const issues=data.issues.filter(item=>item.status!=='Resolved'&&String(item.owner||'').toLowerCase().includes(personMatch.name.toLowerCase()));
        const tasks=data.tasks.filter(item=>item.status!=='Completed'&&String(item.assigned_to||'').toLowerCase().includes(personMatch.name.toLowerCase()));
        answer=issues.length||tasks.length?personMatch.name+' is responsible for: '+issues.map(item=>item.description).concat(tasks.map(item=>item.title)).join('; ')+'.':'No open issues or tasks are assigned to '+personMatch.name+'.';
        sources=sourcesFor([...issues,...tasks]);
      }else if(/pending|open|issue|resolve|baaki|bacha|atka|ruk|dikkat|problem|not done|what remains/.test(question)){
        intent='pending';
        const open=data.issues.filter(item=>item.status!=='Resolved'&&(!areaMatch||String(item.area||'').toLowerCase()===areaMatch.name.toLowerCase()));
        const pendingItems=scoped.flatMap(update=>(update.items||[]).filter(item=>['pending','blocked'].includes(item.status)).map(item=>({...item,source_update_id:update.id})));
        const openTasks=data.tasks.filter(task=>task.status!=='Completed'&&(!areaMatch||!task.issue_id||open.some(issue=>issue.id===task.issue_id)));
        answer=open.length||pendingItems.length||openTasks.length?'Pending: '+open.map(item=>item.description+' (owner: '+(item.owner||'not assigned')+')').concat(pendingItems.map(item=>item.activity+' ('+item.status+')')).concat(openTasks.map(item=>item.title)).join('; ')+'.':'No unresolved issues or pending work are recorded'+(areaMatch?' for '+areaMatch.name:'')+'.';
        sources=sourcesFor([...open,...pendingItems,...openTasks]);
      }else if(/complete|completed|done|finished|ho gaya|pura|poora|khatam/.test(question)){
        intent='completed';
        const records=scoped.flatMap(update=>(update.items||[]).filter(item=>item.status==='completed').map(item=>({...item,source_update_id:update.id})));
        answer=records.length?'Completed work: '+records.map(item=>item.activity+(item.area_text?' ('+item.area_text+')':'')).join('; ')+'.':'No completed work is recorded'+(from?' in that date range':'')+'.';
        sources=sourcesFor(records);
      }else if(/material|cement|brick|tile|sariya|steel|pipe|sand|ret|gitti|aggregate|inventory/.test(question)){
        intent='materials';
        const queryMaterial=question.match(/cement|brick|tile|sariya|steel|pipe|sand|ret|gitti|aggregate/);
        const records=scoped.flatMap(update=>(update.material_logs||[]).filter(entry=>!queryMaterial||String(entry.material_key+' '+entry.material_label).toLowerCase().includes(queryMaterial[0])).map(entry=>({...entry,source_update_id:update.id})));
        const totals={};
        for(const record of records){const key=(record.material_label||record.material_key)+'|'+(record.unit||'unit not stated');if(!totals[key])totals[key]={label:record.material_label||record.material_key,unit:record.unit||'unit not stated',used:0,received:0,short:0,ordered:0};const qty=Number(record.quantity);if(!Number.isFinite(qty))continue;if(record.direction==='used')totals[key].used+=qty;if(record.direction==='received')totals[key].received+=qty;if(record.direction==='short'||record.direction==='required')totals[key].short+=qty;if(record.direction==='ordered')totals[key].ordered+=qty}
        answer=records.length?'Recorded material transactions: '+Object.values(totals).map(total=>total.label+' — used '+total.used+' '+total.unit+', received '+total.received+' '+total.unit+', short '+total.short+' '+total.unit+', ordered '+total.ordered+' '+total.unit).join('; ')+'.':'No matching material transactions are recorded'+(from?' in that date range':'')+'.';
        sources=sourcesFor(records);
      }else if(/last update|recent update|when was|kab update|last time/.test(question)){
        intent='last_update';const latest=scoped[0];answer=latest?'Last update: '+latest.work+' on '+latest.created_at+' — '+latest.transcript:'No updates found'+(from?' in that date range':'')+'.';sources=sourcesFor(latest?[latest]:[]);
      }else if(areaMatch){
        intent='area_status';
        const latest=scoped[0],items=scoped.flatMap(update=>(update.items||[]).map(item=>({...item,source_update_id:update.id})));
        const currentByTrade=new Map();for(const item of items){if(!currentByTrade.has(item.trade))currentByTrade.set(item.trade,item)}
        const open=data.issues.filter(item=>item.status!=='Resolved'&&String(item.area||'').toLowerCase()===areaMatch.name.toLowerCase());
        answer=items.length||open.length?areaMatch.name+': '+[...currentByTrade.values()].map(item=>item.activity+' — '+item.status.replaceAll('_',' ')).concat(open.map(item=>'Issue: '+item.description)).join('; ')+'.':'No saved activity is recorded for '+areaMatch.name+'.';
        sources=sourcesFor([...currentByTrade.values(),...open]);
      }else{
        intent='recent';
        const recent=scoped.slice(0,5);
        answer=recent.length?'Recent project activity: '+recent.map(update=>update.work+' — '+update.status+' ('+update.created_at.slice(0,10)+')').join('; ')+'.':'No matching project records found.';
        sources=sourcesFor(recent);
      }
      return json(res,200,{intent,answer,sources,range:{from:from||null,to:to||null}});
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
