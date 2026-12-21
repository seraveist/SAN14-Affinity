const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scope = vm.createContext({});
scope.window = scope;
for (const name of ["data","model","field-model","metrics","refine","balance","planner","mediation"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../dist",name+".js"),"utf8"),scope);
}
const data=scope.SAN14_DATA, api=scope.SAN14, model=api.createModel(data);
const observedPanel=require("./observed-panel.cjs");
const build=scene=>api.createFieldModel(data,model,scene);
const field=build("01"),late=build("06");
const ids=s=>s.split(" ").map(n=>data.byName[n][0]);
const relation=(s,e=field)=>e.relation(...ids(s));
function row(e,names) {
  const active=ids(names);
  return e.score(e.profile(active[0],active));
}

// https://hideroubook.com/san14-butainouryoku/ — use the example's stated morale factor.
const base=api.fieldBase(60,2500)*.90*1.10;
const before=observedPanel(base,[30,30],0,0,0);
const after=observedPanel(base*1.16,[30,30],20,.30,0);
assert.deepEqual([before.attack,before.defense,after.attack,after.defense],[549,550,994,765]);
// https://gl.ali213.net/html/2020-12/537715.html — three displayed panels.
// Intersect the unrounded base intervals. The witness is not an observed hidden stat.
const observations=[[0,771,772],[4,1080,1081],[9,1466,1467]];
function interval(factor) {
  return [Math.max(...observations.map(([n,a])=>a/factor(n))),
    Math.min(...observations.map(([n,a])=>(a+1)/factor(n)))];
}
const [lo,hi]=interval(n=>1+n/10);
assert(lo<hi);
for (const f of [n=>1.1**n,n=>1+Math.min(5,n)/10]) {
  const [a,b]=interval(f);
  assert(a>=b);
}
for (const [n,a,d] of observations) {
  const panel=observedPanel((lo+hi)/2,[1,1],10*n,0,0);
  assert.deepEqual([panel.attack,panel.defense],[a,d]);
}
assert.equal(observedPanel(100,[1,1],90,.7,.6).attack,285);
assert.equal(observedPanel(100,[1,1],30,.3,.3).attack,169);
assert.equal(observedPanel(100,[1,1],20,.3,.3).attack,156);
for (const [pair,grade] of [["유비 감씨",1],["손권 손견",1],["조조 조인",2],
    ["유비 조운",2],["유비 관우",3],["하후돈 하후연",3],["관우 관평",3]]) {
  assert.equal(relation(pair).grade,grade);
  assert.equal(row(field,pair).relationPct,10);
  assert.equal(row(field,pair.split(" ").reverse().join(" ")).relationPct,10);
  assert.equal(row(late,pair).relationPct,10);
}
for(const pair of ["조조 하후패","제갈량 오의"]){
  assert.equal(row(field,pair).relationPct,10);
  assert.equal(row(field,pair.split(" ").reverse().join(" ")).relationPct,0);
}
assert.equal(row(field,"유비 조운 감씨").relationPct,20);
assert.equal(row(field,"조운 유비 감씨").relationPct,10);
assert.equal(row(field,"미씨 감씨").attackPct,0);
assert.equal(row(field,"사마의 미씨 감씨").attackPct,20);
assert.equal(relation("조비 견씨",late).grade,3);
assert.equal(relation("장비 하후씨",late).grade,2);
assert.equal(relation("조조 변씨",field).grade,2);
assert.equal(relation("장료 악진",late).grade,2);
assert.equal(relation("장료 악진",field).grade,0);
const liuGan=api.arrange(field,{ids:ids("유비 감씨"),count:1,pins:[]});
const existing=api.fieldMediation(field,liuGan).marriageMove[0];
assert.equal(existing.local.gradeGain,0);
assert.equal(existing.local.supportGradeGain,1);
assert.equal(existing.local.attack,0);
assert.equal(existing.local.defense,0);
assert.equal(existing.net.attack,existing.rotation.attack);
assert.equal(existing.net.defense,existing.rotation.defense);
for (const [pair,expected,buffDelta] of [["유비 감씨",2,0],["관우 미씨",3,10],
    ["하후돈 미씨",2,10],["조운 마운록",2,0]]) {
  const married=field.withBond("marriage",ids(pair));
  const projected=field.projectRelation(relation(pair),"marriage");
  assert.equal(projected.grade,expected);
  assert.deepEqual(projected,relation(pair,married));
  const prev=row(field,pair), next=row(married,pair);
  assert.equal(next.relationPct-prev.relationPct,buffDelta);
  if(!buffDelta) assert.deepEqual(next,prev);
}
for (const e of [field,late]) {
  const trio=ids("사마의 장료 등애");
  const oath=e.withBond("oath",trio);
  assert.equal(oath.linkPct,e.linkPct);
  for(const a of trio) {
    assert.equal(oath.profile(a,trio).friends,2);
    for(const b of trio) if(a!==b) assert.equal(oath.relation(a,b).grade,3);
  }
  assert.equal(row(oath,"사마의 장료 등애").relationPct,2*e.linkPct);
  const united=oath.withBond("marriage",ids("사마의 미씨"));
  const main=row(united,"사마의 장료 등애 미씨 감씨 엄씨");
  assert.deepEqual([main.relationPct,main.attackPct,main.defensePct],[3*e.linkPct,30,30]);
}
const rosters=[
  ids("유비 관우 장비 조운 제갈량 황충 위연 서서 방통 법정 이엄 엄안 관평 진도 요화 주창 감씨 미씨 마초 마대 마운록 오의 관흥 하후씨 강유"),
  ids("조조 조인 하후돈 하후연 하후상 순욱 순유 곽가 변씨 조비 조창 우금 장료 이전 악진 서황 장합 사마의 가후 전위 허저 등애 학소 곽회 조진"),
  ids(data.presets.find(p=>p.key==="sun").text)
];
let checked=0,moved=0;
function summary(groups) {
  const sum=k=>groups.reduce((v,g)=>v+g[k],0);
  const min=k=>Math.min(...groups.map(g=>g[k]));
  return {attack:sum("attack"),defense:sum("defense"),minAttack:min("attack"),minDefense:min("defense")};
}
for (const roster of rosters) {
  let previous=null;
  for(const e of [field,late]){
    const plan=api.arrange(e,{ids:roster,count:4,pins:[],previous});
    previous=plan;
    const start=summary(plan.groups);
    assert.equal(e.linkPct,10);
    for(const g of plan.groups) assert.deepEqual(g.rows,e.evaluate(g.ids,g.supports).rows);
    const rec=api.fieldMediation(e,plan);
    for(const section of Object.keys(api.fieldBondSections)) for(const candidate of rec[section]) {
      const preview=api.previewFieldBond(e,plan,candidate);
      const final=summary(preview.plan.groups);
      for (const k of Object.keys(start)) assert.equal(candidate.net[k],final[k]-start[k]);
      assert(candidate.net.minAttack>=0 && candidate.net.minDefense>=0);
      for(const k of ["attack","defense"]) {
        assert.equal(candidate.net[k],(candidate.rotation?.[k]||0)+candidate.local[k]);
      }
      if(candidate.move) moved++;
      checked++;
    }
    console.log(roster.length,e.scene,start.minAttack,start.minDefense);
  }
}
assert(checked>0 && moved>0);
console.log("PASS · public panels, grades, support direction, stacking, 3 rosters × 2 scenarios,",checked,"previews including",moved,"moves");
