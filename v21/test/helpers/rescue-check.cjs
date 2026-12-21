const assert=require("node:assert/strict");
global.window=global;
for(const f of ["data","model","field-model","metrics","refine","balance","planner","mediation"])require("../../dist/"+f+".js");
const api=global.SAN14,data=global.SAN14_DATA,model=api.createModel(data);
const id=n=>{const m=/^(.+)\((\d+)\)$/.exec(n);return m?data.byName[m[1]][+m[2]-1]:data.byName[n][0];};
const ids=s=>s.split(" ").map(id);
const preset=k=>ids(data.presets.find(p=>p.key===k).text);
const field=scene=>api.createFieldModel(data,model,scene);
const same=(a,b)=>assert.deepEqual([...a].sort((x,y)=>x-y),[...b].sort((x,y)=>x-y));
const available=p=>p.groups.flatMap(g=>g.ids.concat(g.candidates.map(c=>c.id)));
const roster=p=>[...p.groups.flatMap(api.members),...p.unassigned];
function check(e,p,r){
  const snapshot=JSON.stringify(p);
  const {engine:f,plan:q}=api.previewRescue(e,p,r.choices);
  assert.equal(JSON.stringify(p),snapshot);
  same(roster(q),roster(p));assert.equal(new Set(roster(q)).size,roster(p).length);
  const used=new Set(),active=available(q);
  assert(available(p).every(i=>active.includes(i)));
  assert.equal(active.length,r.used);same(q.unassigned,r.unassigned);
  for(const g of q.groups){
    const base=p.groups.find(h=>g.label===h.label);
    assert(g.ids.length===5&&g.candidates.length<=5&&api.members(g).length<=10);
    assert(api.fieldRisk(g)<=api.fieldRisk(base));
    assert.deepEqual(g.rows,f.evaluate(g.ids,[]).rows);
    for(const i of p.lockedIds)if(api.members(base).includes(i))assert(api.members(g).includes(i));
    if(base.guard!=null)assert(g.ids.includes(base.guard));
  }
  for(const c of r.choices){
    const g=q.groups.find(g=>g.label===c.label),old=p.groups.find(g=>g.label===c.label);
    same(c.main,g.ids);assert.equal(g.components.length,1);
    assert.equal(c.ids.length,3);
    for(const i of c.ids){
      assert(!used.has(i)&&g.ids.includes(i)&&!e.sworn.has(i));used.add(i);
      for(const j of c.ids)if(i!==j)assert(f.relation(i,j).oath);
    }
    const m=e.evaluate(g.ids,[]);
    assert.equal(g.links.length-m.links.length,c.newLinks);
    assert.equal(g.links.length,c.links);assert(c.links>=old.links.length);
    for(const stat of ["attack","defense"]){
      assert.equal(m[stat]-old[stat],c.rotation[stat]);
      assert.equal(g[stat]-m[stat],c.bond[stat]);
      assert.equal(g[stat],c[stat]);assert(g[stat]>=old[stat]);
    }
    for(const b of c.bench){
      assert(c.out.includes(b.id));
      assert(q.groups.find(h=>h.label===b.label).candidates.some(x=>x.id===b.id&&x.type===b.type&&x.out===b.out));
    }
    if(c.meritDelta<0)assert(c.network&&c.links>old.links.length&&c.attack>old.attack&&c.defense>old.defense);
  }
  for(const k of ["minAttack","minDefense","attackGap","defenseGap"])assert.equal(q.metrics[k],r.after[k]);
  assert(q.metrics.attackGap<=p.metrics.attackGap&&q.metrics.defenseGap<=p.metrics.defenseGap);
  return q;
}
module.exports={api,id,ids,preset,field,same,available,roster,check};
