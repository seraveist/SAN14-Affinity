const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const scope = vm.createContext({});
scope.window = scope;
for (const file of ["data","model","field-model","metrics","refine","balance","planner","mediation"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../dist",file+".js"),"utf8"),scope);
}
const data=scope.SAN14_DATA, api=scope.SAN14;
const model=api.createModel(data), engine=api.createFieldModel(data,model,"01");
const id=name=>{
  const match=/^(.+)\((\d+)\)$/.exec(name);
  return match?data.byName[match[1]][Number(match[2])-1]:data.byName[name][0];
};
const preset=k=>data.presets.find(p=>p.key===k).text.split(" ").map(id);
const sun=preset("sun");
function search(ids,count,pins=[],field=engine,previous=null) {
  const plan=api.arrange(field,{ids,count,pins,previous});
  const seen=new Set(plan.unassigned);
  for(const g of plan.groups){
    const all=api.members(g);
    assert.equal(g.supports.length,0);
    assert(g.ids.length<=5 && g.candidates.length<=5 && all.length<=10);
    for(const i of all){assert(!seen.has(i));seen.add(i);}
    const evalGroup=field.evaluate(g.ids,g.supports);
    assert.equal(g.attack,evalGroup.attack);assert.equal(g.defense,evalGroup.defense);
  }
  assert.equal(seen.size,new Set(ids).size);
  for(const i of ids)assert(seen.has(i));
  for(const [i,k] of pins){const g=plan.groups.find(t=>t.label===k);assert(api.members(g).includes(i));}
  return plan;
}
const base=search(sun,0);
assert.deepEqual(Array.from(sun),[557,379,584,411,997,703,176,247,390,179,988,553,292,902,558,412,496,389,373,543,576,565,432,575,586,551,974,973,449,781,706,841,686]);
assert.equal(base.automatic.standard,4);
assert.equal(base.groups.length,5);
assert.equal(base.metrics.unsafe+base.metrics.isolated+base.metrics.split,0);
assert(base.groups.every(g=>g.ids.length===5));
assert(base.groups.some(g=>g.ids.includes(id("진무"))));
const pins=[[id("육손"),1],[id("여몽"),1],[id("주연"),1],[id("손권"),2],[id("주유"),2]];
const both=search(sun,4,pins,engine,base);
assert(both.unassigned.every(i=>!pins.some(([id])=>id===i)));
search(sun,4,pins,api.createFieldModel(data,model,"06"));
search(sun,4,sun.slice(0,10).map(i=>[i,3]));
const sparse=search(sun.slice(0,8),0,[[sun[0],7]]);
assert.deepEqual(Array.from(sparse.groups,g=>g.label),[7]);
for(let count=1;count<=10;count++)assert.equal(search(sun.slice(0,11),count).groups.length,count);
const liu=preset("liu");
assert.deepEqual(Array.from(liu),[952,147,656,163,792,596,371,684,968,440,249,828,446,189,271,769,766,757,904,637,231,886,827,315,241,310,959,183,162,161,157,658,120,622,203]);
assert.equal(new Set(liu).size,35);
assert.equal(search(liu,0).groups.length,4);
for(const key of ["cao","yuan"])search(preset(key),0);
assert(search([...model.officers.keys()].slice(0,105),0).unassigned.length>=5);
assert.throws(()=>search(sun,3,[[sun[0],4]]));
assert.throws(()=>search(sun,4,sun.slice(0,11).map(i=>[i,1])));
const rec=api.fieldMediation(engine,both);
for(const k of Object.keys(api.fieldBondSections))for(const row of rec[k]){
  assert.equal(row.ids.length,row.kind==="oath"?3:2);
  if(row.move?.type==="join" && row.move.from!==row.move.to){
    assert(!pins.some(([i])=>i===row.move.id));
  }
}
console.log("PASS · group counts 0–10, all four presets, two scenarios, home locks, capacity, mediation and overflow");
