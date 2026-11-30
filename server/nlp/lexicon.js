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
  ['excavation','Excavation','civil',['excavation','khudai','digging','earthwork']], ['foundation','Foundation','civil',['foundation','foundation work','footing','footing casting','pcc','plinth']],
  ['column','Columns','civil',['column','columns','column work','pillar','khamba']], ['slab','Slab casting','civil',['slab','slab casting','casting','dhalai','lenter','lintel','chhat dhalai','roof slab','स्लैब']],
  ['shuttering','Shuttering','civil',['shuttering','centring','centering','formwork']], ['curing','Curing','civil',['curing','tarai','paani dena','पानी देना']],
  ['brickwork','Brickwork','civil',['brickwork','brick work','brick wall','brick masonry','masonry','chinai','eent ka kaam','int ka kaam','ईंट']], ['plaster','Plaster','finishing',['plaster','plaster work','palastar','wall plaster']],
  ['electrical','Electrical','electrical',['electrical','electrical work','wiring','wire fitting','switch','mcb']], ['conduit','Electrical conduit','electrical',['conduit']],
  ['plumbing','Plumbing','plumbing',['plumbing','plumbing work','pipeline','pipe fitting','bathroom fitting','nal fitting','plumber']], ['waterproofing','Waterproofing','finishing',['waterproofing']],
  ['tiling','Tiling','finishing',['tiling','tile work','tiles work','tile fitting','tiles fitting','tile lagana','tiles lagana','flooring','tiles','farsh']], ['pop','POP / false ceiling','finishing',['pop','false ceiling','ceiling work']],
  ['painting','Painting','finishing',['painting','painting work','paint work','wall painting','putty','putty work','whitewash','white wash','paint','rang']], ['doors','Doors and windows','finishing',['door','door fitting','window','window fitting','chaukhat','plywood']],
  ['labour','Labour','labour',['labour','labour work','mazdoor','mistri','worker','workers','helper']],
  ['lift_repair','Lift / elevator repair','maintenance',['lift repair','lift maintenance','lift not working','elevator repair','elevator maintenance','elevator','lift']],
  ['electrician_visit','Electrician visit','electrical',['electrician visit','electrician is coming','electrician will come','electrician coming','electrician','electrician aayega','bijli wala']]
].map(([key,label,trade,synonyms]) => ({key,label,trade,synonyms}));

const STATUS = {
  completed:['complete','completed','done','finished','ho gaya','ho gaye','ho chuka','khatam','pura','poora','laga diya','dal diya','kar diya','पूरा'],
  in_progress:['chal raha','chalu','shuru','started','ongoing','kar rahe','ho raha','half','50%','आधा'],
  pending:['pending','baaki','abhi nahi','not yet','karna hai','bacha hai','inspection','will come','coming tomorrow','will visit','aayega','aayenge','aayegi'],
  blocked:['ruka','ruk gaya','delay','late','nahi aaya','nahi aaye','nahi hue','not arrived','not working','is not working','not functioning','not operational','stopped working','kharab','band pada','short','kam pad','khatam ho gaya','wait','intezaar','problem','issue','dikkat','leak','crack','payment nahi','mistri nahi','baarish']
};

const BLOCKERS = [
  ['equipment',['lift','elevator','machine not working','equipment failure','breakdown','motor not working']],
  ['service',['electrician','technician','electrician visit','service visit']],
  ['material',['nahi aaya','not arrived','short','kam pad','khatam','pipe','cement','tile','sariya','delivery']],
  ['labour',['mistri nahi','labour kam','mazdoor','helper']], ['payment',['payment','paisa','advance']],
  ['approval',['approval','permission','naksha','drawing','inspection']], ['weather',['baarish','rain']],
  ['quality',['crack','leak','seepage','galat','redo']]
];

const UNITS = ['bag','bags','bori','kg','kilo','ton','tonne','brass','trolley','truck','tanker','cft','sqft','square feet','m3','m³','cube','nos','piece','pcs','naga','box','peti','litre','ltr','coil','bundle','ft','foot','feet','metre','meter','persons'];
module.exports = {MATERIALS, ACTIVITIES, STATUS, BLOCKERS, UNITS};
