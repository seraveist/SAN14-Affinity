const assert=require("node:assert/strict");
const {api,preset,field,id,ids,same,available,roster}=require("./helpers/rescue-check.cjs");
require("../dist/joint.js");

// Boundary checks use independent axes, even when the other axis improves.
const b={minAttack:1300,minDefense:1200,totalA:6000,totalD:6000,
  attackGap:110,defenseGap:90,strength:6000,links:26};
const band=changes=>api.mainBand({...b,...changes},b);
assert(band({minAttack:1294,minDefense:1194,attackGap:123,defenseGap:102,strength:5970}));
for(const drop of [{minAttack:1293,minDefense:1350},{minDefense:1193},{attackGap:124},
  {defenseGap:103},{strength:5969},{totalA:5969,totalD:7000},{totalD:5969}])assert(!band(drop));
const gain={strength:6030,minAttack:1287,minDefense:1188,attackGap:154,defenseGap:142};
assert(band(gain));
for(const loss of [{links:25},{strength:6029},{minAttack:1286},{minDefense:1187},
  {attackGap:155},{defenseGap:143}])assert(!band({...gain,...loss}));
assert(!api.mainBand({...b,...gain},{...b,attackGap:168}));

const cao=preset("cao"),remove=new Set(ids("환씨 우금(2) 종회 등애"));
const custom=cao.filter(i=>!remove.has(i)).concat(ids("만총 문빙 전예 이통"));
assert.equal(new Set(custom).size,33);
const has=(row,name)=>row.ids.includes(id(name));
function check(pool,count,cost){
  const e=field("01"),p=api.arrange(e,{ids:pool,count,pins:[]});
  const r=api.jointReport(e,p,api.fieldMediation(e,p)).options.find(t=>t.cost===cost);
  assert(r&&r.selection&&r.selection.promoted.includes(id("장료")));
  const a=r.selection;
  assert(api.mainBand(r,{...a,strength:a.previousStrength}));
  assert(a.value>a.previousValue&&a.merit>a.previousMerit);
  assert(r.used>=a.previousUsed&&r.links>=a.links);
  const q=api.previewJoint(e,p,r.rows).plan;
  same(roster(p),roster(q));
  assert(available(p).every(i=>available(q).includes(i)));
  assert.equal(available(q).length,r.used);
  assert(q.groups.every(g=>g.ids.length===5&&g.candidates.length<=5&&!api.fieldRisk(g)&&g.components.length===1));
  const g=q.groups.find(g=>has(g,"장료"));
  assert(g.candidates.some(c=>c.id===id("이전")));
  assert.equal(q.metrics.minAttack,r.minAttack);
  assert.equal(q.metrics.minDefense,r.minDefense);
  assert(Math.abs(q.metrics.strength-r.strength)<1e-6);
  assert.equal(r.rows.filter(g=>g.oath).length,cost);
  return r;
}
const four=check(custom,4,2);
assert.deepEqual([four.minAttack,four.minDefense,four.links,four.used],[1389,1393,26,32]);
assert.deepEqual([four.selection.minAttack,four.selection.minDefense],[1391,1395]);
const last=four.rows.find(g=>has(g,"장료"));
same(last.oath,ids("우금(1) 문빙 이통"));
// Geometric power uses unrounded sqrt(A*D), not the integer delta of either axis.
const delta=Math.sqrt(1389*1393)-Math.sqrt(1391*1395);
assert(Math.abs(four.strength-four.selection.previousStrength-delta)<1e-8);
assert(Math.abs(four.selection.value-four.selection.previousValue-(delta+37.85*.1))<1e-8);
const five=check(custom,5,1);
assert.deepEqual([five.minAttack,five.minDefense,five.links,five.used],[1302,1226,28,32]);
const six=check(cao.concat(ids("만총 주태(2)")),6,2);
assert(six.spreadAlternative&&six.prior.split===2&&six.split===0);
assert.deepEqual([six.minAttack,six.minDefense,six.links,six.used],[1294,1309,34,34]);
assert(six.prior.minDefense===1310&&six.strength>six.prior.strength);
assert(20*(six.attackGap-six.prior.attackGap)<=six.prior.minAttack);
assert(20*(six.defenseGap-six.prior.defenseGap)<=six.prior.minDefense);

// Basic deploy is also replayed after a candidate is promoted.
const e=field("06"),p=api.arrange(e,{ids:custom,count:5,pins:[]}),a=p.comparison.promotion;
assert.equal(a.id,id("우금(1)"));
assert.equal(a.out,id("이통"));
assert(api.mainBand(p.comparison.after,a.previous));
assert(p.groups.some(g=>g.ids.includes(a.id)&&g.candidates.some(c=>c.id===a.out)));
const again=api.arrange(e,{ids:[...custom].reverse(),count:5,pins:[],previous:p});
assert.deepEqual(p.groups,again.groups);
console.log("PASS · near-tie bounds, 4/5/6 fronts, primary merit, coverage, two-oath bridge and fixed replay");
