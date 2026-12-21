const assert=require("node:assert/strict");
global.window=global;
for(const file of ["data","model","field-model","metrics","refine","balance","planner","mediation"])require("../dist/"+file+".js");
const api=global.SAN14,data=global.SAN14_DATA,model=api.createModel(data);
const id=n=>n==="장포"?658:data.byName[n][0],list=s=>s.split(" ").map(id);
// Historical comparison roster, independent of changes to the default preset.
const liu=list("유비 관우 장비 손건 미축 미방 감씨 미씨 조운 주창 진도 요화 제갈량 황월영 방통 서서 위연 황충 마초 마대 마운록 장임 황권 엄안 뇌동 법정 오란 오의 오반 유봉 관평 관색 관흥 관은병 장포 하후씨 장씨 강유 왕보 조루");
const historical=["관우 관은병 관흥 관색 주창","황권 제갈량 서서 방통 유비","위연 장임 장비 장포 뇌동","엄안 오의 황충 오란 법정"];
function verify(e,p,ids){
  const home=p.groups.flatMap(api.members);
  assert.deepEqual([...home,...p.unassigned].sort(),[...ids].sort());
  assert.equal(new Set(home).size,home.length);
  for(const g of p.groups){
    assert(g.ids.length<=5 && g.candidates.length<=5 && api.members(g).length<=10);
    assert.deepEqual(g.supports,[]);
    for(const r of g.rotations){
      assert(r.ids.length>=2&&r.ids.length<=3&&r.ids.length===r.out.length);
      assert(r.ids.every(i=>g.candidates.some(c=>c.id===i)));
      assert(r.out.every(i=>g.ids.includes(i)&&i!==g.center&&i!==g.guard));
      const next=e.evaluate([...g.ids.filter(i=>!r.out.includes(i)),...r.ids],[]);
      assert.equal(next.components.length,1);
      assert(next.links.length>=g.links.length&&api.fieldRisk(next)<=api.fieldRisk(g));
      assert(next.attack>=.97*g.attack&&next.defense>=.97*g.defense);
      assert.equal(next.attack-g.attack,r.attack);assert.equal(next.defense-g.defense,r.defense);
    }
    const pure=e.evaluate(g.ids,[]);
    assert.equal(pure.attack,g.attack);assert.equal(pure.defense,g.defense);
    for(const c of g.candidates){
      if(c.type==="team"){
        assert(g.rotations.some(r=>r.ids.includes(c.id)));
        continue;
      }
      const join=c.type==="join";
      const after=join?e.evaluate(g.ids,[c.id]):e.evaluate(g.ids.map(i=>i===c.out?c.id:i),[]);
      assert.equal(after.attack-g.attack,c.attack);assert.equal(after.defense-g.defense,c.defense);
      assert(api.fieldRisk(after)<=api.fieldRisk(g));
      if(join)assert(c.safety>0||(c.affected.length>=Math.min(2,g.ids.length)&&
        ((20*c.attack>=g.attack&&20*c.defense>=g.defense)||10*c.attack>=g.attack||10*c.defense>=g.defense)));
      else{
        assert(g.ids.includes(c.out));
        assert(after.components.length<=g.components.length&&after.isolated.length<=g.isolated.length);
        assert(after.attack>=.93*g.attack && after.defense>=.93*g.defense);
        assert.notEqual(c.out,g.center);assert.notEqual(c.out,g.guard);
        assert(after.links.some(r=>r.a===c.id||r.b===c.id));
      }
    }
  }
}
for(const scene of ["01","06"]){
  const e=api.createFieldModel(data,model,scene);
  const p=api.arrange(e,{ids:liu,count:4});
  verify(e,p,liu);
  const base=api.balanceStats(historical.map(text=>e.evaluate(list(text),[])),p.reference);
  const m=api.balanceStats(p.groups,p.reference);
  assert.equal(base.links,19);assert.equal(base.minAttack,1220);assert.equal(base.minDefense,1220);
  const oldMain=["관우 마운록 마대 마초 요화","강유 제갈량 서서 방통 유비","관은병 오의 조운 장비 뇌동","왕보 관흥 관색 관평 조루"];
  const old=api.balanceStats(oldMain.map(text=>e.evaluate(list(text),[])),p.reference);
  assert.equal(old.isolated,0);assert.equal(old.split,1);
  assert.equal(old.minAttack,1305);assert.equal(old.minDefense,1305);
  assert(m.minAttack>=.9*old.minAttack&&m.minDefense>=.9*old.minDefense);
  assert(m.links>old.links&&m.isolated===0&&m.unsafe===0&&m.split===0);
  assert(m.totalAttack>=old.totalAttack&&m.totalDefense>=old.totalDefense);
  assert(p.groups.every(g=>g.ids.length===5&&g.links.length>=4));
  const lane=n=>p.groups.find(g=>g.center===id(n));
  for(const [center,officers] of [["유비","위연"],["관우","관평 관흥 관색 관은병"],["제갈량","조운 강유"],["장비","방통 엄안 황충 법정"]]){
    assert(list(officers).every(i=>lane(center).ids.includes(i)));
  }
  assert.equal(lane("제갈량").guard,id("조운"));
  assert(list("주창 요화").every(i=>lane("관우").candidates.some(c=>c.id===i)));
  assert(list("마초 마대 마운록").every(i=>api.members(lane("제갈량")).includes(i)));
  assert(p.unassigned.length>0&&p.unassigned.length<=5);
  assert(lane("장비").rotations.length);
  const trio=lane("장비").rotations[0];
  assert.equal(trio.attack,47);assert.equal(trio.defense,47);
  assert(list("뇌동 오의 오란").every(i=>trio.ids.includes(i)));
  assert.equal(lane("장비").candidates.find(c=>c.id===id("오의")).type,"join");
  const cheer=lane("장비").candidates.find(c=>c.id===id("하후씨"));
  assert.equal(cheer.type,"join");
  assert.equal(cheer.affected.length,5);
  assert.equal(cheer.attack,145);
  assert.equal(cheer.defense,145);
  assert(!p.unassigned.includes(id("하후씨")));
  assert.equal(lane("장비").candidates.find(c=>c.id===id("오란")).type,"team");
  const held=api.arrange(e,{ids:liu,count:4,pins:[[id("오란"),lane("장비").label]],previous:p});
  verify(e,held,liu);
  assert(held.groups.find(g=>g.label===lane("장비").label).rotations[0].ids.includes(id("오란")));
  const plus=api.arrange(e,{ids:[...liu,id("이엄")],count:4});
  verify(e,plus,[...liu,id("이엄")]);
  assert(plus.groups.find(h=>h.center===id("유비")).ids.includes(id("이엄")));
  const again=api.arrange(e,{ids:[...liu].reverse(),count:4,previous:p});
  assert.deepEqual(again.groups,p.groups);
  const auto=api.arrange(e,{ids:[...liu].reverse(),count:0,previous:p});
  verify(e,auto,liu);
  assert.equal(auto.groups.length,5);
  assert(auto.metrics.minAttack>=p.metrics.minAttack&&auto.metrics.minDefense>=p.metrics.minDefense);
  assert(!auto.metrics.split&&!auto.metrics.isolated&&!auto.metrics.unsafe);
  const focused=api.arrange(e,{ids:liu,count:4,pins:list("유비 조운 제갈량").map(i=>[i,2]),previous:p});
  verify(e,focused,liu);
  assert(list("유비 조운 제갈량").every(i=>api.members(focused.groups[1]).includes(i)));
  const bond=api.fieldMediation(e,p);
  let previews=0;
  for(const key of Object.keys(api.fieldBondSections))for(const row of bond[key]){
    const applied=api.previewFieldBond(e,p,row).plan;
    assert.deepEqual([...applied.groups.flatMap(api.members),...applied.unassigned].sort(),[...liu].sort());
    for(const stat of ["attack","defense"]){
      const total=q=>q.groups.reduce((s,g)=>s+g[stat],0);
      assert.equal(total(applied)-total(p),row.net[stat]);
    }
    if(row.move?.type==="swap"){
      const {out,to}=row.move;
      const locked=api.previewFieldBond(e,{...p,lockedIds:[out]},row).plan;
      assert(api.members(locked.groups[to]).includes(out));
      assert(!locked.unassigned.includes(out));
      assert(!p.groups[to].pinnedOnly.includes(out));
    }
    previews++;
  }
  console.log("PASS · Liu 40",scene,m.minAttack,m.minDefense,m.links,"pairs",p.groups.flatMap(g=>g.candidates).length,"candidates",previews,"previews");
}
const e=api.createFieldModel(data,model);
const cheer=list("미씨 감씨 대교 소교");
const special=api.arrange(e,{ids:cheer,count:1,pins:[[cheer[0],1]]});
verify(e,special,cheer);
assert.equal(special.groups[0].candidates.length,0);
assert.deepEqual(special.groups[0].pinnedOnly,[cheer[0]]);
const bare=e.evaluate(list("관우 관흥 관은병 관평 관색"),[]);
assert.equal(api.candidateOption(e,bare,id("손건")),null);
