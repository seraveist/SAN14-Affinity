// Exhaustive cross-check on the fixed Sun lineup. No campaign searches or
// intermediate rankings are reused to generate the independent candidates.
const assert=require("node:assert/strict");
const {api,field,preset,same,ids}=require("./helpers/rescue-check.cjs");
require("../dist/joint.js");
require("../dist/strategy.js");
require("../dist/coalition.js");
const e=field("01");
const p=api.organizeCheers(e,api.arrange(e,{ids:preset("sun"),count:0,pins:[]}));
const pool=p.groups.flatMap(g=>g.candidates.map(c=>c.id)).filter(i=>e.units.get(i).cheer);
assert.equal(pool.length,5);
function permutations(xs){
  return xs.length?xs.flatMap(i=>permutations(xs.filter(j=>j!==i)).map(t=>[i,...t])):[[]];
}
const orders=permutations(pool).filter(seq=>seq.every((id,k)=>
  api.candidateOption(e,p.groups[k],id,true)?.type==="join"));
const stats=t=>[t.minAttack,t.minDefense,t.attackGap,t.defenseGap];
function rank(t){
  const [a,d,x,y]=stats(t);
  return [Math.min(a,d),a+d,-Math.max(x,y),-x-y,t.strength];
}
const cases=[],base=[];
for(const seq of orders){
  const rows=p.groups.map((g,k)=>e.evaluate(g.ids,[seq[k]]));
  base.push(api.fieldSummary(rows,p.reference));
  for(const [k,g] of p.groups.entries()){
    const team=g.ids.concat(seq[k]);
    for(const [idx,i] of team.entries())for(const j of team.slice(idx+1)){
      if(e.bondIssue("marriage",[i,j])||e.relation(i,j).natural)continue;
      const f=e.withBond("marriage",[i,j]);
      const revised=rows.slice();
      revised[k]=f.evaluate(g.ids,[seq[k]]);
      if(rows[k].attack===revised[k].attack&&rows[k].defense===revised[k].defense)continue;
      const summary=api.fieldSummary(revised,p.reference);
      cases.push({summary,pair:[i,j],seq});
    }
  }
}
cases.sort((x,y)=>api.compareRank(rank(y.summary),rank(x.summary)));
base.sort((x,y)=>api.compareRank(rank(y),rank(x)));
const {summary,pair}=cases[0],ties=cases.filter(c=>rank(c.summary).slice(0,2).every((v,i)=>v===rank(summary)[i]));
const report=api.campaign(e,p,{options:[]},api.fieldMediation(e,p));
const pick=report.plans[report.limits.marriage[1]];
console.log("Sun oracle",orders.length,"assignments,",cases.length,"single marriages,",ties.length,"floor ties, best",stats(summary),pair.map(i=>e.units.get(i).name));
assert.equal(orders.length,120);
assert.equal(cases.length,2880);
assert.equal(ties.length,8);
assert.deepEqual(stats(base[0]),stats(report.before));
assert.deepEqual(stats(summary),stats(pick.after));
same(pair,pick.bonds[0].ids);
same(pair,ids("대교 태사자"));
assert.equal(pick.steps[0].attack,23);
assert.equal(pick.steps[0].defense,23);
