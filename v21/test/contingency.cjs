const assert=require("node:assert/strict");
const {api,field,preset,id,same}=require("./helpers/rescue-check.cjs");
let slots=0,covered=0,cuts=0;
for(const scene of ["01","06"])for(const key of ["liu","cao","sun","yuan"]){
  const e=field(scene),p=api.arrange(e,{ids:preset(key),count:0,pins:[]});
  const before=JSON.stringify(p);
  for(const g of p.groups){
    const r=api.contingencies(e,g);
    slots+=g.ids.length;covered+=r.covered.length;cuts+=r.cuts.length;
    same(r.covered.concat(r.uncovered),g.ids);
    same(r.alternatives.map(t=>t.out),r.covered);
    assert.equal(new Set(r.covered).size,r.covered.length);
    for(const out of g.ids){
      const rest=g.ids.filter(i=>i!==out);
      const h=e.evaluate(rest,[]);
      assert.equal(r.cuts.includes(out),h.components.length>g.components.length);
      const valid=g.candidates.filter(c=>{
        if(c.type==="team"||!api.fieldReady(e.units.get(c.id)))return false;
        const q=e.evaluate(rest.concat(c.id),[]);
        return !api.fieldRisk(q)&&q.components.length===1&&
          q.attack>=Math.ceil(g.attack*95/100)&&q.defense>=Math.ceil(g.defense*95/100);
      });
      assert.equal(!!valid.length,r.covered.includes(out));
      if(valid.length){
        const t=r.alternatives.find(t=>t.out===out);
        assert(valid.some(c=>c.id===t.id));
        const q=e.evaluate(rest.concat(t.id),[]);
        assert.equal(q.attack,t.attack);assert.equal(q.defense,t.defense);
      }
    }
    if(scene==="01"&&key==="liu"&&g.center===id("제갈량")){
      assert(r.exposedCuts.includes(id("조운")));
      assert(r.alternatives.some(t=>t.out===id("강유")&&t.id===id("마대")));
    }
  }
  assert(api.resilienceRank(e,p.groups).every(Number.isFinite));
  assert.equal(JSON.stringify(p),before);
}
console.log({slots,covered,cuts});
