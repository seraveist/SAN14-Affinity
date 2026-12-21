// Compare a prior checkout with the current project using identical inputs.
// Run node scripts/compare-field.cjs <prior checkout> from the project root.
const path=require("node:path"),assert=require("node:assert/strict");
if(!process.argv[2])throw Error("이전 판의 경로가 필요합니다.");
const baseline=require(path.resolve(process.argv[2],"test/helpers/rescue-check.cjs"));
const old={field:baseline.field,option:baseline.api.candidateOption};
global.SAN14={};
const {api,field,preset}=require("../test/helpers/rescue-check.cjs");
let seed=20261218;
function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
const selected=Array.from(new Set(["liu","cao","sun","yuan"].flatMap(preset)));
let cases=0,options=0;
for(const scene of ["01","06"]){
  const a=old.field(scene),b=field(scene),all=Array.from(a.units.keys());
  assert.notEqual(a.units,b.units);
  for(let i=0;i<2500;i++){
    const pool=i%2?selected:all,choices=new Set();
    while(choices.size<10)choices.add(pool[random(pool.length)]);
    const picks=Array.from(choices),n=1+random(5),members=picks.slice(0,n),support=picks.slice(n,n+random(4));
    const x=a.evaluate(members,support),y=b.evaluate(members,support);
    assert.deepEqual(x,y);
    cases++;
    for(const id of picks.slice(-2)){
      const left=old.option(a,x,id),right=api.candidateOption(b,y,id);
      assert.deepEqual(left,right);
      options++;
    }
  }
}
console.log("PASS",cases,"teams,",options,"candidate comparisons");
