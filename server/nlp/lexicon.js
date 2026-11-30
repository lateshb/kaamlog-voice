const MATERIALS = [
  ['cement','Cement','bag',['cement','siment','cemant','सीमेंट','opc','ppc','bori cement']],
  ['sand','Sand','brass',['sand','ret','reti','baalu','बालू','रेत']],
  ['aggregate','Aggregate','brass',['gitti','gitty','kapchi','khadi','20mm','10mm','गिट्टी']],
  ['bricks','Bricks','nos',['brick','bricks','eent','int','ईंट','block','aac']],
  ['steel','Steel / sariya','kg',['steel','sariya','saria','rod','tmt','सरिया']],
  ['binding_wire','Binding wire','kg',['binding wire','bandhai taar']],
  ['shuttering','Shuttering','nos',['shuttering','centring','plate','ballie','बल्ली']],
  ['concrete_rmc','RMC concrete','m³',['rmc','ready mix','transit mixer','concrete']],
  ['water','Water','tanker',['water tanker','paani tanker']],
  ['pipes','Pipes','nos',['pipes','pipe','pvc','cpvc','upvc','gi pipe','पाइप']],
  ['fittings','Fittings / valves','nos',['elbow','tee','valve','tap','nal']],
  ['wires','Wires','m',['wire','taar','cable','तार']],
  ['conduit','Conduit','nos',['conduit','wiring pipe']],
  ['switches_db','Switches / DB','nos',['switch board','switchboard','mcb','distribution board','db box']],
  ['tiles','Tiles','box',['tile','tiles','vitrified','flooring tile','टाइल']],
  ['stone','Stone / marble / granite','sqft',['marble','granite','kota','kadappa']],
  ['putty','Putty','bag',['putty','wall putty']],
  ['paint','Paint','litre',['paint','primer','distemper','emulsion','rang']],
  ['plaster_pop','Plaster / POP','bag',['plaster','palastar','pop','gypsum']],
  ['waterproofing','Waterproofing','litre',['waterproofing','dr fixit']],
  ['wood','Wood / plywood','sheet',['plywood','ply','wood','chaukhat','door frame']],
  ['glass_aluminium','Glass / aluminium','sqft',['glass','aluminium','aluminum','window section']]
].map(([key,label,unit,synonyms])=>({key,label,unit,synonyms}));

const ACTIVITIES = [
  ['excavation','Excavation','civil',['excavation','khudai','digging','earthwork']],
  ['foundation','Foundation / PCC / footing','civil',['foundation','foundation work','footing','footing casting','pcc','plinth']],
  ['column','Columns','civil',['column','columns','column work','pillar','khamba']],
  ['slab','Slab casting','civil',['slab casting','slab','casting','dhalai','lenter','lintel','chhat dhalai','roof slab','स्लैब']],
  ['plinth_beam','Plinth beam','civil',['plinth beam','plinth band']],
  ['shuttering','Shuttering','civil',['shuttering','centring','centering','formwork']],
  ['steel_binding','Steel binding','civil',['steel binding','sariya binding','sariya bandh','rod binding']],
  ['curing','Curing','civil',['curing','tarai','paani dena','पानी देना']],
  ['brickwork','Brickwork','civil',['brickwork','brick work','brick wall','brick masonry','masonry','chinai','eent ka kaam','int ka kaam','ईंट']],
  ['plaster','Plaster','finishing',['plaster work','plaster','palastar','wall plaster']],
  ['electrical','Electrical work','electrical',['electrical work','electrical','wiring','wire fitting','switch fitting','mcb']],
  ['conduit','Electrical conduit','electrical',['conduit','electrical conduit']],
  ['plumbing','Plumbing','plumbing',['plumbing work','plumbing','pipeline','pipe fitting','bathroom fitting','nal fitting','plumber']],
  ['waterproofing','Waterproofing','finishing',['waterproofing']],
  ['tiling','Tiling','finishing',['tiling','tile work','tiles work','tile fitting','tiles fitting','tile lagana','tiles lagana','flooring','farsh']],
  ['pop','POP / false ceiling','finishing',['false ceiling','ceiling work','pop']],
  ['painting','Painting','finishing',['painting work','painting','paint work','wall painting','putty work','whitewash','white wash','putty','rang']],
  ['doors','Doors and windows','finishing',['door fitting','window fitting','doors','windows','door','window','chaukhat']],
  ['grill','Grill / fabrication','fabrication',['grill','fabrication','railing','welding']],
  ['cleaning','Cleaning / handover','finishing',['cleaning','site cleaning','handover','saaf safai']],
  ['lift_repair','Lift / elevator repair','maintenance',['lift repair','lift maintenance','lift not working','elevator repair','elevator maintenance','elevator','lift']],
  ['electrician_visit','Electrician visit','electrical',['electrician visit','electrician is coming','electrician will come','electrician coming','electrician','bijli wala']],
  ['labour','Labour work','labour',['labour work','labour','mazdoor','mistri','worker','workers','helper']]
].map(([key,label,trade,synonyms])=>({key,label,trade,synonyms}));

const STATUS = {
  completed:['completed','complete','finished','done','ho gaya','ho gaye','ho chuka','khatam','pura','poora','laga diya','dal diya','kar diya','पूरा'],
  in_progress:['in progress','chal raha','chalu','shuru','started','ongoing','kar rahe','ho raha','half','50%','आधा'],
  pending:['pending','baaki','abhi nahi','not yet','karna hai','bacha hai','inspection baaki','will come','coming tomorrow','will visit','aayega','aayenge','aayegi'],
  blocked:['blocked','ruka','ruk gaya','delay','delayed','late','nahi aaya','nahi aaye','nahi hue','not arrived','not working','is not working','not functioning','not operational','stopped working','kharab','band pada','short','kam pad','khatam ho gaya','wait','intezaar','problem','issue','dikkat','leak','crack','payment nahi','mistri nahi','baarish']
};
const BLOCKERS = [
 ['equipment',['lift','elevator','machine not working','equipment failure','breakdown','motor not working']],
 ['service',['electrician','technician','electrician visit','service visit']],
 ['material',['nahi aaya','not arrived','short','kam pad','delivery','material shortage','pipe','cement','tile','sariya']],
 ['labour',['mistri nahi','labour kam','mazdoor','helper','worker not arrived']],
 ['payment',['payment','paisa','advance']],
 ['approval',['approval','permission','naksha','drawing','inspection']],
 ['weather',['baarish','rain']],
 ['quality',['crack','leak','seepage','galat','redo']],
 ['safety',['unsafe','safety','helmet','accident','injury']]
];
const UNITS = ['bag','bags','bori','kg','kilo','ton','tonne','brass','trolley','truck','tanker','cft','sqft','square feet','m2','m²','m3','m³','cube','nos','piece','pcs','naga','box','peti','litre','ltr','coil','bundle','ft','foot','feet','metre','meter','persons','mazdoor'];
module.exports={MATERIALS,ACTIVITIES,STATUS,BLOCKERS,UNITS};
