"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { applyTraits } = require("../scripts/apply-ce-traits.cjs");
const source = require("../data/ce-officer-traits.json");
global.window = global;
for (const file of ["data","model","field-model","metrics","refine","balance","planner"]) {
  require("../dist/" + file + ".js");
}
const data = SAN14_DATA;
const model = SAN14.createModel(data);
const early = SAN14.createFieldModel(data, model, "01");
const late = SAN14.createFieldModel(data, model, "06");
const officers = Object.values(data.officers);
const expected = {간첩:24, 기지:21, 출세:24, 완고:24, 아망:19, 회생:16, 탈취:20, 안태:15, 명민:6};
const counts = new Map();
let affected = 0;
const canonical = officers.map(o => {
  const names = model.officerTraits(o.id);
  assert.equal(new Set(names).size, names.length);
  assert(names.length >= 1 && names.length <= 5);
  if (names.some(n => Object.hasOwn(expected, n))) affected++;
  let sum = 0;
  for (const [k, t] of o.traits.entries()) {
    const def = data.ceTraits.traits[t.name];
    assert(def.bundled && model.traitDescription(t.name) === def.description);
    assert.equal(def.color, t.color);
    const score = {gold:5, blue:2, red:0}[t.color] + Number(["응원","악주"].includes(t.name));
    assert.equal(t.score, score);
    assert.deepEqual(o.jpTraits[k], {...t, name:source.traits[t.name].jp});
    sum += score;
    counts.set(t.name, (counts.get(t.name) || 0) + 1);
  }
  assert.equal(o.support, names.includes("보좌"));
  assert.equal(o.traitScore, sum);
  const {leadership:l, war:w, intelligence:q, politics:p} = o.stats;
  assert.deepEqual([o.primaryScore,o.secondaryScore,o.thirdScore,o.fourthScore],
    [l + Math.max(w,q) + sum, l + p + sum, q + p + sum, l + sum]);
  assert.equal(model.fieldPower(o.id), l*1.5 + Math.max(w,q) + Math.min(w,q)*.25 + p*.15 + sum*4);
  return o.id + ":" + names.sort().join(",");
}).join("\n");
// Independent digest of the 2026-12-18 comparison, ignoring slot order.
assert.equal(createHash("sha256").update(canonical).digest("hex"),
  "2a2f8ebbdcfa197de27517a13eb9bd004a8ce2249ee3a1237e83dc3825c13025");
assert.equal(officers.length, 1000);
assert.equal(counts.size, 167);
assert.equal([...counts.values()].reduce((s,n)=>s+n,0), 2890);
assert.equal(affected, 166);
for (const [name,n] of Object.entries(expected)) assert.equal(counts.get(name), n, name);
for (const [id, names] of [
  [120,"응원"], [122,"화공 자비 교련 위무 소침"], [126,"사역 낭비 단려 오만 탐욕"],
  [127,"법률 감수"], [123,"진화 격분 경망 탈취"], [626,"능리 탐욕"], [629,"노발"],
  [544,"견수 축성 조달"], [546,"동원 조달"], [72,"규율 산전 담력 간파 완고"]
]) assert.deepEqual(early.units.get(id).traits, new Set(names.split(" ")), String(id));
assert(early.units.get(120).dedicated);
for (const [id, name] of [[412,"불굴"],[988,"규율"]]) {
  assert(early.units.get(id).traits.has("잠재") && !early.units.get(id).traits.has(name));
  assert(late.units.get(id).traits.has(name) && !late.units.get(id).traits.has("잠재"));
}
const line = "장비 엄안 황충 방통 법정".split(" ").map(n => data.byName[n][0]);
for (const [id,pct] of [[120,10],[127,0]]) {
  const g = early.evaluate(line,[id]);
  assert(g.rows.every(r => r.attackPct === pct && r.defensePct === pct));
}
// Exercise regeneration on a corrupted input as well as rejection of bad assignments.
const simulated = structuredClone(data);
simulated.officers[120].traits = simulated.officers[122].traits;
simulated.officers[120].traitScore = 8;
simulated.officers[120].support = true;
assert.deepEqual(applyTraits(simulated), data);
for (const bad of [{birthYear:0}, {id:1}, {traits:[99999]}, {traits:[96,96]}, {traits:[]}]) {
  const officers = source.officers.slice();
  officers[119] = {...officers[119],...bad};
  assert.throws(() => applyTraits(data,{...source,officers}));
}
console.log("PASS · CE assignments, translations, all scores, growth, aura behavior and generation safeguards");

