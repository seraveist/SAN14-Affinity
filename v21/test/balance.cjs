const assert=require("node:assert/strict");
global.window=global;
for(const f of ["data","model","field-model","metrics","refine","balance","planner","mediation"])require("../dist/"+f+".js");
const api=global.SAN14,data=global.SAN14_DATA;
const model=api.createModel(data),e=api.createFieldModel(data,model);
const toIds=names=>names.split(" ").map(n=>data.byName[n][0]);
const cao=toIds("조조 조인 하후돈 하후연 하후상 순욱 순유 곽가 변씨 조비 조창 우금 장료 이전 악진 서황 장합 사마의 가후 전위 허저 등애 학소 곽회 조진");
const sun=toIds(data.presets.find(x=>x.key==="sun").text);
const liu=toIds("유비 관우 장비 조운 제갈량 황충 위연 서서 방통 법정 이엄 엄안 관평 진도 요화 주창 감씨 미씨 마초 마대 마운록 오의 관흥 하후씨 강유");
function check(ids,count,pins=[],previous=null){
  const p=api.arrange(e,{ids,count,pins,previous});
  const {before:b,after:a}=p.comparison;
  assert.deepEqual(a,api.balanceStats(p.groups,p.reference));
  assert(a.minAttack>=b.minAttack && a.minDefense>=b.minDefense);
  assert(a.attackGap<=b.attackGap && a.defenseGap<=b.defenseGap);
  assert(a.totalAttack>=.995*b.totalAttack && a.totalDefense>=.995*b.totalDefense && a.strength>=.995*b.strength);
  assert(a.unsafe<=b.unsafe && a.exposedCount<=b.exposedCount && a.isolated<=b.isolated && a.links>=b.links);
  assert(a.supportCount<=b.supportCount);
  const all=p.groups.flatMap(g=>api.members(g)).concat(p.unassigned);
  assert.deepEqual(all.sort((a,b)=>a-b),[...ids].sort((a,b)=>a-b));
  for(const g of p.groups){
    assert(g.ids.length<=5&&g.candidates.length<=5&&g.supports.length===0&&api.members(g).length<=10);
    for(const [slot,r] of g.rows.entries()){
      assert.equal(r.id,g.ids[slot]);
      assert(!("form" in r) && !("forms" in g));
      const u=e.units.get(r.id);
      const base=100+u.lead+10*api.troopBonus(u.lead,e.troops);
      const index=v=>Math.round(base*(100+r.relationPct)*(100+v)/10000+1e-9);
      assert.equal(r.attack,index(r.attackPct));
      assert.equal(r.defense,index(r.defensePct));
    }
    for(const key of ["attack","defense"])assert.equal(g[key],g.rows.reduce((n,r)=>n+r[key],0));
    for(const [i,k] of pins)if(k===g.label)assert(api.members(g).includes(i));
  }
  console.log("PASS",ids.length,count,"floors",a.minAttack,a.minDefense,"gaps",a.attackGap,a.defenseGap,"changed",p.comparison.changed);
  return p;
}
const first=check(cao,4);
const {before,after}=first.comparison;
assert(after.attackGap<=before.attackGap && after.defenseGap<=before.defenseGap);
for (const [k,v] of Object.entries({minAttack:before.minAttack-1,minDefense:before.minDefense-1,
    attackGap:before.attackGap+1,defenseGap:before.defenseGap+1,isolated:before.isolated+1,links:before.links-1,totalAttack:before.totalAttack*.99}))
  assert.equal(api.balanceAdmissible({...after,[k]:v},before),false,k);
assert.deepEqual(check([...cao].reverse(),4,[],first).groups,first.groups);
const shu=check(liu,4).comparison;
assert(shu.after.minAttack>=shu.before.minAttack && shu.after.minDefense>=shu.before.minDefense);
check(sun,4);
check(sun,4,toIds("육손 여몽 주연 손권 주유").map((id,i)=>[id,i<3?1:2]));
check([...new Set([...liu,...cao])],6);
check(liu.slice(0,9),1);
check(liu.slice(0,3),4);
