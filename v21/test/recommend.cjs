const assert=require("node:assert/strict");
const {api,id,ids,preset,field,same,available,check}=require("./helpers/rescue-check.cjs");
const roster=preset("cao"),e=field("01"),later=field("06");
assert.equal(new Set(roster).size,33);
same(roster,ids("조조 조인 조홍(1) 조순 조휴 하후돈 하후연 하후상 순욱(1) 순유 곽가 정욱 변씨 환씨 조비 조창 우금(1) 우금(2) 장료 이전 악진 서황 장합 사마의 조엄 가후 전위 허저 종회 등애 학소 곽회 조진"));
const run=(e,count)=>api.arrange(e,{ids:roster,count});
const p=run(e,0),late=run(later,0);
assert.equal(p.groups.length,5);assert.equal(p.automatic.standard,4);
assert.deepEqual(p.groups,run(e,5).groups);
assert.deepEqual(api.arrange(e,{ids:[...roster].reverse(),count:0,previous:p}).groups,p.groups);
assert.equal(available(run(e,4)).length,24);assert.equal(available(p).length,27);
assert.equal(late.groups.length,4);assert(late.automatic.options.some(t=>t.count===5&&t.reason.includes("95%")));
const rows=api.fieldMediation(e,p).rescuePlans;
for(const r of rows)check(e,p,r);
for(const r of api.fieldMediation(later,late).rescuePlans)check(later,late,r);
const two=rows.find(r=>r.choices.length===2);
same(two.incoming,ids("서황 등애 학소 가후"));same(two.unassigned,ids("환씨 종회"));
assert.deepEqual([two.after.minAttack,two.after.minDefense,two.used],[1295,1295,31]);
assert.throws(()=>api.previewRescue(e,p,[two.choices[0],two.choices[0]]));
const q=check(e,p,two);
assert(ids("장료 장합").every(i=>q.groups.some(g=>g.ids.includes(i))));
const pinned=api.arrange(e,{ids:roster,count:5,pins:[[id("서황"),2]]});
for(const r of api.fieldMediation(e,pinned).rescuePlans)check(e,pinned,r);
const sparse=api.arrange(e,{ids:roster.slice(0,7),count:0,pins:[[id("조조"),9]]});
assert.equal(sparse.groups[0].label,9);assert.equal(sparse.groups.length,1);
console.log("PASS · Cao 33, manual/automatic count, both scenarios, simultaneous oath replay, pins");

// Exact regression: both 1446 and 1452 were in the old 131% bucket.
// Test each axis independently before any individual merit tie-breaker.
const ref={attack:1103.75,defense:1103.75};
for(const better of [[1447,1452],[1452,1447]]){
  assert(api.compareRank(api.floorRank(...better,ref),api.floorRank(1446,1446,ref))>0);
}
assert(api.compareRank(api.gapRank({attackGap:184,defenseGap:186},ref),
  api.gapRank({attackGap:187,defenseGap:190},ref))>0);
const best=api.fieldMediation(later,late).rescuePlans[0];
same(best.choices[0].ids,ids("우금(1) 장료 등애"));
assert.deepEqual([best.after.minAttack,best.after.minDefense],[1394,1399]);
const alt=api.fieldMediation(later,late,ids("악진 장료 등애")).rescuePlans[0];
assert(best.after.minAttack>alt.after.minAttack&&best.after.minDefense>alt.after.minDefense);
assert(best.after.attackGap<alt.after.attackGap&&best.after.defenseGap<alt.after.defenseGap);

// A pinned outgoing officer still consumes a seat. Re-run a formerly available
// rescue after filling the last four seats with locked, non-combat officers.
const extra=ids("위소 은관 음기 윤대목"),held=api.members(p.groups[3]).concat(extra);
const full=api.arrange(e,{ids:roster.concat(extra),count:5,pins:held.map(i=>[i,4])});
same(api.members(full.groups[3]),held);
assert.throws(()=>api.previewRescue(e,full,two.choices),/정원/);
const safe=api.fieldMediation(e,full).rescuePlans;
assert(safe.length>0);
for(const item of safe)same(api.members(check(e,full,item).groups[3]),held);
console.log("PASS · exact floor ranking, both gaps and 10 locked seats across rescue");
