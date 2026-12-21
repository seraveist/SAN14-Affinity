const assert=require("node:assert/strict");
const {api,same,roster,available}=require("./rescue-check.cjs");
require("../../dist/strategy.js");
module.exports=function verifyRoutes(e,p,joint,x){
  const initial=[...e.sworn],married=[...e.married];
  api.journeys(e,p,joint,x);
  let count=0;
  function verify(start,steps,target){
    let f=e;
    for(const {bond,plan:a} of steps){
      assert.equal(f.bondIssue(bond.kind,bond.ids),"");
      f=f.withBond(bond.kind,bond.ids);
      const q=api.previewJoint(f,start,a.rows).plan;
      same(roster(start),roster(q));
      assert.equal(available(q).length,a.used);
      for(const key of ["minAttack","minDefense","attackGap","defenseGap","strength","links","split","isolated","unsafe"])
        assert.equal(q.metrics[key],a[key],key);
      for(const [i,g] of q.groups.entries()){
        const row=a.rows[i];
        assert.deepEqual(g.ids,row.ids);
        assert.deepEqual([g.attack,g.defense],[row.attack,row.defense]);
        same(g.candidates.map(c=>c.id),row.candidates);
        for(const j of p.lockedIds)if(api.members(start.groups[i]).includes(j))assert(api.members(g).includes(j));
      }
      count++;
    }
    const final=steps.at(-1).plan;
    for(const key of ["minAttack","minDefense","links","used","strength"])assert.equal(final[key],target[key]);
  }
  for(const t of joint.options)if(t.cost>1&&t.rows.length===p.groups.length){
    assert.equal(t.steps.length,t.cost);verify(p,t.steps,t);
  }
  if(x){assert.equal(x.steps.length,x.cost);verify(x.reference,x.steps,x.after);}
  for(const m of joint.mixed||[]){
    assert.equal(m.steps.filter(x=>x.bond.kind==="marriage").length,1);
    verify(p,m.steps,m.after);
  }
  assert.deepEqual([...e.sworn],initial);assert.deepEqual([...e.married],married);
  return count;
};
