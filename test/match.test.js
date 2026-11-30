const test=require('node:test');
const assert=require('node:assert/strict');
const {findMatches}=require('../server/nlp/match');
const issue={id:7,project_id:1,description:'CPVC pipes not delivered; Bathroom 2 plumbing blocked',area:'Bathroom 2',trade:'plumbing',blocker_type:'material',status:'Open',source_update_id:12};
test('matches received pipes and completed plumbing to the same open issue',()=>{
 const draft={items:[{activity:'Plumbing',trade:'plumbing',area_text:'Bathroom 2',status:'completed'}],materials:[{material_key:'pipes',material_label:'Pipes',direction:'received'}]};
 const matches=findMatches([issue],draft,'Pipes received and Bathroom 2 plumbing completed');
 assert.equal(matches.length,1);assert.equal(matches[0].id,7);assert.ok(matches[0].score>=4);
});
test('does not match tile delivery in kitchen to bathroom pipe issue',()=>{
 const draft={items:[{activity:'Tiling',trade:'finishing',area_text:'Kitchen',status:'completed'}],materials:[{material_key:'tiles',material_label:'Tiles',direction:'received'}]};
 assert.equal(findMatches([issue],draft,'Kitchen tiles arrived').length,0);
});
test('does not suggest resolved issues or dismissed matches',()=>{
 const resolved={...issue,status:'Resolved'};
 const draft={items:[{activity:'Plumbing',trade:'plumbing',area_text:'Bathroom 2',status:'completed'}],materials:[{material_key:'pipes',material_label:'Pipes',direction:'received'}]};
 assert.equal(findMatches([resolved,issue],draft,'pipes received',{excludedIssueIds:[7]}).length,0);
});
test('requires a meaningful score rather than a generic keyword overlap',()=>{
 const unrelated={...issue,area:'Terrace',trade:'civil',description:'Approval for railing paint'};
 const draft={items:[{activity:'Painting',trade:'finishing',area_text:'Kitchen',status:'completed'}],materials:[]};
 assert.equal(findMatches([unrelated],draft,'Painting completed in Kitchen').length,0);
});
