// Deterministic mixed rosters. Always replay the displayed numbers from the actual participants.
const assert=require("node:assert/strict");
const {api,id,preset,field,same,check}=require("./helpers/rescue-check.cjs");
const sets=["liu","cao","sun","yuan"].map(preset);
const pools=[...sets.slice(0,3),sets[0].filter(i=>i!==id("조운")),sets[3]];
let seed=1989,plans=0,previews=0,rescues=0;
const random=n=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296));
function draw(source,n){
  const a=source.slice();
  for(let j=a.length-1;j>0;j--){
    const k=random(j+1);
    [a[k],a[j]]=[a[j],a[k]];
  }
  return a.slice(0,n);
}
function verify(p,roster,pins,e){
  const full=p.groups.flatMap(api.members).concat(p.unassigned);
  same(full,roster);
  for(const [i,k] of pins)assert(api.members(p.groups.find(g=>g.label===k)).includes(i));
  assert.equal(e.troops,3000);
  for(const g of p.groups){
    assert(g.ids.length<=5&&g.candidates.length+g.supports.length<=5&&api.members(g).length<=10);
    const current=e.evaluate(g.ids,g.supports);
    assert.deepEqual([current.attack,current.defense],[g.attack,g.defense]);
    const delta=(main,support,row)=>{
      const h=e.evaluate(main,support);
      assert.deepEqual([h.attack-g.attack,h.defense-g.defense],[row.attack,row.defense]);
    };
    for(const c of g.candidates){
      if(c.type==="team")assert(g.rotations.some(r=>r.ids.includes(c.id)));
      else if(c.type==="swap"){
        assert(g.ids.includes(c.out));
        delta(g.ids.map(i=>i===c.out?c.id:i),g.supports,c);
      }else{
        assert.equal(c.type,"join");
        delta(g.ids,[...g.supports,c.id],c);
      }
    }
    for(const r of g.rotations){
      assert(r.ids.every(i=>g.candidates.some(c=>c.id===i))&&r.out.every(i=>g.ids.includes(i)));
      delta(g.ids.filter(i=>!r.out.includes(i)).concat(r.ids),g.supports,r);
    }
  }
}
for(let k=0;k<40;k++){
  const e=field(k%2?"06":"01"),roster=k<8?sets[k>>1]:draw(pools[random(5)],5+random(16));
  const count=k<8?0:random(6),pins=k<8?[]:draw(roster,random(6)).map(i=>[i,1+random(count||4)]);
  const p=api.arrange(e,{ids:roster,count,pins});
  plans++;
  verify(p,roster,pins,e);
  const initial=JSON.stringify(p);
  const rec=api.fieldMediation(e,p);
  for(const key of Object.keys(api.fieldBondSections))for(const c of rec[key]){
    const {engine:f,plan:q}=api.previewFieldBond(e,p,c);
    previews++;
    verify(q,roster,pins,f);
    for(const axis of ["attack","defense"])
      assert.equal(q.groups.reduce((s,g,i)=>s+g[axis]-p.groups[i][axis],0),c.net[axis]);
    for(const axis of ["minAttack","minDefense"]){
      assert.equal(q.metrics[axis]-p.metrics[axis],c.net[axis]);
      assert(c.net[axis]>=0);
    }
  }
  for(const r of [...rec.networkPlans,...rec.rescuePlans]){
    const q=check(e,p,r);
    verify(q,roster,pins,api.previewRescue(e,p,r.choices).engine);
    rescues++;
  }
  assert.equal(JSON.stringify(p),initial);
}
assert(previews>0&&rescues>0);
console.log("PASS · replay audit",plans,"rosters",previews,"bond previews",rescues,"rescue plans");
