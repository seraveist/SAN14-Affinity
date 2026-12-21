const assert=require("node:assert/strict");
const {api,id,ids,preset,field,roster,same}=require("./helpers/rescue-check.cjs");
require("../dist/joint.js");
require("../dist/strategy.js");
for(const scene of ["01","06"]){
  const e=field(scene),pool=preset("liu").concat(id("이회"));
  const p=api.arrange(e,{ids:pool,count:0,pins:[]});
  const before=JSON.stringify(p),j=api.jointReport(e,p,api.fieldMediation(e,p)),x=api.expansion(e,p,j);
  require("./helpers/route-check.cjs")(e,p,j,x);
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual([x.cost,x.before.count,x.after.count,x.after.used,x.after.main],[2,4,5,36,25]);
  assert.deepEqual([x.before.minAttack,x.before.minDefense,x.after.minAttack,x.after.minDefense],[1333,1333,1333,1333]);
  assert.deepEqual([x.after.attackGap,x.after.defenseGap,x.after.split],[162,162,0]);
  same(x.after.rows.find(g=>g.ids.includes(id("마초"))).ids,ids("마초 마대 마운록 이회 오의"));
  const pinned=structuredClone(x.after),home=pinned.rows.find(g=>g.candidates.length);
  home.pinnedOnly.push(home.candidates.pop());
  // Simulate a different officer filling the opening without losing headcount.
  home.candidates.push(-1);
  assert(!api.expansionOK(pinned,x.after));
  const f=e.withBonds(x.bonds);
  for(const g of x.after.rows){
    const t=f.evaluate(g.ids,[]);
    assert.deepEqual([t.attack,t.defense,t.components.length],[g.attack,g.defense,1]);
  }
  same(roster(x.reference),pool);
  assert(!api.expansion(e,{...p,automatic:null},j));
  for(const bad of [{split:1},{unsafe:1},{isolated:1},{minAttack:1266},{minDefense:1266},{attackGap:513},
    {defenseGap:513},{unassigned:[id("유비")]}])assert(!api.expansionOK({...x.after,...bad},x.before));
}
console.log("PASS · post-oath expansion, Ma family, both scenarios, thresholds and manual selection");
