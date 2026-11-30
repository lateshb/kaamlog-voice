const MATERIALS = [
  ['cement', 'Cement', 'bag', ['cement','siment','cemant','सीमेंट','opc','ppc','bori cement']],
  ['sand', 'Sand', 'trolley', ['sand','ret','reti','baalu','बालू','रेत']],
  ['aggregate', 'Aggregate', 'brass', ['gitti','gitty','kapchi','khadi','20mm','10mm','गिट्टी']],
  ['bricks', 'Bricks', 'nos', ['brick','bricks','eent','int','ईंट','block','aac']],
  ['steel', 'Steel / sariya', 'kg', ['steel','sariya','saria','rod','tmt','सरिया']],
  ['binding_wire', 'Binding wire', 'kg', ['binding wire','bandhai taar']],
  ['shuttering', 'Shuttering', 'nos', ['shuttering','centring','plate','ballie','बल्ली']],
  ['concrete_rmc', 'RMC concrete', 'm³', ['rmc','ready mix','transit mixer','concrete']],
  ['water', 'Water', 'tanker', ['water tanker','paani tanker','paani']],
  ['pipes', 'Pipes', 'nos', ['pipes','pipe','pvc','cpvc','upvc','gi pipe','पाइप']],
  ['fittings', 'Fittings / valves', 'nos', ['elbow','tee','valve','tap','nal','fitting']],
  ['wires', 'Wires', 'm', ['wire','taar','cable','तार']],
  ['conduit', 'Conduit', 'nos', ['conduit','wiring pipe']],
  ['tiles', 'Tiles', 'box', ['tile','tiles','vitrified','flooring tile','टाइल']],
  ['paint', 'Paint', 'litre', ['paint','primer','distemper','emulsion','rang']],
  ['plaster_pop', 'Plaster / POP', 'bag', ['plaster','palastar','pop','gypsum']],
  ['waterproofing', 'Waterproofing', 'litre', ['waterproofing','dr fixit']],
  ['labour', 'Labour', 'persons', ['labour','mazdoor','majdoor','mistri','helper','कारीगर']]
].map(([key,label,unit,synonyms]) => ({key,label,unit,synonyms}));

const ACTIVITIES = [
  ['excavation','Excavation','civil',['excavation','khudai']], ['foundation','Foundation','civil',['foundation','footing','pcc']],
  ['column','Columns','civil',['column','pillar','khamba']], ['slab','Slab casting','civil',['slab','casting','lenter','lintel','chhat dhalai','स्लैब']],
  ['shuttering','Shuttering','civil',['shuttering','centring']], ['curing','Curing','civil',['curing','tarai']],
  ['brickwork','Brickwork','civil',['brickwork','masonry','chinai','ईंट']], ['plaster','Plaster','finishing',['plaster','palastar']],
  ['electrical','Electrical','electrical',['electrical','wiring','switch','mcb']], ['conduit','Electrical conduit','electrical',['conduit']],
  ['plumbing','Plumbing','plumbing',['plumbing','pipeline','nal fitting','pipe fitting']], ['waterproofing','Waterproofing','finishing',['waterproofing']],
  ['tiling','Tiling','finishing',['tiling','tile lagana','flooring','tiles']], ['pop','POP / false ceiling','finishing',['pop','false ceiling']],
  ['painting','Painting','finishing',['painting','putty','paint','rang']], ['doors','Doors and windows','finishing',['door','window','chaukhat','plywood']],
  ['labour','Labour','labour',['labour','mazdoor','mistri']]
].map(([key,label,trade,synonyms]) => ({key,label,trade,synonyms}));

const STATUS = {
  completed:['complete','completed','done','finished','ho gaya','ho gaye','ho chuka','khatam','pura','poora','laga diya','dal diya','kar diya','पूरा'],
  in_progress:['chal raha','chalu','shuru','started','ongoing','kar rahe','ho raha','half','50%','आधा'],
  pending:['pending','baaki','abhi nahi','not yet','karna hai','bacha hai','inspection'],
  blocked:['ruka','ruk gaya','delay','late','nahi aaya','nahi aaye','nahi hue','not arrived','short','kam pad','khatam ho gaya','wait','intezaar','problem','issue','dikkat','leak','crack','payment nahi','mistri nahi','baarish']
};

const BLOCKERS = [
  ['material',['nahi aaya','not arrived','short','kam pad','khatam','pipe','cement','tile','sariya','delivery']],
  ['labour',['mistri nahi','labour kam','mazdoor','helper']], ['payment',['payment','paisa','advance']],
  ['approval',['approval','permission','naksha','drawing','inspection']], ['weather',['baarish','rain']],
  ['quality',['crack','leak','seepage','galat','redo']]
];

const UNITS = ['bag','bags','bori','kg','kilo','ton','tonne','brass','trolley','truck','tanker','cft','sqft','square feet','m3','m³','cube','nos','piece','pcs','naga','box','peti','litre','ltr','coil','bundle','ft','foot','feet','metre','meter','persons'];
module.exports = {MATERIALS, ACTIVITIES, STATUS, BLOCKERS, UNITS};
