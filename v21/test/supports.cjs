const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const scope=vm.createContext({});
scope.window=scope;
for(const file of ["data","model","field-model","metrics","refine","balance","planner","mediation"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../dist",file+".js"),"utf8"),scope);
}
const data=scope.SAN14_DATA,api=scope.SAN14,model=api.createModel(data);
const engine=troops=>api.createFieldModel(data,model,"01",[],troops);
const ids=s=>s.split(" ").map(n=>data.byName[n][0]);
const e=engine(), roster=ids("사마의 등애 장료 학소 서황 감씨 미씨 오의");
const one=(ids,field=e,previous=null)=>api.arrange(field,{ids,count:1,previous});
assert.equal(e.troops,3000);
assert.equal(engine(5000).troops,3000);
assert.equal(engine(0).troops,3000);
const p=one(roster),g=e.evaluate(roster.slice(0,5),roster.slice(5));
assert.equal(p.groups[0].supports.length,0);
assert.equal(g.ids.length,5);
assert.equal(g.supports.length,3);
const gain=e.supportEffects(g);
assert.equal(gain.find(s=>s.id===ids("오의")[0]).assist.length,5);
for(const s of gain){
  const less=e.evaluate(g.ids,g.supports.filter(k=>k!==s.id));
  for(const stat of ["attack","defense"]) assert.equal(g[stat]-less[stat],s[stat]);
}
const lower=one(roster,engine(2500),p);
assert.deepEqual(lower.groups,p.groups);
assert.equal(p.groups[0].attack,e.evaluate(p.groups[0].ids,[]).attack);
const alone=e.evaluate(ids("관우 장비"),ids("감씨 미씨 엄씨 대교 소교"));
assert.equal(alone.rows[1].attackPct,50);
for(const source of e.supportEffects(alone)){
  assert(!source.cheer.includes(ids("장비")[0]));
  assert(source.cheer.includes(ids("관우")[0]));
}
const covered=e.evaluate(ids("관우"),ids("관평"));
assert.equal(e.supportEffects(covered)[0].assist.length,0);
assert.equal(covered.rows[0].relationPct,10);
assert.throws(()=>e.evaluate(ids("관우"),ids("감씨 감씨")));
const busy=ids("유비 관우 장비 제갈량 조운 감씨 미씨 엄씨 대교 소교");
const ten=one(busy);
assert.equal(ten.groups[0].candidates.length,5);
assert.equal(new Set(api.deployed(ten.groups[0])).size,5);
assert.equal(new Set(api.members(ten.groups[0])).size,10);
const pin=ids("감씨")[0],split=api.arrange(e,{ids:[...roster,...ids("장비 관우 유비 조운")],count:2,pins:[[pin,2]]});
assert(api.members(split.groups[1]).includes(pin));
const rec=api.fieldMediation(e,p);
const used=new Set();
let replay=p,field=e;
for(const item of rec.oathSet.choices){
  assert.equal(item.ids.length,3);
  for(const i of item.ids){assert(!used.has(i));used.add(i);}
  const next=api.previewFieldBond(field,replay,item);field=next.engine;replay=next.plan;
}
assert.equal(used.size,3);
assert.equal(field.troops,3000);
for(const stat of ["minAttack","minDefense"])assert.equal(replay.metrics[stat],rec.oathSet.after[stat]);
console.log("PASS · candidate cap, overlapping auras, existing assist relationship, pins, oath replay, fixed 3,000");
