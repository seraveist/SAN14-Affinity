const assert=require("node:assert/strict");
const {api,id,ids,preset,field,same,available,roster}=require("./helpers/rescue-check.cjs");
require("../dist/joint.js");

const indices=r=>[r.minAttack,r.minDefense,r.attackGap,r.defenseGap];
function verify(e,p,r){
  const snapshot=JSON.stringify(p), sworn=[...e.sworn],used=new Set();
  let independent=e;
  for(const row of r.rows)if(row.oath){
    assert.equal(row.oath.length,3);
    assert.equal(independent.bondIssue("oath",row.oath),"");
    for(const i of row.oath){
      assert(row.ids.includes(i)&&!used.has(i));
      used.add(i);
    }
    independent=independent.withBond("oath",row.oath);
  }
  assert.equal(used.size,r.cost*3);
  const q=api.previewJoint(e,p,r.rows).plan;
  same(roster(p),roster(q));same(r.unassigned,q.unassigned);
  assert.equal(new Set(roster(q)).size,roster(q).length);
  assert.equal(available(q).length,r.used);
  assert(available(p).every(i=>available(q).includes(i)));
  for(const [k,g] of q.groups.entries()){
    const before=p.groups[k],row=r.rows[k];
    assert.equal(g.label,before.label);
    assert(g.ids.length===5&&g.candidates.length<=5&&api.members(g).length<=10);
    assert(api.fieldRisk(g)<=api.fieldRisk(before)&&g.exposed.length<=before.exposed.length);
    assert.deepEqual(g.rows,independent.evaluate(g.ids,[]).rows);
    assert.deepEqual([g.attack,g.defense,g.links.length],[row.attack,row.defense,row.links]);
    same(g.candidates.map(c=>c.id),row.candidates);
    same(g.pinnedOnly,row.pinnedOnly);
    for(const i of p.lockedIds)if(api.members(before).includes(i))assert(api.members(g).includes(i));
    for(const i of [before.center,before.guard])if(i!=null)assert(g.ids.includes(i));
    if(row.oath)assert.equal(g.components.length,1);
  }
  assert.deepEqual(indices(q.metrics),indices(r));
  if(r.selection){
    const a=r.selection;
    assert(!r.tradeoff);
    if(a.promoted){
      assert(api.mainBand(r,{...a,strength:a.previousStrength}));
      assert(a.value>a.previousValue&&a.merit>a.previousMerit&&r.used>=a.previousUsed);
      assert.equal(a.value,api.jointRating(e,r.rows,r.strength).value);
      assert(a.promoted.length>0&&a.promoted.length===a.demoted.length);
      for(const i of a.promoted)assert(r.rows.some(g=>g.ids.includes(i)));
      for(const i of a.demoted)assert(r.rows.some(g=>g.candidates.includes(i)));
    }else{
      assert(api.withinJointSpread(r,a));
      assert(r.strength>=a.previousStrength);
    }
    assert(r.links>=a.links-1);
    const power=q.groups.flatMap(g=>g.ids).reduce((s,i)=>s+Math.round(100*e.units.get(i).power),0);
    assert.equal(a.merit,power/100);
    assert(Math.abs(q.metrics.strength-r.strength)<1e-8);
  }
  assert.deepEqual(indices(r.base),indices(p.metrics));
  assert.equal(q.metrics.split,r.split);
  for(const b of [r.base,r.prior].filter(Boolean)){
    assert(r.used>=b.used&&r.links>=b.links&&r.isolated<=b.isolated&&r.split<=b.split);
    if(r.spreadAlternative&&b===r.prior){
      assert(b.split&&!r.split&&r.strength>=b.strength);
      assert(200*r.minAttack>=199*b.minAttack&&200*r.minDefense>=199*b.minDefense);
      assert(20*(r.attackGap-b.attackGap)<=b.minAttack&&20*(r.defenseGap-b.defenseGap)<=b.minDefense);
      continue;
    }
    assert(r.minAttack>=b.minAttack&&r.minDefense>=b.minDefense);
    if(r.tradeoff&&b===r.base){
      assert(b.split&&!r.split&&!r.unsafe&&!r.isolated);
      assert(r.minAttack>b.minAttack&&r.minDefense>b.minDefense);
      assert(20*(r.attackGap-b.attackGap)<=b.minAttack&&20*(r.defenseGap-b.defenseGap)<=b.minDefense);
    }else assert(r.attackGap<=b.attackGap&&r.defenseGap<=b.defenseGap);
  }
  assert.equal(JSON.stringify(p),snapshot);
  assert.deepEqual([...e.sworn],sworn);
}
// The tolerance is based on the fixed floor on each axis, not the gap
// or the last winner. Borderline improvements must never erode a floor.
const pivot={minAttack:1399,minDefense:1200,attackGap:150,defenseGap:180};
const allowed=change=>api.withinJointSpread({...pivot,...change},pivot);
assert(allowed({attackGap:163,defenseGap:192}));
assert(!allowed({attackGap:164}));
assert(!allowed({defenseGap:193}));
assert(!allowed({minAttack:1398,attackGap:0}));
assert(!allowed({minDefense:1199,defenseGap:0}));
assert(!allowed({minAttack:1500,attackGap:165}));
const rated=(links,power)=>api.jointRating({units:new Map([[1,{power}]])},[{ids:[1],links}],1300);
assert.equal(rated(4,250).value,1345);
assert.equal(rated(5,250).credit-rated(4,250).credit,2.5);
assert(rated(6,250).credit-rated(5,250).credit<2.5);
assert(rated(4,280).value>rated(5,250).value);
const routes=require("./helpers/route-check.cjs");
let checks=0,steps=0;
function run(e,key,count=0,pins=[]){
  const input={ids:preset(key),count,pins};
  const p=api.arrange(e,input),snapshot=JSON.stringify(p);
  const rec=api.fieldMediation(e,p),report=api.jointReport(e,p,rec);
  for(const r of report.options){
    const original=r.rows.length===p.groups.length;
    if(count)assert(original);
    const b=original?p:api.arrange(e,{...input,count:r.rows.length});
    verify(e,b,r);checks++;
  }
  steps+=routes(e,p,report);
  assert.equal(snapshot,JSON.stringify(p));
  return {p,rec,report,options:report.options};
}
for(const scene of ["01","06"]){
  const e=field(scene);
  const liu=run(e,"liu"),sun=run(e,"sun"),cao=run(e,"cao"),yuan=run(e,"yuan");
  same(liu.report.family.ids,ids("관우 관평 관흥 관색 관은병"));
  assert.deepEqual(liu.options.map(r=>[r.cost,r.used,...indices(r)]),[
    [0,35,1264,1264,515,515],[1,35,1284,1284,495,495],[2,35,1333,1333,446,446],[3,35,1353,1353,426,426]
  ]);
  for(const row of liu.options){
    const family=row.rows.find(g=>g.ids.includes(id("관우")));
    same(family.ids,liu.report.family.ids);
    assert.deepEqual([family.attack,family.defense,family.links],[1779,1779,10]);
    assert(row.rows.some(g=>g.ids.concat(g.candidates).includes(id("오반"))));
    assert(row.rows.some(g=>g.ids.includes(id("조운"))&&g.ids.includes(id("제갈량"))));
  }
  assert.equal(yuan.p.automatic.naturalLimit,1);
  assert.deepEqual(yuan.p.automatic.options.map(r=>[r.count,r.used]),[[1,8],[2,12],[3,15],[4,20]]);
  assert.deepEqual(yuan.options.map(r=>[r.rows.length,r.cost,r.used,r.split,r.tradeoff,...indices(r)]),[
    [2,1,12,0,false,1216,1216,25,25],[3,2,15,0,true,1203,1168,106,40],[3,3,15,0,true,1232,1187,91,45]
  ]);
  assert(cao.rec.rescuePlans.length>0);
  if(scene==="06"){
    const wu=sun.options.find(r=>r.cost===2);
    assert(wu.refined&&wu.links===27&&wu.used===33);
    assert.deepEqual(indices(wu),[1261,1301,160,49]);
    const two=cao.options.find(r=>r.cost===2);
    assert.deepEqual(indices(two.selection),[1427,1436,87,77]);
    assert.deepEqual(indices(two),[1425,1427,149,149]);
    assert(two.selection.promoted.includes(id("사마의"))&&two.links===30&&two.used===29);
    assert(two.strength-two.selection.previousStrength>59);
  }
  if(scene==="01"){
    const second=sun.options.find(r=>r.cost===2);
    assert.deepEqual(indices(second.prior),[1200,1274,218,72]);
    assert(second.refined);
    assert.deepEqual(indices(second),[1272,1305,213,45]);
    same(second.rows.find(g=>g.ids.includes(id("육손"))).ids,ids("서성 전종 정봉(1) 육손 여몽"));
    assert.equal(second.used,33);
    const fourth=cao.options.find(r=>r.cost===4);
    assert.deepEqual(indices(fourth.selection),[1345,1345,157,157]);
    assert.deepEqual(indices(fourth),[1345,1345,158,158]);
    assert.deepEqual([fourth.totalA,fourth.totalD,fourth.links],[7049,7134,31]);
    assert(fourth.strength>fourth.selection.previousStrength);
    const third=cao.options.find(r=>r.cost===3);
    assert.deepEqual(indices(third.selection),[1318,1317,167,178]);
    assert.deepEqual(indices(third),[1316,1316,169,179]);
    assert(third.selection.promoted.includes(id("장료"))&&third.strength>7013&&third.used===32);
    assert.equal(fourth.used,32);
    // This 35-person layout used to vanish when the second beam was scored.
    const next=api.jointPlans(e,liu.p,liu.rec,{passes:2}).find(r=>r.cost===2);
    assert(next.used===35&&next.minAttack>=1286&&next.minDefense>=1286);
    const two=liu.options[2],zhang=two.rows.find(g=>g.ids.includes(id("장비")));
    same(zhang.ids,ids("장비 엄안 오의 황충 장포(2)"));
    same(zhang.oath,ids("엄안 오의 장포(2)"));
    assert(zhang.candidates.includes(id("오반"))&&zhang.candidates.includes(id("뇌동")));
    assert.deepEqual(indices(two.selection),indices(two));
    assert.deepEqual([two.totalA,two.totalD,two.links],[5913,5834,28]);
    assert(two.selection.merit>two.selection.previousMerit+140);
    assert(two.strength>two.selection.previousStrength+29);
    assert.deepEqual(indices(sun.options.find(r=>r.cost===4)),[1309,1309,86,85]);
    const again=api.jointReport(e,liu.p,liu.rec);
    api.journeys(e,liu.p,again);
    assert.deepEqual(again,liu.report);
    const path=two.steps;
    same(path[0].bond.ids,ids("엄안 오의 장포(2)"));
    same(path[1].bond.ids,ids("위연 마초 이엄"));
    assert(path.every(t=>t.plan.used===35&&!t.plan.split));
    assert(liu.report.mixed.some(m=>m.steps.length>1));
    const single=api.jointPlans(e,liu.p,liu.rec,{passes:1});
    assert(!single.some(r=>r.cost===2&&r.minAttack>=1333&&r.minDefense>=1333&&r.used===35));
    const invalid=structuredClone(liu.options[2].rows);
    invalid[0].oath=invalid[2].oath;
    assert.throws(()=>api.previewJoint(e,liu.p,invalid),/의형제/);
    assert.throws(()=>e.withBonds([1,2].map(()=>({kind:"oath",ids:invalid[2].oath}))));
    const manual=run(e,"yuan",3);
    assert.equal(manual.options.length,2);
    const pinned=run(e,"yuan",0,[[id("안량"),3]]);
    assert(!pinned.options.some(r=>r.rows.length<3));
    const fixed=run(e,"sun",4,ids("육손 여몽 주연").map(i=>[i,1]));
    assert(fixed.p.groups[0].ids.concat(fixed.p.groups[0].pinnedOnly,fixed.p.groups[0].candidates.map(c=>c.id)).includes(id("육손")));
    const extra=api.members(liu.p.groups[0]);
    assert.equal(extra.length,10);
    run(e,"liu",4,extra.map(i=>[i,1]));
    const small=api.arrange(e,{ids:ids("조운 유비 관우"),count:1});
    assert.deepEqual(api.jointReport(e,small,api.fieldMediation(e,small)).options,[]);
  }
}
console.log("PASS · dual search, four presets, two scenarios, natural limit, fixed homes, oath replay and kinship,",checks,"options");

console.log("Verified cumulative bond steps:",steps);
