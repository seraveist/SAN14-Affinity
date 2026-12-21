const assert=require("node:assert/strict");
const {api,ids,preset,field,same,check}=require("./helpers/rescue-check.cjs");
const roster=preset("sun"),pair=[449,706],solo=496,targets=[...pair,solo];
for(const scene of ["01","06"]){
  const e=field(scene),p=api.arrange(e,{ids:roster,count:0});
  same(p.unassigned,targets);assert(e.relation(...pair).ab&&e.relation(...pair).ba);
  const rows=api.fieldMediation(e,p).rescuePlans;
  assert.deepEqual(rows.map(r=>r.choices.length),[1,2]);
  for(const r of rows){same(r.incoming,targets);assert.equal(r.used,33);check(e,p,r);}
  const single=rows[0].choices[0];
  assert.equal(single.ids.filter(i=>pair.includes(i)).length,1);assert.equal(single.newLinks,3);
  if(scene==="01"){
    same(single.ids,ids("주유 정봉(1) 전종"));
    assert.deepEqual([rows[1].after.minAttack,rows[1].after.minDefense,rows[1].after.defenseGap],[1200,1274,72]);
  }
  const direct=api.fieldMediation(e,p,pair).rescuePlans[0];
  check(e,p,direct);assert.equal(direct.choices[0].newLinks,2);
  assert.throws(()=>api.previewRescue(e,p,[{...single,ids:targets}]));
  assert.throws(()=>api.previewRescue(e,p,[{...single,incoming:single.incoming.filter(i=>single.ids.includes(i)),out:single.out.slice(0,2)}]));
  const locked={...p,groups:p.groups.map((g,k)=>({...g,pinnedOnly:k<2?[pair[k]]:[]})),unassigned:[solo],lockedIds:pair};
  assert.throws(()=>api.previewRescue(e,locked,[single]));
  assert(api.fieldMediation(e,locked).rescuePlans.every(r=>r.incoming.every(i=>!pair.includes(i))));
  const larger={...p,unassigned:[...p.unassigned,707]};
  assert(e.relation(pair[1],707).natural);
  assert(api.fieldMediation(e,larger).rescuePlans.every(r=>r.incoming.every(i=>!pair.includes(i))));
}
console.log("PASS · Sun 33, pair and solo, both scenarios, split pins, non-stacking");
